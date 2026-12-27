/**
 * Folds the built site into one HTML file: dist/offline.html.
 * It opens straight from disk (double-click) with no server, which the normal build cannot do because
 * browsers refuse module scripts and fetch() on file:// pages.  Only the web font and the pictures of the cards
 * (21 MB, taken from the published site: `homepage` in package.json) still need a network.
 */
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(__dirname, '../dist');
const read = (rel: string) => fs.readFileSync(path.join(dist, rel), 'utf8');
let html = read('index.html');
let inlined = 0;

html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/, (_, file: string) => {
  inlined++;
  return `<style>${read(file).replace(/<\/style/gi, '<\\/style')}</style>`;
});
html = html.replace(/<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"[^>]*><\/script>/, (_, file: string) => {
  inlined++;
  // a function replacement keeps `$&` and friends inside the bundle literal
  return `<script type="module">${read(file).replace(/<\/script/gi, '<\\/script')}</script>`;
});
if (inlined !== 2) throw new Error('build-single: expected one stylesheet and one script in dist/index.html');

const { homepage } = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8')) as { homepage: string };
html = html.replace('</title>', () => `</title>\n    <meta name="card-pictures" content="${homepage}cards/" />`);
if (!html.includes('name="card-pictures"')) throw new Error('build-single: no <title> to put the address of the pictures after');

const data = ['rites', 'cards']
  .map((name) => `<script type="application/json" id="inline-${name}">${read(`data/${name}.json`).replace(/</g, '\\u003c')}</script>`)
  .join('\n    ');
html = html.replace('</body>', () => `  ${data}\n  </body>`);

const out = path.join(dist, 'offline.html');
fs.writeFileSync(out, html);
console.log(`offline.html  ${(fs.statSync(out).size / 1024 / 1024).toFixed(2)} MB`);
