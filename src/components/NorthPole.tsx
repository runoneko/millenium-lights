// A Very Backstreet Christmas: Santa's North Pole HQ, a tiny Christmas village hidden on the Arctic ice.
// Only on Christmas Day (the visitor's own Dec 25), only when you zoom in up there; tap it to visit the HQ.
// Like Santa and Kevin's piano it's a separate drawing layer: nothing is fetched or stored on a server, and
// lights, counts, countries, milestones, clusters and map taps are untouched. It isn't in search or menus.
// Settings and kill switches: XMAS in src/config.ts (VITE_XMAS_FX=off removes it with the other decorations).
import { useEffect, useRef, useState } from 'react';
import { XMAS } from '../config';
import { track } from '../lib/analytics';
import { previewDay, xmasPhase } from '../lib/christmas';
import { isMobileWidth, LS, reducedMotion } from '../lib/util';

type Props = {
  project(lon: number, lat: number): [number, number] | null;
  center(): [number, number] | null;
  zoom(): number;
  onOpen(): void;
};

// ---------- the village, drawn once into a small image (also used, larger, in the HQ panel) ----------
export const NW = 180, NH = 124;
export function northPoleSprite(k = 2) {
  const c = document.createElement('canvas'); c.width = NW * k; c.height = NH * k;
  const g = c.getContext('2d')!; g.scale(k, k);
  const rr = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const tri = (a: number[], b: number[], d: number[]) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill(); };
  const glowOn = (col: string, blur: number) => { g.shadowColor = col; g.shadowBlur = blur; };
  const glowOff = () => { g.shadowBlur = 0; };

  // snowy ground with a soft blue glow
  glowOn('rgba(98,188,255,.6)', 14);
  const snow = g.createLinearGradient(0, 92, 0, 124); snow.addColorStop(0, '#F6FAFF'); snow.addColorStop(1, '#CBDAEE');
  g.fillStyle = snow; g.beginPath(); g.ellipse(90, 106, 86, 16, 0, 0, 7); g.fill(); glowOff();
  // reindeer footprints across the snow
  g.fillStyle = 'rgba(120,150,195,.55)';
  for (let i = 0; i < 7; i++) { const x = 14 + i * 7, y = 113 - i * 1.6; g.beginPath(); g.ellipse(x, y, 1.3, .8, 0, 0, 7); g.ellipse(x + 2.2, y + 1.4, 1.3, .8, 0, 0, 7); g.fill(); }

  // trees
  for (const [x, y, s] of [[26, 102, 1], [168, 103, .85], [158, 106, .6]]) {
    g.fillStyle = '#1E3D66'; tri([x, y - 30 * s], [x - 11 * s, y], [x + 11 * s, y]);
    g.fillStyle = '#F5FAFF'; tri([x, y - 30 * s], [x - 5 * s, y - 18 * s], [x + 5 * s, y - 18 * s]);
    g.fillStyle = '#F5FAFF'; tri([x - 7 * s, y - 10 * s], [x - 11 * s, y], [x - 3 * s, y]);
    glowOn('#62BCFF', 4); g.fillStyle = '#9ED6FF';
    for (const [dx, dy] of [[-4, -12], [4, -16], [-2, -22], [6, -6]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, 1.1, 0, 7); g.fill(); }
    glowOff();
  }

  // side workshop
  g.fillStyle = '#23426F'; rr(122, 74, 36, 28, 1.5);
  g.fillStyle = '#F5FAFF'; tri([117, 77], [140, 57], [163, 77]);
  g.fillStyle = '#16305A'; g.fillRect(122, 76, 36, 2);
  glowOn('#FFC46B', 8); g.fillStyle = '#FFD58A'; rr(134, 83, 11, 9, 1); glowOff();
  g.strokeStyle = '#23426F'; g.lineWidth = .8; g.beginPath(); g.moveTo(139.5, 83); g.lineTo(139.5, 92); g.moveTo(134, 87.5); g.lineTo(145, 87.5); g.stroke();

  // chimney (behind the roof)
  g.fillStyle = '#16305A'; g.fillRect(101, 30, 9, 20);
  g.fillStyle = '#F5FAFF'; rr(99.5, 27, 12, 4, 2);
  // main workshop
  g.fillStyle = '#284A7A'; rr(50, 58, 72, 44, 2);
  g.fillStyle = 'rgba(255,255,255,.06)'; for (let y = 64; y < 100; y += 6) g.fillRect(50, y, 72, 1);
  g.fillStyle = '#F5FAFF'; tri([42, 62], [86, 26], [130, 62]);
  g.fillStyle = 'rgba(190,215,240,.9)'; tri([50, 62], [86, 33], [122, 62]);
  g.fillStyle = '#F5FAFF'; g.beginPath(); g.moveTo(42, 62); g.quadraticCurveTo(86, 70, 130, 62); g.lineTo(130, 64); g.quadraticCurveTo(86, 72, 42, 64); g.fill();
  // round attic window
  glowOn('#FFC46B', 8); g.fillStyle = '#FFD58A'; g.beginPath(); g.arc(86, 48, 5, 0, 7); g.fill(); glowOff();
  // windows, warm and glowing
  glowOn('#FFC46B', 10); g.fillStyle = '#FFD58A'; rr(57, 72, 13, 11, 1); rr(102, 72, 13, 11, 1); glowOff();
  g.strokeStyle = '#284A7A'; g.lineWidth = .9; g.beginPath();
  for (const x of [57, 102]) { g.moveTo(x + 6.5, 72); g.lineTo(x + 6.5, 83); g.moveTo(x, 77.5); g.lineTo(x + 13, 77.5); }
  g.stroke();
  g.fillStyle = '#F5FAFF'; g.fillRect(56, 83, 15, 2); g.fillRect(101, 83, 15, 2);   // snow on the sills
  // door with warm light around it, and a tiny wreath
  glowOn('#FFC46B', 6); g.fillStyle = '#FFE2A8'; rr(77, 79, 16, 23, 7); glowOff();
  g.fillStyle = '#122542'; rr(78.5, 80.5, 13, 21.5, 6);
  g.strokeStyle = '#9ED6FF'; g.lineWidth = 1.4; g.beginPath(); g.arc(85, 86, 3, 0, 7); g.stroke();

  // the string of blue and white lights along the roof
  const bulbs: [number, number][] = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12, x = 44 + t * 84; bulbs.push([x, 64.5 + Math.sin(t * Math.PI) * 3.5]); }
  g.strokeStyle = 'rgba(15,30,55,.6)'; g.lineWidth = .5; g.beginPath(); bulbs.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  bulbs.forEach(([x, y], i) => { glowOn(i % 2 ? '#FFFFFF' : '#62BCFF', 5); g.fillStyle = i % 2 ? '#F5FAFF' : '#7CC8FF'; g.beginPath(); g.arc(x, y + 1.2, 1.5, 0, 7); g.fill(); });
  glowOff();

  // a glowing Millennium lightstick by the door
  g.fillStyle = '#C9D6EA'; rr(97, 90, 3.4, 12, 1);
  glowOn('#62BCFF', 10); g.fillStyle = '#BFE2FF'; rr(96, 77, 5.4, 14, 2.5); glowOff();
  g.fillStyle = '#FFFFFF'; rr(97.4, 78.5, 1.4, 10, .7);

  // presents
  for (const [x, y, w, h, box, rib] of [[60, 96, 8, 7, '#F5FAFF', '#4FA8F0'], [67, 98, 7, 5, '#4FA8F0', '#F5FAFF'], [110, 97, 8, 6, '#BFE2FF', '#2C6FB5']] as const) {
    g.fillStyle = box; g.fillRect(x, y, w, h); g.fillStyle = rib; g.fillRect(x + w / 2 - .8, y, 1.6, h); g.fillRect(x, y + h / 2 - .7, w, 1.4);
    g.beginPath(); g.ellipse(x + w / 2 - 1.6, y - .8, 1.6, 1, -.5, 0, 7); g.ellipse(x + w / 2 + 1.6, y - .8, 1.6, 1, .5, 0, 7); g.fill();
  }

  // mailbox with the flag up, in front of the side workshop
  g.fillStyle = '#C9D6EA'; g.fillRect(133, 99, 2, 12);
  g.fillStyle = '#3F8FD8'; rr(127, 92, 14, 8, 3.5);
  g.fillStyle = '#F5FAFF'; rr(126.5, 90.6, 15, 3, 1.5);
  g.fillStyle = '#F5FAFF'; g.fillRect(141, 89, 1.2, 8); g.fillRect(142, 89, 4.5, 2.6);

  // sign: North Pole HQ
  g.fillStyle = '#9FB6D6'; g.fillRect(9, 104, 1.6, 10); g.fillRect(35, 104, 1.6, 10);
  g.fillStyle = '#F5FAFF'; rr(4, 95, 38, 11, 2);
  g.fillStyle = '#1C3A63'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 5.4; do { g.font = `700 ${fs}px Manrope, Inter, system-ui, sans-serif`; fs -= .2; } while (g.measureText('NORTH POLE HQ').width > 34 && fs > 3);
  g.fillText('NORTH POLE HQ', 23, 100.8);
  return c;
}

