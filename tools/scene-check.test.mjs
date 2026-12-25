// The check a design goes through before it is in the menu's big picture (maker/scene-check.js): as the menu's runtime has it, with
// what somebody made for it laid in, it passes and comes out the same, and nothing else does.
//   node --test tools/scene-check.test.mjs
import './live-runtime.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MY, MY_OTHER, animated } from './lib/animated.mjs';
import { PLAYED } from './lib/hostile-designs.mjs';

globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(await readFile(fileURLToPath(url), 'utf8')) });
const { open } = await import('./lib/open-scene.mjs');
const { asInFile, checkInScene } = await import('../maker/scene-check.js'), { openColoring } = await import('../maker/coloring.js'), { withPlays } = await import('../engine/plays.js');
const load = async name => JSON.parse(await readFile(new URL(`../companions/${name}/design.json`, import.meta.url), 'utf8')), plain = design => JSON.parse(JSON.stringify(design));
const ids = JSON.parse(await readFile(new URL('../companions/index.json', import.meta.url), 'utf8'));

test('each of ours passes as it is', async () => {
  for (const id of ids) { const design = await load(id); assert.deepEqual(await checkInScene(plain(design)), design, id); }
});

test('with animations and a skin somebody made, as the runtime has it: the same comes out, but for the names that are put in anew', async () => {
  for (const [name, ...moments] of [['bit', 'idle', 'walk'], ['clawd', 'dance'], ['chrome', 'idle', 'dance'], ['jellyfish', 'fly']]) {
    const design = await load(name), laid = animated(design, ...moments.map((as, i) => [as, { id: i ? MY_OTHER : MY }])), coloring = openColoring(design, { id: MY, name: 'Sunset' });
    coloring.choose(['eye'], '#ff0000');
    const runs = withPlays({ ...laid, skins: { ...laid.skins, [MY]: coloring.worn() } }), got = await checkInScene(plain(runs));
    assert.deepEqual(got.moves, design.moves, `${name}: its moves as they are in its file`);
    assert.deepEqual(plain(withPlays(got)), plain(runs), name);
  }
});

test('one somebody made with animations of its own, as the runtime has it', async () => {
  const id = 'my-robin0000001', runs = withPlays({ group: 'Yours', ...PLAYED, id }), got = await checkInScene(plain(runs));
  assert.deepEqual([got.id, got.plays], [id, plain(PLAYED.plays)]);
  assert.deepEqual(plain(withPlays(got)).moves, plain(runs.moves));
});

test('one somebody made stands in the picture beside ours, under its own id', async t => {
  const id = 'my-robin0000001', { put, shows, cast, step } = await open(t, undefined, { check: checkInScene });
  put({ group: 'Yours', ...PLAYED, id }, await load('bit'));
  assert.deepEqual((await shows('line', [id, 'bit'])).missing, []);
  await step(3);
  assert.deepEqual(cast().toSorted(), ['bit', id]);
});

test('only those names are taken out: any other move with a dot, a changed one of ours and what is no design don\'t pass', async () => {
  const bit = await load('bit'), given = plain(bit);
  assert.equal(asInFile(given), given, 'without animations nothing is looked for');
  for (const wrong of [null, 5, {}, { ...bit, name: 'Other' }, { ...bit, moves: { ...bit.moves, idle: [...bit.moves.idle, 'bit.other'] } }, { ...bit, id: 'nobody' }]) await assert.rejects(checkInScene(wrong), JSON.stringify(wrong)?.slice(0, 60));
});
