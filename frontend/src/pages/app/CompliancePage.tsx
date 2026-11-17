import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileWarning,
  FolderLock,
  Plus,
  Scale,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, downloadFileFromApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState, ErrorAlert, LoadingSpinner, StatusBadge } from '../../components/StateBlocks';
import {
  ComplianceRule,
  ComplianceTask,
  SupplierRecord,
  TaskPriority,
  TaskStatus,
} from '../../types';
import { formatDate, formatINR, toInputDate } from '../../utils/format';

type TabKey = 'tasks' | 'calendar' | 'matching' | 'documents' | 'rules';

interface AlertsData {
  missingDocumentAlerts: Array<{
    entityType: string;
    entityId: string;
    title: string;
    severity: string;
  }>;
  invoiceCheckAlerts: Array<{
    entityType: string;
    entityId: string;
    title: string;
    severity: string;
  }>;
  summaryCounts: {
    invoicesWithoutDocument: number;
    expensesWithoutReceipt: number;
    unresolvedSupplierMismatches: number;
    overdueComplianceTasks: number;
  };
}

interface PrivateDoc {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  category: string;
  ocrStatus: string;
  createdAt: string;
}

export function CompliancePage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState<TabKey>('tasks');

  const [tasks, setTasks] = useState<ComplianceTask[]>([]);
  const [rules, setRules] = useState<ComplianceRule[]>([]);
  const [alerts, setAlerts] = useState<AlertsData | null>(null);
  const [matches, setMatches] = useState<SupplierRecord[]>([]);
  const [documents, setDocuments] = useState<PrivateDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Calendar Month/Year
  const now = new Date();
  const [calMonth, setCalMonth] = useState(now.getMonth() + 1);
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calTasks, setCalTasks] = useState<ComplianceTask[]>([]);

  // Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<ComplianceTask | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskCategory, setTaskCategory] = useState('GST Outward Records');
  const [taskDueDate, setTaskDueDate] = useState(toInputDate());
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('MEDIUM');
  const [taskStatus, setTaskStatus] = useState<TaskStatus>('PENDING');
  const [taskNotes, setTaskNotes] = useState('');
  const [taskRuleId, setTaskRuleId] = useState<string | null>(null);
  const [savingTask, setSavingTask] = useState(false);
  const [deleteTaskTarget, setDeleteTaskTarget] = useState<ComplianceTask | null>(null);

  // Supplier Comparison Modal
  const [matchModalOpen, setMatchModalOpen] = useState(false);
  const [supInvNo, setSupInvNo] = useState('');
  const [supName, setSupName] = useState('');
  const [supGstin, setSupGstin] = useState('');
  const [supDate, setSupDate] = useState(toInputDate());
  const [supTaxable, setSupTaxable] = useState('');
  const [supTax, setSupTax] = useState('');
  const [purInvNo, setPurInvNo] = useState('');
  const [purGstin, setPurGstin] = useState('');
  const [purDate, setPurDate] = useState(toInputDate());
  const [purTaxable, setPurTaxable] = useState('');
  const [purTax, setPurTax] = useState('');
  const [savingMatch, setSavingMatch] = useState(false);

  // Resolve Discrepancy Modal
  const [resolveTarget, setResolveTarget] = useState<SupplierRecord | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  // Document Upload
  const [docCategory, setDocCategory] = useState('GST_RECORD');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [taskList, ruleList, alertRes, matchList, docList] = await Promise.all([
        api.get<ComplianceTask[]>('/compliance/tasks'),
        api.get<ComplianceRule[]>('/compliance/rules'),
        api.get<AlertsData>('/compliance/alerts'),
        api.get<SupplierRecord[]>('/compliance/matches'),
        api.get<PrivateDoc[]>('/compliance/documents'),
      ]);
      setTasks(taskList);
      setRules(ruleList);
      setAlerts(alertRes);
      setMatches(matchList);
      setDocuments(docList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load compliance workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    api
      .get<{ tasks: ComplianceTask[] }>(`/compliance/calendar?month=${calMonth}&year=${calYear}`)
      .then((res) => setCalTasks(res.tasks))
      .catch(() => {});
  }, [calMonth, calYear, tasks]);

  const openCreateTask = (rule?: ComplianceRule) => {
    setEditingTask(null);
    setTaskTitle(rule ? rule.title : '');
    setTaskDesc(rule ? rule.description : '');
    setTaskCategory(rule ? rule.category : 'GST Outward Records');
    if (rule?.defaultDueDay) {
      const d = new Date(calYear, calMonth - 1, Math.min(28, rule.defaultDueDay));
      setTaskDueDate(toInputDate(d));
    } else {
      setTaskDueDate(toInputDate());
    }
    setTaskPriority('MEDIUM');
    setTaskStatus('PENDING');
    setTaskNotes('');
    setTaskRuleId(rule?.id ?? null);
    setTaskModalOpen(true);
  };

  const openEditTask = (task: ComplianceTask) => {
    setEditingTask(task);
    setTaskTitle(task.title);
    setTaskDesc(task.description || '');
    setTaskCategory(task.category);
    setTaskDueDate(toInputDate(task.dueDate));
    setTaskPriority(task.priority);
    setTaskStatus(task.status);
    setTaskNotes(task.notes || '');
    setTaskRuleId(task.ruleId);
    setTaskModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTask(true);
    try {
      const payload = {
        title: taskTitle,
        description: taskDesc || null,
        category: taskCategory,
        dueDate: taskDueDate,
        priority: taskPriority,
        status: taskStatus,
        notes: taskNotes || null,
        ruleId: taskRuleId,
      };
      if (editingTask) {
        await api.put(`/compliance/tasks/${editingTask.id}`, payload);
        showToast('Compliance task updated.', 'success');
      } else {
        await api.post('/compliance/tasks', payload);
        showToast('Compliance task created.', 'success');
      }
      setTaskModalOpen(false);
      loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save task.', 'error');
    } finally {
      setSavingTask(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!deleteTaskTarget) return;
    try {
      await api.del(`/compliance/tasks/${deleteTaskTarget.id}`);
      showToast('Compliance task deleted.', 'success');
      setDeleteTaskTarget(null);
      loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete task.', 'error');
    }
  };

  const handleCreateSupplierMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMatch(true);
    try {
      await api.post('/compliance/matches', {
        invoiceNumber: supInvNo,
        supplierName: supName,
        supplierGstin: supGstin || null,
        invoiceDate: supDate,
        taxableValue: Number(supTaxable),
        taxAmount: Number(supTax),
        purchaseInvoiceNumber: purInvNo || null,
        purchaseSupplierGstin: purGstin || null,
        purchaseInvoiceDate: purDate || null,
        purchaseTaxableValue: purTaxable ? Number(purTaxable) : null,
        purchaseTaxAmount: purTax ? Number(purTax) : null,
      });
      showToast('Supplier comparison completed and saved.', 'success');
      setMatchModalOpen(false);
      setSupInvNo('');
      setSupName('');
      setSupGstin('');
      setSupTaxable('');
      setSupTax('');
      setPurInvNo('');
      setPurGstin('');
      setPurTaxable('');
      setPurTax('');
      loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Comparison failed.', 'error');
    } finally {
      setSavingMatch(false);
    }
  };

  const handleResolveDiscrepancy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveTarget) return;
    try {
      await api.put(`/compliance/matches/${resolveTarget.id}/resolve`, {
        matchStatus: 'RESOLVED',
        resolutionNotes,
      });
      showToast('Discrepancy marked as resolved.', 'success');
      setResolveTarget(null);
      setResolutionNotes('');
      loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to resolve record.', 'error');
    }
  };

  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', docCategory);
      await api.post('/compliance/documents', fd);
      showToast('Document uploaded to private GST vault.', 'success');
      loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Document upload failed.', 'error');
    } finally {
      setUploadingDoc(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading GST & Compliance workspace..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-navy-900">GST & Compliance Assistant</h2>
          <p className="text-xs text-slate-500">
            Organize GST records, track deadlines, and compare supplier invoices against purchase
            entries
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadFileFromApi('/compliance/summary/export', 'Compliance-Summary.pdf')
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-navy-900 hover:bg-slate-50"
          >
            <Download className="h-4 w-4 text-teal-600" /> Export Compliance Summary (PDF)
          </button>
          <button
            type="button"
            onClick={() => openCreateTask()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> New Task
          </button>
        </div>
      </div>

      {/* Mandatory Compliance Disclaimer */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <span className="font-bold">Compliance Assistance Notice:</span> MSME SMARTFIN AI helps
            organize documents, compare supplier invoices, and track preparation checklists. It does{' '}
            <strong>not</strong> file GST returns automatically or integrate directly with the
            official GST portal. Always verify tax applicability and statutory dates with an
            authorized Chartered Accountant or tax professional.
          </div>
        </div>
      </div>

      {error && <ErrorAlert message={error} onRetry={loadAll} />}

      {/* Summary Alert Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Overdue Tasks</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-700">
            {alerts?.summaryCounts.overdueComplianceTasks ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Supplier Mismatches</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700">
            {alerts?.summaryCounts.unresolvedSupplierMismatches ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Invoices Missing File</p>
          <p className="mt-1 text-2xl font-extrabold text-navy-900">
            {alerts?.summaryCounts.invoicesWithoutDocument ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Expenses Missing Receipt</p>
          <p className="mt-1 text-2xl font-extrabold text-navy-900">
            {alerts?.summaryCounts.expensesWithoutReceipt ?? 0}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { key: 'tasks', label: 'Tasks & Alerts', icon: ClipboardCheck },
          { key: 'calendar', label: 'Compliance Calendar', icon: Calendar },
          { key: 'matching', label: 'Supplier Matching', icon: Scale },
          { key: 'documents', label: 'GST Document Vault', icon: FolderLock },
          { key: 'rules', label: 'Reference Rules', icon: FileWarning },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as TabKey)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                tab === t.key
                  ? 'bg-navy-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Tasks & Missing Document Alerts */}
      {tab === 'tasks' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {tasks.length === 0 ? (
              <EmptyState
                title="No compliance tasks yet"
                description="Create a task manually or add one from the Reference Rules tab."
                action={
                  <button
                    type="button"
                    onClick={() => openCreateTask()}
                    className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white"
                  >
                    + Add Compliance Task
                  </button>
                }
              />
            ) : (
              tasks.map((task) => (
                <div
                  key={task.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-navy-900">{task.title}</h3>
                      <StatusBadge value={task.status} />
                      <StatusBadge value={task.priority} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {task.category} • Due {formatDate(task.dueDate)}
                    </p>
                    {task.description && (
                      <p className="mt-1 text-xs text-slate-600">{task.description}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditTask(task)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTaskTarget(task)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-navy-900">Record Checklist & Alerts</h3>
            <p className="text-xs text-slate-500">
              Automatically flagged gaps across your invoices and expenses
            </p>
            <div className="mt-4 space-y-2.5">
              {alerts &&
              alerts.missingDocumentAlerts.length === 0 &&
              alerts.invoiceCheckAlerts.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl bg-teal-50 p-3 text-xs font-medium text-teal-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  All recorded invoices and expenses look complete.
                </div>
              ) : (
                [...(alerts?.missingDocumentAlerts || []), ...(alerts?.invoiceCheckAlerts || [])]
                  .slice(0, 12)
                  .map((al, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-950"
                    >
                      {al.title}
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Compliance Calendar */}
      {tab === 'calendar' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-bold text-navy-900">
              Monthly Compliance Calendar —{' '}
              {new Date(calYear, calMonth - 1).toLocaleDateString('en-IN', {
                month: 'long',
                year: 'numeric',
              })}
            </h3>
            <div className="flex gap-2">
              <select
                value={calMonth}
                onChange={(e) => setCalMonth(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {new Date(2026, m - 1).toLocaleDateString('en-IN', { month: 'long' })}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={calYear}
                onChange={(e) => setCalYear(Number(e.target.value))}
                className="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              />
            </div>
          </div>

          {calTasks.length === 0 ? (
            <EmptyState
              title="No tasks scheduled in this month"
              description="Create compliance tasks with due dates in this month to view them here."
            />
          ) : (
            <div className="space-y-3">
              {calTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-4"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 flex-col items-center justify-center rounded-xl bg-navy-900 text-white">
                      <span className="text-[10px] uppercase text-teal-400">
                        {new Date(t.dueDate).toLocaleDateString('en-IN', { month: 'short' })}
                      </span>
                      <span className="text-base font-extrabold leading-none">
                        {new Date(t.dueDate).getDate()}
                      </span>
                    </div>
                    <div>
                      <p className="font-bold text-navy-900">{t.title}</p>
                      <p className="text-xs text-slate-500">{t.category}</p>
                    </div>
                  </div>
                  <StatusBadge value={t.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Supplier Invoice Matching */}
      {tab === 'matching' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-600">
              Compare supplier invoice details with your purchase register to spot GSTIN, date, or
              taxable/tax discrepancies.
            </p>
            <button
              type="button"
              onClick={() => setMatchModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" /> Compare Supplier Invoice
            </button>
          </div>

          {matches.length === 0 ? (
            <EmptyState
              title="No supplier comparisons recorded"
              description="Run a supplier vs purchase invoice check to identify potential GST mismatches."
              action={
                <button
                  type="button"
                  onClick={() => setMatchModalOpen(true)}
                  className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-white"
                >
                  Compare Supplier Record
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {matches.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-navy-900">
                          Inv #{rec.invoiceNumber} — {rec.supplierName}
                        </h4>
                        <StatusBadge value={rec.matchStatus} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        GSTIN: {rec.supplierGstin || 'N/A'} • Date: {formatDate(rec.invoiceDate)} •
                        Taxable: {formatINR(rec.taxableValue)} • Tax: {formatINR(rec.taxAmount)}
                      </p>
                    </div>

                    {rec.matchStatus !== 'MATCHED' && rec.matchStatus !== 'RESOLVED' && (
                      <button
                        type="button"
                        onClick={() => setResolveTarget(rec)}
                        className="rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>

                  {rec.discrepanciesJson && rec.discrepanciesJson.length > 0 && (
                    <div className="mt-3 space-y-1.5 rounded-xl bg-rose-50/70 p-3 text-xs text-rose-900">
                      <p className="font-bold">Detected Discrepancies:</p>
                      {rec.discrepanciesJson.map((d, idx) => (
                        <p key={idx}>
                          • <strong>{d.field}</strong>: {d.message} (Supplier:{' '}
                          {String(d.supplierValue ?? 'N/A')} vs Purchase:{' '}
                          {String(d.purchaseValue ?? 'N/A')})
                        </p>
                      ))}
                    </div>
                  )}

                  {rec.resolutionNotes && (
                    <p className="mt-2 text-xs text-teal-800">
                      <strong>Resolution Note:</strong> {rec.resolutionNotes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: GST Document Organizer */}
      {tab === 'documents' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-slate-700">Document Category:</label>
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              >
                <option value="GST_RECORD">GST Record</option>
                <option value="SALES_INVOICE">Sales Invoice</option>
                <option value="PURCHASE_INVOICE">Purchase Invoice</option>
                <option value="EXPENSE_RECEIPT">Expense Receipt</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700">
              <Upload className="h-4 w-4" />
              {uploadingDoc ? 'Uploading...' : 'Upload Private Document'}
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleUploadDoc}
                className="hidden"
              />
            </label>
          </div>

          {documents.length === 0 ? (
            <EmptyState
              title="No documents stored yet"
              description="Uploaded invoices, receipts, and GST records appear here securely."
            />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-3">File Name</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">OCR Status</th>
                    <th className="px-4 py-3">Uploaded</th>
                    <th className="px-4 py-3 text-right">Download</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {documents.map((doc) => (
                    <tr key={doc.id}>
                      <td className="px-4 py-3 font-medium text-navy-900">{doc.originalName}</td>
                      <td className="px-4 py-3 text-xs">{doc.category.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-3">
                        <StatusBadge value={doc.ocrStatus} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDate(doc.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            downloadFileFromApi(
                              `/compliance/documents/${doc.id}/download`,
                              doc.originalName
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                        >
                          <Download className="h-3.5 w-3.5" /> Download
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Configurable Reference Rules */}
      {tab === 'rules' && (
        <div className="space-y-4">
          {rules.map((rule) => (
            <div key={rule.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                    {rule.category} • {rule.frequency}
                  </span>
                  <h3 className="mt-2 text-base font-bold text-navy-900">{rule.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{rule.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => openCreateTask(rule)}
                  className="shrink-0 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-700"
                >
                  + Add to My Tasks
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                <span>
                  <strong>Source:</strong> {rule.sourceName}
                </span>
                <span>
                  <strong>Last Updated:</strong> {formatDate(rule.lastUpdatedDate)}
                </span>
                <span>
                  <strong>Applicability:</strong> {rule.applicableTo}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-amber-800">{rule.disclaimer}</p>
            </div>
          ))}
        </div>
      )}

      {/* Task Create/Edit Modal */}
      {taskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-lg font-bold text-navy-900">
                {editingTask ? 'Edit Compliance Task' : 'New Compliance Task'}
              </h3>
              <button type="button" onClick={() => setTaskModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveTask} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Task Title *
                </label>
                <input
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Category *
                  </label>
                  <input
                    required
                    value={taskCategory}
                    onChange={(e) => setTaskCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Priority
                  </label>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Status</label>
                  <select
                    value={taskStatus}
                    onChange={(e) => setTaskStatus(e.target.value as TaskStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="PENDING">Pending</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="OVERDUE">Overdue</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Notes</label>
                <input
                  value={taskNotes}
                  onChange={(e) => setTaskNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setTaskModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTask}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white"
                >
                  {savingTask ? 'Saving...' : 'Save Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supplier Match Modal */}
      {matchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-navy-950/60 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-lg font-bold text-navy-900">
                Compare Supplier Invoice vs Purchase Record
              </h3>
              <button type="button" onClick={() => setMatchModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateSupplierMatch} className="space-y-4 p-6">
              <p className="text-xs font-bold uppercase text-blue-600">Supplier Invoice Details</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  required
                  value={supInvNo}
                  onChange={(e) => setSupInvNo(e.target.value)}
                  placeholder="Supplier Inv # *"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="Supplier Name *"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={supGstin}
                  onChange={(e) => setSupGstin(e.target.value.toUpperCase())}
                  placeholder="Supplier GSTIN"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="date"
                  required
                  value={supDate}
                  onChange={(e) => setSupDate(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  value={supTaxable}
                  onChange={(e) => setSupTaxable(e.target.value)}
                  placeholder="Taxable Value *"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  value={supTax}
                  onChange={(e) => setSupTax(e.target.value)}
                  placeholder="Tax Amount *"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <p className="pt-2 text-xs font-bold uppercase text-teal-700">
                Your Purchase Register Entry (Optional if checking missing)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  value={purInvNo}
                  onChange={(e) => setPurInvNo(e.target.value)}
                  placeholder="Purchase Inv #"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={purGstin}
                  onChange={(e) => setPurGstin(e.target.value.toUpperCase())}
                  placeholder="Recorded Supplier GSTIN"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="date"
                  value={purDate}
                  onChange={(e) => setPurDate(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  value={purTaxable}
                  onChange={(e) => setPurTaxable(e.target.value)}
                  placeholder="Purchase Taxable"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  value={purTax}
                  onChange={(e) => setPurTax(e.target.value)}
                  placeholder="Purchase Tax"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setMatchModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMatch}
                  className="rounded-xl bg-navy-900 px-5 py-2 text-sm font-bold text-white"
                >
                  {savingMatch ? 'Comparing...' : 'Run Comparison'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve Discrepancy Modal */}
      {resolveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-navy-900">
              Resolve Discrepancy (#{resolveTarget.invoiceNumber})
            </h3>
            <form onSubmit={handleResolveDiscrepancy} className="mt-4 space-y-4">
              <textarea
                required
                rows={3}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Explain how this discrepancy was verified or corrected..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setResolveTarget(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white"
                >
                  Confirm Resolved
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTaskTarget)}
        title="Delete Compliance Task?"
        description={`Delete "${deleteTaskTarget?.title}"?`}
        onConfirm={handleDeleteTask}
        onCancel={() => setDeleteTaskTarget(null)}
      />
    </div>
  );
}

