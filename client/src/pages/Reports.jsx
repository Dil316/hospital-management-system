// S24 Reports: each role sees only its reports (RP-09); print to PDF (RP-07) and CSV for Excel (RP-08).
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { reportsApi } from '../api/inc5';
import { departmentsApi, doctorsApi } from '../api/inc2';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { APPT_STATUS, todayLocal } from '../config/format';
import Button from '../components/Button.jsx';
import PageHeader from '../components/PageHeader.jsx';
import ReportView, { downloadCsv } from '../components/ReportView.jsx';

const monthStart = () => `${todayLocal().slice(0, 8)}01`;

export default function Reports() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [available, setAvailable] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const type = params.get('type') || available[0]?.key || '';
  const f = { from: params.get('from') || monthStart(), to: params.get('to') || todayLocal(), gender: params.get('gender') || '',
    doctorId: params.get('doctorId') || '', departmentId: params.get('departmentId') || '', status: params.get('status') || '' };

  useEffect(() => {
    reportsApi.available().then(setAvailable).catch((e) => toast(errorMessage(e), 'error'));
    if (['Admin', 'Receptionist'].includes(user.role)) {
      doctorsApi.list({ limit: 100 }).then((r) => setDoctors(r.data)).catch(() => {});
      departmentsApi.list(true).then(setDepartments).catch(() => {});
    }
  }, [user.role, toast]);

  const query = () => {
    const q = { from: f.from, to: f.to };
    if (type === 'patients' && f.gender) q.gender = f.gender;
    if (type === 'appointments') ['doctorId', 'departmentId', 'status'].forEach((k) => { if (f[k]) q[k] = f[k]; });
    return q;
  };
  const run = async () => {
    if (!type) return;
    setBusy(true);
    try { setReport(await reportsApi.run(type, query())); } catch (e) { toast(errorMessage(e), 'error'); setReport(null); } finally { setBusy(false); }
  };
  // Runs on first load and whenever the report type changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (type) run(); }, [type]);
  const set = (k, v) => { const p = Object.fromEntries(params); p.type = type; p[k] = v; if (!v) delete p[k]; setParams(p); };
  const printUrl = () => `/print/report/${type}?${new URLSearchParams(query()).toString()}`;

  if (available.length === 0) return <div><PageHeader title="Reports" /><p className="text-sm text-slate-500">Loading...</p></div>;

  return (
    <div className="space-y-4">
      <PageHeader title="Reports" subtitle={report ? `${report.title} · ${report.period.from} to ${report.period.to}` : ''}>
        <Button variant="secondary" disabled={!report} onClick={() => window.open(printUrl(), '_blank')}>Print or save as PDF</Button>
        <Button variant="secondary" disabled={!report} onClick={() => downloadCsv(report)}>Export CSV (Excel)</Button>
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        {available.map((r) => (
          <button key={r.key} onClick={() => { setReport(null); setParams({ type: r.key, from: f.from, to: f.to }); }}
            className={`rounded-full border px-3 py-1 text-sm ${type === r.key ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-300 bg-white'}`}>{r.title}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white shadow-panel p-4">
        <label className="text-sm">From<input type="date" className="input mt-1" value={f.from} max={f.to} onChange={(e) => set('from', e.target.value)} /></label>
        <label className="text-sm">To<input type="date" className="input mt-1" value={f.to} min={f.from} onChange={(e) => set('to', e.target.value)} /></label>
        {type === 'patients' && (
          <label className="text-sm">Gender<select className="input mt-1" value={f.gender} onChange={(e) => set('gender', e.target.value)}>
            <option value="">All</option><option>Male</option><option>Female</option><option>Other</option></select></label>
        )}
        {type === 'appointments' && user.role !== 'Doctor' && (<>
          <label className="text-sm">Department<select className="input mt-1" value={f.departmentId} onChange={(e) => set('departmentId', e.target.value)}>
            <option value="">All</option>{departments.map((d) => <option key={d.department_id} value={d.department_id}>{d.name}</option>)}</select></label>
          <label className="text-sm">Doctor<select className="input mt-1" value={f.doctorId} onChange={(e) => set('doctorId', e.target.value)}>
            <option value="">All</option>{doctors.map((d) => <option key={d.doctor_id} value={d.doctor_id}>{d.full_name}</option>)}</select></label>
        </>)}
        {type === 'appointments' && (
          <label className="text-sm">Status<select className="input mt-1" value={f.status} onChange={(e) => set('status', e.target.value)}>
            <option value="">All</option>{Object.entries(APPT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
        )}
        <Button loading={busy} onClick={run}>Run report</Button>
        {['appointments', 'laboratory'].includes(type) && user.role === 'Doctor' && <p className="text-xs text-slate-500">Shows your own patients only.</p>}
      </div>
      {report && report.type === type && <ReportView report={report} />}
    </div>
  );
}
