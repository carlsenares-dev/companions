// Animations a person makes for companions that are there already (maker/own-animations.js): kept while they are made, used, picked for
// a moment or switched on, renamed, replaced, deleted and brought back, with a host that refuses or answers late. What is the same
// for skins is tried there (own-skins.test.mjs): the same lines do it (maker/kept-things.js).
//   node --test tools/own-animations.test.mjs       (own-animations-chance.test.mjs: the same by chance. own-animations-live.test.mjs: on screen)
import { colored, crossing, settle, skinWindows } from './lib/skin-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { MOMENTS, inPlay, inPlayDraft, madeId, moved, sixes, whichPlay } from './lib/play-windows.mjs';
import { design } from './live-runtime.mjs';
import { animationWork, readDraft, readKept, skinWork, writeDraft } from '../engine/made-file.js';
import { writeAnimation } from '../engine/own-file.js';
import { onToday } from '../engine/own-play.js';
import { createAnimations } from '../maker/own-animations.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { MOST_OF } from '../runtime/made.js';
import { effective } from '../runtime/own.js';
import { STRINGS } from '../ui/strings.js';

mock.timers.enable({ apis: ['setTimeout'] });
const pass = async ms => { mock.timers.tick(ms); await settle(); };
const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };
const refusal = code => Object.assign(new Error(code), { code });
const failing = (...whats) => (go, what) => { if (whats.includes(what)) throw refusal('write-failed'); return go(); };
const A = madeId(1), B = madeId(2), C = madeId(3), D = madeId(4), BIT = design('bit');
const words = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
const codeOf = answer => answer.refused?.code ?? null;
const file = (n, id, as, name) => writeAnimation({ for: 'bit', ...moved(n, id, as, name) });
const NONE = { animations: [], drafts: [], missing: [] };
const setIn = (world, id = 'bit') => { const { plays = {}, does = {} } = world.settings.get(id) ?? {}; return { plays, does }; };

// These files are on the disk ([id, as, name]), and one window is open.
async function begun(files = [], options = {}) {
  const world = skinWindows(options);
  for (const [n, [id, as, name]] of files.entries()) await world.disk.save(id, file(n + 1, id, as, name), 0);
  return { world, ...await another(world) };
}
async function another(world, options) {
  const window = world.open(options), { animations } = window;
  await animations.ready;
  await settle();
  return { window, animations, row: id => animations.list('bit').animations.find(one => one.id === id) };
}
// Somebody begins a new one and uses it: its id.
async function made({ animations }, n, as = 'idle', name = 'Dance') {
  const { id } = await animations.open('bit', { as }), answer = await animations.use('bit', id, { ...moved(n, id, as), name });
  assert.deepEqual([answer.id, answer.refused], [id, undefined]);
  await settle();
  return id;
}
async function step({ animations }, id, n, as = 'idle', name = 'Dance') {
  const kept = animations.keep('bit', id, moved(n, id, as), name);
  await pass(800);
  const { rev, ...answer } = await kept;
  return answer;
}

// ---------- which companions, and what is asked for ----------
test('ours can have some, Clawd too, whose body is a block; one that somebody made can\'t, and neither can one nobody knows', async () => {
  const { window: { runtime }, animations } = await begun([], { designs: { bit: BIT, ghost: design('ghost'), clawd: design('clawd') } });
  runtime.inspect.all[A] = { design: { ...BIT, id: A } };
  assert.deepEqual(['bit', 'ghost', 'clawd', A, B, 'nobody'].map(animations.canHave), [true, true, true, false, false, false]);
  for (const id of [A, 'nobody']) {
    const its = moved(1, C), calls = { open: [], keep: [C, its], use: [C, its], beforeUse: [its], pick: ['walk', C], turn: [C, true], rename: [C, 'Hop'], remove: [C], removeForGood: [C], restore: [C], replace: [C, D], discard: [C], undoDiscard: [C] };
    for (const [call, args] of Object.entries(calls)) assert.equal(codeOf(await animations[call](id, ...args)), 'gone', `${call} ${id}`);
    assert.deepEqual(animations.list(id), NONE);
  }
});

test('it is named by its companion and its id: under another companion there is none with it', async () => {
  const { world, animations } = await begun([[A, 'walk']]), before = [...world.files.made], its = moved(2, A, 'walk');
  const calls = [animations.open('ghost', { animation: A }), animations.open('ghost', { from: A }), animations.keep('ghost', A, its), animations.use('ghost', A, its), animations.pick('ghost', 'walk', A), animations.turn('ghost', A, false),
    animations.rename('ghost', A, 'Hop'), animations.remove('ghost', A), animations.removeForGood('ghost', A), animations.discard('ghost', A), animations.undoDiscard('ghost', A), animations.replace('ghost', A, A)];
  assert.deepEqual((await Promise.all(calls)).map(codeOf), calls.map(() => 'gone'));
  assert.deepEqual([[...world.files.made], world.settings.size, animations.list('ghost')], [before, 0, NONE]);
});

test('asked for again it is the same one, and skins have nothing of it', async () => {
  const { window: { runtime, made: making, drafts, host, skins }, animations } = await begun([[A, 'walk']]);
  assert.equal(createAnimations({ runtime, made: making, drafts, host }), animations);
  assert.deepEqual(skins.list('bit'), { skins: [], drafts: [], missing: null });
  assert.deepEqual([codeOf(await skins.open('bit', { skin: A })), codeOf(await skins.remove('bit', A))], ['gone', 'gone']);
});

// ---------- making one ----------
test('begun, left in the middle, gone on with after another start, and used: then it\'s a file, and its draft is gone', async () => {
  const { world, window, animations } = await begun(), { id, from, editor } = await animations.open('bit', { as: 'sleep' });
  assert.deepEqual([from, editor], ['new', { design: BIT, as: 'sleep', id, name: '' }]);
  // (Nothing is there as long as the editor has none, and the last good state stays while it says why there is none now.)
  assert.deepEqual([await animations.keep('bit', id, null, '', 'none'), world.files.drafts.size], [{ id, became: 'empty' }, 0]);
  const its = { ...moved(1, id, 'sleep'), name: '' };
  assert.deepEqual(await step({ animations }, id, 1, 'sleep', ''), { id, became: 'kept' });
  assert.equal((await animations.keep('bit', id, null, '', 'room')).refused, undefined);
  await pass(800);
  const [[draft, text]] = world.files.drafts;
  assert.notEqual(draft, id, 'a draft has an id of its own');
  assert.deepEqual(readDraft(text), { kind: 'animation', name: null, was: null, source: animationWork({ for: 'bit', ...moved(1, id, 'sleep', 'My animation') }) });
  assert.deepEqual(animations.list('bit'), { animations: [], drafts: [{ id, name: null, as: 'sleep', locked: false, animation: moved(1, id, 'sleep', 'My animation') }], missing: [] });
  window.close();
  const next = await another(world), opened = await next.animations.open('bit', { animation: id }), { name, ...parts } = its;
  assert.deepEqual([opened.id, opened.from, opened.editor], [id, 'draft', { design: BIT, ...parts, play: { ...parts.play, name: '' }, id, name: '' }]);
  assert.deepEqual(await next.animations.use('bit', id, { ...moved(2, id, 'sleep'), name: 'Nap' }), { id, became: 'kept', on: true, why: null, pushed: [] });
  assert.deepEqual([[...world.files.made], world.files.drafts.size, setIn(world)], [[[id, file(2, id, 'sleep', 'Nap')]], 0, { plays: { sleep: id }, does: {} }]);
  assert.deepEqual(next.window.runtime.moves.get('bit'), [moved(2, id, 'sleep', 'Nap')], 'and the runtime has it');
});

// (Clawd is a block the engine draws by itself: what he is given is laid into a drawing of him.)
for (const one of ['bit', 'clawd']) test(`what the editor makes of it and gives is what is kept and used (${one})`, async () => {
  const { world, animations } = await begun([], { designs: { bit: BIT, clawd: design('clawd') } }), { id, editor } = await animations.open(one, { as: 'idle' });
  const work = createPlayWork(editor, { kept() {}, changed() {}, release() {}, clipboard: { piece: null } });
  work.begin('hop');
  const { out } = work.result(work.now());
  const kept = animations.keep(one, id, out, '');
  await pass(800);
  assert.equal((await kept).became, 'kept');
  assert.deepEqual(await animations.use(one, id, { ...out, name: '' }), { id, became: 'kept', on: true, why: null, pushed: [] });
  assert.deepEqual(animations.list(one).animations.map(its => [its.id, its.on, its.rests]), [[id, true, null]]);
  const again = await animations.open(one, { animation: id }), next = createPlayWork(again.editor, { kept() {}, changed() {}, release() {}, clipboard: { piece: null } });
  assert.deepEqual(next.result(next.now()).out, { ...out, play: { ...out.play, name: 'My animation' } });
  assert.equal(readKept(world.files.made.get(id)).play.name, 'My animation');
});

