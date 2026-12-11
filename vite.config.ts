import { readFile } from 'node:fs/promises';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { concertsPage } from './scripts/concerts';
import { detailHTML, errorHTML, lookup } from './api/concert-show.js';

function concertRoutes(env: Record<string, string>): Plugin {
  const hub = '/concerts-and-events',
    enabled = env.VITE_CONCERTS_DIARY === 'on';
  if (env.NODE_ENV === 'production' && env.VITE_CONCERTS_FIXTURES === 'on')
    throw Error('Local test fixtures cannot enter a production build');
  function html() {
    const guide = concertsPage();
    if (!enabled) return guide;
    return guide.replace('<main>', '<main><a href="/i-was-there">Explore the concert map →</a>');
  }
  return {
    name: 'concert-routes',
    transformIndexHtml: {
      order: 'pre',
      handler: (source) => (source.includes('<!--concert-guide-->') ? html() : source),
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = new URL(req.url || '/', 'http://localhost').pathname;
        if (path === '/i-was-there') {
          req.url = '/i-was-there.html';
          return next();
        }
        const legacyTab = new URL(req.url || '/', 'http://localhost').searchParams.get('tab');
        if (enabled && path === hub && ['browse', 'my-shows', 'upcoming'].includes(legacyTab || '')) {
          res.writeHead(302, { Location: '/i-was-there?tab=' + legacyTab });
          return res.end();
        }
        if (['/concerts', '/bsb-tour-schedule'].includes(path)) {
          res.writeHead(308, { Location: hub });
          return res.end();
        }
        if (path === hub) {
          req.url = hub + '.html';
          return next();
        }
        if (path === '/christmas/2026') {
          req.url = '/christmas.html';
          return next();
        }
        if (!path.startsWith(hub + '/show/')) return next();
        const base = env.VITE_CONCERTS_URL || env.VITE_SUPABASE_URL;
        const local = !base || ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname);
        const { status, show } = local
          ? await lookup(path.slice((hub + '/show/').length), env)
          : { status: 503, show: null };
        res.writeHead(status, {
          'Content-Type': 'text/html',
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
        });
        res.end(
          status === 200
            ? await server.transformIndexHtml(
                path,
                detailHTML(await readFile('i-was-there.html', 'utf8'), show),
              )
            : errorHTML(status),
        );
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = new URL(req.url || '/', 'http://localhost').pathname;
        if (path === '/i-was-there') {
          req.url = '/i-was-there.html';
          return next();
        }
        const legacyTab = new URL(req.url || '/', 'http://localhost').searchParams.get('tab');
        if (enabled && path === hub && ['browse', 'my-shows', 'upcoming'].includes(legacyTab || '')) {
          res.writeHead(302, { Location: '/i-was-there?tab=' + legacyTab });
          return res.end();
        }
        if (['/concerts', '/bsb-tour-schedule'].includes(path)) {
          res.writeHead(308, { Location: hub });
          return res.end();
        }
        if (path === hub || path === '/christmas/2026' || path === '/about') {
          req.url = path + '.html';
          return next();
        }
        if (!path.startsWith(hub + '/show/')) return next();
        const base = env.VITE_CONCERTS_URL || env.VITE_SUPABASE_URL;
        const local = !base || ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname);
        const { status, show } = local
          ? await lookup(path.slice((hub + '/show/').length), env)
          : { status: 503, show: null };
        res.writeHead(status, {
          'Content-Type': 'text/html',
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
        });
        res.end(
          status === 200
            ? detailHTML(await readFile('dist/i-was-there.html', 'utf8'), show)
            : errorHTML(status),
        );
      });
    },
  };
}
export default defineConfig(({ mode }) => ({
  // Short build id for issue reports (Vercel sets VERCEL_GIT_COMMIT_SHA at build time).
  define: { __APP_VERSION__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7)) },
  plugins: [react(), concertRoutes({ ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env })],
  build: {
    target: 'es2020',
    rollupOptions: {
      input: {
        main: 'index.html',
        christmas: 'christmas.html',
        concerts: 'concerts-and-events.html',
        atlas: 'i-was-there.html',
      },
    },
  },
}));
