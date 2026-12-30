// One skin or one animation somebody made, saved as a file of its own (saveFile of maker/own-skins.js and maker/own-animations.js), and taken
// in by somebody else (takeIn in maker/companions.js). On the rules of both hosts.
//   node --test tools/own-saved.test.mjs
import { colored, settle, skinWindows } from './lib/skin-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { ID, NAME, put, small, tinted } from './lib/drawn-skins.mjs';
import { flat, given } from './lib/made-plays.mjs';
import { madeId, moved } from './lib/play-windows.mjs';
import { quietly, world as worldOf } from './lib/skin-hosts.mjs';
import { design } from './live-runtime.mjs';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { MOST_OF, bindMade } from '../runtime/made.js';
import { effective } from '../runtime/own.js';
import { addSkin } from '../maker/source.js';
import { STRINGS } from '../ui/strings.js';
import { createOwnName } from '../ui/own-name.js';
import { createHistory } from '../ui/menu/history.js';

mock.timers.enable({ apis: ['setTimeout'] });
const pass = async ms => { mock.timers.tick(ms); await settle(); };
const ready = async window => { await window.animations.ready; return window; };   // (they are only there once somebody asks for them)
const words = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
const A = madeId(1), B = madeId(2), NOBODY = madeId(9);
const FORMATS = { skins: 'companion-skin', animations: 'companion-animation' }, UNFINISHED = { skins: 'made.skin.no.unfinished', animations: 'made.play.no.unfinished' };
const textOf = (kind, n, id, name, { of = 'bit', as = 'walk' } = {}) => (kind === 'skins' ? writeSkin({ for: of, skin: colored(n, id, name) }) : writeAnimation({ for: of, ...moved(n, id, as, name) }));

// On the rules of both hosts, for both kinds. at: { w, window, kind, its: what is tried, isApp }, and
//   write(id, text)      that text is what the host keeps for this one from now on
//   step(id, n, name)    a step in the editor of this one, kept as unfinished
//   save(of, id)         saveFile: { refused }, or { file, text } as it went out (the app writes it itself, and is told only the id)
//   asked()              the ids the app was asked to save
function each(name, run, { kinds = ['skins', 'animations'], hosts = ['preview', 'app'] } = {}) {
  for (const host of hosts) for (const kind of kinds) test(`${name} (${kind}, ${host})`, async t => {
    const w = worldOf(host), isApp = host === 'app', out = [];
    t.after(() => { for (const window of [...w.windows]) window.close(); });
    if (isApp) w.app.answers.save_as_file = ({ id }) => { out.push(w.made().get(id)); return 'saved'; };
    const window = await ready(await w.open()), its = window[kind], files = bindMade(window.runtime, window.host);
    await quietly(() => run({ w, window, kind, its, isApp,
      async write(id, text) { await window.host.save(id, text, files.rev(id)); await settle(); },
      async step(id, n, title) { const kept = its.keep('bit', id, kind === 'skins' ? colored(n, id, title || 'X') : moved(n, id, 'walk', title || 'X'), title); await pass(800); return kept; },
      async save(of, id) {
        const { refused, ...answer } = await its.saveFile(of, id);
        if (refused) return { refused };
        assert.deepEqual(answer, isApp ? { id, saved: true } : { id, text: answer.text, file: answer.file });
        return isApp ? { text: out.at(-1) } : { text: answer.text, file: answer.file };
      },
      asked: () => window.asked.filter(([what]) => what === 'made.saveFile').map(([, id]) => id) }));
  });
}

each('Undo and Redo follow the two names separately, also when a draft begins later', async ({ its, kind, write, step }) => {
  const history = createHistory(), find = () => its.list('bit')[kind][0];
  let calls = 0;
  const things = { rename(...args) { calls++; return its.rename(...args); } };
  const menu = createOwnName({ things, during: p => p, once: f => f, find, hasPage: () => true,
    did: history.add, forget() {}, redraw() {}, fail: assert.fail });
  const rename = name => menu.rename({ ...find(), for: 'bit' }, name);
  const names = () => [find().name, its.asItIs('bit', A).unfinished.name];
  await write(A, textOf(kind, 1, A, 'Sun'));
  await rename('Moon');
  await its.open('bit', { [kind.slice(0, -1)]: A });
  await step(A, 2, 'Dusk');
  await history.undo();
  assert.deepEqual(names(), ['Sun', 'Dusk']);
  await history.redo();
  assert.deepEqual(names(), ['Moon', 'Dusk']);
  assert.equal(calls, 3, 'each write goes through the host');
  await rename('Star');
  await history.undo();
  assert.deepEqual(names(), ['Moon', 'Dusk']);
  await history.redo();
  await step(A, 3, 'Night');
  await history.undo();
  assert.deepEqual(names(), ['Moon', 'Night']);
  await rename('Night');
  await history.undo();
  assert.deepEqual(names(), ['Moon', 'Night']);
});

