// In the browser, for showme.test.mjs: a runtime on a made-up desktop, on a clock of its own (a
// trip of seconds takes milliseconds), and what a Show me on it looked like from outside.
import { createRuntime } from '../../runtime/index.js';
import { loadDesigns } from '../../engine/designs.js';
import { arrive, baseOf } from '../../engine/travel.js';
import { snapShape } from '../../engine/companion.js';
import { discoverLedges, FLOOR } from '../../engine/world.js';
import { ACTIONS, readyTravel, possible } from '../../engine/catalog.js';

export const W = 1440, H = 900;             // the screen, in its logical pixels
const MENU_BAR = 30, DOCK = 830;            // where windows start, and the top of the Dock
const DOCK_Z = 1000;                        // the Dock is in front of windows

// A window: its top edge to stand on (4 pixels in from its corners) and what it covers.
const win = (id, z, l, t, r, b) => ({
  surface: { id: `win:${id}:top`, ownerId: `win:${id}`, kind: 'edge', x1: l + 4, x2: r - 4, y: t, weight: 2 },
  occluder: { id: `win:${id}`, z, l, t, r, b },
});
const icon = (n, x, y) => ({ id: `desktop:icon${n}:top`, ownerId: 'desktop', kind: 'edge', x1: x, x2: x + 64, y, weight: 0.4, room: 100 });
function desktop({ windows = [], icons = [], floor = {} } = {}) {
  const f = { x1: 0, x2: W, y: DOCK, z: DOCK_Z, weight: 0.4, ...floor };
  const dock = { id: 'taskbar:dock', z: f.z, l: f.x1, t: f.y + 2, r: f.x2, b: H };
  return { viewport: { width: W, height: H, dpr: 1 }, ceiling: MENU_BAR, floor: f,
    surfaces: [...windows.map(w => w.surface), ...icons],
    occluders: [...windows.map(w => w.occluder), dock, ...(icons.length ? [{ id: 'desktop', z: 0, l: 0, t: 0, r: 0, b: 0 }] : [])] };
}
const maximized = z => win('max', z, 0, MENU_BAR, W, DOCK);
export const DESKTOPS = {
  'only the floor': desktop(),
  'a narrow floor': desktop({ floor: { x1: 400, x2: 1040 } }),
  'a maximized window': desktop({ windows: [maximized(5)] }),
  'one window': desktop({ windows: [win('a', 5, 360, 280, 1080, 700)] }),
  'windows and icons': desktop({ windows: [win('a', 5, 120, 240, 820, 660), win('b', 4, 680, 400, 1340, 780)], icons: [icon(1, 1360, 60), icon(2, 1360, 160), icon(3, 1360, 260)] }),
  'a window down to the floor': desktop({ windows: [win('a', 5, 360, 280, 1080, DOCK)] }),
  'a window over the rest': desktop({ windows: [maximized(5), win('a', 4, 360, 280, 1080, 700)] }),
};
// Unlike a real one: a window in front of the whole floor or most of it, a floor that is mostly not for
// staying on, a short one, and one too short to go anywhere on.
export const ODD = {
  'everything covered': desktop({ windows: [win('all', DOCK_Z + 1, 0, 0, W, H)] }),
  'a floor mostly covered': desktop({ windows: [win('all', DOCK_Z + 1, 300, 0, W - 300, H)] }),
  'a floor mostly to pass by on': desktop({ floor: { rest: [[1300, W]] } }),
  'a floor only to pass by on': desktop({ floor: { rest: [] } }),
  'a short floor': desktop({ floor: { x1: 585, x2: 855 } }),
  'no room': desktop({ windows: [maximized(5)], floor: { x1: 700, x2: 850 } }),
};

