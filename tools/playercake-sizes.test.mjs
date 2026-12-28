// The player skins' cake where not everybody is the same size: a person can make each of them smaller or bigger, and some
// surfaces make everybody on them smaller. Nobody and nothing stands in anybody else, and nobody comes home into somebody.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live, WINDOW } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

designs['skin-gardener'] = testDesign('gardener');
const { props } = await import('../engine/stage.js');
const { baseOf } = await import('../engine/travel.js');
const { bodyAt, heightOf, spotScale, takesPlace } = await import('../engine/companion.js');
const { discoverLedges } = await import('../engine/world.js');
const { hooks } = await import('../engine/acts.js');
const { HIGH, all, two, tableForAll, tableForOne, tableForTwo } = await import('../engine/abilities/playercake.js');
const cakeOn = () => [...props].find(p => p.kind === 'playercake');
const ME = 'skin-gardener', WIDE = 11, TOUCH = 3;        // (half of the plate, and how far two bodies may be over each other: apart.js)
let start = 5e7;

// These on screen: { id: [surface, x, size] }. `crowded`: they may stand over each other, and don't stay for long where they are.
async function stage(everyone, { surfaces = [WINDOW], size = 4, seed = 'sizes', crowded = false } = {}) {
  start += 1e6;
  const world = await live(Object.keys(everyone), { surfaces, size, seed, start });
  for (const [id, [, , its = 0]] of Object.entries(everyone)) world.runtime.setCompanion(id, { size: its });
  for (const [id, [surface, x]] of Object.entries(everyone)) world.place(id, surface, x);
  if (crowded) await world.play(1500); else await world.until(() => world.runtime.inspect.cast.every(o => o.idle && !o.moving), 5000);
  return world;
}
const ledge = id => discoverLedges().find(l => l.id === id);
const over = (a, b) => Math.min(Math.min(a.r, b.r) - Math.max(a.l, b.l), Math.min(a.b, b.b) - Math.max(a.t, b.t));
// Where everybody and the plate are to be at this table, each as large as it is on that surface.
function laid(me, { base, cake, baker, guests }) {
  const q = base.geom(), size = o => spotScale(o, { ledge: base }), s = size(me);
  const body = (o, dx) => ({ o, s: size(o), ...bodyAt(o, q.x1 + dx, q.y, size(o)) });
  return { q, s, plate: { l: q.x1 + cake - WIDE * s, r: q.x1 + cake + WIDE * s, t: q.y - HIGH.all * s, b: q.y }, baker: body(me, baker), guests: guests.map(({ o, dx }) => body(o, dx)) };
}
// Nobody is in anybody else nor in the cake, and there is room above.
function sound(world, me, table, what) {
  const { q, s, plate, baker, guests } = laid(me, table), stands = world.runtime.inspect.cast.filter(takesPlace), asked = new Set([me, ...guests.map(({ o }) => o)]);
  assert.ok(over(plate, baker) <= 0, `${what}: the cake is ${over(plate, baker)} px in its baker`);
  assert.ok(plate.l >= q.x1 && plate.r <= q.x2, `${what}: the plate is on the surface`);
  for (const one of guests) {
    const its = `${what}: ${one.o.design.id} at size ${one.s}`;
    for (const other of [baker, ...guests, ...stands.filter(o => !asked.has(o)).map(o => ({ o, s: o.s, ...bodyAt(o, o.x, o.y, o.s, o.anchor?.rest) }))]) {
      if (other !== one) assert.ok(over(one, other) <= TOUCH * Math.min(other.s, one.s) + 0.01, `${its} is ${over(one, other)} px in ${other.o.design.id}`);
    }
    assert.ok(over(plate, one) <= 0, `${its} is ${over(plate, one)} px in the cake`);
    assert.ok(one.t >= 0 && heightOf(one.o, one.s) <= (q.room ?? Infinity), `${its} fits under what is above`);
  }
  const tall = Math.max(HIGH.two * s, heightOf(me, s));
  assert.ok(q.y - tall >= 0 && tall <= (q.room ?? Infinity), `${what}: ${q.room} px above it, and it needs ${tall}`);
}

