// The player skins' balcony (engine/abilities/playerbalcony.js) in the real runtime, on windows that lie over each other: where there's
// room for it, and what becomes of it when its window, the others or somebody's hand come in between:   node --test tools/playerbalcony.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { edgesOf } from './lib/cut-edges.mjs';
import { crooked } from './lib/pretend-stage.mjs';
import { testDesign } from './skin/test-design.mjs';
import { arrive, handPoint } from '../engine/companion.js';
import { tick } from '../engine/core.js';
import { fallDown, travelTo } from '../engine/travel.js';
import { discoverLedges, discoverWalls } from '../engine/world.js';
import { idleFitsRoom } from '../engine/idle-room.js';
import { loadAbilities } from '../engine/abilities.js';
import { OUTFITS, wardrobe } from '../engine/outfits.js';
import { props } from '../engine/stage.js';

const SKIN = 'skin-gardener', OTHER = 'skin-soot', S = 4, FLOOR_Y = 780;
const designs = { [SKIN]: testDesign('gardener'), [OTHER]: testDesign('soot'), bit: design('bit') };
designs[SKIN].moves = { ...designs[SKIN].moves, idle: [...designs[SKIN].moves.idle, 'playerbalcony'] };
await loadAbilities(designs);
const { balcony } = await import('../engine/abilities/playerbalcony.js'), { openEnd } = await import('../engine/abilities/playerbalconyroom.js');

// ---------- a desktop ----------
const WIN = { id: 'win', z: 5, l: 300, t: 400, r: 800, b: 700 };
const SIDES = [1, -1], sideOf = dir => (dir > 0 ? 'right' : 'left');
const kinds = () => [...props].map(p => p.kind);
const shelf = () => [...props].find(p => p.kind === 'blocks');           // (what it has built)
const built = () => shelf()?.list.length ?? 0;
const gone = () => !kinds().some(k => k === 'blocks' || k === 'block');   // (... and has in its hand)
async function desk(job, { size = S, x = null, dir = 1, windows = [WIN], layered = true, others = [], outfit = null, small = 0, W = 1200, place } = {}) {
  const ids = [SKIN, ...others.map(o => o.id)];
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, designs[id]])), options: { size, gatherings: 'never', alive: false, companions: ids, place } });
  const me = live.all[SKIN], { screen } = live;
  screen.viewport.width = W;
  Object.assign(screen, { layered, floor: { x1: 0, x2: W, y: FLOOR_Y, z: 99 } });
  // The windows from the next frame on. The first of them is the one it stands on.
  const wins = windows.map(w => ({ ...w }));
  const show = (now = wins) => { screen.occluders = now; screen.surfaces = now.flatMap(w => edgesOf(w, { W, notch: screen.notch }).map(e => ({ ...e, ...w.edge }))); };
  // Where the end of its edge is now, on screen, and how far out from there something is (its pixels).
  const end = () => { const [w] = wins; return dir > 0 ? w.r - 4 : w.l + 4; }, out = v => dir * (v - end()) / me.s;
  const put = (who, owner, at, rest = 'stand') => live.runtime.commands.run(who, async () => { const ledge = discoverLedges().find(l => (owner ? l.ownerId === owner && l.geom().x1 <= at && l.geom().x2 >= at : l.kind === 'floor')); arrive(who, { ledge, dx: at - ledge.geom().x1, rest }); });
  const d = { ...live, me, wins, show, end, out, put, dir, done: false,
    play(how = dir) { d.done = false; live.runtime.commands.run(me, async g => { await balcony(g, how); d.done = true; }); },
    // So long, frame by frame; each() after every one of them.
    async pass(ms, each = null, step = 33) { for (let t = 0; t < ms; t += step) { await live.step(1, step); each?.(); } },
    async until(ok, most = 90000, each = null) { for (let t = 0; t < most; t += 33) { if (ok()) return; await live.step(); each?.(); } assert.fail(`still waiting for ${ok}`); },
    // Everything is as ever: it stands or sits on something, straight, and nothing is left.
    clean(when) {
      assert.deepEqual(live.errors, [], when);
      assert.deepEqual(kinds(), [], `${when}: left behind`);
      assert.ok(me.anchor && !me.moving && !me.along, `${when}: at rest`);
      if (me.anchor.rest !== 'lean') assert.deepEqual(crooked(me), [], `${when}: straight`);
    } };
  try {
    show(); await live.step(3);
    if (outfit) live.runtime.setCompanion(SKIN, { outfit });
    if (small) live.runtime.setCompanion(SKIN, { size: small });
    put(me, 'win', x ?? end() - dir * 30 * me.s);
    for (const o of others) put(live.all[o.id], o.on === undefined ? 'win' : o.on, o.x, o.rest);
    await live.step(12);
    return await job(d);
  } finally { await live.stop(); }
}
// In the middle of it: `ms` after it began.
const inIt = (ms, job, how = {}) => desk(async d => { d.play(); await d.pass(ms); await job(d); }, how);
// Moments all over it: on its way there, building each of the three, looking out and down, standing there, on its way back.
const MOMENTS = [300, 1000, 1500, 2000, 2700, 3500, 4300, 5400, 7000, 8600, 10300, 11500, 13000, 15000, 17000, 18700, 20500, 22000];
const some = (...at) => at.map(k => MOMENTS[k]);

