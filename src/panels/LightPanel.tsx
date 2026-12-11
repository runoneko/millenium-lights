import { useEffect, useState } from 'react';
import { useApp } from '../AppContext';
import { LightStick } from '../components/LightStick';
import { SheetHead } from '../components/Sheet';
import { cname } from '../lib/countries';
import { DET, details, isDetail, LightDetail, LightPoint, mine as mineStore, Spark, store } from '../lib/store';
import { toast } from '../lib/toast';
import { dateStr, fmt } from '../lib/util';
import { milestoneFor, ordinal } from '../lib/milestones';
import { FAN_IDENTITY } from '../config';
import { linkedHint } from '../lib/fanPublic';
import { fanPath, profileForLight } from '../lib/fanPublic';
import { useWrapped } from '../lib/design';

export function LightPanel({ light, mine }: { light: LightPoint; mine?: boolean }) {
  const { close, open, discover, map } = useApp();
  // Opens complete at once when the details are already known (seen before, from a list, or from a shared link);
  // otherwise a quiet placeholder with what the map already knows, and the rest fades in when it arrives.
  const [d, setD] = useState<LightDetail | null | 'missing' | 'error'>(() => DET.get(light.id) ?? null);
  const [fresh, setFresh] = useState(false);   // true when the details arrived after opening: fade them in
  const [attempt, setAttempt] = useState(0);
  const [reported, setReported] = useState<0 | 1 | 2>(0);
  const [fan, setFan] = useState<{light:string;profile:string}|null>(null);
  const [linkedHere, setLinkedHere] = useState(false);   // set after mount from a local hint, so the pre-rendered HTML hydrates cleanly
  useEffect(()=>{ setLinkedHere(FAN_IDENTITY && !!d && typeof d==='object' && linkedHint(d.id)); },[d]);
  useEffect(()=>{
    if(!FAN_IDENTITY || !d || typeof d!=='object' || d.status!=='published') return;
    const c=new AbortController();
    profileForLight(d.id,c.signal).then(p=>{if(!c.signal.aborted)setFan(p?{light:d.id,profile:p}:null);}).catch(()=>{});
    return ()=>c.abort();
  },[d]);
  useEffect(() => {
    const known = DET.get(light.id);
    if (known) { setD(known); return; }
    setD(null);
    let live = true;
    details(light.id)
      .then((x) => { if (live) { setFresh(true); setD(isDetail(x) ? x : 'missing'); } })
      .catch(() => live && setD('error'));   // a network problem is not "removed"
    return () => { live = false; };
  }, [light.id, attempt]);
  const wrapped = useWrapped(light.id, d && typeof d === 'object' ? (d as LightDetail).at : undefined);   // Christmas lightstick
  useEffect(() => { if (d && typeof d === 'object') document.title = `${d.name || 'A BSB Army fan'} · ${cname(d.country)} | Millennium Lights`; }, [d]);

  if (d === 'missing') return (<><SheetHead title="This lightstick isn’t available" onClose={close} /><div className="sh-b"><p className="prose" style={{ color: '#c9d5ea', margin: 0 }}>It may have been removed.</p></div></>);
  if (d === 'error') return (
    <>
      <SheetHead title="Couldn’t load this lightstick" onClose={close} />
      <div className="sh-b">
        <p className="prose" style={{ color: '#c9d5ea', margin: '0 0 14px' }}>Check your connection and try again.</p>
        <button className="ghost" onClick={() => setAttempt((a) => a + 1)}>Try again</button>
      </div>
    </>
  );
  if (!d) return (   // placeholder: same layout as the real card, nothing that could be mistaken for content
    <>
      <SheetHead title={<span className="sk sk-title" aria-hidden="true" />} onClose={close} />
      <div className="sh-b" aria-busy="true">
        <span className="sr" role="status">Opening this lightstick…</span>
        <div className="ld">
          <LightStick color={light.color} />
          <div>
            <div className="meta">{cname(light.country)}</div>
            <div className="meta">Lit on {dateStr(light.at)}</div>
            <div className="sk-msg" aria-hidden="true"><span className="sk" /><span className="sk" /><span className="sk sk-short" /></div>
          </div>
        </div>
        <div className="acts" aria-hidden="true"><span className="sk sk-btn" /><span className="sk sk-btn" /></div>
      </div>
    </>
  );
  const isMine = mine || mineStore.all().some((x) => x.id === d.id);
  const where = [d.city, cname(d.country)].filter(Boolean).join(', ');
  const report = () => {
    if (reported === 0) return setReported(1);
    store.report(d.id).then(() => toast('Thanks — a moderator will take a look.')).catch(() => toast('Could not send the report. Try again later.'));
    setReported(2);
  };
  const canEdit = isMine && mineStore.all().some((x) => x.id === d.id && x.token);
  return (
    <>
      <SheetHead title={d.name || 'A BSB Army fan'} onClose={close} />
      <div className={'sh-b' + (fresh ? ' ld-in' : '')}>
        <div className="ld">
          <LightStick color={d.color} wrapped={wrapped} />
          <div>
            <div className="meta">{where}</div>
            {d.since ? <div className="meta">Fan since {d.since}</div> : null}
            <div className="meta">Lit on {dateStr(d.at)}</div>
            <p className="msg">{d.msg}</p>
          </div>
        </div>
        {isMine && milestoneFor(d.id) ? (
          <button className="ms-badge" onClick={() => open({ kind: 'milestone-mine', t: milestoneFor(d.id)!.threshold, id: d.id })}>
            ✦ You lit our {ordinal(milestoneFor(d.id)!.threshold)} light — see your milestone card
          </button>
        ) : null}
        {FAN_IDENTITY && fan?.light===d.id && <a className="fan-light-link" href={fanPath(fan.profile)}>View fan profile <span aria-hidden="true">↗</span></a>}
        {FAN_IDENTITY && canEdit && <a className="fan-light-link fan-light-private" href="/i-was-there?tab=my-shows&account=1">{fan?.light===d.id||linkedHere?'My concert diary':'Add my concerts to this light'} <span aria-hidden="true">↗</span></a>}
        {canEdit && <button className="link" onClick={() => open({ kind: 'find', manage: true })}>Manage my lightsticks</button>}
        {canEdit ? <Sparks id={d.id} onShare={() => open({ kind: 'share', light: d })} /> : null}
        <div className="acts">
          <button className="ghost" onClick={() => open({ kind: 'share', light: d })}>Share</button>
          {canEdit
            ? <button className="ghost" onClick={() => open({ kind: 'edit', id: d.id })}>Edit my lightstick</button>
            : <button className="ghost" onClick={() => discover(d.id)}>Discover another light</button>}
        </div>
        <p style={{ margin: '14px 0 0', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <button className="link" onClick={() => { close(); map.current?.reset(); }}>Back to the world</button>
          {canEdit ? <button className="link" onClick={() => discover(d.id)}>Discover another light</button> : null}
          {isMine ? null : <button className="link" disabled={reported === 2} onClick={report}>{reported === 0 ? 'Report' : reported === 1 ? 'Report this message?' : 'Reported'}</button>}
        </p>
      </div>
    </>
  );
}

/**
 * Top Sharers, for the owner only: how many new lights their shared link inspired (always, whether or not they
 * take part in the public ranking), and the choice to take part in it. Hidden if it can't be loaded (the rest of the panel never waits for it).
 */
function Sparks({ id, onShare }: { id: string; onShare: () => void }) {
  const [s, setS] = useState<Spark | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    store.mySparks(mineStore.all()).then((a) => { if (live) setS(a.find((x) => x.id === id) || null); }).catch(() => { /* optional */ });
    return () => { live = false; };
  }, [id]);
  if (!s) return null;
  const token = mineStore.all().find((x) => x.id === id)?.token || '';
  const toggle = async (on: boolean) => {
    setSaving(true); setS({ ...s, public: on });
    try { if (!(await store.setSharerPublic(id, token, on))) throw 0; toast(on ? 'You’re in Top Sharers. It can take up to 5 minutes to show.' : 'You’ve left Top Sharers. Your name disappears within 5 minutes.'); }
    catch { setS({ ...s, public: !on }); toast('Could not save that. Try again later.'); }
    setSaving(false);
  };
  if (!s.inspired) return (
    <p className="inspired">
      Every fan who lights a lightstick from your shared link will be counted here.{' '}
      <button className="link" onClick={onShare}>Share your light</button>
    </p>
  );
  return (
    <div className="inspired">
      <p>✦ Because of you, <b>{fmt(s.inspired)}</b> more {s.inspired === 1 ? 'light is' : 'lights are'} shining around the world.</p>
      <button className="link" onClick={onShare}>Share your light again</button>
      <label className="toggle">
        <input type="checkbox" checked={s.public} disabled={saving} onChange={(e) => toggle(e.target.checked)} />
        Take part in Top Sharers (shows my name)
      </label>
    </div>
  );
}
