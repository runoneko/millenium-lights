import { validate, schedule, type Candidate } from './records';
import history from './reviewed-history.json';
import queue from './history-review-queue.json';

// This validates a whole manifest before any database connection is attempted.
export function checkBatch(rows: Candidate[], reviewOnly = false) {
  const ids = new Set<string>(), sources = new Set<string>();
  const venues = new Map<string, Set<string>>();
  const years: Record<string, number> = {};
  for (const row of rows) {
    validate(row);
    if (row.provider === 'fixture' || row.provider === 'setlistfm') throw Error('Only independent/official facts allowed in this batch');
    if (reviewOnly ? (row.verified || row.published || row.status !== 'unconfirmed') : (!row.verified || !row.published || !['completed','scheduled'].includes(row.status))) throw Error('Unexpected review state: ' + row.publicId);
    if (ids.has(row.publicId)) throw Error('Duplicate public ID: ' + row.publicId);
    ids.add(row.publicId);
    const source = row.provider + '/' + row.externalId;
    if (sources.has(source)) throw Error('Duplicate source identity: ' + source);
    sources.add(source);
    const day = row.venueId + '/' + row.localDate;
    const labels = venues.get(day) || new Set<string>();
    const label = row.label || '';
    if (labels.has(label) || labels.has('') || (!label && labels.size)) throw Error('Ambiguous same-venue performance: ' + day);
    labels.add(label); venues.set(day, labels);
    const year = row.localDate.slice(0, 4); years[year] = (years[year] || 0) + 1;
  }
  return { rows: rows.length, venues: new Set(rows.map(r => r.venueId)).size, countries: new Set(rows.map(r => r.country)).size, years };
}
export function catalogBatch() {
  const reviewed = history.records as Candidate[], pending = queue.records as Candidate[];
  const all = [...schedule(), ...reviewed];
  const publicSummary = checkBatch(all), pendingSummary = checkBatch(pending, true);
  const ids = new Set(all.map(r => r.publicId));
  const days = new Set(all.map(r => r.venueId + '/' + r.localDate));
  for (const r of pending) if (ids.has(r.publicId) || days.has(r.venueId + '/' + r.localDate)) throw Error('Review queue overlaps published catalog: ' + r.publicId);
  return { all, reviewed, pending, publicSummary, pendingSummary };
}

// Export trusted, reviewed data only. This is insert-only, idempotent and aborts on
// identity conflicts rather than editing a show that may already have fan diaries.
// A real Supabase operator must review and run the transaction manually.
export function seedSQL(rows: Candidate[], commit = false) {
  checkBatch(rows);
  const json = JSON.stringify(rows);
  if (json.includes('$ml_batch$')) throw Error('Invalid SQL delimiter in source data');
  return `-- Millennium Lights reviewed concert catalog. ${commit ? 'APPLY' : 'DRY RUN (ROLLBACK)'}.
-- Run only against an isolated, migrated Supabase test project first.
-- No credentials, account changes, grants, schema changes, or write-gate changes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
select pg_advisory_xact_lock(hashtext('concert-operator-import'));
create temporary table ml_catalog_batch on commit drop as
select * from jsonb_to_recordset($ml_batch$${json}$ml_batch$::jsonb) as r(
 "publicId" text, provider text, "externalId" text, "venueId" text, venue text, city text, country text,
 tour text, aliases text, "localDate" date, "localTime" time, timezone text, label text, status text,
 "sourceUrl" text, "checkedAt" date, verified boolean, published boolean, review text
);
do $guard$
begin
 if exists (select from ml_catalog_batch b join concert.sources x on x.provider=b.provider and x.external_id=b."externalId" join concert.shows s on s.id=x.show_id where s.public_id<>b."publicId") then
   raise exception 'Source identity conflict; rollback';
 end if;
 if exists (select from ml_catalog_batch b join concert.shows s on s.public_id=b."publicId"
   left join concert.sources x on x.show_id=s.id and x.provider=b.provider and x.external_id=b."externalId"
   where x.show_id is null or (s.venue_id,s.local_date,s.label,s.country,s.status,s.verified,s.published) is distinct from (b."venueId",b."localDate",b.label,b.country,b.status,b.verified,b.published)) then
   raise exception 'Existing show differs; review manually, no overwrite';
 end if;
 if exists (select from ml_catalog_batch b join concert.shows s on s.venue_id=b."venueId" and s.local_date=b."localDate" and s.public_id<>b."publicId" and (s.label is null or b.label is null or s.label=b.label)) then
   raise exception 'Overlapping performance; review manually';
 end if;
end $guard$;
create temporary table ml_catalog_new on commit drop as
select b.* from ml_catalog_batch b where not exists (select from concert.shows s where s.public_id=b."publicId");
insert into concert.shows(public_id,venue_id,venue,city,country,tour,aliases,local_date,local_time,timezone,label,status,source_url,checked_at,verified,published)
select "publicId","venueId",venue,city,country,tour,coalesce(aliases,''),"localDate","localTime",timezone,label,status,"sourceUrl","checkedAt",verified,published from ml_catalog_new;
insert into concert.sources(provider,external_id,show_id)
select b.provider,b."externalId",s.id from ml_catalog_new b join concert.shows s on s.public_id=b."publicId";
insert into concert.audit(subject,action,reason)
select s.id,'create',b.review from ml_catalog_new b join concert.shows s on s.public_id=b."publicId";
select (select count(*) from ml_catalog_batch) as reviewed_rows, (select count(*) from ml_catalog_new) as new_rows,
 (select count(*) from ml_catalog_batch)-(select count(*) from ml_catalog_new) as unchanged_rows;
${commit ? 'commit;' : 'rollback;'}
`;
}
