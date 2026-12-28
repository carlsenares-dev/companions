// The weapons of the player skins (engine/abilities/playerfight.js and the files it names): what one brings along to a duel, which of them
// may begin from where, and each of them hitting and missing, wherever the two stand, also cut short at any moment. In the real runtime.
//   node --test tools/skins-weapons.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { duelOn } = await import('../engine/duel.js'), { loadAbilities, ability } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js');
const { env } = await import('../engine/core.js'), { spanOf } = await import('../engine/companion.js'), { baseOf } = await import('../engine/travel.js');
const { attackOnce, plains } = await import('../engine/fights.js'), { attackMoves, attacksOn, can } = await import('../engine/catalog.js');
const { applySettings, settingsOf } = await import('../engine/settings.js'), { pressed } = await import('../ui/menu/pages/moves-list.js');
const { MOVES } = await import('../engine/abilities/playerfight.js'), { RISE } = await import('../engine/abilities/playermace.js');
const [gardener, keeper, knight] = ['gardener', 'keeper', 'knight'].map(testDesign);
for (const design of [gardener, keeper, knight]) designs[design.id] = design;
await loadAbilities(designs);

const WEAPONS = MOVES.filter(m => m.later).map(m => m.id), id = move => `attack.playerfight.${move}`, off = (...moves) => Object.fromEntries(moves.map(move => [id(move), false]));
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const BIG = { width: 1920, height: 1080, size: 6, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1700, y: 620 }] };
const HIGH = { width: 1920, height: 1080, size: 6, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1700, y: 270 }] };   // (close under the top of the screen, as most windows are)
const SMALL = { width: 760, height: 480, size: 3, surfaces: [{ id: 'window', kind: 'edge', x1: 90, x2: 660, y: 300 }] };
const desk = (some, seed, screen = BIG) => live(some, { ...screen, seed, options: { gatherings: 'never' } });

// ---------- what it brings along ----------
const kitOf = (me, sway) => ability('playerfight').kit(me, { sway, moves: [] }), names = kit => kit.moves.map(m => m.id);

test('what it brings along: box and sword and two weapons, the same for the same duel, and seldom the same in the next', async () => {
  const world = await desk([gardener.id], 'kit'), me = world.me(gardener.id), found = new Map();
  try {
    for (let k = 0; k < 600; k++) {
      const sway = k * 0.0123, one = names(kitOf(me, sway));
      assert.deepEqual(one, names(kitOf(me, sway)));
      assert.deepEqual([one.slice(0, 2), one.length, new Set(one).size], [['box', 'sword'], 4, 4]);
      const [a, b] = one.slice(2).sort(); found.set(`${a} ${b}`, (found.get(`${a} ${b}`) ?? 0) + 1);
    }
    assert.equal(found.size, 6, JSON.stringify([...found]));
    assert.ok([...found.values()].every(n => n > 60 && n < 145), JSON.stringify([...found]));
  } finally { await world.close(); }
});

test('right under the top of the screen, with no room to heave it up, it takes the mace only with nothing else to take', async () => {
  const world = await desk([gardener.id], 'sky', { ...BIG, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1700, y: 240 }] }), me = world.me(gardener.id);
  try {
    const kits = () => new Set(Array.from({ length: 80 }, (_, k) => names(kitOf(me, k * 0.071)).slice(2).join()));
    world.place(gardener.id, 'window', 900); await world.play(100);
    assert.deepEqual([...kits()].filter(kit => kit.includes('mace')), []);
    applySettings(me, { does: off('bow', 'rod', 'blocks') });
    assert.deepEqual([...kits()], ['mace']);
    applySettings(me, {});
    world.place(gardener.id, 'floor', 900); await world.play(100);
    assert.ok([...kits()].some(kit => kit.includes('mace')));
  } finally { await world.close(); }
});

test('it brings along only what is switched on: of one weapon that one, of none box and sword, and with everything off nothing', async () => {
  const world = await desk([gardener.id], 'switches'), me = world.me(gardener.id);
  try {
    const kits = does => { applySettings(me, { does }); return new Set(Array.from({ length: 80 }, (_, k) => names(kitOf(me, k * 0.071)).join())); };
    assert.deepEqual([...kits(off('bow', 'rod', 'blocks'))], ['box,sword,mace']);
    assert.deepEqual([...kits(off(...WEAPONS))], ['box,sword']);
    assert.deepEqual([...kits({ ...off('box', ...WEAPONS), [id('rod')]: true })], ['sword,rod']);
    assert.deepEqual([...kits(off('box', 'sword', ...WEAPONS))], ['']);
  } finally { await world.close(); }
});

