// What a companion does of its own in a calm mode stays close to it, about its own size, and is soon over: every own thing that is small and has a
// louder part it asks for (`may` in engine/records.js), played by everybody who has it.
//   node --test tools/quiet-moments.test.mjs          (LIST=1 prints how large each one gets)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { recordIdle, loadAbilities } from './lib/idle-recording.mjs';
import { allAbilities, ownThings, quiet } from './lib/sizes.mjs';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const abilities = await allAbilities(), asks = new Map();
const louder = async id => { if (!asks.has(id)) asks.set(id, /\bmay\(\w+, '/.test(await read(`engine/abilities/${id}.js`))); return asks.get(id); };
const LONG = 20500;              // ms, with the moment after it
// At any one moment, together with it: at most so many times as wide and as high as it is, or so many of its pixels more where it is a tiny one. And how far it goes.
const TIMES = 2.35, MORE = 12, FAR = 30;

// What nothing else puts right after a run that was cut short. (How it holds its arms and eyes does the next run: `resetPose`. A form stays on
// purpose, a speech bubble fades by itself.)
const STAYS = ['paintover'];     // it wears what it painted for a while
const state = me => ({ look: me.look, tint: me.tint ?? null, rot: me.rot, swap: me.pose.swap ?? null, alpha: me.alpha ?? 1, grip: me.pose.grip ?? null, carried: me.carried ?? null });

for (const id of JSON.parse(await read('companions/index.json'))) {
  const design = JSON.parse(await read(`companions/${id}/design.json`)), things = [];
  for (const thing of quiet(ownThings(design, abilities))) if (await louder(thing)) things.push(thing);
  if (things.length) test(`${id}: ${things.join(', ')}`, async () => {
    await loadAbilities([design]);
    for (const thing of things) for (const seed of [0, 1, 2]) {
      let first = null, last = 0, wide = 0, high = 0, far = 0, jump = 0, from = null;
      await recordIdle(design, thing, { seed, mode: 'ambient', seen(ms, boxes, me) {
        first ??= boxes[0]; from ??= me.x;
        last = ms; jump = Math.max(jump, me.jump / me.s); far = Math.max(far, Math.abs(me.x - from) / me.s);
        const drawn = boxes.filter(box => Number.isFinite(box[1])), at = k => drawn.map(box => box[k]);
        wide = Math.max(wide, Math.max(...at(2)) - Math.min(...at(0))); high = Math.max(high, ...at(1));
      } });
      const own = [first[2] - first[0], first[1]], what = `${id} ${thing}: ${wide.toFixed(1)} x ${high.toFixed(1)} (itself ${own[0].toFixed(1)} x ${own[1].toFixed(1)}), jumps ${jump.toFixed(1)}, goes ${far.toFixed(1)}, ${(last / 1000).toFixed(1)} s`;
      if (process.env.LIST) console.log(what);
      assert.ok(last <= LONG, `too long: ${what}`);
      assert.ok(wide <= Math.max(TIMES * own[0], own[0] + MORE), `too wide: ${what}`);
      assert.ok(high <= Math.max(TIMES * own[1], own[1] + MORE), `too high: ${what}`);
      assert.ok(far <= FAR, `too far: ${what}`);
    }
  });
  if (things.length) test(`${id} cut short: ${things.join(', ')}`, async () => {
    await loadAbilities([design]);
    for (const thing of things) {
      let whole = 0, before = null;
      await recordIdle(design, thing, { mode: 'ambient', seen(ms) { whole = ms; } });
      for (const part of [0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92]) {
        before = null;
        await recordIdle(design, thing, { mode: 'ambient', cut: whole * part, seen(ms, boxes, me) { before ??= state(me); }, left(me, props) {
          assert.deepEqual(props.filter(prop => prop.owner === me && prop.kind !== 'speech').map(prop => prop.kind), [], `${thing} cut at ${part}: still on the stage`);
          if (!STAYS.includes(thing)) assert.deepEqual(state(me), before, `${thing} cut at ${part}: not put back`);
        } });
      }
    }
  });
}
