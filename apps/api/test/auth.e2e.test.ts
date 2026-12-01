import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APP_ORIGIN,
  Browser,
  PASSWORD,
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

const errorCode = (response: { json(): unknown }) =>
  (response.json() as { error: { code: string } }).error.code;

describe('registration and email verification', () => {
  it('signs the user in once they confirm their address', async () => {
    const { browser, email } = await signUp(t, uniqueEmail(), 'Asha Rao');

    const me = await browser.get('/api/me');
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({
      user: { email, displayName: 'Asha Rao', hasPassword: true },
    });
  });

  it('sets hardened session cookies scoped to the API', async () => {
    const { browser } = await signUp(t);
    const access = browser.cookies.get('hx_access')!.attributes.toLowerCase();
    const refresh = browser.cookies.get('hx_refresh')!.attributes.toLowerCase();

    expect(access).toContain('httponly');
    expect(access).toContain('samesite=lax');
    expect(access).toContain('path=/api');
    expect(refresh).toContain('httponly');
    expect(refresh).toContain('path=/api/auth');
  });

  it('refuses to sign in before the address is confirmed, without leaking other accounts', async () => {
    const browser = new Browser(t.app);
    const email = uniqueEmail();
    await browser.post('/api/auth/register', { email, displayName: 'Dev', password: PASSWORD });

    const pending = await browser.post('/api/auth/login', { email, password: PASSWORD });
    const wrong = await browser.post('/api/auth/login', { email, password: 'not the password' });
    const unknown = await browser.post('/api/auth/login', {
      email: uniqueEmail(),
      password: PASSWORD,
    });

    expect(pending.statusCode).toBe(403);
    expect(errorCode(pending)).toBe('email_not_verified');
    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(unknown.json()).toMatchObject({
      error: { message: wrong.json<{ error: { message: string } }>().error.message },
    });
  });

  it('answers the same for an existing account and emails its owner instead', async () => {
    const { email } = await signUp(t);
    const stranger = new Browser(t.app);

    const response = await stranger.post('/api/auth/register', {
      email,
      displayName: 'Impostor',
      password: 'a different password',
    });
    expect(response.statusCode).toBe(202);
    await waitForEmail(t.mailbox, email, (m) => m.subject.includes('already have'));

    const login = await stranger.post('/api/auth/login', {
      email,
      password: 'a different password',
    });
    expect(login.statusCode).toBe(401);
  });

  it('gives the account to whoever controls the inbox, not whoever registered first', async () => {
    const email = uniqueEmail('victim');
    const attacker = new Browser(t.app);
    const victim = new Browser(t.app);
    await attacker.post('/api/auth/register', {
      email,
      displayName: 'Attacker',
      password: 'attacker password 1',
    });
    await victim.post('/api/auth/register', {
      email,
      displayName: 'Victim',
      password: 'victim password 22',
    });
    await waitForEmail(
      t.mailbox,
      email,
      (m) => m.subject.includes('Confirm') && m.text.includes('Victim'),
    );
    const victimLink = t.mailbox.sent
      .filter((m) => m.to === email && m.text.includes('Victim'))
      .at(-1)!;

    expect(
      (await victim.post('/api/auth/verify-email', { token: tokenFrom(victimLink) })).statusCode,
    ).toBe(200);
    const asAttacker = await new Browser(t.app).post('/api/auth/login', {
      email,
      password: 'attacker password 1',
    });
    const asVictim = await new Browser(t.app).post('/api/auth/login', {
      email,
      password: 'victim password 22',
    });

    expect(asAttacker.statusCode).toBe(401);
    expect(asVictim.statusCode).toBe(200);
  });

  it('accepts a confirmation link only once', async () => {
    const email = uniqueEmail();
    const browser = new Browser(t.app);
    await browser.post('/api/auth/register', { email, displayName: 'Once', password: PASSWORD });
    const token = tokenFrom(await waitForEmail(t.mailbox, email));

    expect((await browser.post('/api/auth/verify-email', { token })).statusCode).toBe(200);
    const again = await browser.post('/api/auth/verify-email', { token });
    expect(again.statusCode).toBe(400);
    expect(errorCode(again)).toBe('invalid_token');
  });

  it('reports invalid fields with their messages', async () => {
    const response = await new Browser(t.app).post('/api/auth/register', {
      email: 'not-an-email',
      displayName: '',
      password: 'short',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: {
        code: 'validation_failed',
        fields: {
          email: expect.any(String),
          displayName: expect.any(String),
          password: expect.any(String),
        },
      },
    });
  });
});

