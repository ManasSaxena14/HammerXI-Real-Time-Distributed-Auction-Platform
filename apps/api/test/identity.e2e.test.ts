import { randomUUID } from 'node:crypto';
import { generateKeyPair, SignJWT } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APP_ORIGIN,
  Browser,
  signUp,
  startTestApp,
  type TestApp,
  tokenFrom,
  uniqueEmail,
  waitForEmail,
} from './support/app.js';

let t: TestApp;

beforeAll(async () => {
  t = await startTestApp();
});

afterAll(async () => {
  await t?.close();
});

const status = async (token: string) => (await new Browser(t.app, token).get('/api/me')).statusCode;

describe('Neon Auth tokens', () => {
  it('creates a local user on first sight and returns them', async () => {
    const email = uniqueEmail('first');
    const { browser, userId } = await signUp(t, email, 'Asha Rao');

    const me = await browser.get('/api/me');
    expect(me.json()).toMatchObject({
      user: { id: userId, email, displayName: 'Asha Rao', emailVerified: true },
    });
  });

  it('requires a token on private routes, with a traceable error', async () => {
    const response = await new Browser(t.app).get('/api/me');

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({
      error: { code: 'unauthenticated', requestId: response.headers['x-request-id'] },
    });
  });

  it('rejects expired tokens and tokens for another issuer or audience', async () => {
    const identity = { email: uniqueEmail() };
    expect(await status(await t.auth.token(identity, { expiresIn: '-1m' }))).toBe(401);
    expect(await status(await t.auth.token(identity, { issuer: 'https://evil.example' }))).toBe(
      401,
    );
    expect(await status(await t.auth.token(identity, { audience: 'https://evil.example' }))).toBe(
      401,
    );
  });

  it('rejects tokens signed by anyone else, including a symmetric-key forgery', async () => {
    const { privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519' });
    const foreign = await t.auth.token({ email: uniqueEmail() }, { key: privateKey });
    const hs256 = await new SignJWT({ email: 'x@example.test' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(randomUUID())
      .setIssuer(t.auth.origin)
      .setAudience(t.auth.origin)
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode('a'.repeat(32)));

    expect(await status(foreign)).toBe(401);
    expect(await status(hs256)).toBe(401);
    expect(await status('not.a.token')).toBe(401);
  });

  it('caches the signing keys instead of fetching them on every request', async () => {
    const { browser } = await signUp(t);
    const before = t.auth.jwksRequests;
    for (let i = 0; i < 5; i++) await browser.get('/api/me');

    expect(t.auth.jwksRequests).toBe(before);
  });

  it('follows email changes and verification from Neon', async () => {
    const id = randomUUID();
    const first = uniqueEmail('before');
    const second = uniqueEmail('after');
    await signUp(t, first, 'Mover', { id, emailVerified: false });
    const { browser } = await signUp(t, second, 'Mover', { id, emailVerified: true });

    expect((await browser.get('/api/me')).json()).toMatchObject({
      user: { id, email: second, emailVerified: true },
    });
  });

  it('keeps a name the user set here when Neon sends a different one', async () => {
    const id = randomUUID();
    const email = uniqueEmail('named');
    const { browser } = await signUp(t, email, 'Original Name', { id, emailVerified: false });
    expect((await browser.patch('/api/me', { displayName: 'Chosen Name' })).statusCode).toBe(200);

    // A changed claim forces a fresh write to the local copy
    const later = await signUp(t, email, 'Name From Google', { id, emailVerified: true });
    expect((await later.browser.get('/api/me')).json()).toMatchObject({
      user: { displayName: 'Chosen Name', emailVerified: true },
    });
  });
});

describe('invitations need a verified address', () => {
  it('refuses an unverified account and accepts once Neon has verified it', async () => {
    const owner = await signUp(t);
    const org = (await owner.browser.post('/api/orgs', { name: 'Verified League' })).json<{
      organization: { id: string };
    }>().organization;
    const email = uniqueEmail('invitee');
    const id = randomUUID();
    await owner.browser.post(`/api/orgs/${org.id}/invitations`, { email, role: 'viewer' });
    const token = tokenFrom(await waitForEmail(t.mailbox, email));
    expect((await waitForEmail(t.mailbox, email)).text).toContain(
      `${APP_ORIGIN}/invitations#token=`,
    );

    const unverified = await signUp(t, email, 'Invitee', { id, emailVerified: false });
    const refused = await unverified.browser.post('/api/invitations/accept', { token });
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toMatchObject({ error: { code: 'email_not_verified' } });

    const verified = await signUp(t, email, 'Invitee', { id, emailVerified: true });
    expect((await verified.browser.post('/api/invitations/accept', { token })).statusCode).toBe(
      200,
    );
  });
});