test('"none" after some steps of a new one: what was kept of it goes again; of one that is kept only the changes', async () => {
  const { world, animations } = await begun([[A, 'idle']]), { id } = await animations.open('bit', { as: 'idle' });
  await step({ animations }, id, 5);
  assert.equal(world.files.drafts.size, 1);
  assert.deepEqual([(await animations.keep('bit', id, null, '', 'none')).refused, world.files.drafts.size], [undefined, 0]);
  assert.deepEqual(await step({ animations }, id, 6), { id, became: 'kept' }, 'and the next step is kept as before');
  await animations.discard('bit', id);
  await animations.open('bit', { animation: A });
  await step({ animations }, A, 7);
  await animations.keep('bit', A, null, '', 'none');
  assert.deepEqual([world.files.drafts.size, inPlay(world.files.made.get(A))], [0, 1]);
});

test('"none" takes away only what was begun since it was opened: a draft that was there before stays, with what was changed in it', async () => {
  const at = await begun([[A, 'idle', 'Hop']]), { world } = at, numbers = () => [...world.files.drafts.values()].map(inPlayDraft), nothing = ({ animations }, id) => animations.keep('bit', id, null, '', 'none');
  const { id } = await at.animations.open('bit', { as: 'idle' });
  await step(at, id, 5);
  at.window.close();
  const next = await another(world);
  assert.equal((await next.animations.open('bit', { animation: id })).from, 'draft');
  assert.deepEqual([await nothing(next, id), numbers()], [{ id, became: 'empty' }, [5]], 'from the day before');
  await step(next, id, 6);
  await nothing(next, id);
  assert.deepEqual(numbers(), [6], 'and changed since');
  // Opened again on the same page it was begun before, too, also when the host hasn't got it yet.
  await next.animations.open('bit', { animation: A });
  const kept = next.animations.keep('bit', A, moved(7, A), 'Hop');
  assert.equal((await next.animations.open('bit', { animation: A })).from, 'draft');
  await nothing(next, A);
  await pass(800);
  assert.deepEqual([(await kept).became, numbers()], ['kept', [6, 7]]);
  // Used it's gone, and what is begun after that is of this visit.
  await next.animations.use('bit', id, { ...moved(6, id), name: 'Dance' });
  assert.deepEqual(numbers(), [7]);
  await step(next, id, 8);
  await nothing(next, id);
  assert.deepEqual([numbers(), inPlay(world.files.made.get(id))], [[7], 6]);
});

test('"Use it" with nothing to use is refused in the editor\'s words, and nothing is kept or chosen', async () => {
  const { world, animations } = await begun(), { id } = await animations.open('bit', { as: 'idle' });
  for (const answer of [await animations.use('bit', id, { name: 'Dance' }), await animations.use('bit', id), await animations.beforeUse('bit', null)]) assert.deepEqual(answer, { refused: { code: 'none', text: words('editor.play.no.none') } });
  assert.deepEqual([world.files.made.size, world.files.drafts.size, world.settings.size], [0, 0, 0]);
});

test('one without a name is "My animation", then "My animation 2", whatever is written inside it', async () => {
  const { world, animations } = await begun(), ids = [];
  for (const name of ['', '   ', undefined, 'Hop']) {
    const { id } = await animations.open('bit', { as: 'idle' });
    await animations.use('bit', id, { ...moved(1, id, 'idle', 'Inside'), name });
    ids.push(id);
  }
  assert.deepEqual(ids.map(id => readKept(world.files.made.get(id)).play.name), ['My animation', 'My animation 2', 'My animation 3', 'Hop']);
});

test('a new one can begin as a copy of another: with an id and a name of its own', async () => {
  const { world, animations } = await begun([[A, 'walk', 'Strut']]), { id, from, editor } = await animations.open('bit', { from: A });
  assert.ok(id !== A && editor.id === id && editor.play.id === id);
  assert.deepEqual([from, editor.name, editor.play.name, whichPlay(editor)], ['new', '', '', 1]);
  await animations.use('bit', id, { ...moved(2, id, 'walk'), name: 'Strut again' });
  assert.deepEqual([...world.files.made.values()].map(inPlay), [1, 2]);
  assert.equal(codeOf(await animations.open('bit', { from: B })), 'gone');
});

test('the editor never gets the others: one more than has room is kept all the same', async () => {
  const { animations } = await begun([[A, 'walk'], [B, 'idle']]);
  for (const options of [{ as: 'idle' }, { animation: A }, { from: B }]) assert.equal('others' in (await animations.open('bit', options)).editor, false);
});

// ---------- picked and switched on ----------
test('"Use it" chooses it for its moment, for each of the six, and the one before stays kept', async () => {
  const at = await begun(), { world, animations, row } = at, first = {}, second = {};
  for (const [i, as] of MOMENTS.entries()) first[as] = await made(at, 1 + i, as);
  const { idle, dance, ...plays } = first;
  assert.deepEqual(setIn(world), { plays, does: {} });
  assert.deepEqual(MOMENTS.map(as => [row(first[as]).on, row(first[as]).rests]), MOMENTS.map(as => [true, as === 'fly' ? 'kind' : null]), 'Bit never flies: that one is picked, and rests');
  for (const [i, as] of MOMENTS.entries()) second[as] = await made(at, 11 + i, as);
  const { idle: other, dance: another, ...others } = second;
  assert.deepEqual(setIn(world), { plays: others, does: {} });
  assert.deepEqual([MOMENTS.map(as => row(first[as]).on), MOMENTS.map(as => row(second[as]).on)], [[false, false, false, false, true, true], [true, true, true, true, true, true]], 'those for now and then and the dances are all on');
  assert.equal(world.files.made.size, 12);
});

test('pick: what somebody clicks counts for that moment alone, and null is what the companion does by itself', async () => {
  const { world, window, animations } = await begun([[A, 'walk'], [B, 'walk'], [C, 'sleep']]), on = { on: true, why: null, pushed: [] };
  assert.deepEqual(await animations.pick('bit', 'walk', A), { id: A, ...on });
  assert.deepEqual(await animations.pick('bit', 'sleep', C), { id: C, ...on });
  assert.deepEqual(await animations.pick('bit', 'walk', B), { id: B, ...on });
  assert.deepEqual(setIn(world).plays, { walk: B, sleep: C });
  assert.deepEqual(await animations.pick('bit', 'walk', null), { id: null, ...on });
  assert.deepEqual(setIn(world).plays, { sleep: C });
  assert.equal(window.asked.filter(([what]) => what === 'settings.save').length, 4);
});

test('pick and turn refuse what isn\'t for that, what isn\'t finished and what isn\'t there, and nothing has changed', async () => {
  const at = await begun([[A, 'walk', 'Strut'], [B, 'idle', 'Hop']]), { world, animations } = at, { id } = await animations.open('bit', { as: 'walk' });
  await step(at, id, 5, 'walk', 'Limp');
  const moment = name => ({ refused: { code: 'moment', text: words('made.play.no.moment', { name }) } }), unfinished = { refused: { code: 'unfinished', text: words('made.play.no.unfinished', { name: 'Limp' }) } };
  assert.deepEqual([await animations.pick('bit', 'sleep', A), await animations.pick('bit', 'walk', B), await animations.pick('bit', 'idle', B), await animations.turn('bit', A, false)], [moment('Strut'), moment('Hop'), moment('Hop'), moment('Strut')]);
  assert.deepEqual([await animations.pick('bit', 'walk', id), await animations.turn('bit', id, true)], [unfinished, unfinished]);
  assert.deepEqual([codeOf(await animations.pick('bit', 'walk', C)), codeOf(await animations.turn('bit', C, true))], ['gone', 'gone']);
  assert.deepEqual([codeOf(await animations.pick('bit', 'idle', null)), codeOf(await animations.pick('bit', 'jump', null))], ['gone', 'gone'], 'there is no such choice');
  assert.equal(world.settings.size, 0);
});