test('with everything switched off it fights with plain blows, and never with one of those', async () => {
  for (const seed of ['p1', 'p2', 'p3']) {
    const world = await desk([gardener.id, 'bit'], seed);
    try {
      const me = world.me(gardener.id), foe = world.me('bit'), did = new Set();
      applySettings(me, { does: off('box', 'sword', ...WEAPONS) });
      world.place(gardener.id, 'floor', 500); world.place('bit', 'floor', 900);
      await world.play(200);
      world.runtime.commands.startDuel(me, foe);
      const plain = plains(me, false).map(m => m.id);
      let D = null;
      await world.until(() => { D ??= duelOn(); const S = D?.f.get(me).attack; if (S?.id) did.add(S.id); return D && !duelOn(); }, 120000);
      assert.ok(did.size > 1 && [...did].every(one => plain.includes(one) || one === 'push'), [...did].join());
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('whoever chose among box and sword before keeps that: the weapons are off until they are switched on', async () => {
  const world = await desk([gardener.id], 'before'), me = world.me(gardener.id), on = () => attacksOn(me).map(one => one.move.id);
  const press = (move, how) => { const does = { ...me.chosen.does }; for (const [key, v] of Object.entries(pressed(me, { id: id(move) }, how))) { if (v === null) delete does[key]; else does[key] = v; } applySettings(me, { ...settingsOf(me), does }); };
  try {
    assert.deepEqual(on(), ['box', 'sword', ...WEAPONS]);
    applySettings(me, { does: off('box') });
    assert.deepEqual(on(), ['sword']);
    press('mace', true);
    assert.deepEqual(on(), ['sword', 'mace']);
    applySettings(me, settingsOf(me));
    assert.deepEqual(on(), ['sword', 'mace'], 'saved and read again');
    // One that switches one off now, with the weapons there, loses nothing else.
    applySettings(me, {});
    press('box', false);
    assert.deepEqual(on(), ['sword', ...WEAPONS]);
    press('bow', false); press('box', true);
    assert.deepEqual(on(), ['box', 'sword', 'mace', 'rod', 'blocks']);
    // Nor does the last one that is on change what the others say.
    applySettings(me, { does: { ...off('sword', ...WEAPONS), [id('box')]: false } });
    assert.equal(attackMoves(me.design).some(one => can(me, one.id)), false);
  } finally { await world.close(); }
});

// ---------- each of them ----------
// One of them, on somebody so far off (pixels at screen size), and how that goes. at: [surface, x, surface of the other, side]; each(now): in every frame.
async function once(world, a, b, move, { fate = 'hit', far, at = ['window', 0.4, 'window', 1], way = null, each = null }) {
  const [A, B] = [a, b].map(world.me), { width } = world.screen, [on, x, over, side] = at;
  world.place(a, on, x * width); world.place(b, over, x * width + side * (wide(A) + wide(B) + far * env.S));
  await world.play(150);
  const q = { A, B, hits: null, over: false, S: null };
  const stop = world.runtime.on('drawn', now => { if (!q.over) each?.(q, now); });
  world.runtime.commands.runPair(A, B, async (gA, gB) => { try { q.hits = await attackOnce(gA, gB, { move, fate, way, after: 500 }); } finally { q.over = true; } });
  await world.until(() => q.over, 15000);
  stop?.();
  await world.play(1800);
  return q;
}
const clean = (world, says) => {
  assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), [], says);
  for (const me of world.runtime.inspect.cast) {
    assert.ok(me.anchor || me.moving, `${says}: ${me.design.id} is on something`);
    if (me.anchor && !me.moving) assert.deepEqual([Math.abs(me.rot) < 0.01, me.jump, me.alpha], [true, 0, 1], `${says}: ${me.design.id} is left as it was`);
  }
  assert.deepEqual([...props].filter(p => ['weapon', 'needle', 'cushion', 'blocks', 'block'].includes(p.kind)).map(p => p.kind), [], `${says}: nothing of it is left`);
};
const FAR = { mace: 14, bow: 60, rod: 34, blocks: 14 };

for (const move of WEAPONS) test(`${move}: it hits and it misses, to both sides, on a window, on the floor, at the edge and on a small screen`, async () => {
  for (const [name, screen, at] of [['on a window', BIG, ['window', 0.4, 'window', 1]], ['to the left', BIG, ['window', 0.6, 'window', -1]], ['on the floor', BIG, ['floor', 0.5, 'floor', 1]],
    ['at the edge', BIG, ['window', 0.8, 'window', 1]], ['with its back to the edge', BIG, ['window', 0.165, 'window', 1]], ['on a small screen', SMALL, ['window', 0.4, 'window', 1]], ['close under the top', HIGH, ['window', 0.4, 'window', 1]], ['on its floor', SMALL, ['floor', 0.6, 'floor', -1]]]) {
    const world = await desk([gardener.id, 'clawd'], `${move}:${name}`, screen), { odds } = RISE;
    try {
      const most = (screen.width - at[1] * screen.width) / screen.size;
      for (const fate of ['hit', 'out']) {
        RISE.odds = [0, 0];
        let stuck = null, up = Infinity;
        const q = await once(world, gardener.id, 'clawd', move, { fate, each: ({ A, B }) => { up = Math.min(up, A.y - A.jump); const it = [...props].find(p => p.kind === 'weapon' && p.stuck)?.stuck; if (it) stuck = Math.min(stuck ?? Infinity, Math.abs(it.x - B.x) / B.s - B.shape.bw / 2); }, far: Math.min(FAR[move], at[3] > 0 && name === 'at the edge' ? 8 : most), at }), says = `${move}, ${name}, ${fate}`;
        // (With its back to the end of the window the other one may have nowhere to go.)
        assert.ok(fate === 'hit' ? q.hits === 1 : q.hits === 0 || (name === 'at the edge' && q.hits === 1), `${says}: ${q.hits}`);
        // (The mace sticks in the ground beside the other one, not on top of it.)
        if (move === 'mace' && q.hits === 0) assert.ok(stuck > 5, `${says}: ${stuck}`);
        // (Where there is little sky it goes right out of the top of the screen with it, and else it never does: nothing of it is cut off up there.)
        if (move === 'mace') assert.ok(name === 'close under the top' ? up < -9 * q.A.s : up > (q.A.shapes.normal.bh + q.A.shapes.normal.leg) * q.A.s, `${says}: ${up}`);
        clean(world, says);
        assert.equal(q.A.anchor && baseOf(q.A.anchor).id, at[0] === 'floor' ? baseOf(q.B.anchor).id : 'window', `${says}: it is still on the same thing`);
      }
    } finally { RISE.odds = odds; await world.close(); }
  }
});

test('the mace: from a window onto one that stands on the floor, and the first landing costs that one two', async () => {
  const screen = { ...BIG, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 900, y: 1060 - 90 * 6 }] }, world = await desk([gardener.id, 'clawd'], 'down', screen), { odds } = RISE;
  try {
    RISE.odds = [0, 0];
    const left = [], q = await once(world, gardener.id, 'clawd', 'mace', { far: 4, at: ['window', 0.44, 'floor', 1], each: ({ B }) => { const f = duelOn()?.f?.get(B); if (f && f.hp !== left.at(-1)) left.push(f.hp); } });
    assert.equal(q.hits, 1);
    assert.deepEqual(left, [9, 7]);
    clean(world, 'from a window');
    assert.equal(baseOf(q.A.anchor).id, baseOf(q.B.anchor).id, 'it comes down beside it');
  } finally { RISE.odds = odds; await world.close(); }
});

