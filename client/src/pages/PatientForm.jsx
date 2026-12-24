// S07 Patient registration and edit (PM-01 to PM-04, PM-09). Duplicate check as in HMS-07 section 5.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { patientsApi } from '../api/inc2';
import { errorMessage, fieldErrors } from '../api/client';
import { useToast } from '../context/ToastContext.jsx';
import { todayLocal } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import PageHeader from '../components/PageHeader.jsx';

const EMPTY = { fullName: '', dateOfBirth: '', gender: '', nic: '', phone: '', bloodGroup: '', address: '', emergencyName: '', emergencyPhone: '', allergies: '' };
const BLOOD = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export default function PatientForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [duplicate, setDuplicate] = useState(null); // { message, patientId, patientCode, canConfirm }
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    patientsApi.get(id).then((p) => setForm({
      fullName: p.full_name, dateOfBirth: p.date_of_birth, gender: p.gender, nic: p.nic || '', phone: p.phone,
      bloodGroup: p.blood_group || '', address: p.address || '', emergencyName: p.emergency_name || '',
      emergencyPhone: p.emergency_phone || '', allergies: p.allergies || '',
    })).catch((err) => toast(errorMessage(err), 'error'));
  }, [id, toast]);

  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setErrors({ ...errors, [k]: undefined }); };

  const save = async (confirmDuplicate = false) => {
    setSaving(true);
    setErrors({});
    try {
      const payload = { ...form, confirmDuplicate };
      const saved = id ? await patientsApi.update(id, payload) : await patientsApi.create(payload);
      toast(id ? 'Patient saved.' : `Patient registered: ${saved.patient_code}`);
      navigate(`/patients/${saved.patient_id}`);
    } catch (err) {
      const dup = err.response?.status === 409 && err.response.data.errors?.[0];
      if (dup?.patientId) {
        setDuplicate({ message: err.response.data.message, patientId: dup.patientId, patientCode: dup.patientCode, canConfirm: dup.field === 'duplicate' });
        if (dup.field === 'nic') setErrors({ nic: 'NIC already registered.' });
      } else {
        setErrors(fieldErrors(err));
        toast(errorMessage(err), 'error');
      }
    } finally { setSaving(false); }
  };

  const input = (k, label, props = {}) => (
    <FormField label={label} required={props.required} error={errors[k]} hint={props.hint} id={`p-${k}`}>
      <input id={`p-${k}`} className={`input ${errors[k] ? 'input-error' : ''}`} value={form[k]} onChange={set(k)}
        type={props.type || 'text'} max={props.max} placeholder={props.placeholder} />
    </FormField>
  );

  return (
    <div className="max-w-3xl">
      <PageHeader title={id ? 'Edit patient' : 'Register patient'}>
        <Link to={id ? `/patients/${id}` : '/patients'} className="text-sm text-blue-600 hover:underline">Back</Link>
      </PageHeader>

      {duplicate && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">
          <span>{duplicate.message}</span>
          <span className="flex gap-3">
            <Link className="font-medium text-blue-700 hover:underline" to={`/patients/${duplicate.patientId}`}>Open that record</Link>
            {duplicate.canConfirm && (
              <button className="font-medium text-amber-900 underline" onClick={() => { setDuplicate(null); save(true); }}>
                It is a different person, save anyway
              </button>
            )}
          </span>
        </div>
      )}

      <form className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white shadow-panel p-6 sm:grid-cols-2"
        onSubmit={(e) => { e.preventDefault(); setDuplicate(null); save(false); }}>
        <div className="sm:col-span-2">{input('fullName', 'Full name', { required: true })}</div>
        {input('dateOfBirth', 'Date of birth', { required: true, type: 'date', max: todayLocal() })}
        <FormField label="Gender" required error={errors.gender} id="p-gender">
          <select id="p-gender" className={`input ${errors.gender ? 'input-error' : ''}`} value={form.gender} onChange={set('gender')}>
            <option value="">Select</option><option>Male</option><option>Female</option><option>Other</option>
          </select>
        </FormField>
        {input('nic', 'NIC', { hint: 'Optional for children. 9 digits + V/X, or 12 digits.' })}
        {input('phone', 'Phone', { required: true, placeholder: '0771234567' })}
        <FormField label="Blood group" id="p-blood">
          <select id="p-blood" className="input" value={form.bloodGroup} onChange={set('bloodGroup')}>
            <option value="">Not known</option>{BLOOD.map((b) => <option key={b}>{b}</option>)}
          </select>
        </FormField>
        <div />
        <div className="sm:col-span-2">{input('address', 'Address')}</div>
        {input('emergencyName', 'Emergency contact name')}
        {input('emergencyPhone', 'Emergency contact phone')}
        <div className="sm:col-span-2">{input('allergies', 'Known allergies', { hint: 'Shown as a red alert on the patient profile and consultation screen.' })}</div>
        <div className="flex items-center gap-3 sm:col-span-2">
          <Button type="submit" loading={saving}>{id ? 'Save changes' : 'Save patient'}</Button>
          <span className="ml-auto text-xs text-slate-500">* required</span>
        </div>
      </form>
    </div>
  );
}
