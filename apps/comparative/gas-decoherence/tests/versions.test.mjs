// Asset versions: every file of the app that a page loads carries ?v=APP_VERSION, so a returning visitor never mixes
// cached old CSS or modules with new ones; the footer shows the version and date of js/release.js, which match CHANGELOG.md's top entry.
//   node tests/versions.test.mjs            check (exit 0 pass, 1 fail)
//   node tests/versions.test.mjs --write    set every app URL's ?v= to APP_VERSION (run after changing APP_VERSION)
// App URLs: relative module specifiers, workers, fetches and new URL(…, import.meta.url) in js/ (not js/vendor/), and the CSS, script,
// importmap and KaTeX URLs of index.html. The site's shared/ files keep their own ?v= (the site owns them).
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), write = process.argv.includes('--write');
const main = readFileSync(join(root, 'js/main.js'), 'utf8'), rel = readFileSync(join(root, 'js/release.js'), 'utf8');
const V = rel.match(/version: '([^']+)'/)?.[1], D = rel.match(/date: '([^']+)'/)?.[1];
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? (f === 'vendor' ? [] : walk(p)) : p.endsWith('.js') ? [p] : []; });
const files = [...walk(join(root, 'js')), join(root, 'index.html')];
const shared = u => u.includes('shared/');
const RX = [
  /(\bfrom\s*['"])(\.{1,2}\/[^'"?]+\.js)(\?v=[^'"]*)?(['"])/g,
  /(\bimport\s*\(\s*['"])(\.{1,2}\/[^'"?]+\.js)(\?v=[^'"]*)?(['"])/g,
  /(\bimport\s+['"])(\.{1,2}\/[^'"?]+\.js)(\?v=[^'"]*)?(['"])/g,
  /(new URL\(\s*['"])(\.{1,2}\/[^'"?]+\.(?:js|json|html|css))(\?v=[^'"]*)?(['"])/g,
  /((?:href|src)=")((?!https?:|data:)[^"?]+\.(?:css|js))(\?v=[^"]*)?(")/g,
  /("(?:three|three\/addons\/[^"]+)"\s*:\s*")(\.\/js\/vendor\/[^"?]+\.js)(\?v=[^"]*)?(")/g,
  /(\blink\.href\s*=\s*['"]|\bs\.src\s*=\s*['"])((?:\.{1,2}\/|js\/)[^'"?]+\.(?:css|js))(\?v=[^'"]*)?(['"])/g,
];
const bad = []; let n = 0, changed = 0;
for (const f of files) {
  let txt = readFileSync(f, 'utf8'); const before = txt;
  for (const rx of RX) txt = txt.replace(rx, (all, a, url, q, b) => {
    if (shared(url) || url.endsWith('favicon.svg')) return all;
    n++; if (q !== `?v=${V}`) bad.push(`${f.slice(root.length + 1)}: ${url}${q ?? ''}`);
    return `${a}${url}?v=${V}${b}`;
  });
  if (write && txt !== before) { writeFileSync(f, txt); changed++; }
}
const html = readFileSync(join(root, 'index.html'), 'utf8');
if (/"three\/addons\/"\s*:/.test(html)) bad.push('index.html: the importmap maps the three/addons/ prefix (its files would load unversioned); map each add-on');
const footer = /version: `Gas Decoherence · Version \$\{APP_VERSION\} · \$\{RELEASE_DATE\}`/.test(main);
if (!D || !/^\d{4}-\d{2}-\d{2}$/.test(D)) bad.push('date missing in js/release.js');
if (!/APP_VERSION = APP_RELEASE\.version/.test(main)) bad.push('js/main.js does not take APP_VERSION from js/release.js');
if (!footer) bad.push('the footer does not take the version and date from APP_VERSION and RELEASE_DATE');
const log = readFileSync(join(root, 'CHANGELOG.md'), 'utf8').match(/^## \[?(\d+\.\d+\.\d+)\]?\s*[-–—·(]*\s*(\d{4}-\d{2}-\d{2})?/m);
if (!log || log[1] !== V || (log[2] && log[2] !== D)) bad.push(`CHANGELOG's latest entry ${log?.[1]} ${log?.[2] ?? ''} differs from ${V} ${D}`);
if (write) console.log(`rewrote ${changed} file(s) to ?v=${V}`);
const ok = write || !bad.length;
console.log(`${ok ? 'PASS' : 'FAIL'}  P13-versions: ${n} app URLs in ${files.length} files carry ?v=${V}; footer "Version ${V} · ${D}" from APP_VERSION and RELEASE_DATE${bad.length && !write ? '; ' + bad.slice(0, 6).join('; ') + (bad.length > 6 ? ` … ${bad.length - 6} more` : '') : ''}`);
process.exit(ok ? 0 : 1);
