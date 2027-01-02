// How the player skins say hello (engine/abilities/playerbows.js) and what the others answer (helloback.js, and which way is whose: engine/crouches.js):
// node --test tools/playerbows.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { makeStage, crooked, props, cast, hooks, loadAbilities } from './lib/pretend-stage.mjs';
import { setMode } from '../engine/modes.js';
import { handPoint } from '../engine/companion.js';
import { GREETS, bowToYou, contest } from '../engine/abilities/playerbows.js';
import { answerOf, crouches } from '../engine/crouches.js';
import { along } from '../engine/abilities/weapons.js';
import { pointing } from '../engine/abilities/playersewing.js';
import { testDesign } from './skin/test-design.mjs';

const folder = new URL('../companions/', import.meta.url);
const designs = Object.fromEntries(readdirSync(folder).filter(id => !id.includes('.')).map(id => [id, JSON.parse(readFileSync(new URL(`${id}/design.json`, folder)))]));
const skins = ['gardener', 'keeper'].map(testDesign);
await loadAbilities([...skins, ...Object.values(designs)]);
const WAYS = Object.keys(GREETS);

// The greeting of a skin and `friend`, watched frame by frame: each(me, other, stage).
async function greet(friend, { how, back, seed = 1, s = 3, mode = null, ground = { x1: 20, x2: 200, rise: 50 }, each = () => {}, at = Infinity, cut } = {}) {
  const stage = makeStage({ seed, s, fps: 60, w: 240, windows: [{ id: 'w', ...ground }] }), t0 = stage.now();
  try {
    const me = stage.add(skins[0], 'w', 90), other = friend && stage.add(friend, 'w', 112);
    setMode(mode, cast);
    if (other) assert.ok(hooks.playWith(me, [other], gs => contest(gs, how, back))); else stage.run(me, g => bowToYou(g, how));
    const over = await stage.play(20000, () => {
      if (cut && stage.now() - t0 > at) { cut(stage, me, other); cut = null; }
      each(me, other, stage);
      return cast.every(o => !o.busy && !o.held);
    });
    assert.ok(over, 'it ends');
    if (stage.errors.length) throw stage.errors[0];
    assert.deepEqual([...props].map(p => p.kind).filter(kind => ['weapon', 'glow'].includes(kind)), [], 'nothing left behind');   // (what it falls into may still be there)
    for (const o of cast) if (o.anchor?.rest === 'stand') assert.deepEqual(crooked(o), [], `${o.design.id} stands straight`);
    return { ms: stage.now() - t0, me, other };
  } finally { setMode(null); stage.done(); }
}

test('a crouch always takes the same time, one after the other, and no two greetings are alike', () => {
  for (const how of WAYS) for (const long of [true, false]) {
    const seen = new Set();
    for (let k = 0; k < 60; k++) {
      const list = GREETS[how](long), of = kind => list.filter(q => q.kind === kind);
      assert.deepEqual([...new Set(of('crouch').map(q => q.ms))], [230], how);
      for (const kind of ['crouch', 'block', 'swing']) of(kind).forEach((q, i, all) => assert.ok(!i || q.at >= all[i - 1].at + all[i - 1].ms, `${how}: one ${kind} after the other`));
      assert.equal(list[0].at, 0); assert.equal(list[0].kind, 'crouch');
      if (how !== 'crouch') assert.ok(of(how).length, `${how}: its sword is used`);
      if (how === 'block') for (const b of of('block')) assert.ok(of('crouch').every(c => c.at >= b.at + b.ms || c.at + c.ms <= b.at), 'the sword is up while it stands');
      seen.add(list.map(q => `${q.kind}${Math.round(q.at)}`).join());
    }
    assert.ok(seen.size > (long ? 50 : 10), `${how}: ${seen.size} of 60 differ`);
  }
});

test('whoever has a way of its own to answer is one of the companions, and the gods never crouch', () => {
  for (const id of ['ares', 'athena', 'poseidon', 'zeus', 'hades', 'artemis', 'hermes', 'apollo', 'aphrodite', 'persephone', 'anubis', 'bastet', 'cupid']) assert.ok(!crouches(designs[id]), id);
  for (const id of ['clawd', 'bit', 'fox', 'cat', 'tux', 'lag']) assert.ok(crouches(designs[id]), id);
  assert.equal(answerOf({ id: 'somebody-made', body: {} }), 'crouch');
  assert.equal(answerOf({ id: 'somebody-made', body: { bob: [1, 900] } }), 'dip');
  const text = readFileSync(new URL('../engine/crouches.js', import.meta.url), 'utf8'), named = [...text.slice(text.indexOf('const WAYS'), text.indexOf('const BY')).matchAll(/'([a-z-]+)'/g)].map(m => m[1]);
  assert.ok(named.length > 30); assert.equal(new Set(named).size, named.length, 'each once');
  assert.deepEqual(named.filter(id => !designs[id]), []);
});

test('everybody answers in its own way: who doesn\'t crouch is never pressed flat, and all of them do something', async () => {
  for (const mode of [null, 'ambient']) for (const [id, design] of Object.entries(designs)) {
    let flat = false, does = false;
    await greet(design, { how: 'crouch', mode, seed: id, each(me, o) {
      if (me.view !== 'front' || o.view !== 'front') return;    // (walking up to each other they turn)
      const { bh, leg } = o.shapes.normal, low = o.shape.bh + o.shape.leg < bh + leg - 1;
      flat ||= low;
      does ||= low || Math.abs(o.rot) > 0.05 || o.jump > 2 * o.s || Math.abs(o.bob) >= o.s || typeof o.pose.armL === 'number' || typeof o.pose.armR === 'number' || o.pose.eyes === 'closed';
    } });
    assert.equal(flat && !crouches(design), false, `${id} was pressed flat`);
    assert.ok(does, `${id} does nothing`);
  }
});

