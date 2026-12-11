// Christmas Day only (the visitor's own Dec 25; kill switch VITE_XMAS_FX=off): a light snowfall and one small welcome card.
// Decoration only. Nothing is stored except "already seen" on this device; lights, counters and map taps are untouched.
import { useEffect, useRef, useState } from 'react';
import { XMAS } from '../config';
import { track } from '../lib/analytics';
import { xmasPhase } from '../lib/christmas';
import { LS, isMobileWidth, reducedMotion } from '../lib/util';

export const useFestive = (key: 'festive' | 'snowy' = 'festive') => {
  const [on, setOn] = useState(false);   // false on the server and on the first client render, so hydration matches
  useEffect(() => { setOn(xmasPhase()[key]); const t = setInterval(() => setOn(xmasPhase()[key]), 5 * 60 * 1000); return () => clearInterval(t); }, [key]);
  return on;
};

/** Soft snow above the map, under every panel. Skipped for prefers-reduced-motion; fewer flakes on phones; paused when the tab is hidden. */
export function XmasSnow() {
  const on = useFestive('snowy'), cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!on || reducedMotion()) return;
    const c = cv.current!, g = c.getContext('2d')!;
    let w = 0, h = 0, raf = 0, last = 0;
    const N = isMobileWidth() ? 34 : 70;
    const flakes = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), r: .8 + Math.random() * 1.9, v: 14 + Math.random() * 26, p: Math.random() * 6.28, a: .3 + Math.random() * .5 }));
    const resize = () => { const d = Math.min(2, devicePixelRatio || 1); w = innerWidth; h = innerHeight; c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); };
    resize(); addEventListener('resize', resize);
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(.05, (t - (last || t)) / 1000); last = t;
      g.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += (f.v * dt) / h; f.p += dt * .9; if (f.y > 1.02) { f.y = -.02; f.x = Math.random(); }
        const x = f.x * w + Math.sin(f.p) * 14;
        g.fillStyle = `rgba(235,246,255,${f.a})`; g.beginPath(); g.arc(x, f.y * h, f.r, 0, 6.3); g.fill();
      }
    };
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
    document.addEventListener('visibilitychange', vis); vis();
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); document.removeEventListener('visibilitychange', vis); };
  }, [on]);
  if (!on) return null;
  return <canvas ref={cv} className="xsnow" aria-hidden="true" />;
};

const seenKey = () => `ml_xmas_welcome_${XMAS.year}` + (xmasPhase().sealed ? '' : '_open');   // the card comes back once when the Mailbag opens
/** One small card per device on Christmas Day. Not a modal: the map stays usable. */
export function XmasWelcome({ onWave, onWrite, hold }: { onWave(): void; onWrite(): void; hold?: boolean }) {
  const on = useFestive(), [open, setOpen] = useState(false);
  useEffect(() => {
    if (!on || hold || LS.get<boolean>(seenKey(), false)) return;   // waits while another one-time card (the concerts nudge) is on screen
    const t = setTimeout(() => { setOpen(true); track('xmas-welcome-shown'); }, 3500);
    return () => clearTimeout(t);
  }, [on, hold]);
  const close = () => { LS.set(seenKey(), true); setOpen(false); };
  if (!on || !open) return null;
  return (
    <aside className="xwelcome" role="region" aria-label="Merry Christmas from Millennium Lights">
      <button type="button" className="xw-x" aria-label="Close" onClick={close}>×</button>
      <b>Merry Christmas from Millennium Lights</b>
      {xmasPhase().sealed ? <p>Santa’s Backstreet Mailroom is open. Write a Christmas wish for the Boys, and come back on December 25th to open the Mailbag.</p>
        : <p>The Backstreet Christmas Mailbag is open. Read the wishes the BSB Army sent to the Boys from all over the world.</p>}
      <div className="xw-row">
        {xmasPhase().sealed
          ? <button type="button" className="primary" onClick={() => { track('xmas-welcome-write'); close(); onWrite(); }}>Write a Christmas wish</button>
          : <a className="primary" href={`/christmas/${XMAS.year}`} onClick={() => { track('xmas-welcome-mailbag'); close(); }}>Open the Mailbag</a>}
        <button type="button" className="ghost" onClick={() => { track('xmas-welcome-wave'); close(); onWave(); }}>Light up the world</button>
      </div>
    </aside>
  );
}
