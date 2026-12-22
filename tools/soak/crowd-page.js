// The page's half of crowd.mjs: the real runtime on a desktop of a few windows, a frame at a time on a pretend clock,
// with what each part of a frame took. (It imports nothing up here: how long everything takes to load is measured too.)

const FRAME = 1000 / 30;                 // ms from one frame to the next, as the desktop app draws moving companions
const VIEW = { width: 1920, height: 1080, dpr: 1 }, FLOOR_Y = 1032;
const WINDOWS = [
  { id: 'browser', l: 180, t: 210, r: 1080, b: 860, z: 1 },
  { id: 'editor', l: 760, t: 420, r: 1560, b: 960, z: 2 },
  { id: 'notes', l: 1240, t: 160, r: 1780, b: 520, z: 3 },
  { id: 'files', l: 60, t: 640, r: 620, b: 1000, z: 4 },
];
const ICONS = 8;                         // on the desktop, down the right side

// A desktop as a host tells it: each window's top, a box in it with a bit of room above, and its bottom to hang from;
// icons; the taskbar as the floor. remove(id) closes a window.
function desktop() {
  let windows = WINDOWS;
  const icons = Array.from({ length: ICONS }, (_, i) => ({ id: `icon${i}`, ownerId: 'desktop', kind: 'edge', x1: 1810, x2: 1890, y: 120 + 110 * i, weight: 0.6, room: 80 }));
  const make = () => ({
    viewport: VIEW, floor: { x1: 0, x2: VIEW.width, y: FLOOR_Y, z: 100 },
    surfaces: [...windows.flatMap(w => [
      { id: `${w.id}:top`, ownerId: w.id, kind: 'edge', x1: w.l + 4, x2: w.r - 4, y: w.t, weight: 2 },
      { id: `${w.id}:box`, ownerId: w.id, kind: 'edge', x1: w.l + 60, x2: w.r - 60, y: w.t + 120, weight: 1.2, room: 84 },
    ]), ...icons],
    undersides: windows.map(w => ({ id: `${w.id}:under`, ownerId: w.id, x1: w.l + 4, x2: w.r - 4, y: w.b, room: FLOOR_Y - w.b })),
    occluders: windows.map(w => ({ ...w })),
  });
  let current = make();                  // (made anew only when something changes, as the desktop app's is)
  return { snapshot: () => current, remove(id) { windows = windows.filter(w => w.id !== id); current = make(); } };
}

const real = performance.now.bind(performance);
const { port1, port2 } = new MessageChannel();
// The browser has had its turn when this comes back.
const turn = () => new Promise(done => { port1.onmessage = done; port2.postMessage(0); });
const HOPS = 100;                        // promises waited for in a row until every move has gone on: more than any is deep