test('picked again as it was before, also one that was deleted meanwhile: it plays as soon as it\'s back', async () => {
  const { world, animations, row } = await begun([[A, 'walk', 'Strut'], [B, 'walk', 'Limp'], [C, 'idle', 'Hop']]), again = { evenGone: true };
  await animations.pick('bit', 'walk', A);
  const { rev } = await animations.remove('bit', A);
  await animations.pick('bit', 'walk', B);
  assert.deepEqual(await animations.pick('bit', 'walk', A, again), { id: A, on: false, why: null, pushed: [] });
  assert.deepEqual([setIn(world).plays, animations.list('bit').missing], [{ walk: A }, [{ moment: 'walk', id: A, name: 'Strut', why: 'gone' }]]);
  await animations.restore('bit', A, rev);
  assert.deepEqual([row(A).on, animations.list('bit').missing], [true, []]);
  assert.deepEqual([codeOf(await animations.pick('bit', 'walk', C, again)), setIn(world).plays], ['moment', { walk: A }], 'nothing else is let through');
});

test('the switch of one for now and then: off is kept, on takes it away again', async () => {
  const { world, animations, row } = await begun([[A, 'idle'], [B, 'idle']]);
  assert.deepEqual([row(A).on, row(B).on], [true, true], 'on from the start');
  assert.deepEqual(await animations.turn('bit', A, false), { id: A, on: false, why: null, pushed: [] });
  assert.deepEqual([row(A).on, row(B).on, setIn(world).does], [false, true, { [`bit.${A}`]: false }]);
  assert.deepEqual(await animations.turn('bit', A, true), { id: A, on: true, why: null, pushed: [] });
  assert.deepEqual([row(A).on, setIn(world).does], [true, {}]);
  // One that is switched off and used is on again: that is what "Use it" says.
  await animations.turn('bit', A, false);
  await animations.open('bit', { animation: A });
  assert.equal((await animations.use('bit', A, { ...moved(9, A), name: 'Hop' })).on, true);
  assert.deepEqual(setIn(world).does, {});
});

test('another moment in the editor: picked for the new one, and where it was the companion does what it does by itself, in one go', async () => {
  const { world, window, animations } = await begun([[A, 'walk'], [B, 'sleep']]);
  await animations.pick('bit', 'walk', A);
  await animations.pick('bit', 'sleep', B);
  await animations.open('bit', { animation: A });
  window.asked.length = 0;
  assert.deepEqual(await animations.use('bit', A, { ...moved(5, A, 'attack'), name: 'Kick' }), { id: A, became: 'kept', on: true, why: null, pushed: [] });
  assert.deepEqual([setIn(world).plays, window.asked.filter(([what]) => what === 'settings.save').length], [{ sleep: B, attack: A }, 1]);
  // To now and then: it's on, and its moment is free again.
  await animations.open('bit', { animation: A });
  assert.equal((await animations.use('bit', A, { ...moved(6, A, 'idle'), name: 'Kick' })).on, true);
  assert.deepEqual(setIn(world), { plays: { sleep: B }, does: {} });
  // Where another one is picked, that stays.
  await animations.pick('bit', 'sleep', B);
  const { id } = await animations.open('bit', { as: 'sleep' });
  await animations.use('bit', id, { ...moved(7, id, 'sleep'), name: 'Nap' });
  await animations.open('bit', { animation: B });
  await animations.use('bit', B, { ...moved(8, B, 'walk'), name: 'Strut' });
  assert.deepEqual(setIn(world).plays, { sleep: id, walk: B });
});

test('one that can\'t play is kept and picked all the same, and the answer says why', async () => {
  const { world, animations, row } = await begun(), { id } = await animations.open('bit', { as: 'fly' }), its = { ...moved(1, id, 'fly'), name: 'Soar' };
  assert.deepEqual(await animations.beforeUse('bit', its), { id, why: 'kind', pushed: [] });
  assert.deepEqual(await animations.use('bit', id, its), { id, became: 'kept', on: true, why: 'kind', pushed: [] });
  assert.deepEqual([setIn(world).plays, row(id).rests], [{ fly: id }, 'kind']);
  assert.deepEqual(await animations.pick('bit', 'fly', null), { id: null, on: true, why: null, pushed: [] });
  assert.deepEqual([row(id).on, row(id).rests], [false, 'kind'], 'said of one that isn\'t picked, too');
});

test('one that waits is opened, changed and kept as the editor gives it, together with why it can\'t play', async () => {
  const { world, animations } = await begun([[A, 'fly', 'Soar']]), { editor } = await animations.open('bit', { animation: A });
  const work = createPlayWork(editor, { kept() {}, changed() {}, release() {}, clipboard: { piece: null } });
  assert.deepEqual([work.result().problem, inPlay(world.files.made.get(A))], ['kind', 1]);
  work.time(400);
  const { out, problem } = work.result(), times = ({ pictures }) => pictures.map(({ ms }) => ms);
  assert.deepEqual([problem, times(out.play)], ['kind', [400, 400]]);
  const kept = animations.keep('bit', A, out, 'Soar', problem);
  await pass(800);
  assert.deepEqual([(await kept).became, times(readDraft([...world.files.drafts.values()][0]).source.play)], ['kept', [400, 400]]);
  assert.deepEqual(await animations.use('bit', A, { ...out, name: 'Soar' }), { id: A, became: 'kept', on: true, why: 'kind', pushed: [] });
  assert.deepEqual(times(readKept(world.files.made.get(A)).play), [400, 400]);
});

// ---------- a choice that is refused, late, or made twice ----------
test('a choice that can\'t be saved is taken back, for that moment only; of a "Use it" the animation is kept, and its draft', async () => {
  const at = await begun([[A, 'walk'], [B, 'sleep'], [C, 'idle']]), { world, window, animations, row } = at;
  await animations.pick('bit', 'walk', A);
  window.hook = failing('settings.save');
  assert.equal(codeOf(await animations.pick('bit', 'sleep', B)), 'not-saved');
  assert.equal(codeOf(await animations.pick('bit', 'walk', null)), 'not-saved');
  assert.equal(codeOf(await animations.turn('bit', C, false)), 'not-saved');
  assert.deepEqual([row(A).on, row(B).on, row(C).on], [true, false, true]);
  const { id } = await animations.open('bit', { as: 'walk' });
  await step(at, id, 5, 'walk', 'Limp');
  assert.deepEqual(await animations.use('bit', id, { ...moved(5, id, 'walk'), name: 'Limp' }), { id, became: 'kept', refused: { code: 'not-picked', text: words('made.play.no.not-picked') }, on: false, why: null, pushed: [] });
  assert.deepEqual([inPlay(world.files.made.get(id)), world.files.drafts.size, row(id).on, row(A).on], [5, 1, false, true]);
  // One for now and then is on as soon as its file is there: nothing had to be saved.
  const other = await animations.open('bit', { as: 'idle' });
  assert.deepEqual(await animations.use('bit', other.id, { ...moved(6, other.id), name: 'Hop' }), { id: other.id, became: 'kept', on: true, why: null, pushed: [] });
  window.hook = null;
  assert.deepEqual([(await animations.pick('bit', 'walk', id)).on, setIn(world).plays], [true, { walk: id }]);
});

test('walking refused while sleeping is saved: each moment by itself, and a skin in between stays, too', async () => {
  const { world, window, animations } = await begun([[A, 'walk'], [B, 'sleep']]), { skins } = window;
  await world.disk.save(C, (await import('../engine/own-file.js')).writeSkin({ for: 'bit', skin: colored(3, C) }), 0);
  await settle();
  let refuse = null;
  window.hook = (go, what) => (what === 'settings.save' && !refuse ? new Promise((_, no) => { refuse = () => no(refusal('write-failed')); }) : go());
  const walking = animations.pick('bit', 'walk', A);
  await settle();
  const others = [skins.wear('bit', C), animations.pick('bit', 'sleep', B)];
  await settle();
  refuse();
  const [walk, skin, sleep] = await Promise.all([walking, ...others]);
  assert.deepEqual([codeOf(walk), skin, sleep.on], ['not-saved', { id: C, worn: true }, true]);
  assert.deepEqual([setIn(world).plays, world.chosen('bit')], [{ sleep: B }, C]);
});

test('used and worn at the same moment: neither choice loses the other', async () => {
  const { world, window, animations } = await begun(), { skins } = window, skin = await skins.open('bit'), { id } = await animations.open('bit', { as: 'walk' });
  const [worn, walks, sleeps] = await Promise.all([skins.use('bit', skin.id, { skin: colored(1, skin.id), name: 'Sunset' }), animations.use('bit', id, { ...moved(2, id, 'walk'), name: 'Strut' }), animations.pick('bit', 'sleep', null)]);
  assert.deepEqual([worn.worn, walks.on, sleeps.on], [true, true, true]);
  assert.deepEqual([world.chosen('bit'), setIn(world).plays, world.files.made.size], [skin.id, { walk: id }, 2]);
});

