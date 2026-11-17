import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Info, MailWarning } from 'lucide-react';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { EmptyState, ErrorAlert, LoadingSpinner } from '../../components/StateBlocks';
import { NotificationItem } from '../../types';
import { formatDate } from '../../utils/format';

export function NotificationsPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [prefs, setPrefs] = useState({
    emailNotifications: false,
    deadlineReminders: true,
    overdueAlerts: true,
  });
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<{
        notifications: NotificationItem[];
        unreadCount: number;
        emailConfigured: boolean;
        preferences: typeof prefs;
      }>('/notifications');
      setItems(data.notifications);
      setUnreadCount(data.unreadCount);
      setEmailConfigured(data.emailConfigured);
      if (data.preferences) setPrefs(data.preferences);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markRead = async (id: string) => {
    try {
      await api.put(`/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      showToast('Failed to update notification.', 'error');
    }
  };

  const markAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      showToast('All notifications marked as read.', 'success');
    } catch {
      showToast('Failed to mark all as read.', 'error');
    }
  };

  const updatePref = async (key: keyof typeof prefs, value: boolean) => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try {
      const res = await api.put<{ notice?: string | null }>('/notifications/preferences', {
        [key]: value,
      });
      showToast(res.notice || 'Notification preferences saved.', res.notice ? 'info' : 'success');
    } catch {
      showToast('Failed to save preferences.', 'error');
    }
  };

  const visibleItems = filter === 'unread' ? items.filter((i) => !i.isRead) : items;

  if (loading) return <LoadingSpinner label="Checking alerts & reminders..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-extrabold text-navy-900">Notifications & Reminders</h2>
          <p className="text-xs text-slate-500">
            {unreadCount} unread notification(s) across deadlines, overdue invoices, and missing
            documents
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setFilter(filter === 'all' ? 'unread' : 'all')}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-navy-900"
          >
            {filter === 'all' ? 'Show Unread Only' : 'Show All'}
          </button>
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
          >
            <CheckCheck className="h-4 w-4 text-teal-400" /> Mark All Read
          </button>
        </div>
      </div>

      {!emailConfigured && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <MailWarning className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <strong>Email delivery is not configured:</strong> SMTP credentials are not set on the
            server, so reminders run reliably in-app. Configure <code>SMTP_HOST</code>,{' '}
            <code>SMTP_USER</code>, and <code>SMTP_PASS</code> in <code>.env</code> to enable email
            alerts.
          </div>
        </div>
      )}

      {error && <ErrorAlert message={error} onRetry={loadNotifications} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {visibleItems.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title="You're all caught up"
              description="No notifications match the current filter."
            />
          ) : (
            visibleItems.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-4 rounded-2xl border p-4 ${
                  n.isRead ? 'border-slate-200 bg-white' : 'border-blue-300 bg-blue-50/40'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    {!n.isRead && <span className="h-2 w-2 rounded-full bg-teal-500" />}
                    <h3 className="text-sm font-bold text-navy-900">{n.title}</h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-400">
                    <span>{formatDate(n.createdAt)}</span>
                    {n.link && (
                      <Link to={n.link} className="font-semibold text-blue-600 hover:underline">
                        Open Module →
                      </Link>
                    )}
                  </div>
                </div>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {/* Preferences */}
        <div className="h-fit rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-bold text-navy-900">Notification Preferences</h3>
          </div>

          <div className="mt-4 space-y-4 text-sm">
            <label className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-700">
                Compliance Deadline Reminders
              </span>
              <input
                type="checkbox"
                checked={prefs.deadlineReminders}
                onChange={(e) => updatePref('deadlineReminders', e.target.checked)}
                className="h-4 w-4 accent-teal-600"
              />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-700">
                Overdue & Due-Soon Invoice Alerts
              </span>
              <input
                type="checkbox"
                checked={prefs.overdueAlerts}
                onChange={(e) => updatePref('overdueAlerts', e.target.checked)}
                className="h-4 w-4 accent-teal-600"
              />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-700">
                Email Delivery {emailConfigured ? '(Ready)' : '(SMTP Unconfigured)'}
              </span>
              <input
                type="checkbox"
                checked={prefs.emailNotifications}
                onChange={(e) => updatePref('emailNotifications', e.target.checked)}
                className="h-4 w-4 accent-teal-600"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

