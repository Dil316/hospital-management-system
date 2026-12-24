import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="p-8">
      <h1 className="text-2xl font-semibold text-slate-900">Page not found</h1>
      <Link to="/dashboard" className="mt-2 inline-block text-sm text-blue-600 hover:underline">Back to dashboard</Link>
    </div>
  );
}
