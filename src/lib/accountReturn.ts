// Where the account page's Back link returns to. The concert pages send no referrer (privacy), so the account icon
// remembers the page it was tapped on, for this tab only. Only same-site paths are ever accepted.
const KEY = 'ml_account_from';
const ok = (p: unknown): p is string => typeof p === 'string' && /^\/(?!\/)[^\s\\]*$/.test(p) && !p.includes('tab=account') && p.length < 300;
export function rememberAccountReturn() { try { const p = location.pathname + location.search; if (ok(p)) sessionStorage.setItem(KEY, p); } catch { /* storage off */ } }
export function accountReturn(): { href: string; label: string } {
  let p: string | null = null; try { p = sessionStorage.getItem(KEY); } catch { /* storage off */ }
  if (!ok(p)) return { href: '/', label: 'Back to the map' };
  const path = p.split('?')[0];
  return { href: p, label: path === '/' || path === '/about' ? 'Back to the map' : path.startsWith('/i-was-there') || path.startsWith('/concerts-and-events') ? 'Back to I Was There' : 'Back' };
}
