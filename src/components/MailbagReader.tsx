// The Backstreet Christmas Mailbag, open (from the visitor's Dec 25). Wishes are fetched in the browser only after the
// database confirms the Mailbag is open; nothing is ever in the page's HTML. Text is always rendered as plain text.
import { useCallback, useEffect, useState } from 'react';
import { XMAS } from '../config';
import { track } from '../lib/analytics';
import { xmasDemo } from '../lib/christmas';
import { cname } from '../lib/countries';
import { shareCard } from '../lib/xmasCard';
import { Card, flag, getPage, getStats, getWish, reportWish, Stats, wishLink } from '../lib/mailbag';

function Postcard({ c, featured }: { c: Card; featured?: boolean }) {
  const [note, setNote] = useState('');
  async function share() {
    const url = wishLink(c.id), text = `A Christmas wish for the Boys from ${c.n}, ${c.c}`;
    track('xmail-share');
    try { if (navigator.share) { await navigator.share({ title: 'A Very Backstreet Christmas', text, url }); return; } } catch (e) { if ((e as Error)?.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); setNote('Link copied.'); } catch { setNote(url); }
  }
  async function saveCard() {
    track('xmail-card');
    try { setNote(await shareCard(c)); } catch (e) { if ((e as Error)?.name !== 'AbortError') setNote('Could not create the card.'); }
  }
  async function report() {
    if (!confirm('Report this wish to the elves for review?')) return;
    try { await reportWish(c.id); setNote('Thank you. The elves will take a look.'); } catch { setNote('Could not send the report. Please try again.'); }
  }
  return (
    <article className={'xr-card' + (featured ? ' xr-featured' : '')}>
      <div className="xr-stamp" aria-hidden="true"><span>{flag(c.cc)}</span><i>{c.cc}</i></div>
      <p className="xr-msg">{c.m}</p>
      <footer>
        <b>{c.n}</b>
        <span>{c.c}{c.c && c.cc ? ', ' : ''}{cname(c.cc)}{c.s ? ` · BSB fan since ${c.s}` : ''}</span>
      </footer>
      <div className="xr-actions">
        <button type="button" onClick={share}>Share link</button>
        <button type="button" onClick={saveCard}>Save as card</button>
        <button type="button" className="xr-quiet" onClick={report}>Report</button>
        {note ? <span role="status">{note}</span> : null}
      </div>
    </article>
  );
}

export function MailbagReader({ after }: { after: boolean }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState(false);
  const [country, setCountry] = useState('');
  const [items, setItems] = useState<Card[]>([]);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lucky, setLucky] = useState<Card | null>(null);
  const [linked, setLinked] = useState<{ item?: Card; missing?: boolean } | null>(null);
  const [sealed, setSealed] = useState(false);
  const PAGE = 24;

  useEffect(() => {
    getStats().then((s) => { if (s.sealed) setSealed(true); else setStats(s); }).catch(() => setError(true));
    const w = new URLSearchParams(location.search).get('w');
    if (w) getWish(w).then((r) => { if (!r.sealed) setLinked(r.missing ? { missing: true } : { item: r.item }); }).catch(() => {});
  }, []);

  const load = useCallback(async (reset: boolean, cc: string) => {
    setBusy(true); setError(false);
    try {
      const p = await getPage(cc, reset ? 0 : items.length, PAGE);
      if (p.sealed) { setSealed(true); return; }
      setItems((prev) => reset ? p.items : [...prev, ...p.items]);
      setDone(p.items.length < PAGE);
    } catch { setError(true); } finally { setBusy(false); }
  }, [items.length]);
  useEffect(() => { if (stats) load(true, country); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [stats, country]);

  async function surprise() {
    if (!stats) return;
    track('xmail-surprise');
    const total = country ? (stats.by.find(([c]) => c === country)?.[1] || 0) : stats.wishes;
    if (!total) return;
    setBusy(true);
    try {
      const p = await getPage(country, Math.floor(Math.random() * total), 1);
      if (p.items[0]) setLucky(p.items[0]);
    } catch { setError(true); } finally { setBusy(false); }
  }

  if (sealed) return null;
  const countries = stats ? [...stats.by].sort((a, b) => cname(a[0]).localeCompare(cname(b[0]))) : [];
  return (
    <section className="xr" aria-label="The Backstreet Christmas Mailbag">
      <div className="xr-head">
        <h2>{after ? 'The Backstreet Christmas Mailbag' : 'The Mailbag is open!'}</h2>
        {stats ? <p>{stats.wishes.toLocaleString('en-US')} {stats.wishes === 1 ? 'wish' : 'wishes'} from {stats.countries} {stats.countries === 1 ? 'country' : 'countries'}.{after ? ` The ${XMAS.year} archive.` : ''}</p> : <p>Unwrapping the Mailbag…</p>}
        {xmasDemo() ? <p className="xr-demo">Preview: these are sample letters, not real fans.</p> : null}
      </div>

      {linked?.item ? <><h3 className="xr-sub">A wish shared with you</h3><Postcard c={linked.item} featured /></> : null}
      {linked?.missing ? <p className="xr-empty">That wish is no longer available.</p> : null}

      {stats && stats.wishes > 0 ? (
        <>
          <div className="xr-tools">
            <label>
              <span>Country</span>
              <select value={country} onChange={(e) => { setCountry(e.target.value); setLucky(null); track('xmail-country'); }}>
                <option value="">All countries ({stats.wishes})</option>
                {countries.map(([cc, n]) => <option key={cc} value={cc}>{flag(cc)} {cname(cc)} ({n})</option>)}
              </select>
            </label>
            <button type="button" className="primary" onClick={surprise} disabled={busy}>Surprise me</button>
          </div>
          {lucky ? <div className="xr-lucky" aria-live="polite"><Postcard c={lucky} featured /><button type="button" className="xr-quiet" onClick={surprise}>Another one</button></div> : null}
          <h3 className="xr-sub">Browse the letters</h3>
          <div className="xr-grid">{items.map((c) => <Postcard key={c.id} c={c} />)}</div>
          {!done && items.length > 0 ? <button type="button" className="xr-more" disabled={busy} onClick={() => load(false, country)}>{busy ? 'Loading…' : 'Show more letters'}</button> : null}
          {done && !items.length ? <p className="xr-empty">No letters from this country yet.</p> : null}
        </>
      ) : stats ? <p className="xr-empty">The elves are still sorting the Mailbag. Please check back soon.</p> : null}
      {error ? <p className="xr-empty" role="alert">The elves dropped the Mailbag. Please try again in a moment.</p> : null}
    </section>
  );
}
