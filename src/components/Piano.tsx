// Permanent Easter egg: Kevin's white grand piano. A tiny glowing piano and bench hide somewhere in the world,
// in a different city every day (UTC), the same place for everyone, so fans can trade clues. It only appears
// when you zoom right into the right city; tap it for a message.
//
// A separate drawing layer above the map, like Santa: nothing is fetched, stored or counted, and lights,
// counters, countries, milestones and map taps are untouched. It draws only while it's on screen; otherwise
// a cheap check a few times a second is all it costs. Settings and kill switch: PIANO in src/config.ts.
// Test (puts it where you are, without revealing today's city): bsbarmy.com/?piano=here, then zoom in.
import { useEffect, useRef, useState } from 'react';
import { BLUE, PIANO } from '../config';
import { track } from '../lib/analytics';
import type { ModeName } from '../lib/palette';
import { xmasPhase } from '../lib/christmas';
import { isMobileWidth, reducedMotion } from '../lib/util';

type Props = {
  mode: ModeName;
  project(lon: number, lat: number): [number, number] | null;
  center(): [number, number] | null;
  zoom(): number;
};

// ---------- where: one city a day, picked from the date ----------
const SPOTS: [number, number][] = [
  [-84.5, 38.04], [-81.38, 28.54], [-118.24, 34.05], [-115.14, 36.17], [-74, 40.71], [-79.38, 43.65], [-99.13, 19.43],
  [-103.35, 20.67], [-100.31, 25.67], [-74.07, 4.71], [-78.47, -.18], [-77.04, -12.05], [-70.65, -33.45], [-58.38, -34.6],
  [-46.63, -23.55], [-43.2, -22.91], [-84.09, 9.93], [-57.58, -25.28], [-.13, 51.5], [-3.7, 40.42], [2.17, 41.39],
  [2.35, 48.86], [4.9, 52.37], [13.4, 52.52], [12.5, 41.9], [18.07, 59.33], [21.01, 52.23], [24.75, 59.44], [-9.14, 38.72],
  [120.98, 14.6], [139.69, 35.69], [126.98, 37.57], [151.21, -33.87], [28.05, -26.2], [55.27, 25.2], [72.88, 19.08],
  [24.94, 60.17], [8.54, 47.37], [11.58, 48.14], [6.78, 51.23], [16.37, 48.21], [9.99, 53.55], [-87.63, 41.88], [-97.74, 30.27],
  [-68.15, -16.5], [-5.516, 57.28],
];
function mix(n: number) {   // small integer hash (deterministic, same on every device)
  let x = (n ^ 0x5bd1e995) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0; x = Math.imul(x ^ (x >>> 12), 0x297a2d39) >>> 0;
  return (x ^ (x >>> 15)) >>> 0;
}
export function pianoSpot(day = Math.floor(Date.now() / 86400e3)): [number, number] {
  const pick = (d: number) => mix(d) % SPOTS.length;
  const first = (d: number) => (pick(d) === pick(d - 1) ? (pick(d) + 1) % SPOTS.length : pick(d));
  let i = first(day); if (i === first(day - 1)) i = (i + 1) % SPOTS.length;   // never two days running
  const h = mix(day * 7 + 3), [lon, lat] = SPOTS[i];
  // a couple of kilometres off the centre, so it isn't sitting on the obvious spot
  return [lon + (((h & 0xffff) / 0xffff) - .5) * .06, lat + (((h >>> 16) / 0xffff) - .5) * .04];
}

