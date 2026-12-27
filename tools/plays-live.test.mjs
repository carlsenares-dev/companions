// A person's own animations from a kept file into a running runtime (runtime/made.js): read, shown among the
// companion's own things, played on request (runtime/showme.js), and changed while they play.
//   node --test tools/plays-live.test.mjs
import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design as ours } from './live-runtime.mjs';
import { BITE, DANCE, PLAYED, WALK, plain } from './lib/hostile-designs.mjs';
import { actionsFor } from '../engine/catalog.js';
import { importedBy, makersOf } from './lib/imported.mjs';
import { readMade, writeMade } from '../engine/made-file.js';
import { bindMade } from '../runtime/made.js';

const id = 'my-robin0000001', name = `${id}.${DANCE}`;
const fileOf = (design, of = id) => writeMade({ design: { group: 'Yours', ...design, id: of } });
let live, made, tell, rev = 0;
beforeEach(async () => {
  live = await startLive({ designs: { bit: ours('bit') }, options: { alive: false, gatherings: 'never', companions: ['bit'] } });
  made = bindMade(live.runtime, { subscribe: fn => { tell = fn; return () => {}; }, list: async () => ({ rev: ++rev, files: [] }) });
  await made.ready;
});
afterEach(async () => { await live.stop(); });
// Kept anew by its host; steps until the runtime shows it.
async function keep(design, of = id) {
  tell({ id: of, rev: ++rev, text: fileOf(design, of) });
  let done = false;
  made.settled(of).then(() => { done = true; });
  for (let i = 0; i < 400 && !done; i++) await live.step();
  assert.ok(done && made.shown(of), JSON.stringify(made.problems()));
  return live.all[of];
}
// Plays one on request: { played, reason, looks: the pictures that were seen }.
async function show(key, each = () => {}, of = id) {
  const looks = new Set();
  let answer = null;
  live.runtime.showMe.play(of, key).then(a => { answer = a; });
  for (let i = 0; i < 4000 && !answer; i++) { await live.step(); const { variant } = live.all[of].pose; if (variant?.startsWith('my-')) looks.add(variant); each(i, looks); }
  return { ...answer, looks: [...looks].sort() };
}
const pictures = play => PLAYED.plays.find(p => p.id === play).steps.map(([look]) => look).filter((look, i, all) => all.indexOf(look) === i).sort();

test('kept with its companion, it is among its own things, and nothing in the file is more than before', async () => {
  const { design, locked } = readMade(fileOf(PLAYED), { id, source: true });
  assert.deepEqual([design.plays, locked], [PLAYED.plays, undefined]);
  assert.ok(!JSON.stringify(design.moves).includes('my-'));
  const me = await keep(PLAYED), entry = live.runtime.showMe.list(id).find(e => e.key === name);
  assert.deepEqual(me.design.moves.idle, [...PLAYED.moves.idle, name]);
  assert.ok(entry, 'Show me has it');
  assert.deepEqual([live.failed(), live.errors], [[], []]);
});

test('each plays where its moment is', async () => {
  await keep(PLAYED);
  await live.runtime.setOnScreen(id, true);
  for (const [key, play] of [[name, DANCE], ['pests:bug', BITE], ['near', WALK]]) {
    const got = await show(key);
    assert.equal(got.played, true, `${key}: ${got.reason}`);
    assert.deepEqual(got.looks, pictures(play), key);
    assert.equal(live.all[id].pose.variant, null, key);
  }
  assert.deepEqual([live.failed(), live.errors], [[], []]);
});

test('one that is on screen without any gets its first: it stays there, nothing starts again, and it plays', async () => {
  await keep(plain());
  await live.runtime.setOnScreen(id, true);
  for (let i = 0; i < 60; i++) await live.step();
  await keep(PLAYED);
  assert.ok(live.runtime.inspect.cast.includes(live.all[id]), 'still on screen');
  const got = await show(name);
  assert.deepEqual([got.played, got.looks, live.failed(), live.errors], [true, pictures(DANCE), [], []]);
});

