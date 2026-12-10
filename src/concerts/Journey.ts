import type { FanProfile } from './identity';
// "My Backstreet Boys Journey": a share image drawn locally from the data the public profile already shows.
const W = 1080, H = 1350;
export function drawJourney(p: FanProfile, canvas: HTMLCanvasElement) {
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d')!, font = 'Manrope, system-ui, sans-serif';
  const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#111B30'); bg.addColorStop(1, '#0B0E1C');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W / 2, 330, 10, W / 2, 330, 520); glow.addColorStop(0, 'rgba(98,188,255,.34)'); glow.addColorStop(1, 'rgba(98,188,255,0)');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  c.textAlign = 'center'; c.fillStyle = '#92A9CF'; c.font = `400 26px ${font}`;
  c.letterSpacing = '12px'; c.fillText('MILLENNIUM LIGHTS', W / 2, 120); c.letterSpacing = '0px';
  // lightstick
  c.strokeStyle = '#F5FAFF'; c.lineWidth = 6; c.shadowColor = '#62BCFF'; c.shadowBlur = 40; c.lineCap = 'round';
  c.beginPath(); c.roundRect(W / 2 - 34, 210, 68, 190, 34); c.stroke();
  c.beginPath(); c.moveTo(W / 2, 400); c.lineTo(W / 2, 470); c.moveTo(W / 2 - 40, 440); c.lineTo(W / 2 + 40, 440); c.stroke(); c.shadowBlur = 0;
  c.fillStyle = '#F0F3FA'; c.font = `300 84px ${font}`; c.fillText('My Backstreet Boys', W / 2, 640); c.fillText('Journey', W / 2, 735);
  let name = p.name; c.font = `400 44px ${font}`; while (c.measureText(name).width > W - 160 && name.length > 3) name = name.slice(0, -2);
  c.fillStyle = '#99d7ff'; c.fillText(name === p.name ? name : name + '…', W / 2, 820);
  const stats: [number, string][] = [[p.total, p.total === 1 ? 'show' : 'shows'], [p.countries, p.countries === 1 ? 'country' : 'countries'], [p.tours, p.tours === 1 ? 'tour' : 'tours'], [p.lights.length, p.lights.length === 1 ? 'light' : 'lights']];
  const shown = stats.filter(s => s[0] > 0); const step = (W - 200) / Math.max(shown.length, 1);
  shown.forEach(([n, l], i) => { const x = 100 + step * (i + .5); c.fillStyle = '#F0F3FA'; c.font = `300 96px ${font}`; c.fillText(String(n), x, 1000); c.fillStyle = '#92A9CF'; c.font = `400 28px ${font}`; c.fillText(l, x, 1048); });
  if (p.favorite) { c.fillStyle = '#B5C9E2'; c.font = `400 30px ${font}`; let t = `Favorite night: ${p.favorite.venue}, ${p.favorite.city} ${p.favorite.localDate.slice(0, 4)}`; while (c.measureText(t).width > W - 140 && t.length > 10) t = t.slice(0, -2); c.fillText(t, W / 2, 1160); }
  c.fillStyle = '#92A9CF'; c.font = `400 26px ${font}`; c.fillText('bsbarmy.com · I was there', W / 2, 1270);
}
export async function shareJourney(p: FanProfile): Promise<string> {
  const canvas = document.createElement('canvas'); drawJourney(p, canvas);
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/png'));
  if (!blob) throw Error('image');
  const file = new File([blob], 'my-backstreet-boys-journey.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'My Backstreet Boys Journey' }); return ''; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'Journey image saved.';
}
