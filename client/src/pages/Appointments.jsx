// S12 Appointment calendar and queue: day list with actions, week summary (AP-04 to AP-08, AP-10).
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { appointmentsApi, departmentsApi, doctorsApi } from '../api/inc2';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { addDays, APPT_STATUS, dayName, shortDate, todayLocal } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import Modal from '../components/Modal.jsx';
import PageHeader from '../components/PageHeader.jsx';
import SlotPicker from '../components/SlotPicker.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const BOOK = ['Admin', 'Receptionist'];

// Which buttons each role sees for each status (HMS-05 section 6).
function actionsFor(role, a, today) {
  const list = [];
  if (a.status === 'Booked' && a.appt_date === today && ['Admin', 'Receptionist', 'Nurse'].includes(role)) list.push(['CheckedIn', 'Check in']);
  if (a.status === 'CheckedIn' && role === 'Doctor') list.push(['InConsultation', 'Start']);
  if (a.status === 'InConsultation' && role === 'Doctor') list.push(['Completed', 'Complete']);
  if (a.status === 'Booked' && BOOK.includes(role)) list.push(['reschedule', 'Reschedule']);
  if (['Booked', 'CheckedIn'].includes(a.status) && BOOK.includes(role)) list.push(['Cancelled', 'Cancel']);
  if (a.status === 'Booked' && BOOK.includes(role) && a.appt_date <= today) list.push(['NoShow', 'No-show']);
  return list;
}

