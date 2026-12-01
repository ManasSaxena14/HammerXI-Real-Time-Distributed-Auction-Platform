export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const SESSION_IDLE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_ABSOLUTE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
// A refresh token presented again this soon is a second tab racing the first, not theft
export const REFRESH_REUSE_GRACE_MS = 10_000;
// How long a node trusts its cached view of a session before asking the database again
export const SESSION_STATUS_CACHE_SECONDS = 60;

export const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000;
export const RESET_PASSWORD_TTL_MS = 30 * 60 * 1000;
export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const ACCESS_COOKIE = 'hx_access';
export const REFRESH_COOKIE = 'hx_refresh';
