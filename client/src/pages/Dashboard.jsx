// S02 Dashboard with live numbers, only the widgets each role needs (DB-01 to DB-07).
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { reportsApi } from '../api/inc5';
import { useAuth } from '../context/AuthContext.jsx';
import { money } from '../config/format';
import { BarList, ColumnChart } from '../components/Charts.jsx';
import { BedDouble, CalendarClock, FlaskConical, Pill, Users, Wallet, Receipt } from 'lucide-react';

const APPT_ORDER = [['Booked', 'Booked'], ['CheckedIn', 'Checked in'], ['InConsultation', 'With doctor'], ['Completed', 'Completed'], ['Cancelled', 'Cancelled'], ['NoShow', 'No-show']];

function Card({ label, value, to, children, warn, icon: Icon }) {
  return (
    <Link to={to} className={`group flex gap-4 rounded-xl border bg-white p-5 shadow-panel transition-colors hover:border-brand-400 ${warn ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200'}`}>
      {Icon && (
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${warn ? 'bg-amber-100 text-amber-800' : 'bg-brand-50 text-brand-700'}`}>
          <Icon size={22} aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0">
        <span className="block text-sm text-slate-500">{label}</span>
        <span className="tabular mt-0.5 block text-[28px] font-bold leading-tight text-slate-900">{value}</span>
        {children && <span className="mt-1 block text-xs text-slate-600">{children}</span>}
      </span>
    </Link>
  );
}

const lkr = (v) => Math.round(v).toLocaleString('en-LK');
const dayLabel = (date, i, all) => (i === all.length - 1 ? 'Today'
  : new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }));

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

// "Dr. Anil Perera" -> "Dr. Perera", "Nuwan Rajapaksha" -> "Nuwan"; shared or system accounts get no name.
const displayName = (name) => {
  if (/^(system|admin)/i.test(name)) return '';
  const parts = name.split(/\s+/);
  return /^Dr\.?$/i.test(parts[0]) ? `, Dr. ${parts.at(-1)}` : `, ${parts[0]}`;
};

export default function Dashboard() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [updated, setUpdated] = useState('');
  const load = useCallback(() => reportsApi.dashboard().then((r) => { setD(r); setUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })); }).catch(() => {}), []);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const beds = d?.beds || [];
  const bedTotal = beds.reduce((s, w) => s + Number(w.beds), 0);
  const bedUsed = beds.reduce((s, w) => s + Number(w.occupied), 0);

  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[26px] font-bold text-slate-900">{greeting()}{displayName(user.name)}</h1>
          <p className="mt-1 text-sm text-slate-500">Here is what needs attention today.</p>
        </div>
        {updated && <p className="text-xs text-slate-500">Updated {updated} · refreshes every minute</p>}
      </div>
      {!d ? <p className="mt-6 text-sm text-slate-500">Loading...</p> : (
        <>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card icon={Users} label="Registered patients" value={d.totalPatients} to="/patients" />
            {d.appointmentsToday && (
              <Card icon={CalendarClock} label={user.role === 'Doctor' ? 'My appointments today' : "Today's appointments"} value={d.appointmentsToday.total} to="/appointments">
                {APPT_ORDER.filter(([k]) => d.appointmentsToday[k]).map(([k, l]) => `${l} ${d.appointmentsToday[k]}`).join(' · ') || 'None booked yet'}
              </Card>
            )}
            {d.revenue && <Card icon={Wallet} label="Collected today (LKR)" value={money(d.revenue.today)} to="/reports?type=revenue">This month: LKR {money(d.revenue.month)}</Card>}
            {d.outstanding && <Card icon={Receipt} label="Outstanding bills (LKR)" value={money(d.outstanding.amount)} to="/billing">{d.outstanding.bills} bill(s) not fully paid</Card>}
            {d.pendingLab !== undefined && <Card icon={FlaskConical} label={user.role === 'Doctor' ? 'My pending lab requests' : 'Pending lab requests'} value={d.pendingLab} to="/laboratory" />}
            {d.pharmacyAlerts && (
              <Card icon={Pill} label="Pharmacy alerts" value={d.pharmacyAlerts.lowStock + d.pharmacyAlerts.expiring} to="/pharmacy?tab=alerts"
                warn={d.pharmacyAlerts.lowStock + d.pharmacyAlerts.expiring > 0}>
                {d.pharmacyAlerts.lowStock} low on stock · {d.pharmacyAlerts.expiring} batch(es) expiring within {d.pharmacyAlerts.expiryDays} days
              </Card>
            )}
            {d.beds && <Card icon={BedDouble} label="Beds occupied" value={`${bedUsed} / ${bedTotal}`} to="/wards?tab=beds" />}
          </div>
          {(d.revenueLast7Days || d.appointmentsByDepartment) && (
            <div className={`mt-6 grid grid-cols-1 gap-4 ${d.revenueLast7Days && d.appointmentsByDepartment ? 'xl:grid-cols-2' : ''}`}>
              {d.revenueLast7Days && (
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-panel">
                  <h2 className="font-bold text-slate-900">Money collected per day, last 7 days (LKR)</h2>
                  <p className="mb-5 text-sm text-slate-500">LKR {lkr(d.revenueLast7Days.reduce((s, x) => s + x.total, 0))} in total, from payments recorded</p>
                  <ColumnChart caption="Money collected per day, last 7 days, in LKR"
                    data={d.revenueLast7Days.map((x, i, all) => ({ ...x, day: dayLabel(x.date, i, all) }))}
                    label={(x) => x.day} value={(x) => x.total} format={(v) => `LKR ${lkr(v)}`} capFormat={lkr} />
                </section>
              )}
              {d.appointmentsByDepartment && (
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-panel">
                  <h2 className="font-bold text-slate-900">Appointments by department, last 30 days</h2>
                  <p className="mb-5 text-sm text-slate-500">{d.appointmentsByDepartment.reduce((s, x) => s + x.appointments, 0)} appointments, cancelled ones not counted</p>
                  <BarList caption="Appointments per department, last 30 days" data={d.appointmentsByDepartment}
                    label={(x) => x.department} value={(x) => x.appointments} format={(v) => String(v)} />
                </section>
              )}
            </div>
          )}
          {d.labResultsReady && (
            <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-panel">
              <h2 className="mb-2 font-semibold">Lab results ready <span className="text-sm font-normal text-slate-500">· your patients, last 7 days</span></h2>
              {d.labResultsReady.length === 0 ? <p className="text-sm text-slate-500">No new results.</p> : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {d.labResultsReady.map((r) => (
                    <li key={r.request_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span><b>{r.patient_name}</b> <span className="text-slate-500">{r.patient_code}</span> · {r.tests}
                        {Number(r.abnormal) > 0 && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">{r.abnormal} abnormal</span>}</span>
                      <span className="flex gap-3 text-slate-600">{r.completed_at}<Link className="text-blue-600 hover:underline" to={`/laboratory/${r.request_id}`}>View</Link></span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {d.beds && beds.length > 0 && (
            <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-panel">
              <h2 className="mb-3 font-semibold">Bed occupancy by ward</h2>
              <div className="space-y-3">
                {beds.map((w) => {
                  const pct = Number(w.beds) ? Math.round((Number(w.occupied) / Number(w.beds)) * 100) : 0;
                  return (
                    <div key={w.ward_id} className="grid grid-cols-[minmax(0,14rem)_1fr_auto] items-center gap-3 text-sm">
                      <span className="truncate">{w.name}</span>
                      <div className="h-2.5 rounded-full bg-slate-100" role="img" aria-label={`${pct}% occupied`}>
                        <div className={`h-2.5 rounded-full ${pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-500' : 'bg-blue-600'}`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-40 text-right text-slate-600">{w.occupied} of {w.beds} occupied · {w.available} free</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
