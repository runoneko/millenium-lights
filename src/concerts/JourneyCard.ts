import { lines } from './Share';
import { dateText } from './domain';
import { countryName } from './region';
// "My BSB Journey" picture, drawn in the browser when the person taps Share. It mirrors the public profile page:
// avatar, name, the three numbers and the favorite show. Nothing is uploaded or stored. The profile link travels
// with the picture as text (a link cannot be clicked inside an image).
export interface JourneyStats {
  name: string; total: number; countries: number; tours: number;
  favorite?: { venue: string; city: string; country: string; localDate: string } | null;
}
const W = 1080, H = 1350, FONT = 'Manrope, system-ui, sans-serif';
const spaced = (c: CanvasRenderingContext2D, px: number) => { (c as unknown as { letterSpacing: string }).letterSpacing = px + 'px'; };
const round = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
export function drawJourney(c: CanvasRenderingContext2D, p: JourneyStats) {
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillStyle = '#0a0d1a'; c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W / 2, 330, 20, W / 2, 330, 640);
  glow.addColorStop(0, 'rgba(46,112,170,.42)'); glow.addColorStop(1, 'rgba(10,13,26,0)');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  // header, like the page
  c.fillStyle = '#aab8cf'; c.font = `300 64px ${FONT}`; spaced(c, 6); c.fillText('I WAS THERE', W / 2, 140); spaced(c, 0);
  // avatar
  const ay = 330, ar = 108, ring = c.createRadialGradient(W / 2, ay, 10, W / 2, ay, ar);
  ring.addColorStop(0, 'rgba(60,130,200,.5)'); ring.addColorStop(1, 'rgba(14,26,48,.9)');
  c.save(); c.shadowColor = 'rgba(98,188,255,.45)'; c.shadowBlur = 36; c.fillStyle = ring; c.beginPath(); c.arc(W / 2, ay, ar, 0, Math.PI * 2); c.fill(); c.restore();
  c.strokeStyle = 'rgba(159,211,255,.55)'; c.lineWidth = 3; c.beginPath(); c.arc(W / 2, ay, ar, 0, Math.PI * 2); c.stroke();
  c.fillStyle = '#ffffff'; c.font = `300 118px ${FONT}`; c.fillText((Array.from(p.name)[0] || '').toUpperCase(), W / 2, ay + 42);
  // name + eyebrow
  c.fillStyle = '#ffffff'; let size = 124; const max = W - 160;
  do { c.font = `300 ${size}px ${FONT}`; size -= 6; } while (size > 64 && lines(c, p.name, max).length > 2);
  const rows = lines(c, p.name, max).slice(0, 2), step = size + 6 + 16;
  rows.forEach((row, i) => c.fillText(row, W / 2, 585 + i * step));
  let y = 585 + (rows.length - 1) * step + 62;
  c.fillStyle = '#8da2c0'; c.font = `500 28px ${FONT}`; spaced(c, 9); c.fillText('MY BSB CONCERTS', W / 2, y); spaced(c, 0);
  // the three numbers
  const top = y + 50, h = 230, left = 70, bw = W - 140, cw = bw / 3;
  c.strokeStyle = 'rgba(159,211,255,.35)'; c.lineWidth = 2; round(c, left, top, bw, h, 36); c.stroke();
  const cols: [number, string][] = [[p.total, 'SHARED SHOWS'], [p.countries, p.countries === 1 ? 'COUNTRY' : 'COUNTRIES'], [p.tours, p.tours === 1 ? 'TOUR' : 'TOURS']];
  cols.forEach(([n, label], i) => {
    const cx = left + cw * i + cw / 2;
    if (i) { c.beginPath(); c.moveTo(left + cw * i, top); c.lineTo(left + cw * i, top + h); c.stroke(); }
    c.fillStyle = '#ffffff'; c.font = `300 118px ${FONT}`; c.fillText(String(n), cx, top + 132);
    c.fillStyle = '#9fb2cf'; c.font = `500 25px ${FONT}`; spaced(c, 3); c.fillText(label, cx, top + 190); spaced(c, 0);
  });
  y = top + h;
  // favorite show
  const f = p.favorite;
  if (f) {
    const fy = y + 40, text = `${f.venue} · ${f.city}, ${countryName(f.country)} · ${dateText(f.localDate)}`;
    c.font = `500 36px ${FONT}`; const fl = lines(c, text, bw - 90).slice(0, 3), fh = 110 + fl.length * 48;
    c.strokeStyle = 'rgba(159,211,255,.35)'; round(c, left, fy, bw, fh, 36); c.stroke();
    c.textAlign = 'left'; c.fillStyle = '#8da2c0'; c.font = `500 24px ${FONT}`; spaced(c, 8); c.fillText('FAVORITE SHOW', left + 44, fy + 64); spaced(c, 0);
    c.fillStyle = '#f2f7ff'; c.font = `500 36px ${FONT}`; fl.forEach((row, i) => c.fillText(row, left + 44, fy + 118 + i * 48));
    c.textAlign = 'center';
  }
  c.fillStyle = '#8da2c0'; c.font = `400 28px ${FONT}`; c.fillText('My concert diary at', W / 2, H - 118);
  c.fillStyle = '#9fd3ff'; c.font = `500 34px ${FONT}`; spaced(c, 1); c.fillText('bsbarmy.com/i-was-there', W / 2, H - 66); spaced(c, 0);
}
export async function renderJourney(p: JourneyStats): Promise<Blob> {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  await document.fonts?.ready;
  const c = canvas.getContext('2d'); if (!c) throw Error('canvas');
  drawJourney(c, p);
  return await new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(Error('blob'))), 'image/png'));
}
