import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { track } from '../../lib/analytics';
import { buildSpec, renderCard, type CardFormat, type CardInput } from './card';

// A card is drawn in the browser only when the dialog opens. Nothing is uploaded or stored.
const inApp = typeof navigator !== 'undefined' && /Instagram|FBAN|FBAV|FB_IAB/i.test(navigator.userAgent);
const FORMATS: [CardFormat, string, string][] = [['post', 'Post', '1080 × 1350'], ['story', 'Story', '1080 × 1920']];

export function ShareCard({ hit, who, onClose }: { hit: CardInput; who: { name: string; approved: boolean } | null; onClose: () => void }) {
  const [format, setFormat] = useState<CardFormat>('post'), [useName, setUseName] = useState(false);
  const [url, setUrl] = useState(''), [blob, setBlob] = useState<Blob | null>(null), [note, setNote] = useState(''), [failed, setFailed] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null), opener = useRef<Element | null>(null);
  useEffect(() => {
    opener.current = document.activeElement; closeRef.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); (opener.current as HTMLElement | null)?.focus?.(); };
  }, []);
  useEffect(() => {
    let alive = true, made = '';
    setFailed(false); setBlob(null);
    renderCard(buildSpec(hit, who, useName), format).then((b) => { if (!alive) return; made = URL.createObjectURL(b); setBlob(b); setUrl(made); }).catch(() => alive && setFailed(true));
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [format, useName]);
  const file = blob ? new File([blob], 'i-was-there.png', { type: 'image/png' }) : null;
  const canShare = !!file && !!navigator.canShare?.({ files: [file] });
  const data = { kind: hit.first ? 'first' : 'regular', format };
  const canName = !!who?.approved && !!who.name.trim();
  // Mounted on #diary (not inside the sheet) so it sits above the bottom navigation.
  return createPortal(<div className="anniv-dialog-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="anniv-dialog" role="dialog" aria-modal="true" aria-labelledby="anniv-dialog-title">
      <header><h2 id="anniv-dialog-title">Share your memory</h2><button ref={closeRef} type="button" className="anniv-x" aria-label="Close" onClick={onClose}>×</button></header>
      <div className="anniv-formats" role="group" aria-label="Card format">{FORMATS.map(([f, label, size]) => <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(f)}>{label}<small>{size}</small></button>)}</div>
      {canName && <label className="anniv-name"><input type="checkbox" checked={useName} onChange={(e) => setUseName(e.target.checked)} /> Add my name ({who!.name})</label>}
      <div className={'anniv-preview ' + format}>{url ? <img src={url} alt={`Memory card: ${hit.show.venue}, ${hit.show.city}`} /> : <span className="anniv-loading" role="status">{failed ? 'The image could not be made on this device.' : 'Preparing your card…'}</span>}</div>
      <div className="anniv-actions">
        {canShare && <button type="button" className="anniv-primary" onClick={async () => {
          try { await navigator.share({ files: [file!], url: 'https://bsbarmy.com/i-was-there' }); track('concert_anniversary_share', data); } catch (e) { if ((e as Error).name !== 'AbortError') setNote('Use Download image instead.'); }
        }}>Share</button>}
        {url && <a className={canShare ? 'anniv-secondary' : 'anniv-primary'} href={url} download={`i-was-there-${format}.png`} onClick={() => track('concert_anniversary_card_download', data)}>Download image</a>}
      </div>
      {url && (inApp || !canShare) && <p className="anniv-hint">{inApp ? 'In this browser, press and hold the image to save it.' : 'If the download does not start, press and hold the image to save it.'}</p>}
      <p role="status" className="anniv-note">{note}</p>
    </div>
  </div>, document.getElementById('diary') || document.body);
}
