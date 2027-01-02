// Clawd's attacks (engine/abilities/todofight.js) and Termi's (typefight.js), each move by itself: it strikes whoever it is for, a bug,
// a glitch or another companion, near and far, from both sides, and leaves everything as it was, also when it's cut short.
//   node --test tools/clawd-termi-attacks.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';
import { BoundsContext } from './lib/bounds-canvas.mjs';
import { overlap } from './fights/squares.mjs';
import { env } from '../engine/core.js';
import { spanOf } from '../engine/companion.js';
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

// ---------- where everybody is, and what is drawn where ----------
// The window the next ones happen on, and where the two start on it.
const DESK = { surfaces: [{ id: 'w', kind: 'edge', x1: 20, x2: 740, y: 330 }], width: 760, height: 480, size: 5 };
// Every rectangle that is painted where (after turning and cutting), as [left, top, right, bottom].
class EachPainted extends BoundsContext {
  paint([l, t, r, b]) {
    const [L, T, R, B] = this.clipBox, box = [Math.max(l, L), Math.max(t, T), Math.min(r, R), Math.min(b, B)];
    if (this.globalAlpha > 0.05 && box[0] < box[2] && box[1] < box[3]) this.all.push(box);
  }
  // (All of a picture counts, whatever is in it.)
  drawImage(image, ...to) { const [x, y, w = image.width, h = image.height] = to.length > 4 ? to.slice(4) : to; this.paint(this.box(x, y, w, h)); }
}
function painted(props, now) {
  const ctx = new EachPainted({}), { ctx: kept } = env;
  ctx.all = [];
  env.ctx = ctx;
  try { for (const p of props) for (const draws of ['draw', 'drawFront']) { const n = ctx.all.length; ctx.save(); p[draws]?.(now); ctx.restore(); for (const box of ctx.all.slice(n)) box.kind = p.kind; } } finally { env.ctx = kept; }
  return ctx.all;
}
const within = ([l, t, r, b], q) => Math.min(Math.min(r, q.r) - Math.max(l, q.l), Math.min(b, q.b) - Math.max(t, q.t));
const wideOf = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
// How much air there is between two as they stand there, with all they have at their sides (0 or more: they don't touch).
const airOf = (a, b) => Math.abs(a.x - b.x) - wideOf(a) - wideOf(b);
const stands = (a, b, world, says) => {
  assert.ok(airOf(a, b) >= 0, `${says}: they stand ${Math.round(-airOf(a, b))} px inside each other, at ${Math.round(a.x)} and ${Math.round(b.x)}`);
  assert.equal(overlap(a, b, world.now).n, 0, says);
};

test('over, cut short or with the window gone, nobody is left standing inside the other', async () => {
  const CUTS = {
    'nothing': async () => {},
    'something else': async (world, me) => { world.runtime.commands.run(me, async () => {}); },
    'something else for the other one': async (world, me, other) => { world.runtime.commands.run(other, async () => {}); },
    'the window closes': async world => { world.screen.surfaces = []; },
  };
  for (const [id, move] of BOTH) for (const at of [[270, 410], [410, 270], [590, 690]]) for (const [how, cut] of Object.entries(CUTS)) for (const wait of how === 'nothing' ? [0] : [0, 48, 200, 420]) {
    const world = await live([id, 'bit'], { ...DESK, seed: `${id}:${move}:${how}:${at}:${wait}` }), says = `${id}, ${move} at ${at}, ${how} ${wait} ms after it struck`;
    try {
      world.place(id, 'w', at[0]); world.place('bit', 'w', at[1]);
      await world.play(200);
      const me = world.me(id), other = world.me('bit'), its = moveOf(id, move), { attack } = its;
      let S = null, over = false;
      its.attack = (g, mite) => { S = mite; its.attack = attack; return attack(g, mite); };
      world.runtime.commands.runPair(me, other, async (gA, gB) => { try { await attackOnce(gA, gB, { move }); } finally { its.attack = attack; over = true; } });
      await world.until(() => S?.connected || over, 8000);
      await world.play(wait);
      await cut(world, me, other);
      await world.until(() => over && me.idle && other.idle && me.anchor && other.anchor, 20000);
      await world.play(600);
      stands(me, other, world, says);
      assert.deepEqual(world.errors.map(String), [], says);
    } finally { await world.close(); }
  }
});

