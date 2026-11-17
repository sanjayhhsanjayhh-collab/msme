import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { PrismaClient } from '@prisma/client';
import { seedReferenceData } from './seed';

dotenv.config();

async function ensureMigrations(db: PGlite) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id"                    VARCHAR(36) PRIMARY KEY NOT NULL,
      "checksum"              VARCHAR(64) NOT NULL,
      "finished_at"           TIMESTAMPTZ,
      "migration_name"        VARCHAR(255) NOT NULL,
      "logs"                  TEXT,
      "rolled_back_at"        TIMESTAMPTZ,
      "started_at"            TIMESTAMPTZ NOT NULL DEFAULT now(),
      "applied_steps_count"   INTEGER NOT NULL DEFAULT 0
    );
  `);

  const migrationsDir = path.resolve(process.cwd(), 'prisma/migrations');
  if (!fs.existsSync(migrationsDir)) return;

  const entries = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const appliedRows = await db.query<{ migration_name: string }>(
    `SELECT migration_name FROM "_prisma_migrations" WHERE rolled_back_at IS NULL AND finished_at IS NOT NULL`
  );
  const applied = new Set(appliedRows.rows.map((r) => r.migration_name));

  for (const dirName of entries) {
    if (applied.has(dirName)) continue;
    const sqlPath = path.join(migrationsDir, dirName, 'migration.sql');
    if (!fs.existsSync(sqlPath)) continue;
    const sql = fs.readFileSync(sqlPath, 'utf8');
    const checksum = crypto.createHash('sha256').update(sql).digest('hex');
    await db.exec(sql);
    await db.query(
      `INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "applied_steps_count") VALUES ($1, $2, now(), $3, 1)`,
      [crypto.randomUUID(), checksum, dirName]
    );
    console.log(`[local-pg] Applied migration: ${dirName}`);
  }
}

async function main() {
  const port = Number(process.env.LOCAL_PG_PORT || 5432);
  const dataDir = path.resolve(process.cwd(), process.env.LOCAL_PG_DATA_DIR || './prisma/dev-pg-data');
  fs.mkdirSync(dataDir, { recursive: true });

  const db = new PGlite(dataDir);
  await db.waitReady;
  await ensureMigrations(db);

  const server = new PGLiteSocketServer({
    db,
    port,
    host: '127.0.0.1',
    maxConnections: 25,
  });

  await server.start();
  const dbUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable&connection_limit=1&pgbouncer=true`;
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  try {
    const existingCats = await prisma.businessCategory.count();
    if (existingCats === 0) {
      await seedReferenceData(prisma);
      console.log('[local-pg] Seeded default business categories and compliance rules.');
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log(`[local-pg] PostgreSQL wire-protocol server listening on 127.0.0.1:${port}`);
  console.log(`[local-pg] Data directory: ${dataDir}`);
  console.log(`[local-pg] DATABASE_URL=${dbUrl}`);

  const shutdown = async () => {
    console.log('\n[local-pg] Shutting down PostgreSQL server...');
    await server.stop();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[local-pg] Fatal error:', err);
  process.exit(1);
});
