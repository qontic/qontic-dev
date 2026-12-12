// Shared by the browser checks. The site folder is served by `python3 -m http.server 8765 --bind 127.0.0.1`.
// node checks/<name>.cjs   (screenshots go to checks/shots/)
const path = require('path'), fs = require('fs');
const playwright = require(process.env.HOME + '/qontic-dev/tools/node_modules/playwright');
const PORT = process.env.PS_PORT || 8765;      // another port when the shared server is busy: PS_PORT=8766 node checks/full.cjs (python3 serve.py 8766)
const BASE = `http://127.0.0.1:${PORT}/apps/comparative/photon-scattering/index.html`;
const SHOTS = path.join(__dirname, 'shots');
const launch = () => playwright.chromium.launch({ args: ['--use-angle=metal', '--enable-unsafe-swiftshader'] });
// The page waits for Start (0.8.0). A test that watches a run gets one, as a user would start it; 'autoplay=0' in the query gives a page at
// rest, its wave included, and { rest: true } the page as a first visitor finds it.
async function open(browser, query = '', size = [1440, 1000], { rest = false } = {}) {
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 }); page.errs = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errs.push(m.text().slice(0, 200)); }); page.on('pageerror', (e) => page.errs.push((String(e) + ' ' + String(e.stack || '').split('\n').slice(1, 4).map((x) => x.trim().replace(/https?:\S*\/js\//, '')).join(' < ')).slice(0, 400)));
  let dropped = 0; page.on('requestfailed', (r) => { if (/ERR_CONNECTION/.test(r.failure()?.errorText || '')) dropped++; });
  await page.goto(BASE + query); const up = () => page.waitForFunction(() => window.__ps && window.__ps.S.su, null, { timeout: 15000 });
  // serve.py now and then resets a connection (1 of 60 loads, 11 Dec 2026) and a module is missing: load once more, only then
  try { await up(); } catch (e) { if (!dropped) throw e; page.errs.length = 0; await page.goto(BASE + query); await up(); }
  if (!rest && !/autoplay=0|quiz/.test(query)) { await shell(page, /^Start$/); await page.waitForTimeout(100); }
  await page.waitForTimeout(700); return page;
}
// set a control by id as a user would: value, then input and change events
const set = (page, id, value) => page.evaluate(([id, value]) => { const e = document.getElementById(id); if (e.type === 'checkbox') e.checked = value; else e.value = String(value); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, value]);
const shell = (page, re) => page.evaluate((src) => { const R = new RegExp(src, 'i'), c = document.getElementById('sharedControls'); const all = [...c.shadowRoot.querySelectorAll('button'), ...document.querySelectorAll('button')]; const b = all.find((x) => R.test(x.textContent.trim()) && x.offsetParent !== null) || all.find((x) => R.test(x.textContent.trim())); if (b) b.click(); return !!b; }, re.source);
const view = (page, name) => shell(page, new RegExp('^' + name + '$'));
const level = async (page, name) => { await shell(page, new RegExp('^' + name + '$')); await page.waitForTimeout(350); };
const box = (page, sel) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }; }, sel);
async function shot(page, name, sel) { const file = path.join(SHOTS, name + '.png'); const clip = sel ? await box(page, sel) : undefined; const buf = await page.screenshot({ path: file, clip }); return { file, buf }; }
// mean absolute difference (0..255) between two PNG buffers of the same size, and the fraction of pixels that changed by more than 12
async function diff(page, a, b) {
  return page.evaluate(async ([A, B]) => {
    const load = (b64) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = 'data:image/png;base64,' + b64; });
    const [ia, ib] = await Promise.all([load(A), load(B)]); const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data; g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
    let s = 0, ch = 0; const n = c.width * c.height; for (let i = 0; i < da.length; i += 4) { const d = (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3; s += d; if (d > 12) ch++; }
    return { mean: +(s / n).toFixed(3), changed: +(ch / n).toFixed(4) };
  }, [a.toString('base64'), b.toString('base64')]);
}
// several PNG files on one sheet (for a person to look at), each scaled to width w
async function sheet(browser, files, name, { cols = 4, w = 480, labels = [] } = {}) {
  const page = await browser.newPage({ viewport: { width: cols * w, height: 400 } });
  const data = files.map((f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
  const h = await page.evaluate(async ([data, cols, w, labels]) => {
    const ims = await Promise.all(data.map((d) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = d; })));
    const hh = Math.max(...ims.map((im) => Math.round(im.height * w / im.width))), rows = Math.ceil(ims.length / cols);
    const c = document.createElement('canvas'); c.width = cols * w; c.height = rows * (hh + 22); document.body.style.margin = '0'; document.body.style.background = '#000'; document.body.append(c); const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    ims.forEach((im, i) => { const x = (i % cols) * w, y = Math.floor(i / cols) * (hh + 22); g.drawImage(im, x, y + 22, w, Math.round(im.height * w / im.width)); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(labels[i] || '', x + 6, y + 16); });
    return c.height;
  }, [data, cols, w, labels]);
  await page.setViewportSize({ width: cols * w, height: h }); const file = path.join(SHOTS, name + '.png'); await page.screenshot({ path: file }); await page.close(); return file;
}
const sleep = (page, ms) => page.waitForTimeout(ms);
// words on the first screen and the share of the window taken by the stage
const firstScreen = (p, stageSel) => p.evaluate((stageSel) => {
  const W = innerWidth, H = innerHeight; let words = 0; const seen = new Set();
  const walk = (root) => { const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = tw.nextNode())) { const e = n.parentElement; if (!e || seen.has(n)) continue; seen.add(n); const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || e.closest('script,style,option,[hidden]')) continue; const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.width < 1 || b.height < 1 || b.bottom < 0 || b.top > H || b.right < 0 || b.left > W) continue; words += (n.textContent.trim().match(/\S+/g) || []).length; } for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot); };
  walk(document.body);
  const s = document.querySelector(stageSel).getBoundingClientRect(); return { words, stage: Math.round(1000 * s.width * s.height / (W * H)) / 10, stagePx: `${Math.round(s.width)} x ${Math.round(s.height)}` };
}, stageSel);
module.exports = { playwright, firstScreen, launch, open, set, shell, view, level, box, shot, diff, sheet, sleep, SHOTS, BASE, fs, path };
