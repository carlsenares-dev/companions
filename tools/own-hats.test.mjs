// The hats somebody made, as the menu asks for them (maker/own-hats.js): what the button at the end keeps and puts on, what a change, a
// deletion and a copy leave alone, how many there may be, what a draft remembers, and who wears one. On the rules of both hosts.
//   node --test tools/own-hats.test.mjs
import { settle } from './lib/skin-windows.mjs';     // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { design } from './live-runtime.mjs';
import { quietly, world as worldOf } from './lib/skin-hosts.mjs';
import { EVERYONE, KINDS, readDraft, readKept } from '../engine/made-file.js';
import { placeOf } from '../engine/hat-place.js';
import { hatHeight, OUTFITS } from '../engine/outfits.js';
import { hatOf, writeHat } from '../engine/own-file.js';

mock.timers.enable({ apis: ['setTimeout'] });
const id = n => `my-${String(n).padStart(12, '0')}`, STRAW = { name: 'Straw hat', for: EVERYONE, colors: { a: '#E9C46A', b: '#2A9D8F' }, rows: ['aaaaaaaa', '..bbbb..'] };
const file = (n, more = {}) => { const { for: whose, ...hat } = { ...STRAW, ...more }; return writeHat({ for: whose, hat: { ...hat, id: id(n) } }); };
const both = (name, run) => { for (const host of ['preview', 'app']) test(`${name} (${host})`, () => quietly(() => run(worldOf(host)))); };
const head = (window, who) => window.runtime.getCompanion(who).outfit.head, choose = async (window, who, key) => { window.runtime.setCompanion(who, { outfit: { body: 'none', head: key } }); await settle(); };
const names = (window, who = EVERYONE) => window.hats.list(who).hats.map(({ name }) => name);
async function begin(window, who, how) { const found = await window.hats.open(who, how); assert.ok(!found.refused, found.refused?.text); return found; }
const over = async kept => { mock.timers.tick(5000); await settle(); return kept; };   // (what is colored is kept a moment later)
// A new hat, made over somebody's head and kept with the button at the end.
async function made(window, who, more = {}) {
  const { id: its } = await begin(window, who);
  const answer = await window.hats.use(EVERYONE, its, { hat: { ...STRAW, ...more, id: its, over: who, start: 'cap', mirror: true }, name: more.name ?? null }, who);
  await settle();
  return answer;
}

both('one that nobody has named is called what it was begun with, and the next one like it has a number', async w => {
  const window = await w.open();
  for (const name of ['Cap', 'Cap', 'Crown']) {
    const { id: its } = await begin(window, 'bit');
    await window.hats.use(EVERYONE, its, { hat: { ...STRAW, id: its, name, over: 'bit' }, name: null }, 'bit');
  }
  assert.deepEqual(names(window).sort(), ['Cap', 'Cap 2', 'Crown']);
});

both('a new one is kept, and worn by the one it was made on alone', async w => {
  const window = await w.open(), answer = await made(window, 'bit');
  assert.deepEqual([answer.worn, head(window, 'bit'), head(window, 'ghost'), names(window)], [true, answer.id, 'none', ['Straw hat']]);
  assert.deepEqual([w.drafts().size, w.made().size], [0, 1]);
  assert.ok(!/over|start|mirror/.test(w.made().get(answer.id)), 'its file has only the hat');
  assert.deepEqual(window.runtime.hats.map(({ id: its, for: whose }) => [its, whose]), [[answer.id, EVERYONE]], 'the runtime has it');
  assert.equal(window.runtime.placeOf, placeOf, 'and hears where hats sit');
  await choose(window, 'ghost', answer.id);
  const next = await w.restart();
  assert.deepEqual([names(next), next.runtime.hats.length, w.kind === 'app' || head(next, 'bit')], [['Straw hat'], 1, w.kind === 'app' || answer.id]);
});

