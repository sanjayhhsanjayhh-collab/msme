import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Building2, Plus, ShieldAlert, Users } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ErrorAlert, LoadingSpinner, StatusBadge } from '../../components/StateBlocks';
import { BusinessCategory, ComplianceRule } from '../../types';
import { formatDate } from '../../utils/format';

interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
  ownedBusinesses: Array<{
    id: string;
    name: string;
    categoryName: string;
    state: string;
    _count: { invoices: number; expenses: number; complianceTasks: number; documents: number };
  }>;
}

interface PlatformAnalytics {
  stats: {
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    totalBusinesses: number;
    totalInvoices: number;
    totalExpenses: number;
    totalDocuments: number;
    totalComplianceTasks: number;
    totalAiQueries: number;
  };
  recentAuditEvents: Array<{
    id: string;
    action: string;
    entityType: string | null;
    status: string;
    createdAt: string;
  }>;
}

export function AdminPage() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [analytics, setAnalytics] = useState<PlatformAnalytics | null>(null);
  const [categories, setCategories] = useState<BusinessCategory[]>([]);
  const [rules, setRules] = useState<ComplianceRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // New Compliance Rule form state
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleCategory, setRuleCategory] = useState('GST Outward Records');
  const [ruleDesc, setRuleDesc] = useState('');
  const [ruleFreq, setRuleFreq] = useState('Monthly');
  const [ruleSource, setRuleSource] = useState('Internal MSME Reference');

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [uRes, aRes, cRes, rRes] = await Promise.all([
        api.get<AdminUserRow[]>('/admin/users'),
        api.get<PlatformAnalytics>('/admin/analytics'),
        api.get<BusinessCategory[]>('/admin/categories'),
        api.get<ComplianceRule[]>('/admin/compliance-rules'),
      ]);
      setUsers(uRes);
      setAnalytics(aRes);
      setCategories(cRes);
      setRules(rRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  const toggleUserStatus = async (u: AdminUserRow) => {
    const nextStatus = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await api.put(`/admin/users/${u.id}/status`, {
        status: nextStatus,
        reason: `Changed by admin to ${nextStatus}`,
      });
      showToast(`Account ${u.email} is now ${nextStatus}.`, 'success');
      loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await api.post('/admin/categories', {
        name: newCatName.trim(),
        description: newCatDesc.trim() || null,
        isActive: true,
      });
      setNewCatName('');
      setNewCatDesc('');
      showToast('Business category added.', 'success');
      loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add category.', 'error');
    }
  };

  const handleToggleCategory = async (cat: BusinessCategory) => {
    try {
      await api.put(`/admin/categories/${cat.id}`, {
        name: cat.name,
        description: cat.description,
        isActive: !cat.isActive,
      });
      showToast(`Category "${cat.name}" ${!cat.isActive ? 'activated' : 'disabled'}.`, 'success');
      loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update category.', 'error');
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/admin/compliance-rules', {
        title: ruleTitle.trim(),
        category: ruleCategory.trim(),
        description: ruleDesc.trim(),
        frequency: ruleFreq,
        applicableTo: 'Applicable MSMEs (verify with tax advisor)',
        sourceName: ruleSource.trim(),
        lastUpdatedDate: new Date().toISOString().slice(0, 10),
        disclaimer:
          'Reference guidance only. Verify statutory requirements with an authorized tax professional.',
        isActive: true,
      });
      setRuleTitle('');
      setRuleDesc('');
      showToast('Compliance reference rule added.', 'success');
      loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add rule.', 'error');
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    try {
      await api.del(`/admin/compliance-rules/${ruleId}`);
      showToast('Compliance rule deleted.', 'success');
      loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete rule.', 'error');
    }
  };

  if (loading) return <LoadingSpinner label="Loading Admin Governance Panel..." />;
  if (error) return <ErrorAlert message={error} onRetry={loadAdmin} />;

  const stats = analytics?.stats;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-teal-400">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-xl font-extrabold text-navy-900">Admin Governance Panel</h2>
          <p className="text-xs text-slate-500">
            Platform metrics, account governance, categories, compliance rules, and audit trail
          </p>
        </div>
      </div>

      {/* Platform Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Registered Users</p>
          <p className="mt-1 text-2xl font-extrabold text-navy-900">{stats?.totalUsers ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Businesses</p>
          <p className="mt-1 text-2xl font-extrabold text-navy-900">
            {stats?.totalBusinesses ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Total Invoices</p>
          <p className="mt-1 text-2xl font-extrabold text-teal-700">
            {stats?.totalInvoices ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">Total Expenses</p>
          <p className="mt-1 text-2xl font-extrabold text-blue-700">
            {stats?.totalExpenses ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold text-slate-500">AI Queries</p>
          <p className="mt-1 text-2xl font-extrabold text-navy-900">
            {stats?.totalAiQueries ?? 0}
          </p>
        </div>
      </div>

      {/* Registered Users & Business Summaries */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-navy-900">
          <Users className="h-4 w-4 text-blue-600" /> Registered Accounts & Business Summaries
        </h3>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-bold uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2.5">User</th>
                <th className="px-3 py-2.5">Business</th>
                <th className="px-3 py-2.5">Usage Counts</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const biz = u.ownedBusinesses[0];
                return (
                  <tr key={u.id}>
                    <td className="px-3 py-3">
                      <div className="font-bold text-navy-900">{u.fullName}</div>
                      <div className="text-slate-500">
                        {u.email} ({u.role})
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      {biz ? (
                        <div>
                          <div className="font-semibold text-navy-900">{biz.name}</div>
                          <div className="text-slate-500">
                            {biz.categoryName} • {biz.state}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">No business</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {biz
                        ? `${biz._count.invoices} inv, ${biz._count.expenses} exp, ${biz._count.complianceTasks} tasks`
                        : '—'}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge value={u.status} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleUserStatus(u)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold text-navy-900 hover:bg-slate-50"
                      >
                        {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Categories & Compliance Rules */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-navy-900">
            <Building2 className="h-4 w-4 text-teal-600" /> Supported Business Categories
          </h3>
          <form onSubmit={handleAddCategory} className="mb-4 flex gap-2">
            <input
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
          <div className="max-h-60 space-y-2 overflow-y-auto">
            {categories.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-navy-900">{c.name}</span>
                  <span className="ml-2 text-slate-500">
                    ({c._count?.businesses ?? 0} business(es))
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleCategory(c)}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-navy-900"
                >
                  {c.isActive ? 'Active' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-navy-900">
            <Activity className="h-4 w-4 text-blue-600" /> Recent Audit Events
          </h3>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {analytics?.recentAuditEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-bold text-navy-900">{ev.action}</span>
                  <span className="ml-2 text-slate-500">{ev.entityType}</span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge value={ev.status} />
                  <span className="text-[11px] text-slate-400">{formatDate(ev.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Manage Compliance Reference Rules */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="mb-3 text-sm font-bold text-navy-900">
          Manage Compliance Reference Information ({rules.length})
        </h3>
        <form onSubmit={handleAddRule} className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            required
            value={ruleTitle}
            onChange={(e) => setRuleTitle(e.target.value)}
            placeholder="Reference Rule Title *"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <input
            required
            value={ruleCategory}
            onChange={(e) => setRuleCategory(e.target.value)}
            placeholder="Category *"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <input
            required
            value={ruleDesc}
            onChange={(e) => setRuleDesc(e.target.value)}
            placeholder="Guidance description *"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <div className="flex gap-2">
            <select
              value={ruleFreq}
              onChange={(e) => setRuleFreq(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
            >
              <option value="Monthly">Monthly</option>
              <option value="Quarterly">Quarterly</option>
              <option value="Annual">Annual</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white"
            >
              Add Rule
            </button>
          </div>
        </form>
        <div className="space-y-2">
          {rules.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
            >
              <div>
                <span className="font-bold text-navy-900">{r.title}</span>
                <span className="ml-2 text-slate-500">
                  ({r.category} • {r.frequency} • Source: {r.sourceName})
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteRule(r.id)}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
