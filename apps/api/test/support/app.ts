import { randomBytes, randomInt } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import pg from 'pg';
import { createApp } from '../../src/app.factory.js';
import { loadEnv } from '../../src/config/env.js';
import { EmailTransport, type OutgoingEmail } from '../../src/email/transport.js';
import type { MemoryTransport } from '../../src/email/transports.js';

export const APP_ORIGIN = 'http://localhost:5173';

export interface TestApp {
  app: NestFastifyApplication;
  mailbox: MemoryTransport;
  db: pg.Pool;
  close(): Promise<void>;
}

// Requires running PostgreSQL and Redis servers (see README). Each app gets its own Redis
// key prefix, so rate limits and caches never leak between test files.
export async function startTestApp(overrides: NodeJS.ProcessEnv = {}): Promise<TestApp> {
  const env = loadEnv({
    JWT_SECRET: 'test-secret-that-is-at-least-32-characters',
    ...process.env,
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    APP_ORIGIN,
    EMAIL_TRANSPORT: 'memory',
    EMAIL_POLL_INTERVAL_MS: '50',
    REDIS_KEY_PREFIX: `test:${randomBytes(4).toString('hex')}:`,
    ...overrides,
  });
  const app = await createApp(env);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const db = new pg.Pool({ connectionString: env.DATABASE_URL, max: 2 });
  return {
    app,
    mailbox: app.get<EmailTransport, MemoryTransport>(EmailTransport),
    db,
    async close() {
      await app.close();
      await db.end();
    },
  };
}

export const uniqueEmail = (label = 'user') =>
  `${label}.${randomBytes(5).toString('hex')}@example.test`;

export async function waitForEmail(
  mailbox: MemoryTransport,
  to: string,
  match: (email: OutgoingEmail) => boolean = () => true,
  timeoutMs = 4000,
): Promise<OutgoingEmail> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = mailbox.sent.filter((email) => email.to === to && match(email)).at(-1);
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`No email to ${to} within ${timeoutMs} ms`);
}

export const tokenFrom = (email: OutgoingEmail): string => {
  const match = /#token=([A-Za-z0-9_-]{43})/.exec(email.text);
  if (!match) throw new Error(`No token in email: ${email.subject}`);
  return match[1]!;
};

interface StoredCookie {
  value: string;
  attributes: string;
}

// A browser stand-in: keeps cookies, sends them back, and comes from its own IP address
export class Browser {
  readonly cookies = new Map<string, StoredCookie>();
  readonly ip = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;

  constructor(private readonly app: NestFastifyApplication) {}

  async request(
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    url: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) {
    const cookie = [...this.cookies].map(([name, { value }]) => `${name}=${value}`).join('; ');
    const response = await this.app.inject({
      method,
      url,
      remoteAddress: this.ip,
      headers: {
        ...(cookie && { cookie }),
        ...(body !== undefined && { 'content-type': 'application/json' }),
        'user-agent': 'TestBrowser/1.0',
        ...headers,
      },
      ...(body !== undefined && { payload: JSON.stringify(body) }),
    });
    const setCookie = response.headers['set-cookie'];
    for (const header of Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : []) {
      const [pair, ...attributes] = header.split(';');
      const index = pair!.indexOf('=');
      const name = pair!.slice(0, index).trim();
      const value = pair!.slice(index + 1).trim();
      const expired = /max-age=0|expires=thu, 01 jan 1970/i.test(header);
      if (!value || expired) this.cookies.delete(name);
      else this.cookies.set(name, { value, attributes: attributes.join(';').trim() });
    }
    return response;
  }

  get = (url: string) => this.request('GET', url);
  post = (url: string, body: unknown = {}) => this.request('POST', url, body);
  patch = (url: string, body: unknown) => this.request('PATCH', url, body);
  delete = (url: string, body?: unknown) => this.request('DELETE', url, body);

  clone(): Browser {
    const copy = new Browser(this.app);
    for (const [name, cookie] of this.cookies) copy.cookies.set(name, { ...cookie });
    return copy;
  }
}

export const PASSWORD = 'correct horse battery';

// Registers, follows the confirmation link and returns a signed-in browser
export async function signUp(
  testApp: TestApp,
  email = uniqueEmail(),
  displayName = 'Test Player',
  password = PASSWORD,
): Promise<{ browser: Browser; email: string; userId: string }> {
  const browser = new Browser(testApp.app);
  const registered = await browser.post('/api/auth/register', { email, displayName, password });
  if (registered.statusCode !== 202) throw new Error(`Register failed: ${registered.body}`);
  const message = await waitForEmail(testApp.mailbox, email, (m) => m.subject.includes('Confirm'));
  const verified = await browser.post('/api/auth/verify-email', { token: tokenFrom(message) });
  if (verified.statusCode !== 200) throw new Error(`Verify failed: ${verified.body}`);
  return { browser, email, userId: verified.json<{ user: { id: string } }>().user.id };
}