test('the mace: a landing that hits throws it up again, three landings at the most, and each hits less often than the one before', async () => {
  const world = await desk([gardener.id, 'clawd'], 'rises'), { odds } = RISE;
  try {
    RISE.odds = [1, 1];
    for (let k = 0; k < 4; k++) assert.equal((await once(world, gardener.id, 'clawd', 'mace', { far: 14 })).hits, 3);
    RISE.odds = odds;
    const n = [0, 0, 0, 0];
    let landings = 0;
    while (landings < 2000) { const { hits } = await once(world, gardener.id, 'clawd', 'mace', { far: 14 }); n[hits]++; landings += Math.min(3, hits + 1); }
    const [, one, two, three] = n, all = one + two + three, second = (two + three) / all, third = three / (two + three);
    console.log(`the mace, ${landings} landings: after one that hit the second did ${(100 * second).toFixed(1)} times of 100, after that the third ${(100 * third).toFixed(1)}`);
    assert.equal(n[0], 0);
    assert.ok(Math.abs(second - odds[0]) < 0.05 && Math.abs(third - odds[1]) < 0.07, `${n}`);
    clean(world, 'after all of them');
  } finally { RISE.odds = odds; await world.close(); }
});

test('a cushion held up in time takes the whole blow: a needle, a hook, a shove, somebody that comes down on it', async () => {
  const world = await desk([gardener.id, keeper.id, 'clawd'], 'blocks');
  try {
    for (const [by, move, far] of [[gardener.id, 'bow', 60], [gardener.id, 'rod', 34], [gardener.id, 'mace', 14], [gardener.id, 'blocks', 14], ['clawd', 'charge', 24], ['clawd', 'jump', 14], ['clawd', 'shove', 8]]) {
      let most = 0;
      const q = await once(world, by, keeper.id, move, { fate: 'out', way: 'block', far, each: ({ B }) => { most = Math.max(most, [...props].filter(p => p.kind === 'blocks').length); } });
      assert.equal(q.hits, 0, `${by}'s ${move}`);
      assert.ok(most > 0, `${by}'s ${move}: there is a cushion`);
      const { A, B } = q, air = (Math.abs(A.x - B.x) - (A.shape.bw * A.s + B.shape.bw * B.s) / 2) / env.S;
      assert.ok(air > 0, `${by}'s ${move}: it stops there and isn't inside the other one, ${air}`);
      clean(world, `${by}'s ${move}, stopped`);
    }
  } finally { await world.close(); }
});

