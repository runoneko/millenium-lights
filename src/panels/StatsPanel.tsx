import { useState } from 'react';
import { CONFIG, GOAL } from '../config';
import { useApp } from '../AppContext';
import { SheetHead } from '../components/Sheet';
import { fmt } from '../lib/util';
import { cname, WORLD } from '../lib/countries';
import { flag } from './CountriesPanel';
import { track } from '../lib/analytics';
import { copyText } from '../lib/toast';

export function StatsPanel() {
  const { lights, local, close, open } = useApp();
  const n = lights.length, cs = new Set(lights.map((l) => l.country)).size, pct = (n / GOAL) * 100;
  const b = lights.filter((l) => l.color === 'blue').length;
  return (
    <>
      <SheetHead title="Five Boys. One World. A Million Lights." onClose={close} />
      <div className="sh-b">
        <div className="big">{fmt(n)}</div><div className="meta">lightsticks lit of a collective goal of {fmt(GOAL)}</div>
        <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={GOAL} aria-valuenow={n}><i style={{ width: Math.min(100, pct) + '%' }} /></div>
        <div className="meta">{pct < .01 && n ? '<0.01' : pct.toFixed(pct < 1 ? 2 : 1)}% of the way · {fmt(GOAL - Math.min(n, GOAL))} lights to go</div>
        <div className="row2 row2-split" style={{ marginTop: 18 }}>
          <div><div className="big" style={{ fontSize: 30 }}>{fmt(cs)}</div><div className="meta">countries represented</div></div>
          <div className="split-r"><div className="big" style={{ fontSize: 30 }}>{fmt(b)} · {fmt(n - b)}</div><div className="meta">Millennium blue · white</div></div>
        </div>
        <Mission lights={lights} />
        {local ? <p className="note" style={{ textAlign: 'left', marginTop: 16 }}>Preview mode: lights are saved on this device only.</p> : null}
        <button className="primary" style={{ marginTop: 20 }} onClick={() => open({ kind: 'form' })}>Light your lightstick</button>
      </div>
    </>
  );
}

/**
 * "Let's light up the world": how many of the world's 195 countries already have a light, and which are still
 * waiting. Worked out from the lights already on the map (no extra requests). Tapping a missing country shares
 * the site with a ready-made invitation for fans there.
 */
function Mission({ lights }: { lights: { country: string }[] }) {
  const [open, setOpen] = useState(false);
  const here = new Set(lights.map((l) => l.country));
  // Same number as "countries represented" (every place with a light counts), capped at the 195.
  const lit = Math.min(here.size, WORLD.size);
  const missing = [...WORLD].filter((c) => !here.has(c)).map((c) => ({ c, n: cname(c) })).sort((a, b) => a.n.localeCompare(b.n));
  const invite = async (c: string, n: string) => {
    track('missing-country-share', { country: c });
    const text = `Know a BSB fan in ${n}? Help them light up their country on Millennium Lights 💙`;
    try { if (navigator.share) { await navigator.share({ title: 'Millennium Lights', text, url: CONFIG.SITE }); return; } } catch { return; }
    copyText(text + ' ' + CONFIG.SITE);
  };
  return (
    <div className="mission">
      <div className="mission-eb">Let’s light up the world</div>
      <div className="big">{fmt(lit)} <span>/ {WORLD.size}</span></div>
      <div className="meta">Countries shining together</div>
      {missing.length ? (
        <>
          <p className="meta" style={{ margin: '8px 0 6px' }}>Somewhere, another BSB fan is waiting to be found.</p>
          <button className="link" aria-expanded={open} onClick={() => { setOpen(!open); if (!open) track('missing-countries-opened'); }}>
            {open ? 'Hide missing countries' : 'Explore missing countries'}
          </button>
          {open ? (
            <>
              <p className="meta" style={{ margin: '10px 0 8px' }}>Know a fan in one of these? Tap to invite them.</p>
              <ul className="missing">
                {missing.map((m) => (
                  <li key={m.c}><button onClick={() => invite(m.c, m.n)} aria-label={`Invite a fan in ${m.n}`}><span aria-hidden="true">{flag(m.c)}</span> {m.n}</button></li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : <p className="meta" style={{ margin: '8px 0 0' }}>Every country is shining. One planet. One fandom. 💙</p>}
    </div>
  );
}
