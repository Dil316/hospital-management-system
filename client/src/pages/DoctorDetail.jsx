// S10 Doctor weekly schedule and leave (DM-05, DM-06). Admin only.
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doctorsApi } from '../api/inc2';
import { errorMessage } from '../api/client';
import { useToast } from '../context/ToastContext.jsx';
import { DAYS, dayName, shortDate, todayLocal } from '../config/format';
import Button from '../components/Button.jsx';
import PageHeader from '../components/PageHeader.jsx';

const NEW_SESSION = { dayOfWeek: 1, startTime: '08:00', endTime: '12:00', slotMinutes: 15 };

export default function DoctorDetail() {
  const { id } = useParams();
  const toast = useToast();
  const [doctor, setDoctor] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [leave, setLeave] = useState({ leaveDate: '', reason: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await doctorsApi.get(id);
      setDoctor(d);
      setSessions(d.schedule.map((s) => ({ dayOfWeek: s.day_of_week, startTime: s.start_time, endTime: s.end_time, slotMinutes: s.slot_minutes })));
    } catch (err) { toast(errorMessage(err), 'error'); }
  }, [id, toast]);
  useEffect(() => { load(); }, [load]);

  const setSession = (i, key, value) => setSessions(sessions.map((s, j) => (j === i ? { ...s, [key]: value } : s)));

  const saveSchedule = async () => {
    setSaving(true);
    try {
      await doctorsApi.setSchedule(id, sessions.map((s) => ({ ...s, dayOfWeek: Number(s.dayOfWeek), slotMinutes: Number(s.slotMinutes) })));
      toast('Schedule saved.');
      load();
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setSaving(false); }
  };

  const addLeave = async () => {
    try {
      const r = await doctorsApi.addLeave(id, leave);
      toast(r.affectedAppointments
        ? `Leave added. ${r.affectedAppointments} booked appointment(s) that day need rescheduling.`
        : 'Leave added.', r.affectedAppointments ? 'error' : 'success');
      setLeave({ leaveDate: '', reason: '' });
      load();
    } catch (err) { toast(errorMessage(err), 'error'); }
  };

  const removeLeave = async (leaveId) => {
    try { await doctorsApi.deleteLeave(id, leaveId); toast('Leave removed.'); load(); } catch (err) { toast(errorMessage(err), 'error'); }
  };

  if (!doctor) return <p className="text-sm text-slate-500">Loading...</p>;

  return (
    <div className="space-y-6">
      <PageHeader title={doctor.full_name} subtitle={`${doctor.specialisation} · ${doctor.department_name} · login: ${doctor.username}`}>
        <Link to="/doctors" className="text-sm text-blue-600 hover:underline">Back to doctors</Link>
      </PageHeader>

      <section className="rounded-xl border border-slate-200 bg-white shadow-panel p-4">
        <h2 className="text-lg font-semibold text-slate-900">Weekly schedule</h2>
        <p className="mb-3 text-sm text-slate-500">Each session is split into slots of the chosen length. A day can have more than one session.</p>
        <div className="space-y-2">
          {sessions.map((s, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <select className="input w-28" value={s.dayOfWeek} onChange={(e) => setSession(i, 'dayOfWeek', e.target.value)} aria-label="Day">
                {DAYS.map((d, n) => <option key={d} value={n + 1}>{d}</option>)}
              </select>
              <input type="time" className="input w-32" value={s.startTime} onChange={(e) => setSession(i, 'startTime', e.target.value)} aria-label="Start" />
              <span className="text-sm text-slate-500">to</span>
              <input type="time" className="input w-32" value={s.endTime} onChange={(e) => setSession(i, 'endTime', e.target.value)} aria-label="End" />
              <select className="input w-32" value={s.slotMinutes} onChange={(e) => setSession(i, 'slotMinutes', e.target.value)} aria-label="Slot length">
                {[10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} min slots</option>)}
              </select>
              <button className="text-sm text-red-700 hover:underline" onClick={() => setSessions(sessions.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          {sessions.length === 0 && <p className="text-sm text-slate-500">No sessions yet: this doctor cannot be booked.</p>}
        </div>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" onClick={() => setSessions([...sessions, NEW_SESSION])}>Add session</Button>
          <Button loading={saving} onClick={saveSchedule}>Save schedule</Button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-panel p-4">
        <h2 className="text-lg font-semibold text-slate-900">Leave</h2>
        <p className="mb-3 text-sm text-slate-500">No appointments can be booked on a leave day.</p>
        <div className="flex flex-wrap items-end gap-2">
          <input type="date" className="input w-44" min={todayLocal()} value={leave.leaveDate} onChange={(e) => setLeave({ ...leave, leaveDate: e.target.value })} aria-label="Leave date" />
          <input className="input w-64" placeholder="Reason (optional)" value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} />
          <Button onClick={addLeave} disabled={!leave.leaveDate}>Add leave</Button>
        </div>
        <ul className="mt-3 divide-y divide-slate-100 text-sm">
          {doctor.leaves.map((l) => (
            <li key={l.leave_id} className="flex justify-between py-2">
              <span>{dayName(l.leave_date)} {shortDate(l.leave_date)} {l.leave_date.slice(0, 4)}{l.reason ? ` · ${l.reason}` : ''}</span>
              <button className="text-red-700 hover:underline" onClick={() => removeLeave(l.leave_id)}>Remove</button>
            </li>
          ))}
          {doctor.leaves.length === 0 && <li className="py-2 text-slate-500">No upcoming leave.</li>}
        </ul>
      </section>
    </div>
  );
}
