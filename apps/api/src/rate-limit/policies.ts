export interface RateLimitPolicy {
  // Requests allowed in a burst
  capacity: number;
  // Time for the whole bucket to refill
  refillMs: number;
  key: 'ip' | 'email' | 'user';
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const rateLimitPolicies = {
  'token:ip': { capacity: 20, refillMs: 15 * MINUTE, key: 'ip' },
  'invite:user': { capacity: 30, refillMs: HOUR, key: 'user' },
  'guest:ip': { capacity: 5, refillMs: HOUR, key: 'ip' },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitPolicyName = keyof typeof rateLimitPolicies;