describe('sessions', () => {
  const ageRefreshToken = (sessionTokenValue: string) =>
    t.db.query(
      `UPDATE refresh_tokens SET used_at = now() - interval '1 minute'
       WHERE token_hash = encode(sha256($1::bytea), 'hex')`,
      [sessionTokenValue],
    );

  it('rotates the refresh token on every use', async () => {
    const { browser } = await signUp(t);
    const before = browser.cookies.get('hx_refresh')!.value;

    const refreshed = await browser.post('/api/auth/refresh');

    expect(refreshed.statusCode).toBe(200);
    expect(browser.cookies.get('hx_refresh')!.value).not.toBe(before);
    expect((await browser.get('/api/me')).statusCode).toBe(200);
  });

  it('treats a second tab refreshing at the same moment as a race, not theft', async () => {
    const { browser } = await signUp(t);
    const otherTab = browser.clone();
    await browser.post('/api/auth/refresh');

    const racing = await otherTab.post('/api/auth/refresh');
    expect(racing.statusCode).toBe(409);
    expect(errorCode(racing)).toBe('refresh_in_progress');
    expect((await browser.get('/api/me')).statusCode).toBe(200);
  });

  it('ends the whole session when a spent refresh token is replayed', async () => {
    const { browser } = await signUp(t);
    const thief = browser.clone();
    const stolen = thief.cookies.get('hx_refresh')!.value;
    await browser.post('/api/auth/refresh');
    await ageRefreshToken(stolen);

    const replay = await thief.post('/api/auth/refresh');

    expect(replay.statusCode).toBe(401);
    expect((await browser.get('/api/me')).statusCode).toBe(401);
    expect((await browser.post('/api/auth/refresh')).statusCode).toBe(401);
  });

  it('stops an access token the moment its session signs out', async () => {
    const { browser } = await signUp(t);
    const copy = browser.clone();
    expect((await copy.get('/api/me')).statusCode).toBe(200);

    expect((await browser.post('/api/auth/logout')).statusCode).toBe(204);

    expect(browser.cookies.has('hx_access')).toBe(false);
    expect((await copy.get('/api/me')).statusCode).toBe(401);
    expect((await copy.post('/api/auth/refresh')).statusCode).toBe(401);
  });

  it('lists devices and signs out a chosen one', async () => {
    const { browser, email } = await signUp(t);
    const laptop = new Browser(t.app);
    await laptop.post('/api/auth/login', { email, password: PASSWORD });

    const listed = (await browser.get('/api/me/sessions')).json<{
      sessions: { id: string; current: boolean }[];
    }>();
    expect(listed.sessions).toHaveLength(2);
    const other = listed.sessions.find((session) => !session.current)!;

    expect((await browser.delete(`/api/me/sessions/${other.id}`)).statusCode).toBe(204);
    expect((await laptop.get('/api/me')).statusCode).toBe(401);
    expect((await browser.get('/api/me')).statusCode).toBe(200);
  });

  it('does not let one user sign out another user’s session', async () => {
    const owner = await signUp(t);
    const other = await signUp(t);
    const { sessions } = (await owner.browser.get('/api/me/sessions')).json<{
      sessions: { id: string }[];
    }>();

    const attempt = await other.browser.delete(`/api/me/sessions/${sessions[0]!.id}`);
    expect(attempt.statusCode).toBe(404);
    expect((await owner.browser.get('/api/me')).statusCode).toBe(200);
  });

  it('requires a session for private routes, with a traceable error', async () => {
    const response = await new Browser(t.app).get('/api/me');

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({
      error: { code: 'unauthenticated', requestId: response.headers['x-request-id'] },
    });
  });
});

