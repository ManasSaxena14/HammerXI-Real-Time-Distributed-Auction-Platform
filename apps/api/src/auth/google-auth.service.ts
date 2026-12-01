import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { AppError } from '../common/app-error.js';
import type { ClientInfo } from '../common/decorators.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { DatabaseService } from '../database/database.service.js';
import { oauthAccounts, users, userTokens } from '../database/schema.js';
import { RedisService } from '../redis/redis.service.js';
import { type IssuedSession, SessionService } from './session.service.js';

const PROVIDER = 'google';
const STATE_TTL_SECONDS = 600;
const HTTP_TIMEOUT_MS = 8000;

const discoverySchema = z.object({
  issuer: z.string(),
  authorization_endpoint: z.url(),
  token_endpoint: z.url(),
  jwks_uri: z.url(),
});

const pendingSchema = z.object({ nonce: z.string(), verifier: z.string() });
const tokenResponseSchema = z.object({ id_token: z.string() });
const claimsSchema = z.object({
  sub: z.string().min(1),
  email: z.string(),
  email_verified: z.literal(true),
  name: z.string().optional(),
  nonce: z.string(),
});

type Discovery = z.infer<typeof discoverySchema>;

const base64url = (bytes: Buffer) => bytes.toString('base64url');

@Injectable()
export class GoogleAuthService {
  private discovery: Promise<{ document: Discovery; keys: JWTVerifyGetKey }> | undefined;

  constructor(
    private readonly database: DatabaseService,
    private readonly redis: RedisService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  get enabled(): boolean {
    return Boolean(this.env.GOOGLE_CLIENT_ID && this.env.GOOGLE_CLIENT_SECRET);
  }

  private get redirectUri(): string {
    return `${this.env.APP_ORIGIN}/api/auth/google/callback`;
  }

  // State, nonce and PKCE live in Redis, so the callback can land on any API node
  async authorizationUrl(): Promise<string> {
    if (!this.enabled) throw new AppError('provider_unavailable', 'Google sign-in is not set up');
    const { document } = await this.load();
    const state = base64url(randomBytes(32));
    const nonce = base64url(randomBytes(32));
    const verifier = base64url(randomBytes(32));
    await this.redis.client.set(
      `oauth:${state}`,
      JSON.stringify({ nonce, verifier }),
      'EX',
      STATE_TTL_SECONDS,
    );

    const url = new URL(document.authorization_endpoint);
    url.search = new URLSearchParams({
      client_id: this.env.GOOGLE_CLIENT_ID!,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: base64url(createHash('sha256').update(verifier).digest()),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return url.toString();
  }

  async complete(state: string, code: string, client: ClientInfo): Promise<IssuedSession> {
    // GETDEL makes each state single-use even when two callbacks race
    const stored = await this.redis.client.getdel(`oauth:${state}`);
    if (!stored) throw new AppError('invalid_token', 'Sign-in expired');
    const pending = pendingSchema.parse(JSON.parse(stored));
    const { document, keys } = await this.load();

    const response = await fetch(document.token_endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: this.redirectUri,
        client_id: this.env.GOOGLE_CLIENT_ID!,
        client_secret: this.env.GOOGLE_CLIENT_SECRET!,
        code_verifier: pending.verifier,
      }),
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    });
    if (!response.ok) throw new AppError('invalid_token', 'Google rejected the sign-in');
    const { id_token } = tokenResponseSchema.parse(await response.json());

    const { payload } = await jwtVerify(id_token, keys, {
      issuer: [document.issuer, document.issuer.replace(/^https:\/\//, '')],
      audience: this.env.GOOGLE_CLIENT_ID!,
    });
    const claims = claimsSchema.parse(payload);
    if (claims.nonce !== pending.nonce) throw new AppError('invalid_token', 'Sign-in mismatch');

    return this.signIn(claims, client);
  }

  private async signIn(
    claims: z.infer<typeof claimsSchema>,
    client: ClientInfo,
  ): Promise<IssuedSession> {
    const email = claims.email.trim().toLowerCase();
    return this.database.db.transaction(async (tx) => {
      const [linked] = await tx
        .select({ userId: oauthAccounts.userId })
        .from(oauthAccounts)
        .where(
          and(eq(oauthAccounts.provider, PROVIDER), eq(oauthAccounts.providerSubject, claims.sub)),
        );

      let userId: string;
      let action = 'auth.signed_in';

      if (linked) {
        userId = linked.userId;
      } else {
        const [existing] = await tx.select().from(users).where(eq(users.email, email));
        if (existing && !existing.emailVerifiedAt) {
          // Google has proved who owns the inbox; an unverified signup may have been anyone,
          // so it loses its pending passwords and becomes a Google account
          await tx
            .update(users)
            .set({ emailVerifiedAt: new Date(), passwordHash: null, updatedAt: new Date() })
            .where(eq(users.id, existing.id));
          await tx
            .update(userTokens)
            .set({ consumedAt: new Date() })
            .where(and(eq(userTokens.userId, existing.id), isNull(userTokens.consumedAt)));
          action = 'auth.unverified_account_claimed';
        } else {
          action = existing ? 'auth.google_linked' : 'user.registered';
        }

        if (existing) {
          userId = existing.id;
        } else {
          const [created] = await tx
            .insert(users)
            .values({
              email,
              displayName: (claims.name?.trim() || email.split('@')[0] || 'Player').slice(0, 60),
              emailVerifiedAt: new Date(),
            })
            .returning({ id: users.id });
          userId = created!.id;
        }
        await tx
          .insert(oauthAccounts)
          .values({ provider: PROVIDER, providerSubject: claims.sub, userId });
      }

      const session = await this.sessions.create(tx, userId, client);
      await this.audit.record(tx, {
        action,
        actorUserId: userId,
        targetType: 'session',
        targetId: session.sessionId,
        metadata: { method: PROVIDER },
        ip: client.ip,
      });
      return session;
    });
  }
  private load() {
    this.discovery ??= (async () => {
      const issuer = this.env.GOOGLE_ISSUER.replace(/\/$/, '');
      const response = await fetch(`${issuer}/.well-known/openid-configuration`, {
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Discovery failed with ${response.status}`);
      const document = discoverySchema.parse(await response.json());
      return { document, keys: createRemoteJWKSet(new URL(document.jwks_uri)) };
    })().catch((error: unknown) => {
      this.discovery = undefined;
      throw new AppError(
        'provider_unavailable',
        `Google is unavailable: ${(error as Error).message}`,
      );
    });
    return this.discovery;
  }
}
