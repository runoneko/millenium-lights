// A Very Backstreet Christmas: a shareable image of one Mailbag wish (drawn in the browser, nothing is uploaded).
import { XMAS } from '../config';
import type { Card } from './mailbag';
import { cname } from './countries';

const W = 1080, H = 1350, F = 'Manrope, system-ui, sans-serif';
function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n+/)) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const t = line ? line + ' ' + word : word;
      if (g.measureText(t).width > max && line) { out.push(line); line = word; } else line = t;
    }
    out.push(line);
  }
  return out;
}
export function drawCard(card: Card, canvas: HTMLCanvasElement) {
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#13213C'); bg.addColorStop(1, '#0B0E1C'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 180, 10, W / 2, 180, 620); glow.addColorStop(0, 'rgba(98,188,255,.30)'); glow.addColorStop(1, 'rgba(98,188,255,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  // snow: fixed pseudo-random flakes so the same wish always gives the same card
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(235,246,255,${.15 + rnd() * .5})`; g.beginPath(); g.arc(rnd() * W, rnd() * H, .8 + rnd() * 2.4, 0, 6.3); g.fill(); }
  g.strokeStyle = 'rgba(153,215,255,.4)'; g.lineWidth = 3; g.beginPath(); g.roundRect(46, 46, W - 92, H - 92, 36); g.stroke();
  g.textAlign = 'center'; g.fillStyle = '#92A9CF'; g.font = `400 26px ${F}`; g.letterSpacing = '10px'; g.fillText('CHRISTMAS ' + XMAS.year, W / 2, 150); g.letterSpacing = '0px';
  g.fillStyle = '#F0F3FA'; g.font = `300 62px ${F}`; g.fillText('A Very Backstreet Christmas', W / 2, 235);
  g.fillStyle = '#99d7ff'; g.font = `400 30px ${F}`; g.fillText('A wish for the Boys', W / 2, 290);
  // message: biggest size that fits
  const msg = card.m.trim(), top = 360, bottom = 1090, max = W - 220;
  let size = 56, lines: string[] = [];
  for (; size >= 26; size -= 2) { g.font = `300 ${size}px ${F}`; lines = wrap(g, msg, max); if (lines.length * size * 1.4 <= bottom - top) break; }
  g.font = `300 ${size}px ${F}`; g.fillStyle = '#F0F3FA';
  const h = lines.length * size * 1.4; let y = top + (bottom - top - h) / 2 + size;
  for (const l of lines) { g.fillText(l, W / 2, y); y += size * 1.4; }
  g.strokeStyle = 'rgba(146,169,207,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2 - 60, 1120); g.lineTo(W / 2 + 60, 1120); g.stroke();
  let who = card.n; g.font = `500 40px ${F}`; while (g.measureText(who).width > W - 200 && who.length > 3) who = who.slice(0, -2);
  g.fillStyle = '#CFE8FF'; g.fillText(who === card.n ? who : who + '…', W / 2, 1180);
  let where = [card.c, cname(card.cc)].filter(Boolean).join(', ') + (card.s ? ` · BSB fan since ${card.s}` : '');
  g.font = `400 28px ${F}`; while (g.measureText(where).width > W - 200 && where.length > 6) where = where.slice(0, -2);
  g.fillStyle = '#92A9CF'; g.fillText(where, W / 2, 1228);
  g.font = `400 24px ${F}`; g.fillText('bsbarmy.com · Larger than life. Brighter together.', W / 2, 1290);
}
/** Shares the card as an image where the device allows it, otherwise downloads it. Returns a short note for the UI. */
export async function shareCard(card: Card): Promise<string> {
  const canvas = document.createElement('canvas'); drawCard(card, canvas);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('image');
  const file = new File([blob], 'backstreet-christmas-wish.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'A Very Backstreet Christmas' }); return ''; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'Card saved.';
}
