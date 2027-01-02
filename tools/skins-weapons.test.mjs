// The weapons of the player skins (engine/abilities/playerfight.js and the files it names): what one brings along to a duel, which of them
// may begin from where, and each of them hitting and missing, wherever the two stand, also cut short at any moment. In the real runtime.
//   node --test tools/skins-weapons.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { duelOn } = await import('../engine/duel.js'), { loadAbilities, ability } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js');
const { env, tick } = await import('../engine/core.js'), { spanOf } = await import('../engine/companion.js'), { baseOf } = await import('../engine/travel.js');
const { attackOnce, plains, rangeOf } = await import('../engine/fights.js'), { attackMoves, attacksOn, can } = await import('../engine/catalog.js'), { attackOf } = await import('../engine/acts.js');
const { applySettings, settingsOf } = await import('../engine/settings.js'), { pressed } = await import('../ui/menu/pages/moves-list.js');
const { MOVES, DRAWN: BEDS } = await import('../engine/abilities/playerfight.js'), { RISE } = await import('../engine/abilities/playermace.js'), { DRAWN } = await import('../engine/abilities/playerextras.js');
const { default: box } = await import('../engine/abilities/playerbox.js'), { default: sword } = await import('../engine/abilities/swing.js');
const [gardener, keeper, knight] = ['gardener', 'keeper', 'knight'].map(testDesign);
for (const design of [gardener, keeper, knight]) designs[design.id] = design;
await loadAbilities(designs);
BEDS.beds = false;             // (their duel with two beds has a test of its own: skins-bedfight.test.mjs)

const WEAPONS = MOVES.filter(m => m.later).map(m => m.id), id = move => `attack.playerfight.${move}`, off = (...moves) => Object.fromEntries(moves.map(move => [id(move), false]));
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const BIG = { width: 1920, height: 1080, size: 6, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1700, y: 620 }] };
const HIGH = { width: 1920, height: 1080, size: 6, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1700, y: 270 }] };   // (close under the top of the screen, as most windows are)
const SMALL = { width: 760, height: 480, size: 3, surfaces: [{ id: 'window', kind: 'edge', x1: 90, x2: 660, y: 300 }] };
// Two windows, the second one so much lower (pixels at screen size).
const two = lower => ({ ...BIG, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 900, y: 620 }, { id: 'other', kind: 'edge', x1: 1000, x2: 1700, y: 620 + lower * 6 }] });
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

test('at a pest it goes only with what is switched on: with the box off with the sword, again and again', async () => {
  const world = await desk([gardener.id], 'pest'), me = world.me(gardener.id), real = [box.attack, sword.attack], did = [];
  box.attack = async () => { did.push('box'); }; sword.attack = async () => { did.push('sword'); };
  try {
    const goes = async does => { applySettings(me, { does }); did.length = 0; me.lastMove = null; for (let k = 0; k < 12; k++) await attackOf(me)({ me }, { x: me.x + 60 }); return did.join(' '); };
    assert.equal(await goes({ ...off('box', 'mace', 'rod', 'blocks'), [id('bow')]: true }), Array(12).fill('sword').join(' '));
    assert.equal(await goes({ ...off('sword', 'mace', 'bow'), [id('rod')]: true, [id('blocks')]: true }), Array(12).fill('box').join(' '));
    assert.equal(await goes(off('box', ...WEAPONS)), Array(12).fill('sword').join(' '));
    const all = (await goes({})).split(' ');
    assert.ok(all.length === 12 && all.every((one, k) => ['box', 'sword'].includes(one) && one !== all[k - 1]), all.join());
  } finally { [box.attack, sword.attack] = real; await world.close(); }
});

