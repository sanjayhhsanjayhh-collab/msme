import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  ClipboardList,
  Clock,
  FileText,
  IndianRupee,
  Plus,
  Receipt,
  Upload,
} from 'lucide-react';
import { api } from '../../services/api';
import { EmptyState, ErrorAlert, LoadingSpinner, StatusBadge } from '../../components/StateBlocks';
import { formatDate, formatINR } from '../../utils/format';

interface SummaryResponse {
  period: { preset: string; label: string; startDate: string | null; endDate: string | null };
  cards: {
    totalIncome: number;
    totalBilled: number;
    totalExpenses: number;
    netProfit: number;
    pendingInvoicesCount: number;
    overdueInvoicesCount: number;
    outstandingPayments: number;
    upcomingComplianceTasksCount: number;
    overdueComplianceTasksCount: number;
  };
}

interface ChartsResponse {
  monthlyIncomeVsExpenses: Array<{
    monthKey: string;
    label: string;
    income: number;
    expenses: number;
    netCashFlow: number;
  }>;
  cashFlowOverview: Array<{
    monthKey: string;
    label: string;
    inflow: number;
    outflow: number;
    netCashFlow: number;
  }>;
  expenseCategoryBreakdown: Array<{ category: string; amount: number }>;
  invoiceStatusBreakdown: Array<{ status: string; count: number; amount: number }>;
}

interface ActivityResponse {
  recentInvoices: Array<{
    id: string;
    invoiceNumber: string;
    customerName: string;
    invoiceDate: string;
    totalAmount: number;
    paymentStatus: string;
  }>;
  recentExpenses: Array<{
    id: string;
    title: string;
    category: string;
    expenseDate: string;
    amount: number;
  }>;
  recentDocuments: Array<{
    id: string;
    originalName: string;
    category: string;
    ocrStatus: string;
    createdAt: string;
  }>;
  upcomingDeadlines: Array<{
    id: string;
    title: string;
    category: string;
    dueDate: string;
    priority: string;
    status: string;
  }>;
}

const DATE_PRESETS = [
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'last_3_months', label: 'Last 3 Months' },
  { key: 'this_financial_year', label: 'This Financial Year' },
  { key: 'custom', label: 'Custom Range' },
];

const PIE_COLORS = ['#0D9488', '#2563EB', '#0B1528', '#F59E0B', '#6366F1', '#EC4899', '#64748B'];

