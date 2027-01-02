// Quiet fishing (engine/abilities/playerfishing.js): where the player skins do it, that it goes along with its window, and that nothing of it
// stays behind, whenever it ends: node --test tools/playerfishing.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStage, crooked, props, cast, ability, loadAbilities, env } from './lib/pretend-stage.mjs';
import { testDesign } from './skin/test-design.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const { placeFor } = await import('../engine/abilities/playerfishing.js');
const { initWorld } = await import('../engine/world.js');
const skins = Object.fromEntries(Object.keys(TEST_SKINS).map(key => [key, testDesign(key)]));
await loadAbilities(Object.fromEntries(Object.values(skins).map(d => [d.id, d])));
const S = 3, IDLE = ability('playerfishing'), WINDOW = { id: 'w', x1: 40, x2: 160, rise: 40, foot: 0 };
const things = me => [...props].filter(p => p.owner === me), rod = me => things(me).find(p => p.kind === 'fishing');

// A stage with one of them on it: at the right end of a window, at the left one, or on the floor.
const PLACES = { right: ['w', 150], left: ['w', 50], floor: ['floor', 220] };
function set(where = 'right', { skin = 'gardener', windows = [{ ...WINDOW }], ...more } = {}) {
  const stage = makeStage({ s: S, fps: 30, windows, ...more }), [on, x] = Array.isArray(where) ? where : PLACES[where];
  return { stage, me: stage.add(skins[skin], on, x) };
}
// Plays it; at `cut` ms what then happens to it. → { over: how long it took, wrong: what isn't as it was }
async function play({ stage, me }, { cut = Infinity, then, each, painted } = {}) {
  const t0 = stage.now(), now = () => stage.now() - t0;
  let over = null;
  try {
    stage.run(me, g => IDLE.idle(g));
    await stage.play(25000, () => {
      if (now() >= cut) { cut = Infinity; then(stage, me); }
      each?.(now());
      if (!me.busy && !me.held) over ??= now();
      return over !== null && now() > over + 400;
    }, painted);
    if (stage.errors.length) throw stage.errors[0];
    const { pose } = me;
    return { over, wrong: [...crooked(me), ...things(me).map(p => p.kind), ...['sit', 'variant', 'legTurns'].filter(k => pose[k] && !(k === 'sit' && me.anchor.rest === 'sit'))] };   // (who has come down on an edge may sit there)
  } finally { stage.done(); }
}

test('at the end of an edge the line hangs over it, and elsewhere there is a puddle', () => {
  for (const [where, over, dir] of [['right', true, 1], ['left', true, -1], [['w', 100], false], ['floor', false]]) {
    const { stage, me } = set(where), at = placeFor(me);
    assert.equal(at.way.level < 0, over, String(where));
    if (dir) assert.equal(at.dir, dir);
    assert.equal(IDLE.room(me), true);
    stage.done();
  }
  // A few steps from the end it goes there; further in it doesn't.
  for (const [x, over] of [[130, true], [122, false]]) { const { stage, me } = set(['w', x]), at = placeFor(me); assert.equal(at.way.level < 0, over, `from ${x}`); stage.done(); }
});

test('the line hangs over no window, over nothing that somebody needs, and not out of the screen', () => {
  const at = (where, windows, more) => { const { stage, me } = set(where, { windows, ...more }), place = placeFor(me); stage.done(); return place; };
  assert.ok(at('right', [{ ...WINDOW }]).way.level < 0);
  assert.ok(at('right', [{ ...WINDOW }, { id: 'b', x1: 163, x2: 240, rise: 44 }]).way.level > 0, 'another window beside it');
  assert.ok(at('right', [{ ...WINDOW }, { id: 'b', x1: 140, x2: 240, rise: 33 }]).way.level > 0, 'another window under it');
  assert.ok(at(['w', 290], [{ ...WINDOW, x1: 180, x2: 300 }]).way.level > 0, 'the end of the screen');
  assert.ok(at('right', [{ ...WINDOW, rise: 7 }]).way.level > 0, 'too near the floor');
  assert.ok(at('right', [{ ...WINDOW, sit: false }]).way.level > 0, 'an edge only for standing');
  assert.equal(at('right', [{ ...WINDOW, kind: 'text' }]), null, 'a line of text');
  assert.equal(at(['w', 50], [{ ...WINDOW, x2: 60, more: { room: 20 * S } }]), null, 'no room over it');
  assert.equal(at(['w', 50], [{ ...WINDOW, x2: 60 }, { id: 'b', x1: 64, x2: 120, rise: 44 }, { id: 'c', x1: 2, x2: 36, rise: 44 }]), null, 'a narrow ledge between two windows');
  // What a host says nobody may stay over, right under the line.
  const { stage, me } = set('right'), y = me.y + 5 * S, q = me.anchor.ledge.geom();
  initWorld({ snapshot: () => ({ viewport: { width: env.W, height: env.H }, floor: { y: env.H - 6 * S, x1: 0, x2: env.W }, surfaces: [{ id: 'w', ownerId: 'win:w', kind: 'edge', x1: q.x1, x2: q.x2, y: q.y }],
    occluders: [{ id: 'win:w', l: q.x1, r: q.x2, t: q.y, b: env.H - 6 * S, z: 1 }], busy: [{ x: q.x2 + 12 * S, y }] }) });
  assert.ok(placeFor(me).way.level > 0);
  stage.done();
});

test('nobody else stands where it puts its puddle', () => {
  const { stage, me } = set('floor');
  const side = placeFor(me).dir, other = stage.add(skins.keeper, 'floor', 220 + side * 21);
  assert.equal(placeFor(me).dir, -side);
  stage.add(skins.knight, 'floor', 220 - side * 21);
  assert.equal(placeFor(me), null);
  assert.ok(cast.includes(other));
  stage.done();
});

