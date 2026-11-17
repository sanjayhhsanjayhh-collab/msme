import fs from 'fs';
import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './utils/prisma';

export const app = createApp();

async function startServer() {
  fs.mkdirSync(env.uploadDir, { recursive: true });

  try {
    await prisma.$connect();
  } catch (err) {
    console.error('[Server] Failed to connect to PostgreSQL:', err);
    process.exit(1);
  }

  const server = app.listen(env.port, () => {
    console.log(`[Server] MSME SMARTFIN AI API running on http://localhost:${env.port}`);
    console.log(`[Server] Environment: ${env.nodeEnv}`);
  });

  const shutdown = async () => {
    console.log('[Server] Shutting down gracefully...');
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;

