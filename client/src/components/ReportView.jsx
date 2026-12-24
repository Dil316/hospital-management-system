// Shows any report returned by /reports/:type: summary figures, then one table per section.
import { money } from '../config/format';

export const cell = (v, type) => {
  if (v === null || v === undefined || v === '') return type ? '0' : '—';
  if (type === 'money') return money(v);
  if (type === 'int') return Number(v).toLocaleString('en-LK');
  return String(v);
};

export default function ReportView({ report, print }) {
  return (
    <div className="space-y-5">
      <div className={`grid gap-3 ${print ? 'grid-cols-4' : 'grid-cols-2 lg:grid-cols-4'}`}>
        {report.summary.map((s) => (
          <div key={s.label} className={print ? 'border border-slate-300 p-2' : 'rounded-xl border border-slate-200 bg-white shadow-panel p-3'}>
            <div className="text-xs text-slate-500">{s.label}</div>
            <div className={print ? 'text-base font-semibold' : 'text-xl font-semibold'}>{cell(s.value, s.type || (typeof s.value === 'number' ? 'int' : undefined))}</div>
          </div>
        ))}
      </div>
      {report.sections.map((sec) => (
        <section key={sec.title} className={print ? 'break-inside-avoid' : 'rounded-xl border border-slate-200 bg-white shadow-panel'}>
          <h2 className={print ? 'mb-1 font-semibold' : 'border-b border-slate-200 px-4 py-2 font-semibold'}>{sec.title}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className={print ? 'border-y border-slate-800' : 'bg-slate-50 text-slate-700'}>
                <tr>{sec.columns.map((c) => <th key={c.key} className={`px-3 py-1.5 font-medium ${c.type ? 'text-right' : ''}`}>{c.label}</th>)}</tr>
              </thead>
              <tbody>
                {sec.rows.map((r, i) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <tr key={i} className="border-b border-slate-100">{sec.columns.map((c) => <td key={c.key} className={`px-3 py-1.5 ${c.type ? 'text-right' : ''}`}>{cell(r[c.key], c.type)}</td>)}</tr>
                ))}
                {sec.rows.length === 0 && <tr><td colSpan={sec.columns.length} className="px-3 py-4 text-center text-slate-500">No data for this period.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

// RP-08: one CSV file with every section, opened directly by Excel.
export function downloadCsv(report) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [[report.title], [`Period`, report.period.from, report.period.to], []];
  report.summary.forEach((s) => lines.push([s.label, s.value]));
  report.sections.forEach((sec) => {
    lines.push([], [sec.title], sec.columns.map((c) => c.label));
    sec.rows.forEach((r) => lines.push(sec.columns.map((c) => r[c.key])));
  });
  const blob = new Blob([`﻿${lines.map((l) => l.map(esc).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${report.type}-report-${report.period.from}-to-${report.period.to}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
