import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';
import { findSpots } from '../engine/acts.js';
import { arrive, drawCompanion, reachOf, rigOf, snapShape, standHere } from '../engine/companion.js';
import { bounds } from '../engine/pixels.js';
import { spotUnder, travelTo } from '../engine/travel.js';
import { discoverLedges, FLOOR } from '../engine/world.js';
import { idleFitsRoom } from '../engine/idle-room.js';
import { IDLE_REACH } from '../engine/idle-reach-data.js';
import { restingX } from '../engine/abilities/anybody.js';
import { showHat } from '../engine/outfits.js';
import { doing } from '../engine/records.js';
import { ability } from '../engine/abilities.js';

const gardener = testDesign('gardener');
designs[gardener.id] = gardener;
const width = 1024, size = 3;
const surfaces = [
  { id: 'left:top', kind: 'edge', x1: 0, x2: 335, y: 280 },
  { id: 'right:top', kind: 'edge', x1: 670, x2: width, y: 480 },
];
const edge = x => discoverLedges().find(l => l.id === surfaces[x ? 1 : 0].id);
async function desk(t, ids, options = {}) {
  const w = await live(ids, { width, height: 768, size, surfaces, floor: { y: 768 }, ...options });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors, []); });
  await w.frame();
  return w;
}
function whole(me) {
  const { l, r } = me.bbox;
  assert.ok(l >= 0 && r <= width, `${me.design.id} ${me.anchor?.rest} at ${me.x} spans ${l} to ${r}`);
}
function draw(w, me, spot) {
  arrive(me, spot);
  snapShape(me);
  drawCompanion(me, w.now);
  whole(me);
}
function nearest(me, x) {
  const ledge = edge(x);
  return findSpots(me, { lean: false, filter: l => l === ledge, near: { x, y: 400 } })[0].spot;
}

test('a different drawing under the same skin name has its own reach', async t => {
  const w = await desk(t, ['bit']), me = w.me('bit'), original = me.look;
  const before = reachOf(me);
  me.look = { ...original, extra: { front: [[0, 0, [me.design.body.main.repeat(24)]]] } };
  assert.ok(reachOf(me) > before);
  draw(w, me, nearest(me, width));
  me.look = original;
  assert.equal(reachOf(me), before);
});

test('a seat leaves room to lounge with a hand or a carried thing behind the head', async t => {
  const w = await desk(t, ['android', 'krampus']);
  for (const id of ['android', 'krampus']) {
    const me = w.me(id);
    w.place('android', 'floor', 500);
    w.place('krampus', 'floor', 700);
    draw(w, me, { ...nearest(me, width), rest: 'lounge' });
  }
});

test('a fall leaves room for antlers and a wide hat at the landing scale', async t => {
  const w = await desk(t, [gardener.id]), me = w.me(gardener.id);
  const hat = showHat({ rows: ['A'.repeat(26)], colors: { A: '#448844' } });
  for (const head of ['none', hat]) for (const x of [0, width]) for (const ledge of [FLOOR, edge(x)]) {
    me.outfit = { head, body: head === 'none' ? 'thornarmor' : 'none' };
    me.s = 2;
    draw(w, me, spotUnder(me, { ledge, g: ledge.geom() }, 'stand', x));
    assert.equal(me.s, size);
  }
});

test('a walk to a given point accounts for the current outfit before setting out', async t => {
  const w = await desk(t, [gardener.id]), me = w.me(gardener.id);
  for (const x of [0, width]) {
    const ledge = edge(x), from = x ? width - 120 : 120;
    w.place(gardener.id, ledge.id, from);
    me.over = { key: 'thornarmor' };
    const goal = x ? width - 27 : 27;
    let done = false;
    w.runtime.commands.run(me, async g => {
      await travelTo({ ledge, dx: goal - ledge.geom().x1, rest: 'stand' }, g, 'walk');
      done = true;
    });
    await w.until(() => done);
    await w.frame();
    assert.equal(me.x, x ? width - 33 : 33);
    whole(me);
  }
});

test('a move carrying a dressed companion along the floor ends with room for its outfit', async t => {
  const w = await desk(t, [gardener.id]), me = w.me(gardener.id);
  me.over = { key: 'thornarmor' };
  for (const x of [0, width]) draw(w, me, { ledge: FLOOR, dx: restingX(me, FLOOR, x), rest: 'stand' });
});

test('whoever leans at the side of the screen touches it, and has room once it stands up', async t => {
  for (const id of ['clawd', 'anansi']) {
    const w = await desk(t, [id], { surfaces: [] }), me = w.me(id), walls = findSpots(me, { only: 'lean' });
    assert.equal(walls.length, 2, id);
    for (const { spot } of walls) {
      draw(w, me, spot);
      const { l, r } = me.bbox, air = spot.wallSide === 'R' ? width - r : l;
      assert.ok(air < 2 * size, `${id} leans ${air} px away from the side`);
      standHere(me);
      draw(w, me, me.anchor);
    }
    await w.close();
  }
});

