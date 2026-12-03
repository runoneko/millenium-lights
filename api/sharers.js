// GET /api/sharers → Top Sharers: the 10 fans whose shared links inspired the most new lights.
//
// A shared cache in front of Supabase (same idea as /api/points): Vercel's CDN keeps the answer for
// everyone for 5 minutes, so Supabase answers a few times an hour per region however many fans open the tab.
// No stale-while-revalidate and no browser cache on purpose: when a fan withdraws from the ranking, their name
// is gone everywhere within 5 minutes at most.
// Same format as the top_sharers() database function: [{ id|null, name|null, country, count }].
// Only those who chose to take part are listed (with their name and lightstick); everyone else is left out. Uses the public anon key, like the website itself.
//
// Environment variables: SUPABASE_URL, SUPABASE_ANON_KEY (already set for /api/points).

const CACHE = 'public, max-age=0, s-maxage=300';

export default async function handler(req, res) {
  const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
  if (!base || !key) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({ error: 'not_configured' });
  }
  try {
    const r = await fetch(`${base.replace(/\/$/, '')}/rest/v1/rpc/top_sharers`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(`Supabase responded ${r.status}`);
    const body = await r.text();
    if (!body.startsWith('[')) throw new Error('Unexpected answer');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', CACHE);
    return res.status(200).send(body);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');   // don't cache failures; the browser falls back to Supabase
    return res.status(502).json({ error: 'unavailable' });
  }
}
