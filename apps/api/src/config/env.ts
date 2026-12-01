import { z } from 'zod';

const connectionUrl = (protocols: string[]) =>
  z.url({
    protocol: new RegExp(`^(${protocols.join('|')})$`),
    error: `must be a ${protocols.join(':// or ')}:// URL`,
  });

export const databaseEnvSchema = z.object({
  DATABASE_URL: connectionUrl(['postgres', 'postgresql']),
});

const envSchema = databaseEnvSchema.extend({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(0).max(65535).default(4000),
  REDIS_URL: connectionUrl(['redis', 'rediss']),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DEPENDENCY_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(2000),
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