type Puff = { age: number; life: number; dx: number; r: number };

export function NorthPole({ project, center, zoom, onOpen }: Props) {
  const cv = useRef<HTMLCanvasElement>(null);
  const hit = useRef<HTMLButtonElement>(null);
  const live = useRef({ project, center, zoom }); live.current = { project, center, zoom };
  const [on, setOn] = useState(false);   // browser only, decided by the visitor's own date

  useEffect(() => {
    const check = () => setOn(xmasPhase().festive);
    check(); const t = setInterval(check, 5 * 60_000); return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!on) return;
    // preview builds only: ?xmas=2026-12-25&hq=here puts the village wherever you are looking
    const test = !!previewDay() && new URLSearchParams(location.search).get('hq') === 'here';
    let spot: [number, number] | null = test ? null : XMAS.northPole.at;
    const reduced = reducedMotion();
    let raf = 0, running = false, alpha = 0, last = 0, nextPuff = 0, lastPos: [number, number] | null = null;
    const puffs: Puff[] = [];
    let sprite: HTMLCanvasElement | null = null;
    const c = cv.current!, g = c.getContext('2d')!;
    let dpr = 1;
    const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * dpr; c.height = innerHeight * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const where = (): [number, number] | null => {
      const L = live.current;
      if (L.zoom() < XMAS.northPole.minZoom) return null;
      if (test && !spot) spot = L.center();
      return spot ? L.project(spot[0], spot[1]) : null;
    };
    const check = () => {
      if (document.hidden || running || !where()) return;
      running = true; sprite ||= northPoleSprite(2); resize(); addEventListener('resize', resize); c.style.display = 'block';
      last = performance.now(); raf = requestAnimationFrame(step);
    };
    const stop = () => {
      running = false; cancelAnimationFrame(raf); removeEventListener('resize', resize);
      g.clearRect(0, 0, innerWidth, innerHeight); c.style.display = 'none';
      if (hit.current) hit.current.style.display = 'none'; puffs.length = 0;
    };
    function step(now: number) {
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      const here = where();
      alpha += ((here ? 1 : 0) - alpha) * Math.min(1, dt * 5);
      if (!here && (alpha < .02 || document.hidden)) { stop(); return; }
      if (here) lastPos = here;
      const pos = lastPos!;
      g.clearRect(0, 0, innerWidth, innerHeight);
      const z = live.current.zoom();
      const scale = (isMobileWidth() ? 92 : 116) / NW * Math.max(.85, Math.min(1.5, .85 + (z - XMAS.northPole.minZoom) * .1));
      const w = NW * scale, h = NH * scale, x0 = pos[0] - w / 2, y0 = pos[1] - h * .72;

      const glow = g.createRadialGradient(pos[0], pos[1], 0, pos[0], pos[1], w * .7);
      glow.addColorStop(0, `rgba(170,215,255,${(reduced ? .2 : .18 + .05 * Math.sin(now / 1100)) * alpha})`); glow.addColorStop(1, 'rgba(98,188,255,0)');
      g.fillStyle = glow; g.fillRect(pos[0] - w, pos[1] - w, w * 2, w * 2);

      // chimney smoke, now and then
      if (!reduced) {
        nextPuff -= dt;
        if (nextPuff <= 0) { puffs.push({ age: 0, life: 3.2 + Math.random(), dx: Math.random() * 4 - 2, r: 2.2 + Math.random() * 1.4 }); nextPuff = puffs.length > 3 ? 2.6 : .9 + Math.random() * .8; }
        for (let i = puffs.length - 1; i >= 0; i--) {
          const p = puffs[i]; p.age += dt; if (p.age > p.life) { puffs.splice(i, 1); continue; }
          const f = p.age / p.life;
          g.globalAlpha = alpha * .5 * Math.min(1, p.age * 2) * (1 - f);
          g.fillStyle = '#E8F1FF';
          g.beginPath(); g.arc(x0 + (105.5 + p.dx + Math.sin(p.age * 1.4) * 3 + f * 8) * scale, y0 + (26 - p.age * 9) * scale, (p.r + f * 4) * scale, 0, 7); g.fill();
        }
      }
      g.globalAlpha = alpha;
      g.drawImage(sprite!, x0, y0, w, h);
      // a few sparkles in the snow
      if (!reduced) {
        for (let i = 0; i < 4; i++) {
          const t = now / 1000 + i * 1.7, k = Math.max(0, Math.sin(t * 1.3));
          if (k < .6) continue;
          g.globalAlpha = alpha * (k - .6) * 2.2; g.fillStyle = '#FFFFFF';
          const sx = x0 + [24, 72, 128, 150][i] * scale, sy = y0 + [108, 112, 110, 100][i] * scale, s = 1.6 * scale * k;
          g.fillRect(sx - s * 1.6, sy - .4, s * 3.2, .8); g.fillRect(sx - .4, sy - s * 1.6, .8, s * 3.2);
        }
      }
      g.globalAlpha = 1;
      const btn = hit.current;
      if (btn) { btn.style.display = 'block'; btn.style.width = w * .9 + 'px'; btn.style.height = h * .8 + 'px'; btn.style.transform = `translate(${x0 + w * .05}px, ${y0 + h * .15}px)`; }
      raf = requestAnimationFrame(step);
    }
    const timer = window.setInterval(check, 400);
    check();
    return () => { clearInterval(timer); stop(); };
  }, [on]);

  if (!on) return null;
  const tap = () => {
    const first = !LS.get<boolean>('ml_hq_2026', false);
    LS.set('ml_hq_2026', true);
    track('northpole_found', { first: first ? 1 : 0 });
    onOpen();
  };
  return (
    <>
      <canvas ref={cv} className="santa" aria-hidden="true" />
      <button ref={hit} type="button" className="santa-hit hq-hit" aria-label="A tiny snowy workshop: tap it" onClick={tap} tabIndex={-1} />
    </>
  );
}
