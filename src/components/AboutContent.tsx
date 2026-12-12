import { DIARY } from '../config';
import { Social } from './Social';

/** The About text. Rendered in the About panel and (hidden) in the page HTML so search engines read the same content. */
import { ReportLink } from '../report/ReportLink';
export function AboutContent({ onContact }: { onContact?: () => void }) {
  return (
    <>
      <div className="prose">
        <p>For more than three decades, the Backstreet Boys have brought fans together across countries, cultures and generations.</p>
        <p>From the original Millennium era to the Sphere in Las Vegas and the excitement surrounding the Into the Millennium Homecoming tour and Europe 2027, their music continues to connect fans around the world.</p>
        <p>Going to a show? Here’s our fan guide to the <a href="/concerts-and-events">Backstreet Boys concert dates for 2026–2027</a>.</p>
        <p>Whether you’ve followed Nick Carter, Brian Littrell, AJ McLean, Howie Dorough and Kevin Richardson since the ’90s, or discovered their music more recently, there’s a place for your light in Millennium Lights.</p>
        <p>Millennium Lights is an interactive world map celebrating the Backstreet Boys and their worldwide fandom, the BSB Army.</p>
        <p>Choose a Millennium-blue or white concert lightstick, share a favorite memory or a message for the Boys, and light up your corner of the world.</p>
        <p>Explore lightsticks from fans around the globe, discover their concert memories and see how far the Backstreet Boys fandom reaches.</p>
        <p>Together, let’s see how bright we can make the world.</p>
        <p className="lead">Five Boys. One World. A Million Lights.</p>
        <p className="lead">Larger than life. Brighter together.</p>
        <p className="fine">Millennium Lights is an independent, unofficial fan project not affiliated with the Backstreet Boys or their management.</p>
      </div>
      <details>
        <summary>FAQ</summary>
        <h3>What is Millennium Lights?</h3>
        <p>A worldwide celebration of the Backstreet Boys, where fans can light a virtual lightstick, share a memory or leave a message for the Boys.</p>
        <h3>Is Millennium Lights free?</h3>
        <p>Absolutely! Millennium Lights is completely free to use and always will be. It is an independent, unofficial fan project created by fans, for fans, to celebrate the Backstreet Boys and their worldwide fandom.</p>
        <h3>Do I need an account?</h3>
        <p>No! You can light your lightstick and explore Millennium Lights without signing up.</p>
        <h3>Can I find my lightstick again?</h3>
        <p>Yes! Simply use the “Find my lightstick” option on the homepage.</p>
        <h3>Can I explore other fans’ lightsticks?</h3>
        <p>Of course! Tap on lights around the world and discover the stories, memories and messages shared by fellow fans.</p>
      </details>
      {DIARY && <>
        <details><summary>I Was There · Concert diary</summary>
          <p>Browse the Backstreet Boys concert atlas, mark the nights you were there and keep a private diary of your shows and memories. You can start as a guest, with no account.</p>
          <p><a href="/i-was-there">Open the concert diary</a></p>
        </details>
        <details><summary>Concert privacy and deletion</summary>
          <p>Your concert diary is private unless you choose to share. Attendance, favorite show and plans start private, and each show has its own visibility choice. A fan profile is public only if you turn it on.</p>
          <p>You can remove a show or delete a memory in My Shows. To access, correct or delete your data or account, use Contact, writing from your sign-in address or while you still have your guest session. We verify ownership before deleting anything.</p>
          <p><a href="/i-was-there#concert-privacy">Read the full concert privacy notes</a></p>
        </details>
      </>}
      <details><summary>Privacy</summary><p>No account is needed. We store your lightstick color, the name or nickname you choose, your country, city and fan-since year, your message and the date. Lights are placed at an approximate position in your city, never your exact location. City search uses OpenStreetMap and GeoNames. To keep it to one lightstick per fan, we keep anonymous, scrambled versions of your connection and of a random ID saved in your browser — never your actual IP address. “Use my location” only moves your own map and is never saved. A private removal key stays on your device and is never part of your public link. If you open a fan’s shared lightstick link and light your own within 7 days, we save which lightstick’s link brought you, so its owner can see how many lights they inspired. Only those who choose to take part appear in Top Sharers; anyone can leave it at any time from their own lightstick. Christmas wishes sent to Santa’s Backstreet Mailroom are separate from lightsticks: we store the nickname, city, country, optional fan-since year and message you write, the date, and the same kind of anonymous, scrambled connection and browser IDs, to keep it to one wish per fan. Once approved, wishes are public in the Christmas Mailbag from December 25 and stay in the Christmas archive afterwards, where anyone can share them. To have yours removed, just write to us through Contact. Full details: <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms of Use</a>.</p></details>
      <details><summary>Community Guidelines</summary><p>Keep it kind and celebratory. No hate, harassment, personal information, links, advertising or spam. Messages with links or flagged words wait for a moderator. Anyone can report a message from its lightstick.</p></details>
      <div className="crow"><button type="button" className="clink" onClick={onContact}>Contact</button><ReportLink className="clink" /><Social /></div>
    </>
  );
}
