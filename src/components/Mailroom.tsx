// Santa's Backstreet Mailroom: write a Christmas wish to the Boys (A Very Backstreet Christmas).
// Used in two places with the same code: the Christmas Mail panel on the map, and bsbarmy.com/christmas/2026.
// Christmas wishes are NOT lightsticks: they never create a light, never need one, and never change any count.
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { XMAS } from '../config';
import { track } from '../lib/analytics';
import { clearDraft, loadDraft, saveDraft, sendWish, sentWish, WishDraft, xmasPhase } from '../lib/christmas';
import { COUNTRIES, guessCountry } from '../lib/countries';
import { mountTurnstile } from '../lib/turnstile';
import { reducedMotion } from '../lib/util';

// ---------- little illustrations (inline SVG: no requests, crisp at any size) ----------
export function MailboxArt({ flag = false, size = 150 }: { flag?: boolean; size?: number }) {
  return (
    <svg className="xm-box" viewBox="0 0 160 150" width={size} height={size * 150 / 160} aria-hidden="true">
      <defs>
        <linearGradient id="xmBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4FA8F0" /><stop offset="1" stopColor="#2C6FB5" /></linearGradient>
      </defs>
      <rect x="74" y="88" width="12" height="56" rx="3" fill="#C9D6EA" />
      <path d="M38 52a32 32 0 0 1 64 0v40H38Z" fill="url(#xmBody)" stroke="#BFE2FF" strokeWidth="2" />
      <path d="M34 50c4-24 20-34 36-34s32 10 36 34c-6-5-12-6-18-4-6-7-14-8-18-8s-12 1-18 8c-6-2-12-1-18 4Z" fill="#F5FAFF" />
      <rect x="50" y="64" width="40" height="7" rx="3.5" fill="#0F2747" opacity=".75" />
      <g className={'xm-flag' + (flag ? ' up' : '')}><rect x="102" y="60" width="4" height="30" rx="2" fill="#E8F2FF" /><path d="M106 60h16l-4 6 4 6h-16Z" fill="#F5FAFF" /></g>
      {[[40, 92], [52, 98], [66, 101], [80, 102], [94, 101], [100, 94]].map(([x, y], i) => (
        <circle key={i} className="xm-bulb" style={{ animationDelay: i * .35 + 's' }} cx={x} cy={y} r="2.6" fill={i % 2 ? '#F5FAFF' : '#62BCFF'} />
      ))}
      <path d="M36 96q34 10 68 0" fill="none" stroke="#9FB6D6" strokeWidth="1" />
      <g fill="#F5FAFF" opacity=".85"><circle cx="18" cy="30" r="1.6" /><circle cx="140" cy="22" r="1.3" /><circle cx="128" cy="44" r="1" /><circle cx="24" cy="70" r="1.1" /></g>
    </svg>
  );
}
export function MailbagArt({ size = 170 }: { size?: number }) {
  return (
    <svg className="xm-bag" viewBox="0 0 180 160" width={size} height={size * 160 / 180} aria-hidden="true">
      <ellipse cx="90" cy="148" rx="66" ry="7" fill="#62BCFF" opacity=".14" />
      <path d="M48 64c-8 28-10 58-2 76 10 10 78 10 88 0 8-18 6-48-2-76Z" fill="#E9E1CF" stroke="#C9BFA8" strokeWidth="2" />
      <path d="M58 64q32-14 64 0l-6-14q-26-8-52 0Z" fill="#DDD3BD" stroke="#C9BFA8" strokeWidth="2" />
      <path d="M60 66q30 8 60 0" fill="none" stroke="#62BCFF" strokeWidth="5" strokeLinecap="round" />
      <circle cx="90" cy="70" r="7" fill="#2C6FB5" stroke="#BFE2FF" strokeWidth="1.5" />
      <text x="90" y="112" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1C3A63" letterSpacing="1.5">NORTH POLE</text>
      <text x="90" y="126" textAnchor="middle" fontSize="8.5" fill="#1C3A63" opacity=".8" letterSpacing="1">OPEN DEC 25</text>
      <g transform="rotate(-14 30 120)"><rect x="12" y="110" width="34" height="22" rx="2" fill="#F7F2E6" stroke="#C9BFA8" /><path d="M12 111l17 11 17-11" fill="none" stroke="#C9BFA8" /></g>
      <g transform="rotate(10 152 126)"><rect x="136" y="116" width="32" height="21" rx="2" fill="#F7F2E6" stroke="#C9BFA8" /><path d="M136 117l16 10 16-10" fill="none" stroke="#C9BFA8" /><circle cx="152" cy="128" r="3" fill="#62BCFF" /></g>
      {[[30, 40], [150, 34], [20, 86], [164, 80], [90, 18]].map(([x, y], i) => (
        <circle key={i} className="xm-bulb" style={{ animationDelay: i * .5 + 's' }} cx={x} cy={y} r="2.2" fill={i % 2 ? '#F5FAFF' : '#62BCFF'} />
      ))}
    </svg>
  );
}
const Stamp = () => (
  <svg className="pc-stamp" viewBox="0 0 54 64" width="54" height="64" aria-hidden="true">
    <rect x="1" y="1" width="52" height="62" rx="3" fill="#F5FAFF" stroke="#9DB7D8" strokeDasharray="3 2.4" />
    <rect x="6" y="6" width="42" height="52" rx="2" fill="#123056" />
    <path d="M27 14v30" stroke="#62BCFF" strokeWidth="5" strokeLinecap="round" /><circle cx="27" cy="14" r="5" fill="#BFE2FF" />
    <path d="M18 46h18" stroke="#F5FAFF" strokeWidth="2" strokeLinecap="round" />
    <text x="27" y="55" textAnchor="middle" fontSize="6" fill="#F5FAFF" letterSpacing=".6">XMAS 26</text>
  </svg>
);