test('its sword never reaches the friend it greets, nor deep into the ground', async () => {
  for (const id of ['bit', 'byte', 'cat', 'zeus', 'camelia', 'clawd']) for (const how of ['block', 'swing']) for (const seed of [1, 2]) {
    let seen = 0;
    await greet(designs[id], { how, seed, each(me, o) {
      const sword = [...props].find(p => p.kind === 'weapon' && p.owner === me);
      if (!sword || sword.size < 0.95) return;
      assert.equal(me.view, 'front', 'its face is seen');
      const tip = along(me, handPoint(me, 'R'), pointing(me, sword.tilt), 12), side = Math.sign(o.x - me.x);
      seen++;
      assert.ok(side * (o.x - tip.x) > (o.shapes.normal.bw / 2 - 0.5) * o.s, `${id}, ${how}: ${side * (o.x - tip.x) / o.s} from its middle`);
      assert.ok(tip.y < me.y + 1.5 * me.s, `${id}, ${how}: its tip ${(tip.y - me.y) / me.s} under the ground`);
    } });
    assert.ok(seen > 60, `${id}, ${how}: ${seen}`);
  }
});

test('it crouches straight down with its face to you, no wider than it is, and its window carries it along', async () => {
  let low = 0, from = null;
  await greet(designs.bit, { how: 'crouch', each(me, o, stage) {
    if (me.shape.bh + me.shape.leg > me.shapes.normal.bh + me.shapes.normal.leg - 3 || me.view !== 'front') return;
    const win = stage.wins[0], along = me.x / me.s - win.x1;
    from ??= along; low++;
    assert.ok(Math.abs(along - from) < 1, `${along} instead of ${from}`);
    assert.equal(me.rot, 0); assert.equal(me.shape.bw, me.shapes.normal.bw);
    win.x1 += 0.3; win.x2 += 0.3;
  } });
  assert.ok(low > 20, `${low}`);
});

test('cut short at any moment nothing is left behind, each way, both with a sword', async () => {
  const drop = who => (stage, me, other) => { const o = who ? other : me; stage.pickUp(o); setImmediate(() => stage.letGo(o)); };
  for (const how of WAYS) for (const at of [300, 900, 1500, 2300, 3100, 4200, 5300]) for (const cut of [drop(0), drop(1), (stage, me, other) => stage.leave(other), stage => { stage.wins.length = 0; }])
    await greet(skins[1], { how, back: 'swing', seed: at, at, cut });
});

test('a sword that is only half out is gone with the greeting, before another picture is drawn', async () => {
  for (const friend of [null, skins[1]]) {
    const stage = makeStage({ seed: 1, s: 3, fps: 60, windows: [{ id: 'w', x1: 20, x2: 200, rise: 50 }] });
    try {
      const me = stage.add(skins[0], 'w', 90), other = friend && stage.add(friend, 'w', 112), swords = () => [...props].filter(p => p.kind === 'weapon').length;
      let over = false;
      const ends = job => job.catch(() => {}).then(() => { over = true; });
      if (other) hooks.playWith(me, [other], gs => ends(contest(gs, 'block', 'swing'))); else stage.run(me, g => ends(bowToYou(g, 'block')));
      await stage.play(4000, () => swords() && [...props].some(p => p.kind === 'weapon' && p.size > 0.4 && p.size < 0.9));
      assert.equal(swords(), 1);
      const drawing = [...props].find(p => p.kind === 'weapon'); drawing.drawFront = () => {};      // (it would take itself away as it is drawn)
      for (const o of cast) o.gen++;
      await stage.play(100, () => over);
      assert.ok(over); assert.equal(swords(), 0, friend ? 'with a friend' : 'alone');
    } finally { stage.done(); }
  }
});

test('it is over when the two no longer stand as they met', async () => {
  let moved = 0;
  const { ms } = await greet(skins[1], { how: 'swing', back: 'block', each(me, o, stage) {
    const swords = [...props].filter(p => p.kind === 'weapon');
    if (!moved && swords.length === 2) { o.anchor.dx -= 14 * o.s; moved = stage.now(); }              // (a host put them closer together)
    else if (moved && stage.now() - moved > 60) assert.equal(swords.length, 0, 'their swords are away');
  } });
  assert.ok(moved && ms < 9000);
});

test('on a short window it keeps its sword away or stays by itself', async () => {
  for (const x2 of [112, 118, 124, 130]) await greet(designs.bit, { how: 'swing', ground: { x1: 84, x2: x2 + 6, rise: 50 }, each(me) { assert.ok(me.x >= 84 * me.s && me.x <= (x2 + 6) * me.s); } });
});

test('alone each way ends by itself', async () => { for (const how of [...WAYS, 'knock', undefined]) for (const mode of [null, 'ambient']) assert.ok((await greet(null, { how, mode, seed: how })).ms < 9000, how); });

test('alone it never tilts and never stays down longer than one crouch, whichever way it picks', async () => {
  let crouched = 0;
  for (let seed = 1; seed <= 40; seed++) {
    let since = null;
    await greet(null, { seed, each(me, _, stage) {
      assert.equal(me.rot, 0, `seed ${seed}: it leans`);
      const { bh, leg } = me.shapes.normal, low = me.shape.bh + me.shape.leg < bh + leg - 1;
      if (!low) since = null;
      else if (since === null) { since = stage.now(); crouched++; }
      else assert.ok(stage.now() - since < 230, `seed ${seed}: down for ${stage.now() - since} ms`);
    } });
  }
  assert.ok(crouched > 200, `${crouched}`);
});
