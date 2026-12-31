// The live preview with animations that have things in them (engine/scenes.js), with the real check and the real runtime on a pretend clock: what
// is told of them on both ends, what a round of one is, and how much room it gets.
//   node --test tools/stage-scenes.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { design } from './live-runtime.mjs';
import { MY, animated } from './lib/animated.mjs';
import { open } from './lib/open-stage.mjs';
import { paintedScene } from './lib/painted-scene.mjs';
import { drawnScene } from './lib/drawn-scenes.mjs';
import { as, fileOf, idOf } from './lib/plain-scenes.mjs';
import { whole } from './lib/whole-stage.mjs';
import { env } from '../engine/core.js';
import { placeAt } from '../engine/scene-times.js';
import { sceneId } from '../engine/play-pictures.js';
import { checkDesign } from '../maker/stage-check.js';
import { REST, beginsWith } from '../maker/stage-loop.js';
import { fitStage, sizesFor } from '../maker/stage-world.js';

// (The check compares one of ours with its file, which a page fetches. Read before the pretend clock goes.)
globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(url), 'utf8')) });
for (const id of ['ares', 'bit', 'gingerbread']) await checkDesign(design(id));

const [TOWER, BENCH, BALL] = ['tower', 'bench', 'ball'].map(fileOf), nameOf = ({ id }) => sceneId(id);
const examples = { tower: TOWER, bench: BENCH, ball: BALL, 'up-on-a-block': fileOf('up-on-a-block'), spear: fileOf('spear') };
const refused = (its, scenes) => assert.rejects(checkDesign(its, scenes), { code: 'scene' });

// ---------- told of them ----------
test('the check reads each as its file is read, and refuses all when one isn\'t right', async () => {
  const ares = design('ares'), { design: same, scenes } = await checkDesign(ares, [BENCH, TOWER]);
  assert.deepEqual([same, scenes], [(await checkDesign(ares)).design, [BENCH, TOWER]]);
  assert.ok(scenes[0] !== BENCH && scenes[0].rows !== BENCH.rows, 'made anew');
  assert.equal('scenes' in await checkDesign(ares), false);
  assert.deepEqual((await checkDesign({ ...animated(design('bit'), 'idle'), id: 'bit' }, [BENCH])).scenes, [BENCH], 'beside an animation of the other kind');
  for (const [what, bad] of Object.entries({
    'a field nobody knows': { ...BENCH, more: 1 }, 'no companion': { ...BENCH, rows: BENCH.rows.filter(({ is }) => is !== 'self') }, 'another id': { ...BENCH, id: 'bench' },
    'too long': { ...BENCH, times: 20, rows: BENCH.rows.map(row => ({ ...row, steps: row.steps.map(step => ({ ...step, ms: 20000 })) })) }, nothing: null,
  })) await refused(ares, [TOWER, bad]).catch(error => { throw new Error(what, { cause: error }); });
  await refused(ares, [BENCH, as(TOWER, 2)]);                  // (both have the same id)
  for (const none of [null, BENCH, 'bench']) await refused(ares, none);
  // In the design there is no place for one.
  await assert.rejects(checkDesign({ ...ares, plays: [{ id: nameOf(BENCH), as: 'idle', view: 'front', steps: [], times: 1, ms: 1000, scene: BENCH }] }), { code: 'plays' });
});

test('one is found by its id, and one that isn\'t right is refused with the one before still there', async t => {
  const { put, shown, loop, me, last, step, show } = await open(t, [340, 220], { check: checkDesign });
  show.tour(false);
  assert.ok(await shown(put(design('ares'), null, [BENCH, BALL])));
  assert.deepEqual(me().design.plays.map(({ id }) => id), [BENCH, BALL].map(nameOf).sort());
  assert.equal(await loop(BENCH.id), 'unknown', 'that would be the name of an animation of the other kind');
  assert.equal(await loop(nameOf(BENCH)), 'played');
  assert.equal(me().around.play.scene.id, BENCH.id);
  assert.equal(last('looping').key, nameOf(BENCH));
  const bad = put(design('ares'), null, [{ ...BENCH, more: 1 }]);
  await step(5);
  assert.deepEqual([last('refused').design, last('refused').code, show.current()], [bad, 'scene', bad - 1]);
});

