import { describe, expect, it } from 'vitest';
import { InvalidEnvError, loadEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://localhost:5432/hammerxi',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 'x'.repeat(32),
};

describe('loadEnv', () => {
  it('applies defaults', () => {
    expect(loadEnv(valid)).toEqual({
      ...valid,
      NODE_ENV: 'development',
      HOST: '127.0.0.1',
      PORT: 4000,
      REDIS_KEY_PREFIX: 'hx:',
      LOG_LEVEL: 'info',
      DEPENDENCY_TIMEOUT_MS: 2000,
      TRUST_PROXY: false,
      APP_ORIGIN: 'http://localhost:5173',
      EMAIL_TRANSPORT: 'log',
      EMAIL_FROM: 'HammerXI <no-reply@hammerxi.local>',
      EMAIL_POLL_INTERVAL_MS: 2000,
      GOOGLE_ISSUER: 'https://accounts.google.com',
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
    expect(() => loadEnv({})).toThrow(
      /DATABASE_URL: is required[\s\S]*REDIS_URL: is required[\s\S]*JWT_SECRET: is required/,
    );
  });

  it.each([
    ['DATABASE_URL', 'mysql://localhost/db'],
    ['REDIS_URL', 'http://localhost:6379'],
    ['PORT', '70000'],
    ['LOG_LEVEL', 'verbose'],
    ['NODE_ENV', 'staging'],
    ['JWT_SECRET', 'too-short'],
    ['APP_ORIGIN', 'ftp://example.com'],
    ['TRUST_PROXY', 'yes'],
  ])('rejects an invalid %s', (name, value) => {
    expect(() => loadEnv({ ...valid, [name]: value })).toThrow(new RegExp(name));
  });

  it('never echoes a rejected value', () => {
    const secret = 'mysql://admin:s3cret@db.internal/app';
    expect(() => loadEnv({ ...valid, DATABASE_URL: secret })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('s3cret') as string }),
    );
  });

  it('normalises the app origin', () => {
    expect(loadEnv({ ...valid, APP_ORIGIN: 'https://hammerxi.app/path/' }).APP_ORIGIN).toBe(
      'https://hammerxi.app',
    );
  });

  it('requires SMTP settings when sending real email', () => {
    expect(() => loadEnv({ ...valid, EMAIL_TRANSPORT: 'smtp' })).toThrow(/SMTP_URL/);
  });

  it('requires both Google credentials or neither', () => {
    expect(() => loadEnv({ ...valid, GOOGLE_CLIENT_ID: 'id' })).toThrow(/GOOGLE_CLIENT_SECRET/);
  });

  it('refuses unsafe production settings', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production' })).toThrow(
      /EMAIL_TRANSPORT[\s\S]*APP_ORIGIN/,
    );
  });
});
