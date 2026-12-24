// S01 Login (HMS-07 section 4).
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { errorMessage } from '../api/client';
import Button from '../components/Button.jsx';
import FormField from '../components/FormField.jsx';
import { Eye, EyeOff, HeartPulse } from 'lucide-react';
import { HOSPITAL } from '../config/hospital';

export default function Login() {
  const { user, login, notice } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', password: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!form.username || !form.password) return setError('Enter your username and password.');
    setLoading(true);
    setError('');
    try {
      await login(form.username.trim(), form.password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-brand-800 text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
            <HeartPulse size={22} aria-hidden="true" />
          </span>
          <span className="text-lg font-bold">{HOSPITAL.name}</span>
        </div>
        <div className="relative">
          <svg viewBox="0 0 600 120" className="ecg mb-10 w-full max-w-xl" aria-hidden="true">
            <path d="M0 70 H150 l12 -10 l10 10 H210 l10 18 l16 -78 l16 92 l12 -32 H330 l14 -12 l14 12 H600"
              fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-[#A8D8D3]" />
          </svg>
          <h2 className="max-w-md text-[34px] font-bold leading-[1.15]">Patients, appointments, labs, pharmacy and billing in one record.</h2>
          <p className="mt-4 max-w-md text-[#D3ECE9]/80">Every role sees the work waiting for it the moment they sign in.</p>
        </div>
        <p className="text-sm text-[#D3ECE9]/70">{HOSPITAL.address} · {HOSPITAL.phone}</p>
      </section>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div>
            <span className="mb-6 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white lg:hidden">
              <HeartPulse size={22} aria-hidden="true" />
            </span>
            <h1 className="text-[28px] font-bold text-slate-900">Sign in</h1>
            <p className="mt-1 text-slate-500">Use the username and password from your administrator.</p>
          </div>
          {(error || notice) && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">
              {error || notice}
            </div>
          )}
          <FormField label="Username" required id="username">
            <input id="username" className="input py-2.5" autoComplete="username" autoFocus
              value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          </FormField>
          <FormField label="Password" required id="password">
            <div className="relative">
              <input id="password" className="input py-2.5 pr-11" type={show ? 'text' : 'password'} autoComplete="current-password"
                value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </FormField>
          <Button type="submit" loading={loading} className="w-full py-2.5 text-[15px]">Sign in</Button>
          <p className="text-center text-xs text-slate-500">You are signed out after 15 minutes without activity.</p>
        </form>
      </div>
    </div>
  );
}