// ---------- the whole of it ----------
const FEET = 2;                  // half as wide as its feet are, side-on, its pixels
for (const dir of SIDES) {
  test(`on the ${sideOf(dir)}: three blocks, each right under its feet, its back to the open; then it stands at the edge, and at the end where it stood`, () => desk(async d => {
    const { me } = d, { leg } = me.shapes.side, puts = [], y = d.wins[0].t, box = [0, 0];
    let had = 0, there = 0, t = 0;
    d.play();
    await d.until(() => d.done, 90000, () => {
      const n = built(), r = d.out(me.x); t += 33;
      if (n > had) {
        const c = shelf().list[had];
        puts.push(c.x * dir);
        assert.equal(n, had + 1); assert.equal(c.x * dir, had * 10 + 5); assert.equal(c.top, 0);
        // (Bent over, its legs stay upright under its hips.)
        const feet = d.out(me.x + me.shape.leg * Math.sin(me.rot) * me.s);
        assert.ok(Math.abs(c.x * dir - feet) <= FEET + 0.01, `block ${n}: its middle is at ${c.x * dir}, its feet at ${feet}`);
        assert.equal(me.face, -dir, 'its back to the open');
      }
      had = n;
      if (n === 3 && me.face === dir && r > 24) there++;
      assert.ok(!me.pose.sit && me.shape.leg <= leg && me.pose.legs !== 'out', 'it stands, on legs as long as ever');
      assert.ok(r < n * 10 + 4 || !n, `${r} with ${n}`); assert.ok(Math.abs(me.y - y) < 0.01);
    });
    assert.deepEqual(puts, [5, 15, 25]); assert.ok(there * 33 > 9000, `${there * 33} ms out there`); assert.ok(t > 19000 && t < 26000, `${t} ms in all`);
    d.clean('played');
    assert.ok(Math.abs(d.out(me.x) + 9) < 0.01);
    assert.equal(me.anchor.ledge.id, 'win:top');
  }, { dir }));
}
test('it waves to somebody near, with the hand on their side, not to somebody far away', async () => {
  const { random } = Math;
  for (const [dir, x, on, yes] of [[1, 640, 'win', true], [-1, 460, 'win', true], [1, 850, null, false], [1, 120, null, false]]) await desk(async d => {
    const { me } = d, out = () => d.out(me.x) > 20 && me.view === 'front';
    let up = 0;
    d.play();
    // (By chance it doesn't now and then.)
    try {
      await d.until(() => d.done, 90000, () => {
        Math.random = out() ? () => 0 : random;
        const arm = out() && ['L', 'R'].find(k => me.pose[`arm${k}`] > 2.2);
        if (arm) { up++; assert.equal(Math.sign(handPoint(me, arm).x - me.x), Math.sign(x - me.x)); }
      });
    } finally { Math.random = random; }
    assert.equal(up > 20, yes, `${x}: ${up}`);
  }, { dir, others: [{ id: OTHER, on, x }] });
});

// Everything that is drawn of it lies in the box that it asks for (`takes`), whatever it has on, at every size.
async function measured(d, seen = () => {}) {
  d.canvas.ctx.marks = [];
  d.play();
  const { s } = d.me, far = { out: 0, in: 0, up: 0, down: 0 }, y = d.wins[0].t;
  await d.until(() => d.done, 90000, () => {
    const box = shelf()?.takes();
    if (!box || d.out(d.me.x) < -9) return;
    for (const m of d.canvas.ctx.marks) {
      far.out = Math.max(far.out, d.out(m.r), d.out(m.l)); far.in = Math.max(far.in, -d.out(m.l), -d.out(m.r)); far.up = Math.max(far.up, (y - m.t) / s); far.down = Math.max(far.down, (m.b - y) / s);
      assert.ok(m.l >= box.l - 0.01 && m.r <= box.r + 0.01 && m.t >= box.t - 0.01 && m.b <= box.b + 0.01, `${JSON.stringify(m)} in ${JSON.stringify(box)}`);
    }
  });
  seen(far);
}
const HEADS = Object.keys(OUTFITS.head), BODIES = Object.keys(wardrobe(designs[SKIN], 'body'));
for (const size of [-2, -1, 0, 1, 2]) test(`size ${size}: all of it stays in the room it asks for, on both sides`, async () => {
  for (const dir of SIDES) await desk(d => measured(d, ({ out, up, down }) => assert.ok(out > 37 && up > 18 && down >= 7, `no more than it needs: ${[out, up, down]}`)), { dir, small: size, size: 5 });
});
test('with any hat and any armor on: all of it stays in the room it asks for', async () => {
  assert.ok(BODIES.length > Object.keys(OUTFITS.body).length, BODIES.join());
  for (const [k, outfit] of [...HEADS.map(head => ({ head, body: 'none' })), ...BODIES.flatMap(body => [{ head: 'none', body }, { head: 'tophat', body }])].entries()) {
    await desk(async d => { assert.deepEqual(d.me.outfit, outfit); await measured(d); }, { outfit, size: 3, dir: k % 2 ? 1 : -1 });
  }
});

