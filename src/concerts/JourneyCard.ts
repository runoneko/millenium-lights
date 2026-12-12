import { lines } from './Share';
// "My BSB Journey" picture, drawn in the browser when the person taps Share: name + concert stats. Nothing is uploaded or stored.
// The profile link travels with the picture as text (a link cannot be clicked inside an image).
export interface JourneyStats { name: string; total: number; countries: number; tours: number }
const W = 1080, H = 1350, FONT = 'Manrope, system-ui, sans-serif';
const spaced = (c: CanvasRenderingContext2D, px: number) => { (c as unknown as { letterSpacing: string }).letterSpacing = px + 'px'; };
const round = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
function sparkles(c: CanvasRenderingContext2D, seed: string) {
  let x = 2166136261;
  for (const ch of seed) x = Math.imul(x ^ ch.charCodeAt(0), 16777619);
  const rnd = () => ((x = Math.imul(x ^ (x >>> 15), 2246822507) >>> 0) / 4294967296);
  for (let i = 0; i < 56; i++) {
    const px = rnd() * W, py = rnd() * H, r = 1.2 + rnd() * 3, a = 0.1 + rnd() * 0.4, g = c.createRadialGradient(px, py, 0, px, py, r * 5);
    g.addColorStop(0, `rgba(190,226,255,${a})`); g.addColorStop(1, 'rgba(190,226,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(px, py, r * 5, 0, Math.PI * 2); c.fill();
  }
}
export function drawJourney(c: CanvasRenderingContext2D, p: JourneyStats) {
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillStyle = '#0b0e1c'; c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W / 2, H * 0.3, 30, W / 2, H * 0.3, W * 0.95);
  glow.addColorStop(0, 'rgba(60,130,200,.55)'); glow.addColorStop(0.55, 'rgba(22,56,100,.26)'); glow.addColorStop(1, 'rgba(11,14,28,0)');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  sparkles(c, p.name);
  c.strokeStyle = 'rgba(159,211,255,.35)'; c.lineWidth = 2; round(c, 44, 44, W - 88, H - 88, 40); c.stroke();
  // lightstick
  c.save(); c.translate(W / 2, 190); c.rotate(-0.35); c.shadowColor = 'rgba(98,188,255,.9)'; c.shadowBlur = 24;
  c.fillStyle = '#62bcff'; round(c, -7, -34, 14, 50, 7); c.fill(); c.shadowBlur = 0; c.fillStyle = '#dcebfa'; c.fillRect(-9, 16, 18, 22); c.restore();
  c.fillStyle = '#9fd3ff'; c.font = `600 26px ${FONT}`; spaced(c, 9); c.fillText('MILLENNIUM LIGHTS', W / 2, 274); spaced(c, 0);
  c.fillStyle = '#d7e9fb'; c.font = `500 34px ${FONT}`; spaced(c, 7); c.fillText('MY BSB JOURNEY', W / 2, 352); spaced(c, 0);
  // the name is the picture
  c.fillStyle = '#ffffff'; let size = 150; const max = W - 170;
  do { c.font = `300 ${size}px ${FONT}`; size -= 6; } while (size > 70 && lines(c, p.name, max).length > 2);
  const rows = lines(c, p.name, max).slice(0, 2), step = size + 6 + 20;
  rows.forEach((row, i) => c.fillText(row, W / 2, 560 + i * step));
  const y0 = 560 + (rows.length - 1) * step;
  // stats
  const top = y0 + 110, h = 250;
  c.strokeStyle = 'rgba(159,211,255,.4)'; c.lineWidth = 2; round(c, 110, top, W - 220, h, 32); c.stroke();
  const cols: [number, string][] = [[p.total, p.total === 1 ? 'SHOW' : 'SHOWS'], [p.countries, p.countries === 1 ? 'COUNTRY' : 'COUNTRIES'], [p.tours, p.tours === 1 ? 'TOUR' : 'TOURS']], cw = (W - 220) / 3;
  cols.forEach(([n, label], i) => {
    const cx = 110 + cw * i + cw / 2;
    if (i) { c.beginPath(); c.moveTo(110 + cw * i, top + 40); c.lineTo(110 + cw * i, top + h - 40); c.stroke(); }
    c.fillStyle = '#62bcff'; c.shadowColor = 'rgba(98,188,255,.55)'; c.shadowBlur = 28; c.font = `400 112px ${FONT}`; c.fillText(String(n), cx, top + 142); c.shadowBlur = 0;
    c.fillStyle = '#b5c9e2'; c.font = `600 26px ${FONT}`; spaced(c, 4); c.fillText(label, cx, top + 200); spaced(c, 0);
  });
  c.fillStyle = '#9fd3ff'; c.font = `500 30px ${FONT}`; spaced(c, 1); c.fillText('My concert diary on Millennium Lights', W / 2, H - 130);
  c.fillStyle = '#d7e9fb'; c.font = `600 32px ${FONT}`; c.fillText('bsbarmy.com/i-was-there', W / 2, H - 80); spaced(c, 0);
}
export async function renderJourney(p: JourneyStats): Promise<Blob> {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  await document.fonts?.ready;
  const c = canvas.getContext('2d'); if (!c) throw Error('canvas');
  drawJourney(c, p);
  return await new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(Error('blob'))), 'image/png'));
}
