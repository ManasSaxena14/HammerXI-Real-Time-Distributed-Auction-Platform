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
  'login:ip': { capacity: 20, refillMs: 5 * MINUTE, key: 'ip' },
  'login:email': { capacity: 6, refillMs: 15 * MINUTE, key: 'email' },
  'register:ip': { capacity: 6, refillMs: HOUR, key: 'ip' },
  'email:ip': { capacity: 6, refillMs: 15 * MINUTE, key: 'ip' },
  'email:address': { capacity: 3, refillMs: HOUR, key: 'email' },
  'token:ip': { capacity: 20, refillMs: 15 * MINUTE, key: 'ip' },
  'refresh:ip': { capacity: 60, refillMs: 5 * MINUTE, key: 'ip' },
  'oauth:ip': { capacity: 20, refillMs: 15 * MINUTE, key: 'ip' },
  'invite:user': { capacity: 30, refillMs: HOUR, key: 'user' },
  'password:user': { capacity: 5, refillMs: 15 * MINUTE, key: 'user' },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitPolicyName = keyof typeof rateLimitPolicies;