both('a change, another `for` and Delete leave everybody\'s choice alone, and it is back on them with the hat', async w => {
  const window = await w.open(), { id: its } = await made(window, 'bit');
  await choose(window, 'ghost', its);
  const { editor } = await begin(window, 'ghost', { hat: its });
  assert.deepEqual([editor.isKept, editor.on, editor.hat.rows, editor.for], [true, 'ghost', STRAW.rows, EVERYONE]);
  await choose(window, 'bit', 'crown');
  const answer = await window.hats.use(EVERYONE, its, { hat: { ...editor.hat, colors: { ...STRAW.colors, b: '#112233' } }, name: null }, 'ghost');
  assert.deepEqual([answer.id, head(window, 'bit'), head(window, 'ghost'), window.hats.get(its).colors.b], [its, 'crown', its, '#112233']);
  // For Ghost alone now: only that is another one, and it's kept, also after a restart.
  await begin(window, 'ghost', { hat: its });
  await window.hats.use(EVERYONE, its, { hat: { ...window.hats.get(its), for: 'ghost' }, name: null }, 'ghost');
  assert.deepEqual([readKept(w.made().get(its)).for, window.hats.list('bit').hats.length, window.hats.list('ghost').hats.length], ['ghost', 0, 1]);
  const { rev, refused } = await window.hats.remove(EVERYONE, its);
  assert.deepEqual([refused, head(window, 'ghost'), window.hats.list('ghost').missing, window.runtime.hats], [undefined, its, { id: its, name: 'Straw hat' }, []]);
  const back = await window.hats.restore(EVERYONE, its, rev);
  assert.deepEqual([back.refused, back.id, head(window, 'ghost'), window.runtime.hats.length], [undefined, its, its, 1]);
});

both('brought back after a restart it is worn where it is still chosen', async w => {
  const window = await w.open(), { id: its } = await made(window, 'bit');
  await window.hats.remove(EVERYONE, its);
  await settle();
  const next = await w.restart(), { rows } = await next.drafts.deleted(), row = rows.find(one => one.id === its);
  assert.deepEqual([row.kind, row.for, row.name], ['companion-hat', EVERYONE, 'Straw hat']);
  const back = await next.drafts.restoreDeleted(row);
  await settle();
  assert.deepEqual([back.refused, back.id, names(next), next.runtime.hats.map(one => one.id)], [undefined, its, ['Straw hat'], [its]]);
});

both('a draft remembers over whose head it is drawn, for whom it is, what it began as and the switch, also with nothing on the grid', async w => {
  const window = await w.open(), { id: its } = await begin(window, 'ghost'), hat = { id: its, name: 'My hat', colors: {}, rows: [], for: 'ghost', over: 'ghost', start: 'blank', mirror: false };
  const answer = window.hats.keep(EVERYONE, its, hat, null);
  mock.timers.tick(5000); await settle();
  assert.ok(!(await answer).refused);
  assert.deepEqual(window.hats.list().drafts.map(({ id: one, name, for: whose }) => [one, name, whose]), [[its, 'My hat', 'ghost']]);
  assert.deepEqual([window.hats.list('bit').drafts.length, window.hats.list('ghost').drafts.length], [0, 1], 'only the one it\'s for has it on its page');
  const next = await w.restart(), found = await begin(next, null, { hat: its });
  assert.deepEqual([found.from, found.editor.on, found.editor.for, found.editor.name, found.editor.isKept], ['draft', 'ghost', 'ghost', '', false]);
  assert.deepEqual([found.editor.hat.start, found.editor.hat.mirror, found.editor.hat.rows], ['blank', false, []]);
  // Without that companion the draft and its hat stay, and it's drawn over another head.
  delete next.runtime.inspect.all.ghost;
  assert.deepEqual([(await begin(next, null, { hat: its })).editor.on, next.hats.list().drafts.length], ['bit', 1]);
  assert.equal([...w.drafts().values()].map(text => readDraft(text).source.over)[0], 'ghost');
});

both('whom the kept one is for is said besides what its draft says, and the draft has nothing of that', async w => {
  const window = await w.open();
  await window.made.takeIn(file(1, { for: 'ghost' })); await settle();
  const { editor } = await begin(window, null, { hat: id(1) });
  assert.deepEqual([editor.on, editor.for, editor.keptFor], ['ghost', 'ghost', 'ghost']);
  window.hats.keep(EVERYONE, id(1), { ...editor.hat, for: EVERYONE, over: 'bit' }, null);
  mock.timers.tick(5000); await settle();
  assert.deepEqual([...w.drafts().values()].map(text => { const { source } = readDraft(text); return [source.for, source.over, 'keptFor' in source]; }), [[EVERYONE, 'bit', false]]);
  const next = await w.restart(), again = await begin(next, null, { hat: id(1) });
  assert.deepEqual([again.from, again.editor.on, again.editor.for, again.editor.keptFor, again.editor.isKept], ['draft', 'bit', EVERYONE, 'ghost', true]);
  assert.equal((await begin(next, 'bit')).editor.keptFor, null, 'a new one');
});

