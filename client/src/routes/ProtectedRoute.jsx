// Sends logged-out users to login and blocks roles a page is not for (UM-09).
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Forbidden from '../pages/Forbidden.jsx';

export default function ProtectedRoute({ roles, children }) {
  const { user, checking } = useAuth();
  if (checking) return <div className="p-8 text-sm text-slate-500">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Forbidden />;
  return children;
}