test('on a surface that makes it smaller, it looks for room at a friend\'s by the size it has over there', async () => {
  // 76 px above the friend's window: enough for the small one that it is now, and too little for the one it is there.
  for (const [room, goes] of [[76, false], [140, true]]) {
    const world = await stage({ [ME]: ['small', 300], clawd: ['window', 1000] }, { surfaces: [{ id: 'small', kind: 'edge', x1: 100, x2: 520, y: 300, s: 2 }, { ...WINDOW, x1: 700, room }] });
    try {
      const me = world.me(ME), table = tableForTwo(me, world.me('clawd'));
      assert.equal(me.s, 2);
      assert.equal(table.base.id, goes ? 'window' : 'small', `${room} px above the friend`);
      sound(world, me, { ...table, guests: [{ o: world.me('clawd'), dx: table.guest }] }, `${room} px above`);
    } finally { await world.close(); }
  }
});

test('nobody is asked to a place where it is in somebody up there', async () => {
  const world = await stage({ [ME]: ['window', 800, -2], fox: ['window', 1100, 2], chrome: ['shelf', 900] }, { surfaces: [WINDOW, { id: 'shelf', kind: 'edge', x1: 820, x2: 980, y: 446 }] });
  try {
    const me = world.me(ME), table = tableForAll(me, [world.me('fox')]);
    assert.ok(table);
    sound(world, me, table, 'under the shelf');
  } finally { await world.close(); }
});

test('all sizes, surfaces and neighbours: nobody and nothing is in anybody else', async () => {
  const some = (list, k) => list[Math.floor(Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1 * list.length)];
  const ids = ['clawd', 'duck', 'chrome', 'snail', 'fox', 'bit'], tables = { two: 0, all: 0, guests: 0, one: 0 };
  for (let k = 1; k <= 60; k++) {
    const x = n => 150 + Math.abs(Math.sin((k * 7 + n) * 78.233) * 12345.678) % 1 * 1300, size = n => some([-2, -1, 0, 0, 1, 2], k * 31 + n);
    const surfaces = [{ ...WINDOW, s: some([undefined, 2, 3], k), room: some([undefined, 130, 90], k + 5) }, { id: 'up', kind: 'edge', x1: 120, x2: 700, y: some([300, 420], k + 9), s: some([undefined, 2], k + 1) }];
    const places = Object.fromEntries([ME, ...ids].map((id, n) => [id, [n && n % 3 === 0 ? 'up' : 'window', n && n % 3 === 0 ? 150 + (x(n) - 150) * 0.4 : x(n), size(n)]]));
    const world = await stage(places, { surfaces, seed: `sizes${k}`, crowded: true });
    try {
      const me = world.me(ME), others = ids.map(id => world.me(id)).filter(o => o.anchor), what = JSON.stringify({ k, places });
      if (!me.anchor) continue;
      // (Asked for the first three; the others only stand there.)
      const many = tableForAll(me, others.slice(0, 3)), one = tableForOne(me);
      if (many) { tables.all++; tables.guests += many.guests.length; sound(world, me, many, `for all, ${what}`); }
      if (one) { tables.one++; sound(world, me, { ...one, guests: [] }, `alone, ${what}`); }
      for (const o of others.slice(0, 3)) {
        const table = tableForTwo(me, o);
        if (table) { tables.two++; sound(world, me, { ...table, guests: [{ o, dx: table.guest }] }, `for two, ${what}`); }
      }
    } finally { await world.close(); }
  }
  assert.ok(tables.two > 40 && tables.guests > 40 && tables.one > 10, `there were enough of them: ${JSON.stringify(tables)}`);
});

