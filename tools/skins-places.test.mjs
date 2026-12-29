// The places at which a duel asks for something of its own (engine/abilities/playerplaces.js): who is asked first where the beds of two player
// skins and what else they have with them are both there, and that both go on side by side in a duel.
//
//   node --test tools/skins-places.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const gardener = testDesign('gardener'), knight = testDesign('knight');
for (const design of [gardener, knight]) designs[design.id] = design;
const { joins } = await import('../engine/abilities/playerplaces.js'), { duelOn } = await import('../engine/duel.js'), { props } = await import('../engine/stage.js');
const { DRAWN: EXTRAS } = await import('../engine/abilities/playerextras.js'), { DRAWN } = await import('../engine/abilities/playerfight.js');
Object.assign(DRAWN, { beds: true, both: true });

// A duel as far as the places need one, and parts that say what they were asked.
function made() {
  for (const p of props) if (p.kind === 'parts') props.delete(p);                             // (what the check before this one had)
  const A = {}, B = {}, runs = [A, B].map(me => ({ me, waiting: new Set() })), said = [];
  let on = true;
  const D = { fighters: [A, B], raw: new Map(runs.map(g => [g.me, g])), live: () => on };
  const part = (name, answers = {}) => Object.fromEntries(['must', 'turn', 'saves', 'sees', 'undo', 'frame'].map(ask => [ask, (...about) => { said.push(`${name} ${ask}`); return answers[ask]?.(...about); }]));
  return { D, A, B, runs, said, part, ends: () => { on = false; }, eye: () => [...props].filter(p => p.kind === 'parts') };
}

test('without a part a duel has none of the places, and with one it has them all', () => {
  const { D, A, B, part, eye } = made();
  assert.deepEqual([D.turn, D.saves, D.bows, D.sees, D.undo], Array(5).fill(undefined));
  joins(D, 'extras', part('extras'));
  assert.deepEqual([D.turn(A), D.saves(B, {}), D.sees(A), eye().length], [null, false, undefined, 1]);
  D.undo();
  assert.equal(eye().length, 0);
});

test('what can\'t wait comes before everything else, whoever has it, and then the beds before the rest', () => {
  const { D, A, said, part } = made(), late = ['stands again'], sip = ['drinks'], over = ['goes over'];
  let up = null, thirst = sip, goes = over;
  joins(D, 'extras', part('extras', { must: () => up, turn: () => thirst }));
  joins(D, 'beds', part('beds', { must: () => null, turn: () => goes }));
  assert.equal(D.turn(A), over);
  assert.deepEqual(said, ['beds must', 'extras must', 'beds turn']);
  up = late;
  assert.equal(D.turn(A), late);
  up = goes = null;
  assert.equal(D.turn(A), sip);
  thirst = null;
  assert.equal(D.turn(A), null);
});

test('the last blow: what it wears first, then its bed, and nothing twice; on its way back only the bed says something', () => {
  const { D, A, said, part } = made(), beds = part('beds', { saves: () => true });
  let worn = true, back = false;
  joins(D, 'beds', { ...beds, away: () => back });
  joins(D, 'extras', part('extras', { saves: () => { const was = worn; worn = false; return was; } }));
  assert.equal(D.saves(A, {}), true);
  assert.deepEqual(said.splice(0), ['extras saves']);
  assert.equal(D.saves(A, {}), true);
  assert.deepEqual(said.splice(0), ['extras saves', 'beds saves']);
  back = worn = true;
  D.saves(A, {});
  assert.deepEqual(said, ['beds saves']);
});

test('the beginning: the beds, in them what they put on, in that the bow; with the beds gone the same goes on without them', async () => {
  for (const [beds, extras, is] of [[1, 1, ['beds', 'extras', 'bow']], [1, 0, ['beds', 'bow']], [0, 1, ['extras', 'bow']]]) {
    const { D, A, B, runs } = made(), order = [], bows = name => ({ bows: async (g, foe, next) => { order.push(name); await next(g, foe); } });
    joins(D, 'beds', beds ? bows('beds') : null); joins(D, 'extras', extras ? bows('extras') : null);
    await D.bows(runs[0], B, async (g, foe) => { assert.deepEqual([g.me, foe], [A, B]); order.push('bow'); });
    assert.deepEqual(order, is);
  }
  // (The beds see that there is no room for them, and only then the others join.)
  const { D, B, runs } = made(), order = [];
  joins(D, 'beds', { async bows(g, foe, next) { joins(D, 'beds', null); joins(D, 'extras', { async bows(...about) { order.push('extras'); await about.pop()(...about); } }); await next(g, foe); } });
  await D.bows(runs[0], B, async () => { order.push('bow'); });
  assert.deepEqual(order, ['extras', 'bow']);
});

