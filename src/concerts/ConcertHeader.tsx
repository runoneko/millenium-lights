import { useRef, useState } from 'react';
import { LegalText } from './LegalText';
import { ReportLink } from '../report/ReportLink';
import { Social } from '../components/Social';
import { sessionToken } from './api';
import { FAN_IDENTITY } from '../config';
import { InfoIcon, ShareIcon, CloseIcon, AccountIcon } from '../components/Icons';
import { LightingMenu } from '../components/LightingMenu';
import { SectionLinks } from './Views';
import { sectionPath } from './navigation';
import { rememberAccountReturn } from '../lib/accountReturn';
import type { Mode } from '../lib/palette';

// Same quiet outline controls as the original Millennium Lights toolbar.
function LightsIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12.5" rx="3"/><path d="M10 15v5a2 2 0 0 0 4 0v-5M9 15h6"/></svg>;
}
function GuideIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/></svg>;
}

export function ConcertHeader({ mode, onChange, sharePath, isAtlas, tab = '', isDetail = false, brand = 'diary' }: { mode: Mode; onChange: (mode: Mode) => void; sharePath: string; isAtlas: boolean; tab?: string; isDetail?: boolean; brand?: 'diary' | 'lights' }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<'info' | 'share'>('info');
  const [message, setMessage] = useState('');
  // Only public paths, never a private diary tab or session parameters.
  const link = new URL(sharePath, location.origin).href;
  function open(next: 'info' | 'share') {
    setPanel(next);
    setMessage('');
    dialog.current?.showModal();
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setMessage('Link copied'); }
    catch { setMessage('Select and copy the link above.'); }
  }
  async function share() {
    if (!navigator.share) { await copy(); return; }
    try { await navigator.share({ title: brand === 'lights' ? 'Millennium Lights' : 'I Was There | Millennium Lights', url: link }); }
    catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setMessage('Use Copy link to share this page.'); }
  }
  return <>
    <header className="diary-head">
      <nav className="concert-left" aria-label="Explore Millennium Lights">
        <a className="rankbtn" href="/" aria-label="Millennium Lights" title="Millennium Lights"><LightsIcon/><span>Millennium Lights</span></a>
        <a className="rankbtn" href="/concerts-and-events" aria-label="Tour guide" title="Tour guide"><GuideIcon/><span>Tour guide</span></a>
        <SectionLinks tab={tab} isDetail={isDetail}/>
      </nav>
      {isAtlas ? <div className="concert-atlas-brand">
        <h1 className="concert-brand" translate="no">I Was There</h1>
        <p>Explore the venues. Find your night.</p>
      </div> : brand === 'lights' ? <a className="concert-brand" href="/" translate="no">Millennium Lights</a> : <a className="concert-brand" href="/i-was-there">I Was There</a>}
      <nav className="concert-right" aria-label="Site">
        <LightingMenu mode={mode} onChange={onChange}/>
        {brand === 'lights'
          ? <a className="ib" href="/about" aria-label="About Millennium Lights" title="About Millennium Lights"><InfoIcon/></a>
          : <button className="ib" aria-label="About I Was There" title="About I Was There" onClick={() => open('info')}><InfoIcon/></button>}
        <button className="ib" aria-label={brand === 'lights' ? 'Share Millennium Lights' : 'Share I Was There'} title={brand === 'lights' ? 'Share Millennium Lights' : 'Share I Was There'} onClick={() => open('share')}><ShareIcon/></button>
        {FAN_IDENTITY && <a className="ib account-link" href={sectionPath('account')} onClick={rememberAccountReturn} aria-label="Your account and profile" title="Account and profile" aria-current={tab === 'account' ? 'page' : undefined}><AccountIcon/></a>}
      </nav>
    </header>
    <dialog ref={dialog} className="concert-dialog" data-panel={panel} aria-labelledby="concert-dialog-title" onClick={e => { if (e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.currentTarget.close(); } }}>
      <div className="concert-dialog-head">
        <h2 id="concert-dialog-title">{panel === 'info' ? 'About I Was There' : brand === 'lights' ? 'Share Millennium Lights' : 'Share I Was There'}</h2>
        <button className="ib" aria-label="Close" onClick={() => dialog.current?.close()}><CloseIcon/></button>
      </div>
      {panel === 'info' ? <div className="concert-dialog-body">
        <p>Explore the Backstreet Boys concert atlas, discover venues and find the nights you remember.</p>
        <p>{FAN_IDENTITY ? 'Browse and save shows without registering. Link an email if you want to recover your diary or use another device.' : 'Browse shows without an account. Sign in to save concerts you attended, mark upcoming shows and keep your own memories.'} Your diary is private unless you choose to share.</p>
        <p>The concert catalogue is a work in progress. Missing a show? You can suggest a correction from a concert page.</p>
        <p className="concert-fine">Millennium Lights is an independent, unofficial fan project, not affiliated with the Backstreet Boys or their management.</p>
        <details className="concert-legal"><summary>FAQ</summary>
          <h3>Do I need an account?</h3>
          <p>No. You can start as a guest on this device. Linking a verified email or Google is optional and lets you recover your diary on another device.</p>
          <h3>How do I add a show?</h3>
          <p>Open a show in Shows and mark that you were there. It is saved in My Shows.</p>
          <h3>Who can see my diary?</h3>
          <p>Only you, unless you choose to share. Each show has its own visibility choice, and your fan profile is public only if you turn it on.</p>
          <h3>A show is missing or wrong?</h3>
          <p>Open the show and choose “Suggest a correction”, or use “Report an issue” below.</p>
        </details>
        <details className="concert-legal"><summary>About Millennium Lights</summary>
          <p>I Was There is part of Millennium Lights, the interactive world map where Backstreet Boys fans light a virtual lightstick and share a memory.</p>
          <p><a href="/about">About Millennium Lights</a></p>
        </details>
        <details className="concert-legal"><summary>Concert privacy and deletion</summary>
          <p>Attendance, favorite show and plans start private, and each show has its own visibility choice. You can remove a show or delete a memory in My Shows.</p>
          <p>To access, correct or delete your data or account, use the Contact form on the map, writing from your sign-in address or while you still have your guest session.</p>
          <p><a href="#concert-privacy" onClick={() => { dialog.current?.close(); const details = document.getElementById('concert-privacy') as HTMLDetailsElement | null; if (details) details.open = true; }}>Read the full concert privacy notes</a></p>
        </details>
        <LegalText/>
        <div className="crow"><ReportLink className="clink" getToken={sessionToken} /><Social /></div>
      </div> : <div className="concert-dialog-body">
        <p>{brand === 'lights' ? 'Larger than life. Brighter together.' : 'Explore the venues. Find your night.'}</p>
        <label>Share link<input readOnly value={link} onFocus={e => e.currentTarget.select()}/></label>
        <div className="concert-share-actions">
          <button className="diary-primary" onClick={share}>Share</button>
          <button onClick={copy}>Copy link</button>
        </div>
        <p role="status">{message}</p>
      </div>}
    </dialog>
  </>;
}
