import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { recordIdle, loadAbilities } from './lib/idle-recording.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { contexts } from './lib/idle-contexts.mjs';

const { idleFitsRoom } = await import('../engine/idle-room.js');
const { IDLE_REACH } = await import('../engine/idle-reach-data.js');
const { env, wait } = await import('../engine/core.js');
env.W = 1000;
const { ability, registerAbilities } = await import('../engine/abilities.js');
const { setMode } = await import('../engine/modes.js');
const fx = await import('../engine/particles.js');
const { makeCompanion, cast } = await import('../engine/companion.js');
const { applyPlan, PLANS } = await import('../engine/plans.js');
const { build } = await import('../maker/plans/player.js');
const { normalize, readSkin } = await import('../maker/skin/read.js');
const { TEST_SKINS } = await import('./skin/test-skins.mjs');
const player = id => ({ id: `skin-${id}`, name: id, ...applyPlan(build(readSkin(normalize(TEST_SKINS[id].draw()))).design) });
const designs = Object.fromEntries(await Promise.all(['hamster', 'snail', 'easter-bunny', 'duo'].map(async id =>
  [id, JSON.parse(await readFile(new URL(`../companions/${id}/design.json`, import.meta.url)))])));
await loadAbilities({ ...designs, player: player('courier') });

test('recorder transforms offscreen ink, clips, and ignores transparent pixels', () => {
  const source = new BoundsCanvas(), ctx = new BoundsCanvas().getContext('2d');
  source.width = source.height = 20;
  source.ctx.fillRect(2, 4, 3, 6);
  ctx.fillStyle = 'transparent'; // drawImage ignores the current fill style.
  ctx.translate(30, 40); ctx.rotate(Math.PI/2); ctx.drawImage(source, 0, 0, 20, 20);
  assert.deepEqual(ctx.bounds.map(Math.round), [20, 42, 26, 45]);
  ctx.reset(); ctx.beginPath(); ctx.rect(0, 0, 10, 10); ctx.clip(); ctx.fillRect(5, -5, 10, 10);
  ctx.fillStyle = '#ffffff00'; ctx.fillRect(-100, -100, 200, 200);
  assert.deepEqual(ctx.bounds, [5, 0, 10, 5]);
  ctx.clearRect(5, 0, 1, 1);
  assert.deepEqual(ctx.bounds, [5, 0, 10, 5], 'partial clears must not discard remaining ink');
  assert.throws(() => { ctx.shadowBlur = 10; }, TypeError);
  ctx.reset(); ctx.beginPath(); ctx.ellipse(0, 0, 10, 2, Math.PI/2); ctx.fill();
  assert.deepEqual(ctx.bounds.map(Math.round), [-2, -10, 2, 10]);
  ctx.reset(); ctx.beginPath(); ctx.arc(20, 30, 5, 0, 2 * Math.PI); ctx.clip(); ctx.fillRect(0, 0, 100, 100);
  assert.deepEqual(ctx.bounds.map(Math.round), [15, 25, 25, 35], 'a round clip counts as its box');
});

