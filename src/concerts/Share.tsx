import { useEffect, useState } from 'react';
import { dateText, showPath, type Own } from './domain';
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
async function card(record: Own, name: string): Promise<Blob> {
  const { show } = record,
    canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  await document.fonts.ready;
  const c = canvas.getContext('2d');
  if (!c) throw Error();
  const g = c.createRadialGradient(870, 100, 10, 700, 400, 850);
  g.addColorStop(0, '#1d4367');
  g.addColorStop(1, '#0b0e1c');
  c.fillStyle = g;
  c.fillRect(0, 0, 1080, 1080);
  c.fillStyle = '#9fd3ff';
  c.font = '34px Manrope, sans-serif';
  c.fillText('Millennium Lights', 72, 100);
  let size = 66;
  const blocks = [
    name + (record.intent === 'going' ? ' is going' : ' was there'),
    dateText(show.localDate),
    show.city + ' · ' + show.venue,
    show.label || show.localTime || '',
  ];
  let parts: string[][];
  do {
    c.font = size + 'px Manrope, sans-serif';
    parts = blocks.map((b) => lines(c, b, 930));
    if (parts.flat().length * (size + 10) < 740) break;
    size -= 2;
  } while (size > 18);
  let y = 245;
  c.fillStyle = '#f5faff';
  for (const group of parts) {
    for (const line of group) {
      c.fillText(line, 72, y);
      y += size + 10;
    }
    y += 14;
  }
  c.font = '27px Manrope, sans-serif';
  c.fillStyle = '#9fd3ff';
  c.fillText('BSBarmy.com  ·  Independent fan project', 72, 1014);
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
    <section className="diary-box">
      <h3>Share preview</h3>
      <p>
        Sharing reveals your name and this show to the people you choose. Your public visibility setting stays
        separate.
      </p>
      {url && (
        <img
          className="diary-preview"
          src={url}
          alt={name + ' · ' + dateText(record.show.localDate) + ' · ' + record.show.venue}
        />
      )}
      {file && navigator.canShare?.({ files: [file] }) && (
        <button
          onClick={async () => {
            try {
              await navigator.share({ files: [file], url: link });
              track('concert-share-completed');
            } catch (e) {
              if (e.name !== 'AbortError') setMessage('Use the download or copy option.');
            }
          }}
        >
          Share image
        </button>
      )}
      {url && (
        <a download="millennium-lights.png" href={url}>
          Download PNG
        </a>
      )}
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setMessage('Link copied.');
          } catch {
            setMessage(link);
          }
        }}
      >
        Copy public show link
      </button>
      <p role="status">{message}</p>
    </section>
  );
}
