// TEMPORARY · IP diagnostics for Edge Functions (read-only, no database, no secrets).
// Deploy:  supabase functions deploy diag-ip --no-verify-jwt   ·   Delete after the test:  supabase functions delete diag-ip
// Call:    .../functions/v1/diag-ip?mine=<your public IP>&probe=203.0.113.7
const mask = (v: string | null) => !v ? null : /^\d{1,3}(\.\d{1,3}){3}$/.test(v) ? v.split('.').slice(0, 2).join('.') + '.x.x'
  : v.includes(':') ? v.split(':').slice(0, 2).join(':') + ':…' : `(not an IP, ${v.length} chars)`;
Deno.serve((req) => {
  const u = new URL(req.url), mine = u.searchParams.get('mine'), probe = u.searchParams.get('probe');
  const view = (v: string | null) => v === null ? null : { masked: mask(v.trim()), is_mine: v.trim() === mine, is_probe: v.trim() === probe };
  const xff = (req.headers.get('x-forwarded-for') ?? '').split(',').filter(Boolean).map((p, i) => ({ pos: i + 1, ...view(p) }));
  const other: Record<string, unknown> = {};
  for (const k of ['x-real-ip', 'cf-connecting-ip', 'x-envoy-external-address', 'true-client-ip', 'x-client-ip']) if (req.headers.has(k)) other[k] = view(req.headers.get(k));
  return new Response(JSON.stringify({ xff_parts: xff, other_headers: other, header_names: [...req.headers.keys()].sort() }, null, 2),
    { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
});
