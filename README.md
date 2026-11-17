# MSME SMARTFIN AI

**AI-Powered Financial Management and Compliance Assistance Platform for Micro & Small Enterprises**

MSME SMARTFIN AI is a full-stack web application built with React, TypeScript, Tailwind CSS, Node.js, Express, PostgreSQL, and Prisma ORM. Every dashboard metric, chart, export, compliance check, and AI assistant answer is calculated from real PostgreSQL database records strictly isolated per authenticated business.

> **Compliance Disclaimer:** MSME SMARTFIN AI is a financial organization and compliance assistance tool. It does **not** automatically file GST returns, connect directly to the government GST portal, or substitute for an authorized Chartered Accountant or tax professional.

---

## Core Modules

- **Public Marketing & Legal Website:** Home, About, Features, How It Works, Contact (persists inquiries to DB), Login, Register (full 10-field business onboarding), Forgot/Reset Password, Privacy Policy, and Terms & Conditions.
- **Authentication & Security:** Bcrypt password hashing, HTTP-only JWT cookies, CSRF double-submit protection, Zod input validation, rate limiting, Helmet headers, audit logging, and strict business ownership isolation.
- **Live Business Dashboard:** 6 real-time summary cards, 4 Recharts visualizations, 4 recent activity feeds, preset & custom date filtering (`this_month`, `last_month`, `last_3_months`, `this_financial_year`, `custom`), and zero-data empty states for new accounts.
- **Invoice Management & PDF Generation:** Multi-line-item invoices with authoritative server-side GST/subtotal calculations, status tracking (`DRAFT`, `UNPAID`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`), search/filters, confirmation dialogs, and instant PDF generation (`pdfkit`).
- **AI Invoice OCR with Mandatory Human Review:** Secure PDF/image upload (`multer` + MIME/extension/magic-byte check), local text extraction (`pdf-parse` + `tesseract.js`) or configurable `OCR_SPACE_API_KEY`, configurable `GEMINI_API_KEY` / `OPENAI_API_KEY` extraction with deterministic rule-based fallback, and an editable review modal highlighting uncertain fields. Unreviewed extractions are never auto-saved.
- **Expense Management:** Categorized expense tracking (`RENT`, `SALARY`, `ELECTRICITY`, `RAW_MATERIALS`, `TRANSPORT`, `EQUIPMENT`, `MARKETING`, `UTILITIES`, `OTHER`), private receipt upload, and authorized receipt downloads.
- **GST & Compliance Assistant:** Task & deadline calendar, configurable compliance reference checklist with source & last-updated attribution, missing document alerts, private GST document vault, supplier-vs-purchase invoice discrepancy detector, and downloadable PDF compliance summary.
- **Financial Analytics & Exports:** Monthly, quarterly, financial-year, and custom-range reports with customer payment trends, outstanding invoice tables, and real CSV & PDF exports.
- **Read-Only AI Financial Assistant:** Context-aware financial Q&A strictly scoped to the logged-in user's business records, with deterministic database-query fallback when no AI API key is configured.
- **Notifications & Admin Panel:** Automatic deadline/overdue/missing-document alerts, optional SMTP email notifications, and a protected `ADMIN` governance console.

---

## Project Structure

```
msme-smartfin-ai/
  backend/
    src/
      config/         # Environment & integration capability helpers
      controllers/    # Express REST controllers
      middleware/     # Auth, RBAC, CSRF, Multer upload, error handlers
      routes/         # Versioned /api/* route definitions
      scripts/        # CLI utilities (admin creation)
      services/       # Business logic (OCR, AI, analytics, PDF, compliance, dashboard)
      tests/          # Vitest + Supertest integration suite
      validators/     # Zod request validation schemas
  frontend/
    src/
      components/     # ConfirmDialog, OcrReviewModal, StateBlocks
      context/        # AuthContext, ToastContext
      layouts/        # PublicLayout, DashboardLayout
      pages/
        public/       # Home, About, Features, HowItWorks, Contact, Auth, Legal
        app/          # Dashboard, Invoices, Expenses, Compliance, Analytics, AI, Notifications, Settings, Admin
      services/       # Fetch API client with CSRF & Blob download support
      types/          # Shared TypeScript interfaces
      utils/          # INR currency & date formatters
  prisma/
    schema.prisma     # 16 relational PostgreSQL models
    migrations/       # Versioned SQL migrations
    seed.ts           # Reference business categories & compliance rules only
    local-pg.ts       # Optional PGlite PostgreSQL wire-protocol dev server
    init-local-db.ts  # Local database migration & seed bootstrapper
  uploads/            # Private uploaded files (outside public web root)
  .env.example
  API_DOCS.md
  package.json
```

---

## Setup & Installation

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Generate strong secrets for `JWT_SECRET` and `COOKIE_SECRET`.

### 3. PostgreSQL Database Setup

#### Option A: Standard PostgreSQL (Recommended for Production / Docker)
1. Ensure PostgreSQL 15+ is running and create a database (e.g., `msme_smartfin`).
2. Set `DATABASE_URL` in `.env`:
   ```
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/msme_smartfin?schema=public"
   ```
3. Generate Prisma Client, apply migrations, and seed reference data:
   ```bash
   npm run db:generate
   npm run db:deploy
   npm run db:seed
   ```

#### Option B: Zero-Install Local PostgreSQL Server (PGlite Wire Protocol)
If PostgreSQL is not installed locally on your machine:
1. Keep `.env` pointing to:
   ```
   DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/postgres?sslmode=disable&connection_limit=1&pgbouncer=true"
   ```
2. Initialize migrations and seed reference data:
   ```bash
   npm run db:generate
   npm run db:init-local
   ```
3. Keep the local PostgreSQL server running in Terminal 1:
   ```bash
   npm run db:local
   ```

### 4. (Optional) Create an Admin User

No hardcoded admin password is ever seeded. To create or promote an administrator securely:

```bash
npm run admin:create
```

### 5. Run in Development

In a terminal (with PostgreSQL running):

```bash
npm run dev
```

- Frontend (Vite): `http://localhost:5173`
- Backend API: `http://localhost:4000/api`

---

## Optional External Integrations

The application works out of the box using local OCR (`pdf-parse` + `tesseract.js`), rule-based extraction/assistant fallbacks, and in-app notifications. To enable cloud integrations in `.env`:

- **Google Gemini:** Set `AI_PROVIDER=gemini` and `GEMINI_API_KEY=...`
- **OpenAI:** Set `AI_PROVIDER=openai` and `OPENAI_API_KEY=...`
- **OCR.space:** Set `OCR_PROVIDER=ocr_space` and `OCR_SPACE_API_KEY=...`
- **SMTP Email Alerts & Password Reset Emails:** Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`

---

## Testing & Verification

Run the automated backend integration tests (auth, RBAC, CSRF, business isolation, invoice/expense CRUD, OCR fallback, compliance matching, analytics exports, AI assistant fallback, admin security) and frontend production build:

```bash
npm test
```

---

## Production Build & Deployment Guide

### Build Commands
```bash
npm run build
```
This generates Prisma Client (`db:generate`), compiles backend TypeScript to `backend/dist/`, and bundles frontend static assets to `frontend/dist/`.

### Database Migration in Production
```bash
npm run db:deploy
npm run db:seed
```

### Start Production Server
When running `NODE_ENV=production`, Express automatically serves `frontend/dist` alongside `/api/*`:
```bash
NODE_ENV=production npm start
```

### Split Deployment (Vercel / Netlify + Render / Railway / Managed PostgreSQL)
1. **PostgreSQL:** Provision a managed PostgreSQL database (Neon, Supabase, RDS, or Railway Postgres) and obtain the `DATABASE_URL`.
2. **Backend (Render / Railway / Fly.io):**
   - Build command: `npm install && npm run db:generate && npm run build --workspace=backend`
   - Start command: `npm run db:deploy && npm start`
   - Set environment variables: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `COOKIE_SECRET`, `CORS_ORIGIN=https://your-frontend-domain.com`, `FRONTEND_URL=https://your-frontend-domain.com`, and mount persistent storage for `UPLOAD_DIR` (or adapt storage service to S3/GCS).
3. **Frontend (Vercel / Netlify):**
   - Root directory / build command: `npm run build --workspace=frontend`
   - Output directory: `frontend/dist`
   - Set `VITE_API_URL=https://your-backend-domain.com/api`