// ---------- cut short ----------
for (const [move, screen, where] of [...WEAPONS.map(move => [move, BIG, '']), ['mace', HIGH, ' close under the top of the screen']]) test(`${move}${where}: picked up at any moment, either of them, nothing is left in a hand or in the air`, async () => {
  const world = await desk([gardener.id, 'clawd', keeper.id], `cut:${move}${where}`, screen), { odds } = RISE;
  try {
    RISE.odds = [1, 1];
    for (let k = 0; k < 30; k++) {
      const [A, B] = [gardener.id, k % 3 === 2 ? keeper.id : 'clawd'], who = k % 2 ? A : B, fate = k % 3 ? 'out' : 'hit', other = [keeper.id, 'clawd'].find(one => one !== B);
      world.place(A, 'window', 700); world.place(other, 'floor', 1500);
      world.place(B, 'window', 700 + wide(world.me(A)) + wide(world.me(B)) + FAR[move] * env.S);
      await world.play(150);
      world.runtime.commands.runPair(world.me(A), world.me(B), async (gA, gB) => { await attackOnce(gA, gB, { move, fate, way: B === keeper.id && fate === 'out' ? 'block' : null, after: 300 }); });
      await world.play(120 + k * (move === 'mace' ? 130 : 85));
      let drop;
      try { drop = world.pickUp(who); } catch { continue; }                 // (off the screen just then)
      await world.play(250);
      const says = `${move}, ${fate}, ${who} picked up at ${120 + k * 85}`;
      assert.deepEqual([...props].filter(p => p.kind === 'weapon').length, 0, `${says}: nothing in a hand`);
      drop();
      await world.play(6000);
      clean(world, says);
    }
  } finally { RISE.odds = odds; await world.close(); }
});

test('the bow: with the one it hit picked up, what stuck in it is gone and doesn\'t go along in the hand', async () => {
  const world = await desk([gardener.id, 'clawd'], 'needle'), needle = () => [...props].find(p => p.kind === 'needle');
  try {
    world.place(gardener.id, 'window', 700); world.place('clawd', 'window', 1150);
    await world.play(150);
    world.runtime.commands.runPair(world.me(gardener.id), world.me('clawd'), async (gA, gB) => { await attackOnce(gA, gB, { move: 'bow', fate: 'hit', after: 900 }); });
    await world.until(() => needle()?.on, 4000);
    await world.play(60);
    const q = needle(), { x, y } = q, B = world.me('clawd'), from = { x: B.x, y: B.y - B.jump }, drop = world.pickUp('clawd');
    await world.until(() => B.held, 1000);      // (it's in the hand once what it did has come to its end)
    await world.play(60);
    const far = Math.hypot(B.x - from.x, B.y - B.jump - from.y);
    assert.ok(far > 15, `in the hand it has moved by ${far}`);
    assert.ok(Math.hypot(q.x - x, q.y - y) < 5, `and what stuck in it by ${q.x - x}, ${q.y - y}`);
    assert.equal(needle(), undefined);
    drop();
    await world.play(5000);
    clean(world, 'the needle');
  } finally { await world.close(); }
});