test('it goes when one of the two gets something else to do, when the duel is over, and as often as it is asked', () => {
  for (const how of ['run', 'frame', 'asked', 'twice']) {
    const { D, runs, said, part, ends, eye } = made();
    joins(D, 'beds', part('beds')); joins(D, 'extras', part('extras'));
    eye()[0].drawFront(5);
    assert.deepEqual(said.splice(0), ['beds frame', 'extras frame']);
    D.undo(true);
    assert.deepEqual([said.splice(0), eye().length, runs[0].waiting.size], [['extras undo', 'beds undo'], 1, 1], 'a big attack: only what is in its way');
    if (how === 'run') { ends(); for (const quits of [...runs[1].waiting]) quits(); } else if (how === 'frame') { ends(); eye()[0].drawFront(6); } else D.undo();
    if (how === 'twice') { said.length = 0; D.undo(); }
    assert.deepEqual([said, eye().length, runs.map(g => g.waiting.size)], [['extras undo', 'beds undo'], 0, [0, 0]], how);
  }
});

// ---------- both of them in a duel ----------
const SCREEN = { width: 1700, height: 900, size: 6, surfaces: [{ id: 'floor', kind: 'floor', x1: 0, x2: 1700, y: 880 }] };
const LEFT = ['playercover', 'bedfight', 'bedbreaks', 'packs', 'light', 'parts', 'weapon', 'cup', 'charm', 'armorpiece'];
async function both(extra, go) {
  made();
  Object.assign(EXTRAS, { id: extra, late: false });
  const world = await live([gardener.id, knight.id], { ...SCREEN, seed: `places:${extra}`, options: { gatherings: 'never' } });
  try {
    world.place(gardener.id, 'floor', 500); world.place(knight.id, 'floor', 1000);
    await world.play(200);
    world.runtime.commands.startDuel(world.me(gardener.id), world.me(knight.id));
    let D = null;
    await world.until(() => (D ??= duelOn()) && D.beds?.sides && D.endAt < Infinity, 20000);
    assert.deepEqual([D.extras.size, D.beds.told.filter(q => q.what === 'built').length], [2, 2], extra);
    const pair = D.beds.sides;
    await go({ world, D, pair, blow(q) { const S = { power: q.f.hp, freeze() {}, die() {}, mode: 'on' }, back = D.saves(q.me, S); if (back) { q.f.hp -= S.power; if (q.f.act) q.f.act.cut = true; } return back; } });
    await world.until(() => !duelOn(), 70000);
    await world.until(() => pair.every(q => q.me.idle), 20000);
    await world.play(2500);
    assert.deepEqual([...props].filter(p => LEFT.includes(p.kind)).map(p => p.kind), [], extra);
    for (const { me } of pair) assert.deepEqual([me.alpha, me.over ?? null, me.veil ?? null, me.leap ?? 1, me.tint ?? null, !!me.anchor], [1, null, null, 1, null, true], extra);
    assert.deepEqual(world.errors.map(e => String(e?.stack ?? e)), [], extra);
  } finally { EXTRAS.id = undefined; await world.close(); }
}
const free = ({ world }, q) => world.until(() => q.me.anchor && !q.f.heldBy && q.state === 'up' && !q.f.hurt, 9000);

test('armor beside the beds: put on before they build, and whoever comes back out of its cover has all of it again', () => both('armor', async it => {
  const [q, o] = it.pair;
  assert.ok(q.me.over && o.me.over, 'both have it on');
  await free(it, q);
  assert.equal(it.blow(q), true);
  assert.deepEqual([q.state, it.D.extras.has(q.me), it.D.extras.has(o.me)], ['out', true, true]);
  await it.world.until(() => q.state === 'up', 6000);
  assert.ok(q.me.over && o.me.over);
}));

test('a charm beside the beds: it breaks first, the bed is for the next blow, and then there is no charm any more', () => both('charm', async it => {
  const [, q] = it.pair, tell = q.f.kit.extra;
  await free(it, q);
  assert.equal(it.blow(q), true);
  assert.deepEqual([tell.used, q.state], [true, 'up']);
  await it.world.until(() => q.f.doing === 'stands again', 1500);
  await it.world.until(() => q.f.doing !== 'stands again', 4000);
  await free(it, q);
  assert.equal(it.blow(q), true);
  assert.deepEqual([q.state, tell.used], ['out', true]);
}));

test('drinks beside the beds go through to a clean end', async () => { for (const kind of ['quick', 'high', 'unseen']) await both(kind, async () => {}); });
