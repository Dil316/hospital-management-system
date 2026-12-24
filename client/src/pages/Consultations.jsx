// Today's consultation queue for doctors (own patients) and nurses (all), MR-01 to MR-10.
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { visitsApi } from '../api/inc3';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { APPT_STATUS, todayLocal } from '../config/format';
import PageHeader from '../components/PageHeader.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

export default function Consultations() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [date, setDate] = useState(todayLocal());
  const [rows, setRows] = useState([]);
  const [opening, setOpening] = useState(null);

  const load = useCallback(() => visitsApi.queue(date).then(setRows).catch((e) => toast(errorMessage(e), 'error')), [date, toast]);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const open = async (r) => {
    if (r.visit_id && (r.visit_status === 'Completed' || user.role === 'Nurse')) return navigate(`/visits/${r.visit_id}`);
    setOpening(r.appointment_id);
    try {
      const { visitId } = await visitsApi.open(r.appointment_id);
      navigate(`/visits/${visitId}`);
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setOpening(null); }
  };

  const waiting = rows.filter((r) => r.appointment_status !== 'Completed').length;

  return (
    <div>
      <PageHeader title="Consultations" subtitle={`${waiting} patient(s) waiting or in consultation`}>
        <input type="date" className="input w-44" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
      </PageHeader>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700">
            <tr><th className="px-4 py-2 font-medium">Time</th><th className="px-4 py-2 font-medium">Queue</th>
              <th className="px-4 py-2 font-medium">Patient</th>{user.role === 'Nurse' && <th className="px-4 py-2 font-medium">Doctor</th>}
              <th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium">Vitals</th>
              <th className="px-4 py-2 font-medium">Lab</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.appointment_id} className="border-t border-slate-100">
                <td className="px-4 py-2 font-medium">{r.slot_time}</td>
                <td className="px-4 py-2">{r.queue_no}</td>
                <td className="px-4 py-2">
                  <Link className="text-blue-600 hover:underline" to={`/patients/${r.patient_id}`}>{r.patient_name}</Link>
                  <span className="text-slate-500"> · {r.patient_code}</span>
                  {r.allergies && <span className="ml-2 rounded bg-red-100 px-1.5 text-xs text-red-800">Allergy</span>}
                </td>
                {user.role === 'Nurse' && <td className="px-4 py-2">{r.doctor_name}</td>}
                <td className="px-4 py-2"><StatusBadge tone={APPT_STATUS[r.appointment_status].tone}>{APPT_STATUS[r.appointment_status].label}</StatusBadge></td>
                <td className="px-4 py-2">{r.vitals_count ? <StatusBadge tone="green">Recorded</StatusBadge> : <span className="text-slate-400">—</span>}</td>
                <td className="px-4 py-2">
                  {r.lab_total ? <StatusBadge tone={r.lab_done === r.lab_total ? 'green' : 'amber'}>{r.lab_done}/{r.lab_total} ready</StatusBadge> : <span className="text-slate-400">—</span>}
                </td>
                <td className="px-4 py-2 text-right">
                  <button className="text-blue-600 hover:underline disabled:text-slate-400" disabled={opening === r.appointment_id} onClick={() => open(r)}>
                    {r.appointment_status === 'Completed' ? 'View' : user.role === 'Nurse' ? (r.visit_id ? 'Vitals' : 'Record vitals') : r.visit_id ? 'Continue' : 'Start consultation'}
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="8" className="empty-cell">No checked-in patients for this day.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
