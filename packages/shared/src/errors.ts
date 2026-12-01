export const errorCodes = [
  'validation_failed',
  'unauthenticated',
  'email_not_verified',
  'invalid_token',
  'forbidden',
  'not_found',
  'conflict',
  'rate_limited',
  'cross_site_request',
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