test('whoever stands up from a window it leaned on keeps its feet where they are', async t => {
  const low = { id: 'low', l: 100, r: 800, t: 500, b: 768, z: 1 }, high = { id: 'high', l: 700, r: 1000, t: 200, b: 768, z: 2 };
  const w = await desk(t, ['anansi'], { surfaces: [{ id: 'low', kind: 'edge', ownerId: 'low', x1: 100, x2: 700, y: 500 }], occluders: [low, high] });
  const me = w.me('anansi'), inside = findSpots(me, { only: 'lean' }).filter(({ y }) => y === 500);
  assert.equal(inside.length, 1);
  for (const { spot } of inside) {
    arrive(me, spot);
    const { x } = me;
    standHere(me);
    assert.equal(me.x, x);
  }
});

test('putting on a wider outfit does not move a seated companion', async t => {
  const w = await desk(t, [gardener.id], { surfaces: [{ ...surfaces[1], at: 'x2' }] });
  const me = w.me(gardener.id);
  await w.until(() => me.idle);
  draw(w, me, { ...nearest(me, width), rest: 'sit' });
  await w.frame();
  const x = me.x;
  me.over = { key: 'thornarmor' };
  await w.play(500);
  assert.equal(me.x, x);
  draw(w, me, nearest(me, width));
  assert.ok(me.x < x);
});

test('a different skin does not move a companion along an inside seat', async t => {
  const w = await desk(t, ['bit'], { surfaces: [{ ...surfaces[1], at: 'x2', inside: true }] });
  const me = w.me('bit');
  await w.until(() => me.idle);
  draw(w, me, { ...nearest(me, width), rest: 'sit' });
  await w.frame();
  const x = me.x;
  me.look = { ...me.look, extra: { front: [[0, 0, [me.design.body.main.repeat(24)]]] } };
  await w.play(500);
  assert.equal(me.x, x);
  draw(w, me, nearest(me, width));
  assert.ok(me.x < x);
});

test('a long side view finishes turning at the edge before the walk ends', async t => {
  const w = await desk(t, ['cerberus']), me = w.me('cerberus');
  w.place('cerberus', 'right:top', 850);
  me.outfit.head = 'fedora';
  let done = false;
  w.runtime.commands.run(me, async g => {
    await travelTo({ ...nearest(me, width), rest: 'sit' }, g, 'walk');
    done = true;
  });
  for (let i = 0; i < 120 && !done; i++) await w.frame(100);
  assert.ok(done);
  await w.frame(100);
  whole(me);
});

test('a friend at the edge needs room to copy the poses of Multicursor', async t => {
  const w = await desk(t, ['vscode', 'mail', 'bit']);
  await w.play(1500);
  w.place('vscode', 'floor', 650);
  w.place('bit', 'floor', 800);
  w.place('mail', 'floor', width - 27);
  const friend = w.me('mail');
  let joined = false;
  w.runtime.commands.run(w.me('vscode'), g => ability('multicursor').idle(g));
  for (let i = 0; i < 220; i++) {
    await w.frame(50);
    if (w.me('bit').rot) joined = true;
    whole(friend);
  }
  assert.ok(joined);
});

test('the honeyguide lands on screen after leading a friend to the stump', async t => {
  const w = await desk(t, ['hannah', 'bee']);
  await w.play(1500);
  w.place('hannah', 'left:top', 225);
  w.place('bee', 'left:top', 300);
  const me = w.me('hannah');
  me.outfit.head = 'fedora';
  w.runtime.commands.run(me, g => ability('leadtohoney').idle(g));
  await w.until(() => me.x < 60 && !me.moving, 40000);
  await w.frame();
  whole(me);
});

for (const [who, move, friend, x, its] of [['cat', 'headbunt', 'bit', 985, 920], ['raccoon', 'honeyheist', 'bee', 960, 900]]) {
  test(`${move} ends with all of the ${who} on the screen`, async t => {
    const w = await desk(t, [who, friend]), me = w.me(who);
    await w.play(1500);
    w.place(who, 'right:top', x);
    w.place(friend, 'right:top', its);
    w.runtime.commands.run(me, g => ability(move).idle(g));
    await w.play(35000, 50);                       // (all of it, with both of them)
    assert.ok(me.x > 985, `at ${me.x}`);
    whole(me);
  });
}

