// S17 prescription queue, S18 medicines and stock, alerts (PH-01, PH-03, PH-07, PH-08).
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { pharmacyApi } from '../api/inc4';
import { errorMessage, fieldErrors } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { money, RX_STATUS } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import Modal from '../components/Modal.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Pagination from '../components/Pagination.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const FORMS = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream', 'Drops', 'Other'];
const EMPTY = { name: '', genericName: '', form: 'Tablet', strength: '', unitPrice: '', reorderLevel: '50', isActive: true };

export default function Pharmacy() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || (user.role === 'Pharmacist' ? 'queue' : 'medicines');
  const [queue, setQueue] = useState([]);
  const [rxStatus, setRxStatus] = useState('');
  const [meds, setMeds] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [alerts, setAlerts] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadQueue = useCallback(() => pharmacyApi.queue({ status: rxStatus || undefined, limit: 100 }).then((r) => setQueue(r.data)).catch((e) => toast(errorMessage(e), 'error')), [rxStatus, toast]);
  const loadMeds = useCallback(() => pharmacyApi.medicines({ page, limit: 20, search: search || undefined, lowOnly: lowOnly || undefined, includeInactive: true })
    .then((r) => { setMeds(r.data); setTotal(r.meta.total); }).catch((e) => toast(errorMessage(e), 'error')), [page, search, lowOnly, toast]);
  useEffect(() => { pharmacyApi.alerts().then(setAlerts).catch(() => {}); }, []);
  useEffect(() => {
    if (tab === 'queue') { loadQueue(); const t = setInterval(loadQueue, 60000); return () => clearInterval(t); }
    if (tab === 'medicines') { const t = setTimeout(loadMeds, 200); return () => clearTimeout(t); }
    return undefined;
  }, [tab, loadQueue, loadMeds]);

  const tabs = [...(user.role === 'Pharmacist' ? [['queue', 'Prescriptions']] : []), ['medicines', 'Medicines and stock'],
    ['alerts', `Alerts${alerts ? ` (${alerts.lowStock.length + alerts.expiring.length})` : ''}`]];

  const open = (m) => {
    setEditing(m || {});
    setForm(m ? { name: m.name, genericName: m.generic_name || '', form: m.form, strength: m.strength || '', unitPrice: String(m.unit_price),
      reorderLevel: String(m.reorder_level), isActive: !!m.is_active } : EMPTY);
    setErrors({});
  };
  const save = async () => {
    setSaving(true);
    try {
      if (editing.medicine_id) await pharmacyApi.updateMedicine(editing.medicine_id, form); else await pharmacyApi.createMedicine(form);
      toast('Medicine saved.'); setEditing(null); loadMeds();
    } catch (err) { setErrors(fieldErrors(err)); toast(errorMessage(err), 'error'); } finally { setSaving(false); }
  };
  const f = (k, label, props = {}) => (
    <FormField label={label} required={props.required} error={errors[k]} id={`m-${k}`}>
      <input id={`m-${k}`} className="input" type={props.type || 'text'} step="any" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </FormField>
  );

  return (
    <div>
      <PageHeader title="Pharmacy">{tab === 'medicines' && <Button onClick={() => open(null)}>Add medicine</Button>}</PageHeader>
      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setParams({ tab: k })}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === k ? 'border-blue-600 font-medium text-blue-700' : 'border-transparent text-slate-600'}`}>{label}</button>
        ))}
      </div>

      {tab === 'queue' && (
        <>
          <div className="mb-3 flex gap-2">
            {[['', 'Waiting'], ['Dispensed', 'Dispensed']].map(([k, label]) => (
              <button key={k || 'w'} onClick={() => setRxStatus(k)}
                className={`rounded-full border px-3 py-1 text-sm ${rxStatus === k ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-300 bg-white'}`}>{label}</button>
            ))}
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-700"><tr><th className="px-4 py-2 font-medium">Written</th><th className="px-4 py-2 font-medium">Patient</th>
                <th className="px-4 py-2 font-medium">Doctor</th><th className="px-4 py-2 font-medium">Items</th><th className="px-4 py-2 font-medium">Status</th><th /></tr></thead>
              <tbody>
                {queue.map((p) => (
                  <tr key={p.prescription_id} className="border-t border-slate-100">
                    <td className="whitespace-nowrap px-4 py-2">{p.created_at}</td>
                    <td className="px-4 py-2">{p.patient_name}<span className="text-slate-500"> · {p.patient_code}</span>
                      {p.allergies && <span className="ml-2 rounded bg-red-100 px-1.5 text-xs text-red-800">Allergy</span>}</td>
                    <td className="px-4 py-2">{p.doctor_name}</td><td className="px-4 py-2">{p.item_count}</td>
                    <td className="px-4 py-2"><StatusBadge tone={RX_STATUS[p.status].tone}>{RX_STATUS[p.status].label}</StatusBadge></td>
                    <td className="px-4 py-2 text-right"><Link className="text-blue-600 hover:underline" to={`/pharmacy/prescriptions/${p.prescription_id}`}>{p.status === 'Dispensed' ? 'View' : 'Dispense'}</Link></td>
                  </tr>
                ))}
                {queue.length === 0 && <tr><td colSpan="6" className="empty-cell">No prescriptions.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'medicines' && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-panel">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
            <input className="input max-w-xs" placeholder="Search medicine or generic name" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={lowOnly} onChange={(e) => { setLowOnly(e.target.checked); setPage(1); }} /> Low stock only</label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-700"><tr><th className="px-4 py-2 font-medium">Medicine</th><th className="px-4 py-2 font-medium">Form</th>
                <th className="px-4 py-2 text-right font-medium">Price (LKR)</th><th className="px-4 py-2 text-right font-medium">In stock</th>
                <th className="px-4 py-2 font-medium">Next expiry</th><th className="px-4 py-2 font-medium">Status</th><th /></tr></thead>
              <tbody>
                {meds.map((m) => {
                  const low = m.on_hand <= m.reorder_level;
                  return (
                    <tr key={m.medicine_id} className="border-t border-slate-100">
                      <td className="px-4 py-2"><Link className="font-medium text-blue-600 hover:underline" to={`/pharmacy/medicines/${m.medicine_id}`}>{m.name} {m.strength}</Link>
                        {m.generic_name && m.generic_name !== m.name && <span className="text-slate-500"> · {m.generic_name}</span>}</td>
                      <td className="px-4 py-2">{m.form}</td>
                      <td className="px-4 py-2 text-right">{money(m.unit_price)}</td>
                      <td className={`px-4 py-2 text-right ${low ? 'font-semibold text-amber-800' : ''}`}>{m.on_hand}{low && <span className="ml-1 text-xs">(reorder at {m.reorder_level})</span>}</td>
                      <td className="px-4 py-2">{m.next_expiry || '—'}</td>
                      <td className="px-4 py-2">{m.is_active ? <StatusBadge tone="green">Active</StatusBadge> : <StatusBadge>Inactive</StatusBadge>}</td>
                      <td className="px-4 py-2 text-right"><button className="text-blue-600 hover:underline" onClick={() => open(m)}>Edit</button></td>
                    </tr>
                  );
                })}
                {meds.length === 0 && <tr><td colSpan="7" className="empty-cell">No medicines found.</td></tr>}
              </tbody>
            </table>
          </div>
          <Pagination page={page} limit={20} total={total} onPage={setPage} />
        </div>
      )}

      {tab === 'alerts' && alerts && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-lg border border-amber-300 bg-white p-4">
            <h2 className="mb-2 font-semibold text-amber-900">Low stock ({alerts.lowStock.length})</h2>
            <ul className="divide-y divide-slate-100 text-sm">
              {alerts.lowStock.map((m) => (
                <li key={m.medicine_id} className="flex justify-between py-2"><Link className="text-blue-600 hover:underline" to={`/pharmacy/medicines/${m.medicine_id}`}>{m.name} {m.strength}</Link>
                  <span>{m.on_hand} left · reorder at {m.reorder_level}</span></li>
              ))}
              {alerts.lowStock.length === 0 && <li className="py-2 text-slate-500">Nothing is low.</li>}
            </ul>
          </section>
          <section className="rounded-lg border border-red-300 bg-white p-4">
            <h2 className="mb-2 font-semibold text-red-900">Expiring within {alerts.expiryDays} days ({alerts.expiring.length})</h2>
            <ul className="divide-y divide-slate-100 text-sm">
              {alerts.expiring.map((b) => (
                <li key={b.batch_id} className="flex justify-between py-2"><Link className="text-blue-600 hover:underline" to={`/pharmacy/medicines/${b.medicine_id}`}>{b.name} {b.strength} · batch {b.batch_no}</Link>
                  <span className={b.days_left < 0 ? 'font-semibold text-red-700' : ''}>{b.days_left < 0 ? 'Expired' : `${b.days_left} days`} · {b.quantity_on_hand} units</span></li>
              ))}
              {alerts.expiring.length === 0 && <li className="py-2 text-slate-500">Nothing is expiring.</li>}
            </ul>
          </section>
        </div>
      )}

      <Modal open={!!editing} title={editing?.medicine_id ? 'Edit medicine' : 'Add medicine'} onClose={() => setEditing(null)}
        footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save medicine</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">{f('name', 'Name', { required: true })}</div>
          {f('genericName', 'Generic name')}
          <FormField label="Form" required id="m-form"><select id="m-form" className="input" value={form.form} onChange={(e) => setForm({ ...form, form: e.target.value })}>{FORMS.map((x) => <option key={x}>{x}</option>)}</select></FormField>
          {f('strength', 'Strength')}
          {f('unitPrice', 'Unit price (LKR)', { required: true, type: 'number' })}
          {f('reorderLevel', 'Reorder level', { required: true, type: 'number' })}
          {editing?.medicine_id && <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active</label>}
        </div>
      </Modal>
    </div>
  );
}
