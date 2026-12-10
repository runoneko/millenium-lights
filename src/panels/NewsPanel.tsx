// "What's new": opened from its button (top left), never by itself. A small dot marks it until this device has
// seen the latest news (see NEWS in src/config.ts). To announce the next batch, change NEWS.id and the list below.
import { useApp } from '../AppContext';
import { SheetHead } from '../components/Sheet';
import { track } from '../lib/analytics';
import { xmasPhase } from '../lib/christmas';
import { XMAS } from '../config';
import type { NewsGrowth } from '../lib/news';
import { fmt } from '../lib/util';
import { SparkleIcon, RankIcon } from '../components/Icons';

export function NewsPanel({ growth }: { growth?: NewsGrowth | null }) {
  const { close, open } = useApp();
  const go = (what: string, fn: () => void) => () => { track('news-click', { what }); fn(); };
  const ph = xmasPhase();
  const mailroom = ph.mailroom && ph.sealed;   // before Dec 25: wishes are being collected
  const bagOpen = XMAS.enabled && !ph.sealed && ph.day <= `${XMAS.year + 1}-01-06`;   // from Dec 25 until Jan 6: the Mailbag, then the archive
  return (
    <>
      <SheetHead title="What’s new on Millennium Lights" onClose={close} />
      <div className="sh-b">
        <section className="news-growth" aria-labelledby="newsGrowthTitle">
          <h3 id="newsGrowthTitle">{growth?.since === 'visit' ? 'Since your last visit' : growth?.since === 'arrival' ? 'Since you arrived' : growth?.since === 'check' ? 'Since you last checked' : 'Your Millennium Lights'}</h3>
          {growth === undefined ? <p className="meta" role="status">Waiting for the latest map totals…</p> : growth && (growth.lights > 0 || growth.countries > 0) ? (
            <>
              <ul className="news-growth-list">
                {growth.lights > 0 ? <li><SparkleIcon /><b>+{fmt(growth.lights)}</b><span>{growth.lights === 1 ? 'more lightstick on the map' : 'more lightsticks on the map'}</span></li> : null}
                {growth.countries > 0 ? <li><RankIcon /><b>+{fmt(growth.countries)}</b><span>{growth.countries === 1 ? 'more country represented' : 'more countries represented'}</span></li> : null}
              </ul>
              <button className="link" onClick={go('growth-countries', () => open({ kind: 'countries', period: 'day' }))}>See where the lights are growing</button>
            </>
          ) : <p className="meta">{growth?.since === 'check' || growth?.since === 'visit' ? 'You’re all caught up with the map.' : 'Welcome! Come back another time to see how the map has grown.'}</p>}
        </section>
        <h3 className="news-updates-title">Project updates</h3>
        <ul className="news">
          {bagOpen ? (
            <li>
              <b>The Backstreet Christmas Mailbag is open! 🎄</b>
              <span>{ph.after ? 'Thank you for a wonderful Christmas. The wishes the BSB Army sent to the Boys stay here, in the Mailbag archive.' : 'Read the Christmas wishes the BSB Army sent to the Boys from all over the world, and send yours before the day ends.'}</span>
              <a className="link" href={`/christmas/${XMAS.year}`} onClick={() => track('news-click', { what: 'christmas-mailbag' })}>Open the Mailbag</a>
              {ph.mailroom ? <button className="link" onClick={go('christmas-mail', () => open({ kind: 'mail' }))}>Write a Christmas wish</button> : null}
            </li>
          ) : null}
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
