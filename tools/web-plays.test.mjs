// A companion with animations of its own ("plays" in its design) on the website: its own file brings the code that plays
// them (engine/plays-here.js), and nobody else's page gets it. None of ours has any, so one is made here and put into a copy
// of the repository for the real build (web/build.mjs). Nothing in this file may load engine/plays.js itself.
//   node --test tools/web-plays.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startLive } from './live-runtime.mjs';
import { art } from './lib/hostile-designs.mjs';
import { registerAbilities, registerDesigns } from '../engine/abilities.js';
import { makeCompanion } from '../engine/companion.js';
import { playsFor } from '../engine/plays-here.js';
import { FLOOR } from '../engine/world.js';
import { walkOn } from '../engine/travel.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOP = 'my-000000000001', STROLL = 'my-000000000002';
const pictures = (id, w, h) => Object.fromEntries(['b', 'c'].map((letter, i) => [`${id}-${i}`, { art: art(w, h, letter), arms: false, legs: [], hanging: false }]));
const WREN = { id: 'wren', name: 'Wren', group: 'Critters', about: 'Made for a test', moves: { walk: 'profile', sleep: 'sit', attack: 'sword' },
  body: { kind: 'art', art: art(8, 7, 'a'), palette: { a: '#3F8F6B', b: '#FF5FA2', c: '#F0E0A0' }, eyes: { style: 'none', at: [] }, legs: { cols: [2, 5], color: '#E08020' },
    variants: pictures(HOP, 12, 10), side: { art: art(8, 7, 'a'), eyes: [], legs: [2, 5], variants: pictures(STROLL, 10, 9) } },
  plays: [{ id: HOP, label: 'Hop', as: 'idle', view: 'front', times: 2, steps: [[`${HOP}-0`, 200], [`${HOP}-1`, 200]] },
    { id: STROLL, label: 'Stroll', as: 'walk', view: 'side', stride: 4, steps: [[`${STROLL}-0`, 100], [`${STROLL}-1`, 100]] }] };

// The website built from the repository with these companions besides ours: { parts: its folder, files, sources(file) }.
function build(t, more, only) {
  const folder = mkdtempSync(path.join(tmpdir(), 'web-plays-')), tree = path.join(folder, 'tree');
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(path.join(tree, 'companions'), { recursive: true });
  for (const part of ['engine', 'runtime', 'ui', 'web', 'tools/licenses.mjs']) cpSync(path.join(ROOT, part), path.join(tree, part), { recursive: true, filter: from => !/node_modules|web[\\/](dist|demo|test)/.test(path.relative(ROOT, from)) });
  for (const same of ['i18n', 'LICENSE', 'NOTICE.md', 'web/node_modules']) symlinkSync(path.join(ROOT, same), path.join(tree, same));
  const ours = readdirSync(path.join(ROOT, 'companions'), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name);
  for (const id of ours) symlinkSync(path.join(ROOT, 'companions', id), path.join(tree, 'companions', id));
  for (const design of more) { mkdirSync(path.join(tree, 'companions', design.id)); writeFileSync(path.join(tree, 'companions', design.id, 'design.json'), JSON.stringify(design)); }
  writeFileSync(path.join(tree, 'companions/index.json'), JSON.stringify([...ours, ...more.map(({ id }) => id)]));
  execFileSync(process.execPath, ['web/build.mjs', '--only', only.join(), '--out', path.join(folder, 'c.js')], { cwd: tree, stdio: ['ignore', 'ignore', 'inherit'] });
  const parts = path.join(folder, 'companions'), files = readdirSync(parts).filter(name => name.endsWith('.js'));
  return { parts, files, fileOf: name => files.find(file => file.startsWith(name + '-')),
    sources: file => JSON.parse(readFileSync(path.join(file === 'c.js' ? folder : parts, file + '.map'), 'utf8')).sources.map(source => source.slice(source.lastIndexOf('/tree/') + 6)) };
}
const PLAYING = ['engine/plays.js', 'engine/play-pictures.js', 'engine/at-rest.js'];

