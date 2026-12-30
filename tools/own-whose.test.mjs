// For which companions somebody has made skins or animations (whose() of maker/own-skins.js and maker/own-animations.js), so that a page that
// shows all of them needn't ask for every companion there is: just those whose list has something.
//   node --test tools/own-whose.test.mjs
import { colored, settle, skinWindows } from './lib/skin-windows.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import { isMadeId } from '../engine/made-file.js';
import assert from 'node:assert/strict';
import { ID, put, small, tinted, withTinted } from './lib/drawn-skins.mjs';
import { everyMoment } from './lib/made-plays.mjs';
import { madeId, moved } from './lib/play-windows.mjs';
import { quietly, world as worldOf } from './lib/skin-hosts.mjs';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { MOST_OF } from '../runtime/made.js';
import { STRINGS } from '../ui/strings.js';

mock.timers.enable({ apis: ['setTimeout'] });
const pass = async ms => { mock.timers.tick(ms); await settle(); };
const ready = async window => { await window.animations.ready; return window; };   // (they are only there once somebody asks for them)
const A = madeId(1), B = madeId(2), NEWCOMER = 'newcomer';     // (NEWCOMER: a companion that this version doesn't know)
const skinFile = (id, of = 'bit') => writeSkin({ for: of, skin: colored(1, id) }), playFile = (id, as, of = 'bit') => writeAnimation({ for: of, ...moved(1, id, as) });

// What whose() says, held against the list of every companion there is.
function whose(window, kind) {
  const its = window[kind], every = new Set([...window.runtime.getCompanions(), ...window.drafts.all({ every: true }).map(({ id }) => id), NEWCOMER, 'nobody']);
  const has = id => Object.values(its.list(id)).some(part => (Array.isArray(part) ? part.length > 0 : !!part)), said = its.whose(), isOnItsPage = id => kind === 'animations' && isMadeId(id);   // (those of a companion somebody made are said by its own page alone)
  assert.equal(new Set(said).size, said.length, 'nobody twice');
  assert.deepEqual([...said].sort(), [...every].filter(id => !isOnItsPage(id) && has(id)).sort());
  return [...said].sort();
}
const both = window => [whose(window, 'skins'), whose(window, 'animations')];

test('whoever has a file of that kind, and nobody else; one that this version doesn\'t know is none of them, but its file takes a place', async () => {
  const world = skinWindows();
  assert.deepEqual(both(await ready(await world.start())), [[], []]);
  await world.disk.save(A, skinFile(A), 0);
  await world.disk.save(B, playFile(B, 'walk', 'ghost').replace('"for":"ghost"', `"for":"${NEWCOMER}"`), 0);
  const window = await ready(await world.start());
  assert.deepEqual(both(window), [['bit'], []]);
  assert.deepEqual([window.animations.canHave(NEWCOMER), window.animations.list(NEWCOMER)], [false, { animations: [], drafts: [], missing: [] }]);
  assert.equal(window.animations.noMore('bit'), null);
  for (let n = 100; n < 99 + MOST_OF['companion-animation']; n++) await world.disk.save(madeId(n), playFile(madeId(n), 'idle'), 0);
  await settle();
  assert.deepEqual([both(window), window.animations.noMore('bit').code], [[['bit'], ['bit']], 'too-many'], 'with that one there are 50');
});

for (const kind of ['skins', 'animations']) test(`one that is only begun counts from its first step on, and as long as it is there (${kind})`, async () => {
  const world = skinWindows(), window = await ready(await world.start()), its = window[kind], { id } = await its.open('ghost', { as: 'idle' });
  const step = n => its.keep('ghost', id, kind === 'skins' ? colored(n, id) : moved(n, id), 'Dance');
  assert.deepEqual(whose(window, kind), [], 'nothing is in it yet');
  const kept = step(1);
  assert.deepEqual(whose(window, kind), ['ghost'], 'before the host has it, too');
  await pass(800);
  await kept;
  assert.deepEqual([whose(window, kind), whose(await ready(await world.start()), kind)], [['ghost'], ['ghost']], 'and after another start');
  await its.discard('ghost', id);
  assert.deepEqual(whose(window, kind), []);
  await its.undoDiscard('ghost', id);
  assert.deepEqual(whose(window, kind), ['ghost']);
});

test('one that is chosen and isn\'t here counts, too: the list names it', async () => {
  const world = skinWindows();
  await world.disk.save(A, skinFile(A), 0);
  await world.disk.save(B, playFile(B, 'walk'), 0);
  const window = await ready(await world.start()), { skins, animations } = window;
  await skins.wear('bit', A);
  await animations.pick('bit', 'walk', B);
  await skins.remove('bit', A);
  await animations.remove('bit', B);
  assert.deepEqual([both(window), skins.list('bit').missing.id, animations.list('bit').missing[0].id], [[['bit'], ['bit']], A, B]);
  await skins.wear('bit', null);
  assert.deepEqual(both(window), [[], ['bit']]);
  await animations.pick('bit', 'walk', null);
  assert.deepEqual(both(window), [[], []]);
});

