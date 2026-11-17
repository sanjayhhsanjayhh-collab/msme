import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
  { to: '/features', label: 'Features' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/contact', label: 'Contact' },
];

export function PublicLayout() {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-navy-900 text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-teal-400 text-white shadow-md">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-extrabold tracking-tight text-white">
                MSME SMARTFIN <span className="text-teal-400">AI</span>
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 md:flex">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  `text-sm font-medium transition ${
                    isActive ? 'text-teal-400' : 'text-slate-300 hover:text-white'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <Link
                to="/app/dashboard"
                className="rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-navy-950 transition hover:bg-teal-400"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl border border-slate-600 px-4 py-2 text-sm font-semibold text-white transition hover:border-slate-400 hover:bg-navy-800"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
                >
                  Register
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="rounded-lg p-2 text-slate-300 hover:bg-navy-800 md:hidden"
            aria-label="Toggle navigation menu"
          >
            {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {menuOpen && (
          <div className="border-t border-navy-700 bg-navy-900 px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3">
              {NAV_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/'}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive ? 'bg-navy-800 text-teal-400' : 'text-slate-300 hover:bg-navy-800'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
              <div className="mt-2 flex flex-col gap-2 border-t border-navy-700 pt-3">
                {user ? (
                  <Link
                    to="/app/dashboard"
                    onClick={() => setMenuOpen(false)}
                    className="rounded-xl bg-teal-500 px-4 py-2 text-center text-sm font-semibold text-navy-950"
                  >
                    Go to Dashboard
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/login"
                      onClick={() => setMenuOpen(false)}
                      className="rounded-xl border border-slate-600 px-4 py-2 text-center text-sm font-semibold text-white"
                    >
                      Login
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMenuOpen(false)}
                      className="rounded-xl bg-blue-600 px-4 py-2 text-center text-sm font-semibold text-white"
                    >
                      Register
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-800 bg-navy-950 text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
            <div className="md:col-span-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-6 w-6 text-teal-400" />
                <span className="text-lg font-extrabold text-white">MSME SMARTFIN AI</span>
              </div>
              <p className="mt-3 max-w-md text-sm text-slate-400">
                Intelligent financial management, document organization, and GST compliance
                preparation built specifically for micro and small businesses.
              </p>
              <p className="mt-3 text-xs text-slate-500">
                Disclaimer: MSME SMARTFIN AI is a financial organization and compliance assistance
                platform. It does not file GST returns automatically or replace a qualified tax
                professional.
              </p>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-white">Platform</h4>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/about" className="hover:text-teal-400">
                    About
                  </Link>
                </li>
                <li>
                  <Link to="/features" className="hover:text-teal-400">
                    Features
                  </Link>
                </li>
                <li>
                  <Link to="/how-it-works" className="hover:text-teal-400">
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-teal-400">
                    Contact
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-white">Legal & Access</h4>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/login" className="hover:text-teal-400">
                    Login
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-teal-400">
                    Create Business Account
                  </Link>
                </li>
                <li>
                  <Link to="/privacy-policy" className="hover:text-teal-400">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-teal-400">
                    Terms & Conditions
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-10 border-t border-slate-800 pt-6 text-center text-xs text-slate-500">
            © {new Date().getFullYear()} MSME SMARTFIN AI. Built for MSME Financial & Compliance Readiness.
          </div>
        </div>
      </footer>
    </div>
  );
}

