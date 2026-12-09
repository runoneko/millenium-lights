import { readFile, stat } from 'node:fs/promises';
import { validDate } from '../../src/concerts/domain';
import { providerPages } from './provider';
import type { Candidate } from './records';

export interface Permission {
  reference: string;
  artistMbid: string;
  expires: string;
  approvedBy: string;
  persistentStorage: true;
  project: 'Millennium Lights';
  provider: 'setlistfm';
}
export function permission(value: Permission, today = new Date().toISOString().slice(0, 10)): Permission {
  if (
    value?.project !== 'Millennium Lights' ||
    value.provider !== 'setlistfm' ||
    value.persistentStorage !== true ||
    !validDate(value.expires) ||
    value.expires < today ||
    !value.approvedBy?.trim() ||
    !/^[-A-Za-z0-9._/]{1,160}$/.test(value.reference) ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value.artistMbid)
  )
    throw Error('Valid written permission for this project and retention is required');
  return value;
}
export async function permissionFile(path: string) {
  if ((await stat(path)).size > 8192) throw Error('Oversized permission record');
  return permission(JSON.parse(await readFile(path, 'utf8')));
}
export async function licensedCandidates(
  grant: Permission,
  key: string,
  first: number,
  max: number,
  request: typeof fetch = fetch
): Promise<Candidate[]> {
  permission(grant);
  if (!key) throw Error('Server-only SETLISTFM_API_KEY is required');
  const base = 'https://api.setlist.fm/rest/1.0/artist/' + grant.artistMbid;
  const headers = { Accept: 'application/json', 'x-api-key': key };
  const artist = await request(base, { headers, redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!artist.ok) throw Error('Artist verification failed');
  const a = await artist.json();
  if (a.mbid !== grant.artistMbid || a.name !== 'Backstreet Boys') throw Error('Artist evidence mismatch');
  const candidates: Candidate[] = [];
  for await (const page of providerPages(
    (p, signal) => request(base + '/setlists?p=' + p, { headers, signal, redirect: 'error' }),
    first,
    max
  )) {
    for (const s of page) {
      candidates.push({
        provider: 'setlistfm',
        publicId: 'sf-' + s.externalId,
        externalId: s.externalId,
        revision: s.revision,
        localDate: s.localDate,
        venueId: s.venueId,
        venue: s.venue,
        city: s.city,
        country: s.country,
        tour: s.tour,
        sourceUrl: s.sourceUrl,
        checkedAt: new Date().toISOString().slice(0, 10),
        status: 'unconfirmed',
        verified: false,
        published: false,
        review: 'Review queue under permission ' + grant.reference,
      });
    }
  }
  return candidates;
}
