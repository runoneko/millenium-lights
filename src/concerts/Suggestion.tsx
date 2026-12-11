import { useEffect, useRef, useState } from 'react';
import { type Show, safeSource, validDate } from './domain';
import { endpoint, publicKey, configured } from './api';
import { mountTurnstile } from '../lib/turnstile';
import { track } from '../lib/analytics';
export function Suggestion({ show }: { show?: Show }) {
  const [open, setOpen] = useState(false),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState('');
  const [unknown, setUnknown] = useState(false),
    opened = useRef(0),
    widget = useRef<HTMLDivElement>(null);
  const previous = useRef({ payload: '', requestId: '' });
  const bot = useRef<Awaited<ReturnType<typeof mountTurnstile>>>(null);
  useEffect(() => {
    if (open) {
      opened.current = Date.now();
      mountTurnstile(widget.current).then((t) => {
        bot.current = t;
      });
    }
  }, [open]);
  const title = show ? 'Suggest a correction' : 'Suggest a missing show';
  if (!open) return <button onClick={() => setOpen(true)}>{title}</button>;
  if (sent) return <p role="status">Thank you. Your suggestion was sent for review.</p>;
  return (
    <form
      className="diary-box"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setErr('');
        const d = new FormData(e.currentTarget);
        const val = (k: string) => String(d.get(k) || '').trim();
        try {
          if (!configured()) throw Error('Contact is unavailable. Please try again later.');
          if (!unknown && !validDate(val('date'))) throw Error('Enter a valid local date.');
          if (val('url') && !safeSource(val('url'))) throw Error('Use an HTTPS evidence URL.');
          if (!val('url') && !val('details')) throw Error('Include a source link or a supporting detail.');
          const message = [
            title,
            show ? 'Performance ' + show.publicId + ' · ' + show.localDate + ' · ' + show.venue : '',
            'Local date ' + (unknown ? 'unknown' : val('date')),
            ...['city', 'country', 'venue', 'tour', 'url', 'details'].map((k) => k + ' — ' + val(k)),
          ]
            .filter(Boolean)
            .join('\n');
          const payload = JSON.stringify([val('name'), val('email'), message]);
          if (previous.current.payload !== payload)
            previous.current = { payload, requestId: crypto.randomUUID() };
          const res = await fetch(endpoint + '/functions/v1/contact', {
            method: 'POST',
            cache: 'no-store',
            headers: {
              apikey: publicKey,
              Authorization: 'Bearer ' + publicKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              name: val('name'),
              email: val('email'),
              message,
              requestId: previous.current.requestId,
              website: val('website'),
              elapsed: Date.now() - opened.current,
              turnstile: bot.current?.token() || '',
            }),
            signal: AbortSignal.timeout(12000),
          });
          if (!res.ok || !(await res.json()).ok)
            throw Error('Delivery could not be confirmed. Please check the form and try again later.');
          setSent(true);
          track('concert-suggestion-sent');
        } catch (e) {
          setErr(e.message);
          bot.current?.reset();
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>{title}</h3>
      <p>An editor reviews each suggestion before changing the catalog.</p>
      <label>
        Your name
        <input name="name" required maxLength={80} />
      </label>
      <label>
        Reply email
        <input name="email" type="email" required maxLength={254} />
      </label>
      <label>
        Performance date
        <input
          name="date"
          type="date"
          required={!unknown}
          disabled={unknown}
          defaultValue={show?.localDate}
        />
      </label>
      <label>
        <input type="checkbox" checked={unknown} onChange={(e) => setUnknown(e.target.checked)} /> Date
        unknown
      </label>
      {['city', 'country', 'venue', 'tour'].map((k) => (
        <label key={k}>
          {k[0].toUpperCase() + k.slice(1)}
          {k === 'tour' ? ' (optional)' : ''}
          <input name={k} required={k !== 'tour'} defaultValue={show?.[k] || ''} maxLength={160} />
        </label>
      ))}
      <label>
        Evidence URL
        <input type="url" name="url" maxLength={500} />
      </label>
      <label>
        Supporting detail
        <textarea name="details" maxLength={1000} />
      </label>
      <input className="diary-trap" name="website" tabIndex={-1} aria-hidden="true" autoComplete="off" />
      <div ref={widget} />
      <button disabled={busy}>Send suggestion</button>{' '}
      <button type="button" onClick={() => setOpen(false)}>
        Cancel
      </button>
      <p role="alert">{err}</p>
    </form>
  );
}
