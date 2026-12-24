// S23 Staff (Admin): employees (SM-01 to SM-03, SM-08), daily attendance (SM-04), leave (SM-05, SM-06).
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { staffApi } from '../api/inc5';
import { departmentsApi } from '../api/inc2';
import { errorMessage, fieldErrors } from '../api/client';
import { useToast } from '../context/ToastContext.jsx';
import { todayLocal } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import Modal from '../components/Modal.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Pagination from '../components/Pagination.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const LEAVE_TONE = { Pending: 'amber', Approved: 'green', Rejected: 'grey' };
const EMPTY = { fullName: '', nic: '', designation: '', departmentId: '', phone: '', email: '', address: '', joinedOn: '', userId: '' };

function Employees({ departments }) {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [inactive, setInactive] = useState(false);
  const [edit, setEdit] = useState(null); // null closed, {} new, employee
  const [form, setForm] = useState(EMPTY);
  const [users, setUsers] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => staffApi.list({ page, limit: 20, search: search.trim() || undefined, includeInactive: inactive || undefined })
    .then((r) => { setRows(r.data); setTotal(r.meta.total); }).catch((e) => toast(errorMessage(e), 'error')), [page, search, inactive, toast]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const open = (e) => {
    setErrors({});
    setForm(e ? { fullName: e.full_name, nic: e.nic, designation: e.designation, departmentId: String(e.department_id), phone: e.phone, email: e.email || '',
      address: e.address || '', joinedOn: e.joined_on, userId: e.user_id ? String(e.user_id) : '' } : EMPTY);
    staffApi.linkableUsers(e?.employee_id).then(setUsers).catch(() => {});
    setEdit(e || {});
  };
  const save = async () => {
    setBusy(true); setErrors({});
    const body = { ...form, departmentId: Number(form.departmentId) || undefined, userId: form.userId ? Number(form.userId) : null };
    try {
      if (edit.employee_id) await staffApi.update(edit.employee_id, body); else await staffApi.create(body);
      toast('Employee saved.'); setEdit(null); load();
    } catch (err) { setErrors(fieldErrors(err)); toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };
  const toggle = async (e) => {
    try { await staffApi.setActive(e.employee_id, !e.is_active); toast(e.is_active ? `${e.full_name} deactivated.` : `${e.full_name} is active again.`); load(); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };
  const field = (k, label, props = {}) => (
    <FormField label={label} required={props.required} error={errors[k]} id={`em-${k}`} hint={props.hint}>
      <input id={`em-${k}`} className="input" type={props.type || 'text'} value={form[k]} onChange={(ev) => setForm({ ...form, [k]: ev.target.value })} />
    </FormField>
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-panel">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
        <input className="input max-w-sm" placeholder="Search name, NIC, phone or designation" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={inactive} onChange={(e) => { setInactive(e.target.checked); setPage(1); }} /> Show inactive</label>
        <Button className="ml-auto" onClick={() => open(null)}>Add employee</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700"><tr><th className="px-4 py-2 font-medium">Name</th><th className="px-4 py-2 font-medium">Designation</th>
            <th className="hidden px-4 py-2 font-medium md:table-cell">Department</th><th className="hidden px-4 py-2 font-medium lg:table-cell">Phone</th>
            <th className="hidden px-4 py-2 font-medium lg:table-cell">Login</th><th className="px-4 py-2 font-medium">Status</th><th /></tr></thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.employee_id} className="border-t border-slate-100">
                <td className="px-4 py-2">{e.full_name}<div className="text-xs text-slate-500">NIC {e.nic} · joined {e.joined_on}</div></td>
                <td className="px-4 py-2">{e.designation}</td>
                <td className="hidden px-4 py-2 md:table-cell">{e.department_name}</td>
                <td className="hidden px-4 py-2 lg:table-cell">{e.phone}</td>
                <td className="hidden px-4 py-2 lg:table-cell">{e.username || <span className="text-slate-400">none</span>}</td>
                <td className="px-4 py-2"><StatusBadge tone={e.is_active ? 'green' : 'grey'}>{e.is_active ? 'Active' : 'Inactive'}</StatusBadge></td>
                <td className="whitespace-nowrap px-4 py-2 text-right">
                  <button className="text-blue-600 hover:underline" onClick={() => open(e)}>Edit</button>
                  <button className="ml-3 text-slate-600 hover:underline" onClick={() => toggle(e)}>{e.is_active ? 'Deactivate' : 'Activate'}</button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="7" className="empty-cell">No employees.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pagination page={page} limit={20} total={total} onPage={setPage} />
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.employee_id ? 'Edit employee' : 'Add employee'}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Close</Button><Button loading={busy} onClick={save}>Save</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">{field('fullName', 'Full name', { required: true })}</div>
          {field('nic', 'NIC', { required: true })}
          {field('designation', 'Designation', { required: true })}
          <FormField label="Department" required error={errors.departmentId} id="em-dep">
            <select id="em-dep" className="input" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
              <option value="">Choose a department</option>{departments.map((d) => <option key={d.department_id} value={d.department_id}>{d.name}</option>)}
            </select></FormField>
          {field('joinedOn', 'Joined on', { required: true, type: 'date' })}
          {field('phone', 'Phone', { required: true })}
          {field('email', 'Email', { type: 'email' })}
          <div className="sm:col-span-2">{field('address', 'Address')}</div>
          <div className="sm:col-span-2">
            <FormField label="Login account" id="em-u" hint="Link the employee to their user account, if they have one.">
              <select id="em-u" className="input" value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}>
                <option value="">No login</option>{users.map((u) => <option key={u.user_id} value={u.user_id}>{u.full_name} ({u.username}, {u.role_name})</option>)}
              </select></FormField>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Attendance() {
  const toast = useToast();
  const [date, setDate] = useState(todayLocal());
  const [rows, setRows] = useState([]);
  const [edits, setEdits] = useState({});
  const [saving, setSaving] = useState(null);
  useEffect(() => { staffApi.attendance(date).then((r) => { setRows(r); setEdits({}); }).catch((e) => toast(errorMessage(e), 'error')); }, [date, toast]);
  const val = (r, k) => edits[r.employee_id]?.[k] ?? r[k] ?? '';
  const set = (r, k, v) => setEdits({ ...edits, [r.employee_id]: { time_in: val(r, 'time_in'), time_out: val(r, 'time_out'), [k]: v } });
  const save = async (r) => {
    setSaving(r.employee_id);
    try {
      const list = await staffApi.saveAttendance({ employeeId: r.employee_id, date, timeIn: val(r, 'time_in'), timeOut: val(r, 'time_out') });
      setRows(list); const { [r.employee_id]: _, ...rest } = edits; setEdits(rest); toast(`Saved for ${r.full_name}.`);
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setSaving(null); }
  };
  const now = () => new Date().toTimeString().slice(0, 5);
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-panel">
      <div className="flex items-center gap-3 border-b border-slate-200 p-4">
        <label htmlFor="att-d" className="text-sm">Date</label>
        <input id="att-d" type="date" className="input max-w-[12rem]" max={todayLocal()} value={date} onChange={(e) => setDate(e.target.value)} />
        <span className="text-sm text-slate-500">{rows.filter((r) => r.time_in).length} of {rows.length} present</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700"><tr><th className="px-4 py-2 font-medium">Employee</th><th className="hidden px-4 py-2 font-medium md:table-cell">Department</th>
            <th className="px-4 py-2 font-medium">Time in</th><th className="px-4 py-2 font-medium">Time out</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.employee_id} className="border-t border-slate-100">
                <td className="px-4 py-2">{r.full_name}<div className="text-xs text-slate-500">{r.designation}{r.on_leave && <> · <StatusBadge tone="amber">On {r.on_leave.toLowerCase()} leave</StatusBadge></>}</div></td>
                <td className="hidden px-4 py-2 md:table-cell">{r.department_name}</td>
                <td className="px-4 py-2"><div className="flex items-center gap-1"><input type="time" aria-label={`Time in for ${r.full_name}`} className="input w-32" value={val(r, 'time_in')} onChange={(e) => set(r, 'time_in', e.target.value)} />
                  {!val(r, 'time_in') && date === todayLocal() && <button className="text-xs text-blue-600" onClick={() => set(r, 'time_in', now())}>Now</button>}</div></td>
                <td className="px-4 py-2"><div className="flex items-center gap-1"><input type="time" aria-label={`Time out for ${r.full_name}`} className="input w-32" value={val(r, 'time_out')} onChange={(e) => set(r, 'time_out', e.target.value)} />
                  {val(r, 'time_in') && !val(r, 'time_out') && date === todayLocal() && <button className="text-xs text-blue-600" onClick={() => set(r, 'time_out', now())}>Now</button>}</div></td>
                <td className="px-4 py-2 text-right">{edits[r.employee_id] && <Button loading={saving === r.employee_id} onClick={() => save(r)}>Save</Button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Leave() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('Pending');
  const [open, setOpen] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => staffApi.leaves({ status: status || undefined }).then(setRows).catch((e) => toast(errorMessage(e), 'error')), [status, toast]);
  useEffect(() => { load(); }, [load]);
  const add = () => {
    setErrors({}); setForm({ employeeId: '', leaveType: 'Annual', startDate: todayLocal(), endDate: todayLocal(), reason: '' });
    staffApi.list({ limit: 100 }).then((r) => setEmployees(r.data)).catch(() => {}); setOpen(true);
  };
  const save = async () => {
    setBusy(true); setErrors({});
    try { await staffApi.createLeave({ ...form, employeeId: Number(form.employeeId) || undefined }); toast('Leave recorded.'); setOpen(false); load(); }
    catch (err) { setErrors(fieldErrors(err)); toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  };
  const decide = async (l, s) => {
    try { await staffApi.decideLeave(l.leave_id, s); toast(`Leave ${s.toLowerCase()}.`); load(); } catch (err) { toast(errorMessage(err), 'error'); }
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-panel">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-4">
        {[['Pending', 'Pending'], ['Approved', 'Approved'], ['Rejected', 'Rejected'], ['', 'All']].map(([k, l]) => (
          <button key={l} onClick={() => setStatus(k)} className={`rounded-full border px-3 py-1 text-sm ${status === k ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-300'}`}>{l}</button>
        ))}
        <Button className="ml-auto" onClick={add}>Record leave</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700"><tr><th className="px-4 py-2 font-medium">Employee</th><th className="px-4 py-2 font-medium">Type</th>
            <th className="px-4 py-2 font-medium">Dates</th><th className="px-4 py-2 text-right font-medium">Days</th><th className="hidden px-4 py-2 font-medium md:table-cell">Reason</th>
            <th className="px-4 py-2 font-medium">Status</th><th /></tr></thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.leave_id} className="border-t border-slate-100">
                <td className="px-4 py-2">{l.full_name}<div className="text-xs text-slate-500">{l.designation}</div></td>
                <td className="px-4 py-2">{l.leave_type}</td>
                <td className="px-4 py-2">{l.start_date}{l.end_date !== l.start_date && ` to ${l.end_date}`}</td>
                <td className="px-4 py-2 text-right">{l.days}</td>
                <td className="hidden px-4 py-2 md:table-cell">{l.reason || '—'}</td>
                <td className="px-4 py-2"><StatusBadge tone={LEAVE_TONE[l.status]}>{l.status}</StatusBadge>{l.decided_by && <div className="text-xs text-slate-500">by {l.decided_by}</div>}</td>
                <td className="whitespace-nowrap px-4 py-2 text-right">{l.status === 'Pending' && <>
                  <button className="text-blue-600 hover:underline" onClick={() => decide(l, 'Approved')}>Approve</button>
                  <button className="ml-3 text-slate-600 hover:underline" onClick={() => decide(l, 'Rejected')}>Reject</button></>}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="7" className="empty-cell">No leave records.</td></tr>}
          </tbody>
        </table>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Record leave"
        footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Close</Button><Button loading={busy} onClick={save}>Save</Button></>}>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><FormField label="Employee" required error={errors.employeeId} id="lv-e">
            <select id="lv-e" className="input" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
              <option value="">Choose an employee</option>{employees.map((e) => <option key={e.employee_id} value={e.employee_id}>{e.full_name} · {e.designation}</option>)}
            </select></FormField></div>
          <FormField label="Leave type" required id="lv-t"><select id="lv-t" className="input" value={form.leaveType} onChange={(e) => setForm({ ...form, leaveType: e.target.value })}>
            {['Annual', 'Casual', 'Sick', 'Other'].map((t) => <option key={t}>{t}</option>)}</select></FormField>
          <div />
          <FormField label="From" required error={errors.startDate} id="lv-s"><input id="lv-s" type="date" className="input" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></FormField>
          <FormField label="To" required error={errors.endDate} id="lv-n"><input id="lv-n" type="date" className="input" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></FormField>
          <div className="col-span-2"><FormField label="Reason" id="lv-r"><input id="lv-r" className="input" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></FormField></div>
        </div>
        <p className="mt-2 text-xs text-slate-500">New leave is Pending until you approve or reject it.</p>
      </Modal>
    </div>
  );
}

export default function Staff() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'employees';
  const [departments, setDepartments] = useState([]);
  useEffect(() => { departmentsApi.list(true).then(setDepartments).catch(() => {}); }, []);
  return (
    <div>
      <PageHeader title="Staff" subtitle="Employees, attendance and leave" />
      <div className="mb-4 flex border-b border-slate-200">
        {[['employees', 'Employees'], ['attendance', 'Attendance'], ['leave', 'Leave']].map(([k, label]) => (
          <button key={k} onClick={() => setParams({ tab: k })}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === k ? 'border-blue-600 font-medium text-blue-700' : 'border-transparent text-slate-600'}`}>{label}</button>
        ))}
      </div>
      {tab === 'employees' && <Employees departments={departments} />}
      {tab === 'attendance' && <Attendance />}
      {tab === 'leave' && <Leave />}
    </div>
  );
}
