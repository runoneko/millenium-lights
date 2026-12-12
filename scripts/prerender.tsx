// Runs after `vite build`: renders the app to real HTML so search engines and link previews
// get the full page (title, H1, tagline, About text, metadata) without running JavaScript.
import './prerender-env';   // must stay the first import
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import App from '../src/App';
import { ABOUT_JSONLD, ABOUT_SEO } from './seo';
import { ChristmasPage } from '../src/components/ChristmasPage';
import { XMAS } from '../src/config';
import { cityPages } from './cityPages';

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
// /christmas/2026: the sealed Mailbag as static HTML (never any fan's wish), then the small Christmas script takes over.
if (existsSync(DIST + '/christmas.html')) {
  const xt = readFileSync(DIST + '/christmas.html', 'utf8');
  const sealed = { day: XMAS.mailroomOpens, mailroom: true, sealed: true, festive: false, snowy: false, after: false };
  mkdirSync(DIST + '/christmas', { recursive: true });
  writeFileSync(DIST + '/christmas/' + XMAS.year + '.html', xt.replace('<!--xmas-html-->', renderToString(<ChristmasPage phase={sealed} />)));
  rmSync(DIST + '/christmas.html');
}
// A reviewer may opt in this release's known, rights-cleared public IDs after publication.
if (process.env.VITE_CONCERTS_DIARY === 'on' && process.env.CONCERTS_INDEX === 'on') {
  const { schedule } = await import('./catalog/records');
  const history = JSON.parse(readFileSync('scripts/catalog/reviewed-history.json','utf8')).records;
  const ids = [...schedule(), ...history].filter(r => r.published && r.verified).map(r=>r.publicId);
  if (new Set(ids).size !== ids.length || ids.some(id => !/^ml-show-[0-9]+$/.test(id))) throw Error('Invalid public sitemap manifest');
  const sitemap = readFileSync(DIST + '/sitemap.xml','utf8');
  writeFileSync(DIST + '/sitemap.xml',sitemap.replace('</urlset>',ids.map(id=>'<url><loc>https://bsbarmy.com/concerts-and-events/show/'+id+'</loc></url>').join('\n')+'\n</urlset>'));
}
// One page per tour city: /concerts-and-events/<id>, written from scripts/tour.ts.
mkdirSync(DIST + '/concerts-and-events', { recursive: true });
for (const c of cityPages()) writeFileSync(DIST + '/concerts-and-events/' + c.id + '.html', c.html);
console.log('prerendered ' + DIST + '/index.html, ' + DIST + '/about.html and ' + DIST + '/concerts-and-events.html');
