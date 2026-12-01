import { describe, expect, it } from 'vitest';
import { InvalidEnvError, loadEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://localhost:5432/hammerxi',
  REDIS_URL: 'redis://localhost:6379',
};

describe('loadEnv', () => {
  it('applies defaults', () => {
    expect(loadEnv(valid)).toEqual({
      ...valid,
      NODE_ENV: 'development',
      HOST: '127.0.0.1',
      PORT: 4000,
      LOG_LEVEL: 'info',
      DEPENDENCY_TIMEOUT_MS: 2000,
    });
  });

  it('converts numeric values', () => {
    const env = loadEnv({ ...valid, PORT: '8080', DEPENDENCY_TIMEOUT_MS: '500' });
    expect(env.PORT).toBe(8080);
    expect(env.DEPENDENCY_TIMEOUT_MS).toBe(500);
  });

  it('accepts a TLS Redis URL', () => {
    expect(loadEnv({ ...valid, REDIS_URL: 'rediss://cache.example.com:6380' }).REDIS_URL).toBe(
      'rediss://cache.example.com:6380',
    );
  });

  it('names every missing variable', () => {
    expect(() => loadEnv({})).toThrow(InvalidEnvError);
    expect(() => loadEnv({})).toThrow(/DATABASE_URL: is required[\s\S]*REDIS_URL: is required/);
  });

  it.each([
    ['DATABASE_URL', 'mysql://localhost/db'],
    ['REDIS_URL', 'http://localhost:6379'],
    ['PORT', '70000'],
    ['LOG_LEVEL', 'verbose'],
    ['NODE_ENV', 'staging'],
  ])('rejects an invalid %s', (name, value) => {
    expect(() => loadEnv({ ...valid, [name]: value })).toThrow(new RegExp(name));
  });

  it('never echoes a rejected value', () => {
    const secret = 'mysql://admin:s3cret@db.internal/app';
    expect(() => loadEnv({ ...valid, DATABASE_URL: secret })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('s3cret') as string }),
    );
  });
});