test('on both ends: sent beside the design only when there are any, checked twice, and played', async t => {
  const checked = [], { stage, pass, me, told, frame } = whole(t, { check: async (d, scenes) => { checked.push(scenes?.length ?? null); return checkDesign(d, scenes); } });
  const sent = [];
  await pass(3);
  const page = frame().contentWindow, { postMessage } = page;
  page.postMessage = data => { if (data.type === 'design') sent.push(data); postMessage(data); };
  stage.tour(false);
  stage.show(design('ares')); await pass(20);
  stage.show(design('ares'), { scenes: [] }); await pass(20);
  const answer = stage.loop(nameOf(BENCH), { design: stage.show(design('ares'), { scenes: [BENCH] }) }).then(said => told.push({ said }));
  // (It lets go of what it is doing first, which takes up to two seconds.)
  for (let n = 0; n < 300 && !told.some(({ said }) => said); n++) await pass();
  assert.ok(told.some(({ said }) => said), 'an answer'); await answer;
  assert.deepEqual(told.at(-1).said ?? told.find(({ said }) => said).said, { played: true, reason: null });
  assert.deepEqual(checked, [null, null, null, null, 1, 1]);
  assert.deepEqual(sent.map(data => Object.keys(data).sort().join()), ['design,stage,text,type', 'design,stage,text,type', 'design,scenes,stage,text,type']);
  assert.equal(sent[0].text, sent[1].text);
  assert.equal(me().around?.play.id ?? nameOf(BENCH), nameOf(BENCH));
  assert.equal(told.findLast(({ state }) => state === 'looping').key, nameOf(BENCH));
});

// ---------- a round, and the room for it ----------
const STAGES = [[340, 220], [340, 200], [320, 130], [640, 440]];
// A stage that does that one over and over, and what each frame has: { at, me: { x, y, s, jump }, on: whether it plays, boxes: of all that is drawn }.
async function looping(t, scene, size, { its = design('ares'), more = [] } = {}) {
  const it = await open(t, size, { check: checkDesign }), seen = [];
  it.show.tour(false);
  assert.ok(await it.shown(it.put(its, null, [scene, ...more])));
  let boxes = [];
  const { ctx } = env, { drawImage, clearRect } = ctx, colors = scene.rows.flatMap(({ colors = {} }) => Object.values(colors));
  ctx.clearRect = (...box) => { boxes = []; clearRect.apply(ctx, box); };
  ctx.drawImage = (canvas, ...to) => {
    if (to.length === 4 && colors.some(color => canvas.getContext('2d').colors.has(color))) {
      const { l, t, r, b } = ctx.box(...to);
      boxes.push({ alpha: ctx.globalAlpha, l: l / env.dpr, t: t / env.dpr, r: r / env.dpr, b: b / env.dpr });
    }
    drawImage.call(ctx, canvas, ...to);
  };
  it.show.runtime().on('frame', at => { const me = it.me(); if (me) seen.push({ at, design: it.show.current(), x: me.x, y: me.y, s: me.s, jump: me.jump, on: !!me.around, things: boxes.length, alpha: boxes[0]?.alpha, boxes: [...boxes, { ...me.bbox }] }); });
  assert.equal(await it.loop(nameOf(scene)), 'played');
  return { ...it, seen, frames: async n => { seen.length = 0; await it.step(n); return [...seen]; } };
}
const roundsIn = scene => Math.max(...scene.rows.map(({ steps }) => steps.reduce((ms, step) => ms + step.ms, 0))) * scene.times;

test('a scene picture in the editor has the same painted squares as on screen', async t => {
  const { scene, skin, fitted, check } = paintedScene(design('ares'));
  const { show, me, step } = await looping(t, scene, [340, 220], { its: fitted });
  show.wear({ skin });
  await step(12);
  assert.equal(me().look.key, skin);
  check(me().design);
});

test('a scene rests in a skin with another figure and plays again in the original skin', async t => {
  const scene = drawnScene(design('ares'));
  const { show, me, step, last } = await looping(t, scene, [340, 220]);
  const [skin] = me().around.play.notIn;
  assert.ok(skin);
  show.wear({ skin });
  await step(20);
  assert.equal(last('failed'), undefined);
  assert.equal(me().look.key, skin);
  assert.ok(!me().around);
  show.wear({ skin: 'original' });
  await step(50);
  assert.equal(last('failed'), undefined);
  assert.equal(me().around?.play.id, nameOf(scene));
});
const moved = steps => ({ ...BENCH, id: idOf(7), rows: BENCH.rows.map(row => (row.is === 'self' ? { is: 'self', steps } : row)) });

