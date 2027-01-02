// A companion with animations of its own ("plays" in its design) on the website: its own file brings the code that plays
// them (engine/plays-here.js), and nobody else's page gets it. None of ours has any, so one is made here and put into a copy
// of the repository for the real build (web/build.mjs). Nothing in this file may load engine/plays.js itself.
//   node --test tools/web-plays.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import './lib/without-own.mjs';                               // (first: as on a website, nothing here brings the player by itself)
import { startLive, design } from './live-runtime.mjs';
import { art } from './lib/hostile-designs.mjs';
import { buildWith } from './lib/build-with.mjs';
import { registerAbilities, registerDesigns } from '../engine/abilities.js';
import { makeCompanion } from '../engine/companion.js';
import { playsFor } from '../engine/plays-here.js';
import { FLOOR } from '../engine/world.js';
import { walkOn } from '../engine/travel.js';

const HOP = 'my-000000000001', STROLL = 'my-000000000002';
const pictures = (id, w, h) => Object.fromEntries(['b', 'c'].map((letter, i) => [`${id}-${i}`, { art: art(w, h, letter), arms: false, legs: [], hanging: false }]));
const WREN = { id: 'wren', name: 'Wren', group: 'Critters', about: 'Made for a test', moves: { walk: 'profile', sleep: 'sit', attack: 'sword' },
  body: { kind: 'art', art: art(8, 7, 'a'), palette: { a: '#3F8F6B', b: '#FF5FA2', c: '#F0E0A0' }, eyes: { style: 'none', at: [] }, legs: { cols: [2, 5], color: '#E08020' },
    variants: pictures(HOP, 12, 10), side: { art: art(8, 7, 'a'), eyes: [], legs: [2, 5], variants: pictures(STROLL, 10, 9) } },
  plays: [{ id: HOP, label: 'Hop', as: 'idle', view: 'front', times: 2, steps: [[`${HOP}-0`, 200], [`${HOP}-1`, 200]] },
    { id: STROLL, label: 'Stroll', as: 'walk', view: 'side', stride: 4, steps: [[`${STROLL}-0`, 100], [`${STROLL}-1`, 100]] }] };

const PLAYING = ['engine/plays.js', 'engine/play-pictures.js', 'engine/at-rest.js'];

test('without the code for them a companion with animations of its own is an error that says what is missing', () => {
  assert.equal(playsFor({ id: 'bit' }), null);
  assert.throws(() => playsFor(WREN), /engine\/plays\.js isn't loaded/, '(or something in this file loads it)');
  assert.throws(() => makeCompanion(WREN, 4), /engine\/plays\.js isn't loaded/, 'at once, not when it first walks');
});

test('a companion with animations of its own brings what plays them, the script and the others go without, and they play', async t => {
  const { parts, files, fileOf, sources } = buildWith(t, [WREN], ['bit', 'wren']);
  assert.deepEqual(sources('c.js').filter(source => PLAYING.includes(source)), [], 'not in the script');
  assert.ok(!readFileSync(path.join(parts, '..', 'c.js'), 'utf8').includes('jetOld'), 'the embed leaves out the comparison jetpack');
  // Who gets it: the files that hold it, and those that import one of them. (What a page needs for companions it brings itself
  // is built apart from all the rest: web/build.mjs.)
  const holding = files.filter(file => !file.startsWith('made-') && sources(file).some(source => PLAYING.includes(source)));
  assert.equal(holding.length, 1, 'one copy of it');
  const text = file => readFileSync(path.join(parts, file), 'utf8'), bringing = files.filter(file => holding.includes(file) || holding.some(one => text(file).includes(one)));
  const alone = files.filter(file => file.startsWith('designs-')), hers = alone.filter(file => text(file).includes('name:"Wren"'));
  assert.deepEqual([alone.length, hers.length], [2, 1], "Bit's design is in another file than hers");
  assert.deepEqual(bringing.filter(file => !file.startsWith('shared-')).sort(), [...hers, fileOf('wren')].sort());

  // The files take the engine from the script: here it's the repository's.
  const modules = globalThis[Symbol.for('companions.modules')] = {};
  t.after(() => { delete globalThis[Symbol.for('companions.modules')]; });
  for (const file of files) for (const [, name] of text(file).matchAll(/\?\.\["((?:engine|runtime|ui)\/[\w/-]+\.js)"\]/g)) modules[name] ??= await import(`../${name}`);
  assert.deepEqual(PLAYING.filter(name => name in modules), [], 'nor does any file ask the script for it');
  const bring = file => import(pathToFileURL(path.join(parts, file))), part = name => bring(fileOf(name));
  // As the script loads them (web/build.mjs): a menu's designs first, then the companion's own file.
  async function load(ids, { moves = false } = {}) {
    if (!moves) { const all = Object.assign({}, ...(await Promise.all(alone.map(bring))).map(one => one.default)); return Object.fromEntries(ids.map(id => [id, all[id]])); }
    const found = {};
    for (const id of ids) { const one = await part(id); registerDesigns(one.extra); registerAbilities(one.abilities); found[id] = one.design; }
    return found;
  }
  for (const menuFirst of [false, true]) {
    const mode = menuFirst ? 'ambient' : null;
    const live = await startLive({ designs: {}, catalog: ['bit', 'wren'].map(id => ({ id, name: id })), load, options: { mode, companions: [], alive: false, gatherings: 'never', size: 4 } });
    try {
      const { runtime, all, until } = live;
      if (menuFirst) await runtime.ready(['wren'], { moves: false });
      await runtime.setOnScreen('wren', true);
      const me = all.wren;
      assert.ok(await until(() => me.idle));
      if (mode) {
        const { records } = await part('modes');
        assert.equal(runtime.inspect.mode, 'ambient');
        assert.equal(records.admit(me, `wren.${HOP}`)?.size, 'small');
      }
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

test('a website, which has no files somebody made, keeps which of them were picked and switched off, and does by itself what it always did', async () => {
  const plays = { walk: HOP, sleep: STROLL }, does = { [`bit.${HOP}`]: false, lounge: false }, bit = design('bit');
  const live = await startLive({ designs: { bit }, options: { alive: false, gatherings: 'never', companions: ['bit'] }, saved: { 'companion.bit': JSON.stringify({ plays, does }) } });
  try {
    const { runtime, all, saved } = live;
    runtime.setCompanion('bit', { size: 1 });
    const kept = JSON.parse(saved.get('companion.bit'));
    assert.deepEqual([kept.plays, kept.does, kept.size], [plays, does, 1]);
    assert.ok(all.bit.design === runtime.baseOf('bit') && !('plays' in all.bit.design));
    assert.equal(runtime.baseOf('nobody'), null);
    assert.throws(() => runtime.setOwn('bit', { animations: [] }), /isn't in the website's script/);
    let answer = null;
    runtime.showMe.play('bit', 'near').then(a => { answer = a; });
    assert.ok(await live.until(() => answer));
    assert.deepEqual([answer.played, live.failed(), live.errors], [true, [], []]);
  } finally { await live.stop(); }
});
