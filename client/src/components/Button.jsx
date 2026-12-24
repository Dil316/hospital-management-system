// Primary, Secondary and Danger buttons; spinner and disabled while saving (HMS-07 1.3).
const STYLES = {
  primary: 'bg-brand-600 text-white shadow-panel hover:bg-brand-700 disabled:bg-brand-300',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:border-brand-400 hover:bg-brand-50 disabled:text-slate-400 disabled:hover:bg-white',
  danger: 'bg-red-700 text-white hover:bg-red-800 disabled:bg-red-300',
};

export default function Button({ variant = 'primary', loading = false, className = '', children, ...props }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition-colors ${STYLES[variant]} ${className}`}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}
