import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { mountTurnstile } from '../lib/turnstile';
import { diagnostics, safeRoute, section, sendReport } from '../lib/report';
import { CATALOGUE, FOR, LABEL, type Preset } from './options';
import './report.css';

const MAX = 2 * 1024 * 1024;
const ERR: Record<string, string> = {
  rate: 'Too many reports from this connection. Please try again in an hour.', spam: 'We could not confirm you are not a bot. Please try again.',
  filetype: 'Screenshots must be PNG, JPEG or WebP images.', size: 'The screenshot is too large (2 MB maximum).',
  email: 'Please check your email address, or leave it empty.', url: 'The source link must start with http:// or https://.',
  invalid: 'Please choose a category and write at least a few words.',
  date: 'Enter the concert date, or tick “Date unknown”.', place: 'Please add at least the city or the venue.',
  network: 'We couldn’t reach our server, so your report was not sent. Check your connection and try again — your text is still here.',
};
const DIAG_LABEL: Record<string, string> = { page: 'Page', section: 'Section', version: 'Version', browser: 'Browser', os: 'System', device: 'Device', viewport: 'Screen', language: 'Language', timezone: 'Time zone', time: 'Time' };

export default function ReportIssue({ preset, onClose, getToken }: { preset?: Preset; onClose: () => void; getToken?: () => Promise<string | null | undefined> }) {
  const dlg = useRef<HTMLDialogElement>(null), bot = useRef<Awaited<ReturnType<typeof mountTurnstile>>>(null), widget = useRef<HTMLDivElement>(null);
  const opened = useRef(Date.now()), requestId = useRef(crypto.randomUUID());
  const options = FOR[preset?.entity ?? 'global'];
  const [category, setCategory] = useState(preset?.category && options.includes(preset.category) ? preset.category : options.length === 1 ? options[0] : '');
  const [state, setState] = useState<{ busy?: boolean; error?: string; done?: string; noFile?: boolean }>({});
  const [unknownDate, setUnknownDate] = useState(false);
  const dateRef = useRef<HTMLInputElement>(null);
  const missing = category === 'missing_concert';
  const diag = useMemo(diagnostics, []);
  const catalogue = CATALOGUE.has(category) || !!preset?.entity;

  useEffect(() => {
    const d = dlg.current; d?.showModal();
    mountTurnstile(widget.current).then((t) => { bot.current = t; });
    return () => { bot.current?.dispose(); };
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state.busy) return;
    const f = new FormData(e.currentTarget);
    if (missing) {
      // <input type=date> always gives YYYY-MM-DD, whatever the phone's language. Unknown = no date sent at all.
      const date = String(f.get('date') ?? '');
      if (unknownDate) f.delete('date'); else if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setState({ error: ERR.date });
      if (!String(f.get('city') ?? '').trim() && !String(f.get('venue') ?? '').trim()) return setState({ error: ERR.place });
    }
    const file = f.get('screenshot');
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX) return setState({ error: ERR.size });
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return setState({ error: ERR.filetype });
    } else f.delete('screenshot');
    const body = new FormData();
    for (const [k, v] of f) body.append(k, v);
    body.set('requestId', requestId.current);
    body.set('elapsed', String(Date.now() - opened.current));
    body.set('route', safeRoute());
    body.set('section', section());
    body.set('diagnostics', JSON.stringify(diag));
    body.set('turnstile', bot.current?.token() ?? '');
    if (preset?.entity) { body.set('entityType', preset.entity); if (preset.id) body.set('entityId', preset.id); }
    setState({ busy: true });
    const token = getToken ? await getToken().catch(() => null) : null;
    const r = await sendReport(body, token);
    if (r.ok) return setState({ done: r.reference, noFile: f.has('screenshot') && !r.attached });
    bot.current?.reset();
    setState({ error: ERR[(r as { error: string }).error] ?? 'Something went wrong on our side and your report was not sent. Please try again in a moment — your text is still here.' });
  }

  const title = preset?.entity === 'catalogue' ? 'Report a missing concert' : preset?.entity ? `Report a problem${preset.name ? ' · ' + preset.name : ''}` : 'Report an issue';
  return createPortal(<dialog ref={dlg} className="rpt" aria-labelledby="rpt-title" onClose={onClose}
    onClick={(e) => { if (e.target === e.currentTarget) dlg.current?.close(); }}>
    <div className="rpt-head"><h2 id="rpt-title">{title}</h2><button type="button" className="rpt-x" aria-label="Close" onClick={() => dlg.current?.close()}>×</button></div>
    {state.done ? <div className="rpt-body" role="status">
      <p className="rpt-ok">{catalogue ? 'Thank you! Your suggestion has been received and will be reviewed by our team.' : 'Thank you for helping us make Millennium Lights better. We’ve received your report.'}</p>
      <p>Reference: <strong>{state.done}</strong></p>
      {state.noFile && <p className="rpt-note">Your screenshot could not be saved, but the report was.</p>}
      <button type="button" className="rpt-primary" onClick={() => dlg.current?.close()}>Done</button>
    </div> : <form className="rpt-body" onSubmit={submit} noValidate>
      {options.length > 1 && <label>What kind of problem?
        <select name="category" required value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="" disabled>Choose…</option>
          {options.map((c) => <option key={c} value={c}>{LABEL[c]}</option>)}
        </select></label>}
      {options.length === 1 && <input type="hidden" name="category" value={category} />}
      {missing && <fieldset className="rpt-when">
        <label>Concert date<input ref={dateRef} name="date" type="date" min="1990-01-01" max="2100-12-31" required={!unknownDate} disabled={unknownDate} /></label>
        <label className="rpt-check"><input type="checkbox" name="dateUnknown" checked={unknownDate}
          onChange={(e) => { setUnknownDate(e.target.checked); if (e.target.checked && dateRef.current) dateRef.current.value = ''; }} /> Date unknown</label>
      </fieldset>}
      {missing && ['city', 'country', 'venue', 'tour'].map((k) => <label key={k}>{k[0].toUpperCase() + k.slice(1)}{k === 'tour' ? ' (optional)' : ''}<input name={k} maxLength={120} autoComplete="off" /></label>)}
      {catalogue && !missing && <label>Suggested correction<input name="correction" maxLength={1000} autoComplete="off" /></label>}
      <label>{catalogue ? 'Explanation' : 'What happened?'}
        <textarea name="description" required minLength={5} maxLength={2000} rows={4} /></label>
      {catalogue && <label>Source link (optional)<input name="sourceUrl" type="url" inputMode="url" maxLength={500} placeholder="https://" /></label>}
      <label>Email (optional, only if you want a reply)<input name="email" type="email" autoComplete="email" maxLength={254} /></label>
      <label>Screenshot (optional, PNG, JPEG or WebP, up to 2 MB)<input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" /></label>
      <details className="rpt-diag"><summary>Technical details included with your report</summary>
        <dl>{Object.entries(DIAG_LABEL).map(([k, l]) => diag[k as keyof typeof diag] ? <div key={k}><dt>{l}</dt><dd>{String(diag[k as keyof typeof diag])}</dd></div> : null)}
          {diag.errors.length > 0 && <div><dt>Recent errors</dt><dd>{diag.errors.join(' · ')}</dd></div>}
          {preset?.entity && <div><dt>About</dt><dd>{preset.entity}{preset.id ? ' ' + preset.id : ''}</dd></div>}</dl>
        <p>No passwords, cookies, sign-in tokens or private messages are sent. See our <a href="/privacy">Privacy Policy</a>.</p>
      </details>
      <input name="website" tabIndex={-1} autoComplete="off" className="rpt-hp" aria-hidden="true" />
      <div ref={widget} />
      {state.error && <p className="rpt-err" role="alert">{state.error}</p>}
      <button type="submit" className="rpt-primary" disabled={state.busy || !category}>{state.busy ? 'Sending…' : 'Send report'}</button>
    </form>}
  </dialog>, document.body);
}
