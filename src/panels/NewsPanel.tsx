// "What's new": opened from its button (top left), never by itself. A small dot marks it until this device has
// seen the latest news (see NEWS in src/config.ts). To announce the next batch, change NEWS.id and the list below.
import { useApp } from '../AppContext';
import { SheetHead } from '../components/Sheet';
import { track } from '../lib/analytics';
import { xmasPhase } from '../lib/christmas';

export function NewsPanel() {
  const { close, open } = useApp();
  const go = (what: string, fn: () => void) => () => { track('news-click', { what }); fn(); };
  const mailroom = xmasPhase().mailroom;   // the Christmas item only while the Mailroom is open (Dec 5–25)
  return (
    <>
      <SheetHead title="What’s new on Millennium Lights" onClose={close} />
      <div className="sh-b">
        <ul className="news">
          {mailroom ? (
            <li>
              <b>Millennium (Christmas) Lights 🎄</b>
              <span>A Very Backstreet Christmas is now live!</span>
              <span>Write a Christmas wish for the Boys in Santa’s Backstreet Mailroom and come back on December 25th to open the Christmas Mailbag.</span>
              <span>There’s more waiting for you on Christmas Day, but we’re keeping that under wraps for now. 🎁</span>
              <span>Have you spotted Santa yet?</span>
              <button className="link" onClick={go('christmas-mail', () => open({ kind: 'mail' }))}>Write a Christmas wish</button>
            </li>
          ) : null}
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