test('recorder measures lines with their width, and recoloring adds nothing', () => {
  const ctx = new BoundsCanvas().getContext('2d'), seen = () => ctx.bounds.map(v => Math.round(v * 10) / 10);
  const line = (...points) => { ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); };
  ctx.lineWidth = 4;
  line([0, 0], [10, 0]); ctx.stroke();                          // (a flat line has no height but its width)
  assert.deepEqual(seen(), [-2, -2, 12, 2]);
  ctx.reset(); ctx.scale(3, 3); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, 10, 5); ctx.stroke();
  assert.deepEqual(seen(), [-33, -18, 33, 18]);
  ctx.reset(); ctx.lineWidth = 2; line([0, 0], [10, 0], [10, 10]); ctx.stroke();
  assert.equal(seen()[2], 11.4, 'a pointed corner sticks out');
  ctx.reset(); ctx.lineWidth = 2; ctx.lineJoin = 'round'; line([0, 0], [10, 0], [10, 10]); ctx.stroke();
  assert.equal(seen()[2], 11);
  ctx.reset(); line([0, 0], [10, 0], [5, 9]); ctx.closePath(); ctx.lineWidth = 2; ctx.stroke();
  assert.ok(seen()[0] < -1.5, 'so does the one where it closes');
  ctx.reset(); ctx.strokeStyle = 'transparent'; line([0, 0], [10, 0]); ctx.stroke();
  assert.deepEqual(ctx.bounds, [Infinity, Infinity, -Infinity, -Infinity]);
  ctx.reset(); ctx.save(); ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.globalCompositeOperation = 'source-in'; ctx.restore();
  assert.deepEqual([ctx.lineWidth, ctx.lineJoin, ctx.globalCompositeOperation], [1, 'miter', 'source-over']);
  ctx.fillRect(2, 2, 5, 5); ctx.globalCompositeOperation = 'source-in'; ctx.fillRect(0, 0, 100, 100);
  assert.deepEqual(ctx.bounds, [2, 2, 7, 7]);
  ctx.globalCompositeOperation = 'lighter';
  assert.throws(() => ctx.fillRect(0, 0, 1, 1), /Unmeasured way of painting: lighter/);
});

test('shared PRNG is identical to the gallery original', () => {
  let state = seedOf('hamster:hamsterwheel');
  const random = randomFrom(state);
  for (let i = 0; i < 1000; i++) {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    assert.equal(random(), ((t ^ (t >>> 14)) >>> 0) / 4294967296);
  }
});

test('picker checks missing data, scale, span and hats when room is given', () => {
  const me = makeCompanion(designs.hamster, 4);
  env.S = 4; env.unit = 1;
  const q = { x1: 0, x2: 1000, y: 500 };
  me.x = 500; me.y = q.y;
  me.anchor = { ledge: { geom: () => q }, rest: 'stand' };
  cast.splice(0, cast.length, me);
  assert.equal(idleFitsRoom(me, 'unmeasured'), true);
  q.room = null; assert.equal(idleFitsRoom(me, 'unmeasured'), true);
  q.room = 1000; assert.equal(idleFitsRoom(me, 'unmeasured'), false);
  const entry = IDLE_REACH.hamster.hamsterwheel;
  assert.equal(entry.local, true);
  for (const s of [2,4,8]) {
    env.S = me.s = s; q.room = entry.up*s;
    assert.equal(idleFitsRoom(me, 'hamsterwheel'), true);
    q.room -= 0.01; assert.equal(idleFitsRoom(me, 'hamsterwheel'), false);
  }
  env.S = me.s = 4; q.room = 72;
  assert.equal(idleFitsRoom(me, 'hamsterwheel'), false);
  q.room = 1000; q.x1 = me.x-entry.left*4+0.01;
  assert.equal(idleFitsRoom(me, 'hamsterwheel'), false);
  q.x1 = 0; q.x2 = me.x+entry.right*4-0.01;
  assert.equal(idleFitsRoom(me, 'hamsterwheel'), false);
  q.x2 = 1000; q.room = entry.up*4; me.outfit.head = 'tophat';
  assert.equal(idleFitsRoom(me, 'hamsterwheel'), false);
  me.outfit.head = 'none'; me.s = 2; q.room = entry.up*2;
  assert.equal(idleFitsRoom(me, 'hamsterwheel'), false, 'text shrinking must cover screen-sized props');
});

test('one that says itself whether there is room is asked, whatever is above it and with no row in the table', () => {
  let yes = true;
  const me = makeCompanion(designs.hamster, 4), asked = [], q = { x1: 0, x2: 1000, y: 500, room: 1 };
  registerAbilities({ 'says-itself': { idle: async () => {}, room: me => { asked.push(me); return yes; } } });
  me.x = 500; me.anchor = { ledge: { geom: () => q }, rest: 'stand' };
  cast.splice(0, cast.length, me);
  assert.equal(idleFitsRoom(me, 'says-itself'), true);
  yes = false; assert.equal(idleFitsRoom(me, 'says-itself'), false);
  q.room = null; assert.equal(idleFitsRoom(me, 'says-itself'), false);
  assert.deepEqual(asked, [me, me, me]);
});

