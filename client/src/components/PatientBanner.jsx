// Who the patient is, at a glance, at the top of the profile and the consultation.
// Allergies sit in the banner itself in red, so they are seen before anything is prescribed.
import { TriangleAlert } from 'lucide-react';
import { ageFrom } from '../config/format';

const initials = (name) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

export default function PatientBanner({ name, code, dob, gender, bloodGroup, phone, allergies, inactive, meta, children }) {
  const facts = [
    ['Patient ID', code],
    ['Age', `${ageFrom(dob)} years`],
    ['Gender', gender],
    ['Blood group', bloodGroup || 'Not recorded'],
    ...(phone ? [['Phone', phone]] : []),
  ];
  return (
    <section className="mb-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-panel">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:p-5">
        <span className="flex h-12 w-12 shrink-0 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-brand-800" aria-hidden="true">
          {initials(name)}
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <h1 className="text-[24px] font-bold leading-tight text-slate-900">
            {name}
            {inactive && <span className="ml-2 align-middle text-sm font-normal text-slate-500">(inactive)</span>}
          </h1>
          {meta && <p className="mt-0.5 text-sm text-slate-500">{meta}</p>}
        </div>
        {children && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{children}</div>}
      </div>
      {/* Cells grow to fill each row, so there is never an empty gap at the end. */}
      <dl className="flex flex-wrap gap-px border-t border-slate-200 bg-slate-200">
        {facts.map(([k, val]) => (
          <div key={k} className="min-w-[140px] flex-1 bg-white px-4 py-3 sm:px-5">
            <dt className="text-xs text-slate-500">{k}</dt>
            <dd className="tabular mt-0.5 font-bold text-slate-900">{val}</dd>
          </div>
        ))}
      </dl>
      {allergies ? (
        <div role="alert" className="flex items-start gap-2 border-t border-red-200 bg-red-50 px-5 py-3 text-sm text-red-800">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span><b>Allergy:</b> {allergies}</span>
        </div>
      ) : (
        <div className="border-t border-slate-200 px-5 py-2.5 text-sm text-slate-500">No known allergies recorded.</div>
      )}
    </section>
  );
}
