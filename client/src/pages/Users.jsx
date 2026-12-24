// S04 Users list and form (UM-05, UM-07, UM-08). Admin only.
import { useCallback, useEffect, useState } from 'react';
import { createUser, listRoles, listUsers, resetUserPassword, setUserStatus, updateUser } from '../api/users';
import { errorMessage, fieldErrors } from '../api/client';
import { useToast } from '../context/ToastContext.jsx';
import { ROLE_LABELS } from '../config/menu.js';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import Modal from '../components/Modal.jsx';
import Pagination from '../components/Pagination.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const LIMIT = 20;
const EMPTY = { username: '', password: '', fullName: '', email: '', roleId: '' };

export default function Users() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roles, setRoles] = useState([]);
  const [editing, setEditing] = useState(null); // null = closed, {} = new, user = edit
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [resetFor, setResetFor] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await listUsers({ page, limit: LIMIT, search: search || undefined });
      setRows(res.data);
      setTotal(res.meta.total);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }, [page, search, toast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { listRoles().then(setRoles).catch(() => {}); }, []);

  const openNew = () => { setEditing({}); setForm(EMPTY); setErrors({}); };
  const openEdit = (u) => {
    setEditing(u);
    setForm({ username: u.username, password: '', fullName: u.full_name, email: u.email || '', roleId: String(u.role_id) });
    setErrors({});
  };

  const save = async () => {
    setSaving(true);
    setErrors({});
    try {
      if (editing.user_id) {
        await updateUser(editing.user_id, { fullName: form.fullName, email: form.email, roleId: form.roleId });
        toast('User updated.');
      } else {
        await createUser(form);
        toast('User created.');
      }
      setEditing(null);
      load();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (u) => {
    try {
      await setUserStatus(u.user_id, !u.is_active);
      toast(u.is_active ? 'User deactivated.' : 'User activated.');
      load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const doReset = async () => {
    setSaving(true);
    try {
      await resetUserPassword(resetFor.user_id, newPassword);
      toast('Password reset. The account is unlocked.');
      setResetFor(null);
      setNewPassword('');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">Users</h1>
        <Button onClick={openNew}>Add user</Button>
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-white shadow-panel">
        <div className="border-b border-slate-200 p-4">
          <input className="input max-w-sm" placeholder="Search by name or username" value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search users" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Username</th>
                <th className="px-4 py-2 font-medium">Role</th>
                <th className="hidden px-4 py-2 font-medium xl:table-cell">Last login</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.user_id} className="border-t border-slate-100">
                  <td className="px-4 py-2 text-slate-900">{u.full_name}</td>
                  <td className="px-4 py-2">{u.username}</td>
                  <td className="px-4 py-2">{ROLE_LABELS[u.role_name] || u.role_name}</td>
                  <td className="hidden px-4 py-2 text-slate-500 xl:table-cell">{u.last_login_at || 'Never'}</td>
                  <td className="px-4 py-2">
                    {u.is_active ? <StatusBadge tone="green">Active</StatusBadge> : <StatusBadge tone="grey">Inactive</StatusBadge>}
                  </td>
                  <td className="space-x-3 whitespace-nowrap px-4 py-2 text-right">
                    <button className="text-blue-600 hover:underline" onClick={() => openEdit(u)}>Edit</button>
                    <button className="text-blue-600 hover:underline" onClick={() => setResetFor(u)}>Reset password</button>
                    <button className="text-blue-600 hover:underline" onClick={() => toggle(u)}>
                      {u.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan="6" className="empty-cell">No users found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={page} limit={LIMIT} total={total} onPage={setPage} />
      </div>

      <Modal
        open={!!editing}
        title={editing?.user_id ? 'Edit user' : 'Add user'}
        onClose={() => setEditing(null)}
        footer={<>
          <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
          <Button onClick={save} loading={saving}>Save user</Button>
        </>}
      >
        <div className="space-y-4">
          <FormField label="Full name" required error={errors.fullName} id="fn">
            <input id="fn" className={`input ${errors.fullName ? 'input-error' : ''}`} value={form.fullName} onChange={set('fullName')} />
          </FormField>
          <FormField label="Username" required error={errors.username} id="un">
            <input id="un" className={`input ${errors.username ? 'input-error' : ''}`} value={form.username} onChange={set('username')}
              disabled={!!editing?.user_id} />
          </FormField>
          {!editing?.user_id && (
            <FormField label="Password" required error={errors.password} hint="At least 8 characters, with letters and numbers." id="pw">
              <input id="pw" type="password" className={`input ${errors.password ? 'input-error' : ''}`} value={form.password} onChange={set('password')} />
            </FormField>
          )}
          <FormField label="Email" error={errors.email} id="em">
            <input id="em" type="email" className={`input ${errors.email ? 'input-error' : ''}`} value={form.email} onChange={set('email')} />
          </FormField>
          <FormField label="Role" required error={errors.roleId} id="rl">
            <select id="rl" className={`input ${errors.roleId ? 'input-error' : ''}`} value={form.roleId} onChange={set('roleId')}>
              <option value="">Select</option>
              {roles.map((r) => <option key={r.role_id} value={r.role_id}>{ROLE_LABELS[r.role_name] || r.role_name}</option>)}
            </select>
          </FormField>
        </div>
      </Modal>

      <Modal
        open={!!resetFor}
        title={`Reset password for ${resetFor?.full_name || ''}`}
        onClose={() => setResetFor(null)}
        footer={<>
          <Button variant="secondary" onClick={() => setResetFor(null)}>Cancel</Button>
          <Button onClick={doReset} loading={saving}>Reset password</Button>
        </>}
      >
        <FormField label="New password" required hint="At least 8 characters, with letters and numbers. This also unlocks the account." id="np">
          <input id="np" type="password" className="input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        </FormField>
      </Modal>
    </div>
  );
}
