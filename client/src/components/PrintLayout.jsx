// A4 print page: hospital header, content, print button hidden when printing (HMS-07 1.3 PrintView).
import { useEffect } from 'react';
import { HOSPITAL } from '../config/hospital';

export default function PrintLayout({ title, children, ready = true }) {
  useEffect(() => { document.title = `${title} - ${HOSPITAL.name}`; }, [title]);
  return (
    <div className="min-h-screen bg-slate-100 py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[210mm] justify-end gap-2 print:hidden">
        <button className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm" onClick={() => window.close()}>Close</button>
        <button className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white disabled:bg-blue-300" disabled={!ready} onClick={() => window.print()}>Print</button>
      </div>
      <div className="mx-auto max-w-[210mm] bg-white p-10 text-sm text-slate-900 shadow print:max-w-none print:p-0 print:shadow-none">
        <header className="mb-6 border-b-2 border-slate-800 pb-3 text-center">
          <div className="text-xl font-bold">{HOSPITAL.name}</div>
          <div className="text-xs text-slate-600">{HOSPITAL.address} · Tel {HOSPITAL.phone}</div>
          <div className="mt-2 text-base font-semibold uppercase tracking-wide">{title}</div>
        </header>
        {children}
      </div>
    </div>
  );
}
