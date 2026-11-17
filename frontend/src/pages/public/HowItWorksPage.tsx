import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

const STEPS = [
  {
    number: '1',
    title: 'Register Your Business Profile',
    description:
      'Sign up with your full name, business name, business type, address, state, category, and optional GSTIN. Your isolated business workspace is created automatically.',
  },
  {
    number: '2',
    title: 'Create Invoices or Upload PDF/Image Bills',
    description:
      'Enter customer invoices manually with automatic server-side GST calculations, or upload a bill PDF/image. Our OCR pipeline extracts available values into an editable review form.',
  },
  {
    number: '3',
    title: 'Track Expenses & Attach Receipts',
    description:
      'Record operational costs across Rent, Salary, Electricity, Raw Materials, Transport, and more with private receipt uploads.',
  },
  {
    number: '4',
    title: 'Reconcile Suppliers & Manage Compliance Tasks',
    description:
      'Compare supplier records against internal purchase values, resolve discrepancies, organize GST documents, and track deadlines on the compliance calendar.',
  },
  {
    number: '5',
    title: 'Monitor Live Dashboard, Ask AI & Export Reports',
    description:
      'Filter real-time charts by month, quarter, or financial year, ask the read-only AI assistant about your records, and download CSV or PDF reports.',
  },
];

export function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
      <p className="text-xs font-bold uppercase tracking-wider text-teal-600">How It Works</p>
      <h1 className="mt-2 text-3xl font-extrabold text-navy-900 sm:text-4xl">
        End-to-End MSME Workflow
      </h1>
      <p className="mt-3 text-slate-600">
        Designed so business owners can go from zero setup to full financial clarity without
        spreadsheets.
      </p>

      <div className="mt-10 space-y-6">
        {STEPS.map((s) => (
          <div
            key={s.number}
            className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-start"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-lg font-extrabold text-teal-400">
              {s.number}
            </div>
            <div>
              <h2 className="text-lg font-bold text-navy-900">{s.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.description}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 flex justify-end">
        <Link
          to="/register"
          className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-6 py-3 text-sm font-bold text-white hover:bg-teal-700"
        >
          Start Your Workspace <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

