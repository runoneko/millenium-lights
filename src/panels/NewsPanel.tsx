// "What's new": opened from its button (top left), never by itself. A small dot marks it until this device has
// seen the latest news (see NEWS in src/config.ts). To announce the next batch, change NEWS.id and the list below.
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
            <b>In a World Like This</b>
            <span>Open your own lightstick to see how many new lights your link has inspired around the world.</span>
            <button className="link" onClick={go('mine', () => open({ kind: 'find' }))}>Find my lightstick</button>
          </li>
          <li>
            <b>Where in the world is Kevin’s piano?</b>
            <span>Have you seen it on the map? Help him find it before the next tour date.</span>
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
