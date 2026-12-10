// A Very Backstreet Christmas: Santa's North Pole HQ (opened by tapping the hidden village on Christmas Day).
// Three departments: the BSB Ticket Department (a joke: nothing here sells, queues or registers anything),
// the Backstreet Mailroom (the same wish form as the Christmas Mail button) and the Christmas Mailbag.
// Closing the panel leaves the map exactly where it was.
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../AppContext';
import { Mailroom, MailbagArt, MailboxArt } from '../components/Mailroom';
import { northPoleSprite } from '../components/NorthPole';
import { SheetHead } from '../components/Sheet';
import { XMAS } from '../config';
import { track } from '../lib/analytics';
import { xmasPhase } from '../lib/christmas';
import { reducedMotion } from '../lib/util';

type View = 'hq' | 'tickets' | 'mail';

export function NorthPolePanel() {
  const { close } = useApp();
  const [view, setView] = useState<View>('hq');
  const go = (v: View) => { setView(v); track('northpole-dept', { dept: v }); document.querySelector('.sheet.on .sh-b')?.scrollTo({ top: 0 }); };
  const mailbag = () => { track('northpole-dept', { dept: 'mailbag' }); location.href = '/christmas/' + XMAS.year; };
  return (
    <>
      <SheetHead title="Santa’s North Pole HQ" sub="Backstreet Division · Est. 2026" onClose={close} />
      <div className="sh-b">
        {view === 'hq' ? <HQ onTickets={() => go('tickets')} onMail={() => go('mail')} onMailbag={mailbag} /> : null}
        {view === 'tickets' ? <Tickets onBack={() => go('hq')} /> : null}
        {view === 'mail' ? (
          <div className="hq-dept">
            <button className="link hq-backlink" onClick={() => go('hq')}>← North Pole HQ</button>
            <Mailroom onBack={() => go('hq')} onClose={close} onMailbag={xmasPhase().sealed ? undefined : mailbag} />
          </div>
        ) : null}
      </div>
    </>
  );
}

function HQ({ onTickets, onMail, onMailbag }: { onTickets(): void; onMail(): void; onMailbag(): void }) {
  // the same little village as on the map, drawn larger
  const art = useMemo(() => { try { return northPoleSprite(3).toDataURL(); } catch { return ''; } }, []);
  const mailOpen = xmasPhase().mailroom;
  return (
    <div className="hq">
      {art ? <img className="hq-art" src={art} alt="" width={360} height={248} /> : null}
      <p className="hq-welcome">Santa had Christmas under control. Then the Backstreet Boys announced a tour.</p>
      <p className="hq-welcome soft">Things have been a little hectic ever since.</p>
      <div className="hq-depts">
        <Dept icon={<TicketArt />} name="BSB Ticket Department" status="Currently overwhelmed." action="Visit department" onClick={onTickets} />
        <Dept icon={<MailboxArt flag size={58} />} name="Backstreet Mailroom" status={mailOpen ? 'Accepting Christmas wishes.' : 'Closed for this Christmas.'}
          action="Write a letter" onClick={onMail} />
        <Dept icon={<MailbagArt size={60} />} name="Christmas Mailbag" status="Special deliveries from around the world." action="Read the letters" onClick={onMailbag} />
      </div>
      <p className="hq-foot">Please be patient. The elves were not consulted about the Homecoming tour.</p>
    </div>
  );
}

function Dept({ icon, name, status, action, onClick }: { icon: React.ReactNode; name: string; status: string; action: string; onClick(): void }) {
  return (
    <div className="hq-d">
      <div className="hq-ic" aria-hidden="true">{icon}</div>
      <div className="hq-t"><b>{name}</b><span>{status}</span></div>
      <button className="ghost hq-go" onClick={onClick}>{action}</button>
    </div>
  );
}

