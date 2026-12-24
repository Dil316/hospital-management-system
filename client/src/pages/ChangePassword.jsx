// S03 Change password (UM-04, UM-06).
import { useState } from 'react';
import { changePassword } from '../api/auth';
import { errorMessage, fieldErrors } from '../api/client';
import { useToast } from '../context/ToastContext.jsx';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';

const EMPTY = { currentPassword: '', newPassword: '', confirm: '' };

export default function ChangePassword() {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) return setErrors({ confirm: 'The new passwords do not match.' });
    setLoading(true);
    setErrors({});
    try {
      await changePassword(form.currentPassword, form.newPassword);
      toast('Password changed.');
      setForm(EMPTY);
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-semibold text-slate-900">Change password</h1>
      <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white shadow-panel p-6">
        <FormField label="Current password" required error={errors.currentPassword} id="cur">
          <input id="cur" type="password" className={`input ${errors.currentPassword ? 'input-error' : ''}`} value={form.currentPassword} onChange={set('currentPassword')} />
        </FormField>
        <FormField label="New password" required error={errors.newPassword} hint="At least 8 characters, with letters and numbers." id="new">
          <input id="new" type="password" className={`input ${errors.newPassword ? 'input-error' : ''}`} value={form.newPassword} onChange={set('newPassword')} />
        </FormField>
        <FormField label="Confirm new password" required error={errors.confirm} id="conf">
          <input id="conf" type="password" className={`input ${errors.confirm ? 'input-error' : ''}`} value={form.confirm} onChange={set('confirm')} />
        </FormField>
        <Button type="submit" loading={loading}>Change password</Button>
      </form>
    </div>
  );
}