export function DashboardPage() {
  const [preset, setPreset] = useState('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [charts, setCharts] = useState<ChartsResponse | null>(null);
  const [activity, setActivity] = useState<ActivityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (preset === 'custom' && (!startDate || !endDate)) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ preset });
      if (preset === 'custom') {
        params.set('startDate', startDate);
        params.set('endDate', endDate);
      }
      const qs = params.toString();
      const [sumRes, chartRes, actRes] = await Promise.all([
        api.get<SummaryResponse>(`/dashboard/summary?${qs}`),
        api.get<ChartsResponse>(`/dashboard/charts?${qs}`),
        api.get<ActivityResponse>('/dashboard/activity'),
      ]);
      setSummary(sumRes);
      setCharts(chartRes);
      setActivity(actRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [preset, startDate, endDate]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading && !summary) {
    return <LoadingSpinner label="Calculating live dashboard totals..." />;
  }

  const cards = summary?.cards;
  const hasAnyTransactions =
    (cards?.totalIncome ?? 0) > 0 ||
    (cards?.totalExpenses ?? 0) > 0 ||
    (cards?.pendingInvoicesCount ?? 0) > 0 ||
    (activity?.recentInvoices.length ?? 0) > 0 ||
    (activity?.recentExpenses.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      {/* Header + Date Filters */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-navy-900">Financial Overview</h2>
          <p className="text-xs text-slate-500">
            Showing verified database figures for{' '}
            <span className="font-semibold text-navy-900">{summary?.period.label}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPreset(p.key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                preset === p.key
                  ? 'bg-navy-900 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={loadDashboard}
            disabled={!startDate || !endDate}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Apply Range
          </button>
        </div>
      )}

      {error && <ErrorAlert message={error} onRetry={loadDashboard} />}

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Income (Collected)
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <ArrowUpRight className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-navy-900">
            {formatINR(cards?.totalIncome)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Total Billed in period: {formatINR(cards?.totalBilled)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Expenses
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <ArrowDownRight className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-navy-900">
            {formatINR(cards?.totalExpenses)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Calculated from recorded business expenses</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Net Profit
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <IndianRupee className="h-5 w-5" />
            </div>
          </div>
          <p
            className={`mt-3 text-2xl font-extrabold ${
              (cards?.netProfit ?? 0) >= 0 ? 'text-teal-700' : 'text-rose-700'
            }`}
          >
            {formatINR(cards?.netProfit)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Collected income minus recorded expenses</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pending Invoices
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-navy-900">
            {cards?.pendingInvoicesCount ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Includes {cards?.overdueInvoicesCount ?? 0} overdue invoice(s)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Outstanding Payments
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <AlertCircle className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-navy-900">
            {formatINR(cards?.outstandingPayments)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Uncollected receivables across open invoices</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Upcoming Compliance Tasks
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-teal-400">
              <CalendarClock className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-extrabold text-navy-900">
            {cards?.upcomingComplianceTasksCount ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {cards?.overdueComplianceTasksCount ?? 0} task(s) currently overdue
          </p>
        </div>
      </div>

      {/* Onboarding Empty Banner for Brand-New Accounts */}
      {!hasAnyTransactions && (
        <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-navy-900 to-navy-800 p-6 text-white">
          <h3 className="text-lg font-bold">Welcome to your live MSME SMARTFIN AI Workspace</h3>
          <p className="mt-1 max-w-2xl text-sm text-slate-300">
            Your dashboard starts with zero fabricated figures. Add your first customer invoice,
            upload an invoice PDF/image for OCR review, or log a business expense to see live
            charts and compliance insights update automatically.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              to="/app/invoices"
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-500 px-4 py-2 text-xs font-bold text-navy-950 hover:bg-teal-400"
            >
              <Plus className="h-4 w-4" /> Create or Upload Invoice
            </Link>
            <Link
              to="/app/expenses"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-500 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-700"
            >
              <Receipt className="h-4 w-4" /> Record Expense
            </Link>
            <Link
              to="/app/compliance"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-500 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-700"
            >
              <ClipboardList className="h-4 w-4" /> Add Compliance Task
            </Link>
          </div>
        </div>
      )}

      {/* 4 Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Monthly Income vs Expenses */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-bold text-navy-900">Monthly Income vs Expenses</h3>
          <p className="text-xs text-slate-500">Collected revenue compared against expenditure</p>
          <div className="mt-4 h-64">
            {charts?.monthlyIncomeVsExpenses.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.monthlyIncomeVsExpenses}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val) => formatINR(Number(val))} />
                  <Legend />
                  <Bar dataKey="income" name="Income" fill="#0D9488" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#2563EB" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState
                title="No monthly transactions yet"
                description="Add paid invoices or expenses in this date range to view comparisons."
              />
            )}
          </div>
        </div>

        {/* Cash Flow Overview */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-bold text-navy-900">Cash Flow Overview</h3>
          <p className="text-xs text-slate-500">Net monthly cash position</p>
          <div className="mt-4 h-64">
            {charts?.cashFlowOverview.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.cashFlowOverview}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val) => formatINR(Number(val))} />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="netCashFlow"
                    name="Net Cash Flow"
                    stroke="#0D9488"
                    fill="#CCFBF1"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState
                title="No cash flow timeline yet"
                description="Transactions in the selected period will generate your cash flow curve."
              />
            )}
          </div>
        </div>

        {/* Expense Category Breakdown */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-bold text-navy-900">Expense Category Breakdown</h3>
          <p className="text-xs text-slate-500">Distribution across expense categories</p>
          <div className="mt-4 h-64">
            {charts?.expenseCategoryBreakdown.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.expenseCategoryBreakdown}
                    dataKey="amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={85}
                    paddingAngle={3}
                  >
                    {charts.expenseCategoryBreakdown.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatINR(Number(val))} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState
                title="No expense categories yet"
                description="Log expenses like Rent, Salary, or Utilities to see category breakdown."
              />
            )}
          </div>
        </div>

        {/* Invoice Payment Status */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-bold text-navy-900">Invoice Payment Status</h3>
          <p className="text-xs text-slate-500">Total billed amount grouped by status</p>
          <div className="mt-4 h-64">
            {charts?.invoiceStatusBreakdown.some((s) => s.count > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.invoiceStatusBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val) => formatINR(Number(val))} />
                  <Bar dataKey="amount" name="Invoice Value" fill="#0B1528" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState
                title="No invoices recorded yet"
                description="Create an invoice to track Paid, Unpaid, Partially Paid, and Overdue totals."
              />
            )}
          </div>
        </div>
      </div>

      {/* Recent Activity Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Invoices */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <FileText className="h-4 w-4 text-blue-600" /> Recent Invoices
            </h3>
            <Link to="/app/invoices" className="text-xs font-semibold text-blue-600 hover:underline">
              Manage All
            </Link>
          </div>
          {activity?.recentInvoices.length ? (
            <div className="divide-y divide-slate-100">
              {activity.recentInvoices.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-navy-900">
                      #{inv.invoiceNumber} — {inv.customerName}
                    </p>
                    <p className="text-xs text-slate-500">{formatDate(inv.invoiceDate)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-navy-900">{formatINR(inv.totalAmount)}</p>
                    <StatusBadge value={inv.paymentStatus} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500">No invoices created yet.</p>
          )}
        </div>

        {/* Recent Expenses */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <Receipt className="h-4 w-4 text-teal-600" /> Recent Expenses
            </h3>
            <Link to="/app/expenses" className="text-xs font-semibold text-blue-600 hover:underline">
              Manage All
            </Link>
          </div>
          {activity?.recentExpenses.length ? (
            <div className="divide-y divide-slate-100">
              {activity.recentExpenses.map((exp) => (
                <div key={exp.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-navy-900">{exp.title}</p>
                    <p className="text-xs text-slate-500">
                      {exp.category.replace(/_/g, ' ')} • {formatDate(exp.expenseDate)}
                    </p>
                  </div>
                  <p className="font-bold text-rose-700">{formatINR(exp.amount)}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500">No expenses logged yet.</p>
          )}
        </div>

        {/* Recently Uploaded Documents */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <Upload className="h-4 w-4 text-blue-600" /> Recently Uploaded Documents
            </h3>
            <Link
              to="/app/compliance"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Document Vault
            </Link>
          </div>
          {activity?.recentDocuments.length ? (
            <div className="divide-y divide-slate-100">
              {activity.recentDocuments.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-navy-900">{doc.originalName}</p>
                    <p className="text-xs text-slate-500">
                      {doc.category.replace(/_/g, ' ')} • {formatDate(doc.createdAt)}
                    </p>
                  </div>
                  <StatusBadge value={doc.ocrStatus} />
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500">No documents uploaded yet.</p>
          )}
        </div>

        {/* Upcoming Compliance Deadlines */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <CalendarClock className="h-4 w-4 text-teal-600" /> Upcoming Deadlines
            </h3>
            <Link
              to="/app/compliance"
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              View Calendar
            </Link>
          </div>
          {activity?.upcomingDeadlines.length ? (
            <div className="divide-y divide-slate-100">
              {activity.upcomingDeadlines.map((task) => (
                <div key={task.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-navy-900">{task.title}</p>
                    <p className="text-xs text-slate-500">
                      {task.category} • Due {formatDate(task.dueDate)}
                    </p>
                  </div>
                  <StatusBadge value={task.status} />
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500">
              No pending compliance deadlines.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