// ---------- Santa's BSB Ticket Department (entirely fictional, entirely a joke) ----------
const NOTICES = [
  'The elves were not consulted about the Homecoming tour.',
  'Santa’s checking his list. We’re checking Ticketmaster.',
  'Please stop changing your Christmas lists.',
  'Financial stability is currently out of stock.',
  'Santa can’t guarantee front-row tickets.',
  'VIP requests have been forwarded to a very confused elf.',
  'Apparently, nobody wants socks this year.',
  'Santa would also like to know when the next tour dates are being announced.',
  'Due to overwhelming demand, the elves have requested additional coffee.',
  'Five men. Millions of wish lists. One very tired Santa.',
  'All available elves have been redirected to ticket duty.',
  'Santa was under the impression that Christmas had a budget.',
  'The naughty and nice lists have been temporarily replaced by seating charts.',
  'Please do not refresh. The elves are already stressed.',
  'Santa’s sleigh has no dynamic pricing.',
  'The elves are trying to understand why everyone needs tickets to three different cities.',
];
function useNotice() {
  // one notice at a time, a new one every few seconds, never the same twice in a row
  const order = useMemo(() => NOTICES.map((_, i) => i).sort(() => Math.random() - .5), []);
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((n) => (n + 1) % order.length), 7000); return () => clearInterval(t); }, [order]);
  return NOTICES[order[i]];
}

function Tickets({ onBack }: { onBack(): void }) {
  const notice = useNotice();
  const [thanks, setThanks] = useState(false);
  useEffect(() => { if (!thanks) return; const t = setTimeout(onBack, reducedMotion() ? 900 : 1600); return () => clearTimeout(t); }, [thanks, onBack]);
  return (
    <div className="hq-dept tix">
      <button className="link hq-backlink" onClick={onBack}>← North Pole HQ</button>
      <TicketOffice />
      <p className="tix-notice" key={notice} role="status">📌 {notice}</p>
      <h3 className="xm-h">Santa’s BSB Ticket Department</h3>
      <p className="xm-p">Due to a certain tour announcement less than a month before Christmas, we are currently experiencing unusually high demand for five specific men.</p>
      <p className="xm-p">Our elves are doing their best.</p>
      <dl className="tix-status" aria-label="Department status (just for fun)">
        <div><dt>Christmas wish lists requesting Backstreet Boys tickets</dt><dd>99%</dd></div>
        <div><dt>Available elves</dt><dd>Not enough.</dd></div>
        <div><dt>Santa’s stress level</dt><dd>Larger Than Life.</dd></div>
      </dl>
      <p className="tix-note">Santa would like a word with whoever scheduled the presale.</p>
      <button className="primary" onClick={() => { setThanks(true); track('tickets-good-luck'); }} disabled={thanks}>
        {thanks ? 'The elves appreciate it ✨' : 'Good luck, Santa!'}
      </button>
    </div>
  );
}

// ---------- illustrations (inline SVG, Millennium blue and white, warm lamp light) ----------
function TicketArt() {
  return (
    <svg viewBox="0 0 64 48" width="58" height="44">
      <g transform="rotate(-10 32 24)">
        <path d="M8 12h48v8a4 4 0 0 0 0 8v8H8v-8a4 4 0 0 0 0-8Z" fill="#F7F2E6" stroke="#9DB7D8" strokeWidth="1.5" />
        <path d="M40 13v22" stroke="#9DB7D8" strokeDasharray="2 2" />
        <text x="24" y="27" textAnchor="middle" fontSize="8" fontWeight="700" fill="#1C3A63">BSB</text>
        <circle cx="48" cy="24" r="3" fill="#62BCFF" />
      </g>
    </svg>
  );
}

