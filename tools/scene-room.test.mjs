// The larger scenes that put things down beside their companion (abilities/inboxzero.js, snailrace.js, littlemeteor.js,
// supper.js). A new one goes into SCENES below, and all of this is asked of it, too:
//   - wherever it starts, on a surface that is hardly wide enough and under a ceiling that is hardly high enough, nothing of it hangs over
//     the surface's ends or is drawn higher than it asked for; it ends, leaves nothing behind and takes no longer than a larger scene may
//   - it only plays where the host leaves it the room: a free stretch of the floor, a ceiling, buttons of a page
//   - its window gets narrower in the middle of it: it goes on as long as there is room, and else it is over at once
//   - its window is moved in the middle of it: everything goes along in the very same frame
//   - picked up in the middle of it, the companion is as it was before
//   - everything has its place before it is drawn, and nothing that is drawn as in the frame before is made anew
// A canvas that records where something is painted measures it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, crooked, props, env, hooks, ability, loadAbilities, spotPoint } from './lib/pretend-stage.mjs';
import { BoundsCanvas, BoundsContext } from './lib/bounds-canvas.mjs';
import { live } from './lib/live.mjs';

const { dine } = await import('../engine/abilities/supper.js');
const { count, setCount } = await import('../engine/abilities/worries.js');
const { clockNow } = await import('../engine/clock.js');
const { discoverLedges, refreshWorld } = await import('../engine/world.js');
const { arrive, baseOf } = await import('../engine/travel.js');
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const SCENES = { unread: ['inboxzero', 40], snail: ['snailrace', 20], dino: ['littlemeteor', 40], dracula: ['supper', 24] };   // (so high at most, in its pixels)
const GUESTS = ['clawd', 'duck', 'snail', 'cat', 'capybara', 'ghost'];
const designs = Object.fromEntries([...Object.keys(SCENES), ...GUESTS].map(id => [id, read(id)]));
await loadAbilities(Object.values(designs));

// What a prop paints now: [left, top, right, bottom] on screen, or null. (And how often it was put nowhere at all: NaN.)
class Measure extends BoundsContext {
  translate(x, y) { if (Number.isFinite(x) && Number.isFinite(y)) super.translate(x, y); else nowhere++; }
}
let nowhere = 0;
const measure = new Measure(new BoundsCanvas());
function painted(prop) {
  const { ctx } = env;
  measure.reset();
  env.ctx = measure;
  try { prop.draw?.(clockNow()); prop.drawFront?.(clockNow()); } finally { env.ctx = ctx; }
  return Number.isFinite(measure.bounds[0]) ? [...measure.bounds] : null;
}
// What a scene puts somewhere: no glow around it, no words.
const isThing = prop => !['glow', 'speech'].includes(prop.kind) && !prop.text;

for (const [id, [move, high]] of Object.entries(SCENES)) test(`${move}: nothing of it hangs over the ends, wherever it starts`, async () => {
  const sides = new Set();
  for (const at of [12, 20, 28, 36, 44, 52, 58]) {
    const s = at % 3 ? 3 : 4, stage = makeStage({ seed: `${move}${at}`, s, w: 200, h: 200, windows: [{ id: 'w', x1: 60, x2: 130, rise: 60 }] });
    try {
      const me = stage.add(designs[id], 'w', 60 + at);
      if (!ability(move).room(me)) continue;
      const t0 = stage.now(), y = spotPoint(me, me.anchor).y;
      let wide = [Infinity, -Infinity], up = 0, seen = 0;
      stage.run(me, g => ability(move).idle(g));
      assert.ok(await stage.play(40000, () => {
        for (const prop of props) {
          const b = prop.owner === me && isThing(prop) && painted(prop);
          if (!b) continue;
          seen++;
          wide = [Math.min(wide[0], b[0]), Math.max(wide[1], b[2])]; up = Math.max(up, (y - b[1]) / s);
        }
        return stage.now() - t0 > 1000 && !me.busy;
      }), 'it ends');
      if (stage.errors.length) throw stage.errors[0];
      const took = (stage.now() - t0) / 1000;
      assert.ok(took >= 12 && took <= 22, `it takes ${took.toFixed(1)} s`);
      assert.ok(seen > 100, 'it puts something down');
      assert.ok(wide[0] >= 60 * s - s && wide[1] <= 130 * s + s, `from ${at}: ${wide.map(x => (x / s).toFixed(1))} on a surface from 60 to 130`);
      assert.ok(up <= high, `${up.toFixed(1)} high`);
      assert.equal(props.size, 0);
      assert.deepEqual(crooked(me), []);
      if (move === 'inboxzero') assert.equal(count(me), 1, 'the last one it keeps');
      sides.add(me.x > (60 + at) * s ? 1 : me.x < (60 + at) * s ? -1 : 0);
    } finally { stage.done(); }
  }
  assert.ok(sides.size, 'there is room for it in an ordinary window');
});

