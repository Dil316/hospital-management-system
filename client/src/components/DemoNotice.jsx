// Shown only in the online demo (built with VITE_DEMO=true), so nobody enters a real patient's details.
export default function DemoNotice() {
  if (import.meta.env.VITE_DEMO !== 'true') return null;
  return (
    <p role="note" className="border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-sm text-amber-950">
      Demo with invented data. Do not enter real patient details. Changes are erased when the demo restarts.
    </p>
  );
}
