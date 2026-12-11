import { useEffect, useState } from 'react';
import { dateText, showPath, type Own } from './domain';
import { countryName } from './region';
import { track } from '../lib/analytics';
export function lines(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, max: number) {
  const out: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    if (current && ctx.measureText(current + ' ' + word).width > max) {
      out.push(current);
      current = '';
    }
    for (const c of Array.from((current ? ' ' : '') + word)) {
      if (current && ctx.measureText(current + c).width > max) {
        out.push(current);
        current = '';
      }
      current += c;
    }
  }
  if (current) out.push(current);
  return out;
}
const W = 1080, H = 1080, FONT = 'Manrope, system-ui, sans-serif';
function sparkles(c: CanvasRenderingContext2D, seed: string) {
  // deterministic little lights, so the same show always gives the same picture
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296);
  for (let i = 0; i < 46; i++) {
    const x = rnd() * W, y = rnd() * H, r = 1.2 + rnd() * 3.2, a = 0.12 + rnd() * 0.5;
    const g = c.createRadialGradient(x, y, 0, x, y, r * 5);
    g.addColorStop(0, `rgba(190,226,255,${a})`);
    g.addColorStop(1, 'rgba(190,226,255,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r * 5, 0, Math.PI * 2); c.fill();
  }
}
function centered(c: CanvasRenderingContext2D, text: string, y: number, max: number, step: number) {
  const rows = lines(c, text, max);
  rows.forEach((row, i) => c.fillText(row, W / 2, y + i * step));
  return y + rows.length * step;
}
async function card(record: Own, name: string): Promise<Blob> {
  const { show } = record,
    canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  await document.fonts.ready;
  const c = canvas.getContext('2d');
  if (!c) throw Error();
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  // background: deep blue with a soft glow behind the date
  c.fillStyle = '#0b0e1c';
  c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(W / 2, 470, 20, W / 2, 470, 640);
  glow.addColorStop(0, 'rgba(46,112,170,.55)');
  glow.addColorStop(0.55, 'rgba(22,56,100,.28)');
  glow.addColorStop(1, 'rgba(11,14,28,0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, W, H);
  sparkles(c, show.publicId);
  // card frame
  c.strokeStyle = 'rgba(159,211,255,.35)';
  c.lineWidth = 2;
  c.beginPath(); c.roundRect(48, 48, W - 96, H - 96, 40); c.stroke();
  // header
  c.fillStyle = '#9fd3ff';
  c.font = `600 28px ${FONT}`;
  (c as any).letterSpacing = '10px';
  c.fillText('MILLENNIUM LIGHTS', W / 2, 132);
  (c as any).letterSpacing = '0px';
  // who and what
  c.fillStyle = '#f5faff';
  let size = 76;
  const who = name + (record.intent === 'going' ? ' is going' : ' was there');
  do { c.font = `500 ${size}px ${FONT}`; size -= 2; } while (size > 40 && lines(c, who, 880).length > 1);
  c.font = `500 ${size + 2}px ${FONT}`;
  let y = centered(c, who, 236, 880, size + 14);
  // date: the big number is the picture
  const [yy, mm, dd] = show.localDate.split('-').map(Number);
  const month = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(new Date(show.localDate + 'T12:00:00Z')).toUpperCase();
  const weekday = new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' }).format(new Date(show.localDate + 'T12:00:00Z')).toUpperCase();
  c.fillStyle = '#9fd3ff';
  c.font = `500 26px ${FONT}`;
  (c as any).letterSpacing = '8px';
  c.fillText(weekday, W / 2, y + 36);
  (c as any).letterSpacing = '0px';
  c.fillStyle = '#ffffff';
  c.font = `300 200px ${FONT}`;
  c.fillText(String(dd), W / 2, y + 218);
  c.fillStyle = '#d7e9fb';
  c.font = `500 40px ${FONT}`;
  (c as any).letterSpacing = '12px';
  c.fillText(`${month} ${yy}`, W / 2, y + 280);
  (c as any).letterSpacing = '0px';
  // ticket tear line
  const ty = y + 330;
  c.strokeStyle = 'rgba(159,211,255,.4)';
  c.setLineDash([10, 12]);
  c.beginPath(); c.moveTo(110, ty); c.lineTo(W - 110, ty); c.stroke();
  c.setLineDash([]);
  // venue, place, tour
  c.fillStyle = '#f5faff';
  c.font = `600 46px ${FONT}`;
  y = centered(c, show.venue, ty + 70, 880, 56);
  c.fillStyle = '#b5c9e2';
  c.font = `400 34px ${FONT}`;
  y = centered(c, [show.city, countryName(show.country)].filter(Boolean).join(', '), y + 4, 880, 44);
  if (show.tour) {
    c.fillStyle = '#9fd3ff';
    c.font = `500 28px ${FONT}`;
    centered(c, show.tour, y + 18, 880, 38);
  }
  // footer
  c.fillStyle = '#9fd3ff';
  c.font = `500 26px ${FONT}`;
  c.fillText('bsbarmy.com', W / 2, H - 92);
  return await new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(Error())), 'image/png'));
}
export function Share({ record, name }: { record: Own; name: string }) {
  const [blob, setBlob] = useState<Blob>(),
    [url, setUrl] = useState(''),
    [message, setMessage] = useState('');
  useEffect(() => {
    let alive = true,
      source = '';
    card(record, name)
      .then((b) => {
        if (alive) {
          source = URL.createObjectURL(b);
          setBlob(b);
          setUrl(source);
        }
      })
      .catch(() => setMessage('Image unavailable. You can still copy the show link.'));
    return () => {
      alive = false;
      if (source) URL.revokeObjectURL(source);
    };
  }, [record, name]);
  const link = 'https://bsbarmy.com' + showPath(record.show.publicId);
  const file = blob ? new File([blob], 'millennium-lights.png', { type: 'image/png' }) : null;
  return (
    <section className="diary-box share-box">
      <h3>Share this show</h3>
      <p>Sharing reveals your name and this show to the people you choose. Your public visibility setting stays separate.</p>
      {url ? (
        <img
          className="diary-preview"
          src={url}
          alt={name + ' · ' + dateText(record.show.localDate) + ' · ' + record.show.venue}
        />
      ) : <div className="diary-preview share-loading" aria-hidden="true" />}
      <div className="share-actions">
        {file && navigator.canShare?.({ files: [file] }) && (
          <button
            type="button"
            className="share-primary"
            onClick={async () => {
              try {
                await navigator.share({ files: [file], url: link });
                track('concert-share-completed');
              } catch (e) {
                if ((e as Error).name !== 'AbortError') setMessage('Use the download or copy option.');
              }
            }}
          >
            Share image
          </button>
        )}
        {url && (
          <a className={'share-btn' + (file && navigator.canShare?.({ files: [file] }) ? '' : ' share-primary')} download="millennium-lights.png" href={url}>
            Download image
          </a>
        )}
        <button
          type="button"
          className="share-btn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              setMessage('Link copied.');
            } catch {
              setMessage(link);
            }
          }}
        >
          Copy show link
        </button>
      </div>
      <p role="status" className="share-status">{message}</p>
    </section>
  );
}
