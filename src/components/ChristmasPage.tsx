import { DIARY } from '../config';
// bsbarmy.com/christmas/2026 — A Very Backstreet Christmas: the Backstreet Christmas Mailbag (permanent page).
// A standalone page: it never loads the world map. Dec 5–24 (visitor's own day) it shows the sealed Mailbag and
// the same Mailroom form as the map. From Dec 25 the Mailbag reader takes its place (next release); the page
// itself never contains a fan's wish before then, not even in its HTML.
import { useEffect, useState } from 'react';
import { XMAS } from '../config';
import { track } from '../lib/analytics';
import { XPhase } from '../lib/christmas';
import { Mailroom, MailbagArt } from './Mailroom';
import { MailbagReader } from './MailbagReader';

export function ChristmasPage({ phase }: { phase: XPhase }) {
  const [writing, setWriting] = useState(false);
  useEffect(() => { if (writing) document.getElementById('xwrite')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [writing]);
  return (
    <div className="xpage">
      <header className="xp-head">
        {DIARY && <a className="link" href="/i-was-there">Concerts</a>}
        <a className="xp-brand" href="/" translate="no">Millennium Lights</a>
        <p className="eyebrow">CHRISTMAS {XMAS.year}</p>
        <h1>A Very Backstreet Christmas {XMAS.year}</h1>
        <p className="xp-sub">The Backstreet Christmas Mailbag</p>
      </header>

      {phase.sealed ? (
        <main className="xp-card">
          <MailbagArt />
          <h2>Santa’s collecting Christmas wishes!</h2>
          <p>Send a Christmas wish to the Boys and come back on December 25 to open the Backstreet Christmas Mailbag.</p>
          {phase.mailroom && !writing ? (
            <button className="primary" onClick={() => { setWriting(true); track('xpage-write'); }}>Write a Christmas wish</button>
          ) : null}
          <a className="link" href="/">Back to Millennium Lights</a>
          <p className="xp-note">Please be patient. The elves are still dealing with your ticket requests.</p>
        </main>
      ) : (
        <main className="xp-open">
          <MailbagReader after={phase.after} />
          <div className="xp-card xp-after">
            <p>{phase.after
              ? 'This Christmas, the BSB Army sent a little Christmas love to the Boys from all over the world.'
              : 'The BSB Army is sending a little Christmas love to the Boys from all over the world.'}</p>
            {phase.mailroom && !writing ? <button className="primary" onClick={() => setWriting(true)}>Write a Christmas wish</button> : null}
            <a className="link" href="/">Back to Millennium Lights</a>
          </div>
        </main>
      )}

      {writing ? (
        <section className="xp-card xp-write" id="xwrite" aria-label="Write a Christmas wish">
          <Mailroom start="form" onBack={() => setWriting(false)} onClose={() => { location.href = '/'; }} />
        </section>
      ) : null}

      <footer className="xp-foot">
        <p translate="no">Larger than life. Brighter together.</p>
        <p>Independent, unofficial fan project. Not affiliated with the Backstreet Boys or their management.</p>
        <p><a href="/">Millennium Lights</a> · <a href="/about">About</a></p>
      </footer>
    </div>
  );
}
