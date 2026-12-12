// The guided run: the experiment in five steps, played by the simulation itself. Every step sets the page as a student would
// with the controls, sends atoms, and says in one line what came out; the numbers in the lines are read from the atoms on the
// screen and from the model, never written here. Leaving it puts back everything that was there before.
//
// app: { save(), restore(saved), set({ laser, d }), view(v), sort(on, lined), send(n), playing(on), busy(), facts(), changed() }
//   facts() -> { N, V, sig, model, sortedV, sortedSig, d, lands }  of the atoms on the screen now
const N = 1000, NV = 500;           // atoms in a step, and in each view of the last step
const READ = 5;                     // seconds a finished line stays before the next step begins by itself
const pc = (v) => `${Math.round(100 * Math.min(1, v))}`, V = (v, s) => `V = ${pc(v)} ± ${pc(s)} %`, int = (n) => n.toLocaleString('en-US');

// One scene: go(app) sets it up; during and after are the lines while the atoms fly and once they have landed.
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const SCENES = [
  { step: 1, go: (a) => { a.view('orthodox'); a.sort(false); a.set({ laser: false, d: 0.5 }); a.send(N); },
    during: () => 'Laser off. Each atom leaves one click; see where the clicks gather.',
    after: (f) => `Laser off: ${int(f.N)} atoms make full fringes, ${V(f.V, f.sig)}.` },
  { step: 2, go: (a) => { a.view('orthodox'); a.sort(false); a.set({ laser: true, d: 0.5 }); a.send(N); },
    during: (f) => `Laser on: each atom scatters one photon where its paths are ${f.d.toFixed(2)} wavelengths apart.`,
    after: (f) => `The overlaid fringes are nearly gone, ${V(f.V, f.sig)}: the photon recorded the path.` },
  { step: 3, go: (a) => a.sort(true),
    after: () => 'The same clicks, coloured by what their photon recorded: each colour has its own fringes.' },
  { step: 3, go: (a) => a.sort(true, true),
    after: (f) => `Each colour moved by its own shift: the fringes are back, ${V(f.sortedV, f.sortedSig)}.` },
  { step: 4, go: (a) => { a.sort(false); a.set({ laser: true, d: 0.1 }); a.send(N); },
    during: (f) => `Laser nearer grating 1: the paths are only ${f.d.toFixed(2)} wavelengths apart.`,
    after: (f) => `The fringes stay, ${V(f.V, f.sig)}: the photon cannot tell paths this close apart.` },
  { step: 5, go: (a) => { a.view('orthodox'); a.set({ laser: true, d: 0.5 }); a.send(NV); },
    during: () => 'Orthodox: the wave gives the probability of each click.',
    after: (f, m) => { m.lands = f.lands; return `Orthodox: ${int(f.N)} clicks, ${V(f.V, f.sig)}. Now the same atoms in the next view.`; } },
  { step: 5, go: (a) => { a.view('pilot'); a.set({ laser: true, d: 0.5 }); a.send(NV); },
    during: () => 'Pilot Wave: each atom is a particle guided by its wave.',
    after: (f, m) => `Pilot Wave: ${same(f.lands, m.lands ?? f.lands) ? 'the same' : 'other'} ${int(f.N)} clicks, ${V(f.V, f.sig)}.` },
  { step: 5, go: (a) => { a.view('mw'); a.set({ laser: true, d: 0.5 }); a.send(NV); },
    during: () => 'Many Worlds: each photon direction is a branch of the wave.',
    after: (f, m) => `Many Worlds: ${same(f.lands, m.lands ?? f.lands) ? 'the same' : 'other'} ${int(f.N)} clicks. The experiment does not choose between the views.` },
];
const STEPS = SCENES[SCENES.length - 1].step;

export function mountGuide({ button, bar, app }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');      // then nothing goes on by itself: Next moves the run along
  const pause = bar.querySelector('[data-guide="pause"]'), next = bar.querySelector('[data-guide="next"]'), leave = bar.querySelector('[data-guide="leave"]');
  let i = -1, saved = null, paused = false, read = 0, timer = 0, last = 0, memo = {};
  const on = () => i >= 0;
  function show() {
    bar.hidden = !on(); button.setAttribute('aria-pressed', String(on()));
    if (on()) { pause.textContent = paused ? 'Go on' : 'Pause'; pause.disabled = !app.busy() && (still.matches || i === SCENES.length - 1); next.disabled = i === SCENES.length - 1; }
    app.changed();
  }
  function enter(k) { i = k; read = 0; paused = false; SCENES[k].go(app); show(); }
  function start() { if (on()) return; saved = app.save(); memo = {}; last = performance.now(); enter(0); app.reveal(); clearInterval(timer); timer = setInterval(step, 200); }
  function stop() { if (!on()) return; clearInterval(timer); i = -1; const s = saved; saved = null; app.restore(s); show(); }
  function step() {
    const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000); last = now;
    if (!on() || paused || document.hidden || app.away() || app.busy()) return;
    if (read === 0) show();                                            // the atoms have landed: the finished line
    read += dt; if (read > READ && !still.matches && i < SCENES.length - 1) enter(i + 1);
  }
  function forward() { if (on() && i < SCENES.length - 1) enter(i + 1); }
  function toggle() { if (!on()) return; paused = !paused; if (app.busy()) app.playing(!paused); show(); }
  button.addEventListener('click', () => (on() ? stop() : start()));
  pause.addEventListener('click', toggle); next.addEventListener('click', forward); leave.addEventListener('click', stop);
  return { on, stop, toggle, start, forward, get scene() { return i; }, get paused() { return paused; }, scenes: SCENES.length,
    label: () => `${SCENES[i].step} of ${STEPS}`,
    line: () => { const s = SCENES[i], f = app.facts(); return app.busy() && s.during ? s.during(f) : s.after(f, memo); } };
}
