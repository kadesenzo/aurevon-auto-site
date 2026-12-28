import {cp, copyFile, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
await mkdir(dist, {recursive:true});
const publicDir = path.join(root, 'public');
const browserEntry = path.join(publicDir, 'app.js');
await cp(publicDir, dist, {recursive:true, filter: source => source !== browserEntry});
// Vercel can mistake app.js for a Node server entrypoint.
await rm(path.join(dist, 'app.js'), {force:true});
await copyFile(browserEntry, path.join(dist, 'site-client.js'));
const rawOrigin = process.env.SITE_ORIGIN || (process.env.VERCEL_ENV === 'production' && process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '');
let origin = '';
if (rawOrigin) {
  const url = new URL(rawOrigin);
  if (!['https:', 'http:'].includes(url.protocol) || url.pathname !== '/' || url.search || url.hash || url.username || url.password) throw Error('SITE_ORIGIN inválida');
  origin = url.origin;
}
const config = JSON.parse(await readFile(path.join(root, 'commercial.json'), 'utf8'));
const indexPath = path.join(dist, 'index.html');
let html = (await readFile(indexPath, 'utf8')).replace('src="/app.js"', 'src="/site-client.js"');
if (typeof config.faviconImage === 'string' && /^\/assets\/[a-zA-Z0-9_./-]+\.(png|svg|ico)$/i.test(config.faviconImage) && !config.faviconImage.includes('..')) {
  html = html.replace('href="/favicon.svg" type="image/svg+xml"', 'href="' + config.faviconImage + '"');
}
if (origin) {
  const safe = origin.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
  let image = '';
  if (typeof config.heroImage === 'string' && /^\/assets\/[a-zA-Z0-9_./-]+\.(png|jpe?g|webp|avif|svg)$/i.test(config.heroImage) && !config.heroImage.includes('..')) {
    image = '<meta property="og:image" content="' + safe + config.heroImage + '">';
  }
  html = html.replace('</head>', '<link rel="canonical" href="' + safe + '/"><meta property="og:url" content="' + safe + '/">' + image + '</head>');
  await writeFile(path.join(dist, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' + safe + '/</loc></url></urlset>');
}
await writeFile(indexPath, html);
await writeFile(path.join(dist, 'robots.txt'), origin ? 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml\n' : 'User-agent: *\nDisallow: /\n');
console.log('Site gerado em dist.');
