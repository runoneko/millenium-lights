import { useEffect, useState } from 'react';
import { dateText, showPath, type Own } from './domain';
import { countryName } from './region';
import { track } from '../lib/analytics';
import { tourHue, whenText } from './tours';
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
const W = 1080, H = 1350, FONT = 'Manrope, system-ui, sans-serif';
const STATUS: Record<string, string> = { scheduled: 'Upcoming show', completed: 'Historical show', postponed: 'Postponed', cancelled: 'Cancelled', unconfirmed: 'Unconfirmed' };
const spaced = (c: CanvasRenderingContext2D, px: number) => { (c as unknown as { letterSpacing: string }).letterSpacing = px + 'px'; };
function rounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
}
function fit(c: CanvasRenderingContext2D, text: string, max: number) {
  if (c.measureText(text).width <= max) return text;
  let t = text; while (t.length > 1 && c.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}
/**
 * The share picture is the show page's ticket: same layout, same tour colour (tours.ts), with "<name> was there"
 * where the page says "I WAS THERE". Drawn in the browser only when the person opens "Share this show"; nothing is
 * generated on the server or uploaded. The link itself is shared as plain text.
 */
async function card(record: Own, name: string): Promise<Blob> {
  const { show } = record, going = record.intent === 'going';
  const hue = tourHue(show.tour), tour = `hsl(${hue} 85% 72%)`, tourSoft = `hsla(${hue}, 85%, 62%, .22)`;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  await document.fonts.ready;
  const c = canvas.getContext('2d');
  if (!c) throw Error();
  c.textBaseline = 'alphabetic';
  const BG = '#0b0e1c';
  c.fillStyle = BG; c.fillRect(0, 0, W, H);
  // measure first, so a long tour or venue name grows the ticket instead of crossing the tear line
  const X = 60, Y = 110, TW = W - 120, R = 44, top = Y + 170, cx = X + 450, cw = TW - 500;
  const hasArtist = !!(show.tour && show.artist && show.tour !== show.artist);
  c.font = `300 60px ${FONT}`; const tourRows = lines(c, show.tour || show.artist || '', cw).slice(0, 3);
  c.font = `600 34px ${FONT}`; const venueRows = lines(c, show.venue, cw - 60).slice(0, 2);
  const venueY = top + (hasArtist ? 160 : 120) + tourRows.length * 68 + 30;
  const tear = Math.max(Y + 640, venueY + (venueRows.length - 1) * 42 + 6 + 60), TH = tear - Y + 410;
  const body = c.createRadialGradient(X + TW * 0.9, Y - 40, 10, X + TW * 0.9, Y - 40, TW * 0.9);
  body.addColorStop(0, show.status === 'scheduled' ? tourSoft : 'rgba(255,255,255,.08)'); body.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = '#101a2e'; rounded(c, X, Y, TW, TH, R); c.fill();
  c.fillStyle = body; rounded(c, X, Y, TW, TH, R); c.fill();
  c.strokeStyle = 'rgba(146,169,207,.45)'; c.lineWidth = 2; rounded(c, X, Y, TW, TH, R); c.stroke();
  if (show.status === 'scheduled') { c.save(); c.strokeStyle = tour; c.shadowColor = tour; c.shadowBlur = 24; c.lineWidth = 3; c.beginPath(); c.moveTo(X + 120, Y + 1); c.lineTo(X + TW - 120, Y + 1); c.stroke(); c.restore(); }
  // top line: "<NAME> WAS THERE" where the page says I WAS THERE, status on the right
  c.textAlign = 'left'; c.fillStyle = '#d7e9fb';
  const tail = going ? ' IS GOING' : ' WAS THERE', who = name.toUpperCase();
  let size = 30, gap = 8; const room = TW - 420;
  for (;;) { c.font = `600 ${size}px ${FONT}`; spaced(c, gap); if (c.measureText(who + tail).width <= room || size <= 20) break; size -= 1; gap = Math.max(3, gap - 0.5); }
  const nameRoom = room - c.measureText(tail).width;   // only the name is ever shortened, never "was there"
  c.fillText(fit(c, who, nameRoom) + tail, X + 50, Y + 78);
  spaced(c, 0); c.textAlign = 'right'; c.fillStyle = '#cfe0f5'; c.font = `500 24px ${FONT}`;
  const status = STATUS[show.status] || ''; c.fillText(status, X + TW - 50, Y + 78);
  c.fillStyle = show.status === 'scheduled' ? tour : '#cfe0f5'; c.beginPath(); c.arc(X + TW - 62 - c.measureText(status).width, Y + 70, 5, 0, Math.PI * 2); c.fill();
  // date column
  const dx = X + 200;
  c.textAlign = 'center';
  c.fillStyle = '#cfe0f5'; c.font = `500 28px ${FONT}`; c.fillText(dateText(show.localDate, { weekday: 'long' }), dx, top);
  c.save(); c.shadowColor = tourSoft; c.shadowBlur = 60; c.fillStyle = '#ffffff'; c.font = `200 200px ${FONT}`; c.fillText(dateText(show.localDate, { day: '2-digit' }), dx, top + 200); c.restore();
  c.fillStyle = '#e8f2ff'; c.font = `400 46px ${FONT}`; c.fillText(dateText(show.localDate, { month: 'long' }), dx, top + 268);
  c.fillStyle = '#cfe0f5'; c.font = `500 30px ${FONT}`; spaced(c, 6); c.fillText(dateText(show.localDate, { year: 'numeric' }), dx, top + 318); spaced(c, 0);
  if (show.status === 'scheduled' || show.status === 'completed') {
    const when = whenText(show.localDate); c.font = `500 22px ${FONT}`; const pw = c.measureText(when).width + 40;
    c.strokeStyle = 'rgba(146,169,207,.45)'; c.lineWidth = 1.5; rounded(c, dx - pw / 2, top + 350, pw, 40, 20); c.stroke();
    c.fillStyle = '#bde4ff'; c.fillText(when, dx, top + 377);
  }
  // divider
  c.strokeStyle = 'rgba(146,169,207,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(X + 400, Y + 150); c.lineTo(X + 400, tear - 60); c.stroke();
  // tour, venue
  c.save(); c.fillStyle = tour; c.shadowColor = tour; c.shadowBlur = 18; rounded(c, cx, top + 20, 56, 5, 3); c.fill(); c.restore();
  c.textAlign = 'left'; let y = top + 90;
  if (hasArtist) { c.fillStyle = '#cfe0f5'; c.font = `600 24px ${FONT}`; spaced(c, 4); c.fillText(show.artist.toUpperCase(), cx, y); spaced(c, 0); y += 70; } else y += 30;
  c.fillStyle = '#ffffff'; c.font = `300 60px ${FONT}`;
  for (const row of tourRows) { c.fillText(row, cx, y); y += 68; }
  y = venueY;
  // pin
  c.save(); c.strokeStyle = '#99d7ff'; c.lineWidth = 2.4; c.translate(cx, y - 32); c.scale(1.6, 1.6);
  c.stroke(new Path2D('M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z')); c.restore();
  c.fillStyle = '#ffffff'; c.font = `600 34px ${FONT}`;
  const venue = venueRows; venue.forEach((row, i) => c.fillText(row, cx + 56, y + i * 42));
  c.fillStyle = '#cfe0f5'; c.font = `400 27px ${FONT}`; c.fillText(fit(c, show.city + ', ' + countryName(show.country), cw - 60), cx + 56, y + venue.length * 42 + 6);
  // tear line with notches
  c.strokeStyle = 'rgba(146,169,207,.45)'; c.lineWidth = 3; c.setLineDash([12, 12]); c.beginPath(); c.moveTo(X + 30, tear); c.lineTo(X + TW - 30, tear); c.stroke(); c.setLineDash([]);
  for (const nx of [X, X + TW]) { c.fillStyle = BG; c.beginPath(); c.arc(nx, tear, 22, 0, Math.PI * 2); c.fill(); c.strokeStyle = 'rgba(146,169,207,.45)'; c.lineWidth = 2; c.beginPath(); c.arc(nx, tear, 22, nx === X ? -Math.PI / 2 : Math.PI / 2, nx === X ? Math.PI / 2 : Math.PI * 1.5); c.stroke(); }
  // stamp in the tour colour (attended only)
  if (!going) {
    c.save(); c.translate(X + 230, tear + 120); c.rotate(-0.07);
    c.strokeStyle = tour; c.lineWidth = 3.5; rounded(c, -170, -62, 340, 124, 18); c.stroke();
    c.fillStyle = tour; c.textAlign = 'center'; c.font = `700 36px ${FONT}`; spaced(c, 9); c.fillText('I WAS THERE', 4, -6); spaced(c, 2);
    c.font = `500 20px ${FONT}`; c.fillText('This is part of my story', 0, 32); spaced(c, 0); c.restore();
  }
  c.textAlign = 'left'; c.fillStyle = '#e8f2ff'; c.font = `500 28px ${FONT}`; c.fillText(going ? 'Going' : 'My concert diary', X + 470, tear + 106);
  c.fillStyle = '#99d7ff'; c.font = `500 26px ${FONT}`; c.fillText('bsbarmy.com/i-was-there', X + 470, tear + 146);
  // barcode (deterministic per show)
  let h = 2166136261; for (const ch of show.publicId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296);
  c.fillStyle = 'rgba(207,224,245,.55)';
  for (let bx = X + 50; bx < X + TW - 50;) { const w = 2 + Math.floor(rnd() * 5); c.fillRect(bx, tear + 240, w, 74); bx += w + 3 + Math.floor(rnd() * 5); }
  c.fillStyle = 'rgba(207,224,245,.7)'; c.font = `500 20px ${FONT}`; spaced(c, 2); c.fillText('Fan diary. Not valid for admission', X + 50, tear + 362); spaced(c, 0);
  // site
  c.textAlign = 'center'; c.fillStyle = '#99d7ff'; c.font = `500 28px ${FONT}`; spaced(c, 1); c.fillText('bsbarmy.com', W / 2, H - 70); spaced(c, 0);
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