// ---------- where there's room ----------
// Whether it's there to be picked, and at which end it would be built: the same answer from both.
const room = d => { const dir = openEnd(d.me); assert.equal(idleFitsRoom(d.me, 'playerbalcony'), dir !== 0); return dir; };
const at = (dir, how, x = null) => desk(async d => room(d), { dir, x, ...how });
const AWAY = { id: 'away', z: 1, t: 300, b: 700 };

test('the nearer end first, else the other one, and never on the floor', async () => {
  assert.equal(await at(1), 1); assert.equal(await at(-1), -1);
  const near = { ...AWAY, l: 830, r: 1100 };                 // (in the way on the right)
  assert.equal(await at(1, { windows: [WIN, near] }), -1);
  assert.equal(await at(1, { windows: [WIN, near, { ...AWAY, id: 'left', l: 0, r: 280 }] }), 0);
  await desk(async d => { d.put(d.me, null, 600); await d.step(12); assert.equal(d.me.anchor.ledge.kind, 'floor'); assert.equal(room(d), 0); });
});
for (const dir of SIDES) {
  test(`${sideOf(dir)}: the narrowest window it is chosen on, and one a little narrower`, async () => {
    for (const [wide, ok] of [[18 * S, true], [18 * S - 1, false]]) {
      const w = dir > 0 ? { ...WIN, l: WIN.r - 8 - wide } : { ...WIN, r: WIN.l + 8 + wide };
      assert.equal(await at(dir, { windows: [w, { ...AWAY, id: 'beside', l: dir > 0 ? w.l - 100 : w.r + 20, r: dir > 0 ? w.l - 20 : w.r + 100 }] }, dir > 0 ? WIN.r - 4 - 9 * S : WIN.l + 4 + 9 * S) === dir, ok, `${wide}`);
    }
  });
  test(`${sideOf(dir)}: up to the screen's side, to another window, to the floor and to the top there has to be room for all of it`, async () => {
    const block = { ...AWAY, id: 'other', l: dir > 0 ? 0 : 900, r: dir > 0 ? 200 : 1200 }, far = 39 * S, out = v => (dir > 0 ? WIN.r - 4 + v : WIN.l + 4 - v);
    for (const [much, ok] of [[0, true], [-1, false]]) {
      const shift = dir > 0 ? 1200 - far - much - (WIN.r - 4) : far + much - (WIN.l + 4);
      assert.equal(await at(dir, { windows: [{ ...WIN, l: WIN.l + shift, r: WIN.r + shift }] }) === dir, ok, `the screen's side, ${much}`);
      const beside = dir > 0 ? { ...AWAY, l: out(far + much), r: 1200 } : { ...AWAY, l: 0, r: out(far + much) };
      assert.equal(await at(dir, { windows: [WIN, beside, block] }) === dir, ok, `another window, ${much}`);
      const low = FLOOR_Y - 8 * S - much;
      assert.equal(await at(dir, { windows: [{ ...WIN, t: low, b: FLOOR_Y + 40 }, { ...block, t: low - 60, b: 900 }] }) === dir, ok, `the floor, ${much}`);
      for (const [outfit, high] of [[null, 21], [{ head: 'tophat', body: 'none' }, 26], [{ head: 'none', body: 'moonarmor' }, 30]]) {
        assert.equal(await at(dir, { outfit, windows: [{ ...WIN, t: high * S + much }] }) === dir, ok, `the top, ${high}, ${much}`);
        assert.equal(await at(dir, { outfit, windows: [{ ...WIN, edge: { room: high * S + much } }] }) === dir, ok, `the room above it, ${high}, ${much}`);
      }
    }
  });
  test(`${sideOf(dir)}: at every size`, async () => {
    for (const small of [-2, -1, 0, 1, 2]) for (const [much, ok] of [[0, true], [-1, false]]) {
      const s = 5 + small, far = 39 * s, beside = dir > 0 ? { ...AWAY, l: WIN.r - 4 + far + much, r: 1200 } : { ...AWAY, l: 0, r: WIN.l + 4 - far - much };
      assert.equal(await at(dir, { size: 5, small, windows: [WIN, beside] }) === dir, ok, `size ${small}, ${much}`);
    }
  });
}
test('only a real end of an edge: not the side of the screen, a notch, a line of text or a seat', async () => {
  const wide = { ...WIN, l: -200, r: 1500 };
  assert.equal(await at(1, { windows: [wide] }, 600), 0, 'both ends off the screen');
  // (A notch right above the window: its edge comes in pieces, and it ends beside the notch where that is too close.)
  const notched = (notch, w, x, size = S) => desk(async d => { d.screen.notch = notch; d.show(); await d.step(2); d.put(d.me, 'win', x); await d.step(12); return room(d); }, { windows: [w], size });
  assert.equal(await notched([500, 33, 640], { ...WIN, t: 200 }, 760), 1);
  assert.equal(await notched([500, 33, 640], { ...WIN, t: 200 }, 340), -1);
  for (const t of [33 + 21 * S - 1, 33]) assert.equal(await notched([700, 33, 900], { ...WIN, t, l: 0, r: 800 }, 660), 0, `its end is under the notch, the window at ${t}`);
  // (... and goes on behind it, where that is lower than the window's top: what is told of it ends beside the notch.)
  for (const [r, dir] of [[800, 0], [600, 1]]) assert.equal(await notched([700, 60, 900], { ...WIN, t: 55, l: 0, r }, 540, 2), dir, `a small one, its window as far as ${r}`);
  for (const edge of [{ kind: 'text' }, { at: 'x2' }]) assert.equal(await at(1, { windows: [{ ...WIN, edge }] }), 0, JSON.stringify(edge));
  // The end of something inside a window: that goes on behind it.
  assert.equal(await at(1, { windows: [{ ...WIN, edge: { x1: 400, x2: 700 } }] }, 640), 0);
});