test('the bow: a shot cut short while the needle is still on its way takes it along by itself', async () => {
  const world = await desk([gardener.id, 'clawd'], 'on its way'), needle = () => [...props].find(p => p.kind === 'needle');
  try {
    world.place(gardener.id, 'window', 700); world.place('clawd', 'window', 1150);
    await world.play(150);
    const me = world.me(gardener.id);
    world.runtime.commands.runPair(me, world.me('clawd'), async (gA, gB) => { await attackOnce(gA, gB, { move: 'bow', fate: 'hit', after: 900 }); });
    await world.until(() => needle() && !needle().on, 4000);
    me.gen++;                                   // (its run is over, and nobody clears up behind it)
    await world.play(40);
    assert.equal(needle(), undefined);
    world.pickUp(gardener.id)();
    await world.play(5000);
    clean(world, 'the shot cut short');
  } finally { await world.close(); }
});

// ---------- in a duel ----------
test('in whole duels every weapon is seen, never two attacks of one at once, and all of it is over with the duel', async () => {
  const seen = new Map(), longest = [];
  for (let k = 0; k < 14; k++) {
    const b = ['bit', keeper.id, 'duck', 'artemis'][k % 4], world = await desk([gardener.id, b], `duel:${k}`, k % 5 === 4 ? SMALL : BIG);
    try {
      const pair = [gardener.id, b].map(world.me), { width } = world.screen;
      world.place(gardener.id, k % 3 ? 'window' : 'floor', width * 0.3); world.place(b, 'window', width * 0.7);
      await world.play(200);
      world.runtime.commands.startDuel(...pair);
      let D = null;
      const t = await world.until(() => { D ??= duelOn(); const S = D?.f.get(pair[0]).attack; if (S?.id) seen.set(S.id, (seen.get(S.id) ?? new Set()).add(S)); return D && !duelOn(); }, 120000);
      longest.push(t);
      await world.play(3000);
      clean(world, `gardener and ${b}, ${k}`);
    } finally { await world.close(); }
  }
  console.log(`seen: ${[...seen].map(([what, all]) => `${what} ${all.size}`).join(', ')}; the longest ${(Math.max(...longest) / 1000).toFixed(0)} s`);
  for (const move of WEAPONS) assert.ok(seen.has(move), `${move}: ${[...seen.keys()]}`);
});

// ---------- Show me ----------
test('Show me plays each weapon with somebody, also one that is switched off', async () => {
  const world = await desk([gardener.id, 'clawd'], 'shown'), me = world.me(gardener.id);
  try {
    applySettings(me, { does: off(...WEAPONS) });
    world.place(gardener.id, 'window', 600); world.place('clawd', 'window', 1400);
    await world.play(200);
    for (const move of WEAPONS) {
      const key = id(move), entry = world.runtime.showMe.list(gardener.id).find(one => one.key === key);
      assert.equal(entry?.partner, true, key);
      assert.ok(world.runtime.showMe.partners(gardener.id, key).includes('clawd'), key);
      let answer = null, weapon = false;
      world.runtime.showMe.play(gardener.id, key, { with: 'clawd' }).then(a => { answer = a; });
      await world.until(() => { weapon ||= [...props].some(p => p.owner === me && (p.kind === 'weapon' || move === 'blocks')); return answer; }, 40000);
      assert.deepEqual([answer.played, weapon], [true, true], `${key}: ${JSON.stringify(answer)}`);
      await world.play(1500);
      clean(world, key);
    }
  } finally { await world.close(); }
});

test('Show me goes down to the floor with a weapon that needs more sky than there is over the window they stand on', async () => {
  const world = await desk([gardener.id, 'clawd'], 'shown under the top', HIGH), me = world.me(gardener.id);
  try {
    world.place(gardener.id, 'window', 600); world.place('clawd', 'window', 1400);
    await world.play(200);
    for (const [move, on] of [['mace', 'window'], ['blocks', 'floor']]) {
      let answer = null, at = null;
      world.runtime.showMe.play(gardener.id, id(move), { with: 'clawd' }).then(a => { answer = a; });
      await world.until(() => { if (duelOn()?.f.get(me).attack && me.anchor) at ??= baseOf(me.anchor).id; return answer; }, 40000);
      assert.deepEqual([answer.played, at], [true, on], `${move}: ${JSON.stringify(answer)}`);
      await world.play(1500);
    }
    clean(world, 'shown under the top');
  } finally { await world.close(); }
});
