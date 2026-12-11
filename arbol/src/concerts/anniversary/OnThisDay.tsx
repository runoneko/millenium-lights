import { useMemo, useState } from 'react';
import { track } from '../../lib/analytics';
import type { Show } from '../domain';
import { countryName } from '../region';
import { showLink } from '../navigation';
import { monthDay } from './copy';
import { onThisDay, todayCivil } from './logic';
import { yearsText } from './copy';
import './anniversary.css';

// Reads the catalogue Browse has already loaded (and cached). No request of its own.
export function OnThisDay({ rows }: { rows: Show[] }) {
  const today = useMemo(() => todayCivil(), []);
  const hits = useMemo(() => onThisDay(rows, (s) => ({ id: s.publicId, date: s.localDate, time: s.localTime }), today), [rows, today]);
  const [all, setAll] = useState(false);
  if (!hits.length) return null;
  const list = all ? hits : hits.slice(0, 3);
  return <aside className="otd" aria-label="On this day">
    <h2>On this day</h2><p>Shows on {monthDay(today)} in years past.</p>
    <ul>{list.map(({ item: s, years }) => <li key={s.publicId}><a href={showLink(s.publicId, 'browse')} onClick={() => track('concert_on_this_day_click', { years })}><b>{yearsText(years)} ago</b><span>{s.venue} · {s.city}, {countryName(s.country)}</span></a></li>)}</ul>
    {hits.length > 3 && <button type="button" className="anniv-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${hits.length - 3} more`}</button>}
  </aside>;
}
