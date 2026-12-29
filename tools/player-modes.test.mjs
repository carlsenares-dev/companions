import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeStage, crooked, props, cast, ability, loadAbilities, env, FLOOR, hooks } from './lib/pretend-stage.mjs';
import { testDesign } from './skin/test-design.mjs';
import { setMode } from '../engine/modes.js';
import { admit, open, handOn } from '../engine/records.js';
import { ownWays } from '../engine/acts.js';
import { displays, flash, sound } from './lib/mode-watch.mjs';
import { travelTo } from '../engine/travel.js';

const skins = ['gardener', 'keeper'].map(testDesign);
await loadAbilities(skins);
const moves = ['bows', 'likeness', 'pockets', 'swap', 'cake', 'armor', 'bridge', 'save'];
const windows = [{ id: 'a', x1: 10, x2: 100, rise: 34 }, { id: 'b', x1: 120, x2: 175, rise: 34 }];

async function play(move, { mode = null, skin = 0, pair = ['swap', 'cake', 'bows'].includes(move), cut = Infinity, who = 0 } = {}) {
  const id = 'player' + move, stage = makeStage({ windows, seed: id, start: 3600000, s: 3, fps: 25 });
  const a = stage.add(skins[skin], 'a', move === 'bridge' || move === 'save' ? 91 : 42);
  const b = pair && stage.add(skins[1 - skin], 'a', move === 'cake' ? 80 : 71);
  const random = Math.random, hash = createHash('sha256');
  let draws = 0, frames = 0, joined = false, size, landed, stopped = false;
  const seen = new Set(), restore = displays(props, kind => seen.add(kind));
  const together = hooks.playWith;
  hooks.playWith = (me, others, script) => {
    const decision = admit(me, id, others);
    if (!decision) return false;
    const record = handOn([me, ...others], decision);
    return together(me, others, tokens => {
      joined = true;
      open(tokens, decision, record);
      return script(tokens);
    });
  };
  Math.random = () => { draws++; return random(); };
  setMode(mode, cast);
  try {
    stage.run(a, async g => {
      if (ability(id).travel) {
        const spot = move === 'bridge' ? { ledge: stage.ledge('b'), dx: 9 * a.s, rest: 'stand' } : { ledge: FLOOR, dx: 105 * a.s, rest: 'stand' };
        landed = await travelTo(spot, g, id, false, 'life');
        return;
      }
      const record = open([g], admit(a, id));
      await ability(id).idle(g);
      size = record.size;
    });
    const done = await stage.play(30000, () => {
      frames++;
      if (mode === 'ambient' && !stopped) {
        const [l, t, r, bottom] = env.ctx.bounds;
        assert.ok(bottom - t < 3 * 16 * a.s && r - l < 55 * a.s, id + ' stays close');
        if (b) assert.equal(b.jump, 0, 'friend stays grounded');
        if (move === 'bridge' && a.pose.legsTurn) seen.add('crouch');
        if (move === 'bridge' && a.pose.eyes === 'down') seen.add('down');
        if (move === 'armor' && a.over?.on?.size) seen.add('piece');
        if (move === 'bows' && a.shape.leg < a.shapes.normal.leg) seen.add('bow');
        if (frames === cut) { stopped = true; stage.leave(cast[who]); }
      }
      hash.update(JSON.stringify([draws, ...cast.map(o => [o.x, o.y, o.jump, o.rot, o.bob, o.view, o.pose.eyes, o.pose.legs, o.pose.armL, o.pose.armR]), [...props].map(p => p.kind)],
        (_, v) => typeof v === 'number' ? Math.round(v * 1000) : v));
      return cast.every(o => !o.busy);
    });
    assert.ok(done, id);
    assert.deepEqual(stage.errors, []);
    if (mode === 'ambient') {
      assert.equal(stopped, Number.isFinite(cut));
      assert.ok(frames < 500);
      assert.deepEqual([...seen].filter(k => flash(k) || sound(k)), []);
      if (!stopped) {
        assert.equal(joined, pair);
        if (ability(id).travel) assert.equal(landed, 'there');
        else assert.equal(size, 'small');
      }
      await stage.play(1200);
      assert.deepEqual([...props].map(p => p.kind), []);
      for (const o of cast) {
        assert.deepEqual(crooked(o), []);
        assert.ok(!o.over && !o.pose.grip && !o.moving);
      }
    }
    return { draws, frames, hash: hash.digest('hex').slice(0, 16), seen: [...seen] };
  } finally { restore(); setMode(null); stage.done(); }
}

