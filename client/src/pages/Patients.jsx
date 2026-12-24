// S06 Patients list and search (PM-05). Search first, register only if not found.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { patientsApi } from '../api/inc2';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ageFrom } from '../config/format';
import PageHeader from '../components/PageHeader.jsx';
import Pagination from '../components/Pagination.jsx';

const LIMIT = 20;
export const CAN_WRITE_PATIENTS = ['Admin', 'Receptionist'];

export default function Patients() {
  const { user } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await patientsApi.list({ page, limit: LIMIT, search: search.trim().length >= 2 ? search.trim() : undefined });
      setRows(r.data);
      setTotal(r.meta.total);
    } catch (err) { toast(errorMessage(err), 'error'); }
  }, [page, search, toast]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  return (
    <div>
      <PageHeader title="Patients">
        {CAN_WRITE_PATIENTS.includes(user.role) && (
          <Link to="/patients/new" className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Register patient</Link>
        )}
      </PageHeader>
      <div className="rounded-xl border border-slate-200 bg-white shadow-panel">
        <div className="border-b border-slate-200 p-4">
          <input className="input max-w-md" autoFocus placeholder="Search by patient ID, name, NIC or phone" value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search patients" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr><th className="px-4 py-2 font-medium">Patient ID</th><th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Age / gender</th><th className="hidden px-4 py-2 font-medium lg:table-cell">NIC</th>
                <th className="px-4 py-2 font-medium">Phone</th><th className="hidden px-4 py-2 font-medium xl:table-cell">Last visit</th></tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.patient_id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2"><Link className="font-medium text-blue-600 hover:underline" to={`/patients/${p.patient_id}`}>{p.patient_code}</Link></td>
                  <td className="px-4 py-2 text-slate-900">{p.full_name}{p.allergies && <span className="ml-2 rounded bg-red-100 px-1.5 text-xs text-red-800">Allergy</span>}</td>
                  <td className="px-4 py-2">{ageFrom(p.date_of_birth)} · {p.gender}</td>
                  <td className="hidden px-4 py-2 lg:table-cell">{p.nic || '—'}</td>
                  <td className="px-4 py-2">{p.phone}</td>
                  <td className="hidden px-4 py-2 text-slate-500 xl:table-cell">{p.last_visit || '—'}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan="6" className="empty-cell">
                  No patients found.{CAN_WRITE_PATIENTS.includes(user.role) && <> <Link to="/patients/new" className="text-blue-600 hover:underline">Register a new patient</Link>.</>}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} limit={LIMIT} total={total} onPage={setPage} />
      </div>
    </div>
  );
}