// ---------- the piano, drawn once into a small image ----------
const PW = 150, PH = 92, K = 2;
export function pianoSprite(outline: boolean, festive = false) {   // exported for visual checks
  const c = document.createElement('canvas'); c.width = PW * K; c.height = PH * K;
  const g = c.getContext('2d')!; g.scale(K, K); g.translate(PW / 2 - 8, PH / 2 + 4);
  const shapes = () => {
    // lid, propped open, and its stick
    g.beginPath(); g.moveTo(-54, -9); g.lineTo(26, -9); g.lineTo(-30, -42); g.quadraticCurveTo(-50, -46, -56, -26); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-6, -9); g.lineTo(-17, -34); g.stroke();
    // music desk
    g.beginPath(); g.moveTo(18, -9); g.lineTo(24, -21); g.lineTo(29, -20); g.lineTo(25, -9); g.closePath(); g.fill();
    // case: rounded tail on the left, straight front at the keyboard
    g.beginPath(); g.moveTo(-50, -9); g.lineTo(30, -9); g.lineTo(30, 6); g.lineTo(-48, 6); g.quadraticCurveTo(-58, 6, -58, -1.5); g.quadraticCurveTo(-58, -9, -50, -9); g.fill();
    // keyboard
    g.beginPath(); g.moveTo(30, -4); g.lineTo(47, -4); g.lineTo(47, 3); g.lineTo(30, 3); g.closePath(); g.fill();
    // legs, slightly tapered, and the pedal lyre
    for (const x of [-46, 24]) { g.beginPath(); g.moveTo(x - 3, 6); g.lineTo(x + 3, 6); g.lineTo(x + 1.8, 32); g.lineTo(x - 1.8, 32); g.closePath(); g.fill(); }
    g.beginPath(); g.moveTo(6, 6); g.lineTo(5, 27); g.moveTo(10, 6); g.lineTo(11, 27); g.moveTo(3, 28); g.lineTo(13, 28); g.stroke();
    // bench
    g.beginPath(); g.moveTo(54, 4); g.lineTo(80, 4); g.quadraticCurveTo(82, 4, 82, 6); g.lineTo(82, 9); g.lineTo(52, 9); g.lineTo(52, 6); g.quadraticCurveTo(52, 4, 54, 4); g.fill();
    g.beginPath(); g.moveTo(55, 9); g.lineTo(56, 32); g.moveTo(79, 9); g.lineTo(78, 32); g.stroke();
  };
  const white = g.createLinearGradient(0, -46, 0, 32);
  white.addColorStop(0, '#FFFFFF'); white.addColorStop(1, '#D3DEEE');
  g.lineCap = 'round'; g.lineJoin = 'round'; g.fillStyle = white; g.strokeStyle = white; g.lineWidth = 1.8;
  if (outline) { g.shadowColor = 'rgba(10,20,44,.75)'; g.shadowBlur = 5; g.shadowOffsetY = 1; shapes(); g.shadowOffsetY = 0; }
  g.shadowColor = 'rgba(98,188,255,.9)'; g.shadowBlur = 10; shapes();
  g.shadowBlur = 0; shapes();
  // cut-outs: the gap between lid and case, the keys, and a hint of the case rim
  g.globalCompositeOperation = 'destination-out';
  g.lineWidth = 1.2; g.beginPath(); g.moveTo(-52, -9.5); g.lineTo(28, -9.5); g.stroke();
  g.lineWidth = .7; g.beginPath();
  for (let x = 32; x < 47; x += 2.4) { g.moveTo(x, -3.2); g.lineTo(x, 2.4); }
  g.stroke();
  g.lineWidth = .8; g.beginPath(); g.moveTo(-50, 2); g.lineTo(28, 2); g.stroke();
  g.globalCompositeOperation = 'source-over';
  // a few black keys, in Millennium navy
  g.fillStyle = 'rgba(20,32,62,.85)';
  for (const x of [33.2, 35.6, 40.4, 42.8, 45.2]) g.fillRect(x, -3.6, 1.2, 3.2);
  if (festive) {   // Christmas Day: a pine garland with tiny lights along the case, and a red bow on the lid
    g.lineWidth = 1.6; g.strokeStyle = '#2f8f5b'; g.shadowBlur = 0;
    g.beginPath(); g.moveTo(-54, 4.5); g.quadraticCurveTo(-26, 12, 0, 5); g.quadraticCurveTo(14, 1, 29, 5); g.stroke();
    const bulbs: [number, number, string][] = [[-46, 7.8, '#ff6b6b'], [-36, 9.6, '#ffd166'], [-26, 10.1, '#62bcff'], [-16, 9.5, '#ff6b6b'], [-6, 7.3, '#ffd166'], [4, 4.8, '#62bcff'], [14, 3.4, '#ff6b6b'], [23, 4.2, '#ffd166']];
    for (const [x, y, col] of bulbs) { g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 4; g.beginPath(); g.arc(x, y, 1.5, 0, 7); g.fill(); }
    g.shadowBlur = 0; g.fillStyle = '#e04b4b';
    g.beginPath(); g.moveTo(-30, -33); g.lineTo(-37, -38); g.lineTo(-37, -28); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-30, -33); g.lineTo(-23, -38); g.lineTo(-23, -28); g.closePath(); g.fill();
    g.beginPath(); g.arc(-30, -33, 2.2, 0, 7); g.fillStyle = '#ffd166'; g.fill();
  }
  return c;
}
function noteSprite(double: boolean) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  g.scale(2, 2); g.fillStyle = '#F2F8FF'; g.strokeStyle = '#F2F8FF'; g.lineWidth = 1.6; g.lineCap = 'round';
  g.shadowColor = BLUE; g.shadowBlur = 5;
  const head = (x: number, y: number) => { g.beginPath(); g.ellipse(x, y, 3.6, 2.6, -.4, 0, 7); g.fill(); };
  if (double) {
    head(9, 24); head(21, 21);
    g.beginPath(); g.moveTo(12.2, 23.5); g.lineTo(12.2, 8.5); g.lineTo(24.2, 5.5); g.lineTo(24.2, 20.5); g.stroke();
    g.lineWidth = 2.6; g.beginPath(); g.moveTo(12.2, 9); g.lineTo(24.2, 6); g.stroke();
  } else {
    head(12, 23);
    g.beginPath(); g.moveTo(15.2, 22.5); g.lineTo(15.2, 7); g.quadraticCurveTo(17, 11, 22, 12.5); g.quadraticCurveTo(24, 15, 21.5, 18.5); g.stroke();
  }
  return c;
}

