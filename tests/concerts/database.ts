import pg from 'pg';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { localDatabase } from '../../scripts/catalog/local';
import fixtures from './fixtures/performances.json';

const base = new URL(localDatabase()),
  dbName = 'concert_test_' + randomUUID().replaceAll('-', '');
const admin = new pg.Client({ connectionString: base.href });
base.pathname = '/' + dbName;
const pool = new pg.Pool({ connectionString: base.href, max: 20 });
const A = randomUUID(),
  B = randomUUID(),
  C = randomUUID(),
  D = randomUUID();
const one = 'fixture-night-a',
  two = 'fixture-night-b',
  future = 'fixture-future-a';
let passed = 0;
async function check(title: string, run: () => Promise<void>) {
  await run();
  console.log('PASS', title);
  passed++;
}
async function as(who: string | null, sql: string, args: unknown[] = [], clientAddress?: string) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(who ? 'set local role authenticated' : 'set local role anon');
    if (who)
      await c.query("select set_config('request.jwt.claims',$1,true)", [
        JSON.stringify({ sub: who, role: 'authenticated' }),
      ]);
    if (clientAddress)
      await c.query("select set_config('request.headers',$1,true)", [
        JSON.stringify({ 'x-forwarded-for': clientAddress }),
      ]);
    const r = await c.query(sql, args);
    await c.query('commit');
    return r.rows[0]?.v;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}
const mutate = (
  who: string,
  op: string,
  id?: string,
  intent?: string,
  visible?: boolean,
  text?: string,
  revision?: number,
  entry?: string
) =>
  as(who, 'select public.concert_change($1,$2,$3,$4,$5,$6,$7) v', [
    op,
    id,
    intent,
    visible,
    text,
    revision,
    entry,
  ]);
