// S21 Wards: current inpatients by ward (IP-10), bed board (IP-03), admit (IP-02, IP-04), ward and bed setup (IP-01).
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { admissionsApi, wardsApi } from '../api/inc5';
import { doctorsApi } from '../api/inc2';
import { errorMessage, fieldErrors } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { money } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import Modal from '../components/Modal.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Pagination from '../components/Pagination.jsx';
import PatientPicker from '../components/PatientPicker.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const WARD_TYPES = ['General', 'Private', 'ICU', 'Maternity', 'Paediatric'];
const BED_TONE = { Available: 'green', Occupied: 'blue', Maintenance: 'grey' };
const CAN_ADMIT = ['Admin', 'Receptionist', 'Doctor', 'Nurse'];

function AdmitModal({ open, onClose, onDone }) {
  const toast = useToast();
  const [patient, setPatient] = useState(null);
  const [f, setF] = useState({ doctorId: '', bedId: '', reason: '', admittedAt: '' });
  const [doctors, setDoctors] = useState([]);
  const [beds, setBeds] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setPatient(null); setF({ doctorId: '', bedId: '', reason: '', admittedAt: '' }); setErrors({});
    doctorsApi.list({ limit: 100 }).then((r) => setDoctors(r.data.filter((d) => d.is_active))).catch(() => {});
    wardsApi.availableBeds().then(setBeds).catch(() => {});
  }, [open]);
  const wards = [...new Map(beds.map((b) => [b.ward_id, b])).values()];
  const save = async () => {
    setBusy(true); setErrors({});
    try {
      const a = await admissionsApi.admit({ patientId: patient?.patient_id, doctorId: Number(f.doctorId) || undefined, bedId: Number(f.bedId) || undefined,
        reason: f.reason, admittedAt: f.admittedAt || undefined });
      toast(`${a.patient_name} admitted to ${a.ward_name}, bed ${a.bed_no}.`); onDone(a);
    } catch (err) { setErrors(fieldErrors(err)); toast(errorMessage(err), 'error'); if (err.response?.status === 409) wardsApi.availableBeds().then(setBeds); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Admit patient"
      footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button loading={busy} onClick={save} disabled={!patient}>Admit</Button></>}>
      <div className="space-y-3">
        <FormField label="Patient" required error={errors.patientId}><PatientPicker value={patient} onChange={setPatient} /></FormField>
        <FormField label="Admitting doctor" required error={errors.doctorId} id="ad-d">
          <select id="ad-d" className="input" value={f.doctorId} onChange={(e) => setF({ ...f, doctorId: e.target.value })}>
            <option value="">Choose a doctor</option>
            {doctors.map((d) => <option key={d.doctor_id} value={d.doctor_id}>{d.full_name} · {d.specialisation}</option>)}
          </select></FormField>
        <FormField label="Bed" required error={errors.bedId} id="ad-b" hint={beds.length === 0 ? 'No beds are free right now.' : `${beds.length} bed(s) free.`}>
          <select id="ad-b" className="input" value={f.bedId} onChange={(e) => setF({ ...f, bedId: e.target.value })}>
            <option value="">Choose a free bed</option>
            {wards.map((w) => (
              <optgroup key={w.ward_id} label={`${w.ward_name} · LKR ${money(w.daily_rate)} per day`}>
                {beds.filter((b) => b.ward_id === w.ward_id).map((b) => <option key={b.bed_id} value={b.bed_id}>Bed {b.bed_no}</option>)}
              </optgroup>
            ))}
          </select></FormField>
        <FormField label="Reason for admission" required error={errors.reason} id="ad-r">
          <input id="ad-r" className="input" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></FormField>
        <FormField label="Admitted at" id="ad-t" hint="Leave empty for now." error={errors.admittedAt}>
          <input id="ad-t" type="datetime-local" className="input" value={f.admittedAt} onChange={(e) => setF({ ...f, admittedAt: e.target.value })} /></FormField>
      </div>
    </Modal>
  );
}

