// TEMPORARY · IP diagnostics on Vercel (read-only). Only answers when the env var DIAG_IP=on is set
// (set it in the Preview/Experimental environment only, then remove it and delete this file).
// 1) what Vercel sees from the browser; 2) what Supabase sees when Vercel calls it (like /api/concert-show does).
const mask = (v) => !v ? null : /^\d{1,3}(\.\d{1,3}){3}$/.test(v) ? v.split('.').slice(0, 2).join('.') + '.x.x'
  : v.includes(':') ? v.split(':').slice(0, 2).join(':') + ':…' : `(not an IP, ${v.length} chars)`;
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (process.env.DIAG_IP !== 'on') return res.status(404).end();
  const mine = String(req.query.mine || ''), probe = String(req.query.probe || '');
  const view = (v) => v == null ? null : { masked: mask(String(v).trim()), is_mine: String(v).trim() === mine, is_probe: String(v).trim() === probe };
  const xff = String(req.headers['x-forwarded-for'] || '').split(',').filter(Boolean).map((p, i) => ({ pos: i + 1, ...view(p) }));
  const other = {};
  for (const k of ['x-real-ip', 'x-vercel-forwarded-for', 'cf-connecting-ip']) if (req.headers[k] != null) other[k] = view(req.headers[k]);
  let supabase_sees = null;
  // same variables, same priority as api/concert-show.js
  const base = process.env.VITE_CONCERTS_URL || process.env.VITE_SUPABASE_URL,
    key = process.env.VITE_CONCERTS_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (base && key) {
    supabase_sees = await fetch(base.replace(/\/$/, '') + '/rest/v1/rpc/ml_diag_ip', {
      method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_mine: mine || null, p_probe: probe || null }),
    }).then((r) => r.json()).catch(() => 'rpc not reachable (diag SQL not installed?)');
  }
  res.status(200).json({ vercel_sees: { xff_parts: xff, other_headers: other }, supabase_sees_from_vercel: supabase_sees });
}
