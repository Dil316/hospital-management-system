// Who is logged in, plus logout on 15 minutes of inactivity (UM-10, NFR-07).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as authApi from '../api/auth';

const AuthContext = createContext(null);
const IDLE_MINUTES = 15;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [notice, setNotice] = useState('');
  const navigate = useNavigate();
  const timer = useRef(null);

  // On page load, ask the server whether the cookie is still valid.
  useEffect(() => {
    authApi.me().then(setUser).catch(() => setUser(null)).finally(() => setChecking(false));
  }, []);

  const endSession = useCallback(
    (message) => {
      setUser(null);
      setNotice(message || '');
      navigate('/login', { replace: true });
    },
    [navigate]
  );

  const logout = useCallback(async () => {
    try { await authApi.logout(); } catch { /* already logged out */ }
    endSession('');
  }, [endSession]);

  // Server said 401 on some call.
  useEffect(() => {
    const onExpired = () => endSession('Your session has ended. Please log in again.');
    window.addEventListener('hms:session-expired', onExpired);
    return () => window.removeEventListener('hms:session-expired', onExpired);
  }, [endSession]);

  // Idle timer: any click or key resets it.
  useEffect(() => {
    if (!user) return undefined;
    const reset = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(async () => {
        try { await authApi.logout(); } catch { /* ignore */ }
        endSession('Your session has ended. Please log in again.');
      }, IDLE_MINUTES * 60 * 1000);
    };
    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => {
      clearTimeout(timer.current);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [user, endSession]);

  const login = async (username, password) => {
    const u = await authApi.login(username, password);
    setUser({ id: u.id, name: u.name, role: u.role });
    setNotice('');
    return u;
  };

  return (
    <AuthContext.Provider value={{ user, checking, login, logout, notice }}>{children}</AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
