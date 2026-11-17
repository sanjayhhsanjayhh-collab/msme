export function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-extrabold text-navy-900">Privacy Policy</h1>
      <p className="mt-2 text-xs text-slate-500">Last updated: November 2026</p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-700">
        <section>
          <h2 className="text-lg font-bold text-navy-900">1. Data We Collect</h2>
          <p className="mt-2">
            MSME SMARTFIN AI collects account details (name, email, phone), business profile
            information (business name, address, state, optional GSTIN, category), and financial
            records you explicitly enter or upload (invoices, expenses, receipts, supplier
            reconciliation records, and compliance tasks).
          </p>
        </section>
        <section>
          <h2 className="text-lg font-bold text-navy-900">2. Business Data Isolation</h2>
          <p className="mt-2">
            Every query, dashboard summary, financial export, and AI assistant context is strictly
            scoped to your authenticated business ID. Other users cannot view or modify your
            business records or documents.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-bold text-navy-900">3. Document Security</h2>
          <p className="mt-2">
            Uploaded PDFs and receipt images are stored in private server storage outside public web
            directories and are served only after session authentication and business ownership
            verification.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-bold text-navy-900">4. AI Processing & Fallback</h2>
          <p className="mt-2">
            When an external AI provider key is configured by the operator, only the required
            invoice text or read-only business summary is sent for extraction or answering your
            question. When no AI provider key is configured, processing runs locally via rule-based
            fallbacks.
          </p>
        </section>
      </div>
    </div>
  );
}