test('a wide bar fits in the middle after its squares are rounded to canvas pixels', async t => {
  const scene = moved([{ ms: 2000 }]);
  scene.rows[0] = { is: 'thing', name: 'Bar', colors: { a: '#abc123' }, pictures: [{ art: ['a'.repeat(48)] }], steps: [{ ms: 2000, pic: 0, size: [1.49, 1] }] };
  const { frames, fit } = await looping(t, scene, [340, 220]);
  const { zoom = 1 } = fit(), seen = await frames(10);
  assert.ok(seen.some(frame => frame.things));
  for (const { boxes, things } of seen) for (const { l, r } of boxes.slice(0, things)) {
    assert.ok(l >= 0 && r <= 340 * zoom, `bar from ${l} to ${r}`);
    assert.ok(Math.abs(l + r - 340 * zoom) <= 1, 'centered');
  }
});

for (const [name, scene] of Object.entries(examples)) for (const size of STAGES) {
  test(`${name} at ${size.join(' x ')}: all of it is in the frame at every moment, each square whole pixels, and it's in the middle`, async t => {
    const its = design(name === 'up-on-a-block' ? 'gingerbread' : 'ares');
    const { frames, fit, last } = await looping(t, scene, size, { its }), zoom = fit().zoom ?? 1, [width, height] = size.map(px => px * zoom);
    const { size: shown, still } = last('shown');
    assert.ok(!still && Number.isInteger(shown) && shown >= 1, `${shown}`);
    const seen = await frames(Math.ceil((roundsIn(scene) + 2 * REST) / 33) + 80);
    assert.ok(seen.some(({ things }) => things) && seen.every(({ s }) => s === shown * zoom));
    for (const { boxes, at } of seen) for (const { l, t: top, r, b } of boxes) assert.ok(l >= 0 && top >= 0 && r <= width && b <= height, `${at}: ${[l, top, r, b]} in ${width} x ${height}`);
    const { left, right } = fit().rooms[nameOf(scene)], first = seen.find(({ on }, i) => on && i && !seen[i - 1].on), begins = Math.floor((width - (left + right) * shown * zoom) / 2) + left * shown * zoom;
    const start = placeAt(scene.rows.find(row => row.is === 'self'), 0).at[0];
    assert.ok(first && Math.abs(first.x - begins - start * first.s) < 2 * first.s, `first place at ${first?.x}, origin ${begins}`);
    t.diagnostic(`${shown} pixels a square`);
  });
}

test('a climb of 90 squares fits at one pixel a square', async t => {
  const high = moved([{ ms: 400, glide: 'even' }, { ms: 500, at: [0, 90] }]);
  const { last, frames, fit } = await looping(t, high, [320, 130]);
  assert.equal(last('shown').size, 1);
  assert.equal(fit().zoom, 2);
  const seen = await frames(25);
  assert.ok(seen.some(frame => frame.jump === 180));
  assert.ok(seen.every(frame => frame.boxes.every(box => box.t >= 0 && box.b <= 260)));
});

test('one turn, a rest where it ended, back to where it began, and the next', async t => {
  const far = moved([{ ms: 400, glide: 'even' }, { ms: 300, at: [60, 0] }]), { frames } = await looping(t, far, [640, 440]), seen = await frames(480);
  const from = seen.findIndex(({ on }, i) => on && i && !seen[i - 1].on), turn = seen.slice(from), ends = turn.findIndex(({ on }) => !on), rest = turn.slice(ends), next = rest.findIndex(({ on }) => on);
  assert.ok(from > 0 && ends > 0 && next > 0);
  const { x, s } = turn[0], end = x + 60 * s;
  assert.ok(Math.abs(turn[ends - 1].x - end) < 1);
  const stays = rest.slice(0, next).filter(({ x: now }) => Math.abs(now - end) < 1);
  assert.ok(stays.length * 33 >= REST - 66 && stays.length * 33 < REST + 400, `${stays.length}`);
  assert.ok(rest.slice(0, next).every((one, i, all) => one.things === 0 && one.jump === 0 && (!i || one.x <= all[i - 1].x + 1)), 'walks back, alone');
  assert.ok(Math.abs(rest[next].x - x) < 1);
});

test('one that ends up in the air comes down in the rest', async t => {
  const high = moved([{ ms: 400, glide: 'even' }, { ms: 300, at: [0, 20] }]), { frames, fit } = await looping(t, high, [340, 220]), seen = await frames(200), ends = seen.findIndex(({ on }, i) => i && !on && seen[i - 1].on);
  assert.ok(ends > 0);
  const down = seen.slice(ends, ends + 20);
  assert.ok(down.some(({ y }) => y < fit().floor.y - 2), 'on its way');
  assert.equal(down.at(-1).y, fit().floor.y);
});