each('it is what is kept, to the letter, under its name; what is unfinished of it isn\'t in it', async ({ its, kind, isApp, write, step, save, asked }) => {
  const text = textOf(kind, 1, A, 'Big / wave');
  await write(A, text);
  await its.open('bit', { [kind.slice(0, -1)]: A });
  await step(A, 2, 'Bigger wave');
  assert.equal(its.list('bit')[kind][0].draft, true);
  assert.equal(its.canSave('bit', A), true);
  const file = `Big wave.${kind.slice(0, -1)}.json`;
  assert.deepEqual(await save('bit', A), isApp ? { text } : { text, file });
  assert.deepEqual(asked(), isApp ? [A] : []);
  // One in which a newer version said something more goes out with that, though it's locked here.
  const more = text.replace(/\}$/, ',"later":[1.10]}');
  await write(A, more);
  assert.deepEqual([its.list('bit')[kind][0].locked, its.canSave('bit', A), (await save('bit', A)).text], [true, true, more]);
});

each('what was asked for before is in it, however long the host takes: another name, and "Use it"', async ({ w, window, its, kind, write, step, save }) => {
  // (Each save waits until it's let go. By then the file would be out if it didn't wait for that.)
  const waiting = [], go = async () => { await settle(); assert.equal(waiting.length, 1); waiting.pop()(); };
  await write(A, textOf(kind, 1, A, 'Dance'));
  window.hook = (run, what) => (what === 'made.save' ? new Promise(done => waiting.push(done)).then(run) : run());
  const naming = its.rename('bit', A, 'Hop'), first = save('bit', A);
  await go();
  assert.equal((await naming).refused, undefined);
  assert.equal((await first).text, textOf(kind, 1, A, 'Hop'));
  await its.open('bit', { [kind.slice(0, -1)]: A });
  await step(A, 2, 'Hop');
  const using = its.use('bit', A, kind === 'skins' ? { skin: colored(3, A, 'Hop'), name: 'Hop' } : { ...moved(3, A, 'walk', 'Hop'), name: 'Hop' }), second = save('bit', A);
  await go();
  assert.equal((await using).became, 'kept');
  assert.equal((await second).text, textOf(kind, 3, A, 'Hop'));
  assert.equal(w.made().get(A), textOf(kind, 3, A, 'Hop'));
});

each('one that was never used, one that is gone, and one of another companion: each says why, and the app is asked nothing', async ({ its, kind, write, step, save, asked }) => {
  await write(A, textOf(kind, 1, A, 'Dance'));
  const { id } = await its.open('bit', { as: 'walk' }), unnamed = words(kind === 'skins' ? 'made.mySkin' : 'made.myAnimation');
  assert.equal((await save('bit', id)).refused.code, 'gone', 'nothing is in it yet');
  for (const [name, called] of [['', unnamed], ['Moss', 'Moss']]) {
    await step(id, 2, name);
    assert.deepEqual([its.canSave('bit', id), await save('bit', id)], [false, { refused: { code: 'unfinished', text: words(UNFINISHED[kind], { name: called }) } }]);
  }
  const gone = { refused: { code: 'gone', text: words('made.no.gone') } };
  for (const [of, one] of [['bit', NOBODY], ['ghost', A], ['nobody', A], [NOBODY, A]]) assert.deepEqual([its.canSave(of, one), await save(of, one)], [false, gone], `${of} ${one}`);
  assert.equal((await its.remove('bit', A)).id, A);
  assert.deepEqual([its.canSave('bit', A), await save('bit', A), asked()], [false, gone, []]);
});

each('what this version can\'t read isn\'t saved, though how it was before is still shown', async ({ its, kind, write, save, asked }) => {
  await write(A, textOf(kind, 1, A, 'Dance'));
  await write(A, `{"format":"${FORMATS[kind]}","version":9}`);
  assert.equal(its.list('bit')[kind][0].name, 'Dance');
  assert.deepEqual([its.canSave('bit', A), await save('bit', A), asked()], [false, { refused: { code: 'newer', text: words('made.save.no.newer') } }, []]);
});

