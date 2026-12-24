// S09 Departments (DM-04). Admin only.
import { useCallback, useEffect, useState } from 'react';
import { departmentsApi } from '../api/inc2';
import { errorMessage, fieldErrors } from '../api/client';
import { useToast } from '../context/ToastContext.jsx';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import Modal from '../components/Modal.jsx';
import PageHeader from '../components/PageHeader.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const EMPTY = { name: '', description: '', isActive: true };

export default function Departments() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => departmentsApi.list().then(setRows).catch((e) => toast(errorMessage(e), 'error')), [toast]);
  useEffect(() => { load(); }, [load]);

  const open = (d) => {
    setEditing(d || {});
    setForm(d ? { name: d.name, description: d.description || '', isActive: !!d.is_active } : EMPTY);
    setErrors({});
  };

  const save = async () => {
    setSaving(true);
    try {
      if (editing.department_id) await departmentsApi.update(editing.department_id, form);
      else await departmentsApi.create(form);
      toast('Department saved.');
      setEditing(null);
      load();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader title="Departments"><Button onClick={() => open(null)}>Add department</Button></PageHeader>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700">
            <tr><th className="px-4 py-2 font-medium">Name</th><th className="px-4 py-2 font-medium">Description</th>
              <th className="px-4 py-2 font-medium">Active doctors</th><th className="px-4 py-2 font-medium">Status</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.department_id} className="border-t border-slate-100">
                <td className="px-4 py-2 font-medium text-slate-900">{d.name}</td>
                <td className="px-4 py-2 text-slate-600">{d.description}</td>
                <td className="px-4 py-2">{d.doctor_count}</td>
                <td className="px-4 py-2">{d.is_active ? <StatusBadge tone="green">Active</StatusBadge> : <StatusBadge>Inactive</StatusBadge>}</td>
                <td className="px-4 py-2 text-right"><button className="text-blue-600 hover:underline" onClick={() => open(d)}>Edit</button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="5" className="empty-cell">No departments yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <Modal open={!!editing} title={editing?.department_id ? 'Edit department' : 'Add department'} onClose={() => setEditing(null)}
        footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save</Button></>}>
        <div className="space-y-4">
          <FormField label="Name" required error={errors.name} id="dn">
            <input id="dn" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </FormField>
          <FormField label="Description" id="dd">
            <input id="dd" className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </FormField>
          {editing?.department_id && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active
            </label>
          )}
        </div>
      </Modal>
    </div>
  );
}
