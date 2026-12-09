import { validDate } from '../../src/concerts/domain';
export function providerDate(raw: string) {
  const iso = raw.split('-').reverse().join('-');
  if (!/^\d\d-\d\d-\d{4}$/.test(raw) || !validDate(iso)) throw Error('Invalid eventDate');
  return iso;
}
// Transport injection permits contract testing without an API key or persistent provider storage.
// Enabling live access requires a separate reviewed license and artist identity decision.
export async function* providerPages(
  request: (page: number, signal: AbortSignal) => Promise<Response>,
  first = 1,
  max = 10,
  wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))
) {
  if (!Number.isInteger(first) || first < 1 || !Number.isInteger(max) || max < 1 || max > 100)
    throw Error('Invalid page range');
  for (let page = first; page < first + max; page++) {
    let res: Response;
    for (let retry = 0; ; retry++) {
      try {
        res = await request(page, AbortSignal.timeout(8000));
      } catch {
        if (retry === 2) throw Error('Network failure. Resume page ' + page);
        await wait(250 * 2 ** retry);
        continue;
      }
      if (res.ok) break;
      if (![429, 500, 502, 503, 504].includes(res.status) || retry === 2)
        throw Error('Provider ' + res.status + '. Resume page ' + page);
      const header = res.headers.get('Retry-After');
      const delay = header
        ? /^\d+$/.test(header)
          ? Number(header) * 1000
          : Date.parse(header) - Date.now()
        : 250 * 2 ** retry;
      if (!Number.isFinite(delay) || delay > 10000) throw Error('Retry later. Resume page ' + page);
      await wait(Math.max(0, delay));
    }
    const data = await res.json();
    if (!Array.isArray(data.setlist) || data.setlist.length > 100)
      throw Error('Invalid provider page ' + page);
    yield data.setlist.map((s: any) => ({
      externalId: s.id,
      revision: s.versionId,
      localDate: providerDate(s.eventDate),
      sourceUrl: s.url,
      tour: s.tour?.name ?? null,
      venueId: s.venue?.id ?? null,
      venue: s.venue?.name ?? null,
      city: s.venue?.city?.name ?? null,
      country: s.venue?.city?.country?.code ?? null,
    }));
    if (!data.setlist.length || page * data.itemsPerPage >= data.total) return;
  }
}
