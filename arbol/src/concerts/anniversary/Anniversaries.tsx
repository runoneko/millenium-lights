import { useEffect, useMemo, useState } from 'react';
import { track } from '../../lib/analytics';
import type { Diary, Own } from '../domain';
import { countryName } from '../region';
import { showLink } from '../navigation';
import { findAnniversaries, todayCivil, type Hit } from './logic';
import { firstLine, headline, inDays, longDate, yearsText } from './copy';
import { useAttended } from './useAttended';
import { readFirst, saveFirst } from './choice';
import { ShareCard } from './ShareCard';
import './anniversary.css';

const seen = new Set<string>();      // one analytics event per kind per page load, never per render
const once = (name: string, data: Record<string, string | number>) => { if (!seen.has(name)) { seen.add(name); track(name, data); } };
const pick = (o: Own) => ({ id: o.show.publicId, date: o.show.localDate, time: o.show.localTime });

export function Anniversaries({ actor, diary, group, page, version }: { actor: string; diary: Diary; group: string; page: number; version: number }) {
  const all = useAttended(actor, diary, group, page, version);
  const [open, setOpen] = useState<Hit<Own> | null>(null), [moreRecent, setMoreRecent] = useState(false), [moreNext, setMoreNext] = useState(false);
  const [firstId, setFirstId] = useState<string | null>(() => readFirst(actor)), [picking, setPicking] = useState(false);
  const found = useMemo(() => (all ? findAnniversaries(all.rows, pick, todayCivil(), { firstId }) : null), [all, firstId]);
  useEffect(() => {      // counts only: no names, ids, venues or dates ever leave the page
    if (!found) return;
    if (found.recent.length) once('concert_anniversary_view', { kind: found.recent.some((h) => h.first) ? 'first' : 'regular', count: Math.min(found.recent.length, 5) });
    if (found.upcoming.length) once('concert_upcoming_anniversaries_view', { count: Math.min(found.upcoming.length, 10) });
  }, [found]);
  if (!found || !all || !all.rows.length) return null;
  const { recent, upcoming } = found;
  const byDate = [...all.rows].sort((a, b) => a.show.localDate.localeCompare(b.show.localDate) || (a.show.localTime || '').localeCompare(b.show.localTime || '')), chosen = byDate.find((o) => o.show.publicId === firstId);
  const shownRecent = moreRecent ? recent : recent.slice(0, 2), shownNext = moreNext ? upcoming : upcoming.slice(0, 4);
  return <section className="anniv" aria-label="Concert anniversaries">
    {recent.length > 0 && <>
      <p className="anniv-kicker">Some nights stay with us forever.</p>
      {shownRecent.map((h, i) => { const s = h.item.show; return <article key={s.publicId + h.on.y} className={'anniv-card' + (h.first ? ' is-first' : '')}>
        {h.first && <span className="anniv-badge"><i aria-hidden="true">★</i>First concert</span>}
        <h3>{headline(h.years, h.offset, h.on)}</h3>
        {h.first && <p className="anniv-first">{firstLine(s.artist)}</p>}
        <p><b className="anniv-venue">{s.venue}</b> · {s.city}, {countryName(s.country)} · {longDate(s.localDate)}</p>
        <div className="anniv-row">
          <button type="button" className="anniv-share" onClick={() => setOpen(h)}>Share this memory</button>
          {s.available && <a className="anniv-link" href={showLink(s.publicId, 'my-shows')}>View show</a>}
        </div>
      </article>; })}
      {recent.length > 2 && <button type="button" className="anniv-more" onClick={() => setMoreRecent(!moreRecent)}>{moreRecent ? 'Show fewer' : `Show ${recent.length - 2} more`}</button>}
    </>}
    {upcoming.length > 0 && <div className="anniv-next">
      <h3>Coming up</h3><p>Your next memory is just around the corner.</p>
      <ul>{shownNext.map((h) => { const s = h.item.show; return <li key={s.publicId + h.on.y}><b>{inDays(h.offset)}</b><span>{yearsText(h.years)} since {s.venue}, {s.city}{h.first ? ' · ★ your first concert' : ''}</span></li>; })}</ul>
      {upcoming.length > 4 && <button type="button" className="anniv-more" onClick={() => setMoreNext(!moreNext)}>{moreNext ? 'Show fewer' : `Show all ${upcoming.length}`}</button>}
    </div>}
    <div className="anniv-pick">
      {!picking
        ? <button type="button" className="anniv-pick-btn" onClick={() => setPicking(true)}>{firstId && chosen ? `★ First concert: ${chosen.show.venue}, ${chosen.show.localDate.slice(0, 4)} · Change` : '★ Mark your first concert'}</button>
        : <label>Which night was your first concert?
          <select value={firstId ?? ''} onChange={(e) => { const v = e.target.value || null; setFirstId(v); saveFirst(actor, v); setPicking(false); }}>
            <option value="">Not marked</option>
            {byDate.map((o) => <option key={o.show.publicId} value={o.show.publicId}>{longDate(o.show.localDate)} · {o.show.venue}, {o.show.city}</option>)}
          </select>
          <small>Saved on this device only.</small>
        </label>}
    </div>
    {open && <ShareCard hit={{ years: open.years, offset: open.offset, first: open.first, show: open.item.show }} who={diary.profile} onClose={() => setOpen(null)} />}
  </section>;
}
