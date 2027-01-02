// The website's script goes without babies (engine/babies.js): it has web/babies-later.js in their place, and the file of a companion that
// has some brings the real ones. Which files have what, and that they come, follow and go with the script's own engine.
// Run: node --test tools/babies-later.test.mjs
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { design } from './live-runtime.mjs';
import * as real from '../engine/babies.js';
import { buildWith } from './lib/build-with.mjs';

const ROOT = new URL('..', import.meta.url).href, SHARED = Symbol.for('companions.modules');
// What came stays. So each world has an engine and a runtime of its own: a module that is imported with "?own=1" passes that on to all it
// imports, and has the website's stand-in.
registerHooks({ resolve(specifier, context, next) {
  const found = next(specifier, context), own = context.parentURL && new URL(context.parentURL).search;
  if (!own?.startsWith('?own=') || !found.url.startsWith(ROOT) && !found.url.includes('/web-plays-')) return found;
  return { ...found, url: (found.url === ROOT + 'engine/babies.js' ? ROOT + 'web/babies-later.js' : found.url) + own };
} });
let live = null;
afterEach(async () => { await live?.stop(); live = null; delete globalThis[SHARED]; });

test('only the file of a companion that has babies brings them, by the names the script hands on', async t => {
  const index = JSON.parse(readFileSync(new URL('companions/index.json', ROOT), 'utf8')), having = index.filter(id => design(id).babies);
  assert.deepEqual(having, ['clawd']);
  const { files, parts, sources, fileOf } = buildWith(t, [], ['bit', 'clawd', 'duck']);
  assert.deepEqual(files.filter(file => sources(file).includes('engine/babies.js')), [fileOf('clawd')]);
  assert.deepEqual(['engine/babies.js', 'web/babies-later.js'].map(file => sources('c.js').includes(file)), [false, true]);
  const { takeBabies, ...handed } = await import('../web/babies-later.js');
  assert.deepEqual([Object.keys(handed).sort(), typeof takeBabies], [Object.keys(real).sort(), 'function']);

  // They come from that file, and live on the page's own stage.
  const own = '?own=1', load = file => import(`../${file}${own}`), { startLive } = await import('./live-runtime.mjs' + own);
  live = await startLive({ designs: Object.fromEntries(['clawd', 'duck'].map(id => [id, design(id)])), options: { companions: ['clawd', 'duck'], alive: false, gatherings: 'never' } });
  const { clawd, duck } = live.all, { spawnBabies } = await load('engine/acts.js'), modules = globalThis[SHARED] = {};
  await live.step(20);                                     // (nobody misses them before)
  for (const file of files) for (const [, name] of readFileSync(path.join(parts, file), 'utf8').matchAll(/\?\.\["((?:engine|runtime)\/[\w/-]+\.js)"\]/g)) modules[name] ??= await load(name);
  (await load('web/babies-later.js')).takeBabies((await import(pathToFileURL(path.join(parts, fileOf('clawd'))).href + own)).babies);
  live.runtime.commands.run(clawd, spawnBabies);
  assert.ok(await live.until(() => clawd.idle && clawd.babies.length > 1), 'there they are');
  const first = clawd.babies.map(({ c }) => c), before = first.map(c => c.x), far = clawd.x < 600 ? 1000 : 200;
  const { travelTo } = await load('engine/travel.js'), { FLOOR } = await load('engine/world.js');
  live.runtime.commands.run(clawd, g => travelTo({ ledge: FLOOR, dx: far - FLOOR.geom().x1, rest: 'stand' }, g, 'walk'));
  await live.step(150);
  assert.ok(first.every((c, i) => Math.abs(c.x - before[i]) > 50), 'they go along with it');
  assert.ok(await live.until(() => !clawd.babies.length, 2500), 'and after a while they are off');
  assert.deepEqual([duck.babies, live.errors, live.failed()], [[], [], []]);
});
