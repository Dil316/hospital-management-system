// S10 Doctors list and form (DM-01 to DM-03, DM-07, DM-08). Admin only.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { departmentsApi, doctorsApi } from '../api/inc2';
import { errorMessage, fieldErrors } from '../api/client';
import { useToast } from '../context/ToastContext.jsx';
import { money } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import Modal from '../components/Modal.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Pagination from '../components/Pagination.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const LIMIT = 20;
const EMPTY = { fullName: '', departmentId: '', specialisation: '', registrationNo: '', phone: '', email: '', consultationFee: '', username: '', password: '' };

export default function Doctors() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await doctorsApi.list({ page, limit: LIMIT, search: search || undefined, departmentId: departmentId || undefined });
      setRows(r.data);
      setTotal(r.meta.total);
    } catch (err) { toast(errorMessage(err), 'error'); }
  }, [page, search, departmentId, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { departmentsApi.list(true).then(setDepartments).catch(() => {}); }, []);

  const open = (d) => {
    setEditing(d || {});
    setForm(d ? { fullName: d.full_name, departmentId: String(d.department_id), specialisation: d.specialisation,
      registrationNo: d.registration_no, phone: d.phone, email: d.email || '', consultationFee: String(d.consultation_fee),
      username: d.username, password: '' } : EMPTY);
    setErrors({});
  };

  const save = async () => {
    setSaving(true);
    try {
      if (editing.doctor_id) {
        const { username, password, ...rest } = form;
        await doctorsApi.update(editing.doctor_id, rest);
      } else {
        await doctorsApi.create(form);
      }
      toast('Doctor saved.');
      setEditing(null);
      load();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
    } finally { setSaving(false); }
  };

  const toggle = async (d) => {
    try {
      await doctorsApi.setStatus(d.doctor_id, !d.is_active);
      toast(d.is_active ? 'Doctor deactivated. Their login is closed.' : 'Doctor activated.');
      load();
    } catch (err) { toast(errorMessage(err), 'error'); }
  };

  const field = (key, label, props = {}) => (
    <FormField label={label} required={props.required} error={errors[key]} id={`f-${key}`} hint={props.hint}>
      <input id={`f-${key}`} className={`input ${errors[key] ? 'input-error' : ''}`} value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })} type={props.type || 'text'} disabled={props.disabled} />
    </FormField>
  );

  return (
    <div>
      <PageHeader title="Doctors"><Button onClick={() => open(null)}>Add doctor</Button></PageHeader>
      <div className="rounded-xl border border-slate-200 bg-white shadow-panel">
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <input className="input max-w-xs" placeholder="Search name, specialisation, reg. no." value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <select className="input w-56" value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setPage(1); }}>
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.department_id} value={d.department_id}>{d.name}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr><th className="px-4 py-2 font-medium">Name</th><th className="px-4 py-2 font-medium">Department</th>
                <th className="px-4 py-2 font-medium">Specialisation</th><th className="hidden px-4 py-2 font-medium xl:table-cell">Phone</th>
                <th className="px-4 py-2 text-right font-medium">Fee (LKR)</th><th className="px-4 py-2 font-medium">Status</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.doctor_id} className="border-t border-slate-100">
                  <td className="px-4 py-2 font-medium"><Link className="text-blue-600 hover:underline" to={`/doctors/${d.doctor_id}`}>{d.full_name}</Link></td>
                  <td className="px-4 py-2">{d.department_name}</td>
                  <td className="px-4 py-2">{d.specialisation}</td>
                  <td className="hidden px-4 py-2 xl:table-cell">{d.phone}</td>
                  <td className="px-4 py-2 text-right">{money(d.consultation_fee)}</td>
                  <td className="px-4 py-2">{d.is_active ? <StatusBadge tone="green">Active</StatusBadge> : <StatusBadge>Inactive</StatusBadge>}</td>
                  <td className="space-x-3 whitespace-nowrap px-4 py-2 text-right">
                    <Link className="text-blue-600 hover:underline" to={`/doctors/${d.doctor_id}`}>Schedule</Link>
                    <button className="text-blue-600 hover:underline" onClick={() => open(d)}>Edit</button>
                    <button className="text-blue-600 hover:underline" onClick={() => toggle(d)}>{d.is_active ? 'Deactivate' : 'Activate'}</button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan="7" className="empty-cell">No doctors found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} limit={LIMIT} total={total} onPage={setPage} />
      </div>

      <Modal open={!!editing} title={editing?.doctor_id ? 'Edit doctor' : 'Add doctor'} onClose={() => setEditing(null)}
        footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save doctor</Button></>}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">{field('fullName', 'Full name', { required: true })}</div>
          <FormField label="Department" required error={errors.departmentId} id="f-dep">
            <select id="f-dep" className={`input ${errors.departmentId ? 'input-error' : ''}`} value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
              <option value="">Select</option>
              {departments.map((d) => <option key={d.department_id} value={d.department_id}>{d.name}</option>)}
            </select>
          </FormField>
          {field('specialisation', 'Specialisation', { required: true })}
          {field('registrationNo', 'Medical registration no.', { required: true })}
          {field('consultationFee', 'Consultation fee (LKR)', { required: true, type: 'number' })}
          {field('phone', 'Phone', { required: true })}
          {field('email', 'Email', { type: 'email' })}
          <div className="border-t border-slate-200 pt-3 sm:col-span-2 text-sm font-medium text-slate-700">Login</div>
          {field('username', 'Username', { required: !editing?.doctor_id, disabled: !!editing?.doctor_id })}
          {!editing?.doctor_id && field('password', 'Password', { required: true, type: 'password', hint: '8+ characters, letters and numbers.' })}
        </div>
      </Modal>
    </div>
  );
}