both('discarded and deleted with its unfinished changes, a draft comes back with all it had', async w => {
  const window = await w.open(), { id: its } = await made(window, 'bit'), { editor } = await begin(window, 'bit', { hat: its });
  window.hats.keep(EVERYONE, its, { ...editor.hat, colors: { ...STRAW.colors, a: '#010203' }, over: 'ghost', mirror: true }, null);
  mock.timers.tick(5000); await settle();
  assert.ok(window.hats.list().hats[0].draft);
  assert.ok(!(await window.hats.discard(EVERYONE, its)).refused);
  assert.deepEqual([window.hats.list().hats[0].draft, w.drafts().size], [false, 0]);
  assert.ok(!(await window.hats.undoDiscard(EVERYONE, its)).refused);
  const { rev } = await window.hats.remove(EVERYONE, its);
  assert.deepEqual([w.drafts().size, w.made().size], [0, 0]);
  await window.hats.restore(EVERYONE, its, rev);
  await settle();
  const again = await begin(window, null, { hat: its });
  assert.deepEqual([again.from, again.editor.on, again.editor.hat.colors.a, again.editor.hat.mirror, window.hats.get(its).colors.a], ['draft', 'ghost', '#010203', true, STRAW.colors.a]);
});

both('a copy is another hat that nobody wears: of one of theirs, and of each of ours', async w => {
  const window = await w.open(), { id: its } = await made(window, 'ghost', { for: 'ghost' }), copy = await window.hats.copy(EVERYONE, its);
  assert.deepEqual([copy.id === its, copy.name, window.hats.get(copy.id).for, window.hats.get(copy.id).rows], [false, 'Straw hat 2', 'ghost', STRAW.rows]);
  assert.equal((await window.hats.copy(EVERYONE, copy.id)).name, 'Straw hat 3');
  for (const key of Object.keys(OUTFITS.head).filter(key => key !== 'none')) {
    const { id: ours, name } = await window.hats.copy(EVERYONE, key, OUTFITS.head[key]), hat = window.hats.get(ours);
    assert.deepEqual([name, hat.for, hat.rows.length, !!hatOf(hat)], [OUTFITS.head[key], EVERYONE, hatHeight(key), true], key);
  }
  await settle();
  assert.deepEqual([head(window, 'ghost'), head(window, 'bit')], [its, 'none']);
  assert.equal(w.made().size, 3 + Object.keys(OUTFITS.head).length - 1);
  assert.equal((await window.hats.copy(EVERYONE, id(77))).refused.code, 'gone');
});

both('a copy of one whose name leaves no room for a number is called as one without a name is', async w => {
  const window = await w.open(), name = `x${'\u0301'.repeat(383)}`;      // (one character, which takes all the room there is)
  await window.made.takeIn(file(1, { name }));
  assert.equal(window.hats.get(id(1)).name, name);
  for (const called of ['My hat 2', 'My hat 3']) {
    const copy = await window.hats.copy(EVERYONE, id(1));
    assert.deepEqual([copy.refused, copy.name, window.hats.get(copy.id)?.name], [undefined, called, called]);
  }
});

both('there are at most a hundred: making, copying, opening a file and bringing back are refused in words and touch nothing', async w => {
  const window = await w.open(), most = KINDS['companion-hat'].most, { id: first } = await made(window, 'bit'), { rev } = await window.hats.remove(EVERYONE, first), { id: begun } = await begin(window, 'bit');
  assert.equal(most, 100);
  for (let n = 1; n <= most; n++) assert.ok((await window.made.takeIn(file(n, { name: `Hat ${n}` }))).id, String(n));
  await settle();
  const before = new Map(w.made()), refusals = [
    await window.hats.use(EVERYONE, begun, { hat: { ...STRAW, id: begun }, name: null }, 'ghost'), await window.hats.copy(EVERYONE, id(1)), await window.hats.copy(EVERYONE, 'crown', 'Crown'),
    await window.made.takeIn(file(200)), await window.hats.restore(EVERYONE, first, rev)];
  await settle();
  for (const [i, { refused }] of refusals.entries()) { assert.equal(refused?.code, 'too-many', String(i)); assert.ok(refused.text.includes('100'), refused.text); }
  assert.deepEqual([[...w.made()], head(window, 'ghost'), window.hats.noMore().code], [[...before], 'none', 'too-many']);
  // One less, and what was refused can be had.
  await window.hats.remove(EVERYONE, id(1));
  assert.ok(!(await window.hats.use(EVERYONE, begun, { hat: { ...STRAW, id: begun }, name: null }, 'ghost')).refused);
});