// ---------- its window goes on ----------
// Everything of it, counted from the end of the edge, as it is drawn: where it and its blocks are, and how it holds itself.
const looks = d => { const { me } = d, y = d.wins[0].t, round = v => Math.round(v * 100) / 100 + 0;
  return JSON.stringify([d.out(me.x), (me.y - me.jump + me.bob - y) / me.s, me.face * d.dir, me.rot * d.dir, me.pose.armR, me.pose.stride || 0, ...(shelf()?.list ?? []).flatMap(c => [c.x * d.dir, c.top, shelf().dip(c)])].map(round)); };
for (const side of SIDES) test(`${sideOf(side)}: dragged along, pulled wider and narrower, it all stays with the end of the edge, in the very same picture`, async () => {
  const still = [], ways = {
    dragged: (w, k) => { const x = Math.round(60 * Math.sin(k / 25)), y = Math.round(40 * Math.sin(k / 40)); w.l = 400 + x; w.r = 800 + x; w.t = 400 + y; },
    'its own side pulled': (w, k) => { w[side > 0 ? 'r' : 'l'] = (side > 0 ? 800 : 400) + Math.round(70 * Math.sin(k / 30)); },
    'the other side pulled': (w, k) => { w[side > 0 ? 'l' : 'r'] = (side > 0 ? 400 : 800) + Math.round(70 * Math.sin(k / 30)); },
  };
  const play = each => desk(async d => {
    d.play();
    // (It walks there first, as anybody walks along an edge.)
    await d.until(() => d.me.along?.kind === 'balcony');
    let k = 0;
    for (; !d.done; k++) { each(d, k); await d.step(); assert.ok(k < 3000); }
    d.clean('played');
    assert.ok(Math.abs(d.out(d.me.x) + 9) < 0.02, `it stands ${d.out(d.me.x)} from the end`);
    return k;
  }, { dir: side, windows: [{ ...WIN, l: 400 }] });
  const n = await play(d => still.push(looks(d)));
  assert.ok(n > 600);
  for (const [name, way] of Object.entries(ways)) assert.equal(await play((d, k) => {
    assert.equal(looks(d), still[k], `${name}, frame ${k}`);
    way(d.wins[0], k); d.show();
  }), n, name);
});
test('on its way to the end it stays where it is when the window is pulled wider, and walks on to where the end is then', () => desk(async d => {
  d.play(); await d.pass(700);
  const { x } = d.me; assert.ok(d.out(x) < -20);
  d.wins[0].r += 60; d.show(); await d.step();
  assert.ok(Math.abs(d.me.x - x) < 4, `${d.me.x - x}`);
  await d.until(() => d.me.along?.kind === 'balcony');
  assert.ok(Math.abs(d.out(d.me.x) + 9) < 0.01);
}, { x: 560 }));
test('on the approach it follows a window that moves', () => desk(async d => {
  d.play(); await d.pass(700);
  const { x, y } = d.me;
  for (const k of ['l', 'r']) d.wins[0][k] += 60;
  d.wins[0].t += 20; d.show(); await d.step();
  assert.ok(Math.abs(d.me.x - x - 60) < 4);
  assert.equal(d.me.y, y + 20);
}, { x: 560 }));
const GAP = [560, 100, 690], HIGH_WIN = { ...WIN, t: 100 }, LEFT_WINDOW = { ...AWAY, l: 0, r: 304, t: 80 };
test('an approach across a gap does not qualify', () => desk(async d => {
  assert.equal(room(d), 1);
  d.screen.notch = GAP; d.show(); await d.step(2);
  assert.equal(room(d), 0);
}, { x: 500, windows: [HIGH_WIN, LEFT_WINDOW] }));
test('a gap that opens during the approach stops the walk', () => desk(async d => {
  d.play(); await d.pass(700);
  assert.ok(d.me.moving && d.me.x < GAP[0]);
  d.screen.notch = GAP; d.show(); await d.step(2);
  assert.ok(d.done && gone());
  assert.ok(d.me.x < GAP[0]);
}, { x: 450, windows: [HIGH_WIN] }));
test('a line in a window that is told by another name goes on being the same', () => inIt(MOMENTS[13], async d => {
  d.wins[0].id = 'win'; d.wins[0].edge = { id: 'line:2' }; d.show(); await d.step(3);
  assert.equal(built(), 3);
  await d.until(() => d.done); d.clean('played'); assert.equal(d.me.anchor.ledge.id, 'line:2');
}));

