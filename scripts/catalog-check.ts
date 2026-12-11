import { catalogBatch, seedSQL } from './catalog/batch';
import { parseArgs } from 'node:util';
import { writeFileSync } from 'node:fs';
const { values } = parseArgs({options:{sql:{type:'string'},apply:{type:'boolean'}}});
if(values.apply && !values.sql) throw Error('--apply requires an output SQL file; this tool does not connect to a database');
const b = catalogBatch();
console.log(JSON.stringify({published:b.publicSummary, historical:b.reviewed.length, pending:b.pendingSummary, upcoming:b.all.length-b.reviewed.length},null,2));
if(values.sql) { writeFileSync(values.sql, seedSQL(b.all,Boolean(values.apply))); console.log('SQL file generated. No database connection was made.'); }
