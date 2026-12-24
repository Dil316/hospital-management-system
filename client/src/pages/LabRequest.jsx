// S15 Lab request: collect sample, enter results, print report (LB-04 to LB-08).
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { labApi } from '../api/inc3';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ageFrom, LAB_STATUS, normalRange } from '../config/format';
import Button from '../components/Button.jsx';
import PageHeader from '../components/PageHeader.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

// Shows the abnormal flag while typing, the same rule as the server (LB-06).
const flag = (value, t) => {
  const n = Number(value);
  if (value === '' || Number.isNaN(n)) return false;
  return (t.normal_min != null && n < t.normal_min) || (t.normal_max != null && n > t.normal_max);
};

export default function LabRequest() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [r, setR] = useState(null);
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState('');

  const apply = (data) => {
    setR(data);
    setValues(Object.fromEntries(data.results.map((x) => [x.result_id, { value: x.result_value ?? '', remarks: x.remarks ?? '' }])));
  };
  const load = useCallback(() => labApi.get(id).then(apply).catch((e) => toast(errorMessage(e), 'error')), [id, toast]);
  useEffect(() => { load(); }, [load]);

  if (!r) return <p className="text-sm text-slate-500">Loading...</p>;
  const isLab = user.role === 'LabStaff';
  const editable = isLab && ['SampleCollected', 'InProgress'].includes(r.status);

  const collect = async () => {
    setBusy('collect');
    try { apply(await labApi.collect(id)); toast('Sample collected.'); } catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(''); }
  };
  const save = async () => {
    setBusy('save');
    try {
      const data = await labApi.saveResults(id, Object.entries(values).map(([resultId, x]) => ({ resultId: Number(resultId), value: x.value, remarks: x.remarks })));
      apply(data);
      toast(data.status === 'Completed' ? 'Results completed. The doctor can now see them.' : 'Results saved.');
    } catch (err) { toast(errorMessage(err), 'error'); } finally { setBusy(''); }
  };

  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title={`Lab request #${r.request_id}`}
        subtitle={`${r.patient_name} · ${r.patient_code} · ${ageFrom(r.date_of_birth)} years · ${r.gender} · ${r.doctor_name}`}>
        <StatusBadge tone={LAB_STATUS[r.status].tone}>{LAB_STATUS[r.status].label}</StatusBadge>
        {r.status === 'Completed' && <a href={`/print/lab/${r.request_id}`} target="_blank" rel="noreferrer" className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white">Print report</a>}
        <Link to="/laboratory" className="self-center text-sm text-blue-600 hover:underline">Back</Link>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white shadow-panel p-4 text-sm md:grid-cols-4">
        <div><div className="text-slate-500">Requested</div>{r.requested_at}</div>
        <div><div className="text-slate-500">Sample ID</div>{r.sample_code || '—'}</div>
        <div><div className="text-slate-500">Collected</div>{r.collected_at ? `${r.collected_at} · ${r.collected_by_name}` : '—'}</div>
        <div><div className="text-slate-500">Completed</div>{r.completed_at || '—'}</div>
      </div>

      {r.status === 'Requested' && isLab && (
        <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm">
          <span>Collect the sample ({[...new Set(r.results.map((x) => x.sample_type))].join(', ')}), then a sample ID is given.</span>
          <Button onClick={collect} loading={busy === 'collect'}>Mark sample collected</Button>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-panel">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-700">
            <tr><th className="px-4 py-2 font-medium">Test</th><th className="px-4 py-2 font-medium">Result</th>
              <th className="px-4 py-2 font-medium">Unit</th><th className="px-4 py-2 font-medium">Normal range</th><th className="px-4 py-2 font-medium">Remarks</th></tr>
          </thead>
          <tbody>
            {r.results.map((x) => {
              const val = values[x.result_id] || { value: '', remarks: '' };
              const abnormal = editable ? flag(val.value, x) : x.is_abnormal;
              return (
                <tr key={x.result_id} className="border-t border-slate-100">
                  <td className="px-4 py-2 font-medium">{x.test_name}</td>
                  <td className="px-4 py-2">
                    {editable ? (
                      <input className={`input w-32 ${abnormal ? 'border-red-600' : ''}`} value={val.value} aria-label={`${x.test_name} result`}
                        onChange={(e) => setValues({ ...values, [x.result_id]: { ...val, value: e.target.value } })} />
                    ) : <span className={abnormal ? 'font-semibold text-red-700' : ''}>{x.result_value ?? '—'}</span>}
                    {abnormal ? <span className="ml-2 text-xs font-medium text-red-700">Abnormal</span> : null}
                  </td>
                  <td className="px-4 py-2">{x.unit}</td>
                  <td className="px-4 py-2 text-slate-600">{normalRange(x)}</td>
                  <td className="px-4 py-2">
                    {editable ? <input className="input" value={val.remarks} onChange={(e) => setValues({ ...values, [x.result_id]: { ...val, remarks: e.target.value } })} aria-label="Remarks" />
                      : x.remarks}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {editable && (
        <div className="flex items-center gap-3">
          <Button onClick={save} loading={busy === 'save'}>Save results</Button>
          <span className="text-xs text-slate-500">You can save part of the results. When every test has a value, the request is completed and locked.</span>
        </div>
      )}
    </div>
  );
}
