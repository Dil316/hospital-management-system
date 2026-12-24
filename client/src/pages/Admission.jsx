// S22 Admission: bed charges (IP-08), bills, discharge with summary and follow-up (IP-07), unpaid bill check (BL-11).
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { admissionsApi } from '../api/inc5';
import { errorMessage, fieldErrors } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { BILL_STATUS, ageFrom, money } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import PageHeader from '../components/PageHeader.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const BILL_ROLES = ['Admin', 'Receptionist', 'Accountant'];

export default function Admission() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [a, setA] = useState(null);
  const [f, setF] = useState({ summary: '', followUp: '', override: false });
  const [errors, setErrors] = useState({});
  const [blocked, setBlocked] = useState('');
  const [busy, setBusy] = useState('');
  const load = useCallback(() => admissionsApi.get(id).then(setA).catch((e) => toast(errorMessage(e), 'error')), [id, toast]);
  useEffect(() => { load(); }, [load]);
  if (!a) return <p className="text-sm text-slate-500">Loading...</p>;

  const admitted = a.status === 'Admitted';
  const canDischarge = admitted && ['Doctor', 'Admin'].includes(user.role);
  const owed = Number(a.days) * Number(a.daily_rate);

  const updateCharges = async () => {
    setBusy('ch');
    try { setA(await admissionsApi.charges(id)); toast('Bed charges are up to date on the bill.'); } catch (e) { toast(errorMessage(e), 'error'); } finally { setBusy(''); }
  };
  const discharge = async () => {
    setBusy('dc'); setErrors({}); setBlocked('');
    try { setA(await admissionsApi.discharge(id, f)); toast('Patient discharged. The bed is free.'); }
    catch (err) {
      setErrors(fieldErrors(err));
      if (err.response?.status === 409) { setBlocked(errorMessage(err)); load(); } else toast(errorMessage(err), 'error');
    } finally { setBusy(''); }
  };

  const row = (label, value) => <div><dt className="text-slate-500">{label}</dt><dd className="font-medium">{value}</dd></div>;

  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader title={a.patient_name} subtitle={`${a.patient_code} · ${a.gender} · ${ageFrom(a.date_of_birth)} years · ${a.patient_phone}`}>
        <span className="self-center"><StatusBadge tone={admitted ? 'blue' : 'grey'}>{a.status}</StatusBadge></span>
        <Link to={`/patients/${a.patient_id}`} className="self-center text-sm text-blue-600 hover:underline">Patient profile</Link>
        <Link to="/wards" className="self-center text-sm text-blue-600 hover:underline">Back</Link>
      </PageHeader>

      <section className="rounded-xl border border-slate-200 bg-white shadow-panel p-4">
        <dl className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
          {row('Ward and bed', `${a.ward_name} · Bed ${a.bed_no}`)}
          {row('Admitting doctor', a.doctor_name)}
          {row('Admitted', a.admitted_at)}
          {row(admitted ? 'Days so far' : 'Discharged', admitted ? a.days : `${a.discharged_at} (${a.days} day(s))`)}
          <div className="col-span-2 md:col-span-4">{row('Reason for admission', a.reason)}</div>
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white shadow-panel p-4 text-sm">
          <h2 className="mb-2 font-semibold">Bed charges</h2>
          <p>{a.days} day(s) × LKR {money(a.daily_rate)} = <b>LKR {money(owed)}</b></p>
          <p className="mt-1 text-slate-600">{a.charged_days} day(s) are on the bill so far.</p>
          {admitted && a.charged_days < a.days && (
            <Button className="mt-3" variant="secondary" loading={busy === 'ch'} onClick={updateCharges}>Add {a.days - a.charged_days} day(s) to the bill</Button>
          )}
          <p className="mt-3 text-xs text-slate-500">Days are counted from the admission date to today, with a minimum of one day. Discharge brings the bill up to date automatically.</p>
        </section>
        <section className="rounded-xl border border-slate-200 bg-white shadow-panel p-4 text-sm">
          <h2 className="mb-2 font-semibold">Bills</h2>
          {a.bills.length === 0 ? <p className="text-slate-500">No charges yet.</p> : (
            <ul className="divide-y divide-slate-100">
              {a.bills.map((b) => (
                <li key={b.bill_id} className="flex items-center justify-between py-2">
                  <span>{b.invoice_no || `Bill #${b.bill_id}`} <StatusBadge tone={BILL_STATUS[b.status].tone}>{BILL_STATUS[b.status].label}</StatusBadge></span>
                  <span className="flex gap-3">LKR {money(b.total)}
                    {BILL_ROLES.includes(user.role) && <Link className="text-blue-600 hover:underline" to={`/billing/${b.bill_id}`}>Open</Link>}</span>
                </li>
              ))}
            </ul>
          )}
          <p className={`mt-2 font-semibold ${a.balance > 0 ? 'text-amber-700' : 'text-green-700'}`}>Balance due: LKR {money(a.balance)}</p>
        </section>
      </div>

      {!admitted && a.discharge_summary !== undefined && (
        <section className="rounded-xl border border-slate-200 bg-white shadow-panel p-4 text-sm">
          <h2 className="mb-2 font-semibold">Discharge summary</h2>
          <p className="whitespace-pre-wrap">{a.discharge_summary}</p>
          {a.follow_up && <p className="mt-2"><span className="text-slate-500">Follow-up: </span>{a.follow_up}</p>}
        </section>
      )}

      {canDischarge && (
        <section className="rounded-xl border border-slate-200 bg-white shadow-panel p-4">
          <h2 className="mb-3 font-semibold">Discharge</h2>
          {blocked && <div role="alert" className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">{blocked}</div>}
          <div className="space-y-3">
            <FormField label="Discharge summary" required error={errors.summary} id="dc-s">
              <textarea id="dc-s" rows="4" className="input" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></FormField>
            <FormField label="Follow-up instructions" error={errors.followUp} id="dc-f">
              <input id="dc-f" className="input" placeholder="e.g. Clinic review in 1 week" value={f.followUp} onChange={(e) => setF({ ...f, followUp: e.target.value })} /></FormField>
            {user.role === 'Admin' && (
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={f.override} onChange={(e) => setF({ ...f, override: e.target.checked })} />
                <span>Discharge even if the bill is not fully paid (administrator override, recorded in the audit log)</span></label>
            )}
            <Button loading={busy === 'dc'} onClick={discharge}>Discharge patient</Button>
          </div>
        </section>
      )}
    </div>
  );
}
