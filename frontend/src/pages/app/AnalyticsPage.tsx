import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet } from 'lucide-react';
import { api, downloadFileFromApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { EmptyState, ErrorAlert, LoadingSpinner, StatusBadge } from '../../components/StateBlocks';
import { formatDate, formatINR } from '../../utils/format';

interface AnalyticsOverview {
  businessName: string;
  period: { preset: string; label: string };
  overview: {
    totalRevenue: number;
    totalBilled: number;
    totalExpenditure: number;
    netOperatingResult: number;
    outstandingInvoicesTotal: number;
    outstandingInvoicesCount: number;
    totalOutputTax: number;
    totalInputTax: number;
  };
  monthlyComparisons: Array<{
    monthKey: string;
    label: string;
    revenueCollected: number;
    expenses: number;
    netOperatingResult: number;
  }>;
  expenseCategories: Array<{
    category: string;
    amount: number;
    count: number;
    percentage: number;
  }>;
  outstandingInvoices: Array<{
    id: string;
    invoiceNumber: string;
    customerName: string;
    dueDate: string;
    totalAmount: number;
    balanceDue: number;
    paymentStatus: string;
  }>;
  customerPaymentTrends: Array<{
    customerName: string;
    invoiceCount: number;
    totalBilled: number;
    totalPaid: number;
    outstanding: number;
    collectionRate: number;
  }>;
}

const REPORT_PERIODS = [
  { key: 'monthly', label: 'Monthly Report' },
  { key: 'quarterly', label: 'Quarterly Report' },
  { key: 'financial_year', label: 'Financial Year' },
  { key: 'custom', label: 'Custom Range' },
];

export function AnalyticsPage() {
  const { showToast } = useToast();
  const [period, setPeriod] = useState('financial_year');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [report, setReport] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    if (period === 'custom' && (!startDate || !endDate)) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ period });
      if (period === 'custom') {
        qs.set('startDate', startDate);
        qs.set('endDate', endDate);
      }
      const data = await api.get<AnalyticsOverview>(`/analytics/overview?${qs.toString()}`);
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [period, startDate, endDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = async (format: 'csv' | 'pdf') => {
    try {
      const qs = new URLSearchParams({ format, period });
      if (period === 'custom') {
        qs.set('startDate', startDate);
        qs.set('endDate', endDate);
      }
      await downloadFileFromApi(
        `/analytics/export?${qs.toString()}`,
        `SmartFin-Report-${period}.${format}`
      );
      showToast(`${format.toUpperCase()} financial report downloaded.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  if (loading && !report) return <LoadingSpinner label="Generating analytics..." />;

  const ov = report?.overview;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-navy-900">Financial Analytics & Reports</h2>
          <p className="text-xs text-slate-500">
            Period: <span className="font-semibold text-navy-900">{report?.period.label}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-navy-900 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-teal-600" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800"
          >
            <Download className="h-4 w-4 text-teal-400" /> Export PDF
          </button>
        </div>
      </div>

      {/* Period Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {REPORT_PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => setPeriod(p.key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              period === p.key
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {p.label}
          </button>
        ))}

        {period === 'custom' && (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
          </div>
        )}
      </div>

      {error && <ErrorAlert message={error} onRetry={loadReport} />}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Total Revenue Collected</p>
          <p className="mt-2 text-2xl font-extrabold text-teal-700">
            {formatINR(ov?.totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Billed: {formatINR(ov?.totalBilled)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Total Expenditure</p>
          <p className="mt-2 text-2xl font-extrabold text-navy-900">
            {formatINR(ov?.totalExpenditure)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Input Tax: {formatINR(ov?.totalInputTax)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Net Operating Result</p>
          <p
            className={`mt-2 text-2xl font-extrabold ${
              (ov?.netOperatingResult ?? 0) >= 0 ? 'text-teal-700' : 'text-rose-700'
            }`}
          >
            {formatINR(ov?.netOperatingResult)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Output Tax: {formatINR(ov?.totalOutputTax)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Outstanding Receivables</p>
          <p className="mt-2 text-2xl font-extrabold text-amber-700">
            {formatINR(ov?.outstandingInvoicesTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {ov?.outstandingInvoicesCount ?? 0} open invoice(s)
          </p>
        </div>
      </div>

      {/* Monthly Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-bold text-navy-900">Monthly Operating Performance</h3>
        <div className="mt-4 h-72">
          {report?.monthlyComparisons.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.monthlyComparisons}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => formatINR(Number(val))} />
                <Legend />
                <Bar
                  dataKey="revenueCollected"
                  name="Revenue Collected"
                  fill="#0D9488"
                  radius={[6, 6, 0, 0]}
                />
                <Bar dataKey="expenses" name="Expenses" fill="#2563EB" radius={[6, 6, 0, 0]} />
                <Bar
                  dataKey="netOperatingResult"
                  name="Net Result"
                  fill="#0B1528"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState
              title="No data in this reporting period"
              description="Record invoices and expenses to populate monthly financial comparisons."
            />
          )}
        </div>
      </div>

      {/* Customer Payment Trends & Expense Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-3 text-sm font-bold text-navy-900">Customer Payment Trends</h3>
          {report?.customerPaymentTrends.length ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2">Customer</th>
                    <th className="py-2 text-right">Billed</th>
                    <th className="py-2 text-right">Paid</th>
                    <th className="py-2 text-right">Collection %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.customerPaymentTrends.map((c) => (
                    <tr key={c.customerName}>
                      <td className="py-2.5 font-semibold text-navy-900">{c.customerName}</td>
                      <td className="py-2.5 text-right">{formatINR(c.totalBilled)}</td>
                      <td className="py-2.5 text-right text-teal-700">{formatINR(c.totalPaid)}</td>
                      <td className="py-2.5 text-right font-bold">{c.collectionRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500">No customer data yet.</p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-3 text-sm font-bold text-navy-900">Outstanding Invoices</h3>
          {report?.outstandingInvoices.length ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2">Invoice</th>
                    <th className="py-2">Due Date</th>
                    <th className="py-2 text-right">Balance</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.outstandingInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 font-semibold text-navy-900">
                        #{inv.invoiceNumber} ({inv.customerName})
                      </td>
                      <td className="py-2.5 text-slate-500">{formatDate(inv.dueDate)}</td>
                      <td className="py-2.5 text-right font-bold text-rose-700">
                        {formatINR(inv.balanceDue)}
                      </td>
                      <td className="py-2.5 text-right">
                        <StatusBadge value={inv.paymentStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500">
              All invoices in this period are settled.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

