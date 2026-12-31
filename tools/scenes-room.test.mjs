// Where a companion plays an animation with things in it (engine/scenes.js: Room): by itself only where all of it has room, and when somebody asks for it
// at the nearest place that will do.
//   node --test tools/scenes-room.test.mjs
import { as, fileOf, idOf, nameOf, onWindow, plainScene } from './lib/live-scenes.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { ability } from '../engine/abilities.js';
import { baseOf, cast, marginOn } from '../engine/companion.js';
import { env } from '../engine/core.js';
import { ownEdges, playHere } from '../engine/plays.js';
import { roomHere, stretchHere } from '../engine/room-here.js';
import { placeAt, roundOf } from '../engine/scene-times.js';
import { randomFrom } from '../preview/gallery/random.js';

const BENCH = as(fileOf('bench'), 1), selfIn = ({ rows }) => rows.find(({ is }) => is === 'self');
const width = (id, l, r, t, more) => ({ id, z: 1, l, t, r, b: t + 80, ...more });
// The bench, with other places for the companion to go to and the bench that far to the right of where it begins.
const goes = (steps, right = 0) => ({ ...BENCH, rows: BENCH.rows.map(row => (row.is === 'self' ? { ...row, steps } : { ...row, steps: row.steps.map(step => ({ ...step, at: [(step.at?.[0] ?? 0) + right, step.at?.[1] ?? 0] })) })) });

test('a stretch is every x at which it was let in before, and no other', () => {
  const chance = randomFrom(5), n = (lo, hi) => lo + Math.floor(chance() * (hi - lo + 1));
  Object.assign(env, { W: 1200, H: 800 });
  let yes = 0;
  for (let i = 0; i < 4000; i++) {
    const x1 = n(-200, 900), geo = { x1, x2: x1 + n(0, 5) * 100, y: n(100, 780), ...(n(0, 3) === 0 && { room: n(20, 200) }), ...(n(0, 5) === 0 && { inside: true }) }, s = n(1, 6), x = n(-100, 1300);
    const box = { left: n(-20, 60), right: n(-20, 60), up: n(0, 60) }, own = { left: 9, right: 9, up: 14 }, place = { x, y: geo.y, s, ledge: n(0, 8) ? { geom: () => geo } : null };
    const its = place.ledge && geo, ends = its && geo.x2 > geo.x1, left = ends ? Math.max(0, geo.x1) : 0, right = ends ? Math.min(1200, geo.x2) : 1200, over = (its && (geo.room != null || geo.inside) ? 0 : 2 * s) + 0.01;
    const is = (box.left <= own.left || x - box.left * s >= left - over) && (box.right <= own.right || x + box.right * s <= right + over) && (box.up <= own.up || box.up * s <= Math.min(its?.room ?? Infinity, geo.y) + over);
    assert.equal(roomHere(box, own, place), is);
    yes += is;
  }
  assert.ok(yes > 500 && yes < 3500, `${yes}`);
  assert.equal(stretchHere({ left: 1, right: 1, up: 1 }, { left: 0, right: 0, up: 0 }, { y: 1, s: 1, ledge: { geom: () => null } }), null);
});

test('where it says yes by itself, all of it is on the surface and on the screen, at any time', async () => {
  let yes = 0, no = 0;
  for (let part = 0; part < 4; part++) {
    const chance = randomFrom(part + 1), n = (lo, hi) => lo + Math.floor(chance() * (hi - lo + 1)), windows = Array.from({ length: 5 }, (_, i) => { const l = n(-100, 900); return width(`w${i}`, l, l + n(80, 900), 150 + i * 120); });
    await onWindow(async live => {
      const { me, runtime } = live;
      for (let seed = 1 + part * 40; seed <= 40 + part * 40; seed++) {
        const scene = { ...plainScene(seed, { rows: 3, steps: 3 }), id: idOf(1), times: 1 }, on = windows[n(0, 4)], x = n(Math.max(0, on.l) + 20, Math.min(1200, on.r) - 20);
        live.show(...windows);
        runtime.setOwn('ares', { scenes: [scene] });
        live.put(on.id, x);
        await live.until(() => me.idle && me.anchor?.ledge.ownerId === on.id, 60);
        if (!ability(nameOf('ares', scene)).room(me)) { no++; continue; }
        yes++;
        const { s } = me, own = ownEdges(me, { view: 'front' }), ground = me.y, over = 2 * s + 1, x0 = me.x, { geo = me.anchor.ledge.geom() } = {};
        runtime.commands.run(me, g => ability(nameOf('ares', scene)).idle(g));
        await live.step(1, 16);
        assert.ok(me.around, `${seed}: it plays`);
        for (let t = 0; me.around && t < 6000; t += 48) {
          assert.ok(me.x >= Math.max(0, geo.x1) - 0.1 && me.x <= Math.min(1200, geo.x2) + 0.1, `${seed}: its feet at ${me.x}`);
          for (const one of live.things) {
            const { l, t: top, r, b } = one === 'self' ? me.bbox : { l: one.x, t: one.y, r: one.x + one.w, b: one.y + one.h };
            const says = `${seed}: ${one === 'self' ? one : 'a thing'} from ${l}, ${top} to ${r}, ${b} of ${geo.x1} to ${geo.x2} at ${ground}, begun at ${x0}`;
            assert.ok(l >= Math.min(Math.max(0, geo.x1) - over, x0 - own.left * s - 1) && r <= Math.max(Math.min(1200, geo.x2) + over, x0 + own.right * s + 1), says);
            assert.ok(top >= Math.min(-over, ground - own.up * s) && (b <= ground + over || one === 'self'), says);
          }
          await live.step(1, 48);
        }
        await live.until(() => me.idle, 60);
      }
    }, { windows, size: 2 + part });
  }
  assert.ok(yes >= 25 && no >= 25, `${yes} times yes, ${no} times no`);
});