const evidence = { bows: 'bow', likeness: 'likeness', pockets: 'pockets', swap: 'gift', cake: 'playercake', armor: 'piece', bridge: 'down', save: 'paddlingpool' };
for (const move of moves) {
  test(move + ' has the same frames and random draws without a mode as in Wild', async () => {
    const original = await play(move);
    assert.deepEqual(await play(move, { mode: 'wild' }), original);
  });
  test(move + ' stays small and clears up on either skin', async () => {
    for (const skin of [0, 1]) {
      const small = await play(move, { mode: 'ambient', skin });
      assert.ok(small.seen.includes(evidence[move]), small.seen.join(','));
      if (move === 'bridge') assert.ok(small.seen.includes('crouch'));
      assert.notEqual(small.hash, (await play(move, { mode: 'wild', skin })).hash);
      for (const fraction of [0.2, 0.5, 0.8]) {
        for (const who of ['bows', 'cake', 'swap'].includes(move) ? [0, 1] : [0]) {
          await play(move, { mode: 'ambient', skin, cut: Math.floor(small.frames * fraction), who });
        }
      }
    }
  });
}

for (const move of ['bows', 'cake']) test(move + ' alone in Ambient', async () => {
  for (const skin of [0, 1]) {
    const options = { mode: 'ambient', pair: false, skin };
    const small = await play(move, options);
    assert.ok(small.seen.includes(evidence[move]));
    for (const fraction of [0.25, 0.6]) await play(move, { ...options, cut: Math.floor(small.frames * fraction) });
  }
});

for (const mode of ['ambient', 'relaxed']) test(mode + ' has at least four small choices alone', () => {
  const stage = makeStage({ windows });
  try {
    setMode(mode, cast);
    const me = stage.add(skins[0], 'a', 50);
    const small = ownWays(me).filter(id => admit(me, id)?.size === 'small' && ability(id).size === 'small');
    assert.ok(small.length >= 4, small.join(','));
  } finally { setMode(null); stage.done(); }
});

// A way down from the window, far to the side or near: how it went.
async function wayDown(mode, dx, { asked = false, purpose = 'life' } = {}) {
  const stage = makeStage({ windows: [{ id: 'a', x1: 10, x2: 60, rise: 34 }], seed: 'down', start: 3600000, s: 3, fps: 25 }), seen = new Set();
  try {
    setMode(mode, cast);
    const me = stage.add(skins[0], 'a', 50);
    let landed, fastest = 0, x = me.x;
    stage.run(me, async g => {
      if (asked) open([g], admit(me, { id: 'far', asked }));
      landed = await travelTo({ ledge: FLOOR, dx: (50 + dx) * me.s, rest: 'stand' }, g, 'playersave', false, purpose);
    });
    assert.ok(await stage.play(60000, () => {
      fastest = Math.max(fastest, Math.abs(me.x - x) / me.s * 25);
      x = me.x;
      if (me.pose.legsTurn) seen.add('crouch');
      for (const p of props) seen.add(p.little ? 'little pool' : p.kind);
      return !me.busy;
    }));
    assert.deepEqual(stage.errors, []);
    return { landed, fastest, seen };
  } finally { setMode(null); stage.done(); }
}

test('a far way down in Relaxed is built over, not one long leap', async () => {
  const far = await wayDown('relaxed', 120, { purpose: 'leave' }), near = await wayDown('relaxed', 16);
  assert.equal(far.landed, 'there');
  assert.ok(far.seen.has('blocks'), [...far.seen].join(','));
  assert.ok(far.seen.has('crouch'), 'crosses crouched');
  assert.ok(far.fastest < 120, far.fastest + ' of its pixels a second');
  assert.ok(near.seen.has('little pool') || near.seen.has('paddlingpool'));
  assert.ok(!near.seen.has('blocks'));
});

test('a trip somebody asks for stays the lively one in a calm mode', async () => {
  const plain = await wayDown('ambient', 16), asked = await wayDown('ambient', 16, { asked: true }), lively = await wayDown('lively', 16);
  assert.deepEqual([...asked.seen].sort(), [...lively.seen].sort());
  assert.notDeepEqual([...asked.seen].sort(), [...plain.seen].sort());
});
