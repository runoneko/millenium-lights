// Runs after `vite build`: renders the app to real HTML so search engines and link previews
// get the full page (title, H1, tagline, About text, metadata) without running JavaScript.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import App from '../src/App';
import { ABOUT_JSONLD, ABOUT_SEO } from './seo';
import { concertsPage } from './concerts';
import { ChristmasPage } from '../src/components/ChristmasPage';
import { XMAS } from '../src/config';

const DIST = process.env.DIST || 'dist';
const tpl = readFileSync(DIST + '/index.html', 'utf8');
if (!tpl.includes('<!--app-html-->')) throw new Error('dist/index.html is missing the <!--app-html--> placeholder');
const render = (path: string) => renderToString(<App initialPath={path} />);

writeFileSync(DIST + '/index.html', tpl.replace('<!--app-html-->', render('/')));
const about = tpl
  .replace(/<!--SEO:START-->[\s\S]*?<!--SEO:END-->/, () => ABOUT_SEO)
  .replace(/<!--JSONLD:START-->[\s\S]*?<!--JSONLD:END-->/, () => '<!--JSONLD:START-->\n' + ABOUT_JSONLD + '\n<!--JSONLD:END-->')
  .replace('<!--app-html-->', render('/about'));
writeFileSync(DIST + '/about.html', about);
// /concerts-and-events: static fan guide to the current concert dates (no app, no map), from scripts/tour.ts
writeFileSync(DIST + '/concerts-and-events.html', concertsPage());
// /christmas/2026: the sealed Mailbag as static HTML (never any fan's wish), then the small Christmas script takes over.
if (existsSync(DIST + '/christmas.html')) {
  const xt = readFileSync(DIST + '/christmas.html', 'utf8');
  const sealed = { day: XMAS.mailroomOpens, mailroom: true, sealed: true, festive: false, snowy: false, after: false };
  mkdirSync(DIST + '/christmas', { recursive: true });
  writeFileSync(DIST + '/christmas/' + XMAS.year + '.html', xt.replace('<!--xmas-html-->', renderToString(<ChristmasPage phase={sealed} />)));
  rmSync(DIST + '/christmas.html');
}
console.log('prerendered ' + DIST + '/index.html, ' + DIST + '/about.html and ' + DIST + '/concerts-and-events.html');