// Brings these companions on screen. Gives what the start took, in ms, and what plays them.
export async function crowd({ ids, seed }) {
  const { seedOf, randomFrom } = await import('/preview/gallery/random.js');
  Math.random = randomFrom(seedOf(`crowd:${seed}:${ids.length}`));
  let now = 1000, next = null, input = null;
  Date.now = () => Date.UTC(2026, 0, 14, 10) + now;
  const t0 = real();
  const [{ createRuntime }, { loadDesigns }, { partyOn }, { duelOn }] = await Promise.all(
    ['/runtime/index.js', '/engine/designs.js', '/engine/together.js', '/engine/fights.js'].map(file => import(file)));
  const designs = await loadDesigns(ids), t1 = real();
  const canvas = document.querySelector('canvas'), ctx = canvas.getContext('2d'), world = desktop(), failed = [];
  // When a frame's drawing begins and ends: it clears the canvas first and tells where everyone is afterwards.
  let drawFrom = 0, drawTo = 0;
  const clear = ctx.clearRect.bind(ctx);
  ctx.clearRect = (...box) => { drawFrom ||= real(); clear(...box); };
  const runtime = await createRuntime({ canvas, designs, world, options: { companions: ids, size: 5, startOn: 'surfaces' },
    input: { subscribe(fn) { input = fn; return () => { input = null; }; } },
    clock: { now: () => now, requestFrame: cb => { next = cb; return 1; }, cancelFrame: () => { next = null; } } });
  runtime.on('hitRegions', () => { drawTo = real(); });
  runtime.on('change', c => { if (c.type === 'failed') failed.push(`${c.id}: ${c.text}`); });
  const t2 = real();
  runtime.start();

  // One frame: what the runtime's own loop took, drawing everyone (the canvas only notes what to paint), everyone's
  // moves going on, and painting it all.
  async function frame() {
    now += FRAME;
    const cb = next;
    next = null; drawFrom = drawTo = 0;
    const a = real(); cb?.(); const b = real();
    for (let i = 0; i < HOPS; i++) await null;                     // (still the same turn: the browser hasn't begun to paint)
    const c = real();
    ctx.getImageData(0, 0, 1, 1);
    const d = real(), drawing = drawTo - drawFrom;
    await turn();
    return [b - a - drawing, drawing, c - b, d - c];
  }
  // That many frames, or until `over`. Somebody types now and then (`awake`), or everyone would be asleep after 45 seconds.
  let awake = true;
  async function play(frames, over = () => false) {
    const list = [];
    for (let i = 0; i < frames && !over(); i++) {
      if (awake && i % 30 === 0) input({ type: 'activity' });
      list.push((await frame()).map(ms => Math.round(1000 * ms) / 1000));
    }
    return list;
  }
  const { cast } = runtime.inspect, { commands } = runtime;
  const start = { files: t1 - t0, runtime: t2 - t1, first: (await frame()).reduce((p, q) => p + q, 0) };

  // What only happens with others about (or to all of them at once): begins it, plays it to its end and gives the frames
  // it took, null when it didn't come about.
  const PARTS = {
    'a party': async () => { if (cast.length < 2) return null; commands.startParty(cast[0]); await play(300, partyOn); return partyOn() && play(3000, () => !partyOn()); },
    'a duel, the others watching': async () => { if (cast.length < 2) return null; commands.startDuel(cast[0], cast[1]); await play(300, duelOn); return duelOn() && play(3000, () => !duelOn()); },
    'an evil one about': async () => { const me = cast[0]; commands.turnEvil(me); await play(300, () => me.evil); return me.evil && play(3000, () => !me.evil); },
    'everyone asleep': async () => {
      awake = false; input({ type: 'idle', ms: 60000 });
      await play(3000, () => cast.every(me => me.sleeping));
      const list = await play(600);
      awake = true; input({ type: 'key' });
      return list;
    },
    'a window closing': async () => {
      const on = id => cast.filter(me => me.anchor?.ledge.ownerId === id).length;
      const most = WINDOWS.map(w => w.id).sort((p, q) => on(q) - on(p))[0];
      if (!on(most)) return null;
      world.remove(most);
      return play(90);
    },
  };
  // How many rectangles a frame paints: the same on every machine.
  async function rectangles(frames) {
    const canvases = CanvasRenderingContext2D.prototype, { fillRect } = canvases;
    let count = 0;
    canvases.fillRect = function (...box) { count++; fillRect.apply(this, box); };
    try { await play(frames); } finally { canvases.fillRect = fillRect; }
    return count / frames;
  }
  // How many companions are drawn exactly as in the frame before, and how many as then but for where they are.
  async function alike(frames) {
    const last = new Map(); let same = 0, moved = 0, all = 0;
    for (let i = 0; i < frames; i++) {
      await play(1);
      for (const me of cast) {
        if (me.alpha <= 0 || !me.rig) continue;
        const look = JSON.stringify([me.rig.px.map(([c, r, t]) => [c, r, me.look.color && /^(@|E$|C$)/.test(t) ? me.look.color(t, c, r, now) : t]), me.rig.layers, me.rot, me.alpha, me.s, me.pose.hold, me.chute, me.think]);
        const at = [Math.round(me.x), Math.round(me.y - me.jump + me.bob)].join(), was = last.get(me); all++;
        if (was?.look === look) { moved++; if (was.at === at) same++; }
        last.set(me, { look, at });
      }
    }
    return { same: same / all, moved: moved / all };
  }
  // Which rate the desktop app would draw at (desktop/app/pacing.js), as a share of the time.
  async function levels(frames) {
    const { createMotion } = await import('/desktop/app/pacing.js'), fx = await import('/engine/particles.js');
    const level = createMotion({ inspect: runtime.inspect, effects: () => fx.count?.() ?? 0, now: () => now, clock: () => now }), n = {};
    for (let i = 0; i < frames; i++) { await play(1); const l = level(); n[l] = (n[l] || 0) + 100 / frames; }
    return { n, why: level.reasons(), counts: typeof fx.count };
  }
  return { start, levels, alike, play, rectangles, together: async what => (await PARTS[what]()) || null, failed, here: () => cast.length, turn,
    // How long a frame is that has nothing in it: what the measuring itself takes.
    async empty(times = 500) { const t = real(); for (let i = 0; i < times; i++) await turn(); return (real() - t) / times; } };
}
export const TOGETHER = ['a party', 'a duel, the others watching', 'an evil one about', 'everyone asleep', 'a window closing'];