test('its feet stay on the surface to the point, and where they end elsewhere they keep off its ends', () => onWindow(async live => {
  const { me, runtime } = live, { s } = me, name = nameOf('ares', BENCH);
  const asked = async (scene, x) => {
    runtime.setOwn('ares', { scenes: [scene] }); live.put('own', x); await live.step(8);
    me.askedFor = name;
    try { return !!playHere(me, name); } finally { me.askedFor = null; }
  };
  const there = goes([{ ms: 300 }, { ms: 300, at: [30, 0] }, { ms: 300 }]), ends = goes([{ ms: 300 }, { ms: 300, at: [30, 0] }]), margin = marginOn(me, me.anchor.ledge.geom(), s);
  assert.deepEqual([await asked(there, 700 - 30 * s), await asked(there, 701 - 30 * s)], [true, false]);
  assert.deepEqual([await asked(ends, 700 - margin - 30 * s), await asked(ends, 701 - margin - 30 * s)], [true, false]);
}, { windows: [width('own', 300, 700, 400)] }));

test('nothing hangs where room is given, on the floor as far as the screen goes, and over the edge of a window its legs do', () => onWindow(async live => {
  const { me, runtime, screen } = live, name = nameOf('ares', BENCH), legs = 3;                 // (so far they hang from it)
  const is = async (scene, more = {}, floor = 790) => {
    runtime.setOwn('ares', { scenes: [scene] }); screen.surfaces = screen.surfaces.map(({ id, ownerId, kind, x1, x2, y, weight }) => ({ id, ownerId, kind, x1, x2, y, weight, ...more })); screen.floor = { ...screen.floor, y: floor };
    await live.step(3);
    return !!playHere(me, name);
  };
  const sits = goes([{ ms: 900, sit: true }]), low = down => ({ ...BENCH, rows: BENCH.rows.map(row => (row.is === 'self' ? { ...row, steps: [{ ms: 900 }] } : { ...row, steps: [{ ms: 900, pic: 0, at: [0, -down] }] })) });
  assert.deepEqual([await is(sits), await is(sits, { room: 300 }), await is(sits, { inside: true })], [true, false, false]);
  assert.deepEqual([await is(low(2)), await is(low(3)), await is(low(0), { room: 300 }), await is(low(2), { room: 300 })], [true, false, true, false]);
  live.put(null, 600);                                         // (the floor is no window's)
  await live.step(4);
  screen.surfaces = [];
  await live.step(4);
  assert.equal(baseOf(me.anchor).id, 'floor');
  assert.deepEqual([await is(low(3)), await is(low(4)), await is(sits, {}, 800 - legs * me.s), await is(sits, {}, 799)], [true, false, true, false]);
}));

test('only from a surface: not from its feet under an edge, and not on a head', () => onWindow(async live => {
  const { me, runtime } = live, name = nameOf('ares', BENCH), { anchor } = me;
  runtime.setOwn('ares', { scenes: [BENCH] });
  const from = change => { me.anchor = { ...anchor, ...change }; me.askedFor = name; try { return !!playHere(me, name); } finally { me.anchor = anchor; me.askedFor = null; } };
  const like = kind => ({ ledge: { ...anchor.ledge, geom: anchor.ledge.geom, kind } });
  assert.deepEqual([from({}), from({ rest: 'sit' }), from({ rest: 'hang' }), from(like('top')), from(like('air'))], [true, true, false, false, false]);
}));

