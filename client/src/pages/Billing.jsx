// S19 Bills list: search, status filter, outstanding total (BL-07, BL-10).
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { billsApi } from '../api/inc4';
import { errorMessage } from '../api/client';
import { useToast } from '../context/ToastContext.jsx';
import { BILL_STATUS, money } from '../config/format';
import PageHeader from '../components/PageHeader.jsx';
import Pagination from '../components/Pagination.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const FILTERS = [['Outstanding', 'Outstanding'], ['', 'All'], ['Paid', 'Paid'], ['Cancelled', 'Cancelled']];

export default function Billing() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ total: 0, outstanding: 0 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('Outstanding');
  const [search, setSearch] = useState('');

  const load = useCallback(() => billsApi.list({ page, limit: 20, status: status || undefined, search: search.trim() || undefined })
    .then((r) => { setRows(r.data); setMeta(r.meta); }).catch((e) => toast(errorMessage(e), 'error')), [page, status, search, toast]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  return (
    <div>
      <PageHeader title="Billing" subtitle={status === 'Outstanding' ? `LKR ${money(meta.outstanding)} outstanding across ${meta.total} bill(s)` : `${meta.total} bill(s)`} />
      <div className="rounded-xl border border-slate-200 bg-white shadow-panel">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
          <input className="input max-w-sm" placeholder="Search patient, ID, phone or invoice no." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <div className="flex gap-2">
            {FILTERS.map(([k, label]) => (
              <button key={label} onClick={() => { setStatus(k); setPage(1); }}
                className={`rounded-full border px-3 py-1 text-sm ${status === k ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-300 bg-white'}`}>{label}</button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-700"><tr><th className="px-4 py-2 font-medium">Bill</th><th className="px-4 py-2 font-medium">Patient</th>
              <th className="hidden px-4 py-2 font-medium lg:table-cell">Visit</th><th className="px-4 py-2 text-right font-medium">Total (LKR)</th>
              <th className="px-4 py-2 text-right font-medium">Balance</th><th className="px-4 py-2 font-medium">Status</th><th /></tr></thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.bill_id} className="border-t border-slate-100">
                  <td className="px-4 py-2">{b.invoice_no || <span className="text-slate-500">Bill #{b.bill_id}</span>}<div className="text-xs text-slate-500">{b.created_at}</div></td>
                  <td className="px-4 py-2">{b.patient_name}<span className="text-slate-500"> · {b.patient_code}</span></td>
                  <td className="hidden px-4 py-2 lg:table-cell">{b.visit_date ? `${b.visit_date} · ${b.doctor_name}` : '—'}</td>
                  <td className="px-4 py-2 text-right">{money(b.total)}</td>
                  <td className={`px-4 py-2 text-right ${b.balance > 0 && b.status !== 'Cancelled' ? 'font-semibold' : ''}`}>{b.status === 'Cancelled' ? '—' : money(b.balance)}</td>
                  <td className="px-4 py-2"><StatusBadge tone={BILL_STATUS[b.status].tone}>{BILL_STATUS[b.status].label}</StatusBadge></td>
                  <td className="px-4 py-2 text-right"><Link className="text-blue-600 hover:underline" to={`/billing/${b.bill_id}`}>Open</Link></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan="7" className="empty-cell">No bills.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} limit={20} total={meta.total} onPage={setPage} />
      </div>
    </div>
  );
}