type Note = { dx: number; age: number; life: number; size: number; double: boolean; sway: number; ph: number };

export function Piano({ mode, project, center, zoom }: Props) {
  const cv = useRef<HTMLCanvasElement>(null);
  const hit = useRef<HTMLButtonElement>(null);
  const at = useRef<[number, number] | null>(null);
  const live = useRef({ mode, project, center, zoom }); live.current = { mode, project, center, zoom };
  const [msg, setMsg] = useState<{ x: number; y: number } | null>(null);
  const [on, setOn] = useState(false);   // browser only: the pre-rendered pages never include it

  useEffect(() => { setOn(PIANO.enabled); }, []);
  useEffect(() => {
    if (!on) return;
    const test = new URLSearchParams(location.search).get('piano') === 'here';
    const reduced = reducedMotion();
    let spot: [number, number] | null = test ? null : pianoSpot(), day = Math.floor(Date.now() / 86400e3);
    let raf = 0, running = false, alpha = 0, last = 0, nextNote = 2, lastPos: [number, number] | null = null;
    const sprites: Record<string, HTMLCanvasElement> = {};
    let fest = false;   // Christmas Day decorations (the visitor's own Dec 25); re-checked in where()
    const sprite = (o: boolean) => (sprites['p' + o + fest] ||= pianoSprite(o, fest));
    const notes = { a: noteSprite(false), b: noteSprite(true) };
    const parts: Note[] = [];
    const c = cv.current!, g = c.getContext('2d')!;
    let dpr = 1;
    const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * dpr; c.height = innerHeight * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };

    // Is it worth drawing? Zoomed in enough, and today's spot on screen. Cheap: runs a few times a second.
    const where = (): [number, number] | null => {
      const L = live.current;
      fest = xmasPhase().festive;
      if (L.zoom() < PIANO.minZoom) return null;
      const today = Math.floor(Date.now() / 86400e3);
      if (!test && today !== day) { day = today; spot = pianoSpot(today); }   // moves at midnight UTC
      if (test && !spot) spot = L.center();
      return spot ? L.project(spot[0], spot[1]) : null;
    };
    const check = () => {
      if (document.hidden || running || !where()) return;
      {
        running = true; resize(); addEventListener('resize', resize); c.style.display = 'block';
        last = performance.now(); raf = requestAnimationFrame(step);
      }
    };
    const stop = () => {
      running = false; cancelAnimationFrame(raf); removeEventListener('resize', resize);
      g.clearRect(0, 0, innerWidth, innerHeight); c.style.display = 'none';
      if (hit.current) hit.current.style.display = 'none'; at.current = null; parts.length = 0;
    };
    function step(now: number) {
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      const here = where();
      alpha += ((here ? 1 : 0) - alpha) * Math.min(1, dt * 5);   // fades in and out
      if (!here && (alpha < .02 || document.hidden)) { stop(); return; }
      if (here) lastPos = here;
      const pos = lastPos!;
      g.clearRect(0, 0, innerWidth, innerHeight);
      const z = live.current.zoom();
      const scale = (isMobileWidth() ? 58 : 70) / PW * PIANO.size * Math.max(.85, Math.min(1.35, .85 + (z - PIANO.minZoom) * .12));
      const w = PW * scale, h = PH * scale, outline = live.current.mode === 'day' || live.current.mode === 'dawn';

      // soft blue-white glow underneath, breathing very slowly
      const glow = g.createRadialGradient(pos[0], pos[1], 0, pos[0], pos[1], w * .75);
      const k = reduced ? .22 : .2 + .06 * Math.sin(now / 900);
      glow.addColorStop(0, `rgba(170,215,255,${k * alpha})`); glow.addColorStop(1, 'rgba(98,188,255,0)');
      g.fillStyle = glow; g.fillRect(pos[0] - w, pos[1] - w, w * 2, w * 2);
      g.globalAlpha = PIANO.opacity * alpha;
      g.drawImage(sprite(outline), pos[0] - w / 2, pos[1] - h / 2, w, h);

      // now and then, a few notes drift up from the open lid
      if (!reduced) {
        nextNote -= dt;
        if (nextNote <= 0) {
          const n = 2 + Math.floor(Math.random() * 2);
          for (let i = 0; i < n; i++) parts.push({ dx: -10 + Math.random() * 24, age: -i * .45, life: 2.6 + Math.random(), size: 13 + Math.random() * 5,
            double: Math.random() < .4, sway: 4 + Math.random() * 5, ph: Math.random() * 6 });
          nextNote = 5 + Math.random() * 6;
        }
        for (let i = parts.length - 1; i >= 0; i--) {
          const s = parts[i]; s.age += dt;
          if (s.age >= s.life) { parts.splice(i, 1); continue; }
          if (s.age < 0) continue;
          const f = s.age / s.life, sz = s.size * scale * 1.6;
          g.globalAlpha = alpha * Math.min(1, s.age * 3) * (1 - f) * .95;
          g.drawImage(s.double ? notes.b : notes.a, pos[0] - w * .18 + s.dx * scale * 1.4 + Math.sin(s.age * 2.2 + s.ph) * s.sway - sz / 2,
            pos[1] - h * .45 - s.age * 16 - sz / 2, sz, sz);
        }
      }
      g.globalAlpha = 1;

      at.current = pos;
      const btn = hit.current;
      if (btn) { btn.style.display = 'block'; btn.style.width = w + 'px'; btn.style.height = h + 'px'; btn.style.transform = `translate(${pos[0] - w / 2}px, ${pos[1] - h / 2}px)`; }
      raf = requestAnimationFrame(step);
    }

    const timer = window.setInterval(check, 350);
    check();
    return () => { clearInterval(timer); stop(); };
  }, [on]);

  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 5000); return () => clearTimeout(t); }, [msg]);

  if (!on) return null;
  const tap = () => { const p = at.current || [innerWidth / 2, innerHeight / 2]; setMsg({ x: p[0], y: p[1] }); track('piano_tap'); };
  return (
    <>
      <canvas ref={cv} className="santa" aria-hidden="true" />
      <button ref={hit} type="button" className="santa-hit piano-hit" aria-label="A white grand piano: tap it" onClick={tap} tabIndex={-1} />
      {msg ? (
        <div className="santa-msg" role="status" style={{ left: Math.max(12, Math.min(innerWidth - 252, msg.x - 120)), top: Math.max(12, msg.y - 92) }}>
          <b>Reserved for Mr. Richardson.</b>
        </div>
      ) : null}
    </>
  );
}
