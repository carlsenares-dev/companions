import { idFor, made, opens, people, read, saved } from './lib/dances-outside.mjs';
import { pretendHost } from './lib/kept-window.mjs';
import { pretendRuntime } from './lib/pretend-runtime.mjs';
import { LoggedCanvas, drawnSoFar, emptyLog } from './lib/logged-canvas.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test, { after } from 'node:test';
import { keepPlay, pickMove } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const EARLIER = process.env.EARLIER;
const skip = EARLIER ? false : 'Set EARLIER to the commit of an earlier app.';
const root = new URL('../', import.meta.url), paths = [
  'engine', 'runtime', 'maker', 'preview', 'ui', 'i18n', 'tools/live-runtime.mjs',
];
let snapshot, folder;
after(async () => {
  if (folder) await rm(folder, { recursive: true, force: true });
});
async function before() {
  if (!snapshot) snapshot = (async () => {
    folder = await mkdtemp(join(tmpdir(), 'earlier-moments-'));
    // Load everything used by the earlier app from its tree, including dynamically loaded moves and designs.
    let archive;
    try {
      const cwd = fileURLToPath(root);
      const files = execFileSync('git', ['ls-tree', '-r', '--name-only', EARLIER, '--', 'companions'], {
        cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
      }).split('\n').filter(path => path.endsWith('.json'));
      archive = execFileSync('git', ['archive', EARLIER, '--', ...paths, ...files], {
        cwd, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch {
      throw new Error('The commit of the earlier app is unavailable in this repository.');
    }
    execFileSync('tar', ['-xf', '-', '-C', folder], { input: archive });
    return pathToFileURL(folder + '/');
  })();
  return snapshot;
}
async function load(from, path) {
  try {
    return await import(new URL(path, from));
  } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND') throw new Error(`The app could not load ${path} or one of its imports.`);
    throw error;
  }
}

for (const as of ['hop', 'travel', 'pointer', 'win', 'lose']) test(`Earlier app locks a companion with ${as} and exports every byte`, { skip }, async () => {
  const tree = await before(), [, start] = people[0], id = idFor(1);
  const [{ readMade }, { createMade }, { createDrafts }, { bindMade }] = await Promise.all([
    load(tree, 'engine/made-file.js'), load(tree, 'maker/companions.js'),
    load(tree, 'maker/drafts.js'), load(tree, 'runtime/made.js'),
  ]);
  const { source } = keepPlay(start, made(start, as, { id }));
  for (const [which, kept] of [['selected', source], ['unselected', pickMove(source, as, null)]]) {
    // A person's file may have whitespace and non-ASCII text a rewrite would erase or recode.
    const text = JSON.stringify(JSON.parse(saved(kept, 'Étoile')), null, 2) + '\n';
    const { host, texts, writes } = await pretendHost({ made: { [id]: text } });
    const runtime = pretendRuntime(), store = createMade({ runtime, host }), drafts = createDrafts({ host, made: store });
    try {
      await store.ready;
      await drafts.ready;
      const old = readMade(text, { id, source: true });
      assert.equal(old.locked, true, which);
      assert.ok((await store.change(id, { name: 'Other' })).refused, which);
      const out = await store.saveFile(id);
      assert.equal(out.text, text, which);
      assert.deepEqual(writes, [], which);
      assert.equal(texts.made.get(id), text, which);
      assert.deepEqual(read(out.text).source, kept, which);
      assert.equal(Boolean(opens(kept).locked), false);
    } finally {
      drafts.stop();
      bindMade(runtime, host).stop();
    }
  }
});

const CAST = ['bit', 'clawd', 'duck', 'dog', 'cat', 'bee', 'jellyfish', 'spark', 'terminal', 'frog'];
const DESK = { id: 'desk', kind: 'edge', x1: 90, x2: 1110, y: 410, sit: false };
class Canvas extends LoggedCanvas {
  style = {};
  addEventListener() {}
  removeEventListener() {}
}
async function film(tree, ids, scene, seed) {
  const { startLive, design } = await load(tree, 'tools/live-runtime.mjs');
  const { arrive, travelTo } = await load(tree, 'engine/travel.js');
  const { FLOOR } = await load(tree, 'engine/world.js');
  const canvas = new Canvas(1200, 800, { counts: true });
  const page = await startLive({
    canvas, designs: Object.fromEntries(ids.map(id => [id, design(id)])), surfaces: [DESK],
    options: { companions: ids, alive: false, gatherings: 'never', size: 4, language: 'en' },
  });
  let rolls = 0;
  const random = randomFrom(seedOf(`${scene} ${seed}`));
  Math.random = () => { rolls++; return random(); };
  try {
    assert.ok(await page.until(() => ids.every(id => page.all[id].idle && !page.all[id].moving), 300));
    for (const [i, id] of ids.entries()) arrive(page.all[id], { ledge: FLOOR, dx: 480 + i * 95, rest: 'stand' });
    await page.step(4);
    const [id, partner] = ids, me = page.all[id], frames = [];
    let settled = false, failed, answer;
    if (scene === 'hop') {
      page.runtime.commands.run(me, async g => {
        try { answer = await travelTo({ ledge: FLOOR, dx: 620, rest: 'stand' }, g, 'hop'); }
        finally { settled = true; }
      });
    } else {
      if (scene === 'pointer') page.input({ type: 'move', x: 550, y: 755, pointerType: 'mouse' });
      page.runtime.showMe.play(id, scene, { with: partner }).then(
        result => { answer = result; settled = true; }, error => { failed = String(error); settled = true; },
      );
    }
    for (let frame = 0; frame < 3600 && (!settled || frame < 10); frame++) {
      emptyLog();
      await page.step(1, 25);
      frames.push([drawnSoFar(), rolls, ...ids.map(id => {
        const { x, y, s, jump, alpha, look } = page.all[id];
        return [x, y, s, jump, alpha, look.key];
      })]);
    }
    assert.ok(settled, `${ids} ${scene} settles`);
    assert.ok(frames.some(([drawing]) => !drawing.startsWith('0 ')), `${ids} ${scene} draws on the recording canvas`);
    assert.equal(failed, undefined);
    if (scene !== 'hop') assert.equal(answer?.played, true, `${ids} ${scene}: ${JSON.stringify(answer)}`);
    assert.deepEqual(page.errors, []);
    return frames;
  } finally {
    await page.stop();
  }
}

for (const scene of ['far', 'hop', 'pointer', 'fight.duel']) test(`Without own animations, ${scene} draws the same seeded frames as before`, { skip }, async t => {
  const old = await before(), failures = [];
  for (const [seed, id] of CAST.entries()) {
    const ids = scene === 'fight.duel' ? [id, CAST[(seed + 1) % CAST.length]] : [id];
    try {
      const expected = await film(old, ids, scene, seed);
      const actual = await film(root, ids, scene, seed);
      const difference = actual.findIndex((frame, i) => JSON.stringify(frame) !== JSON.stringify(expected[i]));
      assert.equal(difference, -1, `first differing frame ${difference + 1}`);
      assert.equal(actual.length, expected.length, 'the two actions take the same number of frames');
    } catch (error) {
      failures.push(`seed ${seed}, ${ids}: ${error.message}`);
    }
  }
  t.diagnostic('10 paired seeds');
  assert.deepEqual(failures, []);
});
