import { CHECKED, OFFICIAL, SPHERE, HOMECOMING } from '../tour';
import ids from './schedule-ids.json';
import { safeSource, showId, validDate, type Status } from '../../src/concerts/domain';

export interface Candidate {
  publicId: string;
  provider: 'official' | 'independent' | 'fixture' | 'setlistfm';
  externalId: string;
  revision?: string;
  venueId: string;
  venue: string;
  city: string;
  country: string;
  tour?: string;
  aliases?: string;
  localDate: string;
  localTime?: string;
  timezone?: string;
  label?: string;
  status: Status;
  sourceUrl: string;
  checkedAt: string;
  verified: boolean;
  published: boolean;
  review: string;
  correction?: 'reschedule' | 'metadata';
  replacementOf?: string;
}
const zones: Record<string, [string, string]> = {
  'las-vegas-sphere': ['US', 'America/Los_Angeles'],
  toronto: ['CA', 'America/Toronto'],
  'mexico-city': ['MX', 'America/Mexico_City'],
  london: ['GB', 'Europe/London'],
  vienna: ['AT', 'Europe/Vienna'],
  amsterdam: ['NL', 'Europe/Amsterdam'],
  berlin: ['DE', 'Europe/Berlin'],
  zurich: ['CH', 'Europe/Zurich'],
  hamburg: ['DE', 'Europe/Berlin'],
  munich: ['DE', 'Europe/Berlin'],
};
export function schedule(): Candidate[] {
  return [SPHERE, ...HOMECOMING].flatMap((stop) =>
    stop.dates.map((localDate) => {
      const publicId = ids[stop.id]?.[localDate];
      if (!publicId) throw Error('Assign a stable ID to the reviewed performance');
      const [country, timezone] = zones[stop.id];
      return {
        publicId,
        provider: 'official',
        externalId: publicId,
        localDate,
        timezone,
        venueId: stop.id,
        venue: stop.venue,
        city: stop.city,
        country,
        tour: stop.show,
        aliases: stop.local || '',
        status: 'scheduled',
        sourceUrl: OFFICIAL,
        checkedAt: CHECKED,
        verified: true,
        published: true,
        review: 'Official listing checked against city and date on ' + CHECKED,
      };
    })
  );
}
const statuses = ['scheduled', 'completed', 'postponed', 'cancelled', 'unconfirmed'];
export function validate(r: Candidate, fixtures = false, retentionGranted = false) {
  if (!r || typeof r !== 'object') throw Error('Expected performance object');
  for (const [key, max] of Object.entries({
    publicId: 64,
    externalId: 120,
    venueId: 120,
    venue: 160,
    city: 100,
    country: 2,
    review: 240,
  })) {
    if (typeof r[key] !== 'string' || !r[key].trim() || r[key].length > max || /[\p{Cc}]/u.test(r[key]))
      throw Error('Invalid ' + key);
  }
  if (!showId.test(r.publicId) || !/^[a-zA-Z0-9_.:-]+$/.test(r.externalId) || !/^[A-Z]{2}$/.test(r.country))
    throw Error('Invalid identity or country');
  if (
    !['official', 'independent', 'fixture', 'setlistfm'].includes(r.provider) ||
    !statuses.includes(r.status)
  )
    throw Error('Invalid source or status');
  const providerHost = /(^|\.)setlist\.fm$/i.test(new URL(r.sourceUrl).hostname);
  if ((r.provider === 'setlistfm' || providerHost) && !retentionGranted)
    throw Error('Written retention permission required');
  if ((r.provider === 'setlistfm') !== providerHost) throw Error('Source attribution mismatch');
  if (
    (r.provider === 'fixture' ||
      r.publicId.startsWith('fixture-') ||
      new URL(r.sourceUrl).hostname.endsWith('.invalid')) &&
    !fixtures
  )
    throw Error('LOCAL TEST DATA');
  if ((r.provider === 'fixture') !== r.publicId.startsWith('fixture-'))
    throw Error('Fixture namespace mismatch');
  if (!validDate(r.localDate) || !validDate(r.checkedAt) || !safeSource(r.sourceUrl))
    throw Error('Invalid date or source URL');
  if (typeof r.verified !== 'boolean' || typeof r.published !== 'boolean' || (r.published && !r.verified))
    throw Error('Invalid review state');
  for (const [key, max] of Object.entries({
    aliases: 240,
    tour: 180,
    label: 80,
    timezone: 80,
    revision: 120,
  })) {
    if (r[key] != null && (typeof r[key] !== 'string' || r[key].length > max || /[\p{Cc}]/u.test(r[key])))
      throw Error('Invalid ' + key);
  }
  if (r.timezone) new Intl.DateTimeFormat('en', { timeZone: r.timezone });
  if (r.localTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.localTime)) throw Error('Invalid local time');
  if (r.localTime && r.timezone) {
    // Count the instants matching this wall time around the event, including DST folds and gaps.
    const wall = Date.parse(r.localDate + 'T' + r.localTime + ':00Z');
    const fmt = new Intl.DateTimeFormat('sv-SE', {
      timeZone: r.timezone,
      dateStyle: 'short',
      timeStyle: 'short',
    });
    const offsetAt = (ms: number) => Date.parse(fmt.format(ms).replace(' ', 'T') + ':00Z') - ms;
    const offsets = new Set([offsetAt(wall - 86400000), offsetAt(wall + 86400000)]);
    const matches = [...offsets].filter((o) => fmt.format(wall - o) === r.localDate + ' ' + r.localTime);
    if (matches.length !== 1) throw Error('Ambiguous or nonexistent local time requires review');
  }
}
