// S14 Lab queue and S16 test catalogue (LB-02, LB-03, LB-07).
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { labApi } from '../api/inc3';
import { errorMessage, fieldErrors } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { LAB_STATUS, money, normalRange } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import Modal from '../components/Modal.jsx';
import PageHeader from '../components/PageHeader.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const EMPTY_TEST = { name: '', sampleType: 'Blood', unit: '', normalMin: '', normalMax: '', price: '', isActive: true };

export default function Laboratory() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'queue';
  const status = params.get('status') ?? (user.role === 'LabStaff' ? 'Requested' : '');
  const [rows, setRows] = useState([]);
  const [tests, setTests] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_TEST);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadQueue = useCallback(() => labApi.list({ status: status || undefined }).then((r) => setRows(r.data)).catch((e) => toast(errorMessage(e), 'error')), [status, toast]);
  const loadTests = useCallback(() => labApi.tests(user.role === 'Admin').then(setTests).catch((e) => toast(errorMessage(e), 'error')), [user.role, toast]);
  useEffect(() => {
    if (tab !== 'queue') { loadTests(); return undefined; }
    loadQueue();
    const t = setInterval(loadQueue, 60000);
    return () => clearInterval(t);
  }, [tab, loadQueue, loadTests]);

  const setParam = (k, val) => { const n = new URLSearchParams(params); n.set(k, val); setParams(n); };
  const open = (t) => {
    setEditing(t || {});
    setForm(t ? { name: t.name, sampleType: t.sample_type, unit: t.unit || '', normalMin: t.normal_min ?? '', normalMax: t.normal_max ?? '',
      price: String(t.price), isActive: !!t.is_active } : EMPTY_TEST);
    setErrors({});
  };
  const save = async () => {
    setSaving(true);
    try {
      if (editing.test_id) await labApi.updateTest(editing.test_id, form); else await labApi.createTest(form);
      toast('Test saved.'); setEditing(null); loadTests();
    } catch (err) { setErrors(fieldErrors(err)); toast(errorMessage(err), 'error'); } finally { setSaving(false); }
  };
  const f = (k, label, props = {}) => (
    <FormField label={label} required={props.required} error={errors[k]} id={`t-${k}`}>
      <input id={`t-${k}`} className="input" type={props.type || 'text'} step="any" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </FormField>
  );

  return (
    <div>
      <PageHeader title="Laboratory">
        {tab === 'tests' && user.role === 'Admin' && <Button onClick={() => open(null)}>Add test</Button>}
      </PageHeader>
      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {[['queue', user.role === 'Doctor' ? 'My requests' : 'Requests'], ['tests', 'Test catalogue']].map(([k, label]) => (
          <button key={k} onClick={() => setParam('tab', k)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === k ? 'border-blue-600 font-medium text-blue-700' : 'border-transparent text-slate-600'}`}>{label}</button>
        ))}
      </div>

      {tab === 'queue' && (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            {[['', 'All'], ...Object.entries(LAB_STATUS).map(([k, x]) => [k, x.label])].map(([k, label]) => (
              <button key={k || 'all'} onClick={() => setParam('status', k)}
                className={`rounded-full border px-3 py-1 text-sm ${status === k ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-300 bg-white text-slate-700'}`}>{label}</button>
            ))}
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-700">
                <tr><th className="px-4 py-2 font-medium">Requested</th><th className="px-4 py-2 font-medium">Patient</th>
                  <th className="px-4 py-2 font-medium">Tests</th><th className="hidden px-4 py-2 font-medium lg:table-cell">Doctor</th>
                  <th className="px-4 py-2 font-medium">Sample</th><th className="px-4 py-2 font-medium">Status</th><th /></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.request_id} className="border-t border-slate-100">
                    <td className="whitespace-nowrap px-4 py-2">{r.requested_at}</td>
                    <td className="px-4 py-2">{r.patient_name}<span className="text-slate-500"> · {r.patient_code}</span></td>
                    <td className="px-4 py-2">{r.tests}{r.abnormal_count > 0 && <span className="ml-2 rounded bg-red-100 px-1.5 text-xs text-red-800">{r.abnormal_count} abnormal</span>}</td>
                    <td className="hidden px-4 py-2 lg:table-cell">{r.doctor_name}</td>
                    <td className="px-4 py-2">{r.sample_code || '—'}</td>
                    <td className="px-4 py-2"><StatusBadge tone={LAB_STATUS[r.status].tone}>{LAB_STATUS[r.status].label}</StatusBadge></td>
                    <td className="px-4 py-2 text-right"><Link className="text-blue-600 hover:underline" to={`/laboratory/${r.request_id}`}>Open</Link></td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan="7" className="empty-cell">No requests.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'tests' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr><th className="px-4 py-2 font-medium">Test</th><th className="px-4 py-2 font-medium">Sample</th><th className="px-4 py-2 font-medium">Normal range</th>
                <th className="px-4 py-2 text-right font-medium">Price (LKR)</th><th className="px-4 py-2 font-medium">Status</th><th /></tr>
            </thead>
            <tbody>
              {tests.map((t) => (
                <tr key={t.test_id} className="border-t border-slate-100">
                  <td className="px-4 py-2 font-medium">{t.name}</td><td className="px-4 py-2">{t.sample_type}</td>
                  <td className="px-4 py-2">{normalRange(t)} {normalRange(t) && t.unit}</td>
                  <td className="px-4 py-2 text-right">{money(t.price)}</td>
                  <td className="px-4 py-2">{t.is_active ? <StatusBadge tone="green">Active</StatusBadge> : <StatusBadge>Inactive</StatusBadge>}</td>
                  <td className="px-4 py-2 text-right">{user.role === 'Admin' && <button className="text-blue-600 hover:underline" onClick={() => open(t)}>Edit</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!editing} title={editing?.test_id ? 'Edit test' : 'Add test'} onClose={() => setEditing(null)}
        footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save test</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">{f('name', 'Test name', { required: true })}</div>
          {f('sampleType', 'Sample type', { required: true })}
          {f('unit', 'Unit')}
          {f('normalMin', 'Normal minimum', { type: 'number' })}
          {f('normalMax', 'Normal maximum', { type: 'number' })}
          {f('price', 'Price (LKR)', { required: true, type: 'number' })}
          {editing?.test_id && <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active</label>}
        </div>
      </Modal>
    </div>
  );
}
