import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

type DbInstance = ReturnType<typeof createDb>;

function createPool() {
  const connectionString = process.env.DATABASE_URL_POOLED ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL não configurada.');
  }
  const requiresSsl =
    connectionString.includes('sslmode=require') ||
    connectionString.includes('neon.tech') ||
    connectionString.includes('supabase.co');

  return new Pool({
    connectionString,
    ssl: requiresSsl ? { rejectUnauthorized: false } : undefined,
    max: 10,
  });
}

function createDb(pool: Pool) {
  return drizzle(pool, { schema });
}

declare global {
  var __eaPool: Pool | undefined;
  var __eaDb: DbInstance | undefined;
}

export function getPgPool(): Pool {
  if (!globalThis.__eaPool) {
    globalThis.__eaPool = createPool();
  }
  return globalThis.__eaPool;
}

export function getDb(): DbInstance {
  if (!globalThis.__eaDb) {
    globalThis.__eaDb = createDb(getPgPool());
  }
  return globalThis.__eaDb;
}

export * from './schema';
