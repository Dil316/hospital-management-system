// Light/dark switch in the top bar. The choice is remembered on this computer (browser storage).
import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const isDark = () => document.documentElement.classList.contains('dark');

export default function ThemeToggle() {
  const [dark, setDark] = useState(isDark);
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try { localStorage.setItem('hms-theme', next ? 'dark' : 'light'); } catch { /* storage blocked: still switches for this visit */ }
    setDark(next);
  };
  return (
    <button onClick={toggle} title={dark ? 'Switch to light mode' : 'Switch to dark mode'} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
      {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  );
}