// ---------- the Mailroom ----------
type Step = 'intro' | 'form' | 'fly' | 'done';
type Done = { moderation: 'approved' | 'pending'; again: boolean };
const YEARS = Array.from({ length: XMAS.year - 1993 + 1 }, (_, i) => String(XMAS.year - i));
const ERRORS: Record<string, string> = {
  duplicate: 'That exact wish is already in Santa’s mailbag. Make it a little more yours!',
  rate_limited: 'Santa got a lot of letters from this connection today. Please try again tomorrow.',
  not_open: 'The Mailroom isn’t open yet where you are.',
  closed: 'The Mailroom is closed for this Christmas. Thank you for stopping by!',
  invalid: 'Something in the postcard doesn’t look right. Please check every field.',
  bot_check: 'Santa’s security elf needs one more second. Please try again.',
  network: 'The elves dropped the mail on the way. Your letter is still here, please try again.',
};

export function Mailroom({ start = 'intro', onBack, onClose, onMailbag }: {
  start?: Step; onBack?: () => void; onClose: () => void; onMailbag?: () => void;
}) {
  const phase = useMemo(() => xmasPhase(), []);
  const already = useMemo(() => sentWish(), []);
  const [step, setStep] = useState<Step>(already && start === 'form' ? 'intro' : start);
  const [done, setDone] = useState<Done | null>(null);
  useEffect(() => { track('mailroom-opened', { step: start }); }, [start]);

  if (step === 'fly') return <FlyAway onDone={() => setStep('done')} />;
  if (step === 'done' && done) return <Success done={done} sealed={phase.sealed} onClose={onClose} onMailbag={onMailbag} />;
  if (step === 'form' && phase.mailroom && !already) {
    return <WishForm onBack={() => (onBack && start === 'form' ? onBack() : setStep('intro'))}
      onSent={(d) => { setDone(d); setStep(reducedMotion() ? 'done' : 'fly'); }} />;
  }
  return (
    <div className="xm">
      <MailboxArt flag={!!already} />
      <h3 className="xm-h">Special delivery for five very specific men.</h3>
      <p className="xm-p">Santa’s already making the rounds. Might as well send a little Christmas love to the Boys.</p>
      {!phase.mailroom ? (
        <p className="xm-note">{phase.after ? 'The Mailroom is closed for this Christmas. Thank you for every wish!' : 'The Mailroom isn’t open right now.'}</p>
      ) : already ? (
        <p className="xm-note">Santa already has your letter{already.moderation === 'pending' ? ' (an elf is giving it a quick look)' : ''}. One wish per fan this Christmas!</p>
      ) : (
        <button className="primary" onClick={() => { setStep('form'); track('mailroom-write'); }}>Write a Christmas wish</button>
      )}
      {phase.sealed ? (
        <div className="xm-sealed">
          <svg viewBox="0 0 40 30" width="40" height="30" aria-hidden="true"><rect x="1" y="1" width="38" height="28" rx="3" fill="#F7F2E6" stroke="#C9BFA8" /><path d="M1 3l19 13L39 3" fill="none" stroke="#C9BFA8" /><circle cx="20" cy="17" r="4.5" fill="#2C6FB5" /></svg>
          <div><b>The Christmas Mailbag opens on December 25!</b><span>The elves are collecting Christmas wishes from around the world. Come back on Christmas Day to read them.</span></div>
        </div>
      ) : onMailbag ? (
        <button className="ghost xm-sec" onClick={onMailbag}>Open the Christmas mailbag</button>
      ) : null}
      <p className="xm-foot">Santa would like to remind everyone that he is not responsible for concert ticket availability.</p>
    </div>
  );
}