test('of the companions somebody made, those with a skin; not one that is deleted, until it\'s back, nor a drawing that was never used', async () => {
  const world = skinWindows(), window = await ready(await world.start()), { drafts, skins } = window;
  await put(window, withTinted(small(), [A, 7]), { isNew: true });
  assert.deepEqual([both(window), skins.canHave(ID)], [[[], []], false], 'what it brings along is for the companion it becomes');
  await drafts.discard(ID);
  await put(window, small());
  assert.deepEqual(both(window), [[], []]);
  const { id } = await skins.open(ID);
  assert.equal((await skins.use(ID, id, { skin: tinted(small(), 5, id), name: 'Sunset' })).became, 'kept');
  assert.deepEqual(both(window), [[ID], []]);
  assert.equal(skins.list(ID).skins[0].worn, true);
  // Its unfinished skin goes with it. What it wears stays chosen.
  await skins.open(ID, { skin: id });
  const kept = skins.keep(ID, id, tinted(small(), 6, id), 'Sunset');
  await pass(800);
  await kept;
  const { rev } = await drafts.remove(ID);
  assert.deepEqual([both(window), world.files.drafts.size, world.chosen(ID)], [[[], []], 0, id]);
  await drafts.restore(ID, rev);
  const { skins: [row] } = skins.list(ID);
  assert.deepEqual([both(window), row.id, row.draft, row.worn], [[[ID], []], id, true, true]);
});

// ---------- the animations of a companion somebody made ----------
// They are in its file, and whose() doesn't name it for those: its own page has them.
for (const kind of ['preview', 'app']) test(`a companion somebody made goes with its animations and comes back with all of them, and nothing of them is anywhere else (${kind})`, async t => {
  const w = worldOf(kind), window = await ready(await w.open()), source = everyMoment(small()), file = () => w.made().get(ID);
  t.after(() => { for (const one of [...w.windows]) one.close(); });
  await quietly(async () => {
    await put(window, source);
    const before = file(), ids = source.plays.map(play => play.id);
    assert.ok(ids.length >= 4 && ids.every(id => before.includes(id)));
    const { animations, drafts, missing } = window.animations.list(ID);
    assert.deepEqual([both(window), animations.map(({ id }) => id).sort(), drafts, missing, window.animations.canHave(ID)], [[[], []], [...ids].sort(), [], [], false]);
    const { rev } = await window.drafts.remove(ID);
    assert.deepEqual([w.made().size, w.drafts().size, both(window), window.drafts.unfinished()], [0, 0, [[], []], []]);
    const { rows } = await window.drafts.deleted();
    assert.deepEqual(rows.map(({ id, kind: what }) => [id, what]), [[ID, undefined]], 'one row, of the companion');
    await window.drafts.restore(ID, rev);
    assert.equal(file(), before);
    // The same from its row, after another start.
    await window.drafts.remove(ID);
    const next = await ready(await w.restart()), [row] = (await next.drafts.deleted()).rows;
    assert.deepEqual(both(next), [[], []]);
    assert.equal((await next.drafts.restoreDeleted(row)).id, ID);
    assert.deepEqual([file(), next.runtime.inspect.all[ID].design.plays.map(play => play.id).sort()], [before, [...ids].sort()]);
  });
});

// ---------- no room ----------
test('no more: at 50 animations it says so before anybody makes one, for each of ours, in the words "Use it" has for it', async () => {
  const world = skinWindows();
  for (let n = 101; n < 100 + MOST_OF['companion-animation']; n++) await world.disk.save(madeId(n), playFile(madeId(n), 'idle'), 0);
  const window = await ready(await world.start()), { animations } = window, now = () => ['bit', 'ghost'].map(animations.noMore);
  assert.deepEqual([...now(), animations.noMore(ID), animations.noMore('nobody')], [null, null, null, null], 'one place is left, and one that can have none has no such reason');
  const { id } = await animations.open('bit', { as: 'idle' }), { id: next } = await animations.open('ghost', { as: 'idle' });
  let goes;
  window.hook = async (go, what) => { if (what === 'made.save') await new Promise(done => { goes = done; }); return go(); };
  const using = animations.use('bit', id, { ...moved(1, id), name: 'Hop' });
  await settle();
  const full = { code: 'too-many', text: STRINGS['made.take.no.too-many-animations'] };
  assert.deepEqual(now(), [full, full], 'the last one is on its way');
  goes(); window.hook = null;
  assert.equal((await using).became, 'kept');
  const { refused } = await quietly(() => animations.use('ghost', next, { ...moved(2, next), name: 'Hop' }));
  assert.deepEqual([{ code: refused.code, text: refused.text }, animations.noMore(ID)], [full, null]);
  await animations.remove('bit', madeId(101));
  assert.deepEqual(now(), [null, null]);
});

test('no more: also of one whose design isn\'t loaded yet', async () => {
  const world = skinWindows();
  for (let n = 100; n < 100 + MOST_OF['companion-animation']; n++) await world.disk.save(madeId(n), playFile(madeId(n), 'idle'), 0);
  const window = world.open({ here: ['ghost'] });
  window.runtime.later.set('bit', window.runtime.inspect.all.ghost.design);
  await window.animations.ready;
  await settle();
  assert.deepEqual([window.animations.canHave('bit'), window.animations.noMore('bit').code, window.animations.whose()], [null, 'too-many', ['bit']]);
});
