import type { ReactNode } from 'react';
import { GoogleButton } from './GoogleButton';
import { dateText, type Diary, type Own } from './domain';
import { showLink } from './navigation';
import { countryName } from './venue';
import { tourStyle, whenText } from './tours';

export type DiaryGroup = 'attended' | 'upcoming' | 'unresolved';
const WORLD = '/i-was-there';
const groups: [DiaryGroup, string][] = [['attended', 'Attended'], ['upcoming', 'Upcoming'], ['unresolved', 'Needs review']];
const browse = WORLD + '?tab=browse';
const upcoming = WORLD + '?tab=upcoming';
function TicketIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v5a2 2 0 0 0 0 4v5H4v-5a2 2 0 0 0 0-4V5ZM15 5v2m0 4v2m0 4v2"/></svg>;
}
function HeartIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.6c0 4.1-8.8 9.5-8.8 9.5S3.2 12.7 3.2 8.6a4.5 4.5 0 0 1 8.8-1.3 4.5 4.5 0 0 1 8.8 1.3Z"/></svg>;
}
function Chevron({ down = false }: { down?: boolean }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={down ? 'm6 9 6 6 6-6' : 'm9 6 6 6-6 6'}/></svg>;
}
export function DiaryWelcome({ children, onGoogle }: { children: ReactNode; onGoogle?: () => void }) {
  return <section className="my-diary-welcome"><span className="my-diary-symbol"><TicketIcon/></span><h2>Every night has a story.</h2><p>Keep the concerts you have been to and the ones you are looking forward to, all in one place.</p><div className="my-diary-actions">{children}</div>{onGoogle ? <p className="auth-or">Your diary starts on this device. Link an account later to open it anywhere.</p> : null}<div className="auth-soon">{onGoogle ? <GoogleButton text="signin" onClick={onGoogle}/> : <GoogleButton text="continue" disabled/>}</div><a className="my-diary-text-link" href={browse}>Explore shows <Chevron/></a></section>;
}
export function MyShows({ diary, group, page, busy, expanded, setExpanded, onGroup, onPage, renderTools, account, accountOpen, onAccountOpen }: {
  diary: Diary;
  group: DiaryGroup;
  page: number;
  busy: boolean;
  expanded: string;
  setExpanded: (id: string) => void;
  onGroup: (group: DiaryGroup) => void;
  onPage: (page: number) => void;
  renderTools: (item: Own) => ReactNode;
  account: ReactNode;
  accountOpen: boolean;
  onAccountOpen: (open: boolean) => void;
}) {
  const { profile, total, favorite, allCount, groupCount, items } = diary;
  const pages = Math.ceil(groupCount / 25);
  // Only when every attended show is on this page, so the numbers are never partial.
  const complete = group === 'attended' && items.length > 0 && groupCount === items.length;
  const att = items.map(i => i.show);
  const journey: [string | number, string][] | null = complete ? ([
    [new Set(att.map(s => s.country)).size, 'countries'], [new Set(att.map(s => s.city)).size, 'cities'], [new Set(att.map(s => s.tour).filter(Boolean)).size, 'tours'],
  ] as [string | number, string][]).filter(r => r[0] !== 0) : null;
  return <div className="my-diary">
    <header className="my-diary-head"><p className="my-diary-eyebrow">Your story</p><span className="my-diary-symbol"><TicketIcon/></span><h2>{profile ? `${profile.name}'s concert diary` : 'Your concert diary'}</h2><div className="my-diary-total"><strong>{total.toLocaleString('en')}</strong>{' '}<span>{total === 1 ? 'attended show' : 'attended shows'}</span></div><p className="my-diary-private">Your diary is private unless you choose to share.</p>{journey && <ul className="my-diary-journey" aria-label="Your journey">{journey.map(([n,l])=><li key={l}><b>{n}</b><span>{l}</span></li>)}</ul>}</header>
    {favorite && <section className="my-diary-favorite"><div className="my-diary-kicker"><HeartIcon/> Favorite show</div><a href={showLink(favorite.publicId, 'my-shows')}><div><h3>{favorite.venue}</h3><p>{favorite.city} · {countryName(favorite.country)}</p><p>{dateText(favorite.localDate)}</p>{favorite.tour && <p className="my-diary-tour">{favorite.tour}</p>}</div><Chevron/></a></section>}
    <div className="my-diary-section-head"><h2>Your shows</h2><a href={browse} className="my-diary-text-link">Find a show <Chevron/></a></div>
    <div className="my-diary-filters" aria-label="Your concert history">
      {groups.map(([value, label]) => <button key={value} aria-pressed={group === value} disabled={busy} onClick={() => onGroup(value)}>{label}</button>)}
    </div>
    {!allCount ? <section className="my-diary-empty"><TicketIcon/><h3>Your concert history starts here.</h3><p>Find a show you went to and tap <b>I was there</b>, or save a future show with <b>I'm going</b>.</p><div className="my-diary-actions"><a className="my-diary-primary" href={browse}>Browse shows</a><a className="my-diary-secondary" href={upcoming}>Upcoming shows</a></div></section> : !items.length ? <section className="my-diary-empty"><p>{group === 'upcoming' ? 'No upcoming shows saved yet.' : group === 'attended' ? 'No attended shows saved yet.' : 'No past plans or drafts to review.'}</p>{group !== 'unresolved' && <a className="my-diary-text-link" href={group === 'upcoming' ? upcoming : browse}>Find a show <Chevron/></a>}</section> : null}
    {items.map((item, index) => {
      const s = item.show;
      const id = s.publicId;
      const open = expanded === id;
      const year = s.localDate.slice(0, 4);
      const previousYear = items[index - 1]?.show.localDate.slice(0, 4);
      const href = showLink(id, 'my-shows');
      const review = item.intent === 'going' && s.eligible === 'attended' && s.available;
      return <div key={id} className="my-diary-entry">
        {year !== previousYear && <h3 className="my-diary-year">{year}</h3>}
        <article className="my-diary-card" style={tourStyle(s.tour)}>
          <div className="my-diary-card-top">
            <time dateTime={s.localDate}><b>{dateText(s.localDate, {day:'2-digit'})}</b><span>{dateText(s.localDate, {month:'short'})}</span></time>
            <div className="my-diary-card-body"><h3>{s.venue}</h3><p>{s.city} · {countryName(s.country)}</p>{s.tour && <p className="my-diary-tour"><i aria-hidden="true"/>{s.tour}</p>}{(s.label || s.localTime) && <p>{[s.label,s.localTime].filter(Boolean).join(' · ')}</p>}{item.memory?.status === 'approved' && item.memory.body && <blockquote className="my-diary-quote">{item.memory.body}</blockquote>}{item.intent === 'going' && s.status === 'scheduled' && <p className="my-diary-when">{whenText(s.localDate)}</p>}<div className="my-diary-card-meta">{item.favorite && <span className="my-diary-favorite-label"><HeartIcon/> Favorite</span>}<span>{item.intent ? item.visible ? 'Public visibility on' : (item.intent === 'going' ? 'Private plan' : 'Private attendance') : 'No saved attendance'}</span>{item.memory && <span>Memory · {item.memory.status}</span>}{group === 'unresolved' && <span>Show · {s.status}</span>}{!s.available && <span>No longer listed</span>}</div></div>
          </div>
          <div className="my-diary-card-actions">{s.available && <a className="my-diary-text-link" href={href}>{review ? 'Confirm attendance' : 'View show'} <Chevron/></a>}<button type="button" className="my-diary-manage" aria-expanded={open} aria-controls={'manage-' + id} disabled={busy} onClick={() => setExpanded(open ? '' : id)}>{open ? 'Close details' : 'Manage'}<Chevron down={!open}/></button></div>
          <div id={'manage-' + id} hidden={!open} className="my-diary-management">{open && renderTools(item)}</div>
        </article>
      </div>;
    })}
    {pages > 1 && <div className="my-diary-pages pager"><button type="button" aria-label="Previous page" disabled={busy || page === 0} onClick={() => onPage(page - 1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><span aria-live="polite">{page + 1} / {pages}</span><button type="button" aria-label="Next page" disabled={busy || page + 1 >= pages} onClick={() => onPage(page + 1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div>}
    <section className="my-diary-account"><button type="button" className="my-diary-account-toggle" aria-expanded={accountOpen} aria-controls="my-diary-account-content" onClick={() => onAccountOpen(!accountOpen)}><span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></svg> Account &amp; privacy</span><Chevron down={!accountOpen}/></button><div id="my-diary-account-content" hidden={!accountOpen}>{accountOpen && account}</div></section>
  </div>;
}
