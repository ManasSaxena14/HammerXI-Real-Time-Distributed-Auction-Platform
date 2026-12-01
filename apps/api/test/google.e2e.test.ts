import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeGoogle } from './support/fake-google.js';
import {
  APP_ORIGIN,
  Browser,
  PASSWORD,
  signUp,
  startTestApp,
  type TestApp,
  uniqueEmail,
} from './support/app.js';

let t: TestApp;
const google = new FakeGoogle();

beforeAll(async () => {
  await google.start();
  t = await startTestApp({
    GOOGLE_CLIENT_ID: google.clientId,
    GOOGLE_CLIENT_SECRET: google.clientSecret,
    GOOGLE_ISSUER: google.issuer,
  });
});

afterAll(async () => {
  await t?.close();
  await google.stop();
});

// Starts sign-in, lets the fake provider approve it, and returns the callback response
async function signInWithGoogle(
  browser: Browser,
  user: { sub: string; email: string; name?: string },
) {
  const start = await browser.get('/api/auth/google/start');
  expect(start.statusCode).toBe(302);
  const { state, code } = google.approve(start.headers.location!, user);
  return browser.get(`/api/auth/google/callback?state=${state}&code=${code}`);
}

const sub = () => `google-${Math.random().toString(36).slice(2)}`;

describe('Google sign-in', () => {
  it('advertises itself when configured', async () => {
    expect((await new Browser(t.app).get('/api/auth/providers')).json()).toEqual({ google: true });
  });

  it('sends the browser to Google with PKCE, state and nonce', async () => {
    const start = await new Browser(t.app).get('/api/auth/google/start');
    const url = new URL(start.headers.location!);

    expect(url.origin + url.pathname).toBe(`${google.issuer}/authorize`);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('redirect_uri')).toBe(`${APP_ORIGIN}/api/auth/google/callback`);
    for (const param of ['state', 'nonce', 'code_challenge']) {
      expect(url.searchParams.get(param)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
  });

  it('creates a verified account for a new Google user', async () => {
    const browser = new Browser(t.app);
    const email = uniqueEmail('google');
    const callback = await signInWithGoogle(browser, { sub: sub(), email, name: 'Kavya Iyer' });

    expect(callback.headers.location).toBe(`${APP_ORIGIN}/`);
    expect((await browser.get('/api/me')).json()).toMatchObject({
      user: { email, displayName: 'Kavya Iyer', hasPassword: false },
    });
  });

  it('links Google to an existing verified account', async () => {
    const { email, userId } = await signUp(t);
    const browser = new Browser(t.app);
    await signInWithGoogle(browser, { sub: sub(), email });

    expect((await browser.get('/api/me')).json()).toMatchObject({
      user: { id: userId, hasPassword: true },
    });
  });

  it('takes over an unverified signup, discarding the password someone else chose', async () => {
    const email = uniqueEmail('claimed');
    await new Browser(t.app).post('/api/auth/register', {
      email,
      displayName: 'Squatter',
      password: PASSWORD,
    });
    const owner = new Browser(t.app);
    await signInWithGoogle(owner, { sub: sub(), email });

    expect((await owner.get('/api/me')).json()).toMatchObject({
      user: { email, hasPassword: false },
    });
    expect(
      (await new Browser(t.app).post('/api/auth/login', { email, password: PASSWORD })).statusCode,
    ).toBe(401);
  });

  it('rejects a replayed state', async () => {
    const browser = new Browser(t.app);
    const start = await browser.get('/api/auth/google/start');
    const { state, code } = google.approve(start.headers.location!, {
      sub: sub(),
      email: uniqueEmail(),
    });
    await browser.get(`/api/auth/google/callback?state=${state}&code=${code}`);

    const replay = await new Browser(t.app).get(
      `/api/auth/google/callback?state=${state}&code=${code}`,
    );
    expect(replay.headers.location).toBe(`${APP_ORIGIN}/sign-in?error=google`);
  });

  it('rejects an ID token issued for another sign-in', async () => {
    google.nonceOverride = 'a-different-nonce';
    try {
      const browser = new Browser(t.app);
      const callback = await signInWithGoogle(browser, { sub: sub(), email: uniqueEmail() });
      expect(callback.headers.location).toBe(`${APP_ORIGIN}/sign-in?error=google`);
      expect(browser.cookies.has('hx_access')).toBe(false);
    } finally {
      google.nonceOverride = undefined;
    }
  });
});
