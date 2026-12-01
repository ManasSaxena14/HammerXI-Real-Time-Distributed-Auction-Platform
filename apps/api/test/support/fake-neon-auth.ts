import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

type PrivateKey = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];

export interface Identity {
  id?: string;
  email: string;
  name?: string;
  emailVerified?: boolean;
}

// Stands in for Neon Auth: publishes an Ed25519 JWKS and signs tokens with Neon's claim shape
export class FakeNeonAuth {
  private server!: Server;
  private key!: PrivateKey;
  private jwk!: Record<string, unknown>;
  origin = '';
  jwksRequests = 0;

  get authUrl(): string {
    return `${this.origin}/neondb/auth`;
  }

  async start(): Promise<void> {
    const { privateKey, publicKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519' });
    this.key = privateKey;
    this.jwk = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'EdDSA', use: 'sig' };
    this.server = createServer((request, response) => {
      if (request.url === '/neondb/auth/.well-known/jwks.json') {
        this.jwksRequests++;
        response.writeHead(200, { 'content-type': 'application/json' });
        return response.end(JSON.stringify({ keys: [this.jwk] }));
      }
      response.writeHead(404).end();
    });
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.origin = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  stop(): Promise<void> {
    return new Promise((resolve) => this.server.close(() => resolve()));
  }

  async token(
    identity: Identity,
    options: {
      issuer?: string;
      audience?: string;
      expiresIn?: string;
      key?: PrivateKey;
      kid?: string;
    } = {},
  ): Promise<string> {
    const id = identity.id ?? randomUUID();
    return new SignJWT({
      id,
      email: identity.email,
      emailVerified: identity.emailVerified ?? true,
      name: identity.name ?? 'Test Player',
      role: 'authenticated',
    })
      .setProtectedHeader({ alg: 'EdDSA', kid: options.kid ?? 'test-key' })
      .setSubject(id)
      .setIssuer(options.issuer ?? this.origin)
      .setAudience(options.audience ?? this.origin)
      .setIssuedAt()
      .setExpirationTime(options.expiresIn ?? '15m')
      .sign(options.key ?? this.key);
  }
}