function Inpatients({ wards }) {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [f, setF] = useState({ status: 'Admitted', wardId: '', search: '' });
  const load = useCallback(() => admissionsApi.list({ page, limit: 20, status: f.status || undefined, wardId: f.wardId || undefined, search: f.search.trim() || undefined })
    .then((r) => { setRows(r.data); setTotal(r.meta.total); }).catch((e) => toast(errorMessage(e), 'error')), [page, f, toast]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);
  const set = (k, v) => { setF({ ...f, [k]: v }); setPage(1); };
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-panel">
      <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
        <input className="input max-w-xs" placeholder="Search patient, ID or phone" value={f.search} onChange={(e) => set('search', e.target.value)} />
        <select className="input max-w-xs" aria-label="Ward" value={f.wardId} onChange={(e) => set('wardId', e.target.value)}>
          <option value="">All wards</option>{wards.map((w) => <option key={w.ward_id} value={w.ward_id}>{w.name}</option>)}
        </select>
        <select className="input max-w-[12rem]" aria-label="Status" value={f.status} onChange={(e) => set('status', e.target.value)}>
          <option value="Admitted">Admitted now</option><option value="Discharged">Discharged</option><option value="">All</option>
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700"><tr><th className="px-4 py-2 font-medium">Ward and bed</th><th className="px-4 py-2 font-medium">Patient</th>
            <th className="hidden px-4 py-2 font-medium md:table-cell">Doctor</th><th className="px-4 py-2 font-medium">Admitted</th>
            <th className="px-4 py-2 text-right font-medium">Days</th><th className="px-4 py-2 font-medium">Status</th><th /></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.admission_id} className="border-t border-slate-100">
                <td className="px-4 py-2">{a.ward_name}<div className="text-xs text-slate-500">Bed {a.bed_no}</div></td>
                <td className="px-4 py-2">{a.patient_name}<div className="text-xs text-slate-500">{a.patient_code}</div></td>
                <td className="hidden px-4 py-2 md:table-cell">{a.doctor_name}</td>
                <td className="px-4 py-2">{a.admitted_at}{a.discharged_at && <div className="text-xs text-slate-500">Out {a.discharged_at}</div>}</td>
                <td className="px-4 py-2 text-right">{a.days}</td>
                <td className="px-4 py-2"><StatusBadge tone={a.status === 'Admitted' ? 'blue' : 'grey'}>{a.status}</StatusBadge></td>
                <td className="px-4 py-2 text-right"><Link className="text-blue-600 hover:underline" to={`/wards/admissions/${a.admission_id}`}>Open</Link></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="7" className="empty-cell">No patients.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pagination page={page} limit={20} total={total} onPage={setPage} />
    </div>
  );
}

