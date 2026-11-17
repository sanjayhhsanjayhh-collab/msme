import os from 'os';
import path from 'path';

const TEST_PORT = 15543;
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${TEST_PORT}/postgres?sslmode=disable&connection_limit=1&pgbouncer=true`;
process.env.JWT_SECRET = 'vitest-jwt-secret-key-at-least-32-chars-long';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `smartfin-test-uploads-${process.pid}`);
process.env.AI_PROVIDER = 'none';
process.env.OCR_PROVIDER = 'local';