// The same random numbers every time.
function seed(n) {
  let a = n >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// One a person made, without a way to travel of its own: only those go by the general ones (engine/catalog.js).
const MADE = 'my-robin0000001';
const designsOf = async (ids = null) => {
  const { clawd: { moves: { travel, ...moves }, ...clawd }, ...designs } = await loadDesigns(ids && [...new Set(['clawd', ...ids.filter(id => id !== MADE)])]);
  return { ...designs, ...(!ids || ids.includes('clawd') ? { clawd: { ...clawd, moves: { travel, ...moves } } } : {}), ...(!ids || ids.includes(MADE) ? { [MADE]: { ...clawd, id: MADE, moves } } : {}) };
};
// The general ways to travel, each with one that goes by it: [{ way, id }].
export async function generalWays() {
  const made = (await designsOf())[MADE];
  return ACTIONS.filter(a => a.general && possible(made, a.id)).map(a => ({ way: a.id, id: MADE }));
}
// Every companion's own ways: [{ way, id }], each once.
export async function ownWays() {
  const found = new Map();
  for (const d of Object.values(await loadDesigns())) for (const way of readyTravel(d)) if (!found.has(way)) found.set(way, { way, id: d.id });
  return [...found.values()];
}
// The general ways in use on this frame, by what the companion wears or has put into the world: a pack
// (its name begins like its way's), a parachute, or a thing named like the way.
const usedNow = (me, things, ways) => ways.filter(way => things.some(p => p.kind === way)
  || (way === 'parachute' ? me.chute >= 1 : !!me.pose.pack && me.pose.pack.slice(0, 3) === way.slice(0, 3)));
const GENERAL = ACTIONS.filter(a => a.general).map(a => a.id);

// Every ability that is somebody's own way to travel, by name: one may hand a trip on to another.
let abilities = null;
const allWays = async () => (abilities ??= new Map(await Promise.all((await ownWays()).map(async ({ way }) => [way, (await import(`../../engine/abilities/${way}.js`)).default]))));

// A desktop with these companions resting on it. `on`: the surface the first one is on, `at`: how far
// along it, or how far along each of them is.
export async function open(name, ids, { on = 'floor', at = 0.5, n = 1, options = {}, settings = {}, world = DESKTOPS[name] ?? ODD[name] } = {}) {
  seed(n);
  let time = 1000, next = 0;
  const frames = new Map(), saved = new Map();
  const clock = { now: () => time, requestFrame: cb => { frames.set(++next, cb); return next; }, cancelFrame: id => frames.delete(id) };
  const pump = async (count = 1) => {
    for (let i = 0; i < count; i++) {
      time += 16;
      const batch = [...frames.values()]; frames.clear();
      for (const cb of batch) cb();
      await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    }
  };
  let current = world;
  // (Nobody looks at the picture: it is one pixel large, whatever size it is given. Of a whole screen, frame by frame, a computer without a
  // graphics card would do little else.)
  const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
  for (const side of ['width', 'height']) { let given = 1; Object.defineProperty(canvas, side, { get: () => given, set(size) { given = size; } }); }
  const runtime = await createRuntime({ canvas, designs: await designsOf(ids), clock, languages: { preferred: () => ['en'] },
    world: { snapshot: () => current }, storage: { get: k => saved.get(k), set: (k, v) => saved.set(k, v) },
    options: { companions: ids, alive: false, ...options } });
  for (const [id, s] of Object.entries(settings)) runtime.setCompanion(id, s);
  runtime.start();
  await pump(90);
  const cast = runtime.inspect.cast;
  // (Whoever found no place of its own at the start is out of sight until there is one, and takes none from anybody: here each
  // gets its place by hand, so it stops waiting first, and is to be seen.)
  for (const me of cast) runtime.commands.run(me, async () => {});
  await pump(5);
  cast.forEach((me, i) => {
    const ledge = (i === 0 && discoverLedges().find(l => l.id === on)) || FLOOR, g = ledge.geom();
    const x = [at].flat()[i] ?? (i + 0.5) / cast.length;
    // (In a run of its own: one that has just set off for a better place would go on.)
    runtime.commands.run(me, async () => { arrive(me, { ledge, dx: (g.x2 - g.x1) * x, rest: 'stand' }); snapShape(me); });
  });
  await pump(5);
  return { runtime, saved, pump, set world(w) { current = w; }, get world() { return current; }, close: () => runtime.destroy() };
}

// What a promise resolves to, with frames until it does.
export async function answer(d, promise, most = 4000) {
  let value, over = false;
  promise.then(v => { value = v; over = true; });
  for (let i = 0; i < most && !over; i++) await d.pump(1);
  return over ? value : 'never over';
}

// Plays a Show me and watches the companion on every frame.
export async function show(d, id, key, { most = 4000, during = null } = {}) {
  const { runtime, pump } = d, me = runtime.inspect.all[id], all = await allWays(), before = JSON.stringify([...d.saved]), settings = JSON.stringify(runtime.getCompanion(id));
  const from = { x: me.x, y: me.y }, used = new Set(), seen = { far: 0, up: 0, off: 0 };
  const outside = b => (b ? Math.max(0, -b.l, b.r - W, -b.t, b.b - H) : 0);   // px of its body past the screen's edges
  // What its own way was asked for while it was on its way, and which others it handed the trip to.
  let over = false, played, travels = 0, within = 0;
  const handed = new Set(), marks = new Set(), real = new Map([...all].map(([way, a]) => [way, a.travel]));
  for (const [way, a] of all) a.travel = async (...args) => {
    if (args[1].me !== me) return real.get(way).apply(a, args);
    if (way !== key) { if (within) handed.add(way); return real.get(way).apply(a, args); }
    if (!within) handed.clear();                             // (each trip on its own: the last one counts)
    travels++; within++;
    try { return await real.get(way).apply(a, args); } finally { within--; }
  };
  // The sides of windows it went up or down along: how much of the way from end to end, at most.
  const climbed = new Map();
  const sides = d.world.surfaces.filter(q => q.kind === 'edge' && q.ownerId?.startsWith('win:')).flatMap(q => { const o = d.world.occluders.find(w => w.id === q.ownerId); return [[q.id + 'L', o.l, o], [q.id + 'R', o.r, o]]; });
  try {
    (runtime.showMe.play?.(id, key) ?? runtime.showMe.run(id, key)).then(v => { played = v; over = true; });
    let frames = 0;
    for (; frames < most && !over; frames++) {
      await pump(1);
      during?.(frames, me);
      for (const way of usedNow(me, [...runtime.inspect.props].filter(p => p.owner === me), GENERAL)) used.add(way);
      if (within) {
        for (const p of runtime.inspect.props) if (p.owner === me) marks.add(p.kind ?? 'a thing');
        if (me.tint) marks.add('tinted');
        if (me.alpha < 0.05) marks.add('gone');
        for (const [side, x, o] of sides) if (Math.abs(me.x - x) < 14 * me.s && me.y > o.t && me.y < o.b) {
          const c = climbed.get(side) ?? { t: me.y, b: me.y };
          climbed.set(side, { t: Math.min(c.t, me.y), b: Math.max(c.b, me.y), h: o.b - o.t });
        }
      }
      if (me.alpha < 0.5) continue;
      seen.far = Math.max(seen.far, Math.hypot(me.x - from.x, me.y - from.y));
      seen.up = Math.max(seen.up, from.y - me.y);
      seen.off = Math.max(seen.off, outside(me.bbox));
    }
    await pump(40);
    const base = me.anchor && baseOf(me.anchor), pt = base?.geom();
    return { played: over ? played : 'never over', used: [...used], own: travels, handed: [...handed], marks: [...marks].sort(),
      climbed: Math.max(0, ...[...climbed.values()].map(c => (c.b - c.t) / c.h)), x: me.x, s: me.s, far: Math.round(seen.far / me.s), up: Math.round(seen.up / me.s),
      off: Math.round(seen.off), frames, endsOff: Math.round(outside(me.bbox)), rests: !!pt && me.idle && me.alpha === 1 && !me.moving && Math.abs(me.y - pt.y) < 3, on: base?.id ?? null,
      kept: settings === JSON.stringify(runtime.getCompanion(id)) && before === JSON.stringify([...d.saved]) };
  } finally { for (const [way, a] of all) a.travel = real.get(way); }
}

// The settings menu over that desktop, at the moves of `id`, for a host whose companions play elsewhere: showMe(id, key, options) is its
// answer. click(key): on that Show me. said(): what the menu says then.
export async function menu(d, id, showMe) {
  const { mountSettings } = await import('../../ui/menu.js'), root = document.createElement('div'), press = selector => root.querySelector(selector).click();
  document.body.append(root);
  const menu = mountSettings({ root, runtime: d.runtime, showMe });
  menu.choose(id);
  press('[data-focus="tab:moves"]');
  press('[data-focus="moves:basics"]');      // (the ones everybody has are closed at first)
  return {
    click: key => press(`[data-focus^="show:"][data-focus$=":${key}"]`),
    settle: () => new Promise(resolve => setTimeout(resolve, 50)),
    said: () => root.querySelector('.told').textContent,
    close() { menu.destroy(); root.remove(); },
  };
}
