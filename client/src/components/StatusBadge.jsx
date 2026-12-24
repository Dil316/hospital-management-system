// Word plus colour, never colour alone (HMS-07 1.1, 8.1). A dot repeats the tone for quick scanning.
const TONES = {
  green: 'bg-green-50 text-green-800 ring-green-600/20',
  amber: 'bg-amber-50 text-amber-900 ring-amber-600/25',
  red: 'bg-red-50 text-red-800 ring-red-600/20',
  blue: 'bg-brand-50 text-brand-800 ring-brand-600/20',
  grey: 'bg-slate-100 text-slate-700 ring-slate-400/25',
};
const DOTS = { green: 'bg-green-600', amber: 'bg-amber-500', red: 'bg-red-600', blue: 'bg-brand-600', grey: 'bg-slate-400' };

export default function StatusBadge({ tone = 'grey', children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${TONES[tone]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOTS[tone]}`} aria-hidden="true" />
      {children}
    </span>
  );
}
