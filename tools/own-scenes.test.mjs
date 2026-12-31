// Animations with things in them that somebody makes for a companion (maker/own-scenes.js): what is unfinished, "Use it", the switch, names, Delete and
// Undo, on both hosts and in two windows.
//   node --test tools/own-scenes.test.mjs
import { settle } from './lib/skins-page.mjs';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tracked } from '../desktop/app/tracked.js';
import { readDraft, readKept, sceneWork, writeDraft } from '../engine/made-file.js';
import { openScenes } from '../engine/scene-gate.js';
import { writeScene } from '../engine/scene-file.js';
import { t as words } from '../ui/strings.js';
import { ID, put, small } from './lib/drawn-skins.mjs';
import { skinId } from './lib/made-skins.mjs';
import { quietly, world } from './lib/skin-hosts.mjs';
import { crossing } from './lib/skin-windows.mjs';

mock.timers.enable({ apis: ['setTimeout'] });
const { scene: SCENE } = JSON.parse(readFileSync(new URL('./scenes/up-on-a-block.scene.json', import.meta.url), 'utf8')), A = skinId(1), B = skinId(2);
// One with so many turns, which is what makes another one of it here.
const turns = (times, more = {}) => ({ ...structuredClone(SCENE), id: A, times, ...more }), bare = ({ name, off, ...its }) => its;
const blank = scene => { const its = structuredClone(scene), row = its.rows.find(({ is }) => is === 'thing'); row.pictures[0].art = row.pictures[0].art.map(line => '.'.repeat(line.length)); return its; };
const sceneIn = (w, id) => (w.made().has(id) ? readKept(w.made().get(id)).scene : null);
const said = ({ id, refused, became, on }) => (refused ? refused.code : [id, became, on].filter(one => one !== undefined));
async function sent(answer) { await settle(); mock.timers.tick(1000); await settle(); return answer; }

const both = (name, run) => { for (const kind of ['preview', 'app']) test(`${name} (${kind})`, () => quietly(async () => {
  const w = world(kind);
  try { await run(w, await w.open()); } finally { openScenes(false); for (const window of [...w.windows]) window.close(); }
})); };
// One that is kept, in this window.
async function having(window, scene = turns(1, { name: 'Tower' }), whose = 'bit') {
  await window.host.save(scene.id, writeScene({ for: whose, scene }), 0);
  await settle();
  return scene.id;
}

both('a new one is a draft after each step, and with “Use it” a file. Nothing is chosen in the settings', async (w, window) => {
  const { scenes, runtime } = window, before = JSON.stringify(runtime.getCompanion('bit')), { id, visit, from, editor } = await scenes.open('bit');
  assert.deepEqual([from, editor.scene, editor.for, editor.name, editor.design.name], ['new', null, 'bit', '', 'Bit']);
  assert.deepEqual([w.drafts().size, scenes.list('bit')], [0, { scenes: [], drafts: [] }]);
  assert.equal((await sent(scenes.keep('bit', visit, { ...turns(2), id }, ''))).id, id);
  const [[draft, text]] = w.drafts(), { version } = JSON.parse(text);
  assert.notEqual(draft, id);
  assert.deepEqual([version, readDraft(text)], [3, { kind: 'scene', name: null, was: null, source: sceneWork({ for: 'bit', scene: { ...turns(2), id } }) }]);
  assert.deepEqual(scenes.list('bit').drafts.map(({ id, name, as, locked, scene }) => [id, name, as, locked, scene.times]), [[id, null, 'idle', false, 2]]);
  assert.deepEqual([scenes.whose(), scenes.list('ghost').drafts], [['bit'], []]);

  const answer = await scenes.use('bit', visit, { scene: { ...turns(3), id }, name: 'Up there' });
  assert.deepEqual(said(answer), [id, 'kept']);
  await settle();
  assert.deepEqual([sceneIn(w, id), w.drafts().size], [{ ...turns(3), id, name: 'Up there' }, 0]);
  assert.deepEqual(scenes.list('bit').scenes.map(({ scene, ...row }) => row), [{ id, name: 'Up there', as: 'idle', on: true, draft: false, locked: false }]);
  assert.equal(JSON.stringify(runtime.getCompanion('bit')), before);
  // Opened again, it's the one that is kept, and with its own name.
  const again = await scenes.open('bit', { scene: id });
  assert.deepEqual([again.from, again.editor.name, again.editor.scene], ['kept', 'Up there', { ...bare(turns(3)), id, name: 'Up there' }]);
});