test('asked for it goes to the nearest place there is: all of it here, all of it on the floor, a way for its feet here, or that on the floor', async () => {
  // (Own: 300 to 700. The bench reaches from 20 to the left of its first place to 20 to the right of it, or so.)
  const wide = goes([{ ms: 400 }, { ms: 400, at: [40, 0] }, { ms: 400 }], 40), far = goes([{ ms: 400 }, { ms: 400, at: [170, 0] }, { ms: 400 }], 170), afar = goes([{ ms: 400 }, { ms: 400 }], 170);
  const cases = [
    ['it has room where it is', BENCH, 500, {}, 'own', x => x === 500],
    ['a bit to the side of where it is', goes([{ ms: 900 }], -14), 320, {}, 'own', x => x > 320 && x < 400],
    ['as near as that can be, with a way to go', wide, 690, {}, 'own', x => x < 690 - 40 * 3 + 60 && x > 440],
    ['no room for it up here, but on the floor', far, 500, {}, 'floor', x => x > 0 && x < 1200 - 170 * 3],
    ['no room for all of it anywhere, and its feet stay', afar, 500, { floor: { x1: 0, x2: 200, y: 790, z: 90 } }, 'own', x => x === 500],
    ['a way for its feet only on the floor', far, 500, { screen: 700 }, 'floor', x => x >= 0 && x <= 190.1],
  ];
  for (const [says, scene, x, { floor, screen }, on, ok] of cases) await onWindow(async live => {
    const { me } = live;
    if (screen) { live.screen.viewport = { ...live.screen.viewport, width: screen }; await live.step(2); }
    assert.ok(await live.begins(scene, 900), `${says}: it plays`);
    assert.deepEqual([baseOf(me.anchor).id.split(':')[0], me.anchor.rest], [on, 'stand'], says);
    const left = me.x - placeAt(selfIn(scene), 0).at[0] * me.s;
    assert.ok(ok(left), `${says}: at ${left}`);
  }, { scenes: [scene], x, windows: [width('own', 300, 700, 400)], ...(floor && { floor }) });
});

test('with no way for its feet anywhere it says that there is no room', () => onWindow(async live => {
  const { runtime } = live, name = nameOf('ares', BENCH);
  let answer = null;
  runtime.showMe.play('ares', name).then(is => { answer = is; });
  await live.until(() => answer, 300);
  assert.deepEqual([answer?.played, answer?.reason], [false, 'room']);
}, { scenes: [goes([{ ms: 400 }, { ms: 400, at: [500, 0] }])] }));

test('with one for which there is never room it lives the very same life as without', async () => {
  const lives = [];
  for (const scenes of [[], [goes([{ ms: 400 }, { ms: 400, at: [900, 0] }])]]) await onWindow(async live => {
    const { me } = live, seen = [];
    for (let i = 0; i < 6000; i++) {
      await live.step();
      const { x, y, s, jump, view, face, alpha, rot, anchor, sleeping, pose: { swap, patch, fly, ...pose } } = me;
      seen.push(JSON.stringify([x, y, s, jump, view, face, alpha, rot, anchor?.rest, anchor?.ledge.id, sleeping, pose]));
    }
    assert.equal(me.design.plays?.length ?? 0, scenes.length);
    lives.push(seen);
  }, { scenes, options: { alive: true, activity: 'lively' }, windows: [width('own', 300, 700, 400), width('other', 600, 1100, 600)] });
  const at = lives[0].findIndex((one, i) => one !== lives[1][i]);
  assert.equal(at, -1, `the first difference: ${lives[0][at]} and ${lives[1][at]}`);
  assert.ok(new Set(lives[0].map(one => JSON.parse(one).slice(0, 2).join())).size > 100, 'it does something meanwhile');
});

test('one that would be too much beside those that others play isn\'t chosen, by itself or for somebody who asks, until they are over', () => onWindow(async live => {
  const { me } = live, name = nameOf('ares', BENCH), plays = () => !!playHere(me, name), asked = () => { me.askedFor = name; try { return plays(); } finally { me.askedFor = null; } };
  // (Stand-ins, only for as long as it is asked.)
  const beside = (pixels, ask) => { const others = pixels.map(n => ({ around: { pixels: n } })); cast.push(...others); try { return ask(); } finally { cast.splice(-others.length, others.length); } };
  for (const ask of [plays, asked]) assert.deepEqual([[0], [0, 0, 0], [0, 0, 0, 0], [7e6], [8e6], [4e6, 3.9999e6]].map(pixels => beside(pixels, ask)), [true, true, false, true, false, false], ask.name);
  assert.ok(plays());
  await live.begins(BENCH);
  assert.ok(me.around.pixels > 400 * me.s ** 2 && me.around.pixels < 1e6, `${me.around.pixels}`);
}, { scenes: [BENCH] }));
