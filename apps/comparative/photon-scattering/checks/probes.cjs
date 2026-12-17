// Probes of the template gate (App Standard, Part 2), added in 0.7.3 and run by full.cjs (section 17).
//   restore: from Expert with every control changed, "Restore default settings" gives the first-visit state, Basic included
//   share:   the link copied by the toolbar button opens in another browser with the same parameters, view and level
//   change:  a setting moved during a Pilot Wave run draws without an error
// Alone: node checks/probes.cjs
const L = require('./lib.cjs');
const ctx = (b) => b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'] });
const click = (p, text) => p.evaluate((t) => { const b = [...document.getElementById('sharedControls').shadowRoot.querySelectorAll('button'), ...document.querySelectorAll('button')].find((x) => x.textContent.trim() === t && x.offsetParent !== null); if (!b) throw new Error('no button ' + t); b.click(); }, text);

// What the page is: the parameters of the model, and what every control shows (a page can hold the right number behind a slider that shows another).
const state = (p) => p.evaluate(() => {
  const s = window.__ps.S, ctl = document.getElementById('sharedControls'), shown = {};
  for (const e of document.querySelectorAll('#controls .ps-tab input, #controls .ps-tab select')) shown[e.id] = e.type === 'checkbox' ? e.checked : e.value;
  return { raw: { ...s.raw }, det: { ...s.det }, view: s.view, dim: s.dim, level: document.body.dataset.qonticLevel, storedLevel: localStorage.getItem('qontic-photon-scattering-level'),
    display: { particles: s.particles, paths: s.paths, crests: s.crests, wavelets: s.wavelets, arrows: s.arrows, gain: s.gain, bins: s.bins, sort: s.sort, lined: s.lined, speed: s.speed },
    shared: { speed: ctl.getAttribute('speed'), view: ctl.getAttribute('interpretation'), level: ctl.getAttribute('level'), tab: ctl.getAttribute('active-tab') || 'core' }, shown, model: { V: s.su.V, d: s.su.d }, folds: document.getElementById('vdDetails').open };
});
const flat = (o, pre = '', out = {}) => { for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') flat(v, pre + k + '.', out); else out[pre + k] = v; return out; };
const differ = (a, b, skip = () => false) => { const A = flat(a), B = flat(b); return [...new Set([...Object.keys(A), ...Object.keys(B)])].filter((k) => !skip(k) && !(typeof A[k] === 'number' && typeof B[k] === 'number' ? Math.abs(A[k] - B[k]) < 1e-9 : A[k] === B[k])).map((k) => `${k}: ${A[k]} / ${B[k]}`); };

// Move every control that is in the panel to a value that is not its first one, as input and change events.
const changeAll = (p, skip = []) => p.evaluate((skip) => {
  const n = []; for (const e of document.querySelectorAll('#controls .ps-tab input, #controls .ps-tab select')) { if (skip.includes(e.id)) continue;
    if (e.type === 'checkbox') e.checked = !e.checked; else if (e.tagName === 'SELECT') e.selectedIndex = (e.selectedIndex + 1) % e.options.length; else if (e.type === 'number') e.value = '77';
    else { const lo = +e.min, hi = +e.max, st = +e.step || 1, v = lo + Math.round(0.6 * (hi - lo) / st) * st; e.value = String(Math.abs(v - +e.value) < st / 2 ? v + st : v); }
    e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); n.push(e.id); }
  return n; }, skip);

