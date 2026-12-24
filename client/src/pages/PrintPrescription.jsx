// MR-09: printable prescription for a visit.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { visitsApi } from '../api/inc3';
import { errorMessage } from '../api/client';
import { ageFrom } from '../config/format';
import PrintLayout from '../components/PrintLayout.jsx';

export default function PrintPrescription() {
  const { id } = useParams();
  const [v, setV] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { visitsApi.get(id).then(setV).catch((e) => setError(errorMessage(e))); }, [id]);

  return (
    <PrintLayout title="Prescription" ready={!!v}>
      {error && <p className="text-red-700">{error}</p>}
      {v && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-x-6 gap-y-1">
            <div><span className="text-slate-500">Patient: </span><b>{v.patient_name}</b></div>
            <div><span className="text-slate-500">Patient ID: </span>{v.patient_code}</div>
            <div><span className="text-slate-500">Age / gender: </span>{ageFrom(v.date_of_birth)} · {v.gender}</div>
            <div><span className="text-slate-500">Date: </span>{v.visit_at.slice(0, 10)}</div>
            {v.allergies && <div className="col-span-2 font-semibold">Allergies: {v.allergies}</div>}
            {v.diagnosis && <div className="col-span-2"><span className="text-slate-500">Diagnosis: </span>{v.diagnosis}</div>}
          </div>
          <div className="mb-2 text-2xl font-serif">℞</div>
          <ol className="mb-10 list-decimal space-y-2 pl-6">
            {v.prescriptions.flatMap((p) => p.items).map((it) => (
              <li key={it.item_id}>
                <b>{it.medicine_name} {it.strength}</b> ({it.form}) · {it.dose} · {it.frequency} · {it.duration_days} days · Qty {it.quantity}
                {it.instructions && <div className="text-slate-600">{it.instructions}</div>}
              </li>
            ))}
          </ol>
          <div className="mt-16 flex justify-end">
            <div className="w-64 border-t border-slate-800 pt-1 text-center">
              <div className="font-semibold">{v.doctor_name}</div>
              <div className="text-xs">{v.specialisation} · Reg. {v.registration_no}</div>
            </div>
          </div>
        </>
      )}
    </PrintLayout>
  );
}
