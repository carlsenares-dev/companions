// What a companion does of its own in a calm mode stays close to it, about its own size, and is soon over: every own thing that is small and has a
// louder part it asks for (`may` in engine/records.js), played by everybody who has it.
//   node --test tools/quiet-moments.test.mjs          (LIST=1 prints how large each one gets)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { recordIdle, loadAbilities, due } from './lib/idle-recording.mjs';
import { allAbilities, ownThings, quiet } from './lib/sizes.mjs';
import { applyRest } from '../engine/companion.js';
import { props } from '../engine/stage.js';
import { airborne } from '../engine/catalog.js';
import { IDLE_REACH } from '../engine/idle-reach-data.js';
import { env } from '../engine/core.js';
import { tentacleProp } from '../engine/abilities/tentacle.js';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const abilities = await allAbilities(), asks = new Map();
const louder = async id => { if (!asks.has(id)) asks.set(id, /\bmay\(\w+, '/.test(await read(`engine/abilities/${id}.js`))); return asks.get(id); };
const LONG = 20500;              // ms, with the moment after it
const PAST = 5.6, HELD = ['sistrum'];         // what it puts down hangs over an end of its surface by at most so many of its pixels (HELD: in its hand)
const NOT_ON_WORDS = ['storybox', 'pooldip', 'flowerdust', 'binraid', 'honeyfill', 'sockmatch'];   // too large for a line of words, whose letters it would cover
// At any one moment, together with it: at most so many times as wide and as high as it is, or so many of its pixels more where it is a tiny one. And how far it goes.
const TIMES = 2.35, MORE = 12, FAR = 30;

// What nothing else puts right after a run that was cut short. (How it holds its arms and eyes does the next run: `resetPose`. A form stays on
// purpose, a speech bubble fades by itself, and a new home is kept.)
const STAYS = ['paintover'];     // it wears what it painted for a while
// How it stands once it's done: like one that has just come to stand there.
const stands = me => ({ ...me.pose, rot: me.rot, jump: me.jump ?? 0, alpha: me.alpha ?? 1, steady: !!me.steady });
const state = (me, thing) => ({ look: me.look, tint: me.tint ?? null, rot: me.rot, swap: thing === 'househunt' ? null : me.pose.swap ?? null, alpha: me.alpha ?? 1, grip: me.pose.grip ?? null, carried: me.carried ?? null });

for (const id of JSON.parse(await read('companions/index.json'))) {
  const design = JSON.parse(await read(`companions/${id}/design.json`)), things = [];
  for (const thing of quiet(ownThings(design, abilities))) if (await louder(thing)) things.push(thing);
  if (things.length) test(`${id}: ${things.join(', ')}`, async () => {
    await loadAbilities([design]);
    for (const thing of things) for (const [seed, rest] of ['stand', 'lounge', 'stand'].entries()) {
      const poses = new Set();
      let turns = 0, first = null, last = 0, wide = 0, high = 0, far = 0, jump = 0, from = null;
      const shapes = [], face = seed === 1 ? -1 : 1, reach = IDLE_REACH[design.plan ?? id]?.[thing];
      const bounds = await recordIdle(design, thing, { seed, rest, mode: 'ambient', start(me) { due(me); me.face = me.target.face = face; turns = me.shapes.side.bw; }, ended(me) {
        if (me.anchor?.rest !== 'stand' || STAYS.includes(thing)) return;   // (one that has got up from a lounge doesn't keep its shut eyes)
        const left = stands(me);
        applyRest(me, me.anchor);
        assert.deepEqual(left, stands(me), `${id} ${thing} from ${rest}: not put back at its own end`);
      }, seen(ms, boxes, me) {
        first ??= boxes[0]; from ??= me.x;
        shapes.push([me.view, me.face, me.shape.bw]);
        const { blink, stride, ...pose } = me.pose;
        poses.add(JSON.stringify([pose, me.target, me.rot, me.jump, me.alpha, !!me.tint, props.size]));
        last = ms; jump = Math.max(jump, me.jump / me.s); far = Math.max(far, Math.abs(me.x - from) / me.s);
        const drawn = boxes.filter(box => Number.isFinite(box[1])), at = k => drawn.map(box => box[k]);
        wide = Math.max(wide, Math.max(...at(2)) - Math.min(...at(0))); high = Math.max(high, ...at(1));
      } });
      const own = [first[2] - first[0], first[1]], what = `${id} ${thing}: ${wide.toFixed(1)} x ${high.toFixed(1)} (itself ${own[0].toFixed(1)} x ${own[1].toFixed(1)}), jumps ${jump.toFixed(1)}, goes ${far.toFixed(1)}, ${(last / 1000).toFixed(1)} s`;
      if (process.env.LIST) console.log(what);
      assert.ok(last <= LONG, `too long: ${what}`);
      // It turns as always, getting narrow first (`morph` in engine/companion.js), never from one frame to the next. (Rewind turns the tape over.)
      const flips = shapes.findIndex(([view, face, bw], i) => i && view === shapes[i - 1][0] && (view === 'side' || design.body.faces === 'right') && face !== shapes[i - 1][1]
        && Math.min(bw, shapes[i - 1][2]) > turns - 3);
      assert.ok(flips < 0 || thing === 'rewind', `turns at once: ${what}`);
      // The place kept free for it is that of its calm way, and for the loud one, where either can come up, that of both. (From a
      // lounge it leans out further, but there it does nothing where the room is given: engine/idle-room.js.)
      if (reach) for (const room of rest === 'lounge' ? [reach] : [reach, reach.small]) assert.ok(room && bounds[0] <= room.up + 0.5 && Math.max(bounds[1], bounds[2]) <= room.left + 0.5, `goes further than engine/idle-reach-data.js says (${JSON.stringify(reach)}): ${bounds}`);
      assert.ok(poses.size > 1, `shows nothing: ${what}`);   // (its breath and blinks don't count)
      assert.ok(wide <= Math.max(TIMES * own[0], own[0] + MORE), `too wide: ${what}`);
      assert.ok(high <= Math.max(TIMES * own[1], own[1] + MORE), `too high: ${what}`);
      assert.ok(far <= FAR, `too far: ${what}`);
    }
  });
  if (things.length) test(`${id} at an end and on words: ${things.join(', ')}`, async () => {
    await loadAbilities([design]);
    for (const thing of things) {
      for (const end of [-1, 1]) await recordIdle(design, thing, { mode: 'ambient', start: due, end, things(list) {
        for (const { prop, box: [l, , r, b] } of list) if (Number.isFinite(l) && b < 1.5 && !HELD.includes(prop.kind))
          assert.ok((end < 0 ? -l : r) <= PAST, `${id} ${thing}: ${prop.kind} hangs over the ${end < 0 ? 'left' : 'right'} end by ${(end < 0 ? -l : r).toFixed(1)}`);
      } });
      if (airborne(design)) await recordIdle(design, thing, { mode: 'ambient', start: due, air: true, things(list) {
        for (const { prop, box: [l, , , b] } of list) if (Number.isFinite(l)) assert.ok(b > 62, `${id} ${thing}: ${prop.kind} stands on nothing`);   // (it is 60 above the ground)
      } });
      await recordIdle(design, thing, { mode: 'ambient', start: due, narrow: true, things(list, me) {     // (just long enough to stand on: half of it is its margin)
        const { x1, x2 } = me.anchor?.ledge.geom() ?? {}, half = (x2 - x1) / 2 / me.s;
        for (const { prop, box: [l, , r, b] } of list) if (half && Number.isFinite(l) && b < 1.5 && !HELD.includes(prop.kind))
          assert.ok(Math.max(-l, r) - half <= PAST, `${id} ${thing}: ${prop.kind} hangs over a narrow one by ${(Math.max(-l, r) - half).toFixed(1)}`);
      } });
      const reach = IDLE_REACH[design.plan ?? id]?.[thing]?.small;
      await recordIdle(design, thing, { mode: 'ambient', start: due, kind: 'text', things(list) {
        if (NOT_ON_WORDS.includes(thing)) assert.deepEqual(list.map(({ prop }) => prop.kind), [], `${id} ${thing}: put down on words`);
        for (const { prop, box: [l, , r] } of list) if (reach && Number.isFinite(l)) assert.ok(Math.max(-l, r) <= reach.left + 0.5, `${id} ${thing}: ${prop.kind} is far away on words (${l} to ${r})`);
      } });
    }
  });
  if (things.length) test(`${id} cut short: ${things.join(', ')}`, async () => {
    await loadAbilities([design]);
    for (const thing of things) {
      let whole = 0, before = null;
      await recordIdle(design, thing, { mode: 'ambient', start: due, seen(ms) { whole = ms; } });
      for (const part of [0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92]) {
        before = null;
        await recordIdle(design, thing, { mode: 'ambient', start: due, cut: whole * part, seen(ms, boxes, me) { before ??= state(me, thing); }, left(me, props) {
          assert.deepEqual(props.filter(prop => prop.owner === me && prop.kind !== 'speech').map(prop => prop.kind), [], `${thing} cut at ${part}: still on the stage`);
          if (!STAYS.includes(thing)) assert.deepEqual(state(me, thing), before, `${thing} cut at ${part}: not put back`);
        } });
      }
    }
  });
}

test('Poseidon lets his fountain rise beside his free hand, also where there is more room on the side of his trident', async () => {
  const design = JSON.parse(await read('companions/poseidon/design.json'));
  await loadAbilities([design]);
  let seen = 0;
  await recordIdle(design, 'fountain', { mode: 'ambient', start(me) { me.anchor.dx -= 10 * me.s; me.x -= 10 * me.s; }, things(list) {
    for (const { prop, box: [l, , r] } of list) if (prop.kind === 'fountain' && Number.isFinite(l)) { seen++; assert.ok((l + r) / 2 < -10, `the fountain is ${(l + r) / 2} from the middle`); }
  } });
  assert.ok(seen > 0);
  // And on the other side, where a window in front would hide what rises from the pool.
  await recordIdle(design, 'fountain', { mode: 'ambient', front: [-60, -30, -7, -5], things(list) {
    for (const { prop, box: [l, , r] } of list) if (prop.kind === 'fountain' && Number.isFinite(l)) assert.ok((l + r) / 2 > 0, 'the fountain is behind the window');
  } });
});

test('a tentacle sways as much whatever the move that has it keeps on it, and not at all when it is to be still', async () => {
  const design = JSON.parse(await read('companions/cthulhu/design.json')), curves = [];
  await loadAbilities([design]);
  await recordIdle(design, 'oldonestars', { mode: 'ambient', start(me) {
    const { ctx } = env, line = { from: () => ({ x: 400, y: 400 }), to: () => ({ x: 700, y: 400 }) };
    for (const [still, own] of [[false, 0], [false, 0.8], [true, 0], [true, 0.8]]) {
      const arm = tentacleProp(me, { ...line, still }), canvas = new BoundsCanvas().getContext('2d'), at = [];
      Object.assign(arm, { reach: 1, sway: own });
      for (const now of [0, 300, 900]) { canvas.reset(); env.ctx = canvas; arm.draw(now); at.push(canvas.bounds.join()); }
      props.delete(arm); curves.push(at);
    }
    env.ctx = ctx;
  } });
  assert.deepEqual(curves[1], curves[0]);
  assert.ok(new Set(curves[0]).size > 1, 'it sways');
  assert.deepEqual(curves[3], curves[2]);
  assert.equal(new Set(curves[2]).size, 1);
});