test('between two windows just as high only the mace and the bow begin, and the mace comes down over there', async () => {
  const world = await desk([gardener.id, 'clawd'], 'just as high', two(0)), { odds } = RISE;
  try {
    RISE.odds = [0, 0];
    const me = world.me(gardener.id), foe = world.me('clawd'), kit = kitOf(me, 1), fits = () => MOVES.filter(m => kit.fits(m, foe, 20)).map(m => m.id);
    world.place(gardener.id, 'window', 500); world.place('clawd', 'window', 800); await world.play(100);
    assert.deepEqual(fits(), ['box', 'sword', ...WEAPONS]);
    world.place(gardener.id, 'window', 840); world.place('clawd', 'other', 1060); await world.play(100);
    assert.deepEqual(fits(), ['mace', 'bow']);
    const q = await once(world, gardener.id, 'clawd', 'mace', { far: 14, at: ['window', 0.44, 'other', 1] });
    assert.deepEqual([q.hits, baseOf(q.A.anchor).id, baseOf(q.B.anchor).id], [1, 'other', 'other']);
    clean(world, 'over to the other window');
  } finally { RISE.odds = odds; await world.close(); }
});

// The first thing it does in a duel in which every roll comes out as `roll` once it has begun, with those moves switched on and the other
// one never beginning anything.
async function begins(seed, roll, moves, screen, x1, x2) {
  const world = await desk([gardener.id, keeper.id], seed, screen), real = Math.random;
  DRAWN.id = null;                              // (with nothing else along: tools/skins-extras.test.mjs)
  try {
    const me = world.me(gardener.id), foe = world.me(keeper.id);
    applySettings(me, { does: Object.fromEntries(MOVES.map(m => [id(m.id), moves.includes(m.id)])) });
    applySettings(foe, { does: off('box', 'sword', ...WEAPONS) });
    world.place(gardener.id, 'window', x1); world.place(keeper.id, screen.surfaces.at(-1).id, x2);
    await world.play(200);
    world.runtime.commands.startDuel(me, foe);
    await world.until(() => duelOn(), 20000);
    const D = duelOn(), f = D.f.get(me);
    Math.random = () => roll;
    await world.until(() => { D.f.get(foe).next = Infinity; return f.attack || f.doing === 'clash'; }, 30000);
    return { move: f.attack?.id ?? 'clash', fate: f.attack?.fate, apart: Math.abs(me.y - foe.y) > 4 * env.S };
  } finally { Math.random = real; DRAWN.id = undefined; await world.close(); }
}

test('two that stand on windows of different height never clash: it shoots', async () => {
  const did = [];
  for (let k = 0; k < 8; k++) did.push(await begins(`levels:${k}`, 0.05, ['bow'], two(40), 800, 1150));
  const from = did.filter(q => q.apart);
  assert.ok(from.length > 2, JSON.stringify(did));
  assert.deepEqual([...new Set(from.map(q => q.move))], ['bow']);
});