test('"Use it" right after another one was picked: that counts, though the click before it is still on its way', async () => {
  const { world, animations } = await begun([[A, 'walk']]), { id } = await animations.open('bit', { as: 'walk' });
  const [, used] = await Promise.all([animations.pick('bit', 'walk', A), animations.use('bit', id, { ...moved(5, id, 'walk'), name: 'Limp' })]);
  assert.deepEqual([used.on, setIn(world).plays], [true, { walk: id }]);
});

test('what was clicked last counts, whatever is saved first', async () => {
  const at = await begun([[A, 'walk']]), { world, window, animations } = at, { id } = await animations.open('bit', { as: 'walk' });
  let go = null;
  window.hook = (save, what) => (what === 'made.save' ? new Promise(resolve => { go = () => resolve(save()); }) : save());
  const using = animations.use('bit', id, { ...moved(5, id, 'walk'), name: 'Limp' });
  await settle();
  const picking = animations.pick('bit', 'walk', A);
  await settle();
  go();
  assert.deepEqual([(await picking).on, await using], [true, { id, became: 'kept', on: false, why: null, pushed: [] }]);
  assert.deepEqual(setIn(world).plays, { walk: A });
});

test('"Use it" for a moment, and at once the one that has it is used for another: each has the moment it was used for, whichever is saved first', async () => {
  for (const isLate of [true, false]) {
    const { world, window, animations } = await begun([[A, 'walk', 'Strut']]), { id } = await animations.open('bit', { as: 'walk' });
    await animations.pick('bit', 'walk', A);
    await animations.open('bit', { animation: A });
    let go = null;
    window.hook = (save, what, [its]) => (what === 'made.save' && its === id ? new Promise(resolve => { go = () => resolve(save()); }) : save());
    const first = animations.use('bit', id, { ...moved(5, id, 'walk'), name: 'Limp' }), second = animations.use('bit', A, { ...moved(6, A, 'sleep'), name: 'Strut' });
    await settle();
    if (isLate) await second;
    go();
    assert.deepEqual([(await first).on, (await second).on, setIn(world).plays], [true, true, { walk: id, sleep: A }], isLate ? 'the first one is saved last' : 'in their order');
  }
});

// ---------- room ----------
test('there is only room for so many: whoever has none beside it is named, before and after, and nobody is refused', async () => {
  const { world, animations, row } = await begun(), many = sixes(8, 100);
  for (const { play, ...its } of many.slice(1)) await world.disk.save(play.id, writeAnimation({ for: 'bit', ...its, play }), 0);
  await settle();
  const last = many.at(-1).play, [first] = many, { id } = await animations.open('bit', { as: 'idle' });
  assert.deepEqual([row(last.id).rests, animations.list('bit').animations.length], [null, 7]);
  // (Which one rests goes by the ids: this one's is lower than all others.)
  const its = { ...first, play: { ...first.play, id: madeId(1) } }, before = [...world.files.made];
  const pushed = [{ id: last.id, name: last.name }];
  assert.deepEqual([await animations.beforeUse('bit', { ...its, name: 'First' }), [...world.files.made]], [{ id: madeId(1), why: null, pushed }, before], 'asked before: nothing is done');
  assert.deepEqual(await animations.use('bit', id, { ...its, name: 'First' }), { id: madeId(1), became: 'as-new', from: id, text: words('made.play.anew', { name: 'Bit' }), on: true, why: null, pushed });
  assert.deepEqual([row(last.id).on, row(last.id).rests, row(madeId(1)).rests], [true, 'room', null]);
  // Changed: what had no room before isn't pushed out by it.
  assert.deepEqual((await animations.beforeUse('bit', { ...its, name: 'First' })).pushed, []);
  // Switched off it takes no room before those that are on, and switched on it does again.
  assert.deepEqual([(await animations.turn('bit', madeId(1), false)).pushed, row(last.id).rests], [[], null]);
  assert.deepEqual([await animations.turn('bit', madeId(1), true), row(last.id).rests], [{ id: madeId(1), on: true, why: null, pushed }, 'room']);
  // Deleted and brought back.
  const { rev } = await animations.remove('bit', madeId(1));
  assert.equal(row(last.id).rests, null);
  assert.deepEqual(await animations.restore('bit', madeId(1), rev), { id: madeId(1), on: true, why: null, pushed });
  // One that is off pushes out nobody, also when it comes back.
  await animations.turn('bit', madeId(1), false);
  const off = await animations.remove('bit', madeId(1));
  assert.deepEqual(await animations.restore('bit', madeId(1), off.rev), { id: madeId(1), on: false, why: null, pushed: [] });
  // And one after all others has no room itself.
  const { play } = sixes(1, 999)[0], late = await animations.open('bit', { as: 'idle' });
  assert.ok(late.id && play.id === madeId(999));
  await world.disk.save(play.id, writeAnimation({ for: 'bit', ...sixes(1, 999)[0] }), 0);
  await settle();
  assert.deepEqual(await animations.turn('bit', play.id, true), { id: play.id, on: true, why: 'room', pushed: [] });
});

test('one picked for a moment takes its room before those for now and then, and says whose', async () => {
  const { world, animations, row } = await begun(), many = sixes(7, 100), walk = { ...sixes(1, 1)[0] };
  walk.play = { ...walk.play, as: 'sleep' };
  delete walk.play.times;
  for (const { play, ...its } of [...many, walk]) await world.disk.save(play.id, writeAnimation({ for: 'bit', ...its, play }), 0);
  await settle();
  const last = many.at(-1).play;
  assert.equal(row(last.id).rests, null);
  assert.deepEqual(await animations.pick('bit', 'sleep', walk.play.id), { id: walk.play.id, on: true, why: null, pushed: [{ id: last.id, name: last.name }] });
  assert.equal(row(last.id).rests, 'room');
  assert.deepEqual([await animations.pick('bit', 'sleep', null), row(last.id).rests], [{ id: null, on: true, why: null, pushed: [] }, null]);
});

// There's room for seven with six pictures each, and for no eighth. One of these six has the lowest id. Beside one with twelve pictures the last of
// them has none.
const LOW = madeId(2), SIX = [...sixes(1, 2), ...sixes(5, 101)], [SEVENTH] = sixes(1, 100);
function twelve(id, as = 'idle') {
  const [one, other] = sixes(2, 7), { times, ...play } = one.play, pictures = [...one.play.pictures, ...other.play.pictures].map(its => ({ ...its, ms: 80 }));
  assert.equal(new Set(pictures.map(({ art }) => art.join())).size, 12);
  return { ...one, play: { ...play, id, as, name: 'Twelve', ...(as === 'idle' && { times }), pictures } };
}
const fileOf = its => writeAnimation({ for: 'bit', ...its });
for (const [what, others, run] of [
  ['use', [], async animations => { const { id } = await animations.open('bit', { as: 'idle' }); return animations.use('bit', id, twelve(A)); }],
  ['use of one that is there, with more pictures', [SEVENTH], async animations => animations.use('bit', LOW, twelve(LOW))],
  ['pick', [twelve(A, 'sleep')], async animations => animations.pick('bit', 'sleep', A)],
  ['turn', [twelve(A)], async animations => { await animations.turn('bit', A, false); return animations.turn('bit', A, true); }],
  ['restore', [twelve(A)], async animations => { const { rev } = await animations.remove('bit', A); return animations.restore('bit', A, rev); }],
  ['replace, by one that is there already', [SEVENTH, twelve(A)], async animations => animations.replace('bit', LOW, A)],
]) for (const isLoaded of [true, false]) test(`who has no room any more is named: ${what}${isLoaded ? '' : ', with the design not loaded before'}`, async () => {
  const at = await begun(), { world } = at, last = SIX.at(-1).play;
  for (const its of [...SIX, ...others]) await world.disk.save(its.play.id, fileOf(its), 0);
  await settle();
  let { animations } = at;
  if (!isLoaded) {
    at.window.close();
    const window = world.open({ here: [] });
    window.runtime.later.set('bit', BIT);
    ({ animations } = window);
    await animations.ready;
    await settle();
  }
  const { on, why, pushed } = await run(animations);
  assert.deepEqual({ on, why, pushed }, { on: true, why: null, pushed: [{ id: last.id, name: last.name }] });
  assert.deepEqual(animations.list('bit').animations.filter(({ rests }) => rests).map(({ id, rests }) => [id, rests]), [[last.id, 'room']]);
});