both('a draft renamed in another window keeps its name when editing continues', async (w, window) => {
  const { scenes } = window, other = await w.open(), { id, visit } = await scenes.open('bit');
  await sent(scenes.keep('bit', visit, turns(1, { id }), 'Tower'));
  await other.scenes.ready;
  assert.equal((await other.scenes.rename('bit', id, 'Lookout')).refused, undefined);
  const [[renamed, text]] = w.drafts();
  assert.equal(readDraft(text).name, 'Lookout');

  assert.equal((await sent(scenes.keep('bit', visit, turns(2, { id }), 'Tower'))).refused, undefined);
  assert.equal(w.drafts().get(renamed), text);
  assert.deepEqual([...w.drafts().values()].map(text => {
    const { name, source } = readDraft(text);
    return [name, source.scene.times];
  }), [['Lookout', 1], ['Tower', 2]]);
});

both('a name is kept as it was given, also the one that all of them have at first. Without one it gets a free one', async (w, window) => {
  const { scenes } = window, first = words('made.myAnimation');
  async function make(times, name) { const { id, visit } = await scenes.open('bit'), { refused } = await scenes.use('bit', visit, { scene: { ...turns(times), id }, name }); assert.equal(refused, undefined); return sceneIn(w, id).name; }
  assert.deepEqual([await make(1, null), await make(2, first), await make(3, ''), await make(4, `${first} 2`)], [first, first, `${first} 2`, `${first} 2`]);

  // A draft has it as it was given, too.
  const begun = await scenes.open('bit'), draftNamed = async name => { await sent(scenes.keep('bit', begun.visit, { ...turns(5), id: begun.id }, name)); return readDraft([...w.drafts().values()][0]).name; };
  assert.deepEqual([await draftNamed(''), await draftNamed(first), await draftNamed('')], [null, first, null]);
  await sent(scenes.discard('bit', begun.id));

  // The same work, but with that name given to it: that isn't what the kept one is called, so it stays unfinished, also at the next start.
  const one = await having(window), draft = skinId(50);
  await window.host.drafts.save(draft, writeDraft({ name: first, source: sceneWork({ for: 'bit', scene: turns(1) }) }), 0);
  const next = await w.restart();
  await next.scenes.ready; await settle();
  assert.deepEqual([[...w.drafts().keys()], next.scenes.list('bit').scenes.find(({ id }) => id === one).draft], [[draft], true]);
  // Without a name of its own it says nothing new, and goes.
  await next.host.drafts.remove(draft, (await next.host.drafts.list()).files[0].rev);
  await next.host.drafts.save(draft, writeDraft({ source: sceneWork({ for: 'bit', scene: turns(1) }) }), (await next.host.drafts.list()).files[0]?.rev ?? 0).catch(() => {});
  const last = await w.restart();
  await last.scenes.ready; await settle();
  assert.equal(last.scenes.list('bit').scenes.find(({ id }) => id === one).draft, false);
});

