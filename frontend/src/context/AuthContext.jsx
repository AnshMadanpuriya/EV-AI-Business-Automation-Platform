import { readToken, clearSession, saveToken, fetchWithTimeout } from '../utils/browserSession';
import React, { createContext, useCallback, useContext, useState, useEffect } from 'react';
import { API_URL } from '../utils/config';

const AuthContext = createContext(null);
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    // Cached profiles are never trusted as proof of a valid session.
    if (!readToken()) { setLoading(false); return; }
    fetchWithTimeout(`${API_URL}/auth/me`, { headers: { Authorization: `Bearer ${readToken()}` }, signal: controller.signal })
      .then(response => response.json()).then(data => { if (!data.success) throw new Error('Session invalid'); return data; })
      .then((data) => { if (!controller.signal.aborted) setUser(data.user); })
      .catch(() => { if (!controller.signal.aborted) logout(); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [logout]);

  useEffect(() => {
    const onStorage = (event) => { if (event.key === 'ev_token') { setUser(null); window.location.reload(); } };
    const onExpired = () => logout();
    window.addEventListener('storage', onStorage);
    window.addEventListener('ev:session-expired', onExpired);
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('ev:session-expired', onExpired); };
  }, [logout]);

  const authenticate = async (route, payload) => {
    const response = await fetchWithTimeout(`${API_URL}/auth/${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await response.json();
    if (!data.success) throw { response: { data } };
    if (!data.success || !data.token || !data.user) throw new Error('Invalid authentication response');
    if (!saveToken(data.token)) throw { response: { data: { message: 'Please allow site storage in this browser to sign in. You can continue browsing without an account.' } } };
    setUser(data.user);
    return data;
  };
  const login = (email, password) => authenticate('login', { email, password });
  const register = (name, email, password, company, phone) => authenticate('register', { name, email, password, company, phone });
  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>;
};
export const useAuth = () => useContext(AuthContext);
