// LB-08: printable laboratory report.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { labApi } from '../api/inc3';
import { errorMessage } from '../api/client';
import { ageFrom, normalRange } from '../config/format';
import PrintLayout from '../components/PrintLayout.jsx';

export default function PrintLabReport() {
  const { id } = useParams();
  const [r, setR] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { labApi.get(id).then(setR).catch((e) => setError(errorMessage(e))); }, [id]);

  return (
    <PrintLayout title="Laboratory report" ready={!!r && r.status === 'Completed'}>
      {error && <p className="text-red-700">{error}</p>}
      {r && (
        <>
          {r.status !== 'Completed' && <p className="mb-4 font-semibold text-red-700 print:hidden">Results are not complete yet.</p>}
          <div className="mb-4 grid grid-cols-2 gap-x-6 gap-y-1">
            <div><span className="text-slate-500">Patient: </span><b>{r.patient_name}</b></div>
            <div><span className="text-slate-500">Patient ID: </span>{r.patient_code}</div>
            <div><span className="text-slate-500">Age / gender: </span>{ageFrom(r.date_of_birth)} · {r.gender}</div>
            <div><span className="text-slate-500">Referred by: </span>{r.doctor_name}</div>
            <div><span className="text-slate-500">Sample ID: </span>{r.sample_code}</div>
            <div><span className="text-slate-500">Collected: </span>{r.collected_at}</div>
            <div><span className="text-slate-500">Request no.: </span>{r.request_id}</div>
            <div><span className="text-slate-500">Reported: </span>{r.completed_at}</div>
          </div>
          <table className="w-full border-collapse text-sm">
            <thead><tr className="border-y border-slate-800 text-left">
              <th className="py-1.5">Test</th><th>Result</th><th>Unit</th><th>Normal range</th><th>Remarks</th></tr></thead>
            <tbody>
              {r.results.map((x) => (
                <tr key={x.result_id} className="border-b border-slate-200">
                  <td className="py-1.5">{x.test_name}</td>
                  <td className={x.is_abnormal ? 'font-bold' : ''}>{x.result_value}{x.is_abnormal ? ' *' : ''}</td>
                  <td>{x.unit}</td><td>{normalRange(x)}</td><td>{x.remarks}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-600">* outside the normal range</p>
          <div className="mt-16 flex justify-end">
            <div className="w-64 border-t border-slate-800 pt-1 text-center text-xs">Medical Laboratory Technologist</div>
          </div>
        </>
      )}
    </PrintLayout>
  );
}
