import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Bot,
  Building2,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';

export function DashboardLayout() {
  const { user, business, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let mounted = true;
    api
      .get<{ unreadCount: number }>('/notifications')
      .then((res) => {
        if (mounted) setUnreadCount(res.unreadCount || 0);
      })
      .catch(() => {
        // ignore silent background badge refresh error
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    showToast('You have been logged out securely.', 'info');
    navigate('/login');
  };

  const navItems = [
    { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/app/invoices', label: 'Invoices & OCR', icon: FileText },
    { to: '/app/expenses', label: 'Expenses', icon: Receipt },
    { to: '/app/compliance', label: 'GST & Compliance', icon: ClipboardCheck },
    { to: '/app/analytics', label: 'Analytics & Reports', icon: BarChart3 },
    { to: '/app/assistant', label: 'AI Assistant', icon: Bot },
    { to: '/app/notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { to: '/app/settings', label: 'Business Profile', icon: Settings },
  ];

  if (user?.role === 'ADMIN') {
    navItems.push({ to: '/app/admin', label: 'Admin Panel', icon: ShieldAlert });
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-navy-950/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-navy-900 text-slate-200 transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-navy-800 px-5 py-4">
          <Link to="/app/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-teal-400 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-white">MSME SMARTFIN</p>
              <p className="text-[11px] font-semibold text-teal-400">AI FINANCE SUITE</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-navy-800 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {business && (
          <div className="mx-3 mt-4 rounded-xl border border-navy-700 bg-navy-800/70 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-teal-400">
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{business.name}</span>
            </div>
            <p className="mt-1 truncate text-[11px] text-slate-400">
              {business.gstin ? `GSTIN: ${business.gstin}` : `${business.businessType} • ${business.state}`}
            </p>
          </div>
        )}

        <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="rounded-full bg-teal-500 px-2 py-0.5 text-[11px] font-bold text-navy-950">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-navy-800 p-4">
          <div className="mb-3 px-1">
            <p className="truncate text-sm font-semibold text-white">{user?.fullName}</p>
            <p className="truncate text-xs text-slate-400">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-navy-700 bg-navy-800 px-3 py-2 text-sm font-semibold text-slate-200 transition hover:bg-rose-600 hover:border-rose-600 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-sm font-bold text-navy-900 sm:text-base">
                {business?.name || 'Admin Console'}
              </h1>
              <p className="text-xs text-slate-500">
                {business ? `${business.categoryName} • ${business.state}` : 'Platform Administration'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/app/notifications"
              className="relative rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-500 px-1 text-[10px] font-bold text-navy-950">
                  {unreadCount}
                </span>
              )}
            </Link>
            <Link
              to="/app/assistant"
              className="hidden items-center gap-1.5 rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 sm:inline-flex"
            >
              <Bot className="h-4 w-4 text-teal-400" />
              Ask AI Assistant
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