test('companions made from a plan are found by it, whatever their id', () => {
  for (const [plan, { adds }] of Object.entries(PLANS)) assert.deepEqual(Object.keys(IDLE_REACH[plan]), adds.moves.idle.filter(id => !ability(id)?.room));
  const me = makeCompanion(player('knight'), 4), entry = IDLE_REACH.player.playerlikeness;
  env.S = 4; me.x = 500; me.s = 4;
  const q = { x1: 0, x2: 1000, y: 500, room: entry.up*4 };
  me.anchor = { ledge: { geom: () => q }, rest: 'stand' };
  cast.splice(0, cast.length, me);
  assert.equal(idleFitsRoom(me, 'playerlikeness'), true);
  q.room -= 0.01; assert.equal(idleFitsRoom(me, 'playerlikeness'), false);
});

test('at both ends of a text line that names its room, one from a plan does only what stays inside', () => {
  const me = makeCompanion(player('courier'), 4), reach = Object.entries(IDLE_REACH.player);
  // (9 of its pixels from the end is as far out as it stands: chooseSpot in engine/acts.js.)
  const inside = room => reach.filter(([, q]) => q.local && q.left <= room && q.right <= room).map(([id]) => id);
  assert.ok(inside(9).length && inside(50).length > inside(9).length && inside(50).length < reach.length);
  env.S = 4; me.s = 4;
  const q = { x1: 300, x2: 700, y: 400, room: 400 };
  me.anchor = { ledge: { kind: 'text', geom: () => q }, rest: 'stand' };
  cast.splice(0, cast.length, me);
  const plays = x => { me.x = x; return PLANS.player.adds.moves.idle.filter(id => idleFitsRoom(me, id)); };
  assert.deepEqual(plays(q.x1 + 9*4), inside(9));
  assert.deepEqual(plays(q.x2 - 9*4), inside(9));
  assert.deepEqual(plays(500), inside(50));
});

test('the plan\'s entry has room for every skin, slim arms, the old layout and a drawn-on hat too', async () => {
  // (One that needs other places than its own isn't played where a surface names its room. One that says itself where there's room has no entry.)
  const moves = PLANS.player.adds.moves.idle.filter(move => IDLE_REACH.player[move]?.local);
  for (const id of ['gardener', 'keeper', 'courier', 'reefling']) for (const move of moves) for (const seed of [0, 1]) {
    const [up, left, right] = await recordIdle(player(id), move, { seed }), entry = IDLE_REACH.player[move];
    assert.ok(up <= entry.up && left <= entry.left && right <= entry.right, `${id} ${move} ${[up, left, right]}`);
  }
});

test('solo recordings cannot authorize group branches on measured spots', () => {
  const me = makeCompanion(designs.snail, 4), other = makeCompanion(designs.hamster, 4);
  env.S = 4; me.x = 500;
  const q = { x1: 0, x2: 1000, y: 500, room: 1000 };
  me.anchor = { ledge: { geom: () => q }, rest: 'stand' };
  cast.splice(0, cast.length, me);
  assert.equal(idleFitsRoom(me, 'rainshower'), true);
  cast.push(other); assert.equal(idleFitsRoom(me, 'rainshower'), false);
  delete q.room; assert.equal(idleFitsRoom(me, 'rainshower'), true);
});

test('every measured solo idle needs an empty surface even with ample room', () => {
  const me = makeCompanion(designs.snail, 4), other = makeCompanion(designs.hamster, 4);
  const q = { x1: -100000, x2: 100000, y: 500, room: 100000 };
  me.anchor = { ledge: { geom: () => q }, rest: 'stand' };
  const width = env.W;
  env.W = 100000;
  me.x = env.W / 2; other.x = me.x + 100;
  cast.splice(0, cast.length, me, other);
  let checked = 0;
  try {
    for (const [who, moves] of Object.entries(IDLE_REACH)) {
      me.design = { ...designs.snail, id: who, plan: undefined };
      for (const [id, reach] of Object.entries(moves)) {
        if (!reach.local || !reach.solo || ability(id)?.room) continue;
        other.atHome = true;
        assert.equal(idleFitsRoom(me, id), true, who + '/' + id);
        other.atHome = false;
        assert.equal(idleFitsRoom(me, id), false, who + '/' + id);
        checked++;
      }
    }
    assert.ok(checked > 0);
  } finally { env.W = width; cast.length = 0; }
});