for (const guest of GUESTS) test(`supper: a table between him and ${guest}, and nobody in it`, async () => {
  for (const [at, friend] of [[90, 130], [150, 110]]) {
    const stage = makeStage({ seed: guest + at, s: 4, w: 240 });
    try {
      const me = stage.add(designs.dracula, 'floor', at), F = stage.add(designs[guest], 'floor', friend), x = F.x, t0 = stage.now();
      assert.ok(hooks.playWith(me, [F], dine));
      let gap = Infinity, seen = 0;
      assert.ok(await stage.play(60000, () => {
        const table = [...props].find(p => p.kind === 'table' && p.there), b = table && painted(table);
        if (b) { seen++; gap = Math.min(gap, F.x > me.x ? F.x - F.shapes.normal.bw / 2 * F.s - b[2] : b[0] - F.x - F.shapes.normal.bw / 2 * F.s); }
        return stage.now() - t0 > 1000 && !me.busy && !F.busy;
      }), 'it ends');
      if (stage.errors.length) throw stage.errors[0];
      assert.ok(seen > 100, 'there is a table');
      assert.ok(gap >= 0, `${guest} stands ${-gap} px in the table`);
      assert.ok(Math.abs(F.x - x) < 1, 'who is asked to supper stays where it is');
      assert.equal(props.size, 0);
      for (const o of [me, F]) assert.deepEqual(crooked(o), []);
    } finally { stage.done(); }
  }
});

// How many lists of squares draw() makes, and how often it gives a canvas the size it has already (which empties it, and costs as much as a new one).
function madeBy(draw) {
  const size = Object.getOwnPropertyDescriptor(BoundsCanvas.prototype, 'width'), { push, map, filter } = Array.prototype, isCell = q => Array.isArray(q) && typeof q[2] === 'string';
  let n = 0;
  Object.defineProperty(BoundsCanvas.prototype, 'width', { ...size, set(v) { if (v === size.get.call(this)) n++; size.set.call(this, v); } });
  Array.prototype.push = function (...args) { if (isCell(args[0])) n++; return push.apply(this, args); };
  for (const [name, real] of [['map', map], ['filter', filter]]) Array.prototype[name] = function (...args) { const got = real.apply(this, args); if (isCell(got[0])) n++; return got; };
  try { draw(); } finally { Object.assign(Array.prototype, { push, map, filter }); Object.defineProperty(BoundsCanvas.prototype, 'width', size); }
  return n;
}

// ---------- on the real runtime ----------
const HERE = { id: 'here', kind: 'edge', x1: 200, x2: 1100, y: 560 }, THERE = { id: 'there', kind: 'edge', x1: 1150, x2: 1510, y: 420 }, AT = 520, S = 4;
const PARTS = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85];          // moments of a scene, as parts of it
const screenFor = () => Object.assign(new BoundsCanvas(), { style: {} });
const things = () => [...props].filter(isThing).map(p => [p.kind, painted(p)]).filter(([, box]) => box);

// A scene on a screen of its own: what(world, me), once it has begun (or `waits`, and it only could).
async function playing(id, what, { surfaces = [HERE], on = 'here', at = AT, before = () => {}, waits = false, ...more } = {}) {
  const world = await live([id], { surfaces, canvas: screenFor(), seed: id, ...more }), me = world.me(id);
  try {
    world.place(id, on, at);
    await world.until(() => me.idle, 3000);
    before(me, world);
    if (!waits) {
      world.runtime.commands.run(me, ability(SCENES[id][0]).idle);
      await world.frame();
    }
    const got = await what(world, me);
    assert.deepEqual(world.errors, []);
    return got;
  } finally { await world.close(); }
}
// How long it takes there, and what it paints in each frame as the runtime draws it.
const wholes = new Map();
function wholeOf(id) {
  if (!wholes.has(id)) wholes.set(id, playing(id, async (world, me) => {
    const from = world.now, frames = [], off = world.runtime.on('draw', () => frames.push({ x: me.x, y: me.y, things: things() }));
    await world.until(() => me.idle, 40000);
    off();
    return { ms: world.now - from, frames };
  }));
  return wholes.get(id);
}

