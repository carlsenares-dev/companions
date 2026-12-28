// A pretend stage for the tests of the player skins' moves: one window's top with companions on it,
// and a clock that's stepped by hand.

const nothing = () => {};
const blank = () => new Proxy({ globalAlpha: 1 }, { get: (t, k) => (k in t ? t[k] : nothing), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document = { createElement: () => { const ctx = blank(); return { getContext: () => ctx }; } };   // (the engine makes its canvases as it loads)
const { env, startRun } = await import('../../engine/core.js'), { useClock } = await import('../../engine/clock.js');
const { initWorld, discoverLedges, refreshWorld } = await import('../../engine/world.js'), { props, drawStage, drawStageFront, clearProps } = await import('../../engine/stage.js');
const { cast, makeCompanion, morph, resetPose, applyRest, snapShape, spotPoint } = await import('../../engine/companion.js'), { arrive } = await import('../../engine/travel.js');

let now = 1000, waiting = [];
export const time = () => now;
export const later = (cb, ms) => { waiting.push({ at: now + ms, cb }); };
useClock({ now: time, frame: cb => later(cb, 1), later });
export async function pass(ms, each = nothing, step = 16) {
  for (const end = now + ms; now < end;) {
    now += step;
    const due = waiting.filter(w => w.at <= now);
    waiting = waiting.filter(w => w.at > now);
    for (const w of due) w.cb(now);
    await new Promise(setImmediate);
    for (const me of cast) morph(me, now);
    drawStage(now); drawStageFront(now);
    each();
  }
}
env.ctx = blank();

export const S = 4;
const body = { kind: 'art', main: 'A', art: ['AAAAAAAA', ...Array(7).fill('ACCCCCCA'), ...Array(5).fill('BBBBBBBB')], palette: { A: '#604020', B: '#2F7D3A', C: '#E8B890' }, eyes: { style: 'none', at: [] },
  arms: { style: 'block', row: 8, width: 2, length: 5, art: ['BB', 'BB', 'BB', 'CC', 'CC'] }, legs: { style: 'block', cols: [0, 4], width: 4, length: 3, art: ['BBBB', 'AAAA', 'AAAA'] } };
// A window's top from x1 to x2 (its pixels) at height y, and someone standing on it at x (and others).
export function scene({ x1 = 0, x2 = 200, y = 60, x = 100, others = [], ...more } = {}) {
  Object.assign(env, { S, W: 200 * S, H: 100 * S });
  initWorld({ snapshot: () => ({ surfaces: [{ id: 'w', ownerId: 'win', kind: 'edge', x1: x1 * S, x2: x2 * S, y: y * S, ...more }], occluders: [], floor: { y: 94 * S, x1: 0, x2: 200 * S }, viewport: { width: 200 * S, height: 100 * S } }) });
  refreshWorld(); props.clear();
  const ledge = discoverLedges().find(l => l.id === 'w');
  const all = [x, ...others].map(at => { const me = makeCompanion({ id: 'p' + at, body }, S); arrive(me, { ledge, dx: (at - x1) * S, rest: 'stand' }); return me; });
  cast.splice(0, cast.length, ...all);
  return all;
}
// What the runtime does when something else begins: a new run, and once the old one has cleaned up,
// everyone back on their feet, on the ground (settle in runtime/index.js; it would also make them
// visible again, but a move that hides someone has to do that itself).
export async function interrupt(...all) {
  for (const me of all) startRun(me);
  await pass(32);
  for (const me of all) { me.sleeping = me.moving = false; me.jump = me.bob = 0; clearProps(me); resetPose(me); if (me.anchor && spotPoint(me, me.anchor)) applyRest(me, me.anchor); snapShape(me); }
}
export const kinds = () => [...props].map(p => p.kind);