// ---------- no room any more, or something else to do ----------
const CUTS = {
  'its window closed': d => { d.wins.length = 0; },
  'made narrower than its place': d => { const [w] = d.wins; if (d.dir > 0) w.l = w.r - 8 - 17 * S; else w.r = w.l + 8 + 17 * S; },
  'dragged to the side of the screen': d => { const [w] = d.wins, by = d.dir > 0 ? 1200 - 100 - w.r : 100 - w.l; w.l += by; w.r += by; },
  'dragged up to the top': d => { d.wins[0].t = 60; },
  'dragged down to the floor': d => { d.wins[0].t = FLOOR_Y - 20; },
  'another window over its end': d => { const x = d.end(); d.wins.push({ id: 'front', z: 9, l: x - 60, t: 300, r: x + 60, b: 600 }); },
  'its end under a notch': d => { const x = d.end(); d.wins[0].t = 100; d.screen.notch = [x - 40, 60, x + 40]; },
};
// Presses on it where it takes that.
function pressOn({ me, input }) {
  const { l, r, t, b } = me.bbox;
  for (let k = 0; k < 400; k++) { const x = l + (r - l) * ((k % 20) + 0.5) / 20, y = t + (b - t) * (Math.floor(k / 20) + 0.5) / 20; if (input({ type: 'down', pointerId: 1, x, y }) === SKIN) return { x, y }; }
  assert.fail('it takes no press anywhere');
}
const HANDS = {
  'picked up': d => { const p = pressOn(d); d.input({ type: 'move', pointerId: 1, x: p.x + 10, y: p.y - 60 }); },
  'something else to do': d => { d.runtime.commands.run(d.me, async () => {}); },
};
// It is all over at once: no block any more, and it goes on from where it is.
async function isOver(d, when, cut, name) {
  const x = d.me.x, y = d.me.y - d.me.jump + d.me.bob, was = d.end?.() ?? 0, end = d.wins.length ? d.end() : was;
  const hand = name === 'picked up';
  await cut(d); if (!hand) d.show();
  const moved = d.wins.length && !hand ? { x: d.end() - end, y: d.wins[0].t - WIN.t } : { x: 0, y: 0 };
  await d.step();
  if (hand) await d.until(() => d.me.held, 100);
  else {
    const went = [d.me.x - x, d.me.y - d.me.jump + d.me.bob - y], ok = by => Math.abs(went[0] - by.x) <= 2 * S && went[1] - by.y > -2 * S && went[1] - by.y < 4 * S;
    assert.ok(ok({ x: 0, y: 0 }) || ok(moved), `${when}: it jumped ${went}`);
  }
  await d.step(2);
  assert.ok(gone(), `${when}: its blocks are gone`);
}
for (const [name, cut] of Object.entries({ ...CUTS, ...HANDS })) test(`${name}, at any moment: its blocks are gone at once, and it stands or falls where it is`, async () => {
  for (const [k, ms] of MOMENTS.entries()) await inIt(ms, async d => {
    const when = `${name} after ${ms}`, out = d.out(d.me.x), stood = d.me.anchor;
    await isOver(d, when, cut, name);
    if (d.me.held) { d.input({ type: 'up', pointerId: 1, x: d.me.x, y: d.me.y }); await d.step(2); }
    // (From where it can't stand it goes somewhere else in its own ways, over a bridge for one, and those take things away in their own time.)
    await d.until(() => d.me.idle && d.me.anchor && !d.me.moving, 40000);
    await d.until(() => !kinds().length, 8000);
    d.clean(when);
    if (name !== 'something else to do') return;
    // With its feet still on the edge it stays there, right where it was.
    assert.ok(stood ? out < 2 : out > -1, `${when}, ${out}`);
    assert.equal(d.me.anchor.ledge.id, stood ? 'win:top' : 'floor', `${when}, ${out}`);
    if (stood) assert.ok(Math.abs(d.out(d.me.x) - out) < 2, `${when}: from ${out} to ${d.out(d.me.x)}`);
  }, { dir: k % 2 ? 1 : -1 });
});
test('a small one whose window comes up beside a notch, its end behind it: over as well, not built on beside the notch', () => inIt(MOMENTS[9], async d => {
  const x = d.end();
  assert.equal(built(), 3);
  d.wins[0].t = 55; d.screen.notch = [x - 40, 60, x + 40]; d.show(); await d.step(3);
  assert.ok(discoverLedges().some(l => l.id === 'win:top' && l.geom().x2 === x - 40)); assert.ok(gone());
}, { size: 2 }));
test('taken off the screen, or everything stopped, at any moment: nothing is left', async () => {
  for (const [k, ms] of MOMENTS.entries()) {
    await inIt(ms, async d => { d.runtime.setOnScreen(SKIN, false); await d.step(3); assert.ok(gone()); await d.pass(3000); assert.deepEqual([kinds(), d.errors], [[], []], `off after ${ms}`); }, { dir: k % 2 ? 1 : -1 });
    let errors;
    await inIt(ms, async d => { errors = d.errors; }, { dir: k % 2 ? 1 : -1 });
    assert.deepEqual([kinds(), errors], [[], []], `stopped after ${ms}`);
  }
});
test('put somewhere else by the host in the middle of it: there it stays', async () => {
  for (const ms of some(13, 1, 4, 8, 16)) await inIt(ms, async d => {
    arrive(d.me, { ledge: discoverLedges().find(l => l.kind === 'floor'), dx: 200, rest: 'sit' });
    await d.pass(3000);
    assert.deepEqual([d.me.anchor?.ledge.kind, d.me.x, d.me.anchor?.rest, d.me.pose.sit, d.me.along, kinds(), d.errors], ['floor', 200, 'sit', true, null, [], []], `after ${ms}`);
  });
});
test('host placement during construction keeps its new lean', async () => {
  const support = { ...AWAY, l: 50, r: 270, t: 500 };
  let placed;
  await inIt(MOMENTS[5], async d => {
    assert.ok(built() > 0);
    d.wins.shift(); d.show(); await d.step(3);
    assert.ok(placed && gone());
    assert.deepEqual([d.me.x, d.me.y, d.me.rot, d.me.pose.armR, d.me.pose.armL, d.me.along], [...placed, null]);
  }, { windows: [WIN, support], place(me, why) {
    if (why !== 'lost') return false;
    const wall = discoverWalls().find(w => w.base.kind === 'floor' && w.wallSide === 'R');
    arrive(me, { ledge: wall, base: wall.base, wallSide: wall.wallSide, rest: 'lean' });
    placed = [me.x, me.y, me.rot, me.pose.armR, me.pose.armL];
    return true;
  } });
});
test('paused it all stands still, then it goes on, or is over when there is no room by then', async () => {
  for (const ms of some(1, 5, 9, 13, 15)) for (const what of ['goes on', 'closed', 'somebody came']) await inIt(ms, async d => {
    const was = looks(d); let to = null;
    d.runtime.pause(); await d.pass(5000);
    assert.equal(looks(d), was);
    if (what === 'closed') { d.wins.length = 0; d.show(); }
    if (what === 'somebody came') { const o = d.all[OTHER], ledge = discoverLedges().find(l => l.ownerId === 'win'); to = d.end() - 10 * S; arrive(o, { ledge, dx: to - ledge.geom().x1, rest: 'stand' }); }
    d.runtime.resume(); await d.step(3);
    if (what === 'closed') { assert.ok(gone()); await d.until(() => d.me.anchor && !d.me.moving && d.me.idle); return d.clean(what); }
    const t = await took(d);
    if (to !== null) assert.ok(t < 25000, `${ms}: it took ${t}`);
    d.clean(what);
  }, what === 'somebody came' ? { others: [{ id: OTHER, x: 330 }] } : {});
});
const took = async d => { let t = 0; await d.until(() => d.done, 90000, () => { t += 33; }); return t; };
test('made another size in the middle of it: it is over at once, and it stands or falls where it is', async () => {
  for (const [k, ms] of MOMENTS.entries()) await inIt(ms, async d => {
    d.runtime.setCompanion(SKIN, { size: k % 4 < 2 ? 2 : -2 }); await d.step(3);
    assert.ok(gone(), `after ${ms}`);
    await d.until(() => d.me.idle && d.me.anchor && !d.me.moving, 12000);
    await d.pass(500); d.clean(`after ${ms}`);
  }, { dir: k % 2 ? 1 : -1 });
});
test('changing size out on the third block starts the fall at its feet', () => inIt(MOMENTS[13], async d => {
  const { me } = d, x = me.x, y = me.y - me.jump + me.bob;
  assert.equal(built(), 3); assert.ok(d.out(x) > 24);
  d.runtime.setCompanion(SKIN, { size: 2 }); await d.step();
  assert.ok(gone() && !me.anchor && me.dest);
  assert.equal(me.x, x);
  assert.equal(me.y, y);
}));
test('its window dragged to the side of the screen, a little up or down as well: with its feet on it, it stays on it', async () => {
  for (const by of [-14, 14]) await desk(async d => {
    d.play(); await d.pass(700);
    const { me, wins: [w] } = d, out = d.out(me.x), to = 1200 - 100 - w.r; assert.ok(out < -8);
    Object.assign(w, { l: w.l + to, r: w.r + to, t: w.t + by }); d.show(); await d.step(2);
    assert.equal(me.anchor?.ledge.id, 'win:top', `${by}`);
    assert.ok(Math.abs(d.out(me.x) - out) < 1);
    await d.until(() => d.done); d.clean('dragged');
  });
});
test('a new run at the top of the wobble starts the fall at its lifted feet', () => desk(async d => {
  d.play(); await d.until(() => d.me.jump > S);
  const { me } = d, y = me.y - me.jump + me.bob;
  d.runtime.commands.run(me, async () => {});
  await d.until(() => !!me.dest);
  assert.ok(gone());
  assert.ok(Math.abs(me.y - me.jump + me.bob - y) < 1);
}));

