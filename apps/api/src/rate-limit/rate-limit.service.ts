import { Injectable, Logger } from '@nestjs/common';
import { hashToken } from '../common/crypto.js';
import { RedisService } from '../redis/redis.service.js';
import { type RateLimitPolicyName, rateLimitPolicies } from './policies.js';
import { TOKEN_BUCKET_SCRIPT } from './token-bucket.js';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);

  constructor(private readonly redis: RedisService) {}

  async consume(name: RateLimitPolicyName, subject: string): Promise<RateLimitResult> {
    const policy = rateLimitPolicies[name];
    // Subjects such as email addresses are hashed so Redis never holds personal data
    const key = `rl:${name}:${hashToken(subject.toLowerCase()).slice(0, 32)}`;
    const interval = policy.refillMs / policy.capacity;
    try {
      const [allowed, remaining, wait] = (await this.redis.client.eval(
        TOKEN_BUCKET_SCRIPT,
        1,
        key,
        policy.capacity,
        interval,
        1,
      )) as [number, number, number];
      return { allowed: allowed === 1, remaining, retryAfterMs: wait };
    } catch (error) {
      // Fail open: an unavailable limiter must not lock everyone out of signing in
      this.logger.warn(`Rate limiter unavailable: ${(error as Error).message}`);
      return { allowed: true, remaining: policy.capacity, retryAfterMs: 0 };
    }
  }
}
