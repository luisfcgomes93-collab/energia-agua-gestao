import 'dotenv/config';
import { Pool } from 'pg';

async function ensureSchema() {
  const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    console.warn('[ensure-schema] DATABASE_URL ausente, a saltar.');
    return;
  }
  const requiresSsl =
    connectionString.includes('sslmode=require') ||
    connectionString.includes('neon.tech') ||
    connectionString.includes('supabase.co');

  const pool = new Pool({
    connectionString,
    ssl: requiresSsl ? { rejectUnauthorized: false } : undefined,
  });
  try {
    await pool.query('CREATE SCHEMA IF NOT EXISTS energia_agua;');
    console.log('[ensure-schema] Schema energia_agua garantido com sucesso.');
  } finally {
    await pool.end();
  }
}

ensureSchema().catch((err) => {
  console.error('[ensure-schema] Erro:', err);
  process.exit(1);
});