export default function Appointments() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const today = todayLocal();
  const date = params.get('date') || today;
  const doctorId = params.get('doctorId') || '';
  const view = params.get('view') || 'day';
  const [rows, setRows] = useState([]);
  const [week, setWeek] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [cancelFor, setCancelFor] = useState(null);
  const [reason, setReason] = useState('');
  const [moveFor, setMoveFor] = useState(null);
  const [moveDate, setMoveDate] = useState('');
  const [moveSlot, setMoveSlot] = useState('');
  const [busy, setBusy] = useState(false);

  const setParam = (k, v) => { const next = new URLSearchParams(params); if (v) next.set(k, v); else next.delete(k); setParams(next); };

  useEffect(() => {
    if (user.role !== 'Doctor') doctorsApi.list({ activeOnly: true, limit: 100 }).then((r) => setDoctors(r.data)).catch(() => {});
  }, [user.role]);

  const load = useCallback(async () => {
    try {
      if (view === 'week') {
        setWeek(await appointmentsApi.week({ from: date, doctorId: doctorId || undefined }));
      } else {
        const r = await appointmentsApi.list({ from: date, doctorId: doctorId || undefined });
        setRows(r.data);
      }
    } catch (err) { toast(errorMessage(err), 'error'); }
  }, [view, date, doctorId, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { // AP-10: queue refreshes every 60 seconds
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const act = async (a, status) => {
    if (status === 'Cancelled') { setCancelFor(a); setReason(''); return; }
    if (status === 'reschedule') { setMoveFor(a); setMoveDate(a.appt_date); setMoveSlot(''); return; }
    try { await appointmentsApi.setStatus(a.appointment_id, status); toast(`Marked ${APPT_STATUS[status].label}.`); load(); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };

  const confirmCancel = async () => {
    setBusy(true);
    try { await appointmentsApi.setStatus(cancelFor.appointment_id, 'Cancelled', reason); toast('Appointment cancelled.'); setCancelFor(null); load(); }
    catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };

  const confirmMove = async () => {
    setBusy(true);
    try { await appointmentsApi.reschedule(moveFor.appointment_id, { date: moveDate, slotTime: moveSlot }); toast('Appointment rescheduled.'); setMoveFor(null); load(); }
    catch (err) { toast(errorMessage(err), 'error'); setMoveSlot(''); } finally { setBusy(false); }
  };

  const weekDays = week ? Array.from({ length: 7 }, (_, i) => addDays(week.from, i)) : [];
  const weekDoctors = week ? [...new Map(week.rows.map((r) => [r.doctor_id, r.doctor_name])).entries()] : [];
  const cell = (docId, d) => week.rows.filter((r) => r.doctor_id === docId && r.appt_date === d && !['Cancelled', 'NoShow'].includes(r.status))
    .reduce((n, r) => n + r.n, 0);

  return (
    <div>
      <PageHeader title={user.role === 'Doctor' ? 'My appointments' : 'Appointments'}>
        {BOOK.includes(user.role) && (
          <Link to="/appointments/book" className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">Book appointment</Link>
        )}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-slate-300 bg-white text-sm">
          {['day', 'week'].map((v) => (
            <button key={v} onClick={() => setParam('view', v === 'day' ? '' : v)}
              className={`px-3 py-1.5 capitalize ${view === v ? 'bg-blue-600 text-white' : 'text-slate-700'}`}>{v}</button>
          ))}
        </div>
        <Button variant="secondary" onClick={() => setParam('date', addDays(date, view === 'week' ? -7 : -1))}>Previous</Button>
        <input type="date" className="input w-44" value={date} onChange={(e) => setParam('date', e.target.value)} aria-label="Date" />
        <Button variant="secondary" onClick={() => setParam('date', addDays(date, view === 'week' ? 7 : 1))}>Next</Button>
        <Button variant="secondary" onClick={() => setParam('date', '')}>Today</Button>
        {user.role !== 'Doctor' && (
          <select className="input w-64" value={doctorId} onChange={(e) => setParam('doctorId', e.target.value)} aria-label="Doctor">
            <option value="">All doctors</option>
            {doctors.map((d) => <option key={d.doctor_id} value={d.doctor_id}>{d.full_name}</option>)}
          </select>
        )}
      </div>

      {view === 'day' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
          <div className="border-b border-slate-200 px-4 py-2 text-sm font-medium text-slate-700">{dayName(date)} {shortDate(date)} {date.slice(0, 4)} · {rows.length} appointment(s)</div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr><th className="px-4 py-2 font-medium">Time</th><th className="px-4 py-2 font-medium">Queue</th>
                <th className="px-4 py-2 font-medium">Patient</th><th className="px-4 py-2 font-medium">Doctor</th>
                <th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 text-right font-medium">Actions</th></tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.appointment_id} className="border-t border-slate-100">
                  <td className="px-4 py-2 font-medium">{a.slot_time}{a.is_walk_in ? <span className="ml-1 text-xs text-slate-500">walk-in</span> : null}</td>
                  <td className="px-4 py-2">{a.queue_no}</td>
                  <td className="px-4 py-2">
                    <Link className="text-blue-600 hover:underline" to={`/patients/${a.patient_id}`}>{a.patient_name}</Link>
                    <span className="text-slate-500"> · {a.patient_code}</span>
                    {a.allergies && <span className="ml-2 rounded bg-red-100 px-1.5 text-xs text-red-800">Allergy</span>}
                  </td>
                  <td className="px-4 py-2">{a.doctor_name}</td>
                  <td className="px-4 py-2">
                    <StatusBadge tone={APPT_STATUS[a.status].tone}>{APPT_STATUS[a.status].label}</StatusBadge>
                    {a.cancel_reason && a.status === 'Cancelled' && <div className="text-xs text-slate-500">{a.cancel_reason}</div>}
                  </td>
                  <td className="space-x-3 whitespace-nowrap px-4 py-2 text-right">
                    {actionsFor(user.role, a, today).map(([status, label]) => (
                      <button key={status} className={`hover:underline ${status === 'Cancelled' ? 'text-red-700' : 'text-blue-600'}`} onClick={() => act(a, status)}>{label}</button>
                    ))}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan="6" className="empty-cell">No appointments this day.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {view === 'week' && week && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Doctor</th>
                {weekDays.map((d) => (
                  <th key={d} className={`px-2 py-2 text-center font-medium ${d === today ? 'text-blue-700' : ''}`}>{dayName(d)}<div className="text-xs font-normal text-slate-500">{shortDate(d)}</div></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weekDoctors.map(([id, name]) => (
                <tr key={id} className="border-t border-slate-100">
                  <td className="px-4 py-2">{name}</td>
                  {weekDays.map((d) => {
                    const n = cell(id, d);
                    return (
                      <td key={d} className="px-2 py-2 text-center">
                        {n ? <button className="rounded-full bg-blue-100 px-2.5 py-0.5 text-blue-800 hover:bg-blue-200"
                          onClick={() => { const next = new URLSearchParams({ date: d, doctorId: String(id) }); setParams(next); }}>{n}</button>
                          : <span className="text-slate-300">—</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {weekDoctors.length === 0 && <tr><td colSpan="8" className="empty-cell">No appointments this week.</td></tr>}
            </tbody>
          </table>
          <p className="px-4 py-2 text-xs text-slate-500">Numbers count booked and active appointments. Click one to open that day.</p>
        </div>
      )}

      <Modal open={!!cancelFor} title="Cancel appointment" onClose={() => setCancelFor(null)}
        footer={<><Button variant="secondary" onClick={() => setCancelFor(null)}>Keep appointment</Button>
          <Button variant="danger" loading={busy} disabled={!reason.trim()} onClick={confirmCancel}>Cancel appointment</Button></>}>
        <p className="mb-3 text-sm text-slate-600">{cancelFor?.patient_name} · {cancelFor && `${shortDate(cancelFor.appt_date)}, ${cancelFor.slot_time}`} · {cancelFor?.doctor_name}</p>
        <FormField label="Reason" required id="cx"><input id="cx" className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></FormField>
      </Modal>

      <Modal open={!!moveFor} title={`Reschedule · ${moveFor?.patient_name || ''}`} onClose={() => setMoveFor(null)}
        footer={<><Button variant="secondary" onClick={() => setMoveFor(null)}>Close</Button>
          <Button loading={busy} disabled={!moveSlot} onClick={confirmMove}>Move to {moveSlot || '...'}</Button></>}>
        {moveFor && <SlotPicker doctorId={moveFor.doctor_id} date={moveDate} onDate={setMoveDate} slot={moveSlot} onSlot={setMoveSlot} />}
      </Modal>
    </div>
  );
}