test('without the code for them a companion with animations of its own is an error that says what is missing', () => {
  assert.equal(playsFor({ id: 'bit' }), null);
  assert.throws(() => playsFor(WREN), /engine\/plays\.js isn't loaded/, '(or something in this file loads it)');
  assert.throws(() => makeCompanion(WREN, 4), /engine\/plays\.js isn't loaded/, 'at once, not when it first walks');
});

test('a companion with animations of its own brings what plays them, the script and the others go without, and they play', async t => {
  const { parts, files, fileOf, sources } = build(t, [WREN], ['bit', 'wren']);
  assert.deepEqual(sources('c.js').filter(source => PLAYING.includes(source)), [], 'not in the script');
  // Who gets it: the files that hold it, and those that import one of them. (What a page needs for companions it brings itself
  // is built apart from all the rest: web/build.mjs.)
  const holding = files.filter(file => !file.startsWith('made-') && sources(file).some(source => PLAYING.includes(source)));
  assert.equal(holding.length, 1, 'one copy of it');
  const text = file => readFileSync(path.join(parts, file), 'utf8'), bringing = files.filter(file => holding.includes(file) || holding.some(one => text(file).includes(one)));
  assert.deepEqual(bringing.filter(file => !file.startsWith('shared-')).sort(), [fileOf('designs'), fileOf('wren')].sort());

  // The files take the engine from the script: here it's the repository's.
  const modules = globalThis[Symbol.for('companions.modules')] = {};
  t.after(() => { delete globalThis[Symbol.for('companions.modules')]; });
  for (const file of files) for (const [, name] of text(file).matchAll(/\?\.\["((?:engine|runtime|ui)\/[\w/-]+\.js)"\]/g)) modules[name] ??= await import(`../${name}`);
  assert.deepEqual(PLAYING.filter(name => name in modules), [], 'nor does any file ask the script for it');
  const part = name => import(pathToFileURL(path.join(parts, fileOf(name))));
  // As the script loads them (web/build.mjs): a menu's designs first, then the companion's own file.
  async function load(ids, { moves = false } = {}) {
    if (!moves) { const all = (await part('designs')).default; return Object.fromEntries(ids.map(id => [id, all[id]])); }
    const found = {};
    for (const id of ids) { const one = await part(id); registerDesigns(one.extra); registerAbilities(one.abilities); found[id] = one.design; }
    return found;
  }
  for (const menuFirst of [false, true]) {
    const live = await startLive({ designs: {}, catalog: ['bit', 'wren'].map(id => ({ id, name: id })), load, options: { companions: [], alive: false, gatherings: 'never', size: 4 } });
    try {
      const { runtime, all, until } = live;
      if (menuFirst) await runtime.ready(['wren'], { moves: false });
      await runtime.setOnScreen('wren', true);
      const me = all.wren;
      assert.ok(await until(() => me.idle));
      const seen = async done => { const looks = []; assert.ok(await until(() => { if (me.pose.variant !== looks.at(-1)) looks.push(me.pose.variant); return done(); })); return looks.filter(Boolean); };
      let answer = null;
      runtime.showMe.play('wren', `wren.${HOP}`).then(said => { answer = said; });
      assert.deepEqual(await seen(() => answer), [0, 1, 0, 1].map(i => `${HOP}-${i}`));
      assert.deepEqual([answer, me.pose.variant], [{ played: true, reason: null }, null]);
      const { x } = me;
      runtime.commands.run(me, g => walkOn(FLOOR, x + 40 * me.s, g));
      const looks = await seen(() => me.x >= x + 39 * me.s && me.idle);
      assert.ok(looks.length > 4 && looks.every((look, i) => look === `${STROLL}-${i % 2}`), looks.join());
      assert.deepEqual([live.errors, live.failed()], [[], []]);
    } finally { await live.stop(); }
  }
});