test('real drawings include runaway wheel, cloud and jumping body; recordings repeat', async () => {
  const normal = await recordIdle(designs.hamster, 'hamsterwheel', { seed: 0 });
  const runaway = await recordIdle(designs.hamster, 'hamsterwheel', { seed: 2 });
  assert.equal(normal[0], 28);
  assert.ok(runaway[0] > normal[0], 'rotated body counts above the wheel');
  assert.deepEqual(await recordIdle(designs.hamster, 'hamsterwheel', { seed: 2 }), runaway);
  assert.ok((await recordIdle(designs.snail, 'rainshower'))[0] >= 25, 'cloud prop counts');
  assert.ok((await recordIdle(designs['easter-bunny'], 'binky'))[0] > 18, 'jumping body counts');
});

test('a sign is measured as small as the companion, though on a small screen size it stays readable', async () => {
  // The number of days over its head. (A fixed number, not the table's own: a table measured wrongly would agree with itself.)
  const [up] = await recordIdle(designs.duo, 'streak', { seed: 1, s: 1 });
  assert.ok(up <= 32, `${up} at 1`);
});

test('high drifting particles do not enlarge the idle envelope', async () => {
  registerAbilities({ 'reach-test-particles': { async idle(g) {
    fx.heart(g.me.x, g.me.y - 100*g.me.s, g.me.s);
    await wait(600, g);
  } } });
  const bounds = await recordIdle(designs.hamster, 'reach-test-particles');
  assert.ok(bounds[0] < 20, 'only the body should count, not the heart far above it');
});

test('in Ambient an idle needs only the room of its calm way, everywhere else that of the loud one', async () => {
  const design = JSON.parse(await readFile(new URL('../companions/yoyo/design.json', import.meta.url))), entry = IDLE_REACH.yoyo.upanddown;
  await loadAbilities({ yoyo: design });
  const me = makeCompanion(design, 4), q = { x1: 500 - 30*4, x2: 500 + 30*4, y: 500, room: 40*4 };
  assert.ok(entry.left > 100 && entry.small.left < 12, 'it rolls far along its string, and goes softly up and down in its calm way');
  env.S = 4; me.x = 500; me.y = q.y;
  me.anchor = { ledge: { geom: () => q }, rest: 'stand' };
  cast.splice(0, cast.length, me);
  try {
    for (const [mode, fits] of [[null, false], ['relaxed', false], ['ambient', true], ['lively', false]]) {
      setMode(mode, cast);
      assert.equal(idleFitsRoom(me, 'upanddown'), fits, String(mode));
    }
    setMode('ambient', cast);
    q.room = (entry.small.up - 1)*4;
    assert.equal(idleFitsRoom(me, 'upanddown'), false, 'too low for the calm way');
  } finally { setMode(null, cast); cast.length = 0; }
});

// The table is measured at GitHub, long after a change. This much of it can be told at once, and by name.
test('the table says of every idle what its code says today: whether it brings others in and looks for another place', async () => {
  const other = [];
  for (const [who, idles] of Object.entries(IDLE_REACH)) for (const [id, was] of Object.entries(idles)) {
    const now = await contexts(id);
    if (now.solo !== was.solo || now.local !== was.local) other.push(`${who}: ${id} is ${JSON.stringify(now)} now`);
    const calm = /\bmay\(\w+, '/.test(await readFile(new URL(`../engine/abilities/${id}.js`, import.meta.url), 'utf8'));
    if (calm !== !!was.small) other.push(`${who}: ${id} has ${calm ? 'a calm way (`may`), whose room isn\'t measured' : 'no calm way any more'}`);
  }
  assert.deepEqual(other, [], 'meant so? Then measure the table again; else find the helper that brought the word in');
});
