import { createHash, randomBytes } from 'node:crypto';

// 256 bits of entropy, safe in URLs and cookies
export const randomToken = (): string => randomBytes(32).toString('base64url');

// Tokens are stored only as SHA-256 hashes: a database leak exposes nothing usable
export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