// A companion that was kept a second time ("Keep both", a copy) has animations with the same ids as the first.
test('two companions whose animations have the same ids play each their own, also after one of them changes or goes', async () => {
  const other = 'my-robin0000002', theirs = `${other}.${DANCE}`, turned = [...pictures(DANCE)].reverse();
  // The other one has only a single picture in it, and another name.
  const plays = PLAYED.plays.map(play => (play.id === DANCE ? { ...play, label: 'Other dance', steps: [[turned[0], 200]] } : play)), second = { ...PLAYED, name: 'Robin two', plays };
  assert.notDeepEqual([turned[0]], pictures(DANCE));
  await keep(PLAYED);
  await keep(second, other);
  await live.runtime.setOnScreen(id, true);
  await live.runtime.setOnScreen(other, true);
  const labels = () => [[id, name], [other, theirs]].map(([of, key]) => actionsFor(live.all[of].design).find(one => one.id === key)?.label);
  assert.deepEqual(labels(), [PLAYED.plays.find(({ id: play }) => play === DANCE).label, 'Other dance']);
  const each = async () => [(await show(name)).looks, (await show(theirs, undefined, other)).looks];
  assert.deepEqual(await each(), [pictures(DANCE), [turned[0]]]);
  // The first one is kept anew: the other's is still its own.
  await keep({ ...PLAYED, name: 'Robin three' });
  assert.deepEqual(await each(), [pictures(DANCE), [turned[0]]]);
  // It goes, and the other one goes on having its own.
  tell({ id, rev: ++rev, text: null });
  for (let i = 0; i < 400 && live.all[id]; i++) await live.step();
  assert.ok(!live.all[id]);
  assert.deepEqual((await show(theirs, undefined, other)).looks, [turned[0]]);
  assert.deepEqual([live.failed(), live.errors], [[], []]);
});

// The engine doesn't load what plays them (engine/plays-here.js), so each page that makes a runtime has it from its start:
// a first animation can come at any time. On a website it comes with the companions' own files and with what brings a
// person's own ones (web/parts.mjs).
test('each page that makes a runtime has what plays them from its start, or gets it with the companion', () => {
  const pages = ['desktop/app', 'maker', 'preview', 'ui', 'web'].flatMap(makersOf);
  assert.deepEqual(pages.sort(), ['desktop/app/overlay.js', 'desktop/app/settings.js', 'maker/scene-show.js', 'maker/stage-show.js', 'preview/main.js', 'preview/picker.js', 'web/embed.js']);
  // (preview/picker.js is for checking the grid to choose from: small pictures of who stands still, and nobody is on screen.
  // The website's build puts a few empty functions in place of what follows a person's own skins and animations: WITHOUT_OWN in
  // web/parts.mjs, and tools/web-build.test.mjs looks at what comes out.)
  const without = file => new Set(file === 'web/embed.js' ? ['runtime/follow-own.js'] : []);
  assert.deepEqual(pages.filter(file => !importedBy(file, without(file)).has('engine/plays.js')), ['preview/picker.js', 'web/embed.js']);
});

test('another drawing or none in the middle of one: the new design is there at once, without the old picture', async () => {
  await keep(PLAYED);
  await live.runtime.setOnScreen(id, true);
  let kept = null;
  await show(name, (i, looks) => { if (looks.size && !kept) kept = tell({ id, rev: ++rev, text: fileOf(plain()) }) ?? true; });
  assert.ok(kept, 'a picture was on');
  for (let i = 0; i < 60; i++) await live.step();
  const me = live.all[id];
  assert.deepEqual([me.design.plays, me.pose.variant, live.failed(), live.errors], [undefined, null, [], []]);
  // Its name is still known to the engine then, and does nothing.
  assert.equal((await show(name)).played, false);
});

test('one that rests in the skin worn says so', async () => {
  const me = await keep(PLAYED);
  await live.runtime.setOnScreen(id, true);
  me.design.plays = me.design.plays.map(play => ({ ...play, notIn: ['robin'] }));
  live.runtime.setCompanion(id, { skin: 'robin' });
  await live.step(5);
  assert.deepEqual(await show(name), { played: false, reason: 'skin', looks: [] });
  live.runtime.setCompanion(id, { skin: 'original' });
  await live.step(5);
  assert.equal((await show(name)).played, true);
});
