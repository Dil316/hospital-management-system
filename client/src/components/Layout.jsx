// One layout for every screen: role menu left, top bar, work area (HMS-07 section 3).
// Wide screens: full menu. Tablets: icon rail. Phones: the menu slides out from the left.
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { HeartPulse, LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { menuFor, ROLE_LABELS } from '../config/menu.js';
import { ICONS } from '../config/icons';
import { HOSPITAL } from '../config/hospital';
import ThemeToggle from './ThemeToggle.jsx';

const initials = (name) => name.replace(/^Dr\.?\s+/i, '').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const today = () => new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Gives every table cell its column name, so on a phone each row can show as a labelled card.
function useStackedTables(ref) {
  useEffect(() => {
    const label = () => {
      ref.current?.querySelectorAll('table').forEach((table) => {
        const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
        if (!heads.length) return;
        table.classList.add('stack-sm');
        table.querySelectorAll('tbody tr').forEach((tr) => {
          [...tr.children].forEach((td, i) => {
            if (td.colSpan > 1) return;
            if (td.getAttribute('data-label') !== heads[i]) td.setAttribute('data-label', heads[i] ?? '');
          });
        });
      });
    };
    label();
    const obs = new MutationObserver(label);
    obs.observe(ref.current, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, [ref]);
}

function MenuLinks({ items, compact, onPick }) {
  return items.map((item) => {
    const Icon = ICONS[item.path] || LayoutDashboard;
    return (
      <NavLink key={item.path} to={item.path} title={item.label} onClick={onPick}
        className={({ isActive }) =>
          `group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] transition-colors ${
            isActive ? 'bg-brand-50 font-bold text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}>
        {({ isActive }) => (
          <>
            {isActive && <span className="absolute -left-2 bottom-1.5 top-1.5 w-1 rounded-r bg-brand-600" aria-hidden="true" />}
            <Icon size={18} strokeWidth={isActive ? 2.25 : 1.75} className={isActive ? 'text-brand-600' : 'text-slate-400 group-hover:text-slate-600'} aria-hidden="true" />
            <span className={compact ? 'hidden truncate lg:inline' : 'truncate'}>{item.label}</span>
          </>
        )}
      </NavLink>
    );
  });
}

function Brand({ compact }) {
  return (
    <div className="flex items-center gap-3 px-4 py-5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white">
        <HeartPulse size={20} aria-hidden="true" />
      </span>
      <span className={compact ? 'hidden min-w-0 lg:block' : 'min-w-0'}>
        <span className="block truncate text-[15px] font-bold leading-tight text-slate-900">{HOSPITAL.name}</span>
        <span className="block text-xs text-slate-500">Hospital Management System</span>
      </span>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const mainRef = useRef(null);
  useStackedTables(mainRef);
  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    if (!drawer) return undefined;
    const onKey = (e) => e.key === 'Escape' && setDrawer(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);

  const items = menuFor(user.role);
  const work = items.filter((i) => i.path !== '/change-password');
  const account = items.filter((i) => i.path === '/change-password');

  return (
    <div className="flex min-h-screen">
      {/* Tablet and desktop: fixed menu (icons only between 768 and 1024 px). */}
      <aside className="sticky top-0 hidden h-screen w-16 shrink-0 flex-col border-r border-slate-200 bg-white md:flex lg:w-64">
        <Brand compact />
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4" aria-label="Main menu"><MenuLinks items={work} compact /></nav>
        {account.length > 0 && <div className="border-t border-slate-200 p-2"><MenuLinks items={account} compact /></div>}
      </aside>

      {/* Phone: slide-out menu. */}
      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Main menu">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setDrawer(false)} />
          <aside className="drawer-in absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between pr-3">
              <Brand />
              <button onClick={() => setDrawer(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close menu"><X size={20} /></button>
            </div>
            <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4"><MenuLinks items={work} /></nav>
            <div className="space-y-0.5 border-t border-slate-200 p-3">
              <MenuLinks items={account} />
              <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[14px] text-slate-600 hover:bg-slate-100">
                <LogOut size={18} className="text-slate-400" aria-hidden="true" /> Log out
              </button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-2.5 backdrop-blur sm:px-6">
          <button onClick={() => setDrawer(true)} className="-ml-1 rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden" aria-label="Open menu">
            <Menu size={22} />
          </button>
          <span className="truncate text-[15px] font-bold text-slate-900 md:hidden">{HOSPITAL.name}</span>
          <p className="hidden text-sm text-slate-500 md:block">{today()}</p>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800" title={`${user.name} · ${ROLE_LABELS[user.role]}`}>
              {initials(user.name)}
            </span>
            <span className="hidden leading-tight sm:block">
              <span className="block text-sm font-bold text-slate-900">{user.name}</span>
              <span className="block text-xs text-slate-500">{ROLE_LABELS[user.role]}</span>
            </span>
            <button onClick={logout}
              className="ml-1 hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 md:inline-flex">
              <LogOut size={16} aria-hidden="true" /> Log out
            </button>
          </div>
        </header>
        <main ref={mainRef} className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
