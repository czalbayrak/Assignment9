import { useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../AuthContext.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

export default function LoginPage() {
  const { user, login, register, notice } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const from = location.state?.from?.pathname ?? '/';

  if (user) {
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(email, password);
      }
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  function switchMode() {
    setMode((prev) => (prev === 'login' ? 'register' : 'login'));
    setError(null);
  }

  return (
    <main className="login-page">
      <h1>Reading List</h1>
      <h2>{mode === 'login' ? 'Log in' : 'Create an account'}</h2>

      {notice && <p className="notice">{notice}</p>}

      <form onSubmit={handleSubmit} noValidate>
        <label>
          Email{' '}
          <input
            type="email"
            value={email}
            autoComplete="email"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Password{' '}
          <input
            type="password"
            value={password}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        <ErrorMessage error={error} />

        <button type="submit" disabled={busy}>
          {busy ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Register'}
        </button>
      </form>

      <button type="button" onClick={switchMode} disabled={busy}>
        {mode === 'login' ? 'No account yet? Register' : 'Already have an account? Log in'}
      </button>
    </main>
  );
}
