import { sessionClient, endpoint, publicKey } from './api';
import { fanId } from '../lib/fanPublic';
import type { Show } from './domain';
import { validDiaryReturn } from './navigation';
export interface IdentityStatus { ready: boolean; publicId: string | null; visible: boolean; approved: boolean; lights: { id: string; name: string; status: string }[] }
export interface FanProfile { name: string; total: number; countries: number; tours: number; favorite: Show | null; items: Show[]; lights: { id: string; name: string }[] }
const errors: Record<string,string> = { LIGHT_PROOF_REQUIRED: 'This browser could not prove ownership of that lightstick.', LIGHT_ALREADY_LINKED: 'This lightstick is already linked to another diary. We cannot move it automatically.', FEATURE_DISABLED: 'New profile changes are currently paused.', PROFILE_REQUIRED: 'Choose a display name first.', RATE_LIMITED: 'Please wait a minute and try again.' };
async function privateRpc(actor: string, name: 'concert_identity_status'|'concert_identity_change', args: object, signal?: AbortSignal) {
  const { data: session } = await sessionClient().auth.getSession();
  if (session.session?.user.id !== actor) throw Error('Session changed. Please refresh.');
  const stop = new AbortController();
  const abort = () => stop.abort();
  if(signal?.aborted) abort();
  signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,10000);
  try {
    // Pin the bearer to the checked actor, including reads. No account switch can redirect the request.
    const res = await fetch(endpoint.replace(/\/$/, '') + '/rest/v1/rpc/'+name, {method:'POST', headers:{apikey:publicKey,Authorization:'Bearer '+session.session.access_token,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',referrerPolicy:'no-referrer',signal:stop.signal});
    const result = await res.json().catch(()=>null);
    if (!res.ok) throw Error(errors[result?.message] || 'Could not load or save your profile settings. Please retry.');
    return result;
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
export async function identityStatus(actor: string, signal?: AbortSignal): Promise<IdentityStatus> {
  const data=await privateRpc(actor,'concert_identity_status',{},signal);
  if(!data || !Array.isArray(data.lights)) throw Error('Could not load profile settings.');
  return data as IdentityStatus;
}
export async function identityChange(actor: string, args: {p_op: 'link'|'unlink'|'visibility'; p_light?: string; p_token?: string; p_visible?: boolean}) {
  if(await privateRpc(actor,'concert_identity_change',args)!==true) throw Error('Could not save your profile settings. Please retry.');
}
// Use a separate lock from Supabase's internal session lock. Serialize all app-level auth mutations.
let localQueue: Promise<unknown> = Promise.resolve();
export async function withBrowserAuthLock<T>(task:()=>Promise<T>):Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) return await navigator.locks.request('ml_fan_auth_action',task);
  const next = localQueue.then(task,task);
  localQueue = next.catch(()=>{});
  return next;
}
// PKCE callback state is local to this browser. Never use URL fragments carrying bearer tokens.
const flowKey = 'ml_fan_email_flow';
type Flow = { kind: 'login'|'link'; actor: string | null; path: string; at: number; owner?: string };
function currentFlow(): Flow | null {
  try {
    const f = JSON.parse(localStorage.getItem(flowKey)||'null');
    if (!f || !validDiaryReturn(f.path) || !Number.isFinite(f.at) || f.at > Date.now() || Date.now()-f.at > 3600000) return null;
    if (f.kind === 'login' && f.actor === null || f.kind === 'link' && typeof f.actor === 'string' && fanId.test(f.actor)) return f;
  } catch {}
  return null;
}
// The owner survives a reload in the requesting tab, but is not an auth credential.
let tabOwner: string | undefined;
export function authFlowOwner(): string {
  if (tabOwner) return tabOwner;
  try { tabOwner = sessionStorage.getItem('ml_fan_email_owner') || crypto.randomUUID(); sessionStorage.setItem('ml_fan_email_owner',tabOwner); }
  catch { tabOwner=crypto.randomUUID(); }
  return tabOwner;
}
export function assertNoEmailFlow() {
  if(currentFlow()) throw Error('Finish or cancel the pending email request before opening a guest diary.');
}
// Call from inside the auth lock. A different tab/form cannot overwrite an active PKCE request.
export function beginEmailFlow(kind: Flow['kind'], actor: string | null, path: string, owner?: string) {
  if (!validDiaryReturn(path)) throw Error('Invalid sign-in destination.');
  if (kind === 'link' && (!actor || !fanId.test(actor)) || kind === 'login' && actor !== null) throw Error('Session unavailable.');
  const existing = currentFlow();
  if (existing && (existing.owner !== owner || existing.kind !== kind || existing.actor !== actor || existing.path !== path)) throw Error('An email request is already active. Finish or cancel it in the original tab.');
  const flow: Flow = {kind,actor,path,at:Date.now(),owner};
  localStorage.setItem(flowKey, JSON.stringify(flow));
  return location.origin + path;
}
export function clearEmailFlow(owner?: string) {
  try {
    const f = currentFlow();
    if (owner !== undefined && f && f.owner !== owner) return;
    localStorage.removeItem(flowKey);
  } catch {}
}
export function assertEmailFlowOwner(owner: string, kind: Flow['kind'], actor: string|null) {
  const f = currentFlow();
  if (!f || f.owner !== owner || f.kind !== kind || f.actor !== actor) throw Error('This email request is no longer active. Request a new email.');
}
export async function finishEmailFlow(cleanPath: string, onVerified: (actor: string)=>void): Promise<string> {
  const params = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash?.slice(1) || '');
  if (!['code','error','error_code','error_description'].some(k=>params.has(k)) && !['access_token','refresh_token','error','error_description'].some(k=>fragment.has(k))) return '';
  const code = params.get('code');
  // Strip secrets before analytics, rendering or external links, including unexpected implicit-flow fragments.
  history.replaceState(null,'',cleanPath);
  return withBrowserAuthLock(async()=>{
    const flow = currentFlow();
    if (!code || !flow || flow.path !== cleanPath || !validDiaryReturn(cleanPath) || params.getAll('code').length!==1) return 'Email link expired or opened in a different browser. Please request a new link.';
    try {
      const c=sessionClient();
      const { data: prior }=await c.auth.getSession();
      const old=prior.session?.user.id ?? null;
      if ((flow.kind==='link' && (old!==flow.actor || !prior.session?.user.is_anonymous)) || (flow.kind==='login' && old!==null)) {
        clearEmailFlow(flow.owner);
        return 'Your local session changed. No account was switched. Please request a new link.';
      }
      const { data,error }=await c.auth.exchangeCodeForSession(code);
      if (error || !data.user) throw Error('Invalid link');
      clearEmailFlow(flow.owner);
      if (flow.kind==='link' && data.user.id!==flow.actor) {
        await c.auth.signOut({scope:'local'});
        return 'Unexpected account after verification. Please recover your diary using your original email.';
      }
      if (data.user.is_anonymous || !data.user.email_confirmed_at) {
        if (flow.kind==='login') await c.auth.signOut({scope:'local'});
        return 'Email confirmation is not complete. Please check My Shows and try again.';
      }
      if (flow.kind==='login') onVerified(data.user.id);
      return flow.kind==='link' ? 'Email verified. You can now access this diary from another device.' : 'You are signed in.';
    } catch { return 'Could not verify the email link. Please request a new one in this browser.'; }
  });
}
