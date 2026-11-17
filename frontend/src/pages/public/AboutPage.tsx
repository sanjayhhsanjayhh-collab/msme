import { Link } from 'react-router-dom';
import { ShieldCheck, Target, Users, Workflow } from 'lucide-react';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-wider text-blue-600">About Us</p>
        <h1 className="mt-2 text-3xl font-extrabold text-navy-900 sm:text-4xl">
          Empowering Micro & Small Businesses with Transparent Financial Intelligence
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600">
          Micro, Small, and Medium Enterprises (MSMEs) form the backbone of economic growth, yet
          most small business owners still rely on scattered spreadsheets, paper folders, and manual
          reconciliation before every tax deadline. MSME SMARTFIN AI bridges that gap with
          practical automation and verifiable recordkeeping.
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <Target className="h-7 w-7 text-blue-600" />
          <h2 className="mt-4 text-lg font-bold text-navy-900">Our Mission</h2>
          <p className="mt-2 text-sm text-slate-600">
            Make day-to-day invoicing, expense control, and compliance readiness effortless for
            business owners without requiring an enterprise finance department.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <Workflow className="h-7 w-7 text-teal-600" />
          <h2 className="mt-4 text-lg font-bold text-navy-900">Human-in-the-Loop AI</h2>
          <p className="mt-2 text-sm text-slate-600">
            AI assists with invoice extraction and financial Q&A, while deterministic validations and
            mandatory user confirmation protect your accounting integrity.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <ShieldCheck className="h-7 w-7 text-blue-600" />
          <h2 className="mt-4 text-lg font-bold text-navy-900">Honest Compliance Posture</h2>
          <p className="mt-2 text-sm text-slate-600">
            We organize your documents, flag mismatches, and track deadlines transparently — never
            making false claims of automated statutory GST portal filing.
          </p>
        </div>
      </div>

      <div className="mt-12 rounded-2xl bg-navy-900 p-8 text-white">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-teal-400">
              <Users className="h-5 w-5" />
              <span className="text-xs font-bold uppercase tracking-wider">Ready to try it?</span>
            </div>
            <h3 className="mt-2 text-2xl font-bold">Start managing your business records today</h3>
          </div>
          <Link
            to="/register"
            className="inline-flex shrink-0 items-center justify-center rounded-xl bg-teal-500 px-6 py-3 text-sm font-bold text-navy-950 hover:bg-teal-400"
          >
            Register Free
          </Link>
        </div>
      </div>
    </div>
  );
}

