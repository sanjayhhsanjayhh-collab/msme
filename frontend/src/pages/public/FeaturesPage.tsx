import { Link } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Bot,
  ClipboardCheck,
  FileScan,
  FileText,
  Receipt,
  ShieldAlert,
} from 'lucide-react';

const MODULES = [
  {
    icon: FileText,
    name: 'Invoice Management',
    points: [
      'Multi-line-item tax invoice creation & server-side total calculation',
      'Draft, Unpaid, Partially Paid, Paid, and automatic Overdue status tracking',
      'Instant PDF invoice generation and search/date filtering',
    ],
  },
  {
    icon: FileScan,
    name: 'AI Invoice OCR & Review',
    points: [
      'Secure PDF & image upload with file-type and magic-byte validation',
      'Automated text extraction with configurable AI or rule-based fallback',
      'Editable review form highlighting uncertain fields before database commit',
    ],
  },
  {
    icon: Receipt,
    name: 'Expense & Receipt Tracking',
    points: [
      '9 structured MSME categories (Rent, Salary, Electricity, Raw Materials, etc.)',
      'Private receipt attachment upload and authorized downloads',
      'Date-filtered expenditure summaries and category share analysis',
    ],
  },
  {
    icon: ClipboardCheck,
    name: 'GST & Compliance Assistant',
    points: [
      'Supplier vs internal purchase invoice reconciliation & mismatch alerts',
      'Compliance task manager, monthly calendar, and configurable rule checklist',
      'Missing attachment alerts and downloadable compliance PDF summary',
    ],
  },
  {
    icon: BarChart3,
    name: 'Financial Analytics & Reports',
    points: [
      'Monthly, Quarterly, Financial Year, and custom date-range breakdowns',
      'Customer payment collection trends and outstanding receivables aging',
      'Real CSV and PDF financial report exports generated from PostgreSQL',
    ],
  },
  {
    icon: Bot,
    name: 'Read-Only AI Financial Assistant',
    points: [
      'Natural-language answers backed strictly by your business database snapshot',
      'Transparent period attribution and deterministic fallback when AI keys are absent',
      'Zero unauthorized edits or deletions',
    ],
  },
  {
    icon: Bell,
    name: 'Smart Notifications',
    points: [
      'Automatic reminders for upcoming deadlines, overdue invoices, and missing docs',
      'In-app notification center with read/unread history and preferences',
      'Optional SMTP email notification support',
    ],
  },
  {
    icon: ShieldAlert,
    name: 'Role-Based Admin Governance',
    points: [
      'Protected admin console for account status, categories, and compliance rules',
      'Platform usage counts without exposing private user documents or passwords',
      'Comprehensive audit log tracking security and business events',
    ],
  },
];

export function FeaturesPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-wider text-blue-600">Features</p>
        <h1 className="mt-2 text-3xl font-extrabold text-navy-900 sm:text-4xl">
          Full-Stack Financial & Compliance Modules
        </h1>
        <p className="mt-4 text-base text-slate-600">
          Every module in MSME SMARTFIN AI is backed by a relational PostgreSQL database, strict
          validation, and business-level authorization.
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
        {MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <div key={mod.name} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-teal-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-bold text-navy-900">{mod.name}</h2>
              </div>
              <ul className="mt-4 space-y-2 text-sm text-slate-600">
                {mod.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="mt-12 text-center">
        <Link
          to="/register"
          className="inline-flex rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700"
        >
          Create Your Business Account
        </Link>
      </div>
    </div>
  );
}