// ---------- a companion somebody made ----------
// (The app has files by their ids alone, and something of a companion somebody made can have the id of a file: a companion that came from
// somebody brings its own.)
each('of a companion somebody made: it\'s in that one\'s file, and never what else has its id', async ({ window, its, kind, write, save, asked }) => {
  const bits = textOf(kind, 1, A, 'Mine'), start = small(), wave = flat('sleep', [start.front.art, start.front.art.with(0, start.front.art[1])], { n: 1, id: A, name: 'Theirs' });
  await write(A, bits);
  const source = kind === 'skins' ? addSkin(start, tinted(start, 7, A, { name: 'Theirs' })) : given(start, { play: wave, colors: {}, follows: {} });
  await put(window, source);
  assert.ok(window.runtime.inspect.all[ID].design[kind === 'skins' ? 'skins' : 'plays']);
  assert.deepEqual([its.canSave(ID, A), its.canSave('bit', A)], [false, true]);
  assert.deepEqual(await save(ID, A), { refused: { code: 'in-companion', text: words('made.save.no.in-companion', { name: NAME }) } });
  assert.deepEqual(asked(), []);
  assert.equal((await save('bit', A)).text, bits);
  assert.equal((await save(ID, B)).refused.code, 'gone');
  assert.ok((await window.made.saveFile(ID)).refused?.code !== 'in-companion' && window.made.canSave(ID), 'and that one can be saved');
});

each('of a companion made from an app\'s icon: no file at all, and no word of saving that companion', async ({ window, its, kind, save, asked }) => {
  const start = small(), { front: { art } } = start, icon = { ...start, icon: true };
  await put(window, kind === 'skins' ? addSkin(icon, tinted(start, 7, A)) : given(icon, { play: flat('sleep', [art, art.with(0, art[1])], { id: A }), colors: {}, follows: {} }));
  assert.equal(window.made.isFromIcon(ID), true);
  assert.deepEqual([its.canSave(ID, A), await save(ID, A), asked()], [false, { refused: { code: 'icon', text: words('made.save.no.icon') } }, []]);
});

// ---------- the app's window ----------
each('the app says what became of it: closed without a word, or why it didn\'t work', async ({ w, its, kind, write }) => {
  await write(A, textOf(kind, 1, A, 'Dance'));
  w.app.answers.save_as_file = () => 'closed';
  assert.deepEqual(await its.saveFile('bit', A), { id: A, saved: false });
  for (const [code, why, key] of [['write-failed', 'not-saved', 'made.save.no.not-saved'], ['newer', 'newer', 'made.save.no.newer'], ['not-found', 'gone', 'made.no.gone'], ...['no-space', 'no-rights', 'place-gone', 'bad-place'].map(one => [one, one, `made.save.no.${one}`])]) {
    w.app.answers.save_as_file = () => { throw { code }; };
    assert.deepEqual(await its.saveFile('bit', A), { refused: { code: why, text: words(key) } }, code);
  }
  // Its window can be open for as long as somebody likes: nothing waits for that.
  const wait = Promise.withResolvers();
  w.app.answers.save_as_file = () => wait.promise;
  const saving = its.saveFile('bit', A);
  await settle();
  assert.equal((await its.rename('bit', A, 'Hop')).refused, undefined);
  wait.resolve('saved');
  assert.deepEqual(await saving, { id: A, saved: true });
}, { hosts: ['app'] });

// ---------- on another computer ----------
// Everything about the companion of this window that somebody made, as its runtime has it: what rests, and what is in its design.
function onScreen({ runtime }, id = 'bit') {
  const { plays, does } = runtime.getCompanion(id), { design: laid, rests } = effective(runtime.baseOf(id), { skins: runtime.own.get(id), animations: runtime.moves.get(id), plays, does });
  return { plays: (laid.plays ?? []).map(play => play.id), skins: Object.keys(laid.skins ?? {}).filter(key => key.startsWith('my-')), rests };
}

