import pg from 'pg';
import { localDatabase } from '../../../scripts/catalog/local.ts';
const [action, email] = process.argv.slice(2);
if (!/^diary-[a-f0-9]{32}@example\.invalid$/.test(email)) throw Error('Synthetic test account required');
const db = new pg.Client({ connectionString: localDatabase() });
await db.connect();
try {
  if (action === 'expire')
    await db.query("update auth.users set confirmation_sent_at=now()-interval '2 days',recovery_sent_at=now()-interval '2 days' where email=$1", [email]);
  if (action === 'name')
    await db.query(
      "select concert.review('name',id,revision,'approved','Local browser test') from concert.profiles where id=(select id from auth.users where email=$1)",
      [email]
    );
  if (action === 'memory')
    await db.query(
      "select concert.review('memory',entry,revision,'approved','Local browser test') from concert.memories where actor=(select id from auth.users where email=$1)",
      [email]
    );
  if (action === 'complete')
    await db.query("update concert.shows set status='completed' where public_id='fixture-future-a'");
  if (action === 'cleanup') {
    await db.query('delete from auth.users where email=$1', [email]);
    await db.query("update concert.shows set status='scheduled' where public_id='fixture-future-a'");
  }
} finally {
  await db.end();
}
