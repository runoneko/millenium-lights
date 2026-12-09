// Exercise the repository's contact function with local substitutes for Deno, its rate log and Resend.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
import vm from 'node:vm';
const source = (await readFile('supabase/functions/contact/index.ts', 'utf8')).replace(
  /^import .*createClient.*$/m,
  ''
);
const { code } = await transform(source, { loader: 'ts', format: 'cjs' });
let handler;
const deliveries = new Set(),
  log = [];
const allowed = 'http://127.0.0.1:5173';
const env = {
  ALLOWED_ORIGINS: allowed,
  CONTACT_FROM: 'fixture@example.invalid',
  CONTACT_TO: 'review@example.invalid',
  RESEND_API_KEY: 'local-mock',
  CONTACT_SALT: 'local-test',
};
async function transport(url, options) {
  if (url !== 'https://api.resend.com/emails') throw Error('Unexpected request');
  const body = JSON.parse(options.body),
    key = options.headers['Idempotency-Key'];
  if (!key || !deliveries.has(key)) {
    const reply = await fetch('http://127.0.0.1:55434/api/v1/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        From: { Email: env.CONTACT_FROM },
        To: [{ Email: env.CONTACT_TO }],
        Subject: body.subject,
        Text: body.text,
      }),
    });
    if (!reply.ok) throw Error('Mail catcher unavailable');
    if (key) deliveries.add(key);
  }
  return Response.json({ id: 'local-accepted' });
}
const db = {
  from: () => ({
    select: () => {
      const q = { eq: () => q, gte: () => ({ count: log.length, error: null }) };
      return q;
    },
    insert: async (row) => {
      log.push(row);
      return { error: null };
    },
  }),
};
vm.runInNewContext(code, {
  Deno: {
    env: { get: (k) => env[k] },
    serve: (fn) => {
      handler = fn;
    },
  },
  createClient: () => db,
  fetch: transport,
  crypto,
  TextEncoder,
  Response,
  Request,
  console,
  FormData,
});
createServer(async (req, res) => {
  if (req.url !== '/contact' || !['POST', 'OPTIONS'].includes(req.method)) {
    res.writeHead(404);
    return res.end();
  }
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const result = await handler(
      new Request(allowed + '/functions/v1/contact', {
        method: req.method,
        headers: req.headers,
        body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
      })
    );
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(await result.text());
  } catch {
    res.writeHead(503);
    res.end();
  }
}).listen(55436, '127.0.0.1');