both('the switch is in its file. Two presses one right after the other both count, the last one last', async (w, window) => {
  const { scenes } = window, id = await having(window);
  assert.deepEqual(said(await scenes.turn('bit', id, false)), [id, false]);
  assert.deepEqual([sceneIn(w, id), scenes.list('bit').scenes[0].on], [turns(1, { name: 'Tower', off: true }), false]);
  for (const presses of [[true, false], [true, false, true], [true, true]]) {
    const answers = await Promise.all(presses.map(on => scenes.turn('bit', id, on)));
    assert.deepEqual(answers.map(said), presses.map(on => [id, on]));
    assert.equal(!sceneIn(w, id).off, presses.at(-1));
  }
  // A press beside a new name: both count.
  const [renamed, turned] = await Promise.all([scenes.rename('bit', id, 'Lookout'), scenes.turn('bit', id, false)]);
  assert.deepEqual([said(renamed), said(turned), sceneIn(w, id)], [[id], [id, false], turns(1, { name: 'Lookout', off: true })]);
  // Nothing to do, nothing written.
  const text = w.made().get(id), asked = window.asked.length;
  assert.deepEqual([said(await scenes.turn('bit', id, false)), window.asked.length, w.made().get(id)], [[id, false], asked, text]);
  assert.equal(said(await scenes.turn('bit', B, false)), 'gone');
});

both('when another window has changed it meanwhile, a press writes nothing over that. The next one works', async (w, window) => {
  const other = await w.open(), id = await having(window);
  await other.scenes.ready;
  let go;
  window.hook = (then, name) => (name === 'made.save' ? new Promise(resolve => { go = () => resolve(then()); }) : then());
  const first = window.scenes.turn('bit', id, false), second = window.scenes.turn('bit', id, true);
  await settle();
  assert.deepEqual(said(await other.scenes.rename('bit', id, 'Lookout')), [id]);
  window.hook = null; go();
  const [one, two] = await Promise.all([first, second]);
  assert.deepEqual([one.refused.code, one.refused.text, said(two)], ['changed', words('made.no.changed'), 'changed']);
  assert.deepEqual(sceneIn(w, id), turns(1, { name: 'Lookout' }));
  assert.deepEqual([said(await window.scenes.turn('bit', id, false)), sceneIn(w, id)], [[id, false], turns(1, { name: 'Lookout', off: true })]);
});

both('what can’t be saved is said, and it stays as it was', async (w, window) => {
  const { scenes } = window, id = await having(window);
  w.refuse.add('made.save');
  assert.equal((await scenes.turn('bit', id, false)).refused.code, 'write-failed');
  assert.deepEqual([scenes.list('bit').scenes[0].on, sceneIn(w, id)], [true, turns(1, { name: 'Tower' })]);
  w.refuse.clear();
  assert.deepEqual(said(await scenes.turn('bit', id, false)), [id, false]);
});

both('“Use it” leaves the switch as it is in the file by then, also when that changes right before it', async (w, window) => {
  const other = await w.open(), id = await having(window), { visit } = await window.scenes.open('bit', { scene: id });
  await other.scenes.ready;
  await sent(window.scenes.keep('bit', visit, { ...turns(2) }, 'Tower'));
  assert.deepEqual(said(await other.scenes.turn('bit', id, false)), [id, false]);
  assert.deepEqual([said(await window.scenes.use('bit', visit, { scene: turns(2), name: 'Tower' })), sceneIn(w, id)], [[id, 'kept'], turns(2, { name: 'Tower', off: true })]);

  // While it's being saved: that is refused, and goes by the newer file the second time.
  const again = await window.scenes.open('bit', { scene: id });
  let go;
  window.hook = (then, name) => (name === 'made.save' && !go ? new Promise(resolve => { go = () => resolve(then()); }) : then());
  const using = window.scenes.use('bit', again.visit, { scene: turns(3), name: 'Tower' });
  await settle();
  assert.equal(typeof go, 'function');
  assert.deepEqual(said(await other.scenes.turn('bit', id, true)), [id, true]);
  go();
  assert.deepEqual([said(await using), sceneIn(w, id)], [[id, 'kept'], turns(3, { name: 'Tower' })]);
  // An editor that says it's off changes nothing about that, either.
  assert.deepEqual([said(await window.scenes.use('bit', again.visit, { scene: turns(4, { off: true }), name: 'Tower' })), sceneIn(w, id)], [[id, 'kept'], turns(4, { name: 'Tower' })]);
});

