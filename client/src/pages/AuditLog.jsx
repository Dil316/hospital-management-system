// S05 Audit log, read-only (UM-12, NFR-09).
import { useCallback, useEffect, useState } from 'react';
import { listAuditLogs } from '../api/audit';
import { errorMessage } from '../api/client';
import { useToast } from '../context/ToastContext.jsx';
import Pagination from '../components/Pagination.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const LIMIT = 20;
const ACTIONS = ['LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'CREATE', 'UPDATE', 'DELETE', 'CANCEL'];
const TONE = { LOGIN_FAILED: 'red', CANCEL: 'amber', DELETE: 'red', CREATE: 'green', UPDATE: 'blue' };

const summary = (row) => {
  const v = row.new_values || row.old_values;
  if (!v) return '';
  const obj = typeof v === 'string' ? JSON.parse(v) : v;
  return Object.entries(obj).slice(0, 3).map(([k, val]) => `${k}: ${val}`).join(', ');
};

export default function AuditLog() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ action: '', from: '', to: '' });

  const load = useCallback(async () => {
    const params = { page, limit: LIMIT };
    Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });
    try {
      const res = await listAuditLogs(params);
      setRows(res.data);
      setTotal(res.meta.total);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }, [page, filters, toast]);

  useEffect(() => { load(); }, [load]);
  const set = (k) => (e) => { setFilters({ ...filters, [k]: e.target.value }); setPage(1); };

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Audit log</h1>
      <div className="mt-4 rounded-xl border border-slate-200 bg-white shadow-panel">
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <select className="input w-44" value={filters.action} onChange={set('action')} aria-label="Action">
            <option value="">All actions</option>
            {ACTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-600">From
            <input type="date" className="input w-40" value={filters.from} onChange={set('from')} />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">To
            <input type="date" className="input w-40" value={filters.to} onChange={set('to')} />
          </label>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="px-4 py-2 font-medium">Time</th>
                <th className="px-4 py-2 font-medium">User</th>
                <th className="px-4 py-2 font-medium">Action</th>
                <th className="px-4 py-2 font-medium">Record</th>
                <th className="hidden px-4 py-2 font-medium xl:table-cell">Details</th>
                <th className="hidden px-4 py-2 font-medium xl:table-cell">IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.audit_id} className="border-t border-slate-100">
                  <td className="whitespace-nowrap px-4 py-2">{r.created_at}</td>
                  <td className="px-4 py-2">{r.full_name || '—'}</td>
                  <td className="px-4 py-2"><StatusBadge tone={TONE[r.action] || 'grey'}>{r.action}</StatusBadge></td>
                  <td className="px-4 py-2">{r.table_name ? `${r.table_name} #${r.record_id ?? ''}` : '—'}</td>
                  <td className="hidden max-w-xs truncate px-4 py-2 text-slate-500 xl:table-cell">{summary(r)}</td>
                  <td className="hidden px-4 py-2 text-slate-500 xl:table-cell">{r.ip_address}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan="6" className="empty-cell">No entries found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} limit={LIMIT} total={total} onPage={setPage} />
      </div>
    </div>
  );
}