test('one that is off has room only after all others, and is named, too, when it loses that', async () => {
  const { world, animations, row } = await begun(), [, , off] = SIX.map(({ play }) => play);
  for (const its of SIX) await world.disk.save(its.play.id, fileOf(its), 0);
  await settle();
  await animations.turn('bit', off.id, false);
  assert.deepEqual([row(off.id).on, row(off.id).rests], [false, null]);
  const { id } = await animations.open('bit', { as: 'idle' });
  assert.deepEqual((await animations.use('bit', id, twelve(A))).pushed, [{ id: off.id, name: off.name }]);
  assert.deepEqual([row(off.id).rests, row(SIX.at(-1).play.id).rests], ['room', null]);
});

test('one that threw takes nobody\'s room: it isn\'t named, and nobody is named because of it', async () => {
  const { world, window, animations } = await begun(), many = sixes(8, 100), [first, ...others] = many, broken = others.at(-1).play.id;
  for (const { play, ...its } of others) await world.disk.save(play.id, writeAnimation({ for: 'bit', ...its, play }), 0);
  await settle();
  const { getOwn } = window.runtime;
  window.runtime.getOwn = id => ({ ...getOwn(id), rests: [{ id: broken, why: 'wrong' }] });
  assert.deepEqual((await animations.beforeUse('bit', { ...first, name: 'First' })).pushed, []);
  assert.deepEqual([(await animations.turn('bit', broken, true)).why, animations.list('bit').animations.find(({ id }) => id === broken).rests], ['wrong', 'wrong']);
  // (Changed it gets another try.)
  const its = others.at(-1);
  assert.equal((await animations.beforeUse('bit', { ...its, colors: { ...its.colors, [Object.keys(its.colors)[0]]: '#010203' }, name: its.play.name })).why, null);
});

// ---------- the list ----------
test('the list: in the order of their ids, whatever is changed, with what is unfinished, on, resting and locked', async () => {
  const world = skinWindows();
  await world.disk.save(C, file(3, C, 'sleep', 'Nap'), 0);
  await world.disk.save(A, file(1, A, 'walk', 'Strut'), 0);
  await world.disk.save(B, file(2, B, 'idle', 'Hop').replace(/\}$/, ',"later":1}'), 0);
  const at = await another(world), { animations } = at, { notIn } = at.row(A), plain = { on: false, rests: null, notIn, draft: false, locked: false };
  assert.ok(notIn.length && notIn.every(name => typeof name === 'string' && name), 'the names of skins it rests in');
  const rows = [{ id: A, name: 'Strut', as: 'walk', ...plain }, { id: B, name: 'Hop', as: 'idle', ...plain, on: true, locked: true }, { id: C, name: 'Nap', as: 'sleep', ...plain }];
  assert.deepEqual(animations.list('bit').animations.map(({ notIn: its, ...one }) => one), rows.map(({ notIn: its, ...one }) => one));
  await animations.rename('bit', A, 'Zebra');
  await animations.pick('bit', 'sleep', C);
  await animations.open('bit', { animation: C });
  await step(at, C, 4, 'sleep', 'Nap');
  assert.deepEqual(animations.list('bit').animations.map(({ id, name, on, draft }) => [id, name, on, draft]), [[A, 'Zebra', false, false], [B, 'Hop', true, false], [C, 'Nap', true, true]]);
  // One that a newer version wrote can be switched and deleted, but isn't written over.
  assert.deepEqual([codeOf(await animations.open('bit', { animation: B })), codeOf(await animations.rename('bit', B, 'Jump'))], ['locked', 'newer']);
  assert.equal((await animations.turn('bit', B, false)).on, false);
  assert.equal(codeOf(await animations.remove('bit', B)), null);
});

test('one that is picked and isn\'t here has its name in the list, and one that is for another moment by now says so', async () => {
  const at = await begun([[A, 'walk', 'Strut'], [B, 'sleep', 'Nap']]), { world, window, animations } = at;
  await animations.pick('bit', 'walk', A);
  await animations.pick('bit', 'sleep', B);
  await animations.remove('bit', A);
  assert.deepEqual(animations.list('bit').missing, [{ moment: 'walk', id: A, name: 'Strut', why: 'gone' }]);
  // Another window, or somebody's file, has it for another moment: the choice stays, and doesn't play.
  await window.host.save(B, file(5, B, 'attack', 'Kick'), world.changes.findLast(({ id }) => id === B).rev);
  await settle();
  assert.deepEqual(animations.list('bit').missing[1], { moment: 'sleep', id: B, name: 'Kick', why: 'moment' });
  window.close();
  // After another start its name comes from the deleted ones.
  const next = await another(world), told = [];
  next.animations.on(id => told.push(id));
  assert.equal(next.animations.list('bit').missing[0].name, null);
  await settle();
  assert.deepEqual([next.animations.list('bit').missing[0], told.includes('bit')], [{ moment: 'walk', id: A, name: 'Strut', why: 'gone' }, true]);
});

test('those that can\'t be read are named, each for the companion it says it is for', async () => {
  const { window, animations } = await begun([[A, 'walk', 'Strut']]), as = (id, more) => JSON.stringify({ ...JSON.parse(file(5, id, 'idle', 'Hop')), ...more });
  await window.host.save(B, as(B, { version: 99 }), 0);
  await window.host.save(C, as(C, { play: { name: 'Roll', as: 'idle' } }), 0);
  await window.host.save(D, as(D, { version: 99, for: 'jellyfish' }), 0);
  await settle();
  assert.deepEqual([animations.unreadable('bit'), animations.unreadable('jellyfish')], [[{ id: B, name: 'Hop', problem: 'newer' }, { id: C, name: 'Roll', problem: 'refused' }], [{ id: D, name: 'Hop', problem: 'newer' }]]);
  assert.deepEqual(animations.list('bit').animations.map(({ id }) => id), [A]);
});

test('by itself: the companion with just that one, whether it\'s on or not, or with none, and what is laid into it stays as it is', async () => {
  const { window, animations } = await begun([[A, 'walk', 'Strut'], [B, 'walk', 'Limp'], [C, 'idle', 'Hop'], [D, 'fly', 'Soar']]), ids = ({ design: { plays = [] } }) => plays.map(({ id }) => id);
  await animations.pick('bit', 'walk', A);
  const was = window.runtime.inspect.all.bit.design, playing = () => animations.list('bit').animations.filter(({ on, rests }) => on && !rests).map(({ id }) => id);
  assert.deepEqual(playing().sort(), [A, C]);
  const one = animations.byItself('bit', B);
  assert.deepEqual([ids(one), one.why, one.design.id, one.design === was], [[B], null, 'bit', false]);
  assert.deepEqual([ids(animations.byItself('bit', C)), ids(animations.byItself('bit', null)), ids(animations.byItself('bit', moved(7, madeId(9), 'walk')))], [[C], [], [madeId(9)]]);
  assert.deepEqual([animations.byItself('bit', D).why, ids(animations.byItself('bit', D))], ['kind', []], 'this one can\'t fly');
  assert.deepEqual([animations.byItself('bit', madeId(8)), animations.byItself('nobody', null)], [{ design: null, why: 'gone' }, { design: null, why: 'gone' }]);
  assert.deepEqual([playing().sort(), window.runtime.inspect.all.bit.design === was], [[A, C], true]);
  // (What plays on the screen stays the same object, or it would begin anew.)
  const lay = () => effective(window.runtime.baseOf('bit'), { animations: [moved(1, A, 'walk', 'Strut')], plays: { walk: A } }).design.plays[0], first = lay();
  animations.byItself('bit', B);
  assert.equal(lay(), first);
});

// ---------- deleted, brought back, replaced ----------
test('deleting one that is picked: the choice stays, and it plays again as soon as it\'s back', async () => {
  const { world, animations, row } = await begun([[A, 'walk', 'Strut'], [B, 'idle', 'Hop'], [C, 'walk', 'Limp']]);
  await animations.pick('bit', 'walk', A);
  await animations.turn('bit', B, false);
  const before = structuredClone(setIn(world)), gone = await animations.remove('bit', A), off = await animations.remove('bit', B);
  assert.deepEqual([[...world.files.made.keys()], setIn(world)], [[C], before]);
  assert.deepEqual(await animations.restore('bit', A, gone.rev), { id: A, on: true, why: null, pushed: [] });
  assert.deepEqual([await animations.restore('bit', B, off.rev), row(B).on], [{ id: B, on: false, why: null, pushed: [] }, false]);
  // Unless somebody has picked another one meanwhile.
  const again = await animations.remove('bit', A);
  await animations.pick('bit', 'walk', C);
  assert.equal((await animations.restore('bit', A, again.rev)).on, false);
  assert.deepEqual(setIn(world).plays, { walk: C });
});