test('a duel broken off right after a blow leaves each of them a place of its own', async () => {
  for (const [id, seed, move, later] of [['clawd', 'natural:7', 'last', 0], ['clawd', 'natural:2', 'tick', 48]]) for (const how of ['something else', 'the window closes']) {
    const world = await live([id, 'bit'], { ...DESK, seed }), says = `${seed}, ${move}, ${how}`, its = moveOf(id, move), { attack } = its;
    try {
      world.place(id, 'w', 270); world.place('bit', 'w', 410);
      await world.play(200);
      const me = world.me(id), other = world.me('bit');
      let S = null;
      its.attack = (g, mite) => { S = mite; return attack(g, mite); };
      world.runtime.showMe.play(id, 'fight.duel', { with: 'bit' });
      await world.until(() => S?.connected, 40000);
      assert.ok(S?.connected, says);
      await world.play(later);
      if (how === 'something else') world.runtime.commands.run(me, async () => {});
      else world.screen.surfaces = [];
      await world.play(3000);
      stands(me, other, world, says);
      assert.deepEqual(world.errors.map(String), [], says);
    } finally { its.attack = attack; await world.close(); }
  }
});

test('broken off while the other one is getting out of its way, it comes down beside them, not on top of them', async () => {
  const wrong = []; let n = 0;
  for (const [id, move] of BOTH) for (const way of ['over', 'up', 'back']) for (const how of ['something else', 'something else for the other one', 'the window closes']) for (const high of [30, 60]) {
    const who = way === 'up' ? 'bee' : 'bit', world = await live([id, who], { ...WIDE, seed: `${id}:${move}:${way}:${how}:${high}` }), says = `${id}, ${move}, ${way}, ${how}, ${high} px up`, its = moveOf(id, move), { attack } = its;
    try {
      world.place(id, 'w', 900); world.place(who, 'w', 1040);
      await world.play(200);
      const me = world.me(id), other = world.me(who);
      let S = null, over = false, top = 0;
      its.attack = (g, mite) => { S = mite; its.attack = attack; return attack(g, mite); };
      world.runtime.commands.runPair(me, other, async (gA, gB) => { try { await attackOnce(gA, gB, { move, fate: 'out', way }); } finally { its.attack = attack; over = true; } });
      // (On its way down again, so that it is over the one who strikes, if it ever is.)
      await world.until(() => over || (S && (top = Math.max(top, other.jump)) > other.jump && other.jump < high && other.jump > 4), 8000);
      if (over) continue;
      n++;
      if (how === 'the window closes') world.screen.surfaces = [];
      else world.runtime.commands.run(how === 'something else' ? me : other, async () => {});
      await world.until(() => over && me.idle && other.idle && me.anchor && other.anchor, 20000);
      await world.play(300);
      const deep = overlap(me, other, world.now).n;
      if (deep || airOf(me, other) < 0) wrong.push(`${says}: ${Math.round(-airOf(me, other))} px, ${deep} squares, at ${Math.round(me.x)} and ${Math.round(other.x)}`);
      assert.deepEqual(world.errors.map(String), [], says);
    } finally { its.attack = attack; await world.close(); }
  }
  assert.ok(n >= 60, `${n} broken off`);
  assert.deepEqual(wrong, []);
});

