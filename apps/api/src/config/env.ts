import { z } from 'zod';

const connectionUrl = (protocols: string[]) =>
  z.url({
    protocol: new RegExp(`^(${protocols.join('|')})$`),
    error: `must be a ${protocols.join(':// or ')}:// URL`,
  });

export const databaseEnvSchema = z.object({
  DATABASE_URL: connectionUrl(['postgres', 'postgresql']),
});

const booleanFlag = z.enum(['true', 'false']).transform((value) => value === 'true');

const envSchema = databaseEnvSchema
  .extend({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('127.0.0.1'),
    PORT: z.coerce.number().int().min(0).max(65535).default(4000),
    REDIS_URL: connectionUrl(['redis', 'rediss']),
    REDIS_KEY_PREFIX: z
      .string()
      .regex(/^[a-z0-9:_-]{1,32}$/, 'must be 1-32 lowercase letters, digits or :_-')
      .default('hx:'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DEPENDENCY_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(2000),
    TRUST_PROXY: booleanFlag.default(false),

    APP_ORIGIN: connectionUrl(['http', 'https'])
      .transform((value) => new URL(value).origin)
      .default('http://localhost:5173'),
    JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),

    EMAIL_TRANSPORT: z.enum(['log', 'smtp', 'memory']).default('log'),
    SMTP_URL: connectionUrl(['smtp', 'smtps']).optional(),
    EMAIL_FROM: z.string().min(3).default('HammerXI <no-reply@hammerxi.local>'),
    EMAIL_POLL_INTERVAL_MS: z.coerce.number().int().min(20).max(60_000).default(2000),

    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    GOOGLE_ISSUER: connectionUrl(['http', 'https']).default('https://accounts.google.com'),
  })
  .superRefine((env, ctx) => {
    const fail = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (env.EMAIL_TRANSPORT === 'smtp' && !env.SMTP_URL) {
      fail('SMTP_URL', 'is required when EMAIL_TRANSPORT is smtp');
    }
    if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
      fail('GOOGLE_CLIENT_SECRET', 'must be set together with GOOGLE_CLIENT_ID');
    }
    if (env.NODE_ENV === 'production') {
      if (env.EMAIL_TRANSPORT !== 'smtp') fail('EMAIL_TRANSPORT', 'must be smtp in production');
      if (!env.APP_ORIGIN.startsWith('https://'))
        fail('APP_ORIGIN', 'must use https in production');
    }
  });

export type Env = z.infer<typeof envSchema>;

export class InvalidEnvError extends Error {
  override name = 'InvalidEnvError';
}

// Reports variable names and rules only, so secrets never reach the logs
export function parseEnv<T extends z.ZodType>(schema: T, source: NodeJS.ProcessEnv): z.output<T> {
  const result = schema.safeParse(source);
  if (result.success) return result.data;

  const problems = result.error.issues.map((issue) => {
    const name = issue.path.join('.');
    return `  ${name}: ${source[name] === undefined ? 'is required' : issue.message}`;
  });
  throw new InvalidEnvError(`Invalid environment configuration:\n${problems.join('\n')}`);
}

export const loadEnv = (source: NodeJS.ProcessEnv): Env => parseEnv(envSchema, source);
