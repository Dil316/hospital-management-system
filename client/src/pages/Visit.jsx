// S13 Consultation screen: vitals, notes, prescriptions, lab, documents, complete and amend (MR-01 to MR-10, LB-01).
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { labApi, medicinesApi, visitsApi } from '../api/inc3';
import { doctorsApi, patientsApi } from '../api/inc2';
import { errorMessage, fieldErrors } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ageFrom, LAB_STATUS, money, normalRange } from '../config/format';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import Modal from '../components/Modal.jsx';
import PatientBanner from '../components/PatientBanner.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const FREQUENCIES = { 'Once a day': 1, 'Twice a day': 2, '3 times a day': 3, '4 times a day': 4, 'At night': 1, 'When needed': 0 };
const EMPTY_VITALS = { bpSystolic: '', bpDiastolic: '', temperatureC: '', pulseBpm: '', weightKg: '', heightCm: '', notes: '' };
const card = 'rounded-xl border border-slate-200 bg-white shadow-panel p-4';

export default function Visit() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [v, setV] = useState(null);
  const [notes, setNotes] = useState({ symptoms: '', diagnosis: '', treatmentNotes: '' });
  const [notesDirty, setNotesDirty] = useState(false);
  const [vitals, setVitals] = useState(EMPTY_VITALS);
  const [vitalErrors, setVitalErrors] = useState({});
  const [medSearch, setMedSearch] = useState('');
  const [medResults, setMedResults] = useState([]);
  const [items, setItems] = useState([]);
  const [tests, setTests] = useState([]);
  const [chosenTests, setChosenTests] = useState([]);
  const [amend, setAmend] = useState(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState('');
  const [myDoctorId, setMyDoctorId] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await visitsApi.get(id);
      setV(data);
      setNotes({ symptoms: data.symptoms || '', diagnosis: data.diagnosis || '', treatmentNotes: data.treatment_notes || '' });
      setNotesDirty(false);
    } catch (err) { toast(errorMessage(err), 'error'); }
  }, [id, toast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (user.role !== 'Doctor') return;
    labApi.tests().then(setTests).catch(() => {});
    doctorsApi.me().then((d) => setMyDoctorId(d?.doctor_id ?? null)).catch(() => {});
  }, [user.role]);
  useEffect(() => {
    if (medSearch.trim().length < 2) { setMedResults([]); return undefined; }
    const t = setTimeout(() => medicinesApi.search(medSearch.trim()).then(setMedResults).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [medSearch]);

  if (!v) return <p className="text-sm text-slate-500">Loading...</p>;

  const isOpen = v.status === 'Open';
  const myDoctor = user.role === 'Doctor' && myDoctorId === v.doctor_id;
  const canEdit = isOpen && myDoctor;
  const run = async (key, fn, okMsg) => {
    setBusy(key);
    try { await fn(); if (okMsg) toast(okMsg); } catch (err) { toast(errorMessage(err), 'error'); return err; } finally { setBusy(''); }
    return null;
  };

  const saveNotes = () => run('notes', async () => { setV({ ...(await visitsApi.saveNotes(id, notes)) }); setNotesDirty(false); }, 'Notes saved.');
  const saveVitals = async () => {
    setVitalErrors({});
    const err = await run('vitals', async () => { await visitsApi.addVitals(id, vitals); setVitals(EMPTY_VITALS); await load(); }, 'Vital signs recorded.');
    if (err) setVitalErrors(fieldErrors(err));
  };
  const addItem = (m) => {
    setItems([...items, { medicine: m, dose: m.strength || '', frequency: '3 times a day', durationDays: 5, quantity: 15, instructions: '' }]);
    setMedSearch(''); setMedResults([]);
  };
  const setItem = (i, k, val) => setItems(items.map((it, j) => {
    if (j !== i) return it;
    const next = { ...it, [k]: val };
    if (k === 'frequency' || k === 'durationDays') {
      const perDay = FREQUENCIES[next.frequency];
      if (perDay) next.quantity = perDay * Number(next.durationDays || 0);
    }
    return next;
  }));
  const sendPrescription = () => run('rx', async () => {
    await visitsApi.prescribe(id, items.map((it) => ({ medicineId: it.medicine.medicine_id, dose: it.dose, frequency: it.frequency,
      durationDays: Number(it.durationDays), quantity: Number(it.quantity), instructions: it.instructions })));
    setItems([]); await load();
  }, 'Prescription sent to the pharmacy.');
  const removePrescription = (pid) => run('rx', async () => { await visitsApi.deletePrescription(id, pid); await load(); }, 'Prescription removed.');
  const requestLab = () => run('lab', async () => { await visitsApi.requestLab(id, chosenTests); setChosenTests([]); await load(); }, 'Lab tests requested.');
  const complete = async () => {
    if (notesDirty) return toast('Save your notes first.', 'error');
    await run('complete', async () => setV(await visitsApi.complete(id)), 'Visit completed.');
  };
  const saveAmend = async () => {
    const err = await run('amend', async () => { setV(await visitsApi.amend(id, amend)); setAmend(null); }, 'Amendment saved.');
    return err;
  };
  const upload = () => run('doc', async () => {
    await patientsApi.uploadForVisit(v.patient_id, file, id);
    setFile(null); document.getElementById('visit-doc').value = ''; await load();
  }, 'Report attached.');

  const notesField = (k, label, rows) => (
    <FormField label={label} required={k === 'diagnosis'} id={`n-${k}`}>
      <textarea id={`n-${k}`} rows={rows} className="input" disabled={!canEdit} value={notes[k]}
        onChange={(e) => { setNotes({ ...notes, [k]: e.target.value }); setNotesDirty(true); }} />
    </FormField>
  );
  const vitalInput = (k, label, unit) => (
    <FormField label={`${label}${unit ? ` (${unit})` : ''}`} error={vitalErrors[k]} id={`vt-${k}`}>
      <input id={`vt-${k}`} type="number" step="any" className={`input ${vitalErrors[k] ? 'input-error' : ''}`} value={vitals[k]}
        onChange={(e) => setVitals({ ...vitals, [k]: e.target.value })} />
    </FormField>
  );

  return (
    <div className="space-y-4">
      <PatientBanner name={v.patient_name} code={v.patient_code} dob={v.date_of_birth} gender={v.gender} bloodGroup={v.blood_group}
        allergies={v.allergies} meta={`Consultation with ${v.doctor_name} · ${v.visit_at}`}>
        <StatusBadge tone={isOpen ? 'blue' : 'green'}>{isOpen ? 'Open' : `Completed ${v.completed_at || ''}`}</StatusBadge>
        {v.prescriptions.length > 0 && (
          <a href={`/print/prescription/${id}`} target="_blank" rel="noreferrer"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50">Print prescription</a>
        )}
        {canEdit && <Button onClick={complete} loading={busy === 'complete'}>Complete visit</Button>}
        <Link to="/visits" className="text-sm text-blue-600 hover:underline">Back to queue</Link>
      </PatientBanner>
      {user.role === 'Doctor' && !myDoctor && <div className="rounded-md bg-slate-100 px-4 py-2 text-sm text-slate-600">Read only: this is {v.doctor_name}'s consultation.</div>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <section className={card}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Clinical notes</h2>
              {!isOpen && myDoctor && <Button variant="secondary" onClick={() => setAmend({ field: 'diagnosis', value: v.diagnosis || '', reason: '' })}>Amend</Button>}
            </div>
            <div className="space-y-3">
              {notesField('symptoms', 'Symptoms', 2)}
              {notesField('diagnosis', 'Diagnosis', 2)}
              {notesField('treatmentNotes', 'Treatment and procedures', 3)}
            </div>
            {canEdit && <div className="mt-3"><Button onClick={saveNotes} loading={busy === 'notes'} disabled={!notesDirty}>Save notes</Button></div>}
            {v.amendments?.length > 0 && (
              <div className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-600">
                <div className="mb-1 font-medium text-slate-700">Amendments</div>
                {v.amendments.map((a, i) => {
                  const nv = typeof a.new_values === 'string' ? JSON.parse(a.new_values) : a.new_values;
                  const ov = typeof a.old_values === 'string' ? JSON.parse(a.old_values) : a.old_values;
                  const field = Object.keys(ov)[0];
                  return <p key={i}>{a.at} · {a.by_name} changed {field.replace('_', ' ')} from "{ov[field] || '—'}". Reason: {nv.amendment_reason}</p>;
                })}
              </div>
            )}
          </section>

          <section className={card}>
            <h2 className="mb-3 text-lg font-semibold">Prescriptions</h2>
            {v.prescriptions.map((p) => (
              <div key={p.prescription_id} className="mb-3 rounded-md border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <span>{p.created_at}</span>
                  <span className="flex items-center gap-3">
                    <StatusBadge tone={p.status === 'Dispensed' ? 'green' : p.status === 'Pending' ? 'grey' : 'amber'}>{p.status}</StatusBadge>
                    {canEdit && p.status === 'Pending' && <button className="text-red-700 hover:underline" onClick={() => removePrescription(p.prescription_id)}>Remove</button>}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100 text-sm">
                  {p.items.map((it) => (
                    <li key={it.item_id} className="px-3 py-2">
                      <span className="font-medium">{it.medicine_name} {it.strength}</span> · {it.dose} · {it.frequency} · {it.duration_days} days · qty {it.quantity}
                      {it.instructions && <span className="text-slate-500"> · {it.instructions}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {v.prescriptions.length === 0 && !canEdit && <p className="text-sm text-slate-500">No prescriptions.</p>}
            {canEdit && (
              <div className="space-y-3 rounded-md bg-slate-50 p-3">
                <div className="relative">
                  <input className="input" placeholder="Type 2+ letters to find a medicine" value={medSearch} onChange={(e) => setMedSearch(e.target.value)} />
                  {medResults.length > 0 && (
                    <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-md border border-slate-200 bg-white shadow-lg">
                      {medResults.map((m) => (
                        <li key={m.medicine_id}><button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => addItem(m)}>
                          {m.name} {m.strength} <span className="text-slate-500">· {m.form}{m.generic_name && m.generic_name !== m.name ? ` · ${m.generic_name}` : ''}</span>
                        </button></li>
                      ))}
                    </ul>
                  )}
                </div>
                {items.map((it, i) => (
                  <div key={i} className="grid grid-cols-2 gap-2 rounded-md border border-slate-200 bg-white p-2 md:grid-cols-6">
                    <div className="col-span-2 self-center text-sm font-medium md:col-span-6">{it.medicine.name} {it.medicine.strength} · {it.medicine.form}</div>
                    <input className="input" placeholder="Dose" value={it.dose} onChange={(e) => setItem(i, 'dose', e.target.value)} aria-label="Dose" />
                    <select className="input md:col-span-2" value={it.frequency} onChange={(e) => setItem(i, 'frequency', e.target.value)} aria-label="Frequency">
                      {Object.keys(FREQUENCIES).map((f) => <option key={f}>{f}</option>)}
                    </select>
                    <input className="input" type="number" min="1" value={it.durationDays} onChange={(e) => setItem(i, 'durationDays', e.target.value)} aria-label="Days" title="Days" />
                    <input className="input" type="number" min="1" value={it.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} aria-label="Quantity" title="Quantity" />
                    <button className="text-sm text-red-700 hover:underline" onClick={() => setItems(items.filter((_, j) => j !== i))}>Remove</button>
                    <input className="input col-span-2 md:col-span-6" placeholder="Instructions, e.g. after meals" value={it.instructions} onChange={(e) => setItem(i, 'instructions', e.target.value)} />
                  </div>
                ))}
                {items.length > 0 && (
                  <div className="flex items-center gap-3">
                    <Button onClick={sendPrescription} loading={busy === 'rx'}>Send to pharmacy</Button>
                    <span className="text-xs text-slate-500">Columns: dose · how often · days · quantity</span>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className={card}>
            <h2 className="mb-3 text-lg font-semibold">Laboratory</h2>
            {v.labRequests.map((r) => (
              <div key={r.request_id} className="mb-3 rounded-md border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <span>Request #{r.request_id} · {r.requested_at}{r.sample_code ? ` · sample ${r.sample_code}` : ''}</span>
                  <span className="flex items-center gap-3">
                    <StatusBadge tone={LAB_STATUS[r.status].tone}>{LAB_STATUS[r.status].label}</StatusBadge>
                    {r.status === 'Completed' && <a className="text-blue-600 hover:underline" href={`/print/lab/${r.request_id}`} target="_blank" rel="noreferrer">Report</a>}
                  </span>
                </div>
                <table className="w-full text-sm">
                  <tbody>
                    {r.results.map((x) => (
                      <tr key={x.result_id} className="border-t border-slate-100 first:border-0">
                        <td className="px-3 py-1.5">{x.test_name}</td>
                        <td className={`px-3 py-1.5 font-medium ${x.is_abnormal ? 'text-red-700' : ''}`}>
                          {x.result_value ?? <span className="font-normal text-slate-400">pending</span>} {x.result_value != null && x.unit}
                          {x.is_abnormal ? ' · abnormal' : ''}
                        </td>
                        <td className="px-3 py-1.5 text-xs text-slate-500">{normalRange(x) && `normal ${normalRange(x)}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
            {v.labRequests.length === 0 && !canEdit && <p className="text-sm text-slate-500">No lab tests requested.</p>}
            {canEdit && (
              <div className="rounded-md bg-slate-50 p-3">
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {tests.map((t) => (
                    <label key={t.test_id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={chosenTests.includes(t.test_id)}
                        onChange={(e) => setChosenTests(e.target.checked ? [...chosenTests, t.test_id] : chosenTests.filter((x) => x !== t.test_id))} />
                      {t.name} <span className="text-xs text-slate-500">· {t.sample_type} · LKR {money(t.price)}</span>
                    </label>
                  ))}
                </div>
                <Button className="mt-3" onClick={requestLab} loading={busy === 'lab'} disabled={!chosenTests.length}>Request {chosenTests.length || ''} test(s)</Button>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-4">
          <section className={card}>
            <h2 className="mb-3 text-lg font-semibold">Vital signs</h2>
            {isOpen && (user.role === 'Nurse' || myDoctor) && (
              <div className="mb-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  {vitalInput('bpSystolic', 'BP systolic', 'mmHg')}
                  {vitalInput('bpDiastolic', 'BP diastolic', 'mmHg')}
                  {vitalInput('temperatureC', 'Temperature', '°C')}
                  {vitalInput('pulseBpm', 'Pulse', 'bpm')}
                  {vitalInput('weightKg', 'Weight', 'kg')}
                  {vitalInput('heightCm', 'Height', 'cm')}
                </div>
                <input className="input" placeholder="Note (optional)" value={vitals.notes} onChange={(e) => setVitals({ ...vitals, notes: e.target.value })} />
                <Button onClick={saveVitals} loading={busy === 'vitals'}>Record vital signs</Button>
              </div>
            )}
            <ul className="space-y-2 text-sm">
              {v.vitals.map((x) => (
                <li key={x.vital_id} className="rounded-md bg-slate-50 px-3 py-2">
                  <div className="text-xs text-slate-500">{x.recorded_at} · {x.recorded_by}</div>
                  <div>
                    {x.bp_systolic && `BP ${x.bp_systolic}/${x.bp_diastolic ?? '—'} · `}{x.temperature_c != null && `${x.temperature_c} °C · `}
                    {x.pulse_bpm && `${x.pulse_bpm} bpm · `}{x.weight_kg != null && `${x.weight_kg} kg · `}{x.height_cm != null && `${x.height_cm} cm`}
                    {x.weight_kg && x.height_cm ? ` · BMI ${(x.weight_kg / ((x.height_cm / 100) ** 2)).toFixed(1)}` : ''}
                  </div>
                  {x.notes && <div className="text-slate-600">{x.notes}</div>}
                </li>
              ))}
              {v.vitals.length === 0 && <li className="text-slate-500">None recorded.</li>}
            </ul>
          </section>

          <section className={card}>
            <h2 className="mb-3 text-lg font-semibold">Reports</h2>
            {isOpen && (user.role === 'Nurse' || myDoctor) && (
              <div className="mb-3 space-y-2">
                <input id="visit-doc" type="file" accept=".pdf,.jpg,.jpeg,.png" className="text-sm" onChange={(e) => setFile(e.target.files[0] || null)} />
                <Button variant="secondary" onClick={upload} loading={busy === 'doc'} disabled={!file}>Attach report</Button>
              </div>
            )}
            <ul className="space-y-1 text-sm">
              {v.documents.map((d) => (
                <li key={d.document_id}><a className="text-blue-600 hover:underline" href={patientsApi.documentUrl(v.patient_id, d.document_id)} target="_blank" rel="noreferrer">{d.title}</a>
                  <span className="text-xs text-slate-500"> · {d.uploaded_at}</span></li>
              ))}
              {v.documents.length === 0 && <li className="text-slate-500">No reports attached.</li>}
            </ul>
          </section>
        </div>
      </div>

      <Modal open={!!amend} title="Amend completed visit" onClose={() => setAmend(null)}
        footer={<><Button variant="secondary" onClick={() => setAmend(null)}>Cancel</Button>
          <Button loading={busy === 'amend'} onClick={saveAmend} disabled={!amend?.value?.trim() || (amend?.reason || '').trim().length < 3}>Save amendment</Button></>}>
        {amend && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">The old text stays in the record's history with your name and reason.</p>
            <FormField label="Field" id="am-f">
              <select id="am-f" className="input" value={amend.field}
                onChange={(e) => setAmend({ ...amend, field: e.target.value, value: { symptoms: v.symptoms, diagnosis: v.diagnosis, treatmentNotes: v.treatment_notes }[e.target.value] || '' })}>
                <option value="symptoms">Symptoms</option><option value="diagnosis">Diagnosis</option><option value="treatmentNotes">Treatment and procedures</option>
              </select>
            </FormField>
            <FormField label="Corrected text" required id="am-v"><textarea id="am-v" rows="3" className="input" value={amend.value} onChange={(e) => setAmend({ ...amend, value: e.target.value })} /></FormField>
            <FormField label="Reason" required id="am-r"><input id="am-r" className="input" value={amend.reason} onChange={(e) => setAmend({ ...amend, reason: e.target.value })} /></FormField>
          </div>
        )}
      </Modal>
    </div>
  );
}
