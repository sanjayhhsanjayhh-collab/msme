import path from 'path';
import dotenv from 'dotenv';

// Load root .env regardless of whether cwd is repo root or backend/
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';

if (nodeEnv === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 24)) {
  throw new Error('JWT_SECRET must be configured with at least 24 characters in production.');
}

const vercelBaseUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : null;

const defaultFrontendUrl = process.env.FRONTEND_URL || vercelBaseUrl || 'http://localhost:5173';
const defaultCorsOrigin = process.env.CORS_ORIGIN || vercelBaseUrl || 'http://localhost:5173';

export const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT || 4000),
  frontendUrl: defaultFrontendUrl,
  corsOrigin: defaultCorsOrigin,
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret:
    process.env.JWT_SECRET ||
    (nodeEnv === 'test'
      ? 'test-only-ephemeral-secret-key-do-not-use-in-prod-123456'
      : 'dev-only-local-secret-change-in-env-file-1234567890'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  uploadDir: process.env.UPLOAD_DIR
    ? path.resolve(process.cwd(), process.env.UPLOAD_DIR)
    : process.env.VERCEL
      ? path.join('/tmp', 'uploads')
      : path.resolve(process.cwd(), process.cwd().endsWith('backend') ? '../uploads' : './uploads'),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_SIZE_MB || 10) * 1024 * 1024,
  aiProvider: (process.env.AI_PROVIDER || 'none').toLowerCase() as 'gemini' | 'openai' | 'none',
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  ocrProvider: (process.env.OCR_PROVIDER || 'local').toLowerCase() as 'local' | 'ocr_space' | 'none',
  ocrSpaceApiKey: process.env.OCR_SPACE_API_KEY?.trim() || '',
  smtpHost: process.env.SMTP_HOST?.trim() || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER?.trim() || '',
  smtpPass: process.env.SMTP_PASS?.trim() || '',
  smtpFrom: process.env.SMTP_FROM || 'MSME SMARTFIN AI <no-reply@example.com>',
};

export function isAiConfigured(): boolean {
  if (env.aiProvider === 'gemini' && env.geminiApiKey) return true;
  if (env.aiProvider === 'openai' && env.openaiApiKey) return true;
  return false;
}

export function isEmailConfigured(): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
}