both('changed by somebody else meanwhile, the work goes on as one of its own, and both are there', async (w, window) => {
  const other = await w.open(), id = await having(window), { visit } = await window.scenes.open('bit', { scene: id }), theirs = await other.scenes.open('bit', { scene: id });
  await sent(window.scenes.keep('bit', visit, turns(2), 'Tower'));
  assert.deepEqual(said(await other.scenes.use('bit', theirs.visit, { scene: turns(5), name: 'Tower' })), [id, 'kept']);
  const answer = await window.scenes.use('bit', visit, { scene: turns(2), name: 'Tower' });
  assert.deepEqual([answer.became, answer.from, answer.text], ['as-new', id, words('made.play.usedAsNew')]);
  assert.notEqual(answer.id, id);
  assert.deepEqual([sceneIn(w, id), sceneIn(w, answer.id)], [turns(5, { name: 'Tower' }), { ...turns(2, { name: 'Tower' }), id: answer.id }]);
});

both('a picture with nothing on it is kept as a draft like any other step, and isn’t used', async (w, window) => {
  const { scenes } = window, { id, visit } = await scenes.open('bit'), scene = { ...blank(turns(1)), id };
  const answer = await sent(scenes.use('bit', visit, { scene, name: 'Tower' }).then(answer => answer, error => error));
  assert.deepEqual([answer.refused.code, answer.refused.text], ['empty', words('editor.own.no.empty')]);
  assert.deepEqual([w.made().size, readDraft([...w.drafts().values()][0]).source.scene], [0, bare(scene)]);
  const next = await w.restart(), found = await next.scenes.open('bit', { scene: id });
  assert.deepEqual([found.from, found.editor.name, bare(found.editor.scene)], ['draft', 'Tower', bare(scene)]);
  // Nothing takes its place that couldn't be opened any more.
  const kept = [...w.drafts()];
  for (const wrong of [{ ...scene, later: 1 }, { ...scene, rows: [] }, { ...scene, times: 1000 }]) for (const answer of [await sent(next.scenes.keep('bit', found.visit, wrong, 'Tower')), await next.scenes.use('bit', found.visit, { scene: wrong, name: 'Tower' })]) assert.equal(answer.refused.code, 'failed');
  assert.deepEqual([...w.drafts()], kept);
  // With nothing left in it, what was begun goes. A draft that was there before stays.
  await sent(next.scenes.keep('bit', found.visit, null, null, 'none'));
  assert.deepEqual([...w.drafts()], kept);
  const begun = await next.scenes.open('bit');
  await sent(next.scenes.keep('bit', begun.visit, { ...turns(1), id: begun.id }, ''));
  assert.equal(w.drafts().size, 2);
  await sent(next.scenes.keep('bit', begun.visit, null, null, 'none'));
  assert.deepEqual([...w.drafts()], kept);
});

