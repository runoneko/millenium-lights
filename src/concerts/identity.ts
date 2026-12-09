import { sessionClient, endpoint, publicKey } from './api';
import { fanId } from '../lib/fanPublic';
import type { Show } from './domain';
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
// Coordinate guest creation with other tabs where Web Locks are supported.
export function withBrowserAuthLock<T>(task:()=>Promise<T>):Promise<T> {
  return typeof navigator!=='undefined' && navigator.locks ? navigator.locks.request('ml_fan_auth_action',task) : task();
}
// PKCE callback state is local to this browser. Never use URL fragments carrying bearer tokens.
const flowKey = 'ml_fan_email_flow';
type Flow = { kind: 'login'|'link'; actor: string | null; path: string; at: number };
export function beginEmailFlow(kind: Flow['kind'], actor: string | null, path: string) {
  if (path !== '/i-was-there?tab=my-shows' && !/^\/concerts-and-events\/show\/[a-z0-9][a-z0-9-]{2,63}$/.test(path)) throw Error('Invalid sign-in destination.');
  if (kind === 'link' && (!actor || !fanId.test(actor))) throw Error('Session unavailable.');
  const flow: Flow = {kind,actor,path,at:Date.now()};
  localStorage.setItem(flowKey, JSON.stringify(flow));
  return location.origin + path;
}
export function clearEmailFlow() { try { localStorage.removeItem(flowKey); } catch {} }
export async function finishEmailFlow(cleanPath: string, onVerified: (actor: string)=>void): Promise<string> {
  const params = new URLSearchParams(location.search);
  if (!params.has('code') && !params.has('error') && !params.has('error_code') && !params.has('error_description')) return '';
  const code = params.get('code');
  // Strip secrets before analytics, rendering or external links.
  history.replaceState(null,'',cleanPath);
  let flow: Flow | null = null;
  try { flow = JSON.parse(localStorage.getItem(flowKey)||'null'); } catch {}
  clearEmailFlow();
  if (!code || !flow || !['login','link'].includes(flow.kind) || flow.path !== cleanPath || Date.now()-flow.at>3600000 || flow.at>Date.now()) return 'Email link expired or opened in a different browser. Please request a new link.';
  try {
    const c=sessionClient();
    const { data: prior }=await c.auth.getSession();
    const old=prior.session?.user.id ?? null;
    if ((flow.kind==='link' && old!==flow.actor) || (flow.kind==='login' && old!==null)) return 'Your local session changed. No account was switched. Please request a new link.';
    const { data,error }=await c.auth.exchangeCodeForSession(code);
    if (error || !data.user) throw Error('Invalid link');
    if (flow.kind==='link' && data.user.id!==flow.actor) {
      await c.auth.signOut({scope:'local'});
      return 'Unexpected account after verification. Please recover your diary using your original email.';
    }
    if (data.user.is_anonymous || !data.user.email_confirmed_at) return 'Email confirmation is not complete. Please check My Shows and try again.';
    if (flow.kind==='login') onVerified(data.user.id);
    return flow.kind==='link' ? 'Email verified. You can now access this diary from another device.' : 'You are signed in.';
  } catch { return 'Could not verify the email link. Please request a new one in this browser.'; }
}
