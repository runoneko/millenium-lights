// The last few uncaught errors on this page, kept in memory only, so an issue report can include them.
// No network, no storage. Messages are scrubbed again on the server.
const recent: string[] = [];
const push = (m: unknown) => { const s = String(m ?? '').slice(0, 200); if (s) { recent.push(s); if (recent.length > 5) recent.shift(); } };
export function watchErrors() {
  if (typeof window === 'undefined' || (window as any).__mlErrors) return;
  (window as any).__mlErrors = true;
  addEventListener('error', (e) => push(e.message));
  addEventListener('unhandledrejection', (e) => push((e.reason as Error)?.message ?? e.reason));
}
export const recentErrors = () => recent.slice();