for (const [id, [move]] of Object.entries(SCENES)) {
  test(`${move}: its window gets narrower`, async () => {
    const { ms } = await wholeOf(id);
    let stood = 0;
    for (const part of PARTS) await playing(id, async (world, me) => {
      await world.play(ms * part);
      stood += things().length;
      const edge = world.screen.surfaces[0], when = `narrower at ${part} of it`;
      edge.x2 = me.x + 9 * S;
      await world.play(320);
      assert.equal(baseOf(me.anchor).id, 'here', 'there is still room for the companion');
      for (const [kind, box] of things()) assert.ok(box[0] >= edge.x1 - S && box[2] <= edge.x2 + S, `${when}: the window ends at ${edge.x2}, and the ${kind} is painted from ${box[0]} to ${box[2]}`);
      assert.deepEqual([...props].map(p => p.kind), [], `${when}: all of it is cleared away`);
      assert.ok(me.idle, `${when}: it is free again`);
    });
    assert.ok(stood >= PARTS.length / 2, 'something stood there');
    // (As long as all of it still fits, nobody minds.)
    await playing(id, async (world, me) => {
      await world.play(ms * 0.3);
      world.screen.surfaces[0].x2 = AT + 30 * S;
      const rest = await world.until(() => me.idle, 40000);
      assert.ok(Math.abs(rest - ms * 0.7) < 100, `it goes on to its end: ${rest} of ${ms * 0.7} ms`);
    });
  });

  test(`${move}: its window is moved again and again, and everything goes along at once`, async () => {
    const { frames } = await wholeOf(id);
    await playing(id, async (world, me) => {
      const edge = world.screen.surfaces[0];
      let n = 0, by = [0, 0];
      const off = world.runtime.on('draw', () => {
        const was = frames[n++], is = things();
        if (!was) return;
        assert.ok(Math.abs(me.x - was.x - by[0]) <= 1 && Math.abs(me.y - was.y - by[1]) <= 1, `frame ${n}: the companion went along`);
        assert.deepEqual(is.map(([kind]) => kind), was.things.map(([kind]) => kind), `frame ${n}: the same things`);
        is.forEach(([kind, box], i) => {
          const far = box.map((v, k) => Math.round(v - was.things[i][1][k] - by[k % 2]));
          assert.ok(far.every(v => Math.abs(v) <= 1), `frame ${n}, moved by ${by}: the ${kind} is ${far} from where it belongs`);
        });
      });
      while (!me.idle) {
        if (n % 11 === 10) { by = by[0] ? [0, 0] : [160, -80]; edge.x1 = HERE.x1 + by[0]; edge.x2 = HERE.x2 + by[0]; edge.y = HERE.y + by[1]; }
        await world.frame();
        if (world.errors.length) throw world.errors[0];
      }
      off();
    });
  });

  test(`${move}: picked up in the middle of it`, async () => {
    const { ms } = await wholeOf(id);
    for (const part of PARTS) await playing(id, async (world, me) => {
      const { swap } = me.pose;
      await world.play(ms * part);
      const drop = world.pickUp(id);
      await world.play(320);
      assert.ok(me.held);
      assert.deepEqual([...props].map(p => p.kind), [], `picked up at ${part}: nothing is left of it`);
      if (id === 'unread') assert.equal(count(me), 3, `picked up at ${part}: what it had before`);
      else assert.equal(me.pose.swap, swap, 'its drawing is its own again');
      drop();
      await world.until(() => me.idle, 20000);
      await world.play(500);
      assert.deepEqual(crooked(me), []);
    }, { before: me => { if (id === 'unread') setCount(me, 3, { quiet: true }); } });
  });

  test(`${move}: only where the host leaves it the room`, async () => {
    // What it paints in all of it, as one box, or null: it didn't begin.
    const box = async options => playing(id, async (world, me) => {
      let all = null;
      const off = world.runtime.on('draw', () => { for (const [, b] of things()) all = all ? [Math.min(all[0], b[0]), Math.min(all[1], b[1]), Math.max(all[2], b[2]), Math.max(all[3], b[3])] : b; });
      await world.until(() => me.idle, 40000);
      off();
      return all;
    }, options);
    // A page's floor is free between two things of it: the smallest stretch on which it begins, on each side of it, is enough for all of it.
    for (const dir of [1, -1]) {
      const strip = (behind, ahead) => [AT - (dir > 0 ? behind : ahead) * S, AT + (dir > 0 ? ahead : behind) * S], FAR = 70;
      const [behind, ahead] = await playing(id, async (world, me) => {
        const fits = (...ends) => { world.screen.floor = { rest: [strip(...ends)] }; refreshWorld(); return !!ability(move).room(me); };
        assert.equal(me.x, AT);
        const least = tries => Array.from({ length: FAR + 1 }, (_, k) => k).find(tries), behind = least(k => fits(k, FAR));
        return [behind, least(k => fits(behind, k))];
      }, { waits: true, surfaces: [], on: 'floor', floor: { rest: [strip(FAR, FAR)] } });
      assert.ok(behind > 4 && behind < 30 && ahead > 10 && ahead < 40, `it begins with ${behind} behind it and ${ahead} ahead`);
      const [l, r] = strip(behind, ahead), b = await box({ surfaces: [], on: 'floor', floor: { rest: [[l, r]] } });
      assert.ok(b && b[0] >= l && b[2] <= r, `free from ${l} to ${r}, painted from ${b?.[0]} to ${b?.[2]}`);
    }
    // The screen begins under a menu bar.
    const seen = more => ({ host: { world: { snapshot: () => ({ viewport: { width: 1600, height: 900, dpr: 1 }, surfaces: [HERE], floor: { y: 880 }, ...more }) } } });
    for (const high of [18, 23, 30, 38, 42]) {
      const ceiling = HERE.y - high * S, b = await box(seen({ ceiling }));
      assert.ok(!b || b[1] >= ceiling, `it begins at ${ceiling}, painted from ${b?.[1]}`);
      if (high === 42) assert.ok(b, 'with room enough it plays');
    }
    // And a button on either side of it, over the edge.
    const busy = [-10, 10].map(c => ({ x: AT + c * S, y: HERE.y - 12 * S }));
    assert.equal(await box(seen({ busy })), null, 'not over a button');
    assert.ok(await box(seen({ busy: busy.map(q => ({ ...q, y: HERE.y - 60 * S })) })), 'far above it there may be one');
  });

  test(`${move}: everything has its place before it is drawn, and nothing is made anew`, async () => {
    await playing(id, async (world, me) => {
      const made = new Map();
      let n = 0;
      const off = world.runtime.on('draw', () => {
        for (const p of props) if (isThing(p)) {
          nowhere = 0;
          painted(p);
          assert.equal(nowhere, 0, `frame ${n}: the ${p.kind} is drawn nowhere`);
          // (Once more at the same time, as in a frame in which nothing changes.)
          if (n % 7 === 0) made.set(p.kind, (made.get(p.kind) ?? 0) + madeBy(() => painted(p)));
        }
        n++;
      });
      await world.until(() => me.idle || world.errors.length, 40000);
      off();
      if (world.errors.length) throw world.errors[0];
      assert.deepEqual([...made].filter(([, k]) => k), [], 'lists of squares, and canvases given the size they have');
    });
  });
}