test('deleted it goes with its unfinished changes, stands among the deleted ones, and comes back with them', async () => {
  const at = await begun([[A, 'idle', 'Hop']]), { world, window, animations } = at;
  await animations.open('bit', { animation: A });
  await step(at, A, 7, 'idle', 'Hop');
  const { id, rev } = await animations.remove('bit', A);
  assert.deepEqual([id, world.files.made.size, world.files.drafts.size], [A, 0, 0]);
  const { rows } = await window.drafts.deleted(), row = rows.find(one => one.id === A);
  assert.deepEqual([row.kind, row.name, row.for, row.source], ['companion-animation', 'Hop', 'bit', animationWork({ for: 'bit', ...moved(1, A, 'idle', 'Hop') })]);
  assert.deepEqual((await animations.restore('bit', A, rev)).id, A);
  assert.deepEqual([inPlay(world.files.made.get(A)), [...world.files.drafts.values()].map(inPlayDraft)], [1, [7]]);
  // From the list of the deleted ones, too, and for good only when somebody asks for that.
  await animations.remove('bit', A);
  const again = (await window.drafts.deleted()).rows.find(one => one.id === A);
  assert.equal((await window.drafts.restoreDeleted(again)).id, A);
  assert.equal(inPlay(world.files.made.get(A)), 1);
  assert.equal((await animations.removeForGood('bit', A)).id, A);
  assert.equal(world.files.made.size, 0);
});

test('unfinished changes are discarded, and come back', async () => {
  const at = await begun([[A, 'idle', 'Hop']]), { world, animations } = at;
  await animations.open('bit', { animation: A });
  await step(at, A, 7);
  assert.deepEqual([(await animations.discard('bit', A)).id, world.files.drafts.size], [A, 0]);
  assert.deepEqual([(await animations.undoDiscard('bit', A)).id, [...world.files.drafts.values()].map(inPlayDraft)], [A, [7]]);
});

test('another one takes its place, for the same moment only: the choice goes along, and comes back with the old one', async () => {
  const { world, animations, row } = await begun([[A, 'walk', 'Strut'], [B, 'walk', 'Limp'], [C, 'sleep', 'Nap']]);
  await animations.pick('bit', 'walk', A);
  assert.deepEqual(await animations.replace('bit', A, C), { refused: { code: 'moment', text: words('made.play.no.otherMoment', { name: 'Strut' }) } });
  assert.deepEqual([setIn(world).plays, world.files.made.size], [{ walk: A }, 3], 'nothing has changed');
  const { rev, ...answer } = await animations.replace('bit', A, B);
  assert.deepEqual([answer, setIn(world).plays, [...world.files.made.keys()]], [{ id: B, on: true, why: null, pushed: [] }, { walk: B }, [B, C]]);
  assert.deepEqual(await animations.restore('bit', A, rev), { id: A, on: true, why: null, pushed: [] });
  assert.deepEqual([setIn(world).plays, row(B).on], [{ walk: A }, false]);
  // One that isn't picked is replaced by one that isn't, either.
  assert.equal((await animations.replace('bit', B, A)).on, true);
  assert.deepEqual(setIn(world).plays, { walk: A });
});

test('in the place of one for now and then the new one is off or on as that was', async () => {
  const { world, animations } = await begun([[A, 'idle', 'Hop'], [B, 'idle', 'Jump'], [C, 'idle', 'Wave']]);
  await animations.turn('bit', A, false);
  assert.equal((await animations.replace('bit', A, B)).on, false);
  assert.equal(setIn(world).does[`bit.${B}`], false);
  assert.equal((await animations.replace('bit', C, B)).on, true);
  assert.deepEqual([setIn(world).does[`bit.${B}`], [...world.files.made.keys()]], [undefined, [B]]);
});

test('in the place of one that was off, but couldn\'t be deleted, and is on by the next try: the new one is on, too', async () => {
  const { world, window, animations, row } = await begun([[A, 'idle', 'Hop'], [B, 'idle', 'From somebody']]);
  await animations.turn('bit', A, false);
  window.hook = failing('made.remove');
  assert.equal(codeOf(await quietly(() => animations.replace('bit', A, B))), 'not-deleted');
  window.hook = null;
  assert.deepEqual([row(A).on, row(B).on], [false, false]);
  await animations.turn('bit', A, true);
  assert.equal((await animations.replace('bit', A, B)).on, true);
  assert.deepEqual([row(B).on, setIn(world).does[`bit.${B}`]], [true, undefined]);
});

test('taken in beside the one it replaces there wasn\'t room for both: once that one is gone there is, and nobody is named', async () => {
  for (const by of [madeId(50), madeId(999)]) {
    const { world, animations, row } = await begun(), many = sixes(7, 100), [old] = many, last = many.at(-1).play.id, taken = { ...old, play: { ...old.play, id: by, name: 'From somebody' } };
    for (const { play, ...its } of [...many, taken]) await world.disk.save(play.id, writeAnimation({ for: 'bit', ...its, play }), 0);
    await settle();
    assert.equal(row(by < last ? last : by).rests, 'room', 'as long as both are there');
    const { rev, ...answer } = await animations.replace('bit', old.play.id, by);
    assert.deepEqual([answer, animations.list('bit').animations.map(({ rests }) => rests)], [{ id: by, on: true, why: null, pushed: [] }, Array(7).fill(null)]);
  }
});

test('one that can\'t play takes nobody\'s place', async () => {
  const { world, animations } = await begun([[A, 'fly', 'Soar'], [B, 'fly', 'Glide']]);
  assert.deepEqual(await animations.replace('bit', A, B), { refused: { code: 'cannot', text: words('made.play.no.cannot', { name: 'Soar' }), why: 'kind' } });
  assert.equal(world.files.made.size, 2);
});

test('a refusal while one takes another\'s place: the old one is still there and still picked', async () => {
  const { world, window, animations } = await begun([[A, 'walk', 'Strut'], [B, 'walk', 'Limp']]);
  await animations.pick('bit', 'walk', A);
  window.hook = failing('settings.save');
  assert.deepEqual(await animations.replace('bit', A, B), { id: B, refused: { code: 'not-picked', text: words('made.play.no.not-replaced', { name: 'Strut' }) } });
  window.hook = failing('made.remove');
  const half = await quietly(() => animations.replace('bit', A, B));
  assert.deepEqual([half.id, codeOf(half), world.files.made.size], [B, 'not-deleted', 2]);
  window.hook = null;
  assert.equal((await animations.replace('bit', A, B)).refused, undefined);
  assert.deepEqual([setIn(world).plays, [...world.files.made.keys()]], [{ walk: B }, [B]]);
});

