// Writes every page of the atlas as a file of its own, and the list of all pages for search engines.
// `bun run build` runs it after `vite build` and `vite build --ssr src/prerender.tsx`.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const started = performance.now(), dist = path.resolve('dist'), template = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const TITLE = /<title>[^<]*<\/title>/, ROOT = '<div id="root"></div>';
if (!TITLE.test(template) || !template.includes(ROOT)) throw new Error('dist/index.html is not a fresh build. Run `bun run build`.');

// In the browser the app gets its files from the server. Here they come from the disk.
globalThis.fetch = async name => new Response(fs.readFileSync(path.join(dist, name)));
const { SITE, draw, pages } = await import(pathToFileURL(path.resolve('.vite/prerender/prerender.js')));

let size = 0;
function write(name, { head, body }) {
  const html = template.replace(TITLE, () => head).replace(ROOT, () => `<div id="root">${body}</div>`), file = path.join(dist, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  size += Buffer.byteLength(html);
}

const paths = new Set(), titles = new Map(), listed = [], links = new Map(), pictures = new Set();
for await (const page of pages()) {
  if (paths.has(page.path) || titles.has(page.title)) throw new Error(`Two pages have the address ${page.path} or the title "${page.title}" (${titles.get(page.title)}).`);
  paths.add(page.path);
  titles.set(page.title, page.path);
  if (page.indexed) listed.push(page.path);
  for (const [, link] of page.body.matchAll(/<a [^>]*?href="(\/[^"]*)"/g)) links.set(link, page.path);
  for (const [, picture] of page.body.matchAll(/ src="(\/[^"]*)"/g)) pictures.add(picture);
  write(page.path === '/' ? 'index.html' : `${page.path}.html`, page);
}
write('404.html', await draw({ subject: 'overview', missing: true }));

// A link or a picture that leads nowhere stops the build. A city opens with the page of its country: public/_redirects.
const lost = [...[...links].filter(([link]) => !paths.has(decodeURIComponent(link).replace(/\/city\/[^/]+$/, ''))).map(([link, from]) => `${link} on ${from}`), ...[...pictures].filter(name => !fs.existsSync(path.join(dist, name)))];
if (lost.length) throw new Error(`These links or pictures lead nowhere:\n${lost.slice(0, 20).join('\n')}`);

fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map(p => `<url><loc>${SITE}${encodeURI(p)}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`${paths.size} pages, ${listed.length} of them in the sitemap, ${Math.round(size / 1e6)} MB, ${Math.round((performance.now() - started) / 1000)} s`);
