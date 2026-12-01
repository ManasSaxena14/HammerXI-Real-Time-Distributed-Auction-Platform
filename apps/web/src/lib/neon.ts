import { createAuthClient } from 'better-auth/client';
import { emailOTPClient } from 'better-auth/client/plugins';

const url = import.meta.env.VITE_NEON_AUTH_URL;

export const authConfigured = Boolean(url);

// Neon Auth is a hosted Better Auth server, so the plain Better Auth client talks to it directly.
// Only the email-code plugin is loaded, which keeps the first download small.
export const auth = createAuthClient({
  baseURL: url ?? 'http://neon-auth.invalid/auth',
  plugins: [emailOTPClient()],
  fetchOptions: {
    credentials: 'include',
    onSuccess: ({ request, response }) => {
      // Neon returns the API token in a response header alongside the session
      const jwt = response.headers.get('set-auth-jwt');
      if (jwt) remember(jwt);
      else if (!request.url.toString().endsWith('/get-session')) forget();
    },
  },
});

// Tokens live for minutes; reuse one until shortly before it expires
const EXPIRY_MARGIN_MS = 60_000;
let cached: { token: string; expiresAt: number } | null = null;
let inFlight: Promise<string | null> | null = null;

function remember(token: string) {
  try {
    const segment = token.split('.')[1] ?? '';
    const payload = JSON.parse(atob(segment.replace(/-/g, '+').replace(/_/g, '/'))) as {
      exp?: number;
    };
    cached = payload.exp ? { token, expiresAt: payload.exp * 1000 } : null;
  } catch {
    cached = null;
  }
}

function forget() {
  cached = null;
}

// The API verifies this JWT against Neon's public keys. `fresh` skips the cached copy, for
// example right after the email is verified and the claims have changed.
export async function getApiToken(options: { fresh?: boolean } = {}): Promise<string | null> {
  if (!authConfigured) return null;
  if (options.fresh) forget();
  if (cached && cached.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return cached.token;

  inFlight ??= auth
    .getSession({ query: { disableCookieCache: true } })
    .then(({ data }) => {
      if (!data) forget();
      return data ? (cached?.token ?? null) : null;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

// Better Auth reports failures as { error: { message } } rather than throwing
export function authErrorMessage(
  error: { message?: string; code?: string } | null | undefined,
): string {
  if (!error) return 'Something went wrong. Please try again.';
  switch (error.code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return 'Incorrect email or password';
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'An account with this email already exists. Sign in instead.';
    case 'EMAIL_NOT_VERIFIED':
      return 'Verify your email first. We can send you a new code.';
    case 'INVALID_OTP':
      return 'That code is not right. Check it and try again.';
    case 'OTP_EXPIRED':
      return 'That code has expired. Send a new one.';
    case 'TOO_MANY_ATTEMPTS':
      return 'Too many attempts. Wait a moment and try again.';
    default:
      return error.message || 'Something went wrong. Please try again.';
  }
}