test('an ordinary animation after it, a design without it, and Stop: nothing of it stays', async t => {
  const both = { ...animated(design('bit'), 'idle'), id: 'bit' }, { loop, frames, put, shown, me, until, last } = await looping(t, BENCH, [340, 220], { its: both });
  assert.equal(await loop(MY), 'played');
  assert.ok((await frames(60)).every(({ on, things }) => !on && !things));
  assert.equal(await loop(nameOf(BENCH)), 'played');
  assert.ok(await until(() => me().jump > 0));
  await loop(null);
  const after = await frames(60);
  assert.ok(after.every(({ on, things }) => !on && !things) && after.at(-1).jump === 0);
  assert.equal(await loop(nameOf(BENCH)), 'played');
  await shown(put(both));
  assert.deepEqual([last('looping').key, last('looping').reason], [null, 'gone']);
  assert.ok((await frames(30)).every(({ on, things }) => !on && !things));
});

test('one that throws is named, the last good design is back, and it isn\'t played again', async t => {
  const { me, until, last, loop, step, show } = await looping(t, BENCH, [340, 220]), n = show.current();
  assert.ok(await until(() => me()?.around));
  me().around.draw = () => { throw new Error('broken'); };
  assert.ok(await until(() => last('failed')));
  assert.deepEqual([last('failed').design, last('failed').key, last('failed').text, last('failed').empty], [n, nameOf(BENCH), 'broken', false]);
  assert.ok(await until(() => me()));
  await step(5);
  assert.equal(me().around ?? null, null);
  assert.equal(await loop(nameOf(BENCH)), 'failed');
});

test('too large for the frame even so: it stands there and says so', async t => {
  const high = moved([{ ms: 400, glide: 'even' }, { ms: 300, at: [0, 160] }]), { put, shown, loop, last } = await open(t, [320, 130], { check: checkDesign });
  assert.ok(await shown(put(design('ares'), null, [high])));
  assert.equal(last('shown').still, true);
  assert.equal(await loop(nameOf(high)), 'room');
});

test('a design without any has the room it always had', () => {
  const sizes = sizesFor(1), body = { up: 14, side: 7, rows: 17, rise: 5 }, rooms = { one: { left: 12, right: 12, up: 17, down: 0 } };
  const usual = fitStage({ width: 340, height: 220 }, body, sizes);
  assert.deepEqual([usual.shelves.length, 'zoom' in usual, 'rooms' in usual], [2, false, false]);
  const low = fitStage({ width: 340, height: 220 }, { ...body, rooms: { one: { ...rooms.one, down: 8 } } }, sizes);
  assert.ok(low.floor.y + 8 * low.size <= 220, 'what goes under the ground is in the frame, too');
  for (const unit of [1, 1.25, 1.5, 2.5]) {
    const small = fitStage({ width: 340 * unit, height: 130 * unit, unit }, { ...body, rooms: { one: { ...rooms.one, up: 100 } } }, sizesFor(unit)), { zoom = 1, size } = small;
    assert.ok(!small.still && Number.isInteger(size / zoom) && size >= sizesFor(unit).min && size <= sizesFor(unit).max, `${unit}: ${size} of ${zoom}`);
  }
});

test('the picture it begins with: the time at which that step of that row does', () => {
  for (const scene of Object.values(examples)) scene.rows.forEach(({ steps }, row) => {
    let ms = 0;
    steps.forEach((one, step) => {
      assert.deepEqual(beginsWith({ scene }, { row, step }), { ms });
      ms += one.ms;
    });
  });
  const play = { ms: 3000, steps: [], scene: TOWER }, row = TOWER.rows.findIndex(({ steps }) => steps.length > 2), { steps } = TOWER.rows[row];
  assert.deepEqual(beginsWith(play, { row, step: 0 }), { ms: 0 });
  assert.deepEqual(beginsWith(play, { row, step: 2 }), { ms: steps[0].ms + steps[1].ms });
  for (const none of [undefined, null, 1, { row, step: steps.length }, { row: TOWER.rows.length, step: 0 }, { row, step: 0.5 }, { row: -1, step: 0 }, { step: 0 }]) assert.equal(beginsWith(play, none), undefined);
  assert.deepEqual([beginsWith({ steps: [['a', 100], ['b', 100]] }, 1), beginsWith({ steps: [['a', 100]] }, 1), beginsWith({ steps: [['a', 100]] }, { row: 0, step: 0 })], [1, undefined, undefined]);
});