both('with a hundred there, one that was deleted with unfinished changes stays deleted with them, and both are back once there is room', async w => {
  const window = await w.open(), { id: its } = await made(window, 'bit'), { editor } = await begin(window, 'bit', { hat: its });
  window.hats.keep(EVERYONE, its, { ...editor.hat, colors: { ...STRAW.colors, a: '#010203' } }, null);
  mock.timers.tick(5000); await settle();
  assert.ok(window.hats.list().hats[0].draft);
  const { rev } = await window.hats.remove(EVERYONE, its);
  for (let n = 1; n <= KINDS['companion-hat'].most; n++) await window.made.takeIn(file(n));
  await settle();
  const { rows } = await window.drafts.deleted(), row = rows.find(one => one.id === its);
  assert.equal(row.draft.source.hat.colors.a, '#010203');
  for (const back of [() => window.hats.restore(EVERYONE, its, rev), () => window.drafts.restoreDeleted(row)]) {
    const { refused } = await back();
    await settle();
    assert.deepEqual([refused?.code, w.made().size, w.drafts().size, window.hats.list().drafts], ['too-many', 100, 0, []]);
  }
  await window.hats.remove(EVERYONE, id(1));
  const back = await window.drafts.restoreDeleted(row);
  await settle();
  assert.deepEqual([back.refused, back.id, w.made().size, w.drafts().size, window.hats.list().hats.find(one => one.id === its)?.draft], [undefined, its, 100, 1, true]);
});

both('with two windows, too', async w => {
  const one = await w.open(), other = await w.open();
  for (let n = 1; n < KINDS['companion-hat'].most; n++) await one.made.takeIn(file(n));
  await settle();
  assert.ok(!(await one.hats.copy(EVERYONE, id(1))).refused);
  await settle();
  assert.equal((await other.hats.copy(EVERYONE, id(2))).refused.code, 'too-many');
  assert.equal(w.made().size, 100);
  assert.deepEqual([one.hats.list().hats.length, other.hats.list().hats.length], [100, 100]);
});

both('who wears it is everybody who has chosen it, also one that isn\'t loaded', async w => {
  const window = await w.open(), { id: its } = await made(window, 'bit'), { runtime } = window, wearers = () => window.hats.wearers().get(its)?.sort();
  assert.deepEqual(wearers(), ['bit']);
  await choose(window, 'ghost', its);
  assert.deepEqual(wearers(), ['bit', 'ghost']);
  runtime.later.set('cat', design('cat')); runtime.later.set('fox', design('fox'));
  runtime.getPreference = (key, otherwise) => (key === 'companion.cat' ? JSON.stringify({ outfit: { head: its } }) : otherwise ?? null);
  assert.deepEqual(wearers(), ['bit', 'cat', 'ghost']);
  await choose(window, 'bit', 'crown');
  assert.deepEqual([wearers(), [...window.hats.wearers().keys()]], [['cat', 'ghost'], [its]], 'and ours are none of them');
});

both('a new one for another companion than the one it is made on isn\'t put on that one', async w => {
  const window = await w.open(), answer = await made(window, 'bit', { for: 'ghost' });
  assert.deepEqual([answer.worn, head(window, 'bit'), head(window, 'ghost'), names(window, 'ghost'), names(window, 'bit')], [false, 'none', 'none', ['Straw hat'], []]);
});