test('what misses comes down clear of whoever got out of its way, and is smaller than what hits', async () => {
  // (One that flies goes up. What only leads up to it, the steps and the line of text, isn't what strikes.)
  const LEADS = new Set(['todoStairs', 'commandLine']);
  const wrong = [];
  for (const [id, move] of BOTH) for (const at of [[270, 410], [410, 270]]) {
    const large = {};
    for (const way of [null, 'back', 'over', 'under', 'up']) {
      const who = way === 'up' ? 'bee' : 'bit', world = await live([id, who], { ...DESK, seed: `${id}:${move}:${way}:${at}` }), says = `${id}, ${move} at ${at}, ${way ?? 'hit'}`, its = moveOf(id, move), { attack } = its;
      try {
        world.place(id, 'w', at[0]); world.place(who, 'w', at[1]);
        await world.play(200);
        const me = world.me(id), other = world.me(who);
        let S = null, over = false, since = null, deepest = 0, worst = 0;
        its.attack = (g, mite) => { S = mite; its.attack = attack; return attack(g, mite); };
        world.runtime.commands.runPair(me, other, async (gA, gB) => { try { await attackOnce(gA, gB, { move, fate: way ? 'out' : 'hit', way }); } finally { its.attack = attack; over = true; } });
        await world.until(() => {
          if (since === null && (S?.connected || S?.missed)) since = world.now;
          if (since !== null && world.now - since < 160 && other.bbox) {
            const all = painted([...world.runtime.inspect.props].filter(p => p.owner === me && !LEADS.has(p.kind)), world.now);
            large[way] = Math.max(large[way] ?? 0, ...all.map(([l, t, r, b]) => (r - l) * (b - t)));
            if (way) for (const box of all) {
              const over = within(box, other.bbox);
              if (over > deepest) { deepest = over; worst = `${box.kind} ${Math.round(world.now - since)}`; }
            }
          }
          return over;
        }, 12000);
        assert.ok(way ? S.missed && !S.connected : S.connected, says);
        await world.play(500);
        stands(me, other, world, says);
        if (deepest > 2) wrong.push(`${says}: ${Math.round(deepest)} px over the one it missed, ${worst} ms after`);
        if (way && large[way] > 0.75 * large[null]) wrong.push(`${says}: ${Math.round(large[way])} of ${Math.round(large[null])} square pixels`);
      } finally { await world.close(); }
    }
  }
  assert.deepEqual(wrong, []);
});

test('the letters only hit whoever they get to, and that is one blow', async () => {
  for (const [away, wanted] of [[null, 1], [570, 0]]) {
    const world = await live(['terminal', 'bit'], { ...DESK, seed: 'natural:7' }), its = moveOf('terminal', 'push'), { attack } = its, says = away ? `it has gone to ${away}` : 'it stands there';
    try {
      world.place('terminal', 'w', 270); world.place('bit', 'w', 410);
      await world.play(200);
      const me = world.me('terminal'), other = world.me('bit');
      let S = null, hits = null, from = 0, held = false;
      its.attack = (g, mite) => { S = mite; from = world.now; its.attack = attack; return attack(g, mite); };
      world.runtime.commands.runPair(me, other, async (gA, gB) => { try { hits = await attackOnce(gA, gB, { move: 'push' }); } finally { its.attack = attack; hits ??= -1; } });
      await world.until(() => S && world.now - from >= 640, 5000);
      if (away) other.anchor = { ...other.anchor, dx: away - 20 };
      await world.until(() => { held ||= S.mode === 'held'; return hits !== null; }, 12000);
      assert.equal(hits, wanted, says);
      assert.equal(held, !!wanted, says);
    } finally { its.attack = attack; await world.close(); }
  }
});

test('in a duel a move costs the other what it says, once', async () => {
  for (const [id, move] of BOTH) {
    const world = await live([id, 'bit'], { ...DESK, seed: `${id}:${move}:once` });
    try {
      world.place(id, 'w', 270); world.place('bit', 'w', 410);
      await world.play(200);
      let hits = null;
      world.runtime.commands.runPair(world.me(id), world.me('bit'), async (gA, gB) => { hits = await attackOnce(gA, gB, { move }); });
      await world.until(() => hits !== null, 12000);
      assert.equal(hits, 1, `${id}, ${move}`);
    } finally { await world.close(); }
  }
});

test('on a window close to the top of the screen all of both stays on it', async () => {
  const high = { surfaces: [{ id: 'w', kind: 'edge', x1: 20, x2: 740, y: 108 }], width: 760, height: 480, size: 5 };
  for (const [id, move] of BOTH) for (const foe of ['snail', 'bit']) for (const at of [[590, 695], [300, 180]]) {
    const top = { me: Infinity, other: Infinity }, { S, says } = await once(id, move, { foe, at, on: high, each: (_, me, other) => {
      if (me.bbox) top.me = Math.min(top.me, me.bbox.t);
      if (other.bbox) top.other = Math.min(top.other, other.bbox.t);
    } });
    assert.ok(S.connected, says);
    assert.ok(top.me >= 0 && top.other >= -5, `${says}: up to ${Math.round(top.me)} and ${Math.round(top.other)}`);
  }
});
