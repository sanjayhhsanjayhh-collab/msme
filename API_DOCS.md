# MSME SMARTFIN AI — REST API Reference

Base URL (Development): `http://localhost:4000/api`  
Authentication: HTTP-only JWT cookie (`smartfin_token`) + Double-submit CSRF header (`X-CSRF-Token` matching `smartfin_csrf` cookie on state-changing cookie requests). Also supports `Authorization: Bearer <token>`.

All responses follow the unified envelope:
```json
{
  "success": true,
  "data": { ... }
}
```
Errors return:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": []
  }
}
```

---

## Health & Public Endpoints

- `GET /api/health` — Database & API health check
- `GET /api/public/business-categories` — Active business categories for registration
- `POST /api/public/contact` — Submit public contact inquiry (`name`, `email`, `businessName?`, `subject`, `message`)

## Authentication (`/api/auth`)

- `GET /api/auth/csrf` — Issues CSRF cookie & token
- `POST /api/auth/register` — Register user + create business profile (`fullName`, `businessName`, `email`, `phone`, `password`, `businessType`, `businessAddress`, `gstin?`, `state`, `businessCategory`)
- `POST /api/auth/login` — Authenticate and set HTTP-only JWT + CSRF cookies
- `POST /api/auth/logout` — Clear session cookies & audit log
- `POST /api/auth/forgot-password` — Generate SHA-256 hashed 1-hour reset token & send email if SMTP is configured
- `POST /api/auth/reset-password` — Reset password using `token` and `newPassword`
- `GET /api/auth/me` — Get current user, business profile, and AI/OCR/Email capability status
- `PUT /api/auth/business` — Update authenticated user's business profile

## Dashboard (`/api/dashboard`)

Query params: `preset=this_month|last_month|last_3_months|this_financial_year|custom|all`, `startDate`, `endDate`

- `GET /api/dashboard/summary` — Live PostgreSQL totals (`totalIncome`, `totalBilled`, `totalExpenses`, `netProfit`, `pendingInvoicesCount`, `overdueInvoicesCount`, `outstandingPayments`, `upcomingComplianceTasksCount`)
- `GET /api/dashboard/charts` — Monthly income vs expenses, cash flow overview, expense category breakdown, invoice status distribution
- `GET /api/dashboard/activity` — Recent 5 invoices, expenses, uploaded documents, and upcoming compliance deadlines

## Invoices & AI OCR (`/api/invoices`)

- `GET /api/invoices` — List/filter invoices (`search`, `status`, `startDate`, `endDate`, `page`, `limit`)
- `POST /api/invoices` — Create invoice with server-side line item & GST calculations
- `GET /api/invoices/:id` — Get single invoice details (scoped to business)
- `PUT /api/invoices/:id` — Update invoice & recalculate totals
- `DELETE /api/invoices/:id` — Delete invoice
- `POST /api/invoices/upload` — Multipart `file` upload (PDF/PNG/JPG/WEBP <= 10MB), validates magic bytes, runs OCR + AI/rule-based extraction, returns editable draft (`requiresReview: true`, never auto-saves)
- `GET /api/invoices/:id/download` — Stream generated Tax Invoice PDF (or `?source=original` for attached upload)

## Expenses (`/api/expenses`)

- `GET /api/expenses` — List/filter expenses (`search`, `category`, `startDate`, `endDate`, `page`, `limit`) + filtered totals
- `POST /api/expenses` — Add expense (`RENT`, `SALARY`, `ELECTRICITY`, `RAW_MATERIALS`, `TRANSPORT`, `EQUIPMENT`, `MARKETING`, `UTILITIES`, `OTHER`)
- `PUT /api/expenses/:id` — Edit expense
- `DELETE /api/expenses/:id` — Delete expense
- `POST /api/expenses/upload-receipt` — Upload private receipt file
- `GET /api/expenses/:id/receipt` — Authorized receipt download

## GST & Compliance Assistant (`/api/compliance`)

- `GET /api/compliance/tasks` — List tasks (filters: `status`, `category`)
- `POST /api/compliance/tasks` — Create compliance task
- `PUT /api/compliance/tasks/:id` — Update compliance task
- `DELETE /api/compliance/tasks/:id` — Delete compliance task
- `GET /api/compliance/calendar` — Monthly calendar tasks + active reference rules (`month`, `year`)
- `GET /api/compliance/rules` — Configurable reference rules with `sourceName`, `lastUpdatedDate`, and disclaimer
- `GET /api/compliance/alerts` — Missing document & invoice checklist alerts
- `GET /api/compliance/matches` — List supplier vs purchase comparison records
- `POST /api/compliance/matches` — Compare supplier invoice vs purchase record and flag discrepancies
- `PUT /api/compliance/matches/:id/resolve` — Resolve discrepancy with notes
- `DELETE /api/compliance/matches/:id` — Delete comparison record
- `GET /api/compliance/documents` — List business documents in private vault
- `POST /api/compliance/documents` — Upload GST/supporting document
- `GET /api/compliance/documents/:id/download` — Authorized document download
- `GET /api/compliance/summary/export` — Downloadable compliance summary PDF

## Financial Analytics & Exports (`/api/analytics`)

Query params: `period=monthly|quarterly|financial_year|custom`, `startDate`, `endDate`

- `GET /api/analytics/overview` — Full financial summary, customer payment trends, outstanding invoices
- `GET /api/analytics/monthly` — Monthly comparisons & cash flow summary
- `GET /api/analytics/expenses` — Category expenditure breakdown
- `GET /api/analytics/export` — Export real database report (`format=csv|pdf`)

## AI Workflows (`/api/ai`)

- `POST /api/ai/invoice-extract` — Extract structured draft from uploaded file, `documentId`, or `rawText`
- `POST /api/ai/assistant` — Read-only Q&A grounded strictly in authorized business records (uses Gemini/OpenAI or deterministic rule-based fallback)
- `GET /api/ai/history` — Conversation history for current user/business
- `DELETE /api/ai/history` — Clear conversation history

## Notifications (`/api/notifications`)

- `GET /api/notifications` — Sync & return deadline reminders, overdue alerts, unread count, email configuration state, and preferences
- `PUT /api/notifications/:id/read` — Mark single notification read
- `PUT /api/notifications/read-all` — Mark all read
- `PUT /api/notifications/preferences` — Update `emailNotifications`, `deadlineReminders`, `overdueAlerts`

## Admin Panel (`/api/admin`) — Requires `ADMIN` Role

- `GET /api/admin/users` — View registered users & business summary counts (no passwords or private document contents)
- `PUT /api/admin/users/:id/status` — Activate or suspend user account (`ACTIVE` | `SUSPENDED`)
- `GET /api/admin/analytics` — Platform usage statistics & recent error/audit logs
- `GET /api/admin/categories`, `POST /api/admin/categories`, `PUT /api/admin/categories/:id` — Manage supported business categories
- `GET /api/admin/compliance-rules`, `POST /api/admin/compliance-rules`, `PUT /api/admin/compliance-rules/:id`, `DELETE /api/admin/compliance-rules/:id` — Manage compliance reference rules
- `GET /api/admin/audit-logs` — Inspect audit trail

