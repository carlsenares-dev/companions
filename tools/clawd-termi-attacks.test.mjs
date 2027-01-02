// Clawd's attacks (engine/abilities/todofight.js) and Termi's (typefight.js), each move by itself: it strikes whoever it is for, a bug,
// a glitch or another companion, near and far, from both sides, and leaves everything as it was, also when it's cut short.
//   node --test tools/clawd-termi-attacks.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';
import { ability, loadAbilities } from '../engine/abilities.js';
import { attackMoves, attackStyle, attacksOn } from '../engine/catalog.js';
import { attackOf, pestFight } from '../engine/acts.js';
import { attackOnce } from '../engine/fights.js';
import { applySettings } from '../engine/settings.js';
import { lookFor } from '../engine/skins.js';

const WHO = { clawd: ['tick', 'last', 'star'], terminal: ['spikes', 'enter', 'push'] };
const BOTH = Object.entries(WHO).flatMap(([id, moves]) => moves.map(move => [id, move]));
const WIDE = { surfaces: [{ id: 'w', kind: 'edge', x1: 60, x2: 1860, y: 620 }], width: 1920, height: 1080, size: 6 };
const SMALL = { surfaces: [{ id: 'w', kind: 'edge', x1: 20, x2: 740, y: 330 }], width: 760, height: 480, size: 3 };
await loadAbilities(designs);
const moveOf = (id, move) => ability(designs[id].moves.attack).moves.find(m => m.id === move).move;

// How somebody is when nothing goes on.
const rest = me => ({ rot: Math.round(me.rot * 100) / 100 + 0, jump: Math.round(me.jump) + 0, moving: !!me.moving, armL: me.pose.armL, armR: me.pose.armR, eyes: me.pose.eyes, legs: me.pose.legs, swap: me.pose.swap ?? null });
const RESTS = { rot: 0, jump: 0, moving: false, armL: 'side', armR: 'side', eyes: 'center', legs: 'stand', swap: null };
const nothingLeft = (world, id, says) => assert.deepEqual([...world.runtime.inspect.props].filter(p => p.owner === world.me(id)).map(p => p.kind), [], says);

// It strikes another companion once: each(S, me, foe, world) in every frame. Where both stand, and what else is so.
async function once(id, move, { foe = 'bit', at = [800, 1100], fate = 'hit', on = WIDE, skin = null, each = () => {} } = {}) {
  const world = await live([id, foe], { ...on, seed: `${id}:${move}:${fate}:${at}` });
  try {
    world.place(id, 'w', at[0]); world.place(foe, 'w', at[1]);
    const me = world.me(id), other = world.me(foe);
    if (skin) me.look = lookFor(me.design, skin);
    await world.play(200);
    let S = null, over = false, from = 0;
    const its = moveOf(id, move), { attack } = its, blows = [];
    its.attack = (g, mite) => { S = mite; from = world.now; its.attack = attack; return attack(g, mite); };
    world.runtime.commands.runPair(me, other, async (gA, gB) => { try { await attackOnce(gA, gB, { move, fate }); } finally { its.attack = attack; over = true; } });
    await world.until(() => {
      if (S) { if (S.connected && !blows.length) blows.push(world.now - from); each(S, me, other, world); }
      return over;
    }, 15000);
    const all = world.now - from;
    await world.play(400);
    const says = `${id}, ${move} on ${foe} ${at}, ${fate}`;
    assert.deepEqual(world.errors.map(String), [], says);
    for (const q of [me, other]) { assert.deepEqual(rest(q), RESTS, `${q.design.id}: ${says}`); assert.ok(q.anchor && q.s === me.s && q.alpha === 1, `${q.design.id}: ${says}`); }
    nothingLeft(world, id, says);
    return { S, first: blows[0], all, me, other, says };
  } finally { await world.close(); }
}

test('both have an attack of their own with three moves, and a style nobody else has', () => {
  for (const [id, moves] of Object.entries(WHO)) {
    const style = attackStyle(designs[id]);
    assert.notEqual(style, 'sword');
    assert.deepEqual(Object.keys(designs).filter(other => attackStyle(designs[other]) === style), [id]);
    assert.deepEqual(attackMoves(designs[id]).map(one => one.id), moves.map(move => `attack.${style}.${move}`));
  }
});

test('every move strikes another companion, from both sides, close by and further off', async () => {
  for (const [id, move] of BOTH) for (const at of [[800, 980], [1100, 900], [700, 1060]]) {
    const { S, first, all, says } = await once(id, move, { at });
    assert.ok(S.connected && !S.misses, says);
    assert.ok(first < 2600 && all < 6000, `${says}: first blow after ${first} ms, over after ${all}`);
  }
});

test('whoever gets out of its way isn’t struck', async () => {
  for (const [id, move] of BOTH) for (const at of [[800, 1000], [1100, 900]]) {
    const { S, says } = await once(id, move, { at, fate: 'out' });
    assert.ok(!S.connected && S.misses === 1, `${says}: ${S.connected}, ${S.misses}`);
  }
});

