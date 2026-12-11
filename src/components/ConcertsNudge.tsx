import { track } from '../lib/analytics';
// Shown once to a first-time visitor while the sky is at dusk: a gentle pointer to the concerts section.
export function ConcertsNudge({ onGo, onClose }: { onGo: () => void; onClose: () => void }) {
  return (
    <aside className="cnudge" role="dialog" aria-label="Concerts">
      <button className="cnudge-x" aria-label="Close" onClick={() => { track('concerts-nudge', { what: 'close' }); onClose(); }}>×</button>
      <b>I Was There · now in beta</b>
      <p>Find the nights you remember and the ones still to come. Keep your own concert diary.</p>
      <div className="cnudge-row">
        <a className="primary" href="/i-was-there" onClick={() => { track('concerts-nudge', { what: 'go' }); onGo(); }}>Explore concerts</a>
        <button className="ghost" onClick={() => { track('concerts-nudge', { what: 'later' }); onClose(); }}>Maybe later</button>
      </div>
    </aside>
  );
}