both('it goes with what is unfinished of it, and both come back, at most fifty of them on every way', async (w, window) => {
  const { scenes } = window, id = await having(window, turns(1, { name: 'Tower', off: true })), { visit } = await scenes.open('bit', { scene: id });
  await sent(scenes.keep('bit', visit, turns(2), 'Taller'));
  const texts = [w.made().get(id), [...w.drafts().values()]], gone = await scenes.remove('bit', id);
  assert.deepEqual([gone.id, w.made().size, w.drafts().size, scenes.list('bit').scenes], [id, 0, 0, []]);
  assert.equal((await scenes.restore('bit', id, gone.rev)).id, id);
  assert.deepEqual([w.made().get(id), [...w.drafts().values()]], texts);
  // Discarded, and that undone.
  assert.equal((await scenes.discard('bit', id)).id, id);
  assert.deepEqual([w.drafts().size, scenes.list('bit').scenes[0].draft], [0, false]);
  assert.equal((await scenes.undoDiscard('bit', id)).id, id);
  assert.deepEqual([...w.drafts().values()], texts[1]);

  const last = await scenes.remove('bit', id);
  for (let n = 0; n < 50; n++) await window.host.save(skinId(100 + n), writeScene({ for: n % 2 ? 'bit' : 'ghost', scene: turns(1, { id: skinId(100 + n), name: 'One' }) }), 0);
  await settle();
  const full = answer => assert.deepEqual([answer.refused?.code, w.made().size, w.drafts().size], ['too-many', 50, 0]);
  assert.equal(scenes.noMore().code, 'too-many');
  full(await scenes.restore('bit', id, last.rev));
  const { rows } = await window.drafts.deleted(), row = rows.find(one => one.kind === 'companion-scene' && one.id === id);
  full(await window.drafts.restoreDeleted(row));
  full(await window.made.restoreDeleted(row));
  // The same where nobody has asked for this part yet.
  const next = await w.restart(), theirs = async () => (await next.drafts.deleted()).rows.find(one => one.kind === 'companion-scene' && one.id === id);
  full(await next.drafts.restoreDeleted(await theirs()));
  await next.scenes.ready;
  const again = await theirs();
  full(await next.drafts.restoreDeleted(again));
  assert.equal((await next.scenes.remove('bit', skinId(101))).id, skinId(101));
  assert.equal((await next.drafts.restoreDeleted(again)).id, id);
  assert.deepEqual([w.made().get(id), [...w.drafts().values()].map(text => readDraft(text).source)], [texts[0], texts[1].map(text => readDraft(text).source)]);
});

both('one of a companion somebody made is a file of its own: it stays without that one, and nothing of it is lost', async (w, window) => {
  await put(window, small());
  const { scenes } = window;
  assert.deepEqual([scenes.canHave(ID), scenes.canHave('bit'), scenes.canHave('everyone'), scenes.canHave('nobody'), scenes.canHave(B)], [true, true, false, false, false]);
  const { id, visit } = await scenes.open(ID), companion = w.made().get(ID);
  assert.deepEqual(said(await scenes.use(ID, visit, { scene: { ...turns(1), id }, name: 'Tower' })), [id, 'kept']);
  assert.deepEqual([w.made().get(ID), JSON.parse(w.made().get(id)).for, scenes.whose()], [companion, ID, [ID]]);
  await sent(scenes.keep(ID, visit, { ...turns(2), id }, 'Tower'));
  const texts = [w.made().get(id), ...w.drafts().values()], gone = await window.drafts.remove(ID);
  assert.deepEqual([gone.id, w.made().get(id), ...w.drafts().values()], [ID, ...texts]);
  assert.deepEqual([scenes.canHave(ID), said(await scenes.open(ID, { scene: id })), scenes.list(ID).scenes.map(({ id, draft }) => [id, draft])], [false, 'gone', [[id, true]]]);
  // What is colored in an editor that is still open is kept all the same, and only “Use it” has to wait.
  await sent(scenes.keep(ID, visit, { ...turns(3), id }, 'Tower'));
  const using = sent(scenes.use(ID, visit, { scene: { ...turns(4), id }, name: 'Tower' }));
  await sent();
  assert.equal(said(await using), 'gone');
  assert.deepEqual([w.made().get(id), [...w.drafts().values()].map(text => readDraft(text).source.scene.times)], [texts[0], [4]]);
  assert.deepEqual(said(await scenes.turn(ID, id, false)), [id, false], 'it can be switched off, and deleted');
  assert.equal((await window.drafts.restore(ID, gone.rev)).id, ID);
  assert.deepEqual([said(await scenes.use(ID, visit, { scene: { ...turns(4), id }, name: 'Tower' })), sceneIn(w, id)], [[id, 'kept'], { ...turns(4, { name: 'Tower', off: true }), id }]);
  assert.equal(w.drafts().size, 0);
});

both('using a scene keeps the draft if its companion is deleted during the draft save', async (w, window) => {
  const other = await w.open();
  await put(window, small());
  await settle();
  const { scenes } = window, { id, visit } = await scenes.open(ID);
  const [answer, gone] = await crossing(window,
    () => scenes.use(ID, visit, { scene: turns(2, { id }), name: 'Tower' }), 'drafts.save',
    () => other.drafts.remove(ID));
  assert.equal(gone.id, ID);
  assert.deepEqual([said(answer), w.drafts().size, w.made().has(id)], ['gone', 1, false]);
});