test('a prop that enters from outside still plays in the middle of an open floor', async t => {
  const w = await desk(t, ['ares']), me = w.me('ares');
  w.place('ares', 'floor', 30);
  assert.equal(idleFitsRoom(me, 'vulture'), false);
  w.place('ares', 'floor', width / 2);
  assert.equal(idleFitsRoom(me, 'vulture'), true);
});

test('a move wider than a phone still plays in the middle of it', async t => {
  const phone = 375, w = await desk(t, ['pinocchio'], { width: phone, surfaces: [] }), me = w.me('pinocchio');
  const wide = Object.keys(IDLE_REACH.pinocchio).filter(id => { const r = IDLE_REACH.pinocchio[id]; return r && (r.left + r.right) * size > phone; });
  assert.ok(wide.length);
  for (const id of wide) {
    w.place('pinocchio', 'floor', phone / 2);
    assert.equal(idleFitsRoom(me, id), true, id);
    w.place('pinocchio', 'floor', 60);
    assert.equal(idleFitsRoom(me, id), false, id);
  }
});

test('measured idles check both sides with or without a height limit', async t => {
  const w = await desk(t, ['hamster']), me = w.me('hamster');
  const wheel = IDLE_REACH.hamster.hamsterwheel;
  for (const ledge of [FLOOR, ...[null, 500].map(room => ({ geom: () => ({ room, x1: -200, x2: 1200, y: 400 }) }))]) {
    me.anchor = { ledge, rest: 'stand' };
    for (const [at, dir] of [[wheel.left * size, -1], [width - wheel.right * size, 1]]) {
      me.x = at;
      assert.ok(idleFitsRoom(me, 'hamsterwheel'));
      me.x += dir;
      assert.equal(idleFitsRoom(me, 'hamsterwheel'), false);
      assert.ok(idleFitsRoom(me, 'facewash'));
    }
  }
  w.place('hamster', 'left:top', 320);
  assert.ok(idleFitsRoom(me, 'hamsterwheel'), 'only the screen limits a window with no room reported');
});

// At an odd width its right side has a square more than its left, and a walk can end up to a pixel beside where it was going.
test('Bit melts as wide as there is room, and no further than the edge of the screen', async t => {
  const w = await desk(t, ['bit']), me = w.me('bit'), wide = new Map();
  w.runtime.on('drawn', () => {
    if (!me.bbox || doing(me)?.id === undefined) return;
    whole(me);
    wide.set(me.x, Math.max(wide.get(me.x) ?? 0, me.shape.bw));
  });
  for (const from of [8.01, 8.68, 9, 9.3, 9.99, 10.5, 11]) for (const x of [from * size, width - from * size]) {
    w.place('bit', edge(x > 500).id, x);
    w.runtime.commands.run(me, g => ability('softspread').idle(g));
    await w.play(12000, 50);
  }
  assert.equal(Math.max(...wide.values()), 21, 'with room it goes all the way');
});

// What somebody carries at its side ends where its feet do: a bow a square longer would stick in the window it stands on.
// (Ares's spear does, by one square: every throw and every blow of his is measured with it as it is.)
test('nobody who just stands there is drawn lower than its feet', async t => {
  const low = [], all = Object.keys(designs);
  for (let i = 0; i < all.length; i += 40) {
    const some = all.slice(i, i + 40), w = await desk(t, some);
    for (const id of some) for (const view of ['front', 'side']) {
      const me = w.me(id);
      me.view = view;
      if (bounds(rigOf(me, 0).px).r1 >= 0) low.push(`${id}, ${view}`);
    }
    await w.close();
  }
  assert.deepEqual(low, ['ares, front']);
});

test('three minutes of life starting at both screen edges', async t => {
  const ids = ['unread', 'red-panda', 'sloth'];
  const initialSpots = Object.fromEntries(ids.map((id, i) => [id, { surfaceId: surfaces[i]?.id ?? 'floor', at: i ? 1 : 0 }]));
  const w = await desk(t, ids, { alive: true, seed: 'sides', options: { initialSpots, checkInitialSpots: true, gatherings: 'never', events: { bugs: false } } });
  const ends = new Set(), outside = new Set();
  w.runtime.on('drawn', () => {
    for (const me of w.runtime.inspect.cast) {
      if (me.moving || me.held || me.alpha <= 0 || !me.bbox || !me.anchor) continue;
      if (me.x < 60 || me.x > width - 60) ends.add(me.x < 60 ? 'left' : 'right');
      if (me.bbox.l < 0 || me.bbox.r > width) outside.add([me.design.id, doing(me)?.id, me.anchor.rest, me.view, me.x, me.bbox.l, me.bbox.r].join(' '));
    }
  });
  for (let i = 0; i < 6; i++) { w.touch(); await w.play(30000, 50); }
  assert.equal(ends.size, 2);
  assert.deepEqual([...outside], []);
});