// ---------- another one takes its place, and something is chosen at the same moment ----------
// One window. A walks as somebody made it and is open in the editor, and B is to take its place. What walks in the end is always one that is there.
async function crossed(isPicked, { hasDraft = false, as = 'walk' } = {}) {
  const at = await begun([[A, as, 'Strut'], [B, as, 'From somebody']]), { world, animations } = at;
  if (isPicked) await animations.pick('bit', as, A);
  await animations.open('bit', { animation: A });
  if (hasDraft) await step(at, A, 7, as, 'Strut');
  return { ...at, using: (to = as) => animations.use('bit', A, { ...moved(9, A, to), name: 'Strut' }), replacing: () => animations.replace('bit', A, B),
    ends: () => ({ ...setIn(world).plays, there: [...world.files.made].map(([id, text]) => [id, inPlay(text)]) }) };
}
for (const isPicked of [false, true]) for (const at of ['drafts.save', 'made.save', ...(isPicked ? [] : ['settings.save']), 'drafts.remove']) {
  test(`"Use it", and then another one takes its place while that asks for ${at}: the new one plays${isPicked ? '' : ', though the old one was picked only by that "Use it"'}`, async () => {
    const { window, animations, using, replacing, ends } = await crossed(isPicked), [used, replaced] = await crossing(window, using, at, replacing);
    assert.deepEqual([used.id, codeOf(used), replaced.id, codeOf(replaced)], [A, null, B, null]);
    assert.deepEqual(ends(), { walk: B, there: [[B, 2]] });
    assert.deepEqual([replaced.on, animations.list('bit').missing], [true, []]);
    // Undo: the old one is back as it was used last, and walks again.
    assert.deepEqual([(await animations.restore('bit', A, replaced.rev)).on, ends()], [true, { walk: A, there: [[B, 2], [A, 9]] }]);
  });
}
for (const [hasDraft, at] of [[false, 'settings.save'], [false, 'made.remove'], [true, 'settings.save'], [true, 'drafts.remove'], [true, 'made.remove']]) {
  test(`another one takes its place, and then "Use it" while that asks for ${at}${hasDraft ? ', with unfinished changes' : ''}: what walks is there, and is what was asked for last`, async () => {
    const { window, animations, using, replacing, ends } = await crossed(true, { hasDraft }), [replaced, used] = await crossing(window, replacing, at, using), { walk, there } = ends();
    assert.deepEqual([replaced.id, codeOf(replaced)], [B, null]);
    // (Used in time it's the one whose place is taken. Later it goes on as one of its own, or the answer says that nothing came of it.)
    assert.deepEqual([walk, there.some(([id]) => id === A), there.some(([id]) => id === walk)], [used.refused || used.id === A ? B : used.id, false, true], JSON.stringify({ used, there }));
    assert.deepEqual([animations.list('bit').missing, codeOf(await animations.restore('bit', A, replaced.rev))], [[], null]);
  });
}
for (const at of ['settings.save', 'made.remove']) test(`another one takes its place, and then the old one is picked while that asks for ${at}: the new one plays`, async () => {
  const { window, animations, replacing, ends } = await crossed(true), [replaced, picked] = await crossing(window, replacing, at, () => animations.pick('bit', 'walk', A));
  assert.deepEqual([codeOf(replaced), codeOf(picked), ends()], [null, null, { walk: B, there: [[B, 2]] }]);
  assert.deepEqual([(await animations.restore('bit', A, replaced.rev)).on, ends().walk], [true, A]);
});
for (const wasOn of [true, false]) for (const at of [...(wasOn ? [] : ['settings.save']), 'made.remove']) test(`another one takes its place, and then the old one is switched ${wasOn ? 'off' : 'on'} while that asks for ${at}: so is the new one`, async () => {
  const { world, window, animations, row } = await begun([[A, 'idle', 'Hop'], [B, 'idle', 'From somebody']]);
  if (!wasOn) await animations.turn('bit', A, false);
  const [replaced, turned] = await crossing(window, () => animations.replace('bit', A, B), at, () => animations.turn('bit', A, !wasOn));
  assert.deepEqual([codeOf(replaced), codeOf(turned), [...world.files.made.keys()]], [null, null, [B]]);
  assert.deepEqual([row(B).on, setIn(world).does[`bit.${B}`] !== false], [!wasOn, !wasOn]);
});
for (const at of ['drafts.save', 'made.save', 'settings.save', 'drafts.remove']) test(`used for another moment, and then another one is to take its place while that asks for ${at}: it stays, and nobody takes its place`, async () => {
  const { window, using, replacing, ends } = await crossed(true), [used, replaced] = await crossing(window, () => using('sleep'), at, replacing);
  assert.deepEqual([used.on, replaced], [true, { refused: { code: 'moment', text: words('made.play.no.otherMoment', { name: 'Strut' }) } }]);
  assert.deepEqual(ends(), { sleep: A, there: [[A, 9], [B, 2]] });
});
for (const at of ['settings.save', 'made.remove']) test(`another one takes its place, and then it's used for another moment while that asks for ${at}: each plays where it was asked for`, async () => {
  const { window, animations, using, replacing, ends } = await crossed(true), [replaced, used] = await crossing(window, replacing, at, () => using('sleep')), { walk, sleep, there } = ends();
  assert.deepEqual([replaced.id, used.on, walk, sleep, there.some(([id]) => id === used.id), animations.list('bit').missing], [B, true, B, used.id, true, []], JSON.stringify({ replaced, used, there }));
  // (In time the old one stays, for its new moment. Later it's another one that sleeps, and the old one is gone.)
  assert.equal(codeOf(replaced), used.id === A ? 'moment' : null);
});

// ---------- a name ----------
test('another name changes nothing else: neither what is chosen nor its pictures', async () => {
  const { world, window, animations } = await begun([[A, 'walk', 'Strut']]);
  await animations.pick('bit', 'walk', A);
  const { play, ...rest } = readKept(world.files.made.get(A)), before = structuredClone(setIn(world));
  window.asked.length = 0;
  assert.deepEqual(await animations.rename('bit', A, '  March  '), { id: A });
  const { play: now, ...its } = readKept(world.files.made.get(A));
  assert.deepEqual([now, its, setIn(world)], [{ ...play, name: 'March' }, rest, before]);
  assert.deepEqual(window.asked.map(([what]) => what), ['made.save'], 'nothing is chosen anew');
  assert.deepEqual([await animations.rename('bit', A, '   '), readKept(world.files.made.get(A)).play.name], [{ id: A }, 'March']);
});

// ---------- drawn anew ----------
// Bit with another main drawing, larger parts of it in another color, and without one of the letters.
function drawnAnew({ body, ...bit }) {
  const [gone] = Object.values(moved(1, A).follows), other = Object.keys(body.palette).find(ch => ch !== gone), { [gone]: was, ...palette } = body.palette;
  const again = JSON.parse(JSON.stringify(body), (key, value) => (typeof value === 'string' && key !== 'arms' && /^\d+$/.test(key) ? value.replaceAll(gone, other) : value));
  const art = again.art.map((row, r) => (r % 2 ? row.replace(/[^. ]/g, other) : row.replace(/[^. ](?=[^. ])/g, '.')));
  return { gone, design: { ...bit, body: { ...again, palette, art } } };
}

test('one that rests because the companion was drawn anew: opened, renamed and changed it keeps what it was made on, and "Use it" makes it one for today', async () => {
  const { design: today, gone } = drawnAnew(BIT), at = await begun([[A, 'idle', 'Hop']], { designs: { bit: today, ghost: design('ghost') } }), { world, animations, row } = at;
  const onIn = text => { const { on, follows } = readDraft(text).source ?? readKept(text); return { on, follows }; }, was = onIn(world.files.made.get(A));
  assert.ok(Object.values(was.follows).includes(gone), 'it follows a letter that isn\'t there any more');
  assert.equal(row(A).rests, 'redrawn');
  assert.equal((await animations.turn('bit', A, true)).why, 'redrawn');
  assert.equal(codeOf(await animations.rename('bit', A, 'Jump')), null);
  assert.deepEqual([onIn(world.files.made.get(A)), row(A).rests], [was, 'redrawn'], 'a name says nothing about that');
  const { editor } = await animations.open('bit', { animation: A });
  assert.deepEqual([editor.design, editor.on, world.files.drafts.size], [today, was.on, 0]);
  await step(at, A, 7, 'idle', 'Jump');
  assert.deepEqual(onIn([...world.files.drafts.values()][0]), was, 'and neither does a draft');
  const its = { ...moved(7, A), name: 'Jump' };
  assert.deepEqual(await animations.beforeUse('bit', its), { id: A, why: null, pushed: [] });
  assert.deepEqual(await animations.use('bit', A, its), { id: A, became: 'kept', on: true, why: null, pushed: [] });
  const now = readKept(world.files.made.get(A));
  assert.deepEqual([now.on.art, row(A).rests, world.files.drafts.size], [today.body.art.map(line => line.replaceAll(' ', '.')), null, 0]);
  assert.ok(!Object.values(now.follows).includes(gone) && Object.keys(moved(7, A).colors).every(ch => now.colors[ch]), 'what followed that has its color still');
  assert.deepEqual(now.play, { ...moved(7, A).play, name: 'Jump' });
});

test('"Use it" of one that was drawn anew makes it one for today also when the design isn\'t loaded yet', async () => {
  const { design: today } = drawnAnew(BIT), { world, window: first } = await begun([[A, 'idle', 'Hop']], { designs: { bit: today, ghost: design('ghost') } });
  first.close();
  const window = world.open({ here: ['ghost'] }), { animations } = window;
  window.runtime.later.set('bit', today);
  await animations.ready;
  await settle();
  const { on, why } = await animations.use('bit', A, { ...moved(7, A), name: 'Jump' }), now = readKept(world.files.made.get(A));
  assert.deepEqual([on, why, now.on.art, animations.list('bit').animations.map(({ rests }) => rests)], [true, null, today.body.art.map(line => line.replaceAll(' ', '.')), [null]]);
  assert.deepEqual([now.play.name, inPlay(world.files.made.get(A)), world.files.drafts.size], ['Jump', 7, 0]);
});

