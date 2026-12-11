import { countryName } from '../region';
import { lines } from '../Share';
import { cardTitle, longDate } from './copy';

export type CardFormat = 'post' | 'story';
export const SIZES: Record<CardFormat, [number, number]> = { post: [1080, 1350], story: [1080, 1920] };
export interface CardSpec {
  title: string;            // "29 years ago today."
  first: boolean;
  name: string | null;      // only when the fan chose to include it
  venue: string; place: string; date: string; tour: string | null;
  seed: string;
}
export interface CardInput { years: number; offset: number; first: boolean; show: { publicId: string; venue: string; city: string; country: string; localDate: string; tour: string | null } }
/** The name is included only when the person says so AND it is an approved display name. */
export function buildSpec(h: CardInput, who: { name: string; approved: boolean } | null, includeName: boolean): CardSpec {
  const s = h.show;
  return {
    title: cardTitle(h.years, h.offset), first: h.first,
    name: includeName && who?.approved && who.name.trim() ? who.name.trim() : null,
    venue: s.venue, place: [s.city, countryName(s.country)].filter(Boolean).join(', '), date: longDate(s.localDate), tour: s.tour, seed: s.publicId,
  };
}

const FONT = 'Manrope, system-ui, sans-serif';
const spaced = (c: CanvasRenderingContext2D, px: number) => { (c as any).letterSpacing = px + 'px'; };
function sparkles(c: CanvasRenderingContext2D, seed: string, w: number, h: number) {
  let x = 2166136261;
  for (const ch of seed) x = Math.imul(x ^ ch.charCodeAt(0), 16777619);
  const rnd = () => ((x = Math.imul(x ^ (x >>> 15), 2246822507) >>> 0) / 4294967296);
  for (let i = 0; i < Math.round((w * h) / 26000); i++) {
    const px = rnd() * w, py = rnd() * h, r = 1.2 + rnd() * 3, a = 0.1 + rnd() * 0.45, g = c.createRadialGradient(px, py, 0, px, py, r * 5);
    g.addColorStop(0, `rgba(190,226,255,${a})`); g.addColorStop(1, 'rgba(190,226,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(px, py, r * 5, 0, Math.PI * 2); c.fill();
  }
}
function stick(c: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  c.save(); c.translate(cx, cy); c.rotate(-0.35); c.shadowColor = 'rgba(98,188,255,.9)'; c.shadowBlur = 26 * s;
  c.fillStyle = '#62bcff'; c.beginPath(); (c as any).roundRect ? (c as any).roundRect(-7 * s, -34 * s, 14 * s, 50 * s, 7 * s) : c.rect(-7 * s, -34 * s, 14 * s, 50 * s); c.fill();
  c.shadowBlur = 0; c.fillStyle = '#dcebfa'; c.fillRect(-9 * s, 16 * s, 18 * s, 22 * s); c.restore();
}
/** The "first concert" sticker: a tilted gradient seal with a soft glow, drawn straight onto the card. */
function sticker(c: CanvasRenderingContext2D, cx: number, cy: number) {
  const w = 640, h = 92, r = h / 2;
  c.save(); c.translate(cx, cy); c.rotate(-0.045);
  const path = () => { c.beginPath(); (c as any).roundRect ? (c as any).roundRect(-w / 2, -h / 2, w, h, r) : c.rect(-w / 2, -h / 2, w, h); };
  c.shadowColor = 'rgba(98,188,255,.75)'; c.shadowBlur = 40;
  const g = c.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, '#a9defe'); g.addColorStop(0.5, '#62bcff'); g.addColorStop(1, '#3f8fdc');
  c.fillStyle = g; path(); c.fill(); c.shadowBlur = 0;
  const sheen = c.createLinearGradient(0, -h / 2, 0, h / 2); sheen.addColorStop(0, 'rgba(255,255,255,.42)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  c.fillStyle = sheen; path(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; c.setLineDash([2, 9]); c.lineCap = 'round';
  c.beginPath(); (c as any).roundRect ? (c as any).roundRect(-w / 2 + 9, -h / 2 + 9, w - 18, h - 18, r - 9) : c.rect(-w / 2 + 9, -h / 2 + 9, w - 18, h - 18); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#08213f'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 34px ${FONT}`; spaced(c, 5);
  c.fillText('★  MY FIRST CONCERT  ★', 2, 3); spaced(c, 0);
  c.restore(); c.textBaseline = 'alphabetic';
}
/** Draws one card. Pure drawing: no network, no storage. */
export function drawCard(c: CanvasRenderingContext2D, k: CardSpec, W: number, H: number) {
  const story = H > W * 1.5, top = story ? 270 : 96, bottom = story ? 380 : 96;
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.fillStyle = '#0b0e1c'; c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W / 2, H * 0.36, 30, W / 2, H * 0.36, W * 0.95);
  glow.addColorStop(0, k.first ? 'rgba(80,150,215,.62)' : 'rgba(46,112,170,.5)'); glow.addColorStop(0.55, 'rgba(22,56,100,.26)'); glow.addColorStop(1, 'rgba(11,14,28,0)');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  sparkles(c, k.seed, W, H);
  c.strokeStyle = k.first ? 'rgba(190,226,255,.6)' : 'rgba(159,211,255,.32)'; c.lineWidth = k.first ? 3 : 2;
  c.beginPath(); (c as any).roundRect ? (c as any).roundRect(44, 44, W - 88, H - 88, 40) : c.rect(44, 44, W - 88, H - 88); c.stroke();
  // header
  let y = top + 26;
  stick(c, W / 2, y - 14, 0.9);
  c.fillStyle = '#9fd3ff'; c.font = `600 26px ${FONT}`; spaced(c, 9); c.fillText('MILLENNIUM LIGHTS', W / 2, y + 58); spaced(c, 0);
  y += 96;
  // the headline is the picture
  c.fillStyle = '#ffffff'; let size = 132; const max = W - 150;
  do { c.font = `300 ${size}px ${FONT}`; size -= 4; } while (size > 64 && lines(c, k.title, max).length > 2);
  const tl = lines(c, k.title, max), step = size + 4 + 22;
  tl.forEach((row, i) => c.fillText(row, W / 2, y + 150 + i * step));
  y += 150 + tl.length * step;
  c.fillStyle = '#62bcff'; c.shadowColor = 'rgba(98,188,255,.65)'; c.shadowBlur = 36; c.font = `500 112px ${FONT}`;
  c.fillText('I Was There.', W / 2, y + 10); c.shadowBlur = 0; y += 70;
  if (k.name) { c.fillStyle = '#d7e9fb'; c.font = `500 40px ${FONT}`; c.fillText('— ' + k.name, W / 2, y + 28); y += 56; }
  // ticket tear line, then the facts
  if (k.first) sticker(c, W / 2, y + 92);
  if (k.first) y += 120;
  y += 36; c.strokeStyle = 'rgba(159,211,255,.4)'; c.lineWidth = 2; c.setLineDash([10, 12]); c.beginPath(); c.moveTo(110, y); c.lineTo(W - 110, y); c.stroke(); c.setLineDash([]);
  y += 28;
  const block = (text: string, font: string, color: string, gap: number, maxW = 880) => { c.fillStyle = color; c.font = font; const r = lines(c, text, maxW); r.forEach((row, i) => c.fillText(row, W / 2, y + 36 + i * (gap + 8))); y += r.length * (gap + 8) + 4; };
  block(k.venue, `600 52px ${FONT}`, '#f5faff', 52);
  block(k.place, `400 36px ${FONT}`, '#b5c9e2', 36);
  block(k.date, `500 36px ${FONT}`, '#d7e9fb', 36);
  if (k.tour) block(k.tour, `500 30px ${FONT}`, '#9fd3ff', 30);
  c.fillStyle = '#9fd3ff'; c.font = `500 28px ${FONT}`; spaced(c, 1); c.fillText('bsbarmy.com/i-was-there', W / 2, H - bottom + 20); spaced(c, 0);
}
export async function renderCard(k: CardSpec, format: CardFormat): Promise<Blob> {
  const [w, h] = SIZES[format], canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  await document.fonts?.ready;
  const c = canvas.getContext('2d');
  if (!c) throw Error('canvas');
  drawCard(c, k, w, h);
  return await new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(Error('blob'))), 'image/png'));
}
