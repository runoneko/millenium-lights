// Top countries: where the Millennium Lights shine brightest, all time or in the last 24 hours,
// worked out from the published lights already on the map (no extra data is requested).
import { useEffect, useMemo, useRef, useState } from 'react';
import { CONFIG } from '../config';
import { useApp } from '../AppContext';
import { CopyLink } from '../components/CopyLink';
import { SheetHead } from '../components/Sheet';
import { track } from '../lib/analytics';
import { CENT, cname } from '../lib/countries';
import { makeCountriesImage, CountryRow } from '../lib/share';
import { LightPoint, Sharer, store } from '../lib/store';
import { copyText } from '../lib/toast';
import { fmt } from '../lib/util';

export type Period = 'all' | 'day';
export const flag = (c: string) => (/^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((ch) => 0x1f1a5 + ch.charCodeAt(0))) : '');

export function topCountries(lights: LightPoint[], period: Period, n = 10): { rows: CountryRow[]; total: number; countries: number } {
  const since = period === 'day' ? Date.now() - 24 * 3600e3 : 0;
  const m = new Map<string, number>(); let total = 0;
  for (const L of lights) if (L.at >= since) { m.set(L.country, (m.get(L.country) || 0) + 1); total++; }
  const rows = [...m.entries()].map(([c, k]) => ({ code: c, name: cname(c), count: k }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, n);
  return { rows, total, countries: m.size };
}

export function CountriesPanel({ period: p0 = 'all' }: { period?: Period }) {
  const { lights, close, open, map } = useApp();
  const [tab, setTab] = useState<'countries' | 'sharers'>('countries');
  const [period, setPeriod] = useState<Period>(p0);
  const { rows, total, countries } = useMemo(() => topCountries(lights, period), [lights, period]);
  const max = rows[0]?.count || 1;
  const go = (c: string) => { const ll = CENT[c]; if (!ll) return; close(); map.current?.flyTo(ll[0], ll[1], 3.2, false); };
  return (
    <>
      <SheetHead title="Where the Millennium Lights shine brightest" onClose={close} />
      <div className="sh-b">
        <div className="seg" role="tablist" aria-label="Ranking">
          <button role="tab" aria-selected={tab === 'countries'} onClick={() => setTab('countries')}>Top countries</button>
          <button role="tab" aria-selected={tab === 'sharers'} onClick={() => setTab('sharers')}>Top sharers</button>
        </div>
        {tab === 'sharers' ? <Sharers /> : (<>
        <div className="seg" role="radiogroup" aria-label="Period">
          <button role="radio" aria-checked={period === 'all'} onClick={() => setPeriod('all')}>All time</button>
          <button role="radio" aria-checked={period === 'day'} onClick={() => setPeriod('day')}>Last 24 hours</button>
        </div>
        {rows.length ? (
          <ol className="rank">
            {rows.map((r, i) => (
              <li key={r.code}>
                <button onClick={() => go(r.code)} aria-label={`${r.name}: ${fmt(r.count)} lightsticks. Show on the map.`}>
                  <span className="rk">{i + 1}</span>
                  <span className="fl" aria-hidden="true">{flag(r.code)}</span>
                  <span className="nm">{r.name}</span>
                  <span className="ct">{fmt(r.count)}</span>
                  <i className="rb" style={{ width: Math.max(3, (r.count / max) * 100) + '%' }} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
        ) : <p className="meta" style={{ margin: '16px 0' }}>No new lights in the last 24 hours yet.</p>}
        <p className="meta" style={{ margin: '4px 0 0' }}>{fmt(total)} lightsticks · {fmt(countries)} countries{period === 'day' ? ' in the last 24 hours' : ''}</p>
        <button className="primary" style={{ marginTop: 16 }} onClick={() => open({ kind: 'cshare', period })}>Share the ranking</button>
        <button className="link ms-share" onClick={() => open({ kind: 'form' })}>Add a light for your country</button>
        </>)}
      </div>
    </>
  );
}

/**
 * Top Sharers: the fans whose shared /light/<id> links inspired the most new lights (counted by the server:
 * published lights only, different devices, at most 5 per connection). Only fans who chose to take part are listed.
 * Loaded only when this tab is opened, from a 5-minute shared cache.
 */
function Sharers() {
  const { points, openLight, open } = useApp();
  const [rows, setRows] = useState<Sharer[] | null | 'error'>(null);
  useEffect(() => {
    let live = true;
    store.topSharers().then((r) => live && setRows(r)).catch(() => live && setRows('error'));
    return () => { live = false; };
  }, []);
  if (rows === null) return <p className="meta" style={{ margin: '16px 0' }}>Loading…</p>;
  if (rows === 'error') return <p className="meta" style={{ margin: '16px 0' }}>Top sharers aren’t available right now. Please try again later.</p>;
  const max = rows[0]?.count || 1;
  return (
    <>
      {rows.length ? (
        <ol className="rank">
          {rows.map((r, i) => {
            const L = r.id ? points.get(r.id) : undefined;
            const name = r.name || 'A BSB Army fan';
            const label = `${name}: inspired ${fmt(r.count)} new ${r.count === 1 ? 'light' : 'lights'}`;
            return (
              <li key={(r.id || r.country) + i}>
                <button onClick={L ? () => openLight(L) : undefined} aria-disabled={!L} aria-label={L ? label + '. Show this lightstick.' : label}
                  style={L ? undefined : { cursor: 'default' }}>
                  <span className="rk">{i + 1}</span>
                  <span className="fl" aria-hidden="true">{flag(r.country)}</span>
                  <span className="nm">{name}</span>
                  <span className="ct">{fmt(r.count)}</span>
                  <i className="rb" style={{ width: Math.max(3, (r.count / max) * 100) + '%' }} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      ) : <p className="meta" style={{ margin: '16px 0' }}>No one here yet. Share your lightstick, then choose “Take part in Top Sharers” on it.</p>}
      <p className="meta" style={{ margin: '4px 0 0' }}>New lights lit from fans’ shared links. Only fans who choose to take part appear here; updated every few minutes.</p>
      <button className="primary" style={{ marginTop: 16 }} onClick={() => open({ kind: 'find' })}>Share my lightstick</button>
    </>
  );
}

export function CountriesSharePanel({ period }: { period: Period }) {
  const { lights, close } = useApp();
  const [story, setStory] = useState(false);
  const [url, setUrl] = useState('');
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const link = CONFIG.SITE;
  const data = useMemo(() => topCountries(lights, period), [lights, period]);
  const text = 'Where the Millennium Lights shine brightest 💙🤍 Light your lightstick for your country!';
  useEffect(() => {
    let live = true; setUrl('');
    makeCountriesImage(data.rows, data.total, data.countries, period === 'day', story).then((c) => { if (live) { canvas.current = c; setUrl(c.toDataURL('image/png')); } });
    return () => { live = false; };
  }, [data, story, period]);
  const name = `millennium-lights-top-countries${period === 'day' ? '-24h' : ''}${story ? '-story' : ''}.png`;
  const share = async () => {
    try {
      const blob: Blob | null = canvas.current ? await new Promise((r) => canvas.current!.toBlob(r, 'image/png')) : null;
      const f = blob && new File([blob], name, { type: 'image/png' });
      if (f && navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], text, url: link });
      else if (navigator.share) await navigator.share({ title: 'Millennium Lights', text, url: link });
      else throw 0;
      track('shared', { what: 'ranking', how: 'share-sheet' });
    } catch (e: any) { if (!(e && e.name === 'AbortError')) { copyText(link); track('shared', { what: 'ranking', how: 'copy-link' }); } }
  };
  const save = () => { if (!url) return; const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); track('shared', { what: 'ranking', how: 'save-image' }); };
  return (
    <>
      <SheetHead title="Share the ranking" onClose={close} />
      <div className="sh-b">
        <div style={{ minHeight: 200, display: 'grid', placeItems: 'center' }}>
          {url ? <img className="shot" alt="Top countries of the BSB Army on Millennium Lights" src={url} /> : <span className="meta">Preparing your image…</span>}
        </div>
        <div className="seg" role="radiogroup" aria-label="Image format">
          <button role="radio" aria-checked={!story} onClick={() => setStory(false)}>Square</button>
          <button role="radio" aria-checked={story} onClick={() => setStory(true)}>Stories</button>
        </div>
        <button className="primary" onClick={share}>Share</button>
        <div className="acts" style={{ marginTop: 8 }}><button className="ghost" onClick={save} disabled={!url}>{story ? 'Save Stories image' : 'Save square image'}</button></div>
        <CopyLink link={link} label="Copy link" />
      </div>
    </>
  );
}
