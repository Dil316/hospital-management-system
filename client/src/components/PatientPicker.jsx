// Type 2+ characters to find a patient by ID, name, NIC or phone (HMS-07 8.1).
import { useEffect, useState } from 'react';
import { patientsApi } from '../api/inc2';

export default function PatientPicker({ value, onChange }) {
  const [text, setText] = useState('');
  const [results, setResults] = useState([]);

  useEffect(() => {
    if (text.trim().length < 2) { setResults([]); return undefined; }
    const t = setTimeout(() => patientsApi.list({ search: text.trim(), limit: 8 }).then((r) => setResults(r.data)).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [text]);

  if (value) {
    return (
      <div className="flex items-center justify-between rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
        <span><span className="font-medium">{value.patient_code}</span> · {value.full_name}</span>
        <button type="button" className="text-blue-600" onClick={() => onChange(null)}>Change</button>
      </div>
    );
  }
  return (
    <div className="relative">
      <input className="input" placeholder="Search by ID, name, NIC or phone" value={text} onChange={(e) => setText(e.target.value)} />
      {results.length > 0 && (
        <ul className="absolute z-10 mt-1 max-h-64 w-full overflow-auto rounded-md border border-slate-200 bg-white shadow-lg">
          {results.map((p) => (
            <li key={p.patient_id}>
              <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                onClick={() => { onChange(p); setText(''); setResults([]); }}>
                <span className="font-medium">{p.patient_code}</span> · {p.full_name} · {p.phone}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