async function restore(b, ok, errs) {
  const c = await ctx(b), p0 = await L.open(c, '', undefined, { rest: true }), first = await state(p0); errs.push(...p0.errs); await p0.close();
  ok(first.level === 'basic' && first.view === 'orthodox', 'first visit: level Basic, view Orthodox', `d = ${first.raw.d}, n = ${first.raw.n}`);
  const p = await L.open(c, '?level=expert', undefined, { rest: true }); const ids = await changeAll(p); await click(p, 'Many Worlds'); await p.evaluate(() => document.getElementById('sortBtn').click());
  await p.evaluate(() => { const e = document.getElementById('sharedControls').shadowRoot.querySelector('.qontic-speed input'); e.value = '3'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await L.sleep(p, 900);
  const changed = await state(p), n = differ(first, changed); ok(changed.level === 'expert' && n.length > 30, `   Expert, ${ids.length} controls moved, Many Worlds, sorted, speed 3`, `${n.length} entries of the state differ from the first visit`);
  await Promise.all([p.waitForNavigation({ timeout: 15000 }), click(p, 'Restore default settings')]); await p.waitForFunction(() => window.__ps && window.__ps.S.su); await L.sleep(p, 900);
  const back = await state(p), left = differ(first, back); ok(left.length === 0, '"Restore default settings" gives the first-visit state: every parameter, control, the view and the level Basic', left.length ? left.join('; ') : `${Object.keys(flat(first)).length} entries equal, level ${back.level}`);
  errs.push(...p.errs); await p.close();
  const p2 = await L.open(c, '', undefined, { rest: true }), again = differ(first, await state(p2)); ok(again.length === 0, '   the next visit in the same browser also opens in that state', again.join('; ')); errs.push(...p2.errs); await p2.close(); await c.close();
}

async function share(b, ok, errs) {
  // what a link has to carry: the parameters of the model, the detector slit, the view, 2D or 3D, the level. Appearance (Display tab, speed, sort) is not a parameter.
  const skip = (k) => /^(storedLevel|folds|display\.|shared\.(speed|tab))/.test(k) || /^shown\.(particles|paths|crests|wavelets|arrows|gain|bins|camera|sendCount)$/.test(k);
  const set = (o) => async (p) => { for (const [id, v] of Object.entries(o)) await L.set(p, id, v); };
  const cases = [
    ['Basic, Orthodox, d = 0.67', 'Basic', 'Orthodox', set({ d: 0.67 })],
    ['Basic, laser off, Pilot Wave', 'Basic', 'Pilot Wave', set({ laser: false })],
    ['Standard, every Standard parameter, Pilot Wave', 'Standard', 'Pilot Wave', set({ d: 0.8, n: 3, dg: 0.25, v: 2000 })],
    ['Standard, two slits, 3D, Many Worlds', 'Standard', 'Many Worlds', set({ geom: 'slits', d: 0.44, v: 1000, dim: '3d' })],
    ['Expert, every control of the Core and Advanced tabs moved, Many Worlds', 'Expert', 'Many Worlds', (p) => changeAll(p, ['dim', 'camera'])],
    ['Expert, Gaussian photon number, detector slit', 'Expert', 'Pilot Wave', set({ kind: 'gaussian', nbar: 2.3, sigmaN: 1.4, detOn: true, detPos: 70, detWidth: 12 })],
    ['Expert, 1995 detector slit, case III', 'Expert', 'Orthodox', set({ cas: 'III', kd: 3.3 })],
    ['Expert, 1995 fit, lab scale, wide beam', 'Expert', 'Orthodox', set({ kind: 'chapman', scale: 'lab', beam: 2.5, lam: 0.7, M: 5, dv: 5, seed: 42 })],
  ];
  for (const [name, level, view, act] of cases) {
    const a = await ctx(b), p = await L.open(a, '', undefined, { rest: true }); await L.level(p, level); await click(p, view); await act(p); await L.sleep(p, /3D/.test(name) ? 2500 : 500);
    const sent = await state(p); await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Share link').click()); await L.sleep(p, 200);
    const url = await p.evaluate(() => navigator.clipboard.readText()); errs.push(...p.errs); await a.close();
    // opened twice: in a clean browser, and in one that remembers another level
    for (const other of [null, level === 'Expert' ? 'basic' : 'expert']) {
      const r = await ctx(b); if (other) await r.addInitScript((l) => { if (!sessionStorage.getItem('seen')) { sessionStorage.setItem('seen', '1'); localStorage.setItem('qontic-photon-scattering-level', l); } }, other);
      const q = await L.open(r, new URL(url).search, undefined, { rest: true }); if (/3D/.test(name)) await L.sleep(q, 2500); const d = differ(sent, await state(q), skip);
      ok(d.length === 0, `share link, ${name}${other ? `, opened where ${other} is remembered` : ''}`, d.length ? 'sent / opened: ' + d.join('; ') : new URL(url).search); errs.push(...q.errs); await r.close();
    }
  }
}
// A setting changed during a Pilot Wave run, and a frame drawn before the first atom of the new run has left (the clock held still
// makes that certain): 0.7.2 threw here about once in five runs of these probes.
async function change(b, ok, errs) {
  for (const q of ['?view=pilot', '?view=pilot&dim=3d']) { const p = await L.open(b, q); await L.sleep(p, 1500);
    const r = await p.evaluate(() => { const now = performance.now, t = now.call(performance); performance.now = () => t; try { const e = document.getElementById('d'); e.value = '0.9'; e.dispatchEvent(new Event('input', { bubbles: true })); const n = window.__ps.S.flight.length; window.__ps.render(); return { n }; } catch (x) { return { e: String(x) }; } finally { performance.now = now; } });
    ok(!r.e && r.n === 0, `path separation moved during a Pilot Wave run${/3d/.test(q) ? ', 3D' : ''}: the next frame is drawn before any atom has left`, r.e || 'no error'); errs.push(...p.errs); await p.close(); }
}
module.exports = { restore, share, change };

if (require.main === module) (async () => {
  let bad = 0, n = 0; const errs = [], ok = (c, what, detail = '') => { n++; if (!c) bad++; console.log(`${c ? 'ok  ' : 'FAIL'} ${what}${detail ? '  [' + detail + ']' : ''}`); };
  const b = await L.launch(); await restore(b, ok, errs); await share(b, ok, errs); await change(b, ok, errs); ok(errs.length === 0, 'no console error', errs.join(' | ')); await b.close(); console.log(`\n${n} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
