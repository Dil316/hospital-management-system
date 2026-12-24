// RP-07: A4 report; the browser's Print dialog saves it as PDF.
import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { reportsApi } from '../api/inc5';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import PrintLayout from '../components/PrintLayout.jsx';
import ReportView from '../components/ReportView.jsx';

export default function PrintReport() {
  const { type } = useParams();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { reportsApi.run(type, Object.fromEntries(params)).then(setReport).catch((e) => setError(errorMessage(e))); }, [type, params]);
  return (
    <PrintLayout title={report ? `${report.title} report` : 'Report'} ready={!!report}>
      {error && <p className="text-red-700">{error}</p>}
      {report && (
        <>
          <div className="mb-4 flex justify-between text-xs text-slate-600">
            <span>Period: {report.period.from} to {report.period.to}</span>
            <span>Printed {new Date().toLocaleString('en-GB')} by {user.name}</span>
          </div>
          <ReportView report={report} print />
        </>
      )}
    </PrintLayout>
  );
}