test('a small screen, its edges, somebody much larger or smaller, and every kind of color are fine, too', async () => {
  for (const [id, move] of BOTH) {
    for (const at of [[120, 260], [640, 500], [40, 180], [720, 600]]) {
      const seen = { top: Infinity, left: Infinity, right: -Infinity };
      const { S, says } = await once(id, move, { at, on: SMALL, each: (_, me) => {
        if (!me.bbox) return;
        seen.top = Math.min(seen.top, me.bbox.t); seen.left = Math.min(seen.left, me.bbox.l); seen.right = Math.max(seen.right, me.bbox.r);
      } });
      assert.ok(S.connected, says);
      assert.ok(seen.top > -12 && seen.left > -12 && seen.right < 772, `${says}: it leaves the screen, ${JSON.stringify(seen)}`);
    }
    for (const foe of ['cthulhu', 'snail', 'bee']) assert.ok((await once(id, move, { foe })).S.connected, `${id}, ${move} on ${foe}`);
    for (const skin of ['rainbow', 'gold', 'galaxy']) await once(id, move, { skin });
  }
});

test('a bug and a glitch are done with by every move, wherever they turn up', async () => {
  for (const [id, move] of BOTH) for (const type of ['bug', 'glitch']) for (const x of [250, 1000, 1700]) {
    const world = await live([id], { ...WIDE, seed: `${id}:${move}:${type}:${x}` }), says = `${id}, ${move} on a ${type} at ${x}`;
    try {
      world.place(id, 'w', x);
      await world.play(200);
      const me = world.me(id);
      let pest = null, over = false;
      world.runtime.commands.run(me, async g => { try { await pestFight(g, me.anchor, type, async (gA, mite) => { pest = mite; await moveOf(id, move).attack(gA, mite); }); } finally { over = true; } });
      await world.until(() => over, 20000);
      await world.play(300);
      assert.ok(pest && !pest.alive, says);
      assert.deepEqual(world.errors.map(String), [], says);
      assert.deepEqual(rest(me), RESTS, says);
      nothingLeft(world, id, says);
    } finally { await world.close(); }
  }
});

// Taken up by hand, given something else to do, or its window gone, at any moment: nothing of the attack stays behind.
test('cut short at any moment it leaves nothing behind, and the other one stands again', async () => {
  const HOW = {
    'taken up': async (world, me) => { const drop = world.pickUp(me.design.id); await world.play(200); drop(); },
    'something else': async (world, me) => { world.runtime.commands.run(me, async () => {}); },
    'the other one taken up': async (world, me, other) => { if (other.alpha < 0.5 || !other.bbox) return; const drop = world.pickUp(other.design.id); await world.play(200); drop(); },
    'the window closes': async world => { world.screen.surfaces = []; },
  };
  for (const [id, move] of BOTH) for (const [how, cut] of Object.entries(HOW)) for (let after = 150; after < 3000; after += how === 'something else' ? 190 : 430) {
    const world = await live([id, 'bit'], { ...WIDE, seed: `${id}:${move}:${how}:${after}` }), says = `${id}, ${move}, ${how} after ${after}`;
    try {
      world.place(id, 'w', 760); world.place('bit', 'w', 1000);
      await world.play(200);
      const me = world.me(id), other = world.me('bit');
      let over = false;
      world.runtime.commands.runPair(me, other, async (gA, gB) => { try { await attackOnce(gA, gB, { move }); } finally { over = true; } });
      await world.play(after);
      if (over) break;
      await cut(world, me, other);
      await world.until(() => me.idle && other.idle, 20000);
      await world.play(700);
      assert.deepEqual(world.errors.map(String), [], says);
      for (const q of [me, other]) { assert.deepEqual(rest(q), RESTS, `${q.design.id}: ${says}`); assert.ok(q.anchor && q.alpha === 1, `${q.design.id}: ${says}`); }
      nothingLeft(world, id, says);
    } finally { await world.close(); }
  }
});

test('a move somebody switched off stays off, and the others are used', async () => {
  for (const [id, moves] of Object.entries(WHO)) {
    const world = await live([id], WIDE);
    try {
      const me = world.me(id), style = attackStyle(me.design), its = ability(style), did = [], kept = its.moves.map(m => m.move.attack);
      its.moves.forEach((m, i) => { m.move.attack = async (g, mite) => { did.push(moves[i]); mite.alive = false; }; });
      try {
        applySettings(me, { does: { [`attack.${style}.${moves[1]}`]: false } });
        assert.deepEqual(attacksOn(me).map(one => one.id), [moves[0], moves[2]].map(move => `attack.${style}.${move}`));
        world.place(id, 'w', 900);
        for (let k = 0; k < 8; k++) {
          let over = false;
          world.runtime.commands.run(me, async g => { await attackOf(me)(g, { x: me.x + 60, y: me.y, s: me.s, alive: true }); over = true; });
          await world.until(() => over, 3000);
        }
        assert.equal(did.length, 8);
        assert.ok(!did.includes(moves[1]) && did.includes(moves[0]) && did.includes(moves[2]), did.join());
      } finally { its.moves.forEach((m, i) => { m.move.attack = kept[i]; }); }
    } finally { await world.close(); }
  }
});