function BedBoard({ wards, isAdmin, reloadWards }) {
  const toast = useToast();
  const [details, setDetails] = useState({});
  const [modal, setModal] = useState(null); // { kind: 'ward' | 'bed', ward }
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const loadAll = useCallback(() => Promise.all(wards.map((w) => wardsApi.get(w.ward_id)))
    .then((list) => setDetails(Object.fromEntries(list.map((w) => [w.ward_id, w])))).catch(() => {}), [wards]);
  useEffect(() => { loadAll(); }, [loadAll]);

  const openWard = (w) => { setErrors({}); setForm(w ? { name: w.name, wardType: w.ward_type, dailyRate: w.daily_rate, isActive: !!w.is_active } : { name: '', wardType: 'General', dailyRate: '', isActive: true }); setModal({ kind: 'ward', ward: w }); };
  const save = async () => {
    setBusy(true); setErrors({});
    try {
      if (modal.kind === 'ward') {
        const body = { ...form, dailyRate: Number(form.dailyRate) };
        if (modal.ward) await wardsApi.update(modal.ward.ward_id, body); else await wardsApi.create(body);
        toast('Ward saved.');
      } else { await wardsApi.addBed(modal.ward.ward_id, form.bedNo); toast(`Bed ${form.bedNo} added.`); }
      setModal(null); reloadWards();
    } catch (err) { setErrors(fieldErrors(err)); toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };
  const toggleBed = async (b) => {
    try { await wardsApi.bedStatus(b.bed_id, b.status === 'Maintenance' ? 'Available' : 'Maintenance'); reloadWards(); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };

  return (
    <div className="space-y-4">
      {isAdmin && <div><Button variant="secondary" onClick={() => openWard(null)}>Add ward</Button></div>}
      {wards.map((w) => (
        <section key={w.ward_id} className="rounded-xl border border-slate-200 bg-white shadow-panel p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">{w.name} {!w.is_active && <StatusBadge>Inactive</StatusBadge>}</h2>
              <p className="text-sm text-slate-500">{w.ward_type} · LKR {money(w.daily_rate)} per day · {w.available} free, {w.occupied} occupied{Number(w.maintenance) ? `, ${w.maintenance} in maintenance` : ''}</p>
            </div>
            {isAdmin && (
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => openWard(w)}>Edit ward</Button>
                <Button variant="secondary" onClick={() => { setErrors({}); setForm({ bedNo: '' }); setModal({ kind: 'bed', ward: w }); }}>Add bed</Button>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {(details[w.ward_id]?.beds || []).map((b) => (
              <div key={b.bed_id} className={`rounded-md border p-2 text-sm ${b.status === 'Occupied' ? 'border-blue-200 bg-blue-50' : b.status === 'Maintenance' ? 'border-slate-200 bg-slate-50' : 'border-green-200 bg-green-50'}`}>
                <div className="flex items-center justify-between"><b>Bed {b.bed_no}</b><StatusBadge tone={BED_TONE[b.status]}>{b.status}</StatusBadge></div>
                {b.admission_id
                  ? <Link className="mt-1 block truncate text-blue-700 hover:underline" to={`/wards/admissions/${b.admission_id}`}>{b.patient_name}</Link>
                  : isAdmin && <button className="mt-1 text-xs text-slate-600 underline" onClick={() => toggleBed(b)}>{b.status === 'Maintenance' ? 'Back in use' : 'Set maintenance'}</button>}
              </div>
            ))}
            {details[w.ward_id] && details[w.ward_id].beds.length === 0 && <p className="text-sm text-slate-500">No beds yet.</p>}
          </div>
        </section>
      ))}
      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.kind === 'bed' ? `Add bed to ${modal.ward.name}` : modal?.ward ? 'Edit ward' : 'Add ward'}
        footer={<><Button variant="secondary" onClick={() => setModal(null)}>Close</Button><Button loading={busy} onClick={save}>Save</Button></>}>
        {modal?.kind === 'bed' ? (
          <FormField label="Bed number" required error={errors.bedNo} id="bd-n"><input id="bd-n" className="input" value={form.bedNo} onChange={(e) => setForm({ bedNo: e.target.value })} /></FormField>
        ) : modal && (
          <div className="space-y-3">
            <FormField label="Ward name" required error={errors.name} id="wd-n"><input id="wd-n" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Ward type" required id="wd-t"><select id="wd-t" className="input" value={form.wardType} onChange={(e) => setForm({ ...form, wardType: e.target.value })}>
                {WARD_TYPES.map((t) => <option key={t}>{t}</option>)}</select></FormField>
              <FormField label="Daily bed rate (LKR)" required error={errors.dailyRate} id="wd-r"><input id="wd-r" type="number" step="0.01" className="input" value={form.dailyRate} onChange={(e) => setForm({ ...form, dailyRate: e.target.value })} /></FormField>
            </div>
            {modal.ward && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Ward in use</label>}
            <p className="text-xs text-slate-500">A rate change applies to days charged from now on.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function Wards() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'inpatients';
  const isAdmin = user.role === 'Admin';
  const [wards, setWards] = useState([]);
  const [admitOpen, setAdmitOpen] = useState(false);
  const [key, setKey] = useState(0);
  const loadWards = useCallback(() => wardsApi.list(isAdmin).then(setWards).catch(() => {}), [isAdmin]);
  useEffect(() => { loadWards(); }, [loadWards, key]);
  const free = wards.filter((w) => w.is_active).reduce((s, w) => s + Number(w.available), 0);
  const used = wards.reduce((s, w) => s + Number(w.occupied), 0);

  return (
    <div>
      <PageHeader title="Wards and inpatients" subtitle={`${used} patient(s) admitted · ${free} bed(s) free`}>
        {CAN_ADMIT.includes(user.role) && <Button onClick={() => setAdmitOpen(true)}>Admit patient</Button>}
      </PageHeader>
      <div className="mb-4 flex border-b border-slate-200">
        {[['inpatients', 'Inpatients'], ['beds', 'Beds by ward']].map(([k, label]) => (
          <button key={k} onClick={() => setParams({ tab: k })}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === k ? 'border-blue-600 font-medium text-blue-700' : 'border-transparent text-slate-600'}`}>{label}</button>
        ))}
      </div>
      {tab === 'inpatients' ? <Inpatients key={key} wards={wards} /> : <BedBoard wards={wards} isAdmin={isAdmin} reloadWards={() => setKey((k) => k + 1)} />}
      <AdmitModal open={admitOpen} onClose={() => setAdmitOpen(false)} onDone={() => { setAdmitOpen(false); setKey((k) => k + 1); }} />
    </div>
  );
}