// ---------- asked for it (Show me) ----------
test('asked for it on the floor, it goes up to a window with a free end first; without one it says that there is no room', () => desk(async d => {
  d.put(d.me, null, 600); await d.step(12);
  let said = null; d.runtime.showMe.play(SKIN, 'playerbalcony').then(it => { said = it; });
  await d.until(() => d.me.along?.kind === 'balcony' && built() === 3, 60000);     // (on the way there it may build a bridge)
  assert.ok(!said);
  await d.until(() => said, 60000);
  assert.equal(said.played, true); assert.equal(d.me.anchor.ledge.id, 'win:top');
  d.wins.length = 0; d.show(); await d.until(() => d.me.anchor?.ledge.kind === 'floor' && d.me.idle && !kinds().length, 30000);
  said = null; d.runtime.showMe.play(SKIN, 'playerbalcony').then(it => { said = it; });
  await d.until(() => said, 5000, () => assert.ok(!built()));
  assert.deepEqual([said.played, said.reason], [false, 'room']);
}));

// ---------- the others ----------
test('an occupied return on a narrow edge uses another free place', async () => {
  for (const late of [false, true]) await inIt(MOMENTS[13], async d => {
    if (late) await d.until(() => !built() && d.out(d.me.x) <= -9);
    const ledge = discoverLedges().find(l => l.ownerId === 'win'), other = d.all[OTHER];
    arrive(other, { ledge, dx: 9 * S, rest: 'stand' });
    await d.until(() => d.done);
    assert.equal(d.me.anchor?.ledge.kind, 'floor');
    assert.ok(gone());
    await d.until(() => !kinds().length);
    d.clean('returned');
  }, { windows: [{ ...WIN, l: 720 }], x: 760, others: [{ id: OTHER, x: 330, on: null }] });
});
test('a real pillow fort leaves no room for a balcony where it reaches', () => desk(async d => {
  assert.equal(room(d), 1);
  const { sleep } = (await import('../engine/abilities/playerfort.js')).fort;
  d.runtime.commands.run(d.all[OTHER], async g => { await sleep.fallAsleep(g); await tick(g); });
  await d.until(() => kinds().includes('cushionfort'));
  assert.notEqual(room(d), 1);
}, { x: 780, others: [{ id: OTHER, x: 668 }] }));
test('an approach too long for a 32-second balcony is ruled out', async () => {
  const windows = [{ ...WIN, l: -20, r: 2200 }], W = 2500;
  assert.equal(await at(1, { windows, W }, 300), 0);
  await desk(async d => {
    assert.equal(room(d), 1);
    d.play();
    assert.ok(await took(d) < 32000);
  }, { windows, W, x: 1500 });
});
const alongTo = (d, out, how) => d.runtime.commands.run(d.all[OTHER], async g => { const ledge = discoverLedges().find(l => l.ownerId === 'win'); await travelTo({ ledge, dx: d.end() + d.dir * out * S - ledge.geom().x1, rest: 'stand' }, g, how); });
for (const dir of SIDES) {
  const x = out => (dir > 0 ? 796 : 304) + dir * out * S;
  test(`${sideOf(dir)}: not chosen while somebody is in its way, or on the way there, or has built something there`, async () => {
    const other = (out, more = {}) => ({ dir, x: x(-34), others: [{ id: OTHER, x: x(out) }], ...more });
    assert.equal(await desk(async d => room(d), other(-60)), dir, 'behind it nobody is in the way');
    for (const out of [-9, -20]) assert.notEqual(await desk(async d => room(d), other(out)), dir, `somebody ${-out} from the end`);
    assert.notEqual(await desk(async d => { alongTo(d, -10, 'walk'); await d.step(6); assert.ok(d.out(d.all[OTHER].x) < -45 && d.all[OTHER].dest); return room(d); }, other(-60)), dir, 'on the way there');
    for (const out of [-20, 3, 30]) {
      const d = await desk(async d => { const it = { kind: 'something', takes: () => ({ l: x(out) - 8, r: x(out) + 8, t: 380, b: 400 }) }; props.add(it); try { return room(d); } finally { props.delete(it); } }, { dir });
      assert.notEqual(d, dir, `something built at ${out}`);
    }
  });
  test(`${sideOf(dir)}: when somebody comes to stand there it goes back in, calmly, block by block, and stands beside them`, async () => {
    for (const ms of MOMENTS.slice(0, -3)) await desk(async d => {
      const o = d.all[OTHER];
      d.play(); await d.pass(ms);
      if (Math.abs(d.out(d.me.x) + 10) < 14) return;         // (nobody chooses a place where it stands itself)
      alongTo(d, -10, 'walk');
      const had = built();
      let last = had, most = had, t = 0;
      await d.until(() => d.done, 60000, () => { t += 33; const n = built(); most = Math.max(most, n); assert.ok(last - n <= 1, `${ms}: one after the other`); last = n; });
      assert.ok(most <= had + 1, `${ms}: it built on, ${had} to ${most}`);
      assert.ok(t < 5000 + 2500 * most, `${ms}: it took ${t} with ${most}`);
      if (most) assert.ok(t > 1500 * most, `${ms}: no hurry, ${t} with ${most}`);
      d.clean(`${ms}`);
      await d.until(() => !o.moving);
      assert.ok(Math.abs(o.x - d.me.x) > 11 * S, `${ms}: they are ${Math.abs(o.x - d.me.x) / S} apart`);
    }, { dir, x: x(-34), others: [{ id: OTHER, x: x(-100) }] });
  });
}
test('called back in the middle of its start it comes down first', async () => {
  let hops = 0;
  for (let ms = 9600; ms < 11600; ms += 66) await desk(async d => {
    d.play(); await d.pass(ms);
    let was = 0;
    alongTo(d, -10, 'walk');
    await d.until(() => d.done, 60000, () => { if (d.me.jump && was) hops++; was = d.me.jump; assert.ok(built() === 3 || !was, `after ${ms} it takes them up ${was / S} above them`); });
  }, { x: 676, others: [{ id: OTHER, x: 400 }] });
  assert.ok(hops > 5, `${hops}`);
});
test('who only comes past, or falls through where its blocks are, is no reason to go, and nobody can stand on them', () => desk(async d => {
  const o = d.all[OTHER];
  d.play(); await d.pass(MOMENTS[8]); assert.equal(built(), 3);
  assert.deepEqual(discoverLedges().map(l => l.kind), ['edge', 'floor']);
  // Past it in the air, slowly, to somewhere else.
  const floor = discoverLedges().find(l => l.kind === 'floor');
  d.runtime.commands.run(o, async g => {
    Object.assign(o, { moving: true, anchor: null, dest: { ledge: floor, dx: 1150, rest: 'stand' } });
    for (let k = 0; k <= 60; k++) { await tick(g); Object.assign(o, { x: 700 + k * 5, y: 395 }); }
    o.x = d.end() + 15 * S; o.y = 320; o.dest = null; await fallDown(g);
  });
  await d.pass(2600); assert.equal(built(), 3);
  await d.until(() => o.anchor && !o.moving && o.idle);
  assert.equal(o.anchor.ledge.kind, 'floor'); assert.ok(Math.abs(o.x - d.end() - 15 * S) < 40, `it came down at ${o.x}`);
  assert.equal(built(), 3); assert.ok(d.out(d.me.x) > 24);
  await d.until(() => d.done); d.clean('played');
}, { others: [{ id: OTHER, x: 500 }] }));

