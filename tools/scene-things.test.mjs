// Animations with things in them (engine/scenes.js) in the menu's big picture (maker/scene-show.js): they get through its check beside the
// design, and Show me plays them there with room for all of them.
//   node --test tools/scene-things.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { design } from './live-runtime.mjs';
import { MY, animated } from './lib/animated.mjs';
import { open } from './lib/open-scene.mjs';
import { paintedScene } from './lib/painted-scene.mjs';
import { as, fileOf } from './lib/plain-scenes.mjs';
import { env } from '../engine/core.js';
import { playName, sceneId } from '../engine/play-pictures.js';
import { withPlays } from '../engine/plays.js';
import { checkInScene } from '../maker/scene-check.js';
import { showsHere } from '../maker/scene-keys.js';
import { effective } from '../runtime/own.js';

globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL(url), 'utf8')) });
const [TOWER, BENCH, BALL] = ['tower', 'bench', 'ball-plain'].map(fileOf), plain = value => JSON.parse(JSON.stringify(value));
// As the menu's runtime has it.
const laid = (its, ...scenes) => effective(withPlays(its), { scenes }).design, nameOf = (its, { id }) => playName(its, { id: sceneId(id) });
for (const id of ['ares', 'bit', 'clawd', 'chrome']) await checkInScene(design(id));

test('a scene picture in the menu has the same painted squares as on screen', async t => {
  const { screen, skin, check } = paintedScene(design('ares'));
  const { put, shows, me } = await open(t, [866, 284], { check: checkInScene });
  put(screen);
  assert.deepEqual((await shows('close', [['ares', { skin }]])).missing, []);
  assert.equal(me('ares').look.key, skin);
  check(me('ares').design);
});

test('they come out beside the design, which is as in its file, also where one is switched off, and the frame takes that once more', async () => {
  for (const id of ['ares', 'bit', 'clawd', 'chrome']) {
    const ours = plain(design(id)), { scenes, ...its } = await checkInScene(plain(laid(design(id), { ...BENCH, off: true }, as(BALL, 3))));
    assert.deepEqual(its, plain(await checkInScene(ours)), id);
    assert.deepEqual(scenes.map(one => one.id).sort(), [BENCH.id, as(BALL, 3).id].sort());
    assert.deepEqual(plain(await checkInScene(plain({ ...its, scenes }))), plain({ ...its, scenes }), `${id}: the frame's end`);
  }
  const both = { ...animated(design('bit'), 'idle'), id: 'bit' }, out = await checkInScene(plain(laid(both, BENCH)));
  assert.deepEqual([out.plays.map(({ id }) => id), out.scenes.length], [[MY], 1]);
  assert.equal('scenes' in await checkInScene(design('ares')), false);
  await assert.rejects(checkInScene({ ...design('ares'), scenes: [{ ...BENCH, more: 1 }] }), { code: 'scene' });
});

for (const [name, scene] of Object.entries({ tower: TOWER, bench: BENCH, ball: BALL })) test(`Show me plays it in there, all of it in the picture: ${name}`, async t => {
  const { put, shows, play, me, space, last } = await open(t, [866, 284], { check: checkInScene }), its = laid(design('ares'), scene), key = nameOf(its, scene);
  assert.equal(showsHere('ares', key), true);
  put(its);
  assert.deepEqual((await shows('close', ['ares'])).missing, []);
  const { ctx } = env, { drawImage } = ctx, colors = scene.rows.flatMap(({ colors = {} }) => Object.values(colors)), out = [];
  let things = 0;
  ctx.drawImage = (canvas, ...to) => {
    if (to.length === 4 && colors.some(color => canvas.getContext('2d').colors.has(color))) { things++; if (to[0] < 0 || to[1] < 0 || to[0] + to[2] > space.width || to[1] + to[3] > space.height) out.push(to); }
    drawImage.call(ctx, canvas, ...to);
  };
  let on = 0;
  const answer = await play('ares', key, {}, () => { if (me('ares')?.around) on++; });
  assert.deepEqual([answer.played, answer.reason], [true, null], JSON.stringify(last('refused')));
  assert.ok(on > 10 && things > 0);
  assert.deepEqual(out, []);
  assert.equal(me('ares').around ?? null, null);
});