// ---------- one scene's own ----------
test('inboxzero: the last letter comes down on the hat it has on by then', async () => {
  await playing('unread', async (world, me) => {
    await world.until(() => count(me) === 0, 19000);
    world.runtime.setCompanion('unread', { outfit: { head: 'tophat' } });
    await world.until(() => count(me) === 1, 10000);
    await world.play(100);
    const [, box] = things().find(([kind]) => kind === 'post'), hat = me.y + me.rig.hatTop * me.s;
    assert.equal(me.outfit.head, 'tophat');
    assert.ok(Math.abs(box[3] - hat) <= S, `the letter ends at ${box[3]}, and the hat begins at ${hat}`);
  });
});

test('supper: a guest whom the host puts on another window is let go at once', async () => {
  let moved = 0;
  const world = await live(['dracula', 'duck'], { surfaces: [HERE, THERE], canvas: screenFor(), options: { place(o, why) {
    if (why !== 'lost' || o.design.id !== 'duck') return false;
    arrive(o, { ledge: discoverLedges().find(l => l.id === 'there'), dx: 120, rest: 'stand' });
    moved++;
    return true;
  } } });
  try {
    const me = world.me('dracula'), F = world.me('duck');
    world.place('dracula', 'here', AT); world.place('duck', 'here', 760);
    await world.until(() => me.idle && F.idle, 3000);
    world.runtime.commands.run(me, ability('supper').idle);
    await world.until(() => [...props].some(p => p.kind === 'napkin' && p.wide > 2.9), 10000);
    world.screen.surfaces[0].x2 = 730;
    await world.play(320);
    assert.deepEqual(world.errors, []);
    assert.deepEqual([moved, baseOf(F.anchor).id, baseOf(me.anchor).id], [1, 'there', 'here']);
    assert.deepEqual([...props].map(p => p.kind), [], 'napkin and table are away');
    assert.ok(F.idle, 'the guest is free');
    await world.play(1000);
    for (const o of [me, F]) assert.deepEqual(crooked(o), []);
  } finally { await world.close(); }
});
