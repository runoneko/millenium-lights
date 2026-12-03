// "What's new": a one-time note for returning fans about the newest features. Shown once per device
// (see NEWS in src/config.ts and the effect in App.tsx). To announce the next batch, change NEWS.id and the list below.
import { useApp } from '../AppContext';
import { SheetHead } from '../components/Sheet';
import { track } from '../lib/analytics';

export function NewsPanel() {
  const { close, open } = useApp();
  const go = (what: string, fn: () => void) => () => { track('news-click', { what }); fn(); };
  return (
    <>
      <SheetHead title="What’s new on Millennium Lights" onClose={close} />
      <div className="sh-b">
        <ul className="news">
          <li>
            <b>Top Sharers</b>
            <span>Meet the fans behind the sparks! When someone lights their lightstick from your shared link, it counts for you. Taking part in the ranking is up to you.</span>
            <button className="link" onClick={go('sharers', () => open({ kind: 'sharers' }))}>See Top Sharers</button>
          </li>
          <li>
            <b>Because of you</b>
            <span>Open your own lightstick to see how many new lights your link has inspired around the world.</span>
            <button className="link" onClick={go('mine', () => open({ kind: 'find' }))}>Find my lightstick</button>
          </li>
          <li>
            <b>A hidden piano</b>
            <span>A little white grand piano is hiding somewhere in the world, in a different city every day. Zoom in close… you might just find it.</span>
          </li>
          <li>
            <b>FAQ</b>
            <span>Got questions? You’ll find answers in About.</span>
            <button className="link" onClick={go('faq', () => open({ kind: 'about' }))}>Open About</button>
          </li>
        </ul>
        <button className="primary" style={{ marginTop: 16 }} onClick={close}>Got it</button>
      </div>
    </>
  );
}