test('onToday: the same one where nothing differs, or where its pictures don\'t go with today\'s drawing; never a letter that isn\'t there', () => {
  const { design: today, gone } = drawnAnew(BIT);
  for (const as of MOMENTS) assert.equal(onToday(moved(1, A, as), BIT)?.on.art.length, moved(1, A, as).on.art.length);
  const its = moved(1, A), now = onToday(its, today);
  assert.equal(onToday(now, today), now);
  assert.deepEqual([now.play, now.colors, Object.hasOwn(now.on.palette, gone)], [its.play, its.colors, false]);
  // (In our drawings an empty square can be a space.)
  const spaces = ({ body, ...bit }) => ({ ...bit, body: { ...body, art: body.art.map(line => line.replaceAll('.', ' ')) } }), spaced = spaces(today);
  assert.deepEqual([onToday(now, spaced) === now, onToday(its, spaced)], [true, now]);
  // Flying the pictures have to be as large as the drawing: with a taller one there is no file for today.
  const tall = { ...BIT, body: { ...BIT.body, art: [BIT.body.art[0].replace(/./g, '.'), ...BIT.body.art] } }, flying = moved(1, A, 'fly');
  assert.equal(onToday(flying, tall), flying);
  assert.equal(onToday(its, { ...BIT, body: { ...BIT.body, art: undefined } }), its);
});

test('a draft that says only what "Use it" has made one for today of goes at the next start, though it was made on the old drawing', async () => {
  const { design: today } = drawnAnew(BIT), at = await begun([[A, 'idle', 'Hop']], { designs: { bit: today, ghost: design('ghost') } }), { world, window, animations } = at;
  await animations.open('bit', { animation: A });
  await step(at, A, 7, 'idle', 'Hop');
  window.hook = failing('drafts.remove');
  await quietly(() => animations.use('bit', A, { ...moved(7, A), name: 'Hop' }));
  assert.deepEqual([inPlay(world.files.made.get(A)), [...world.files.drafts.values()].map(inPlayDraft)], [7, [7]]);
  assert.notDeepEqual(readDraft([...world.files.drafts.values()][0]).source.on, readKept(world.files.made.get(A)).on);
  window.close();
  const next = await another(world);
  assert.deepEqual([world.files.drafts.size, next.row(A).draft, next.row(A).rests], [0, false, null]);
});

// ---------- a design that isn't loaded ----------
test('one whose design isn\'t loaded: the list says what it knows, and it\'s loaded and saved as soon as somebody chooses something', async () => {
  const at = await begun([[A, 'walk', 'Strut'], [B, 'idle', 'Hop']]), { world } = at;
  at.window.close();
  const window = world.open({ here: ['ghost'] }), { runtime, animations } = window, told = [];
  runtime.later.set('bit', BIT);
  const { ready } = runtime, asked = [];
  runtime.ready = (...args) => { asked.push(args); return ready(...args); };
  await animations.ready;
  await settle();
  animations.on(id => told.push(id));
  assert.equal(animations.canHave('bit'), null);
  assert.deepEqual(animations.list('bit'), { ...NONE, animations: [[A, 'walk', 'Strut'], [B, 'idle', 'Hop']].map(([id, as, name]) => ({ id, name, as, on: null, rests: null, notIn: null, draft: false, locked: false })) });
  assert.deepEqual(await animations.pick('bit', 'walk', A), { id: A, on: true, why: null, pushed: [] });
  assert.deepEqual([asked, setIn(world).plays], [[[['bit'], { moves: false }]], { walk: A }]);
  assert.deepEqual([animations.canHave('bit'), animations.list('bit').animations.map(({ on }) => on)], [true, [true, true]]);
});

for (const [what, run] of Object.entries({
  open: async animations => assert.deepEqual((await animations.open('bit', { animation: A })).editor.design, BIT),
  turn: async (animations, world) => { assert.equal((await animations.turn('bit', B, false)).on, false); assert.equal(setIn(world).does[`bit.${B}`], false); },
  beforeUse: async animations => assert.equal((await animations.beforeUse('bit', { ...moved(1, C), name: 'Hop' })).why, null),
  replace: async (animations, world) => { assert.equal((await animations.replace('bit', B, D)).id, D); assert.equal(world.files.made.has(B), false); },
  remove: async (animations, world) => { const { rev } = await animations.remove('bit', A); assert.equal((await animations.restore('bit', A, rev)).id, A); assert.equal(world.files.made.size, 3); },
})) test(`${what}, for one whose design isn't loaded`, async () => {
  const at = await begun([[A, 'walk'], [B, 'idle'], [D, 'idle']]);
  at.window.close();
  const window = at.world.open({ here: [] });
  window.runtime.later.set('bit', BIT);
  await window.animations.ready;
  await settle();
  await run(window.animations, at.world);
});

// ---------- numbers ----------
test('one more than there may be is refused in words, and what was made stays a draft', async () => {
  const world = skinWindows();
  for (let n = 100; n < 100 + MOST_OF['companion-animation']; n++) await world.disk.save(madeId(n), file(n, madeId(n), 'idle', `Hop ${n}`), 0);
  const at = await another(world), { animations } = at, { id } = await animations.open('bit', { as: 'idle' });
  await step(at, id, 5);
  const answer = await animations.use('bit', id, { ...moved(5, id), name: 'Dance' });
  assert.deepEqual([codeOf(answer), answer.refused.text], ['too-many', words('made.take.no.too-many-animations')]);
  assert.deepEqual([world.files.made.size, [...world.files.drafts.values()].map(inPlayDraft)], [50, [5]]);
});

test('no room for more unfinished ones: all three kinds are named, so somebody can choose what goes', async () => {
  const world = skinWindows();
  await world.disk.drafts.save(B, writeDraft({ name: 'Dusk', source: skinWork({ for: 'bit', skin: colored(1, A) }) }), 0);
  await world.disk.drafts.save(C, writeDraft({ name: 'Hop', source: animationWork({ for: 'bit', ...moved(1, D) }) }), 0);
  const at = await another(world), { window, animations } = at, { id } = await animations.open('bit', { as: 'idle' }), { emptySource, paint } = await import('../maker/source.js');
  const drawing = window.drafts.keep(madeId(9), paint(emptySource(), 'front', [[3, 3]], '#ff0000'), 'Kim');
  await pass(800);
  await drawing;
  window.hook = (go, what) => { if (what === 'drafts.save') throw refusal('too-many'); return go(); };
  const answer = await quietly(() => step(at, id, 5));
  assert.equal(codeOf(answer), 'too-many');
  const kinds = [...answer.refused.unfinished, ...animations.unfinished()].map(({ kind, name }) => [kind, name]);
  for (const one of [['companion', 'Kim'], ['companion-skin', 'Dusk'], ['companion-animation', 'Hop']]) assert.equal(kinds.filter(other => String(other) === String(one)).length, 2, JSON.stringify([one, kinds]));
});

// ---------- two windows ----------
test('two windows change the same one: the second goes on as one of its own, and nothing is written over', async () => {
  const one = await begun([[A, 'walk', 'Strut']]), { world } = one, two = await another(world);
  await one.animations.pick('bit', 'walk', A);
  await one.animations.open('bit', { animation: A });
  await two.animations.open('bit', { animation: A });
  await one.animations.use('bit', A, { ...moved(5, A, 'walk'), name: 'Strut' });
  await settle();
  const answer = await two.animations.use('bit', A, { ...moved(6, A, 'walk'), name: 'Limp' });
  assert.deepEqual([answer.became, answer.from, answer.text, answer.on], ['as-new', A, words('made.play.usedAsNew'), true]);
  assert.deepEqual([inPlay(world.files.made.get(A)), inPlay(world.files.made.get(answer.id)), setIn(world).plays], [5, 6, { walk: answer.id }]);
});

test('what another window picks is seen here, and a switch it turns off stays off', async () => {
  const one = await begun([[A, 'walk'], [B, 'idle']]), two = await another(one.world);
  await one.animations.pick('bit', 'walk', A);
  await one.animations.turn('bit', B, false);
  await settle();
  assert.deepEqual([two.row(A).on, two.row(B).on], [true, false]);
  await two.animations.pick('bit', 'walk', null);
  assert.deepEqual([one.row(A).on, one.row(B).on, setIn(one.world)], [false, false, { plays: {}, does: { [`bit.${B}`]: false } }]);
});
