export const errorCodes = [
  'validation_failed',
  'unauthenticated',
  'session_expired',
  'invalid_credentials',
  'email_not_verified',
  'invalid_token',
  'refresh_in_progress',
  'forbidden',
  'not_found',
  'conflict',
  'rate_limited',
  'cross_site_request',
  'provider_unavailable',
  'internal_error',
] as const;

export type ErrorCode = (typeof errorCodes)[number];

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    fields?: Record<string, string>;
    requestId?: string;
  };
}
