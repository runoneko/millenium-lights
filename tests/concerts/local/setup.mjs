import { randomBytes, createHmac } from 'node:crypto';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
const dir = '.concert-test';
mkdirSync(dir, { recursive: true, mode: 0o700 });
if (existsSync(dir + '/stack.env')) throw Error('Local config already exists');
const secret = randomBytes(32).toString('hex'),
  password = randomBytes(16).toString('hex');
const encode = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const data =
  encode({ alg: 'HS256', typ: 'JWT' }) +
  '.' +
  encode({ role: 'anon', exp: Math.floor(Date.now() / 1000) + 86400 * 30 });
const key = data + '.' + createHmac('sha256', secret).update(data).digest('base64url');
writeFileSync(
  dir + '/stack.env',
  'CONCERT_TEST_PASSWORD=' + password + '\nCONCERT_TEST_SECRET=' + secret + '\n',
  { mode: 0o600 }
);
writeFileSync(
  dir + '/client.env',
  'VITE_CONCERTS_DIARY=on\nVITE_CONCERTS_URL=http://127.0.0.1:55431\nVITE_CONCERTS_ANON_KEY=' +
    key +
    '\nCONCERT_DATABASE_URL=postgres://postgres:' +
    password +
    '@127.0.0.1:55432/concert_test\n',
  { mode: 0o600 }
);
console.log('Created disposable local configuration');
