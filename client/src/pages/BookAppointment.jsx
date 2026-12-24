// S11 Book appointment: patient, department, doctor, day, free slot (AP-01 to AP-03, AP-09).
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { appointmentsApi, departmentsApi, doctorsApi, patientsApi } from '../api/inc2';
import { errorMessage } from '../api/client';
import { useToast } from '../context/ToastContext.jsx';
import { dayName, shortDate, todayLocal } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import PageHeader from '../components/PageHeader.jsx';
import PatientPicker from '../components/PatientPicker.jsx';
import SlotPicker from '../components/SlotPicker.jsx';

export default function BookAppointment() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [patient, setPatient] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [departmentId, setDepartmentId] = useState('');
  const [doctors, setDoctors] = useState([]);
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(todayLocal());
  const [slot, setSlot] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => { departmentsApi.list(true).then(setDepartments).catch(() => {}); }, []);
  useEffect(() => {
    const pid = params.get('patientId');
    if (pid) patientsApi.get(pid).then(setPatient).catch(() => {});
  }, [params]);
  useEffect(() => {
    setDoctorId(''); setSlot('');
    if (!departmentId) { setDoctors([]); return; }
    doctorsApi.list({ departmentId, activeOnly: true, limit: 100 }).then((r) => setDoctors(r.data)).catch(() => {});
  }, [departmentId]);

  const doctor = doctors.find((d) => d.doctor_id === Number(doctorId));

  const book = async () => {
    setSaving(true);
    try {
      const a = await appointmentsApi.book({ patientId: patient.patient_id, doctorId: Number(doctorId), date, slotTime: slot });
      toast(`Booked: ${dayName(a.appt_date)} ${shortDate(a.appt_date)}, ${a.slot_time} · queue number ${a.queue_no}`);
      navigate(`/appointments?date=${a.appt_date}&doctorId=${a.doctor_id}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
      setSlot('');
      setRefreshKey((k) => k + 1); // reload free slots (HMS-07 section 6)
    } finally { setSaving(false); }
  };

  const walkIn = async () => {
    setSaving(true);
    try {
      const a = await appointmentsApi.walkIn({ patientId: patient.patient_id, doctorId: Number(doctorId) });
      toast(`Walk-in booked today at ${a.slot_time} · queue number ${a.queue_no}`);
      navigate(`/appointments?date=${a.appt_date}&doctorId=${a.doctor_id}`);
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setSaving(false); }
  };

  return (
    <div className="max-w-4xl">
      <PageHeader title="Book appointment">
        <Link to="/appointments" className="text-sm text-blue-600 hover:underline">Appointment calendar</Link>
      </PageHeader>
      <div className="space-y-5 rounded-xl border border-slate-200 bg-white shadow-panel p-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <FormField label="Patient" required id="bk-p"><PatientPicker value={patient} onChange={setPatient} /></FormField>
          <FormField label="Department" required id="bk-d">
            <select id="bk-d" className="input" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">Select</option>
              {departments.map((d) => <option key={d.department_id} value={d.department_id}>{d.name}</option>)}
            </select>
          </FormField>
          <FormField label="Doctor" required id="bk-doc">
            <select id="bk-doc" className="input" value={doctorId} disabled={!departmentId} onChange={(e) => { setDoctorId(e.target.value); setSlot(''); }}>
              <option value="">{departmentId ? 'Select' : 'Choose a department first'}</option>
              {doctors.map((d) => <option key={d.doctor_id} value={d.doctor_id}>{d.full_name} · {d.specialisation}</option>)}
            </select>
          </FormField>
        </div>

        <SlotPicker doctorId={doctorId} date={date} onDate={setDate} slot={slot} onSlot={setSlot} refreshKey={refreshKey} />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-slate-50 px-4 py-3">
          <div className="text-sm">
            {slot && doctor ? (
              <>
                <div className="font-medium text-slate-900">{dayName(date)} {shortDate(date)}, {slot} · {doctor.full_name} · {doctor.department_name}</div>
                <div className="text-slate-500">{patient ? `Patient ${patient.patient_code} · ${patient.full_name}` : 'Choose a patient'}</div>
              </>
            ) : <span className="text-slate-500">Choose a patient, doctor and free time.</span>}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={walkIn} disabled={!patient || !doctorId} loading={saving}>Walk-in (next free today)</Button>
            <Button onClick={book} disabled={!patient || !doctorId || !slot} loading={saving}>Confirm booking</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