function TicketOffice() {
  return (
    <svg className="tix-art" viewBox="0 0 340 190" width="340" height="190" aria-hidden="true">
      <defs>
        <radialGradient id="tixLamp" cx=".5" cy=".3" r=".7"><stop offset="0" stopColor="#FFD58A" stopOpacity=".45" /><stop offset="1" stopColor="#FFD58A" stopOpacity="0" /></radialGradient>
      </defs>
      <rect x="0" y="0" width="340" height="190" rx="16" fill="#101A33" />
      <ellipse cx="170" cy="70" rx="160" ry="90" fill="url(#tixLamp)" />
      {/* sign */}
      <rect x="80" y="12" width="180" height="22" rx="5" fill="#F5FAFF" />
      <text x="170" y="27" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1C3A63" letterSpacing=".6" textLength="160" lengthAdjust="spacingAndGlyphs">BSB TICKET DEPARTMENT</text>
      {[104, 124, 144, 164, 184, 204, 224].map((x, i) => <circle key={x} className="xm-bulb" style={{ animationDelay: i * .3 + 's' }} cx={x + 4} cy="40" r="2.2" fill={i % 2 ? '#F5FAFF' : '#62BCFF'} />)}
      {/* computer with the (fictional) queue */}
      <rect x="150" y="62" width="96" height="62" rx="5" fill="#C9D6EA" />
      <rect x="155" y="67" width="86" height="50" rx="3" fill="#0E2140" />
      <text x="198" y="80" textAnchor="middle" fontSize="6.5" fill="#9ED6FF" letterSpacing=".4">WISH LIST QUEUE</text>
      <rect x="163" y="86" width="70" height="5" rx="2.5" fill="#1E3D66" /><rect className="tix-bar" x="163" y="86" width="9" height="5" rx="2.5" fill="#62BCFF" />
      <text x="198" y="102" textAnchor="middle" fontSize="6" fill="#E8F2FF">ahead of you: all elves</text>
      <text x="198" y="111" textAnchor="middle" fontSize="5.4" fill="#9FB6D6">please do not refresh</text>
      <rect x="190" y="124" width="16" height="8" fill="#9FB6D6" />
      {/* desk */}
      <rect x="20" y="132" width="300" height="12" rx="3" fill="#2B4C7E" />
      <rect x="34" y="144" width="10" height="40" fill="#1E3D66" /><rect x="296" y="144" width="10" height="40" fill="#1E3D66" />
      {/* stacks of wish lists */}
      <g>{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={262 + (i % 2) * 2} y={120 - i * 4.5} width="34" height="5" rx="1" fill={i % 2 ? '#F7F2E6' : '#EDE5D2'} stroke="#C9BFA8" strokeWidth=".6" />)}</g>
      <g>{[0, 1, 2].map((i) => <rect key={i} x={36 - i} y={124 - i * 4.5} width="30" height="5" rx="1" fill="#F7F2E6" stroke="#C9BFA8" strokeWidth=".6" />)}</g>
      <text x="279" y="96" textAnchor="middle" fontSize="5.5" fill="#BFD3EE">UNPROCESSED</text>
      {/* coffee mug, steaming */}
      <rect x="78" y="118" width="14" height="14" rx="3" fill="#F5FAFF" /><path d="M92 121q6 0 6 5t-6 5" fill="none" stroke="#F5FAFF" strokeWidth="2" />
      <path className="tix-steam" d="M83 114q-3-4 0-8t0-8" fill="none" stroke="#E8F1FF" strokeWidth="1.4" strokeLinecap="round" opacity=".7" />
      {/* telephone */}
      <rect x="108" y="122" width="26" height="10" rx="3" fill="#3F8FD8" /><circle cx="121" cy="127" r="2.5" fill="#BFE2FF" />
      {/* scattered tickets */}
      <g transform="rotate(14 58 160)"><rect x="46" y="154" width="26" height="12" rx="2" fill="#F7F2E6" stroke="#9DB7D8" /></g>
      <g transform="rotate(-8 270 166)"><rect x="258" y="160" width="26" height="12" rx="2" fill="#F7F2E6" stroke="#9DB7D8" /></g>
      {/* the overwhelmed little elf */}
      <g className="tix-elf">
        <path d="M100 132q0-26 22-26t22 26Z" fill="#3F8FD8" />
        <path d="M108 112l28 0-2 6h-24Z" fill="#F5FAFF" />
        <g className="tix-head">
          <ellipse cx="96" cy="88" rx="4" ry="7" fill="#F2D6C2" transform="rotate(-25 96 88)" />
          <ellipse cx="148" cy="88" rx="4" ry="7" fill="#F2D6C2" transform="rotate(25 148 88)" />
          <circle cx="122" cy="88" r="17" fill="#F7DECB" />
          <circle cx="116" cy="88" r="1.8" fill="#1C2A44" /><circle cx="128" cy="88" r="1.8" fill="#1C2A44" />
          <path className="tix-mouth" d="M117 97q5-3 10 0" fill="none" stroke="#1C2A44" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M104 78q18-10 36 0l-14-28q-4-6-8 0Z" fill="#2C6FB5" />
          <rect x="102" y="74" width="40" height="7" rx="3.5" fill="#F5FAFF" />
          <circle cx="121" cy="48" r="4" fill="#F5FAFF" />
        </g>
        <g className="tix-arm"><path d="M140 120q12-4 16-14" fill="none" stroke="#3F8FD8" strokeWidth="6" strokeLinecap="round" /><rect x="150" y="96" width="10" height="16" rx="3" fill="#3F8FD8" /></g>
      </g>
      <g className="tix-sigh"><circle cx="152" cy="74" r="2" fill="#E8F1FF" /><circle cx="158" cy="68" r="3" fill="#E8F1FF" /><text x="166" y="62" fontSize="8" fill="#E8F1FF">sigh…</text></g>
    </svg>
  );
}