both('retrying a scene write keeps the draft if its companion is deleted', async (w, window) => {
  const other = await w.open();
  await put(window, small());
  const id = await having(window, turns(1, { name: 'Tower' }), ID);
  const { scenes } = window, { visit } = await scenes.open(ID, { scene: id });
  const [answer, gone] = await crossing(window,
    () => scenes.use(ID, visit, { scene: turns(2), name: 'Tower' }), 'made.save', async () => {
      assert.deepEqual(said(await other.scenes.turn(ID, id, false)), [id, false]);
      return other.drafts.remove(ID);
    });
  assert.equal(gone.id, ID);
  assert.deepEqual([said(answer), w.drafts().size, sceneIn(w, id).times, sceneIn(w, id).off], ['gone', 1, 1, true]);
});

both('as a file it goes out only when they are open, exactly as it is kept', async (w, window) => {
  const { scenes } = window, id = await having(window);
  assert.deepEqual([scenes.canSave('bit', id), (await scenes.saveFile('bit', id)).refused], [false, { code: 'newer', text: words('made.save.no.newer') }]);
  openScenes(true);
  assert.equal(scenes.canSave('bit', id), true);
  const out = await scenes.saveFile('bit', id);
  if (w.app) assert.deepEqual([out.saved, w.app.savedAs], [true, [w.made().get(id)]]); else assert.deepEqual(out, { id, text: w.made().get(id), file: 'Tower.scene.json' });
  const { id: begun, visit } = await scenes.open('bit');
  await sent(scenes.keep('bit', visit, { ...turns(2), id: begun }, 'Half'));
  assert.deepEqual((await scenes.saveFile('bit', begun)).refused, { code: 'unfinished', text: words('made.play.no.unfinished', { name: 'Half' }) });
  assert.equal(said(await scenes.turn('bit', begun, false)), 'unfinished');
});

both('a window that closes hears of what isn’t kept yet', async (w, window) => {
  const { scenes } = window, its = tracked(scenes, { kind: 'companion-scene', list: 'scenes', unnamed: 'made.myAnimation' }, { track: (_, job) => job, text: words });
  await scenes.ready;
  assert.deepEqual([scenes.unsent(), its.notKept()], [[], []]);
  w.refuse.add('drafts.save');
  const { id, visit } = await scenes.open('bit'), keeping = scenes.keep('bit', visit, { ...turns(1), id }, '');
  assert.deepEqual(scenes.unsent().map(one => [one.for, one.id, one.text]), [['bit', id, null]]);
  await sent();
  const { refused } = await keeping;
  assert.deepEqual([refused.code, its.notKept()], ['write-failed', [{ about: words('made.myAnimation'), why: refused.text, of: `bit ${id}` }]]);
  assert.deepEqual((await scenes.flush()).map(one => one.id), [id]);
  w.refuse.clear();
  assert.deepEqual([await scenes.flush(), its.notKept(), w.drafts().size], [[], [], 1]);
});

both('one whose draft says more than this version knows isn’t opened, and nothing of it changes', async (w, window) => {
  const id = await having(window), draft = skinId(60), text = JSON.stringify({ format: 'companion-draft', version: 3, name: 'Later', was: null, source: { ...sceneWork({ for: 'bit', scene: turns(2) }), scene: { ...bare(turns(2)), mood: 'happy' } } });
  if (w.app) w.drafts().set(draft, text); else return;
  const next = await w.restart(), { scenes } = next;
  await scenes.ready; await settle();
  assert.deepEqual([w.drafts().get(draft), sceneIn(w, id).times], [text, 1]);
  assert.deepEqual(next.drafts.unfinished().map(({ kind, name, locked }) => [kind, name, locked]), [['companion-scene', 'Later', true]]);
});
