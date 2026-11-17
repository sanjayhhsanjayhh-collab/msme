import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { seedReferenceData } from './seed';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

async function main() {
  const port = 15599;
  const httpPort = 14099;
  process.env.NODE_ENV = 'production';
  process.env.PORT = String(httpPort);
  process.env.DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable&connection_limit=1&pgbouncer=true`;
  process.env.JWT_SECRET = 'smoke-test-secret-key-at-least-32-characters-long';

  const db = new PGlite();
  await db.waitReady;
  const migrationSql = fs.readFileSync(
    path.resolve(process.cwd(), 'prisma/migrations/20261111000000_init/migration.sql'),
    'utf8'
  );
  await db.exec(migrationSql);

  const pgServer = new PGLiteSocketServer({ db, port, host: '127.0.0.1', maxConnections: 10 });
  await pgServer.start();

  const { createApp } = await import('../backend/src/app');
  const { prisma } = await import('../backend/src/utils/prisma');

  await seedReferenceData(prisma);
  const app = createApp();

  const httpServer = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(httpPort, () => resolve(s));
  });

  try {
    const homeRes = await fetch(`http://127.0.0.1:${httpPort}/`);
    const homeHtml = await homeRes.text();
    if (homeRes.status !== 200 || !homeHtml.includes('<div id="root">')) {
      throw new Error(`Unexpected SPA response: ${homeRes.status}`);
    }

    const healthRes = await fetch(`http://127.0.0.1:${httpPort}/api/health`);
    const healthJson = (await healthRes.json()) as { success: boolean; data: { database: string } };
    if (!healthJson.success || healthJson.data.database !== 'connected') {
      throw new Error(`Health check failed: ${JSON.stringify(healthJson)}`);
    }

    const catRes = await fetch(`http://127.0.0.1:${httpPort}/api/public/business-categories`);
    const catJson = (await catRes.json()) as { success: boolean; data: Array<{ name: string }> };
    if (!catJson.success || catJson.data.length === 0) {
      throw new Error('Business categories endpoint failed');
    }

    console.log('[smoke-check] Production SPA HTTP 200 OK');
    console.log('[smoke-check] API /api/health connected to PostgreSQL OK');
    console.log(`[smoke-check] Public categories loaded: ${catJson.data.length}`);
  } finally {
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await prisma.$disconnect();
    await pgServer.stop();
    await db.close();
  }
}

main().catch((err) => {
  console.error('[smoke-check] FAILED:', err);
  process.exit(1);
});