each('saved here and taken in there: the same to the letter, and there it can be chosen, and is seen', async ({ w, its, kind, isApp, write, step, save }) => {
  await write(A, textOf(kind, 1, A, 'Dance'));
  const { text } = await save('bit', A), there = worldOf(isApp ? 'app' : 'preview'), other = await ready(await there.open());
  assert.deepEqual(await other.made.takeIn(text), { id: A, kind: FORMATS[kind] });
  assert.deepEqual([[...there.made()], other[kind].whose(), other[kind].list('bit')[kind].map(one => one.name)], [[[A, text]], ['bit'], ['Dance']]);
  const isOn = () => onScreen(other)[kind === 'skins' ? 'skins' : 'plays'].includes(A);
  if (kind === 'skins') assert.deepEqual(await other.skins.wear('bit', A), { id: A, worn: true }); else {
    assert.equal(isOn(), false, 'nobody has picked it');
    assert.deepEqual(await other.animations.pick('bit', 'walk', A), { id: A, on: true, why: null, pushed: [] });
  }
  assert.ok(isOn());
  // The same one again, and once it says something else here.
  assert.deepEqual(await other.made.takeIn(text), { id: A, kind: FORMATS[kind], same: true });
  await its.open('bit', { [kind.slice(0, -1)]: A });
  await step(A, 2, 'Big dance');
  await its.use('bit', A, kind === 'skins' ? { skin: colored(2, A), name: 'Big dance' } : { ...moved(2, A, 'walk'), name: 'Big dance' });
  const { text: next } = await save('bit', A);
  assert.equal(next, w.made().get(A));
  assert.deepEqual(await other.made.takeIn(next), { ask: 'both', id: A, kind: FORMATS[kind], name: 'Big dance', was: { kind: FORMATS[kind], name: 'Dance' } });
  assert.deepEqual([...there.made()], [[A, text]], 'nothing was done');
  const { id } = await other.made.takeIn(next, { how: 'both' });
  assert.ok(id !== A);
  assert.deepEqual([there.made().get(A), there.made().get(id), other[kind].list('bit')[kind].map(one => one.name).sort()], [text, next.replace(A, id), ['Big dance', 'Dance']]);
  for (const window of [...there.windows]) window.close();
});

test('an animation for now and then plays as soon as it\'s taken in, besides the companion\'s own, and can be switched off', async () => {
  const window = await ready(await skinWindows().start()), { animations } = window;
  await window.made.takeIn(textOf('animations', 1, A, 'Hop', { as: 'idle' }));
  await settle();
  assert.deepEqual([animations.list('bit').animations.map(({ on, rests }) => [on, rests]), onScreen(window).plays], [[[true, null]], [A]]);
  assert.equal((await animations.turn('bit', A, false)).on, false);
  assert.equal(animations.list('bit').animations[0].on, false);
});

for (const kind of ['skins', 'animations']) test(`one of a companion that isn't there is kept, takes a place, and is there with that one (${kind})`, async () => {
  const designs = { bit: design('bit') }, world = skinWindows({ designs }), window = await ready(await world.start()), text = textOf(kind, 1, A, 'Dance', { of: 'ghost' });
  assert.deepEqual(await window.made.takeIn(text), { id: A, kind: FORMATS[kind] });
  assert.deepEqual([world.files.made.get(A), window[kind].whose(), window[kind].canSave('ghost', A), Object.values(window[kind].list('ghost')).flat().filter(Boolean)], [text, [], false, []]);
  for (let n = 100; n < 99 + MOST_OF[FORMATS[kind]]; n++) await world.disk.save(madeId(n), textOf(kind, n, madeId(n), `One ${n}`), 0);
  await settle();
  assert.equal((await window.made.takeIn(textOf(kind, 1, B, 'Hop'))).refused.code, 'too-many');
  designs.ghost = design('ghost');
  const next = await ready(await world.start());
  assert.deepEqual([next[kind].whose().sort(), next[kind].list('ghost')[kind].map(one => one.name), next[kind].canSave('ghost', A)], [['bit', 'ghost'], ['Dance'], true]);
});

for (const kind of ['skins', 'animations']) test(`from a newer version: refused where this one can't read it, and else kept with everything in it, chosen and handed on (${kind})`, async () => {
  const world = skinWindows(), window = await ready(await world.start()), its = window[kind], text = textOf(kind, 1, A, 'Dance'), more = text.replace(/\}$/, ',"later":true}');
  assert.deepEqual(await window.made.takeIn(text.replace('"version":1', '"version":2')), { refused: { code: 'newer', text: words('made.problemNewer') } });
  assert.equal(world.files.made.size, 0);
  assert.equal((await window.made.takeIn(more)).id, A);
  assert.equal(its.list('bit')[kind][0].locked, true);
  if (kind === 'skins') assert.equal((await its.wear('bit', A)).worn, true); else assert.equal((await its.pick('bit', 'walk', A)).on, true);
  assert.deepEqual(await its.saveFile('bit', A), { id: A, text: more, file: `Dance.${kind.slice(0, -1)}.json` });
  assert.equal((await its.rename('bit', A, 'Hop')).refused.code, 'newer');
  assert.equal(world.files.made.get(A), more);
});