function WishForm({ onBack, onSent }: { onBack: () => void; onSent: (d: Done) => void }) {
  const saved = useMemo(() => loadDraft(), []);
  const [d, setD] = useState<WishDraft>({
    message: saved.message || '', nickname: saved.nickname || '', city: saved.city || '',
    country: saved.country || guessCountry() || '', fanSince: saved.fanSince || '',
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [bad, setBad] = useState<Partial<Record<keyof WishDraft, boolean>>>({});
  const sending = useRef(false);
  const ts = useRef<HTMLDivElement>(null);
  const turn = useRef<{ token(): string; reset(): void } | null>(null);
  useEffect(() => { mountTurnstile(ts.current).then((t) => { turn.current = t; }); }, []);
  // the draft is kept on this device until the server confirms the letter, so nothing is ever lost
  useEffect(() => { saveDraft(d); }, [d]);
  const set = (k: keyof WishDraft) => (e: { target: { value: string } }) => { setD({ ...d, [k]: e.target.value }); setBad({ ...bad, [k]: false }); };
  const left = XMAS.maxMessage - d.message.length;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending.current) return;   // no double letters from a double tap
    const b = { message: d.message.trim().length < 2, nickname: !d.nickname.trim(), city: !d.city.trim(), country: !d.country };
    setBad(b);
    if (Object.values(b).some(Boolean)) { setErr('Please fill in your wish, nickname, city and country.'); return; }
    sending.current = true; setBusy(true); setErr('');
    const r = await sendWish(d, turn.current?.token() || '');
    sending.current = false; setBusy(false);
    if (r.ok) { track('wish-sent', { moderation: r.moderation }); onSent({ moderation: r.moderation, again: r.status === 'already_sent' }); return; }
    const fail = (r as { error: string }).error;
    track('wish-failed', { error: fail });
    setErr(ERRORS[fail] || ERRORS.network);
    turn.current?.reset();
  }

  return (
    <form className="pc-wrap" noValidate onSubmit={submit}>
      <div className="pc">
        <div className="pc-top"><span className="pc-mark">NORTH POLE · CHRISTMAS 2026</span><Stamp /></div>
        <p className="pc-hand">Dear Backstreet Boys,</p>
        <label className="sr" htmlFor="wMsg">Your Christmas wish</label>
        <textarea id="wMsg" className={'pc-msg' + (bad.message ? ' bad' : '')} rows={6} maxLength={XMAS.maxMessage}
          placeholder="Write your Christmas wish for the Boys…" value={d.message} onChange={set('message')} dir="auto" />
        <p className={'pc-count' + (left < 40 ? ' low' : '')} aria-live="polite">{left} characters left</p>
        <p className="pc-hand">With love,</p>
        <div className="pc-grid">
          <label>Name or nickname<input className={'pc-in' + (bad.nickname ? ' bad' : '')} maxLength={40} value={d.nickname} onChange={set('nickname')} autoComplete="nickname" dir="auto" /></label>
          <label>City<input className={'pc-in' + (bad.city ? ' bad' : '')} maxLength={60} value={d.city} onChange={set('city')} autoComplete="address-level2" dir="auto" /></label>
          <label>Country
            <select className={'pc-in' + (bad.country ? ' bad' : '')} value={d.country} onChange={set('country')}>
              <option value="">Choose…</option>
              {COUNTRIES.map((c) => <option key={c.c} value={c.c}>{c.n}</option>)}
            </select>
          </label>
          <label><span>Fan since <em>(optional)</em></span>
            <select className="pc-in" value={d.fanSince} onChange={set('fanSince')}>
              <option value="">—</option>
              {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
        </div>
      </div>
      <p className="xm-fine">Your Christmas wish, nickname, city, country and any optional information you provide will be publicly visible in the Christmas Mailbag from December 25, once approved, including after Christmas. Published postcards can be shared by other visitors. It’s free, and there’s one wish per fan.</p>
      <div ref={ts} />
      {err ? <p className="xm-err" role="alert">{err}</p> : null}
      <button className="primary" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send my Christmas wish'}</button>
      <button type="button" className="link xm-back" onClick={onBack}>Back</button>
    </form>
  );
}

// After the server confirmed: the postcard slides into an envelope, gets a seal, flies into the mailbox, flag up.
function FlyAway({ onDone }: { onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 2900); return () => clearTimeout(t); }, [onDone]);
  return (
    <div className="xm fly" aria-live="polite">
      <p className="sr">Your Christmas wish was received.</p>
      <div className="fly-stage" aria-hidden="true">
        <div className="fly-env">
          <div className="fly-card" />
          <svg viewBox="0 0 100 64" width="100" height="64"><rect x="1" y="1" width="98" height="62" rx="4" fill="#F7F2E6" stroke="#C9BFA8" /><path d="M1 3l49 34 49-34" fill="none" stroke="#C9BFA8" /></svg>
          <span className="fly-seal" />
        </div>
        <div className="fly-box"><MailboxArt flag size={130} /></div>
        <span className="fly-spark" />
      </div>
    </div>
  );
}

