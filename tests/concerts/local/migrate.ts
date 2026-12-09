import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { localDatabase } from '../../../scripts/catalog/local';
async function migrate() {
  const db = new pg.Client({ connectionString: localDatabase() });
  await db.connect();
  try {
    await db.query(await readFile('supabase/migrations/2026-12-08_concerts.sql', 'utf8'));
    await db.query("notify pgrst,'reload schema'");
    console.log('Applied local concert migration. Server writes are disabled.');
  } finally {
    await db.end();
  }
}
migrate().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
