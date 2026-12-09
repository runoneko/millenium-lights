import { readFile, stat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import pg from 'pg';
import { schedule, validate, type Candidate } from './catalog/records';
import { licensedCandidates, permissionFile, type Permission } from './catalog/rights';
import { localDatabase } from './catalog/local';

const { values } = parseArgs({
  options: {
    file: { type: 'string' },
    rights: { type: 'string' },
    'setlist-page': { type: 'string' },
    pages: { type: 'string' },
    apply: { type: 'boolean' },
    'dry-run': { type: 'boolean' },
    fixtures: { type: 'boolean' },
  },
});
if (values.apply && values['dry-run']) throw Error('Choose apply or dry-run');
const fixtures = Boolean(values.fixtures);
if (fixtures && (process.env.NODE_ENV === 'production' || !values.file))
  throw Error('Fixtures require local input');
let grant: Permission | undefined;
async function input(): Promise<Candidate[]> {
  if (values.rights) grant = await permissionFile(values.rights);
  if (values['setlist-page']) {
    if (!grant || values.file || fixtures)
      throw Error('Licensed operator mode requires an explicit rights record');
    return licensedCandidates(
      grant,
      process.env.SETLISTFM_API_KEY,
      Number(values['setlist-page']),
      Number(values.pages || 1)
    );
  }
  if (!values.file) return schedule();
  if ((await stat(values.file)).size > 2_000_000) throw Error('Input exceeds 2 MB');
  const d = JSON.parse(await readFile(values.file, 'utf8'));
  if (d.version !== 1 || !Array.isArray(d.records) || d.records.length > 2000)
    throw Error('Expected version 1 and at most 2000 records');
  return d.records;
}
const fields = [
  'venue_id',
  'venue',
  'city',
  'country',
  'tour',
  'aliases',
  'local_date',
  'local_time',
  'timezone',
  'label',
  'status',
  'source_url',
  'checked_at',
  'verified',
  'published',
  'artist',
] as const;
async function reconcile(db: pg.Client, r: Candidate) {
  const data = [
    r.venueId,
    r.venue,
    r.city,
    r.country,
    r.tour ?? null,
    r.aliases ?? '',
    r.localDate,
    r.localTime ?? null,
    r.timezone ?? null,
    r.label ?? null,
    r.status,
    r.sourceUrl,
    r.checkedAt,
    r.verified,
    r.published,
    r.provider === 'fixture' ? 'Local Test Artist' : 'Backstreet Boys',
  ];
  const source = (
    await db.query(
      'select s.*, x.revision from concert.sources x join concert.shows s on s.id=x.show_id where provider=$1 and external_id=$2 for update of s',
      [r.provider, r.externalId]
    )
  ).rows[0];
  if (source && source.public_id !== r.publicId) throw Error('Conflict: mapped identity changed');
  if (!source && (await db.query('select 1 from concert.shows where public_id=$1', [r.publicId])).rowCount)
    throw Error('Conflict: public identity already exists');
  const overlap = await db.query(
    'select 1 from concert.shows where local_date=$1 and venue_id=$2 and public_id<>$3 and (label is null or $4::text is null or label=$4)',
    [r.localDate, r.venueId, r.publicId, r.label ?? null]
  );
  if (overlap.rowCount) throw Error('Conflict: ambiguous performances at same venue');
  if (source && source.local_date !== r.localDate && r.correction !== 'reschedule')
    throw Error('Conflict: confirm same-performance reschedule');
  const params = data.map((_, i) => '$' + (i + 2));
  let result: string;
  if (!source) {
    const row = await db.query(
      'insert into concert.shows(public_id,' +
        fields.join(',') +
        ') values($1,' +
        params.join(',') +
        ') returning id',
      [r.publicId, ...data]
    );
    await db.query(
      'insert into concert.sources(provider,external_id,show_id,revision,permission_ref) values($1,$2,$3,$4,$5)',
      [
        r.provider,
        r.externalId,
        row.rows[0].id,
        r.revision ?? null,
        r.provider === 'setlistfm' ? grant.reference : null,
      ]
    );
    result = 'create';
  } else {
    const assignments = fields.map((f, i) => f + '=' + params[i]).join(',');
    const row = await db.query(
      'update concert.shows set ' +
        assignments +
        ' where id=$1 and (' +
        fields.join(',') +
        ') is distinct from (' +
        params.join(',') +
        ')',
      [source.id, ...data]
    );
    const rev = await db.query(
      'update concert.sources set revision=$3 where provider=$1 and external_id=$2 and revision is distinct from $3',
      [r.provider, r.externalId, r.revision ?? null]
    );
    result = row.rowCount || rev.rowCount ? 'update' : 'unchanged';
  }
  if (r.replacementOf) {
    const old = await db.query(
      "select id,replacement_id from concert.shows where public_id=$1 and status='cancelled' for update",
      [r.replacementOf]
    );
    if (!old.rowCount || r.replacementOf === r.publicId)
      throw Error('Conflict: replacement requires a distinct cancelled performance');
    if (
      old.rows[0].replacement_id &&
      !(
        await db.query('select 1 from concert.shows where id=$1 and public_id=$2', [
          old.rows[0].replacement_id,
          r.publicId,
        ])
      ).rowCount
    )
      throw Error('Conflict: conflicting replacement identity');
    const link = await db.query(
      'update concert.shows old set replacement_id=s.id from concert.shows s where old.id=$1 and s.public_id=$2 and old.replacement_id is distinct from s.id',
      [old.rows[0].id, r.publicId]
    );
    if (link.rowCount && result === 'unchanged') result = 'update';
  }
  if (result !== 'unchanged')
    await db.query(
      'insert into concert.audit(subject,action,reason) select id,$2,$3 from concert.shows where public_id=$1',
      [r.publicId, result, r.review]
    );
  return result;
}
async function main() {
  const dbUrl = localDatabase();
  const rows = await input();
  pg.types.setTypeParser(1082, (value) => value);
  const db = new pg.Client({ connectionString: dbUrl, connectionTimeoutMillis: 3000 });
  await db.connect();
  const counts = { create: 0, update: 0, unchanged: 0, conflict: 0, rejected: 0 },
    coverage: Record<string, number> = {};
  try {
    await db.query('begin');
    await db.query("select pg_advisory_xact_lock(hashtext('concert-operator-import'))");
    for (const [index, r] of rows.entries()) {
      await db.query('savepoint candidate');
      try {
        validate(r, fixtures, !!grant);
        const outcome = await reconcile(db, r);
        counts[outcome]++;
        const key = [
          r.provider,
          r.localDate.slice(0, 4),
          r.country,
          r.status,
          r.verified && r.published ? 'public' : 'review',
        ].join('/');
        coverage[key] = (coverage[key] || 0) + 1;
      } catch (e) {
        await db.query('rollback to savepoint candidate');
        const message = String(e instanceof Error ? e.message : e);
        const conflict = message.startsWith('Conflict:');
        counts[conflict ? 'conflict' : 'rejected']++;
        console.error('Row', index + 1, conflict ? message : message.slice(0, 120));
      }
      await db.query('release savepoint candidate');
    }
    const apply = values.apply && !counts.conflict && !counts.rejected;
    await db.query(apply ? 'commit' : 'rollback');
    console.log(JSON.stringify({ applied: Boolean(apply), counts, coverage }, null, 2));
    if (counts.conflict || counts.rejected) process.exitCode = 2;
  } finally {
    await db.end();
  }
}
main().catch((e) => {
  console.error('Import failed:', e.code || e.message);
  process.exitCode = 1;
});