// Where all of it is t ms after the round began, told by what the companion does: its own place in the round.
const heightAt = (scene, ms) => placeAt(scene.rows.find(({ is }) => is === 'self'), ms).at[1];
const selfRow = scene => scene.rows.findIndex(({ is }) => is === 'self');
const seat = color => {
  const scene = structuredClone(BENCH);
  scene.rows[0].colors.a = color;
  return scene;
};

test('selecting the first step shows the bench at full opacity, even at time zero', async t => {
  const { put, shown, seen, step, me } = await looping(t, BENCH, [340, 220]);
  await step(25);
  const n = put(design('ares'), { id: nameOf(BENCH), picture: { row: 0, step: 0 } }, [seat('#744328')]);
  assert.ok(await shown(n));
  const first = seen.find(frame => frame.design === n);
  assert.equal(me().around.play.scene.rows[0].colors.a, '#744328');
  assert.ok(first.jump < me().s);
  assert.equal(first.alpha, 1);
});

test('the picture somebody has just changed comes first, with everything there at once, and the next round begins at the beginning', async t => {
  const { put, shown, seen, frames, me, step } = await looping(t, BENCH, [340, 220]), row = selfRow(BENCH), from = 350;
  await step(3);
  seen.length = 0;
  const n = put(design('ares'), { id: nameOf(BENCH), picture: { row, step: 1 } }, [seat('#744328')]);
  assert.ok(await shown(n));
  await step(2);
  const first = seen.find(frame => frame.design === n), height = heightAt(BENCH, from) * first.s;
  assert.ok(Math.abs(first.jump - height) < 2 * first.s, `${first.jump} up, not ${height}`);
  assert.ok(first.things > 0 && first.alpha === 1);
  assert.ok(seen.every(({ on, things }) => on && things), 'nothing goes away between the two');
  const all = await frames(200), again = all.findIndex(({ on }, i) => on && i && !all[i - 1].on);
  assert.ok(again > 0 && all[again].jump < 2 * me().s, 'from the beginning');
});

test('a newer version goes on where the one before was, if its round is as long, else it begins anew', async t => {
  const { put, shown, seen, step } = await looping(t, BENCH, [340, 220]);
  await step(25);                                              // (it sits there by now)
  const sits = seen.at(-1).jump;
  assert.ok(seen.at(-1).on && sits > 0);
  seen.length = 0;
  const colored = seat('#744328');
  assert.ok(await shown(put(design('ares'), null, [colored])));
  await step(1);
  assert.ok(seen.length && seen.every(({ on, things, jump }) => on && things && jump === sits), 'no jerk, and nothing gone');
  seen.length = 0;
  const longer = structuredClone(colored); longer.rows[selfRow(BENCH)].steps.at(-1).ms += 100;
  const n = put(design('ares'), null, [longer]);
  assert.ok(await shown(n));
  await step(2);
  const first = seen.find(frame => frame.design === n);
  assert.ok(first.on && first.jump < sits, 'begins anew');
});

test('two hundred quick changes: always on, always the last one', async t => {
  const { put, shown, seen, step, me } = await looping(t, BENCH, [340, 220]), row = selfRow(BENCH);
  seen.length = 0;
  let n = 0;
  for (let i = 0; i < 200; i++) { n = put(design('ares'), { id: nameOf(BENCH), picture: { row, step: i % 3 } }, [seat(`#744${String(i).padStart(3, '0')}`)]); if (i % 3 === 0) await step(1); }
  assert.ok(await shown(n));
  await step(2);
  assert.equal(me().around.play.scene.rows[0].colors.a, '#744199');
  assert.ok(seen.every(({ on, things }) => on && things));
});

test('asked for a picture of the design that is there already, it begins with that', async t => {
  const { loop, seen, step } = await looping(t, BENCH, [340, 220]), row = selfRow(BENCH);
  await step(3);
  seen.length = 0;
  assert.equal(await loop(nameOf(BENCH), undefined, { row, step: 2 }), 'played');
  await step(2);
  assert.ok(Math.abs(seen.at(-1).jump - heightAt(BENCH, 550) * seen.at(-1).s) < seen.at(-1).s, `${seen.at(-1).jump} up`);
});
