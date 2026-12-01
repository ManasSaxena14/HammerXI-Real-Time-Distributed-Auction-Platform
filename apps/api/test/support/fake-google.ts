import { createHash, randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

export interface FakeGoogleUser {
  sub: string;
  email: string;
  name?: string;
  emailVerified?: boolean;
}

interface PendingCode {
  user: FakeGoogleUser;
  nonce: string;
  challenge: string;
  clientId: string;
}

// A minimal OpenID Connect provider with Google's shape: discovery, token exchange with PKCE,
// and RS256-signed ID tokens published through a JWKS endpoint
export class FakeGoogle {
  readonly clientId = 'test-client-id';
  readonly clientSecret = 'test-client-secret';
  private readonly codes = new Map<string, PendingCode>();
  private server!: Server;
  private privateKey!: Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
  private jwk!: Record<string, unknown>;
  issuer = '';
  nonceOverride: string | undefined;

  async start(): Promise<void> {
    const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
    this.privateKey = privateKey;
    this.jwk = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' };
    this.server = createServer((request, response) => void this.handle(request, response));
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.issuer = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  stop(): Promise<void> {
    return new Promise((resolve) => this.server.close(() => resolve()));
  }

  // What Google does after the user picks an account: issue a code for this authorization URL
  approve(authorizationUrl: string, user: FakeGoogleUser): { state: string; code: string } {
    const params = new URL(authorizationUrl).searchParams;
    const code = randomBytes(16).toString('hex');
    this.codes.set(code, {
      user,
      nonce: params.get('nonce')!,
      challenge: params.get('code_challenge')!,
      clientId: params.get('client_id')!,
    });
    return { state: params.get('state')!, code };
  }

  private async handle(
    request: import('node:http').IncomingMessage,
    response: import('node:http').ServerResponse,
  ) {
    const url = new URL(request.url!, this.issuer);
    const json = (status: number, body: unknown) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };

    if (url.pathname === '/.well-known/openid-configuration') {
      return json(200, {
        issuer: this.issuer,
        authorization_endpoint: `${this.issuer}/authorize`,
        token_endpoint: `${this.issuer}/token`,
        jwks_uri: `${this.issuer}/jwks`,
      });
    }
    if (url.pathname === '/jwks') return json(200, { keys: [this.jwk] });
    if (url.pathname === '/token' && request.method === 'POST') {
      let raw = '';
      for await (const chunk of request) raw += chunk;
      const form = new URLSearchParams(raw);
      const pending = this.codes.get(form.get('code') ?? '');
      this.codes.delete(form.get('code') ?? '');
      const verifier = form.get('code_verifier') ?? '';
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      if (
        !pending ||
        challenge !== pending.challenge ||
        form.get('client_secret') !== this.clientSecret ||
        form.get('client_id') !== pending.clientId
      ) {
        return json(400, { error: 'invalid_grant' });
      }
      const idToken = await new SignJWT({
        email: pending.user.email,
        email_verified: pending.user.emailVerified ?? true,
        name: pending.user.name,
        nonce: this.nonceOverride ?? pending.nonce,
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
        .setIssuer(this.issuer)
        .setAudience(pending.clientId)
        .setSubject(pending.user.sub)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(this.privateKey);
      return json(200, { id_token: idToken, access_token: 'unused', token_type: 'Bearer' });
    }
    json(404, { error: 'not_found' });
  }
}