describe('passwords', () => {
  it('resets a forgotten password and signs out every device', async () => {
    const { browser, email } = await signUp(t);
    const stranger = new Browser(t.app);

    expect((await stranger.post('/api/auth/forgot-password', { email })).statusCode).toBe(202);
    const token = tokenFrom(
      await waitForEmail(t.mailbox, email, (m) => m.subject.includes('Reset')),
    );
    const reset = await stranger.post('/api/auth/reset-password', {
      token,
      password: 'a brand new password',
    });

    expect(reset.statusCode).toBe(204);
    expect((await browser.get('/api/me')).statusCode).toBe(401);
    expect(
      (await stranger.post('/api/auth/login', { email, password: 'a brand new password' }))
        .statusCode,
    ).toBe(200);
    expect(
      (await stranger.post('/api/auth/reset-password', { token, password: 'yet another password' }))
        .statusCode,
    ).toBe(400);
    await waitForEmail(t.mailbox, email, (m) => m.subject.includes('was changed'));
  });

  it('sends no reset email to an unknown address but answers the same', async () => {
    const email = uniqueEmail('nobody');
    const response = await new Browser(t.app).post('/api/auth/forgot-password', { email });

    expect(response.statusCode).toBe(202);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(t.mailbox.sent.some((m) => m.to === email)).toBe(false);
  });

  it('changes the password and signs out other devices only', async () => {
    const { browser, email } = await signUp(t);
    const phone = new Browser(t.app);
    await phone.post('/api/auth/login', { email, password: PASSWORD });

    const wrong = await browser.post('/api/me/password', {
      currentPassword: 'not it at all',
      newPassword: 'another fine password',
    });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.json()).toMatchObject({
      error: { fields: { currentPassword: expect.any(String) } },
    });

    const changed = await browser.post('/api/me/password', {
      currentPassword: PASSWORD,
      newPassword: 'another fine password',
    });
    expect(changed.statusCode).toBe(204);
    expect((await browser.get('/api/me')).statusCode).toBe(200);
    expect((await phone.get('/api/me')).statusCode).toBe(401);
  });
});

describe('abuse protection', () => {
  it('slows down repeated guesses at one account', async () => {
    const { email } = await signUp(t);
    const attacker = new Browser(t.app);
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 8; attempt++) {
      statuses.push(
        (await attacker.post('/api/auth/login', { email, password: `guess ${attempt}xx` }))
          .statusCode,
      );
    }

    expect(statuses.slice(0, 6).every((status) => status === 401)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
    const limited = await attacker.post('/api/auth/login', { email, password: PASSWORD });
    expect(limited.statusCode).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('shares one budget across concurrent requests', async () => {
    const browser = new Browser(t.app);
    const email = uniqueEmail('burst');
    const results = await Promise.all(
      Array.from({ length: 12 }, () => browser.post('/api/auth/forgot-password', { email })),
    );
    const accepted = results.filter((r) => r.statusCode === 202).length;

    expect(accepted).toBe(3);
  });

  it('rejects state changes started by another site', async () => {
    const { browser } = await signUp(t);

    const forged = await browser.request(
      'PATCH',
      '/api/me',
      { displayName: 'Hacked' },
      {
        origin: 'https://evil.example',
      },
    );
    const fetchMetadata = await browser.request(
      'PATCH',
      '/api/me',
      { displayName: 'Hacked' },
      {
        'sec-fetch-site': 'cross-site',
      },
    );
    const sameSite = await browser.request(
      'PATCH',
      '/api/me',
      { displayName: 'Renamed' },
      {
        origin: APP_ORIGIN,
        'sec-fetch-site': 'same-origin',
      },
    );

    expect(forged.statusCode).toBe(403);
    expect(errorCode(forged)).toBe('cross_site_request');
    expect(fetchMetadata.statusCode).toBe(403);
    expect(sameSite.statusCode).toBe(200);
  });

  it('sends security headers', async () => {
    const response = await new Browser(t.app).get('/api/health/live');

    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
