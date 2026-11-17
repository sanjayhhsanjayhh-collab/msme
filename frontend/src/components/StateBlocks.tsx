import React from 'react';
import { AlertCircle, Loader2, Inbox } from 'lucide-react';

export function LoadingSpinner({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-slate-500">
      <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function ErrorAlert({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-900">
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
        <p className="text-sm font-medium">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        {icon || <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-base font-semibold text-navy-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const BADGE_CLASSES: Record<string, string> = {
  PAID: 'bg-teal-50 text-teal-800 border-teal-200',
  PARTIALLY_PAID: 'bg-blue-50 text-blue-800 border-blue-200',
  UNPAID: 'bg-amber-50 text-amber-800 border-amber-200',
  OVERDUE: 'bg-rose-50 text-rose-800 border-rose-200',
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  COMPLETED: 'bg-teal-50 text-teal-800 border-teal-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-800 border-blue-200',
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  MATCHED: 'bg-teal-50 text-teal-800 border-teal-200',
  RESOLVED: 'bg-teal-50 text-teal-800 border-teal-200',
  MISMATCH: 'bg-rose-50 text-rose-800 border-rose-200',
  MISSING_IN_PURCHASE: 'bg-amber-50 text-amber-800 border-amber-200',
  MISSING_IN_SUPPLIER: 'bg-amber-50 text-amber-800 border-amber-200',
  ACTIVE: 'bg-teal-50 text-teal-800 border-teal-200',
  SUSPENDED: 'bg-rose-50 text-rose-800 border-rose-200',
  HIGH: 'bg-rose-50 text-rose-800 border-rose-200',
  MEDIUM: 'bg-amber-50 text-amber-800 border-amber-200',
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function StatusBadge({ value }: { value: string }) {
  const cls = BADGE_CLASSES[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      {value.replace(/_/g, ' ')}
    </span>
  );
}

