import { execSync } from 'child_process';

const hasDb = Boolean(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL);

if (hasDb) {
  console.log('[vercel-build] DATABASE_URL detetada — a preparar schema energia_agua e seed...');
  execSync('npx tsx src/db/ensure-schema.ts', { stdio: 'inherit' });
  execSync('npx drizzle-kit push --force', { stdio: 'inherit' });
  execSync('npx tsx src/db/seed.ts', { stdio: 'inherit' });
} else {
  console.warn(
    '[vercel-build] DATABASE_URL ainda não configurada neste projeto Vercel. A compilar Next.js sem migração (ligue o Neon Postgres no painel Storage da Vercel e faça Redeploy).'
  );
}

execSync('npx next build', { stdio: 'inherit' });
