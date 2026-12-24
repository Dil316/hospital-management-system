// S08 Patient profile: details, history timeline, documents (PM-06 to PM-10).
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { patientsApi } from '../api/inc2';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ageFrom, APPT_STATUS, LAB_STATUS } from '../config/format';
import Button from '../components/Button.jsx';
import PatientBanner from '../components/PatientBanner.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const DOC_ROLES = ['Admin', 'Receptionist', 'Doctor', 'Nurse'];
const WRITE = ['Admin', 'Receptionist'];
const BOOK = ['Admin', 'Receptionist'];

export default function PatientProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [p, setP] = useState(null);
  const [tab, setTab] = useState('details');
  const [history, setHistory] = useState([]);
  const [docs, setDocs] = useState([]);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [uploading, setUploading] = useState(false);

  const load = useCallback(() => patientsApi.get(id).then(setP).catch((e) => toast(errorMessage(e), 'error')), [id, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (tab === 'history') patientsApi.history(id).then(setHistory).catch((e) => toast(errorMessage(e), 'error'));
    if (tab === 'documents') patientsApi.documents(id).then(setDocs).catch((e) => toast(errorMessage(e), 'error'));
  }, [tab, id, toast]);

  const upload = async () => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return toast('The file is larger than 5 MB.', 'error');
    setUploading(true);
    try {
      await patientsApi.upload(id, file, title);
      toast('Document uploaded.');
      setFile(null); setTitle('');
      document.getElementById('doc-file').value = '';
      setDocs(await patientsApi.documents(id));
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setUploading(false); }
  };

  const toggleActive = async () => {
    try { setP(await patientsApi.setStatus(id, !p.is_active)); toast(p.is_active ? 'Patient deactivated.' : 'Patient activated.'); }
    catch (err) { toast(errorMessage(err), 'error'); }
  };

  if (!p) return <p className="text-sm text-slate-500">Loading...</p>;
  const tabs = ['details', 'history', ...(DOC_ROLES.includes(user.role) ? ['documents'] : [])];
  const row = (label, value) => (
    <div className="grid grid-cols-3 gap-2 py-2"><dt className="text-slate-500">{label}</dt><dd className="col-span-2 text-slate-900">{value || '—'}</dd></div>
  );

  return (
    <div className="max-w-4xl">
      <PatientBanner name={p.full_name} code={p.patient_code} dob={p.date_of_birth} gender={p.gender} bloodGroup={p.blood_group}
        phone={p.phone} allergies={p.allergies} inactive={!p.is_active} meta={p.address || null}>
        {BOOK.includes(user.role) && p.is_active ? (
          <Link to={`/appointments/book?patientId=${p.patient_id}`} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">Book appointment</Link>
        ) : null}
        {WRITE.includes(user.role) && (
          <Link to={`/patients/${p.patient_id}/edit`} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50">Edit</Link>
        )}
      </PatientBanner>

      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {tabs.map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm capitalize ${tab === t ? 'border-blue-600 font-medium text-blue-700' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'details' && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-panel p-6">
          <dl className="divide-y divide-slate-100 text-sm">
            {row('Date of birth', p.date_of_birth)}
            {row('NIC', p.nic)}
            {row('Phone', p.phone)}
            {row('Address', p.address)}
            {row('Blood group', p.blood_group)}
            {row('Emergency contact', p.emergency_name ? `${p.emergency_name} · ${p.emergency_phone || ''}` : '')}
            {row('Registered', p.created_at)}
          </dl>
          {WRITE.includes(user.role) && (
            <button className="mt-4 text-sm text-red-700 hover:underline" onClick={toggleActive}>
              {p.is_active ? 'Deactivate patient' : 'Activate patient'}
            </button>
          )}
        </div>
      )}

      {tab === 'history' && (
        <ol className="space-y-2">
          {history.map((h, i) => (
            <li key={i} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white shadow-panel px-4 py-3 text-sm">
              <span className="w-36 text-slate-500">{h.event_at}</span>
              <StatusBadge tone="grey">{h.type}</StatusBadge>
              <span className="flex-1 text-slate-900">
                {h.type === 'Visit' && ['Doctor', 'Nurse'].includes(user.role)
                  ? <Link className="text-blue-600 hover:underline" to={`/visits/${h.ref_id}`}>{h.title}</Link>
                  : h.type === 'Lab' && ['Admin', 'Doctor', 'Nurse', 'LabStaff'].includes(user.role)
                    ? <Link className="text-blue-600 hover:underline" to={`/laboratory/${h.ref_id}`}>{h.title}</Link> : h.title}
                {h.detail ? <span className="text-slate-500"> · {h.detail}</span> : null}
              </span>
              <StatusBadge tone={APPT_STATUS[h.status]?.tone || LAB_STATUS[h.status]?.tone || 'grey'}>{APPT_STATUS[h.status]?.label || LAB_STATUS[h.status]?.label || h.status}</StatusBadge>
            </li>
          ))}
          {history.length === 0 && <p className="text-sm text-slate-500">No history yet.</p>}
        </ol>
      )}

      {tab === 'documents' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white shadow-panel p-4">
            <input id="doc-file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(e) => setFile(e.target.files[0] || null)} className="text-sm" />
            <input className="input w-64" placeholder="Title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Button onClick={upload} loading={uploading} disabled={!file}>Upload</Button>
            <span className="w-full text-xs text-slate-500">PDF, JPG or PNG, up to 5 MB.</span>
          </div>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-panel text-sm">
            {docs.map((d) => (
              <li key={d.document_id} className="flex items-center justify-between px-4 py-3">
                <a className="text-blue-600 hover:underline" href={patientsApi.documentUrl(id, d.document_id)} target="_blank" rel="noreferrer">{d.title}</a>
                <span className="text-slate-500">{d.file_size_kb} KB · {d.uploaded_by} · {d.uploaded_at}</span>
              </li>
            ))}
            {docs.length === 0 && <li className="px-4 py-3 text-slate-500">No documents yet.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