test('the mace hits six times of ten, whoever it is for', async () => {
  for (const [roll, fate] of [[0.59, 'hit'], [0.61, 'out']]) assert.deepEqual(await begins('six of ten', roll, ['mace'], BIG, 700, 1000), { move: 'mace', fate, apart: false });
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

test('the mace: at the end of a narrow window, with nowhere to go for the other one, the second landing can miss as well, beside it', async () => {
  const [x1, x2] = [700, 1120], world = await desk([gardener.id, 'clawd'], 'narrow', { ...BIG, surfaces: [{ id: 'window', kind: 'edge', x1, x2, y: 620 }] }), { odds } = RISE;
  try {
    RISE.odds = [0, 0];
    const room = wide(world.me(gardener.id)) + 2 * wide(world.me('clawd')) + 14 * env.S;
    for (const [x, side] of [[x2 - room, 1], [x1 + room, -1]]) {
      let stuck = null;
      const q = await once(world, gardener.id, 'clawd', 'mace', { far: 14, at: ['window', x / BIG.width, 'window', side], each: ({ B }) => { const it = [...props].find(p => p.kind === 'weapon' && p.stuck)?.stuck; if (it) stuck = Math.min(stuck ?? Infinity, Math.abs(it.x - B.x) / B.s - B.shape.bw / 2); } });
      assert.equal(q.hits, 1);
      assert.ok(stuck > 5, `${stuck}`);
      clean(world, `at the end, ${side}`);
    }
  } finally { RISE.odds = odds; await world.close(); }
});

test('the mace: somebody that is down to its last stand is hit once and no more, as nothing would cost it anything', async () => {
  const world = await desk([gardener.id, 'clawd'], 'last stand'), { odds } = RISE;
  try {
    RISE.odds = [1, 1];
    let D = null;
    const q = await once(world, gardener.id, 'clawd', 'mace', { far: 14, each: ({ A, B }) => { if (D || !duelOn()) return; D = duelOn(); Object.assign(D.f.get(B), { hp: 1, stands: true }); D.f.get(A).hp = 1; } });
    assert.deepEqual([q.hits, D.f.get(q.B).hp], [1, 1]);
    clean(world, 'its last stand');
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
    while (landings < 2000) {
      const down = new Set(), { hits } = await once(world, gardener.id, 'clawd', 'mace', { far: 14, each: ({ A }) => { const S = duelOn()?.f.get(A).attack; if (S) down.add(S); } });
      assert.equal(down.size, Math.min(3, hits + 1), 'every one that hits is followed by another one, up to the third');
      n[hits]++; landings += down.size;
    }
    const [, one, two, three] = n, all = one + two + three, second = (two + three) / all, third = three / (two + three);
    console.log(`the mace, ${landings} landings: after one that hit the second did ${(100 * second).toFixed(1)} times of 100, after that the third ${(100 * third).toFixed(1)}`);
    assert.equal(n[0], 0);
    assert.ok(Math.abs(second - 0.4) < 0.05 && Math.abs(third - 0.25) < 0.07, `${n}`);
    clean(world, 'after all of them');
  } finally { RISE.odds = odds; await world.close(); }
});

test('a cushion held up in time takes the whole blow: a needle, a hook, a shove, somebody that comes down on it', async () => {
  const world = await desk([gardener.id, keeper.id, 'clawd'], 'blocks');
  try {
    for (const [by, move, far] of [[gardener.id, 'bow', 60], [gardener.id, 'rod', 34], [gardener.id, 'mace', 14], [gardener.id, 'blocks', 14], ['clawd', 'charge', 24], ['clawd', 'jump', 14], ['clawd', 'shove', 8]]) {
      let most = 0, before = null, arms = null, holds = false;
      const q = await once(world, by, keeper.id, move, { fate: 'out', way: 'block', far, each: ({ B }) => { most = Math.max(most, [...props].filter(p => p.kind === 'blocks').length); const now = [B.pose.armL, B.pose.armR], up = !!duelOn()?.f.get(B).dodging; before ??= now; if (holds && !up) arms ??= now; holds ||= up; } });
      assert.equal(q.hits, 0, `${by}'s ${move}`);
      assert.ok(most > 0, `${by}'s ${move}: there is a cushion`);
      assert.deepEqual(arms, before, `${by}'s ${move}: its arms are down again as soon as that is over`);
      const { A, B } = q, air = (Math.abs(A.x - B.x) - (A.shape.bw * A.s + B.shape.bw * B.s) / 2) / env.S;
      assert.ok(air > 0, `${by}'s ${move}: it stops there and isn't inside the other one, ${air}`);
      clean(world, `${by}'s ${move}, stopped`);
    }
  } finally { await world.close(); }
});

// ---------- cut short ----------
for (const [move, screen, where] of [...WEAPONS.map(move => [move, BIG, '']), ['mace', HIGH, ' close under the top of the screen']]) test(`${move}${where}: picked up at any moment, either of them, nothing is left in a hand or in the air`, async () => {
  const world = await desk([gardener.id, 'clawd', keeper.id], `cut:${move}${where}`, screen), { odds } = RISE, after = new Set();
  try {
    RISE.odds = [1, 1];
    for (let k = 0; k < 30; k++) {
      const [A, B] = [gardener.id, k % 3 === 2 ? keeper.id : 'clawd'], who = k % 2 ? A : B, fate = k % 3 ? 'out' : 'hit', other = [keeper.id, 'clawd'].find(one => one !== B);
      world.place(A, 'window', 700); world.place(other, 'floor', 1500);
      world.place(B, 'window', 700 + wide(world.me(A)) + wide(world.me(B)) + FAR[move] * env.S);
      await world.play(150);
      world.runtime.commands.runPair(world.me(A), world.me(B), async (gA, gB) => { await attackOnce(gA, gB, { move, fate, way: B === keeper.id && fate === 'out' ? 'block' : null, after: 300 }); });
      // (Up to the end of the last landing.)
      const ms = 120 + k * (move !== 'mace' ? 85 : fate === 'hit' ? 215 : 110), says = `${move}, ${fate}, ${who} picked up at ${ms}`;
      await world.play(ms);
      let drop = null;
      for (let n = 0; !drop && n < 80; n++) try { if (fate === 'hit') after.add(duelOn()?.hits); drop = world.pickUp(who); } catch { await world.frame(); }   // (off the screen just then: as soon as it is back)
      await world.until(() => [A, B].some(one => world.me(one).held), 1000);
      await world.play(50);
      assert.deepEqual([...props].filter(p => p.kind === 'weapon').length, 0, `${says}: nothing in a hand`);
      drop();
      await world.play(6000);
      clean(world, says);
    }
    if (move === 'mace') assert.ok([0, 1, 2].every(n => after.has(n)), `cut short before every landing: ${[...after]}`);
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
    await world.until(() => B.held && B.rotAround === 'top', 1000);      // (it's in the hand once what it did has come to its end)
    await world.play(60);
    const far = Math.hypot(B.x - from.x, B.y - B.jump - from.y);
    assert.ok(far > 15, `in the hand it has moved by ${far}`);
    assert.ok(Math.hypot(q.x - x, q.y - y) < 5, `and what stuck in it by ${q.x - x}, ${q.y - y}`);
    assert.ok(!needle());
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
    assert.ok(!needle());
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
      let D = null, was = null;
      const t = await world.until(() => {
        D ??= duelOn();
        const [S, T] = pair.map(me => D?.f.get(me).attack);
        if (S?.id) seen.set(S.id, (seen.get(S.id) ?? new Set()).add(S));
        // (Its next one begins when the last one is over, unless that is the same mace coming down once more.)
        if (S && was && S !== was) assert.ok(was.done || S.first === (was.first ?? was), `${b}, ${k}: ${was.id} still goes on and ${S.id} begins`);
        if (S) was = S;
        // (Up close nobody begins anything while the other one is at it, but for one that has just gone past.)
        if (S && T && pair.every(me => rangeOf(me) === 'near')) assert.ok(S.missed || T.missed, `${b}, ${k}: ${S.id} and ${T.id} at the same time`);
        return D && !duelOn();
      }, 120000);
      longest.push(t);
      await world.play(3000);
      clean(world, `gardener and ${b}, ${k}`);
    } finally { await world.close(); }
  }
  console.log(`seen: ${[...seen].map(([what, all]) => `${what} ${all.size}`).join(', ')}; the longest ${(Math.max(...longest) / 1000).toFixed(0)} s`);
  for (const move of WEAPONS) assert.ok(seen.has(move), `${move}: ${[...seen.keys()]}`);
  assert.ok(Math.max(...longest) < 38000, `the longest ${Math.max(...longest)} ms`);
});

// ---------- Show me ----------
test('Show me knows with whom a weapon can be shown before anything was listed', async () => {
  const world = await desk([gardener.id, 'clawd'], 'asked at once'), { showMe } = world.runtime;
  try {
    for (const move of WEAPONS) {
      assert.ok(showMe.partners(gardener.id, id(move)).includes('clawd'), move);
      assert.equal(showMe.partner(gardener.id, id(move)), 'clawd', move);
    }
    assert.deepEqual(showMe.partners('clawd', id('bow')), [], 'somebody without such a weapon shows it to nobody');
  } finally { await world.close(); }
});

test('Show me leaves a duel of two others alone, and calls one of its own two off properly before it shows a weapon', async () => {
  const pair = ['persephone', 'zeus'];
  for (const [name, big, other] of [['others', false, 'bit'], ['others', true, 'bit'], ['one of the two', false, 'zeus'], ['one of the two', true, 'zeus'], ['the other of the two', true, 'persephone']]) {
    const world = await live([...pair, gardener.id, 'bit'], { ...BIG, seed: `shown meanwhile:${big}`, surfaces: [], options: { gatherings: 'never' } }), fighters = pair.map(world.me);
    try {
      for (const [who, x] of [['persephone', 560], ['zeus', 800], [gardener.id, 1250], ['bit', 1500]]) world.place(who, 'floor', x);
      await world.play(400);
      world.runtime.commands.startDuel(...fighters);
      await world.until(() => Number.isFinite(duelOn()?.endAt), 8000);
      const D = duelOn(), says = `${name}, ${big ? 'in a big attack' : 'in the plain part'}`;
      if (big) {
        D.gods.tries = false; D.f.get(fighters[0]).hp = 4; D.f.get(fighters[1]).hp = 2; D.endAt = world.now;
        await world.until(() => D.ultra?.on, 20000);
      }
      await world.play(1200);
      assert.ok(D.live() && !D.result, says);
      let answer = null, meanwhile = 0;
      const old = name !== 'others', shown = new Set();
      world.runtime.showMe.play(gardener.id, id('bow'), { with: other }).then(a => { answer = a; });
      await world.until(() => {
        const now = duelOn();
        if (now && now !== D && now.live()) { shown.add(now); if (D.live()) meanwhile++; }
        return answer;
      }, 60000);
      assert.deepEqual([answer, shown.size > 0, meanwhile], old ? [{ played: true, reason: null }, true, 0] : [{ played: false, reason: 'partner' }, false, 0], says);
      assert.equal(D.live(), !old, says);
      await world.until(() => D.result && world.runtime.inspect.cast.every(me => me.idle), 60000);
      if (old) assert.deepEqual([D.result.off, D.result.winner?.design.id], [true, undefined], says);
      else assert.ok(pair.includes(D.result.winner?.design.id), `${says}: somebody wins it`);
      assert.equal(world.runtime.inspect.cast.length, 4);
      clean(world, says);
      for (const me of world.runtime.inspect.cast) assert.ok(!me.tint && !me.pose.sit, `${says}: ${me.design.id} is itself again`);
    } finally { await world.close(); }
  }
});

test('a duel that begins with one of the two while a weapon is being shown goes on to its end, and nothing more is shown', async () => {
  for (const move of ['bow', 'mace']) for (const wait of [300, 1000]) {
    const world = await live(['persephone', 'zeus', gardener.id], { ...BIG, seed: `a duel begins:${move}`, surfaces: [], options: { gatherings: 'never' } }), says = `${move}, ${wait} ms into it`;
    try {
      const [P, Z] = ['persephone', 'zeus'].map(world.me), at = new Map();
      for (const [who, x] of [['persephone', 420], ['zeus', 900], [gardener.id, 1300]]) world.place(who, 'floor', x);
      await world.play(300);
      let answer = null, D = null, far = 0;
      world.runtime.showMe.play(gardener.id, id(move), { with: 'zeus' }).then(a => { answer = a; });
      await world.until(() => duelOn()?.fighters.includes(Z), 8000);
      await world.play(wait);
      assert.ok(!answer, says);
      world.runtime.commands.startDuel(P, Z);
      await world.until(() => {
        const now = duelOn();
        if (!D) { if (now?.fighters.includes(P)) D = now; else return false; }
        else if (!D.result) assert.ok(now === D, `${says}: it is still the duel that goes on`);   // (two duels compared would be written out with all there is)
        for (const me of [P, Z]) {
          const x = me.x, y = me.y - me.jump + me.bob, was = at.get(me);
          if (was && me.alpha > 0.5) far = Math.max(far, Math.hypot(x - was[0], y - was[1]));
          at.set(me, [x, y]);
        }
        return D.result;
      }, 60000);
      assert.ok([P, Z].includes(D.result.winner), says);
      assert.ok(far < 120, `${says}: ${far} pixels from one frame to the next`);
      await world.until(() => world.runtime.inspect.cast.every(me => me.idle), 30000);
      clean(world, says);
    } finally { await world.close(); }
  }
});

test('whoever does something else while a weapon is being shown on it keeps the colors it gets there', async () => {
  const world = await desk([gardener.id, 'clawd'], 'its own colors'), other = world.me('clawd'), own = c => c;
  try {
    world.place(gardener.id, 'floor', 600); world.place('clawd', 'floor', 1100);
    await world.play(200);
    world.runtime.showMe.play(gardener.id, id('bow'), { with: 'clawd' });
    await world.until(() => duelOn(), 6000);
    await world.play(600);
    world.runtime.commands.run(other, async g => { other.tint = own; while (true) await tick(g); });
    await world.until(() => other.tint === own, 1000);
    for (let ms = 0; ms < 1500; ms += 100) { await world.play(100); assert.equal(other.tint, own, `${ms} ms later`); }
  } finally { await world.close(); }
});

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
      const did = new Set(), held = new Set();                  // (what the two did, and what it had in its hands meanwhile)
      let answer = null;
      world.runtime.showMe.play(gardener.id, key, { with: 'clawd' }).then(a => { answer = a; });
      await world.until(() => {
        for (const f of duelOn()?.f.values() ?? []) if (f.attack) { did.add(f.attack.id); for (const p of props) if (p.owner === me || p.kind === 'blocks') held.add(`${f.attack.id}: ${p.kind}`); }
        return answer;
      }, 40000);
      assert.equal(answer.played, true, `${key}: ${JSON.stringify(answer)}`);
      // (Its cushions first stop somebody that runs at it, and then it comes down on the biggest one.)
      assert.deepEqual([...did], move === 'blocks' ? ['charge', 'blocks'] : [move]);
      for (const what of move === 'blocks' ? ['charge: blocks', 'blocks: blocks', 'blocks: cushion'] : [`${move}: weapon`]) assert.ok(held.has(what), `${what}: ${[...held]}`);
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

test('whoever watches a weapon being shown stops when that is over, also when it is cut short, and cheers for nobody', async () => {
  for (const cut of [false, true]) {
    const world = await live([gardener.id, 'clawd', 'bit', 'duck'], { ...BIG, seed: `watched:${cut}`, alive: true, options: { gatherings: 'never' } }), fans = ['bit', 'duck'].map(world.me), me = world.me(gardener.id);
    try {
      world.place(gardener.id, 'window', 600); world.place('clawd', 'window', 1400); world.place('bit', 'floor', 400); world.place('duck', 'floor', 1500);
      await world.play(200);
      const all = new Set(), watched = new Set();
      let answer = null;
      world.runtime.showMe.play(gardener.id, id('bow'), { with: 'clawd' }).then(a => { answer = a; });
      await world.until(() => {
        const D = duelOn();
        if (D) { all.add(D); for (const fan of fans) if (D.watchers.has(fan)) watched.add(fan); }
        return cut ? fans.some(fan => D?.watchers.has(fan)) && D.f.get(me).attack : answer;   // (the other one may be at something of its own)
      }, 40000);
      if (cut) { const drop = world.pickUp('clawd'); await world.play(300); drop(); }
      await world.play(3000);
      assert.ok(watched.size);
      for (const D of all) assert.deepEqual([D.watchers.size, D.result], [0, { off: true }], `cut short: ${cut}`);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});
