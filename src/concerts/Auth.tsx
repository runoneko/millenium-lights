import { useEffect, useState } from 'react';
import { sessionClient } from './api';
import { track } from '../lib/analytics';
export function SignIn({
  onVerified,
  onCancel,
}: {
  onVerified: (actor: string) => void;
  onCancel: () => void;
}) {
  const [email, setEmail] = useState(''),
    [code, setCode] = useState(''),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(''),
    [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!seconds) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);
  async function send() {
    setError('');
    setBusy(true);
    try {
      const { error } = await sessionClient().auth.signInWithOtp({ email: email.trim() });
      if (error) throw error;
      setSent(true);
      setSeconds(60);
      track('concert-auth-started');
    } catch {
      setError('The code could not be sent. Check the address and try again in a minute.');
    } finally {
      setBusy(false);
    }
  }
  async function verify() {
    setBusy(true);
    setError('');
    try {
      const { data, error } = await sessionClient().auth.verifyOtp({
        type: 'email',
        email: email.trim(),
        token: code.trim(),
      });
      if (error || !data.user) throw error;
      onVerified(data.user.id);
    } catch {
      setError('The code is invalid or expired. Request a new code and try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="diary-box">
      <h2>Sign in to My Shows</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void (sent ? verify() : send());
        }}
      >
        <label>
          Email address
          <input
            type="email"
            autoComplete="email"
            required
            readOnly={sent}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {sent && (
          <label>
            Code from your email
            <input
              autoFocus
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6,10}"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
        )}
        <button disabled={busy}>{sent ? 'Verify code' : 'Send sign-in code'}</button>
        {sent && (
          <button type="button" disabled={busy || seconds > 0} onClick={send}>
            Resend code {seconds > 0 ? '(' + seconds + 's)' : ''}
          </button>
        )}
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <p role="alert">{error}</p>
      </form>
    </section>
  );
}