const names = (id = one) => as(null, "select public.concert_public($1,'names') v", [id]);
const memories = () => as(null, "select public.concert_public($1,'memories') v", [one]);
const diary = (who: string, id?: string) => as(who, 'select public.concert_owner($1) v', [id]);
async function setup() {
  await pool.query(
    "create schema auth;create schema extensions;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;"
  );
  await pool.query(await readFile('supabase/supabase.sql', 'utf8'));
  const baseline = (await pool.query('select count(*) n from public.milestone_thresholds')).rows[0].n;
  // Reproduce the broad grant defaults recorded in the supplied public-schema reference.
  await pool.query('alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated');
  await pool.query(await readFile('supabase/migrations/2026-12-08_concerts.sql', 'utf8'));
  await pool.query(await readFile('supabase/migrations/2026-12-09_fan_identity.sql', 'utf8'));
  assert.equal((await pool.query('select count(*) n from public.milestone_thresholds')).rows[0].n, baseline);
  for (const f of fixtures.records)
    await pool.query(
      'insert into concert.shows(public_id,venue_id,venue,city,country,local_date,local_time,timezone,label,status,source_url,checked_at,verified,published,aliases) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)',
      [
        f.publicId,
        f.venueId,
        f.venue,
        f.city,
        f.country,
        f.localDate,
        f.localTime,
        f.timezone,
        f.label,
        f.status,
        f.sourceUrl,
        f.checkedAt,
        f.verified,
        f.published,
        f.aliases,
      ]
    );
  for (const id of [A, B, C, D]) await pool.query('insert into auth.users values($1)', [id]);
}
async function assertions() {
  await check('write gate, anonymous grants, RLS and direct raw-table denial', async () => {
    await assert.rejects(mutate(A, 'profile', undefined, undefined, undefined, 'Silvia'), /FEATURE_DISABLED/);
    await assert.rejects(as(null, "select public.concert_change('profile') v"), /permission denied/);
    for (const role of ['anon', 'authenticated']) {
      const rows = (
        await pool.query(
          "select c.relrowsecurity r,has_table_privilege($1,c.oid,'select,insert,update,delete,truncate,references,trigger') allowed from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='concert' and c.relkind='r'",
          [role]
        )
      ).rows;
      assert(rows.length >= 9 && rows.every((r) => r.r && !r.allowed));
      assert.equal(
        (await pool.query("select has_schema_privilege($1,'concert','usage') allowed", [role])).rows[0]
          .allowed,
        false
      );
    }
    await assert.rejects(as(A, 'select 1 from concert.attendance'), /permission denied/);
    await assert.rejects(
      as(B, "select concert.review('name',$1,1,'approved','bad')", [B]),
      /permission denied/
    );
    await pool.query('update concert.settings set writes=true');
  });
  await check('fan identity: proof, exclusive ownership, opt-in and private attendance', async () => {
    const first = randomUUID(), second = randomUUID(), secret = randomUUID(), light = 'fanfixture1';
    await pool.query('insert into auth.users values($1),($2)',[first,second]);
    try {
      await pool.query("insert into concert.profiles(id,name,name_status) values($1,'First fan','approved'),($2,'Second fan','approved')",[first,second]);
      await pool.query("insert into public.lights(id,color,name,country,msg,lon,lat,status,token_hash) values($1,'blue','Fixture fan','EE','Test fan light',24,58,'published',encode(sha256(convert_to($2,'UTF8')),'hex'))",[light,secret]);
      const status = (actor:string)=>as(actor,'select public.concert_identity_status() v');
      const change = (actor:string, op:string, id:string|null=null, token:string|null=null, visible:boolean|null=null)=>as(actor,'select public.concert_identity_change($1,$2,$3,$4) v',[op,id,token,visible]);
      const lookup = ()=>as(null,'select public.concert_light_profile($1) v',[light]);
      const publicProfile=(id:string)=>as(null,'select public.concert_fan_profile($1) v',[id]);
      assert.equal(await as(null,'select public.concert_identity_ready() v'),false);
      await assert.rejects(change(first,'link',light,secret),/FEATURE_DISABLED/);
      await assert.rejects(as(null,'select public.concert_identity_status() v'),/permission denied/);
      await pool.query('update concert.identity_settings set enabled=true');
      assert.equal(await as(null,'select public.concert_identity_ready() v'),true);
      await assert.rejects(change(first,'link',light,'wrong-key-0000000000'),/LIGHT_PROOF_REQUIRED/);
      assert.equal(await change(first,'link',light,secret),true);
      assert.equal(await change(first,'link',light,secret),true);
      await assert.rejects(change(second,'link',light,secret),/LIGHT_ALREADY_LINKED/);
      assert.equal(await lookup(),null);
      assert.equal((await status(first)).lights.length,1);
      assert.equal((await status(second)).lights.length,0);
      await change(second,'unlink',light);
      assert.equal((await status(first)).lights.length,1);
      await mutate(first,'save',one,'attended');
      await mutate(first,'save',two,'attended');
      await mutate(first,'save',future,'going');
      await mutate(first,'visibility',one,'attended',true);
      await mutate(first,'visibility',future,'going',true);
      await mutate(first,'favorite',two);
      await change(first,'visibility',null,null,true);
      const publicId=(await status(first)).publicId;
      assert.notEqual(publicId,first);
      assert.equal(await lookup(),publicId);
      const profile=await publicProfile(publicId);
      assert.equal(profile.total,1);
      assert.deepEqual(profile.items.map(x=>x.publicId),[one]);
      assert.equal(profile.favorite,null);
      assert.equal(profile.lights.length,1);
      assert(!JSON.stringify(profile).includes(secret));
      assert(!JSON.stringify(profile).includes(first));
      await pool.query("update concert.profiles set name_status='pending' where id=$1",[first]);
      assert.equal(await lookup(),null);
      assert.equal(await publicProfile(publicId),null);
      await pool.query("update concert.profiles set name_status='approved' where id=$1",[first]);
      await pool.query('update concert.settings set writes=false');
      await change(first,'visibility',null,null,false);
      assert.equal(await lookup(),null);
      assert.equal(await publicProfile(publicId),null);
      await change(first,'unlink',light);
      assert.equal((await status(first)).lights.length,0);
      await pool.query('update concert.settings set writes=true');
      await change(first,'link',light,secret);
      await change(first,'visibility',null,null,true);
      await pool.query("update public.lights set status='hidden' where id=$1",[light]);
      assert.equal(await lookup(),null);
      assert.equal((await publicProfile(publicId)).lights.length,0);
      await pool.query('delete from auth.users where id=$1',[first]);
      assert.equal(await publicProfile(publicId),null);
      assert.equal((await pool.query('select count(*) n from public.lights where id=$1',[light])).rows[0].n,'1');
    } finally {
      await pool.query('update concert.identity_settings set enabled=false;update concert.settings set writes=true');
      await pool.query('delete from public.lights where id=$1',[light]);
      await pool.query('delete from auth.users where id in ($1,$2)',[first,second]);
    }
  });
  await check('legacy anonymous token CRUD, reports, Christmas moderation and milestones', async () => {
    const token = randomUUID();
    const light = await pool.query(
      "select public.light_stick('testlit1','blue','Fixture','EE','Test City',2000,'Fixture memory',20,55,$1,'ip1','device1') status",
      [token]
    );
    assert.equal(light.rows[0].status, 'published');
    assert.equal(
      await as(
        null,
        "select public.edit_light('testlit1',$1,'Renamed','Test City','Changed memory',20,55) v",
        [token]
      ),
      'published'
    );
    assert.equal(await as(null, "select public.remove_light('testlit1','wrong') v"), false);
    await as(null, "select public.report_light('testlit1')", [], '192.0.2.1');
    await as(null, "select public.report_light('testlit1')", [], '192.0.2.1');
    assert.equal(
      (await pool.query("select reports from public.lights where id='testlit1'")).rows[0].reports,
      1
    );
    assert.equal(await as(null, "select public.remove_light('testlit1',$1) v", [token]), true);
    await pool.query(
      'update public.christmas_events set mailroom_opens=current_date-1,mailbag_opens=current_date,submissions_close=current_date+1 where year=2026'
    );
    const x = (
      await pool.query(
        "select public.submit_christmas_wish(2026,'Fixture','Example','EE','Holiday fixture',2000,'UTC','en','device1','ip1') v"
      )
    ).rows[0].v;
    assert.equal(x.moderation, 'approved');
    const wish = (await pool.query('select public_id from public.christmas_wishes limit 1')).rows[0]
      .public_id;
    await as(null, 'select public.report_christmas_wish(2026,$1)', [wish], '192.0.2.1');
    assert.equal(
      (await pool.query('select reports from public.christmas_wishes where public_id=$1', [wish])).rows[0]
        .reports,
      1
    );
  });
  await check('identity, duplicate names, profile moderation and owner isolation', async () => {
    for (const hidden of ['fixture-hidden','unknown-performance'])
      await assert.rejects(mutate(A,'save',hidden,'attended'), /NOT_FOUND/);
    for (const [id, n] of [
      [A, 'Silvia'],
      [B, '@silvia'],
      [C, 'Silvia'],
      [D, 'Éloïse 🩵'],
    ])
      await mutate(id, 'profile', undefined, undefined, undefined, n);
    await assert.rejects(
      mutate(A, 'profile', undefined, undefined, undefined, 'a@example.invalid'),
      /INVALID_INPUT/
    );
    await assert.rejects(mutate(A, 'profile', undefined, undefined, undefined, 'Other'), /RATE_LIMITED/);
    await assert.rejects(as(B, 'select public.concert_owner(p_user_id=>$1) v', [A]), /does not exist/);
    await assert.rejects(
      mutate(A, 'profile', 'fixture-hidden', undefined, undefined, 'Silvia'),
      /INVALID_INPUT/
    );
    for (const invalid of ["intent='invalid'", "visible=null"]) {
      await mutate(D,'save',two,'attended');
      await assert.rejects(pool.query('update concert.attendance set '+invalid+' where actor=$1',[D]),/constraint|null value/);
    }
    await assert.rejects(pool.query("insert into concert.memories(actor,show_id,body) select $1,id,repeat('a',501) from concert.shows where public_id=$2",[D,two]),/constraint/);
    await mutate(D,'remove',two,'attended');
    assert.equal((await diary(B)).profile.name, '@silvia');
    assert.equal((await diary(C)).profile.name, 'Silvia');
  });
  await check('parallel saves commit one row and a single changed result', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => mutate(A, 'save', one, 'attended')));
    assert.equal(results.filter((r) => r.changed).length, 1);
    assert.equal((await diary(A)).total, 1);
    assert.equal((await names()).count, 0);
    for (const id of [B, C]) await mutate(id, 'save', one, 'attended');
    await mutate(A, 'visibility', one, 'attended', true);
    assert.equal((await names()).count, 0);
    await pool.query("select concert.review('name',$1,1,'approved','Name review')", [A]);
    await pool.query("select concert.review('name',$1,1,'hidden','Local hide review')",[A]);
    assert.equal((await names()).count,0);
    assert.equal((await diary(A)).total,1);
    await pool.query("update concert.profiles set renamed=now()-interval '2 minutes' where id=$1",[A]);
    await mutate(A,'profile',undefined,undefined,undefined,'Silvia 🩵');
    assert.equal((await names()).count,0);
    await pool.query("select concert.review('name',$1,2,'approved','Approved edited name')",[A]);
    const list = await names();
    assert.equal(list.count, 1);
    assert.equal(list.items.length, 1);
    assert.deepEqual(Object.keys(list.items[0]).sort(), ['entry', 'name']);
    await mutate(
      B,
      'report',
      one,
      undefined,
      undefined,
      'Review public name',
      undefined,
      list.items[0].entry
    );
    assert(
      !(
        await mutate(
          B,
          'report',
          one,
          undefined,
          undefined,
          'Review public name',
          undefined,
          list.items[0].entry
        )
      ).changed
    );
    await pool.query('update concert.quota set used=60,started=now() where actor=$1',[B]);
    await assert.rejects(mutate(B,'report',one,undefined,undefined,'Another report',undefined,list.items[0].entry),/RATE_LIMITED/);
    await pool.query('update concert.quota set used=0 where actor=$1',[B]);
    assert.equal((await pool.query('select count(*) n from concert.reports where actor=$1',[B])).rows[0].n,'1');
  });
  await check('favorite FK, duplicate direct inserts, opt-out racing replay', async () => {
    await mutate(A, 'favorite', one);
    await assert.rejects(
      pool.query('insert into concert.attendance select * from concert.attendance limit 1'),
      /duplicate key/
    );
    await Promise.all([mutate(A, 'visibility', one, 'attended', false), mutate(A, 'save', one, 'attended')]);
    assert.equal((await names()).count, 0);
    assert((await diary(A, one)).item.favorite);
    await mutate(A, 'save', future, 'going');
    await assert.rejects(mutate(A, 'favorite', future), /ATTENDANCE_REQUIRED/);
    await assert.rejects(
      pool.query(
        'insert into concert.favorites(actor,show_id) select $1,id from concert.shows where public_id=$2',
        [B, future]
      ),
      /foreign key/
    );
    await mutate(A, 'save', two, 'attended');
    await Promise.all([mutate(A, 'favorite', one), mutate(A, 'favorite', two)]);
    const race = await Promise.allSettled([mutate(A, 'remove', two, 'attended'), mutate(A, 'favorite', two)]);
    assert(race[0].status === 'fulfilled');
    assert(!(await diary(A, two)).item.favorite);
  });
  await check('pending moderation, revision replay and private draft retention', async () => {
    await mutate(A, 'memory', one, undefined, undefined, 'First memory', 0);
    assert.equal((await memories()).count, 0);
    const target = (await pool.query('select entry from concert.memories where actor=$1', [A])).rows[0].entry;
    const review = (revision: number) =>
      pool.query("select concert.review('memory',$1,$2,'approved','Reviewed revision')", [target, revision]);
    await review(1);
    assert.equal((await memories()).count, 1);
    const mid=(await pool.query('select entry from concert.memories where actor=$1',[A])).rows[0].entry;
    for (const decision of ['hidden','rejected']) {
      await pool.query("select concert.review('memory',$1,1,$2,'Local revision check')",[mid,decision]);
      assert.equal((await memories()).count,0);
    }
    await review(1);
    await Promise.allSettled([review(1), mutate(A, 'memory', one, undefined, undefined, 'Edited memory', 1)]);
    assert.equal((await memories()).count, 0);
    await assert.rejects(review(1), /CONFLICT/);
    await review(2);
    assert(!(await mutate(A, 'memory', one, undefined, undefined, 'Edited memory', 1)).changed);
    await mutate(A, 'remove', one, 'attended');
    assert.equal((await memories()).count, 0);
    assert.equal((await diary(A, one)).item.memory.status, 'draft');
    await mutate(A, 'draft', one, undefined, undefined, 'Private revision', 3);
    assert(!(await mutate(A, 'remove', one, 'attended')).changed);
    await mutate(A, 'save', one, 'attended');
    assert.equal((await memories()).count, 0);
    assert.equal((await diary(A, one)).item.memory.status, 'draft');
    await mutate(A, 'delete-memory', one, undefined, undefined, undefined, 4);
    assert.equal((await diary(A, one)).item.memory, null);
  });
  await check(
    'state-aware undo, explicit conversion, cancellation, hidden management and correction',
    async () => {
      await mutate(A, 'visibility', future, 'going', true);
      await pool.query("update concert.shows set status='completed' where public_id=$1", [future]);
      assert.equal((await diary(A, future)).item.intent, 'going');
      assert.equal((await names(future)).count, 0);
      const res = await Promise.all([
        mutate(A, 'save', future, 'attended'),
        mutate(A, 'save', future, 'attended'),
      ]);
      assert.equal(res.filter((r) => r.changed).length, 1);
      assert.equal((await diary(A, future)).item.visible, false);
      await assert.rejects(mutate(A, 'remove', future, 'going'), /CONFLICT/);
      await mutate(A, 'favorite', future);
      await pool.query('update concert.shows set published=false where public_id=$1', [future]);
      assert.equal(await as(null, 'select public.concert_show($1) v', [future]), null);
      const d = await diary(A, future);
      assert.equal(d.item.show.available, false);
      assert.equal(d.favorite, null);
      assert.equal((await diary(B, future)).item, null);
      await mutate(A, 'remove', future, 'attended');
      for (const id of ['fixture-cancelled', 'fixture-postponed', 'fixture-unknown-tz'])
        await assert.rejects(mutate(B, 'save', id, 'going'), /SHOW_UNAVAILABLE/);
    }
  );
  await check(
    'accent search, bounded keyset pages, exact dates and same-day distinct identities',
    async () => {
      const fetch = (q: string, cursor: any = null) =>
        as(null, "select public.concert_search('browse',$1,2020,null,$2,1) v", [q, cursor]);
      const first = await fetch('munchen');
      assert.equal(first.items.length, 1);
      assert(first.next);
      const second = await fetch('munchen', first.next);
      assert.notEqual(first.items[0].publicId, second.items[0].publicId);
      assert.equal(second.next, null);
      await assert.rejects(fetch('munich', first.next), /INVALID_INPUT/);
      assert.equal((await fetch('%_')).items.length, 0);
      await assert.rejects(
        as(null, "select public.concert_search('browse','',null,null,null,500) v"),
        /INVALID_INPUT/
      );
      const eligible = (
        await pool.query(
          "select concert.eligible(s,'2030-01-01T12:00Z') x from concert.shows s where public_id='fixture-future-b'"
        )
      ).rows[0].x;
      assert.equal(eligible, 'going');
    }
  );
  await check(
    'operator importer dry-run, replay, reschedule, replacement, quarantine and rollback',
    async () => {
      const folder = await mkdtemp(join(tmpdir(), 'concert-import-')),
        file = join(folder, 'input.json');
      async function load(records: object[], apply = true, code = 0) {
        await writeFile(file, JSON.stringify({ version: 1, records }));
        try {
          const r = await promisify(execFile)(
            process.execPath,
            [
              '--import',
              'tsx',
              'scripts/concerts-import.ts',
              '--file',
              file,
              '--fixtures',
              apply ? '--apply' : '--dry-run',
            ],
            { env: { ...process.env, CONCERT_DATABASE_URL: base.href } }
          );
          assert.equal(code, 0);
          return JSON.parse(r.stdout);
        } catch (e) {
          if (code === 0) throw e;
          assert.equal(e.code, code);
          return JSON.parse(e.stdout);
        }
      }
      const item = {
        ...fixtures.records[5],
        publicId: 'fixture-import-1',
        externalId: 'test-source-1',
        venueId: 'test-import-venue',
      };
      try {
        assert.equal((await load([item], false)).counts.create, 1);
        assert.equal(
          (await pool.query('select 1 from concert.shows where public_id=$1', [item.publicId])).rowCount,
          0
        );
        await load([item]);
        assert.equal((await load([item])).counts.unchanged, 1);
        const before = (await pool.query('select id from concert.shows where public_id=$1', [item.publicId]))
          .rows[0].id;
        const moved = { ...item, localDate: '2030-02-20' };
        assert.equal((await load([moved], true, 2)).counts.conflict, 1);
        await load([{ ...moved, correction: 'reschedule' }]);
        const d = await as(null, 'select public.concert_show($1) v', [item.publicId]);
        assert.equal(d.previousDate, item.localDate);
        const replacement = {
          ...item,
          publicId: 'fixture-replace-1',
          externalId: 'replace-1',
          localDate: '2030-03-20',
          replacementOf: item.publicId,
        };
        await load([{ ...moved, status: 'cancelled' }, replacement]);
        const original = await as(null, 'select public.concert_show($1) v', [item.publicId]);
        assert.equal(original.replacementId, replacement.publicId);
        assert.equal(
          (await pool.query('select id from concert.shows where public_id=$1', [item.publicId])).rows[0].id,
          before
        );
        const bad = await load(
          [
            { ...replacement, publicId: 'fixture-ambiguous', externalId: 'ambiguous' },
            { ...item, localDate: '2029-02-29' },
          ],
          true,
          2
        );
        assert.equal(bad.applied, false);
        assert.equal(bad.counts.conflict, 1);
        assert.equal(bad.counts.rejected, 1);
      } finally {
        await rm(folder, { recursive: true });
      }
    }
  );
  await check(
    'account deletion removes only that account and durable consent, rollback flag retains history',
    async () => {
      const before = await diary(B);
      await pool.query('update concert.settings set writes=false');
      await assert.rejects(mutate(B, 'remove', one, 'attended'), /FEATURE_DISABLED/);
      assert.equal((await diary(B)).total, before.total);
      await pool.query('delete from auth.users where id=$1', [A]);
      for (const t of ['attendance', 'favorites', 'memories', 'quota'])
        assert.equal(
          (await pool.query('select count(*) n from concert.' + t + ' where actor=$1', [A])).rows[0].n,
          '0'
        );
      assert.equal((await diary(B)).total, before.total);
    }
  );
}
async function main() {
  await admin.connect();
  await admin.query('create database ' + dbName);
  try {
    await setup();
    await assertions();
    if (process.argv.includes('--bench')) await benchmark();
    console.log(passed + ' SQL integration groups passed');
  } finally {
    await pool.end();
    await admin.query('drop database ' + dbName);
    await admin.end();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
async function benchmark() {
  await pool.query('update concert.settings set writes=true');
  const hot = (await pool.query('select id from concert.shows where public_id=$1', [one])).rows[0].id;
  for (const n of [5000, 20000]) {
    await pool.query(
      "insert into concert.shows(public_id,venue_id,venue,city,aliases,country,local_date,status,source_url,checked_at,verified,published) select 'fixture-bench-'||i,'arena','Test Arena','Example City',case when i%13=0 then 'Tallinn' else 'Paris' end,'EE',date '2000-01-01'+(i%8000),'completed','https://bench.invalid/source',current_date,true,true from generate_series(1,$1::int) i on conflict do nothing",
      [n]
    );
    if (n === 5000) {
      await pool.query(
        'create table bench_users as select gen_random_uuid() id,i from generate_series(1,10000)i'
      );
      await pool.query(
        "insert into auth.users select id from bench_users;insert into concert.profiles(id,name,name_status) select id,'Test fan','approved' from bench_users"
      );
      await pool.query(
        "insert into concert.attendance(actor,show_id,intent,visible) select u.id,s.id,'attended',u.i%3=0 from bench_users u cross join lateral (select id from concert.shows where public_id in ('fixture-night-a','fixture-night-b','fixture-double-evening','fixture-double-matinee','fixture-year-edge'))s"
      );
      await pool.query(
        "insert into concert.attendance(actor,show_id,intent) select $1,id,'attended' from concert.shows where public_id like 'fixture-bench-%' limit 300",
        [C]
      );
    }
    await pool.query('analyze concert.shows;analyze concert.attendance;analyze concert.profiles');
    for (const concurrency of [1, 5, 15]) {
      for (const [scenario, fn] of Object.entries({
        search: (worker: number) =>
          as(null, "select public.concert_search('browse','Tallinn',2001) v", [], '192.0.2.' + (worker + 1)),
        names: () => names(),
        ...(concurrency <= 5 ? { diary: () => diary(C) } : {}),
      })) {
        const times: number[] = [],
          bytes: number[] = [];
        let errors = 0;
        await Promise.all(
          Array.from({ length: concurrency }, async (_, worker) => {
            for (let repeat = 0; repeat < 10; repeat++) {
              const start = performance.now();
              try {
                const data = await fn(worker);
                bytes.push(Buffer.byteLength(JSON.stringify(data)));
              } catch {
                errors++;
              }
              times.push(performance.now() - start);
            }
          })
        );
        times.sort((a, b) => a - b);
        console.log(
          JSON.stringify({
            n,
            scenario,
            concurrency,
            samples: times.length,
            p50_ms: +times[Math.floor(times.length * 0.5)].toFixed(2),
            p95_ms: +times[Math.ceil(times.length * 0.95) - 1].toFixed(2),
            max_bytes: Math.max(...bytes),
            errors,
          })
        );
        assert.equal(errors, 0);
      }
    }
    for (const [mode, sizes] of [['same-account', [2, 10]], ['different-accounts', [5, 15]]] as const) {
      for (const size of sizes) {
        const people = (await pool.query('select id from bench_users order by i limit $1', [mode === 'same-account' ? 1 : size])).rows.map(r => r.id);
        await pool.query('delete from concert.attendance where actor = any($1::uuid[]) and show_id=$2', [people, hot]);
        const times: number[] = [];
        const results = await Promise.all(Array.from({length:size}, async (_, i) => {
          const start = performance.now();
          const result = await mutate(people[i % people.length], 'save', one, 'attended');
          times.push(performance.now()-start);
          return result;
        }));
        times.sort((a,b)=>a-b);
        const committed = Number((await pool.query('select count(*) n from concert.attendance where actor=any($1::uuid[]) and show_id=$2', [people,hot])).rows[0].n);
        const changed = results.filter(r=>r.changed).length;
        assert.equal(changed, people.length);
        assert.equal(committed, people.length);
        console.log(JSON.stringify({n,scenario:mode,concurrency:size,committed,changed,p50_ms:+times[Math.floor(size/2)].toFixed(2),p95_ms:+times[Math.ceil(size*.95)-1].toFixed(2),errors:0}));
      }
    }
    for (const sql of [
      "select show_id from concert.attendance where actor='" + C + "' order by show_id limit 25",
      "select public_id from concert.shows where verified and published and status='completed' and search @@ plainto_tsquery('simple','Tallinn') and local_date between '2001-01-01' and '2001-12-31' order by local_date desc,public_id limit 25",
      "select a.entry from concert.attendance a join concert.profiles p on p.id=a.actor and p.approved where a.visible and a.show_id='" +
        hot +
        "' and a.intent='attended' order by a.entry limit 20",
    ]) {
      console.log(
        (await pool.query('explain (analyze,buffers) ' + sql)).rows.map((x) => x['QUERY PLAN']).join('\n')
      );
    }
  }
}
