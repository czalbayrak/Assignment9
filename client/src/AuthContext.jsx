import { createContext, useContext, useEffect, useState } from 'react';
import * as authApi from './api/auth.js';
import { setAuthToken, setUnauthorizedHandler } from './api/request.js';

const STORAGE_KEY = 'readingListSession';

function readStoredSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (typeof session?.token !== 'string' || !session.user) return null;
    return session;
  } catch {
    return null;
  }
}

// Read the session once, before React renders, so the very first request
// of a reloaded page already carries the token.
const storedSession = readStoredSession();
setAuthToken(storedSession?.token ?? null);

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(storedSession);
  const [notice, setNotice] = useState('');

  function saveSession(next) {
    setAuthToken(next ? next.token : null);
    try {
      if (next) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: next.token, user: next.user }));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // localStorage can be unavailable (for example in some private modes)
    }
    setSession(next);
  }

  async function login(email, password) {
    const { token, user } = await authApi.login(email, password);
    saveSession({ token, user });
    setNotice('');
  }

  async function register(email, password) {
    await authApi.register(email, password);
    await login(email, password);
  }

  function logout(message = '') {
    saveSession(null);
    setNotice(message);
  }

  useEffect(() => {
    setUnauthorizedHandler(() => logout('Your session has expired. Please log in again.'));
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (!storedSession) return;
    authApi
      .getMe()
      .then((user) => saveSession({ token: storedSession.token, user }))
      .catch(() => {});
  }, []);

  const value = {
    user: session?.user ?? null,
    token: session?.token ?? null,
    notice,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return context;
}
