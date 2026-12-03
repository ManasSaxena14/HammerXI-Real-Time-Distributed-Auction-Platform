import { Inject, Injectable } from '@nestjs/common';
import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { GUEST_ISSUER, GuestTokens } from './guest-tokens.js';

export interface VerifiedIdentity {
  userId: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

const claimsSchema = z.object({
  sub: z.uuid(),
  email: z.string().min(3),
  emailVerified: z.boolean().optional(),
  name: z.string().nullish(),
});

// Neon Auth signs short-lived JWTs with Ed25519. Its public keys are fetched once and cached;
// a token signed with an unknown key triggers a refetch, so key rotation needs no restart.
@Injectable()
export class NeonTokenVerifier {
  private readonly keys: JWTVerifyGetKey;
  private readonly origin: string;

  constructor(
    @Inject(ENV) env: Env,
    private readonly guests: GuestTokens,
  ) {
    const base = env.NEON_AUTH_URL.replace(/\/$/, '');
    this.origin = new URL(base).origin;
    this.keys = createRemoteJWKSet(new URL(`${base}/.well-known/jwks.json`), {
      timeoutDuration: env.DEPENDENCY_TIMEOUT_MS,
      cooldownDuration: 30_000,
      cacheMaxAge: 10 * 60_000,
    });
  }

  async verify(token: string): Promise<VerifiedIdentity | null> {
    // The issuer only picks which key to check against; nothing is trusted before that check
    try {
      if (decodeJwt(token).iss === GUEST_ISSUER) return this.guests.verify(token);
    } catch {
      return null;
    }
    try {
      const { payload } = await jwtVerify(token, this.keys, {
        algorithms: ['EdDSA'],
        issuer: this.origin,
        audience: this.origin,
        clockTolerance: 5,
      });
      const claims = claimsSchema.parse(payload);
      return {
        userId: claims.sub.toLowerCase(),
        email: claims.email.trim().toLowerCase(),
        emailVerified: claims.emailVerified ?? false,
        name: claims.name?.trim() || null,
      };
    } catch {
      return null;
    }
  }
}
