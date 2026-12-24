// Page title with the module's icon, an optional subtitle, and the page's actions on the right.
import { useLocation } from 'react-router-dom';
import { iconFor } from '../config/icons';

export default function PageHeader({ title, subtitle, children, icon = true }) {
  const { pathname } = useLocation();
  const Icon = icon ? iconFor(pathname) : null;
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3.5">
        {Icon && (
          <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/10 sm:flex">
            <Icon size={22} aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-[24px] font-bold leading-tight text-slate-900 sm:text-[26px]">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