test('small and big ones share it: all of it, and nobody stands in the cake', async () => {
  const small = { id: 'small', kind: 'edge', x1: 100, x2: 700, y: 300, s: 2 };
  for (const [what, everyone, surfaces] of [
    ['a tiny baker and a huge friend', { [ME]: ['window', 500, -2], clawd: ['window', 900, 2] }],
    ['a huge baker and a tiny friend', { [ME]: ['window', 500, 2], clawd: ['window', 900, -2] }],
    ['a baker that is bigger over there', { [ME]: ['small', 400], clawd: ['window', 1000] }, [small, WINDOW]],
    ['a baker that is smaller over there', { [ME]: ['window', 1000], clawd: ['small', 400] }, [small, WINDOW]],
    ['all sizes', { [ME]: ['window', 760, -1], clawd: ['window', 300, 2], duck: ['window', 1050, -2], chrome: ['window', 1400, 1] }],
  ]) {
    const world = await stage(everyone, { surfaces });
    try {
      const me = world.me(ME), others = Object.keys(everyone).slice(1).map(id => world.me(id)), many = others.length > 1;
      const table = many ? tableForAll(me, others) : tableForTwo(me, others[0]), friends = many ? table.guests.map(({ o }) => o) : others;
      let ends = false, frames = 0, eaten = 0, up = 0;
      assert.equal(friends.length, others.length, what);
      assert.ok(hooks.playWith(me, friends, async tokens => { try { await (many ? all : two)(tokens, table); } finally { ends = true; } }));
      await world.until(() => {
        const cake = cakeOn();
        if (cake) eaten = Math.max(eaten, cake.gone);
        for (const q of cake?.slices ?? []) up = Math.max(up, (cake.at().y - q.at().y + 7 * cake.s) / Math.max(HIGH[many ? 'all' : 'two'] * cake.s, ...friends.map(o => heightOf(o))));
        if (!cake || cake.up || cake.size !== 1) return ends;
        frames++;
        const { x } = cake.at(), half = (WIDE - 1) * cake.s;           // (once it has been pushed over, it is right at its friend's feet)
        for (const o of [me, ...friends]) {
          if (o.moving || baseOf(o.anchor).id !== cake.base.id) continue;
          const w = Math.max(o.shapes.normal.bw, o.shapes.side.bw) / 2 * o.s;
          if (o === me) assert.ok(Math.abs(o.x - x) >= half + 4 * o.s, `${what}: the plate is over its baker's feet`);
          else assert.ok(Math.abs(o.x - x) >= half + w - 1, `${what}: ${o.design.id} stands ${half + w - Math.abs(o.x - x)} px in the cake`);
        }
        return ends;
      });
      assert.ok(frames > 300, `${what}: there was a cake`);
      assert.equal(eaten, many ? friends.length : 6, what);
      assert.ok(up > 0.5 && up <= 1, `${what}: a slice is ${up} times as high up as there was room for`);
      await world.play(2000);
      assert.equal(props.size, 0);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('somebody else has settled where a guest came from: it goes to a place near by, never into that one', async () => {
  // Where the other one is meanwhile, and whether there is room near by then.
  for (const [x, home] of [[522, false], [340, true]]) {
    const world = await stage({ [ME]: ['window', 760], clawd: ['window', 480, -2], duck: ['window', 1200], chrome: ['floor', 200, 2] });
    try {
      const me = world.me(ME), clawd = world.me('clawd'), chrome = world.me('chrome'), table = tableForAll(me, [clawd, world.me('duck')]);
      let ends = false;
      assert.equal(table.guests.length, 2);
      assert.ok(hooks.playWith(me, table.guests.map(({ o }) => o), async tokens => { try { await all(tokens, table); } finally { ends = true; } }));
      await world.until(() => [...(cakeOn()?.slices ?? [])].some(q => q.eater === clawd) || ends);
      world.place('chrome', 'window', x);
      await world.until(() => ends);
      await world.play(100);
      const box = o => bodyAt(o, o.x, o.y, o.s, o.anchor?.rest), in_ = over(box(clawd), box(chrome));
      assert.equal(baseOf(clawd.anchor).id, 'window');
      assert.ok(in_ <= TOUCH * clawd.s + 0.01, `it is ${in_} px in the other one`);
      assert.ok(home ? Math.abs(clawd.x - 480) < 1 : Math.abs(clawd.x - 480) < 130, `from 480 it came back to ${clawd.x}`);
      await world.play(2000);
      assert.equal(props.size, 0);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});
