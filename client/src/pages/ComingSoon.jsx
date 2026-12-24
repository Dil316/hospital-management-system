// Placeholder for modules built on later days (HMS-04 schedule).
export default function ComingSoon({ label, day }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">{label}</h1>
      <p className="mt-2 text-sm text-slate-500">This module is built on {day}.</p>
    </div>
  );
}
