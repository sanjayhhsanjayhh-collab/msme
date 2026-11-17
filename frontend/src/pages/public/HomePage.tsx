import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  FileScan,
  Lock,
  Receipt,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';

const CORE_FEATURES = [
  {
    icon: FileScan,
    title: 'AI Invoice OCR & Review',
    description:
      'Upload PDF or image invoices, extract key fields automatically, review uncertain values, and save verified entries.',
  },
  {
    icon: Receipt,
    title: 'Expense & Cash Flow Tracking',
    description:
      'Categorize rent, salary, raw materials, utilities, and receipts with real-time profit and outflow tracking.',
  },
  {
    icon: ClipboardCheck,
    title: 'GST & Compliance Assistant',
    description:
      'Organize GST records, compare supplier vs purchase invoices for mismatches, and manage compliance deadlines.',
  },
  {
    icon: BarChart3,
    title: 'Financial Analytics & Exports',
    description:
      'Monitor monthly revenue, customer payment trends, and export audit-ready CSV and PDF reports from live records.',
  },
  {
    icon: Bot,
    title: 'Read-Only AI Financial Assistant',
    description:
      'Ask natural-language questions about overdue invoices, highest expense categories, and monthly cash flow.',
  },
  {
    icon: Lock,
    title: 'Business-Scoped Data Isolation',
    description:
      'Every invoice, expense, document, and AI query is strictly isolated to your authenticated business account.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Register & Set Up Business Profile',
    detail: 'Create your account with your business type, state, category, and optional GSTIN.',
  },
  {
    step: '02',
    title: 'Record Invoices, OCR Scans & Expenses',
    detail: 'Enter invoices manually or upload PDFs/images through the human-verified OCR review flow.',
  },
  {
    step: '03',
    title: 'Reconcile Suppliers & Track Deadlines',
    detail: 'Spot missing documents, supplier invoice discrepancies, and upcoming compliance tasks.',
  },
  {
    step: '04',
    title: 'Analyze, Ask AI & Export Reports',
    detail: 'View live dashboards, query your numbers with the AI assistant, and download CSV/PDF packs.',
  },
];

export function HomePage() {
  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-navy-900 py-20 text-white sm:py-28">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(20,184,166,0.18),transparent_45%),radial-gradient(circle_at_bottom_left,rgba(37,99,235,0.22),transparent_45%)]" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-3.5 py-1 text-xs font-semibold text-teal-300">
              <ShieldCheck className="h-4 w-4" />
              Built for Micro & Small Enterprises
            </span>
            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
              Simplify Your Business Finance with AI.
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-slate-300">
              MSME SMARTFIN AI brings invoices, OCR document extraction, expense tracking, GST
              record organization, supplier invoice reconciliation, and financial analytics into one
              secure workspace — with zero fabricated numbers.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-500 px-6 py-3.5 text-sm font-bold text-navy-950 shadow-lg transition hover:bg-teal-400"
              >
                Create Business Account
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-navy-800/80 px-6 py-3.5 text-sm font-semibold text-white transition hover:border-slate-400 hover:bg-navy-800"
              >
                Sign In to Workspace
              </Link>
              <Link
                to="/features"
                className="inline-flex items-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold text-teal-300 hover:text-teal-200"
              >
                Explore Features →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Core Feature Cards */}
      <section className="bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
              Platform Capabilities
            </p>
            <h2 className="mt-2 text-3xl font-extrabold text-navy-900">
              Everything an MSME needs for daily finance and compliance readiness
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {CORE_FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-blue-300 hover:shadow-md"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-navy-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-600">
              How It Works
            </p>
            <h2 className="mt-2 text-3xl font-extrabold text-navy-900">
              From uploaded bill to audit-ready report in four clear steps
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((w) => (
              <div
                key={w.step}
                className="relative rounded-2xl border border-slate-200 bg-slate-50/70 p-6"
              >
                <span className="text-3xl font-black text-blue-600/20">{w.step}</span>
                <h3 className="mt-2 text-base font-bold text-navy-900">{w.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{w.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits + Security & Privacy */}
      <section className="bg-navy-900 py-20 text-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-400">
              Built for MSMEs
            </p>
            <h2 className="mt-2 text-3xl font-extrabold">
              Practical clarity without complex accounting jargon
            </h2>
            <ul className="mt-6 space-y-4 text-sm text-slate-300">
              <li className="flex items-start gap-3">
                <TrendingUp className="mt-0.5 h-5 w-5 shrink-0 text-teal-400" />
                <span>
                  Know exact monthly income, expenses, net profit, and overdue receivables calculated
                  directly from verified database entries.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-400" />
                <span>
                  Never trust unverified AI: OCR extractions always highlight uncertain fields and
                  require owner confirmation before saving.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-400" />
                <span>
                  Stay prepared for your Chartered Accountant with categorized receipts, supplier
                  discrepancy logs, and PDF/CSV exports.
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-navy-700 bg-navy-800/80 p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">Security & Privacy First</h3>
                <p className="text-xs text-slate-400">Architecture-level protection</p>
              </div>
            </div>
            <ul className="mt-6 space-y-3 text-sm text-slate-300">
              <li>• Bcrypt password hashing, HTTP-only JWT cookies, and CSRF protection.</li>
              <li>• Private document storage — uploaded invoices and receipts are never public.</li>
              <li>• Read-only AI assistant strictly scoped to your authenticated business ID.</li>
              <li>
                • Transparent compliance posture: acts as an assistance tool and never fakes
                official GST portal filing.
              </li>
            </ul>
            <div className="mt-6 flex gap-3">
              <Link
                to="/privacy-policy"
                className="text-xs font-semibold text-teal-400 hover:underline"
              >
                Privacy Policy
              </Link>
              <span className="text-slate-600">•</span>
              <Link to="/terms" className="text-xs font-semibold text-teal-400 hover:underline">
                Terms & Compliance Disclaimer
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-slate-50 py-16">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Ready to organize your MSME finances?
          </h2>
          <p className="mt-3 text-slate-600">
            Register your business profile in under two minutes and start tracking real invoices,
            expenses, and compliance tasks immediately.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-4">
            <Link
              to="/register"
              className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
            >
              Get Started Now
            </Link>
            <Link
              to="/contact"
              className="rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-navy-900 hover:bg-slate-100"
            >
              Contact Support
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

