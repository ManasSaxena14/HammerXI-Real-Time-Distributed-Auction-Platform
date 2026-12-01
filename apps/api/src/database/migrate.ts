import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { databaseEnvSchema, parseEnv } from '../config/env.js';

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

async function main(): Promise<void> {
  const { DATABASE_URL } = parseEnv(databaseEnvSchema, process.env);
  const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder });
    console.log('Database migrations applied.');
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