both('what couldn\'t be kept leaves the draft, and what couldn\'t be put on says so', async w => {
  const window = await w.open(), { id: its } = await begin(window, 'bit'), about = { hat: { ...STRAW, id: its, over: 'bit' }, name: null };
  w.refuse.add('made.save');
  const no = await window.hats.use(EVERYONE, its, about, 'bit');
  assert.deepEqual([!!no.refused, head(window, 'bit'), w.made().size, w.drafts().size], [true, 'none', 0, 1], 'the draft first, then the hat, then the choice');
  w.refuse.delete('made.save');
  const yes = await window.hats.use(EVERYONE, its, about, 'bit');
  await settle();
  assert.deepEqual([yes.worn, head(window, 'bit'), w.made().size, w.drafts().size], [true, its, 1, 0]);
});

both('one that is kept and couldn\'t be put on is put on by the next try, and not any more once it was opened anew', async w => {
  const window = await w.open(), use = (its, whom, more) => window.hats.use(EVERYONE, its, { hat: { ...STRAW, id: its, over: whom, ...more }, name: null }, whom);
  for (const whom of ['bit', 'ghost']) {
    const { id: its } = await begin(window, whom), had = w.made().size;
    w.refuse.add('settings.save');
    const no = await use(its, whom);
    await settle();
    assert.deepEqual([no.refused?.code, no.id, no.worn, head(window, whom), w.made().size, w.drafts().size], ['not-worn', its, false, 'none', had + 1, 1], whom);
    w.refuse.delete('settings.save');
    const isAnew = whom === 'ghost';
    if (isAnew) await begin(window, whom, { hat: its });
    const yes = await use(its, whom, { colors: { ...STRAW.colors, a: '#010203' } });
    await settle();
    assert.deepEqual([yes.refused, yes.worn, head(window, whom), window.hats.get(its).colors.a, w.drafts().size], [undefined, !isAnew, isAnew ? 'none' : its, '#010203', 0], whom);
  }
  // And once it's on, it's one like any other: another change leaves the choice alone.
  const its = head(window, 'bit');
  await choose(window, 'bit', 'crown');
  assert.deepEqual([(await use(its, 'bit')).worn, head(window, 'bit')], [false, 'crown']);
});

both('an unfinished one is the same object in every list, until it is another one', async w => {
  const window = await w.open(), { id: its } = await begin(window, 'bit'), step = async a => {
    window.hats.keep(EVERYONE, its, { ...STRAW, id: its, over: 'bit', colors: { ...STRAW.colors, a } }, null);
    mock.timers.tick(5000); await settle();
    return window.hats.list().drafts[0].hat;
  };
  const first = await step('#010203');
  assert.equal(window.hats.list('ghost').drafts[0].hat, first);
  const next = await step('#010204');
  assert.deepEqual([first.colors.a, next.colors.a, window.hats.list().drafts[0].hat === next], ['#010203', '#010204', true]);
});

both('the name with the number of the change is in nothing that is kept', async w => {
  const window = await w.open(), { id: its } = await made(window, 'bit');
  await choose(window, 'ghost', its);
  assert.ok(![...w.made().values(), ...w.drafts().values(), JSON.stringify([head(window, 'bit'), head(window, 'ghost')])].some(text => /my-[a-z0-9]{12}:\d/.test(text)));
});

both('two windows go on with the same unfinished hat: the second one goes on as one of its own, and undone it leaves nothing', async w => {
  const here = await w.open(), { id: its } = await made(here, 'bit'), hat = more => ({ ...STRAW, id: its, over: 'bit', start: 'cap', mirror: true, ...more }), wide = n => ({ rows: ['a'.repeat(6 + n)] });
  await begin(here, 'bit', { hat: its });
  await over(here.hats.keep(EVERYONE, its, hat(wide(1)), null));
  const there = await w.open();
  await begin(there, 'bit', { hat: its });
  await over(here.hats.keep(EVERYONE, its, hat(wide(2)), null));
  const apart = await over(there.hats.keep(EVERYONE, its, hat(wide(3)), null));
  assert.deepEqual([apart.became, apart.id === its, w.drafts().size], ['as-new', false, 2]);
  // (Undo right after it: the editor there has only just been told the id.)
  const undone = await over(there.hats.keep(EVERYONE, apart.id, null, null, 'opening'));
  assert.deepEqual([undone.became, w.drafts().size], ['empty', 1]);
  assert.deepEqual([...w.drafts().values()].map(text => readDraft(text).source.hat.rows), [wide(2).rows], 'the other window still has its own');
  const again = await w.restart();
  assert.deepEqual(again.hats.list(EVERYONE).drafts, []);
});
