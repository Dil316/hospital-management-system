// Dashboard charts (DB-03, DB-02). One series each, so one colour: --chart-1 (checked for chroma and contrast
// on the light and dark surfaces). Hover or keyboard focus shows a tooltip; a hidden table gives screen readers
// the same numbers.
import { useState } from 'react';

function Tip({ tip }) {
  if (!tip) return null;
  return (
    <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-slate-50 shadow-lg"
      style={{ left: tip.x, top: tip.y - 8 }} role="tooltip">
      <b>{tip.title}</b><span className="ml-2">{tip.value}</span>
    </div>
  );
}

function SrTable({ caption, head, rows }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

// Vertical columns over time: one column per day, labels under each, the value printed on today's column
// and on the highest one only (every value is in the tooltip).
export function ColumnChart({ caption, data, label, value, format, capFormat = format, height = 160 }) {
  const [tip, setTip] = useState(null);
  const max = Math.max(...data.map(value), 0);
  const top = max || 1;
  const hiIdx = data.reduce((best, d, i) => (value(d) > value(data[best]) ? i : best), 0);
  const show = (e, d) => {
    const box = e.currentTarget.getBoundingClientRect();
    const host = e.currentTarget.closest('[data-chart]').getBoundingClientRect();
    setTip({ x: box.left - host.left + box.width / 2, y: box.top - host.top, title: label(d), value: format(value(d)) });
  };
  return (
    <div data-chart className="relative">
      {/* Columns are measured against this box only; the printed value sits above the column, outside the scale. */}
      <div className="flex items-end justify-between gap-2 border-b border-slate-300 pt-6" style={{ height: height + 24 }}>
        {data.map((d, i) => {
          const v = value(d);
          const pct = (v / top) * 100;
          const labelled = v > 0 && (i === data.length - 1 || i === hiIdx);
          return (
            <div key={label(d)} className="flex flex-1 justify-center" style={{ height }}>
              <div className="flex h-full items-end">
              <div tabIndex={0} aria-label={`${label(d)}: ${format(v)}`}
                onMouseEnter={(e) => show(e, d)} onFocus={(e) => show(e, d)} onMouseLeave={() => setTip(null)} onBlur={() => setTip(null)}
                className="relative w-6 shrink-0 cursor-default rounded-t-[4px] outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-brand-600"
                style={{ height: v > 0 ? `max(${pct}%, 3px)` : 0, background: 'var(--chart-1)' }}>
                {labelled && <span className="tabular absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap text-xs font-bold text-slate-700">{capFormat(v)}</span>}
              </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between gap-2">
        {data.map((d, i) => (
          <span key={label(d)} className={`flex-1 text-center text-xs ${i === data.length - 1 ? 'font-bold text-slate-700' : 'text-slate-500'}`}>{label(d)}</span>
        ))}
      </div>
      <Tip tip={tip} />
      <SrTable caption={caption} head={['Day', 'Amount']} rows={data.map((d) => [label(d), format(value(d))])} />
    </div>
  );
}

// Horizontal ranked bars: one per category, longest first, the value at the tip of each bar.
export function BarList({ caption, data, label, value, format }) {
  const [tip, setTip] = useState(null);
  const max = Math.max(...data.map(value), 0) || 1;
  const show = (e, d) => {
    const box = e.currentTarget.getBoundingClientRect();
    const host = e.currentTarget.closest('[data-chart]').getBoundingClientRect();
    setTip({ x: box.left - host.left + box.width / 2, y: box.top - host.top, title: label(d), value: format(value(d)) });
  };
  return (
    <div data-chart className="relative space-y-2.5">
      {data.map((d) => {
        const v = value(d);
        return (
          <div key={label(d)} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 text-sm">
            <span className="truncate text-slate-700" title={label(d)}>{label(d)}</span>
            <div className="flex items-center gap-2 border-l border-slate-300">
              <div tabIndex={0} aria-label={`${label(d)}: ${format(v)}`}
                onMouseEnter={(e) => show(e, d)} onFocus={(e) => show(e, d)} onMouseLeave={() => setTip(null)} onBlur={() => setTip(null)}
                className="h-5 rounded-r-[4px] outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-brand-600"
                style={{ width: v > 0 ? `max(${(v / max) * 85}%, 3px)` : 0, background: 'var(--chart-1)' }} />
              <span className="tabular text-xs font-bold text-slate-700">{format(v)}</span>
            </div>
          </div>
        );
      })}
      <Tip tip={tip} />
      <SrTable caption={caption} head={['Department', 'Appointments']} rows={data.map((d) => [label(d), format(value(d))])} />
    </div>
  );
}