// ---------- what is in front, and clicks ----------
for (const dir of SIDES) test(`${sideOf(dir)}: a front window that starts exactly at the seam ends the balcony`, () => inIt(MOMENTS[13], async d => {
  const x = d.end(), far = x + dir * 200;
  assert.equal(built(), 3);
  d.wins.push({ id: 'front', z: 9, l: Math.min(x, far), r: Math.max(x, far), t: 300, b: 600 });
  d.show(); await d.step(2);
  assert.ok(gone());
}, { dir }));
const inside = (d, w) => d.canvas.ctx.marks.filter(m => Math.min(m.r, w.r) - Math.max(m.l, w.l) > 0.01 && Math.min(m.b, w.b) - Math.max(m.t, w.t) > 0.01).length;
for (const dir of SIDES) test(`${sideOf(dir)}: a window in front of its own covers it and its blocks, wherever it is just now, and one behind doesn't matter`, async () => {
  for (const k of [6, 8, 10, 13, 15]) await inIt(MOMENTS[k], async d => {
    const x = d.end() + dir * 12 * S, front = { id: 'front', z: 9, l: Math.min(x, x + dir * 300), t: 250, r: Math.max(x, x + dir * 300), b: 600 };
    d.canvas.ctx.marks = []; await d.step();
    const all = inside(d, front); assert.ok(all > 3, `${k}: ${all}`);
    d.wins.push(front); d.show();
    for (let n = 0; n < 40; n++) { await d.step(); assert.equal(inside(d, front), 0, `${k}: nothing over that window`); assert.ok(inside(d, { l: 0, t: 0, r: 1200, b: 800 }) > 0); }
    for (let px = front.l + 2; px < front.r; px += 6) for (let py = 330; py < 440; py += 6) assert.equal(d.input({ type: 'down', pointerId: 1, x: px, y: py }), false, 'the window has its presses');
    d.wins[1].z = 2; d.show(); await d.step(2);
    assert.ok(inside(d, front) > 0, `${k}: in front of one behind its own`); assert.ok(shelf());
    d.wins.pop(); d.show();
    await d.until(() => d.done); d.clean(`${k}`);
  }, { dir });
});
test('its blocks take no press and no room from the app below, and it takes them as ever', async () => {
  let pad = null;                                            // (it takes a press so far down below the edge as it stands there. Bent over a little more: never as far as its blocks go)
  for (const k of [-1, 5, 8, 12, 16]) await desk(async d => {
    if (k >= 0) { d.play(); await d.pass(MOMENTS[k]); }
    let regions = []; d.runtime.on('hitRegions', all => { regions = all; }); await d.step(2);
    const { me } = d, [region] = regions, low = region.y + region.height - 400;
    assert.deepEqual(regions.map(q => q.id), [SKIN]);
    pad ??= low;
    assert.ok(low <= pad + 3 * S && region.width < 20 * S && region.x < me.x && region.x + region.width > me.x, `${k}: ${JSON.stringify(region)}, ${pad} as it stands`);
    if (k < 0) return;
    const takes = shelf().takes();
    let free = 0;
    for (let px = takes.l; px < takes.r; px += 5) for (let py = 401; py < 400 + 7 * S; py += 5) if (!region.parts.some(q => px >= q.x && px <= q.x + q.width && py >= q.y && py <= q.y + q.height)) { free++; assert.equal(d.input({ type: 'down', pointerId: 1, x: px, y: py }), false, `${k}: ${px}, ${py}`); }
    assert.ok(free > 50, `${free}`);
    pressOn(d);
  });
});
