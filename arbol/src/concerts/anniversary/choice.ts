// "My first concert" is chosen by the person and kept on this device only (nothing is sent anywhere, no table, no RPC).
// Another browser or device starts without a choice. Storage can be blocked (private mode), so every access is guarded.
const key = (actor: string) => 'ml_first_concert:' + actor;
export function readFirst(actor: string): string | null {
  try { return localStorage.getItem(key(actor)) || null; } catch { return null; }
}
export function saveFirst(actor: string, id: string | null): void {
  try { if (id) localStorage.setItem(key(actor), id); else localStorage.removeItem(key(actor)); } catch { /* choice lasts for this visit only */ }
}
