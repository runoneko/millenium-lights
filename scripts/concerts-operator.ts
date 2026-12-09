import pg from 'pg';
import { parseArgs } from 'node:util';
import { localDatabase } from './catalog/local';
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    id: { type: 'string' },
    revision: { type: 'string' },
    decision: { type: 'string' },
    reason: { type: 'string' },
  },
});
async function run() {
  const db = new pg.Client({ connectionString: localDatabase() });
  await db.connect();
  try {
    switch (positionals[0]) {
      case 'enable-writes':
      case 'pause-writes':
        await db.query('update concert.settings set writes=$1', [positionals[0] === 'enable-writes']);
        console.log('Local write gate updated.');
        break;
      case 'queue': {
        const names = await db.query(
          "select id,name,revision from concert.profiles where name_status='pending' order by renamed limit 50"
        );
        const memories = await db.query(
          "select entry,body,revision from concert.memories where status='pending' order by entry limit 50"
        );
        const reports = await db.query(
          'select target,reason,created_at from concert.reports order by created_at desc limit 50'
        );
        console.log(
          JSON.stringify({ names: names.rows, memories: memories.rows, reports: reports.rows }, null, 2)
        );
        break;
      }
      case 'review-name':
      case 'review-memory':
        await db.query('select concert.review($1,$2,$3,$4,$5)', [
          positionals[0] === 'review-name' ? 'name' : 'memory',
          values.id,
          Number(values.revision),
          values.decision,
          values.reason,
        ]);
        console.log('Reviewed the specified revision.');
        break;
      case 'retention':
        await db.query(
          "begin; delete from concert.read_budget where expires<now(); delete from concert.quota where started<now()-interval '1 day'; delete from concert.reports where created_at<now()-interval '90 days'; delete from concert.audit where created_at<now()-interval '180 days' and action not in ('show-correction','create','update'); commit"
        );
        console.log('Expired local operational records removed.');
        break;
      default:
        throw Error('Use queue, review-name, review-memory, enable-writes, pause-writes or retention');
    }
  } finally {
    await db.end();
  }
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