function Success({ done, sealed, onClose, onMailbag }: { done: Done; sealed: boolean; onClose: () => void; onMailbag?: () => void }) {
  return (
    <div className="xm">
      <MailboxArt flag />
      <h3 className="xm-h">Special delivery accepted! 💌</h3>
      <p className="xm-p">{done.again ? 'Santa already had your letter, so it’s safe and sound.' : 'Santa has your letter. Unfortunately, he still can’t do anything about Ticketmaster.'}</p>
      {sealed ? (
        <p className="xm-p">Your Christmas wish is in Santa’s mailbag! Come back on Christmas Day to read the Christmas wishes from the BSB Army around the world.
          {done.moderation === 'pending' ? ' An elf will give it a quick look first: only approved wishes are published.' : ''}</p>
      ) : done.moderation === 'pending' ? (
        <p className="xm-p">Your Christmas wish will appear in the Christmas Mailbag once it has been approved.</p>
      ) : (
        <p className="xm-p">Your Christmas wish is in the Christmas Mailbag.</p>
      )}
      {!sealed && onMailbag ? <button className="primary" onClick={onMailbag}>Open the Christmas Mailbag</button> : null}
      <button className={!sealed && onMailbag ? 'ghost xm-sec' : 'primary'} onClick={() => { clearDraft(); onClose(); }}>Back to Millennium Lights</button>
    </div>
  );
}