test('7 to 14 seconds, with a 1, a 2 and a 3 on the hook and the float in the water before and after', async () => {
  for (const where of Object.keys(PLACES)) for (const skin of Object.keys(skins)) {
    const one = set(where, { skin }), seen = [];
    const { over, wrong } = await play(one, { each() { const k = rod(one.me), now = !k ? '-' : k.hung === 0 && !k.catches ? 'lies' : k.catches || '.'; if (seen.at(-1) !== now) seen.push(now); } });
    assert.deepEqual(wrong, [], `${skin}, ${where}`);
    assert.ok(over > 7000 && over < 14300, `${skin}, ${where}: ${over} ms`);
    assert.equal(seen.join(''), '-.lies123lies.-', `${skin}, ${where}`);
  }
});

test('it stays close to it: nothing under the ground it stands on, nothing over its window but its own legs', async () => {
  for (const [where, size] of [['right', 3], ['left', 2], ['floor', 4]]) {
    const stage = makeStage({ s: size, fps: 30, windows: [{ ...WINDOW }] }), [on, x] = PLACES[where], me = stage.add(skins.courier, on, x), { way, dir } = placeFor(me), { x: x0, y: y0 } = me;
    const box = [0, 0, 0, 0];
    await play({ stage, me }, { painted(b) { box[0] = Math.min(box[0], (b[0] - x0) / size); box[1] = Math.min(box[1], (b[1] - y0) / size); box[2] = Math.max(box[2], (b[2] - x0) / size); box[3] = Math.max(box[3], (b[3] - y0) / size); } });
    const [out, back] = dir > 0 ? [box[2], -box[0]] : [-box[0], box[2]];
    assert.ok(out <= way.float + 9 && back <= 9, `${where}: ${out} out, ${back} back`);
    assert.ok(-box[1] <= 29, `${where}: ${-box[1]} up`);
    assert.ok(box[3] <= (way.level < 0 ? 9 : 0.01), `${where}: ${box[3]} down`);
  }
});

test('cut short at any moment nothing of it is left, whatever it does next', async () => {
  for (const where of Object.keys(PLACES)) for (let i = 1; i < 36; i++) {
    const { wrong } = await play(set(where, { seed: i }), { cut: i * 390, then(stage, me) {
      if (i % 2) stage.run(me, async () => {}); else { stage.pickUp(me); assert.deepEqual(things(me), []); me.y -= 9 * S; stage.letGo(me); }
    } });
    assert.deepEqual(wrong, [], `${where}, after ${i * 390} ms`);
  }
});

test('its window is moved: the float and the puddle stay where they are beside it', async () => {
  for (const where of ['right', 'left', ['w', 100]]) for (const at of [1800, 3500, 7600]) for (const by of [[220 / S, 0], [50 / S, 0], [0, 12]]) {
    const one = set(where), { stage, me } = one;
    let before = null, after = null;
    const where1 = () => { const k = rod(me), q = k.at(k.tip()), water = things(me).find(p => p.kind === 'pool'); return [q.x - me.x, q.y - me.y, ...(water ? [water.x - me.x, water.y - me.y] : [])].map(v => Math.round(v)); };
    const { over, wrong } = await play(one, { cut: at, then() { before = where1(); const [w] = stage.wins; w.x1 += by[0]; w.x2 += by[0]; w.rise += by[1]; }, each(ms) { if (before && !after && ms > at + 30) after = where1(); } });
    const far = Math.max(...before.map((v, i) => Math.abs(v - after[i])));
    assert.ok(far <= 2 * S, `${where} at ${at}, moved by ${by}: ${before} → ${after}`);
    assert.ok(over > 12000, 'it goes on');
    assert.deepEqual(wrong, []);
  }
});

test('no room any more: it ends, and it stands there as before', async () => {
  const narrower = ([w]) => { w.x2 -= 3; }, wider = ([w]) => { w.x2 += 30; }, beside = ([, b]) => { b.x1 = 162; b.x2 = 200; };
  for (const [where, change] of [['right', wider], ['right', beside], [['w', 140], beside], [['w', 129 - 9], ([w]) => { w.x2 = 132; w.x1 = 108; }]]) for (const at of [700, 3000, 8000]) {
    const one = set(where, { windows: [{ ...WINDOW }, { id: 'b', x1: 250, x2: 290, rise: 50 }] }), { stage } = one;
    const { over, wrong } = await play(one, { cut: at + (Array.isArray(where) ? 700 : 0), then: () => change(stage.wins) });
    assert.ok(over < at + 1000, `${where}: over at once (${over} ms)`);
    assert.deepEqual(wrong, []);
  }
  // A little narrower is still enough.
  const one = set('right'), { over } = await play(one, { cut: 3000, then: () => narrower(one.stage.wins) });
  assert.ok(over > 12000);
});

test('its window closes, or it gets another size: it stands somewhere, whole', async () => {
  for (const where of ['right', 'left', ['w', 100]]) for (const at of [300, 900, 3000, 6900, 9000, 13700]) {
    const gone = set(where);
    assert.deepEqual((await play(gone, { cut: at, then: stage => { stage.wins.length = 0; } })).wrong, [], `closed after ${at} ms`);
    const sized = set(where), { over, wrong } = await play(sized, { cut: at, then: (stage, me) => { me.s = 2; } });
    assert.deepEqual(wrong, [], `smaller after ${at} ms`);
    assert.ok(over < at + 200);
  }
});
