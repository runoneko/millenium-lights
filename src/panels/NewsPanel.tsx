// "What's new": opened from its button (top left), never by itself. A small dot marks it until this device has seen
// the latest news (see NEWS in src/config.ts). To announce the next batch, change NEWS.id and the list below.
import { DIARY, XMAS } from '../config';
import { useApp } from '../AppContext';
import { SheetHead } from '../components/Sheet';
import { track } from '../lib/analytics';
import { xmasPhase } from '../lib/christmas';
import type { NewsGrowth } from '../lib/news';
import { fmt } from '../lib/util';
import { SparkleIcon, RankIcon } from '../components/Icons';

export function NewsPanel({ growth }: { growth?: NewsGrowth | null }) {
  const { close, open } = useApp();
  const go = (what: string, fn: () => void) => () => { track('news-click', { what }); fn(); };
  const ph = xmasPhase();
  const mailroom = ph.mailroom && ph.sealed;   // before Dec 25: wishes are being collected
  const bagOpen = XMAS.enabled && !ph.sealed && ph.day <= `${XMAS.year + 1}-01-06`;   // Dec 25 to Jan 6: the Mailbag, then the archive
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
          <li>
            <b>Millennium (Christmas) Lights 🎄</b>
            {bagOpen ? (
              <>
                <span>{ph.after ? 'Thank you for a wonderful Christmas. The wishes the BSB Army sent to the Boys stay here, in the Mailbag archive.' : 'The Christmas Mailbag is open! Read the wishes the BSB Army sent to the Boys.'}</span>
                <a className="link" href={`/christmas/${XMAS.year}`} onClick={() => track('news-click', { what: 'christmas-mailbag' })}>Open the Mailbag</a>
              </>
            ) : (
              <>
                {mailroom ? (
                  <>
                    <span>Share the light this holiday season! A Very Backstreet Christmas is now live!</span>
                    <span>Visit the Backstreet Division at Santa’s North Pole HQ, write a Christmas wish for the Boys in Santa’s Backstreet Mailroom and come back on December 25th to open the Christmas Mailbag.</span>
                    <span>Have you spotted Santa yet? 🎅🏻</span>
                    <button className="link" onClick={go('christmas-northpole', () => open({ kind: 'northpole' }))}>Visit Santa’s North Pole HQ</button>
                    <button className="link" onClick={go('christmas-mail', () => open({ kind: 'mail' }))}>Write a Christmas wish</button>
                  </>
                ) : (
                  <>
                    <span>Santa’s Backstreet Mailroom opens on December 5th: write a Christmas wish for the Boys and read everyone’s wishes on December 25th.</span>
                    <span>There’s a surprise waiting for you on Christmas Day, but we’re keeping that under wraps for now. 🎁</span>
                  </>
                )}
              </>
            )}
          </li>
          {DIARY ? (
            <li>
              <b>I Was There · concerts (beta)</b>
              <span>Browse past and upcoming Backstreet Boys shows from around the world, mark the nights you were at or are going to, and keep your own concert diary.</span>
              <span>Your diary starts on this device and can be linked later with Google or email to open it anywhere. It is private unless you choose to share.</span>
              <a className="link" href="/i-was-there" onClick={() => track('news-click', { what: 'concerts' })}>Open I Was There</a>
            </li>
          ) : null}
        </ul>
        <button className="primary" style={{ marginTop: 16 }} onClick={close}>Got it</button>
      </div>
    </>
  );
}
