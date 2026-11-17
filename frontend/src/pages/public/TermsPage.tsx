export function TermsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-extrabold text-navy-900">Terms and Conditions</h1>
      <p className="mt-2 text-xs text-slate-500">Last updated: November 2026</p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-700">
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <h2 className="text-base font-bold">Compliance Assistance Disclaimer</h2>
          <p className="mt-1">
            MSME SMARTFIN AI is a financial organization and compliance preparation tool. It does
            NOT automatically file GST returns, connect directly to official government GST
            portals, or substitute for an authorized Chartered Accountant or qualified tax
            professional.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-navy-900">1. Human Review Responsibility</h2>
          <p className="mt-2">
            Any fields extracted via OCR or AI assistance are presented strictly as editable drafts.
            Users are responsible for reviewing and verifying accuracy before confirming records.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-navy-900">2. Account Security</h2>
          <p className="mt-2">
            Users must safeguard their login credentials and report suspected unauthorized access.
            Platform administrators may suspend accounts that violate security or acceptable use
            policies, with actions logged in the audit trail.
          </p>
        </section>
      </div>
    </div>
  );
}

