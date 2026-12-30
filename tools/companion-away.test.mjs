// What somebody made for a companion that isn't here has its row all the same, on both hosts, with the real parts of the menu around it: an
// unfinished animation for one of ours on "Yours", and on "Recently deleted" what was deleted out of a companion of their own before that was
// deleted itself. Nothing of it is there twice, and to look at it writes nothing.
//   node --test tools/companion-away.test.mjs
import { yoursPage } from './lib/yours-page.mjs';             // (first: it sets up a page without a browser)
import { BIT, JELLY, accepted, animationWindows, drawn, idFor, moduleTest, settle } from './lib/animation-windows.mjs';
import { CLAWD, insideOf, madeFile, onBoth } from './lib/own-hosts-outside.mjs';
import { ROWS, shade, small, sourceIn, tinted } from './lib/drawn-skins.mjs';
import { flat } from './lib/made-plays.mjs';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { animationWork, EVERYONE, readDraft, writeDraft } from '../engine/made-file.js';
import { createKept } from '../preview/kept.js';
import { createDeleted } from '../ui/made-deleted.js';
import { wordsFor } from '../ui/made-words.js';
import { STRINGS } from '../ui/strings.js';

const FILE = import.meta.url, both = (name, run, how) => onBoth(FILE, name, run, how);
const REX = idFor(7001), PARTY = idFor(1), FROSTY = idFor(2), HOP = idFor(3), BOW = idFor(4), DRAFT = idFor(8001);
const words = (key, name) => STRINGS[key].replace('{name}', name), NOT_HERE = STRINGS['made.no.companion'], FIRST = words('made.bin.first', 'Rex'), GONE = words('made.bin.itsGone', 'Rex');
const WRITES = /\.(save|remove|restore|removeForGood)$/, writes = window => window.asked.filter(([what]) => WRITES.test(what)).map(([what]) => what);
const eachOnce = tiles => { const keys = tiles.flatMap(({ buttons }) => buttons); assert.equal(new Set(keys).size, keys.length, `twice: ${keys.join(', ')}`); return tiles; };
const begins = (companion, name, n = 21, as = 'sleep') => writeDraft({ name, source: animationWork({ for: companion, ...drawn(n, { as, id: idFor(n) }) }) });

// ---------- an unfinished animation for one of ours ----------
async function unfinished(its, name = 'Drift') {
  const { finish, w } = its, window = await finish(w.open()), { id } = accepted(await finish(window.animations.open(JELLY, { as: 'fly' })));
  accepted(await finish(window.animations.keep(JELLY, id, drawn(5, { companion: JELLY, as: 'fly', id }), name)), id);
  return id;
}

both('An unfinished animation is on “Yours” also when its companion isn’t in this app, once and with its number, and nothing is written for it.', async its => {
  const { finish, w, t } = its, id = await unfinished(its), window = await finish(w.restart({ here: [BIT, CLAWD] })), page = yoursPage(t, window), text = [...w.drafts().values()];
  await settle();
  assert.equal(page.number('make:yours'), '1');
  assert.ok(!page.keys().some(key => /^(continue|own):/.test(key)), 'there is nothing to go on with');
  await page.open('yours');
  assert.deepEqual(eachOnce(page.tiles()), [{ name: 'Drift', about: `Animation, unfinished | ${NOT_HERE}`, sign: 'file', waits: null, buttons: [`own:${id}`, `more:animation ${JELLY} ${id}`] }]);
  await page.click(`own:${id}`);
  assert.deepEqual([page.find(`own:${id}`).getAttribute('title'), page.find(`own:${id}`).getAttribute('aria-disabled'), page.place.page], [NOT_HERE, 'true', 'make'], 'it can’t be opened');
  assert.deepEqual([writes(window), [...w.drafts().values()]], [[], text]);
});

both('It can be discarded there, with the keyboard too, and its Undo brings all of it back.', async its => {
  const { finish, w, t } = its, id = await unfinished(its), page = yoursPage(t, await finish(w.restart({ here: [BIT, CLAWD] }))), before = [...w.drafts()];
  await page.open('yours');
  await page.key(`more:animation ${JELLY} ${id}`);
  assert.deepEqual(await page.menu(`more:animation ${JELLY} ${id}`), [STRINGS['made.discard']], 'and nothing else');
  await page.choose(`more:animation ${JELLY} ${id}`, STRINGS['made.discard']);
  await its.tick();
  assert.equal(w.drafts().size, 0);
  assert.deepEqual(page.tiles().map(({ name, buttons }) => [name, buttons]), [[words('made.discarded', 'Drift'), [`own:undo:${id}`]]]);
  await page.key(`own:undo:${id}`);
  await its.tick();
  assert.deepEqual([...w.drafts()], before, 'letter by letter');
  assert.deepEqual([page.tiles().map(({ name }) => name), page.focus()], [['Drift'], `own:${id}`]);
});

both('One that a newer version of the app wrote says that, and can’t be discarded.', async its => {
  const { finish, w, t, world } = its, here = [BIT, CLAWD];
  await unfinished(its);
  const [[draft, text]] = w.drafts(), { source, ...file } = JSON.parse(text), newer = JSON.stringify({ ...file, source: { ...source, sound: 'boing' } });
  assert.ok(readDraft(newer).locked);
  // (The preview saves no such text, so there it is in the browser's storage before the page opens.)
  const inStorage = () => { const kept = new Map([[`draft.${draft}`, `1 ${newer}`]]); return { getItem: at => kept.get(at) ?? null, setItem: (at, value) => { kept.set(at, value); }, removeItem: at => { kept.delete(at); }, key: i => [...kept.keys()][i] ?? null, get length() { return kept.size; } }; };
  if (w.app) w.drafts().set(draft, newer);
  const page = yoursPage(t, await finish(w.app ? w.restart({ here }) : world({ here, disk: createKept({ storage: inStorage(), setOnScreen() {} }) }).start()));
  await page.open('yours');
  const [tile, ...more] = eachOnce(page.tiles());
  assert.deepEqual([tile.name, tile.about, tile.sign, tile.buttons.length, more], ['Drift', `Animation, unfinished | ${STRINGS['made.draft.no.locked']}`, 'file', 1, []]);
});

both('A companion the app knows is here, whether it’s loaded or not: nothing says otherwise, and once it’s loaded the animation is there as always.', async its => {
  const { finish, w, t } = its, id = await unfinished(its), window = await finish(w.restart({ here: [BIT], later: [JELLY] })), page = yoursPage(t, window);
  await page.open('yours');
  assert.ok(!page.tiles().some(({ about }) => about.includes(NOT_HERE)), JSON.stringify(page.tiles()));
  await finish(window.runtime.ready([JELLY]));
  await page.open('yours');
  assert.deepEqual(eachOnce(page.tiles()).map(({ name, about, sign }) => [name, about, sign]), [['Drift', 'Animation, unfinished', 'picture']]);
  assert.ok(page.find(`own:${id}`).getAttribute('aria-disabled') === null);
});

moduleTest(FILE, 'Until everything is read nobody is said to be missing, and what another window discards or brings back is seen at once.', {}, async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const world = animationWindows({ here: [BIT] });
  await world.disk.drafts.save(DRAFT, begins('newcomer', 'Wobble'), 0);
  const window = world.open(), page = yoursPage(t, window);
  t.after(() => { for (const one of world.windows) one.close(); });
  page.place.into('make', { step: { name: 'yours' } }); page.redraw(); await null;
  assert.deepEqual(page.tiles(), []);
  await window.animations.ready; await settle();
  const names = () => page.tiles().map(({ name, about }) => `${name}: ${about}`);
  assert.deepEqual(names(), [`Wobble: Animation, unfinished | ${NOT_HERE}`]);
  const other = await world.start();
  accepted(await other.animations.discard('newcomer', idFor(21)), idFor(21)); await settle();
  assert.deepEqual(names(), [], 'gone in the other window');
  accepted(await other.animations.undoDiscard('newcomer', idFor(21)), idFor(21)); await settle();
  assert.deepEqual(names(), [`Wobble: Animation, unfinished | ${NOT_HERE}`], 'and back');
  assert.deepEqual(writes(window), []);
});

// ---------- what was deleted out of a companion of their own ----------
const PARTS = { skins: [{ id: PARTY, n: 11, name: 'Party' }, { id: FROSTY, n: 12, name: 'Frosty' }], animations: [{ id: HOP, n: 13, name: 'Hop' }, { id: BOW, n: 14, name: 'Bow' }] };
const nap = id => ({ play: flat('sleep', [ROWS], { id, name: 'Nap' }), name: 'Nap', colors: small().colors, follows: {} });
const removes = (window, id) => window.animations.remove(REX, id, window.animations.list(REX));
async function rex({ finish, w }) {
  const window = await finish(w.open());
  accepted(await finish(window.made.takeIn(madeFile(REX, 'Rex', PARTS))), REX);
  return window;
}
// A skin and an animation are deleted, the unfinished changes of the others discarded, and then Rex is deleted with what is left in him.
async function taken(its) {
  const { finish, w } = its, window = await rex(its);
  accepted(await finish(window.skins.remove(REX, PARTY)), PARTY);
  accepted(await finish(removes(window, HOP)), HOP);
  accepted(await finish(window.skins.open(REX, { skin: FROSTY })), FROSTY);
  accepted(await finish(window.skins.keep(REX, FROSTY, tinted(sourceIn(w, REX), 99, FROSTY), 'Frosty')), FROSTY);
  accepted(await finish(window.skins.discard(REX, FROSTY)), FROSTY);
  const { editor } = accepted(await finish(window.animations.open(REX, { animation: BOW }))), { play, colors, follows, on } = editor, [first, ...rest] = play.pictures;
  accepted(await finish(window.animations.keep(REX, BOW, { play: { ...play, pictures: [{ ...first, ms: first.ms + 50 }, ...rest] }, colors, follows, on }, 'Bow')), BOW);
  accepted(await finish(window.animations.discard(REX, BOW, window.animations.list(REX))), BOW);
  accepted(await finish(window.drafts.remove(REX)), REX);
  return window;
}
const inBin = page => Object.fromEntries(eachOnce(page.tiles()).map(({ name, about, sign, waits, buttons }) => [`${name}, ${about.replace(/ · \w+$/, '')}`, waits ? [sign, waits, ...buttons] : [sign, ...buttons.map(key => key.split(':')[0])]]));
const WAITING = { 'Rex, today': ['picture', 'back'], 'Party, A skin for Rex': ['picture', FIRST], 'Hop, An animation for Rex': ['picture', FIRST], 'Frosty, A skin for Rex · Unfinished': ['picture', FIRST], 'Bow, An animation for Rex · Unfinished': ['picture', FIRST] };
// (Hop was finished, though its row has no number: it never says "Unfinished".)
const BACK = { 'Party, A skin for Rex': ['picture', 'back'], 'Hop, An animation for Rex': ['picture', 'back'], 'Frosty, A skin for Rex · Unfinished': ['picture', 'back'], 'Bow, An animation for Rex · Unfinished': ['picture', 'back'] };

both('What was deleted out of a companion that is deleted itself has a row of its own, without a button, and says what comes first; after another start, too.', async its => {
  const { finish, w, t } = its;
  let window = await taken(its), page = yoursPage(t, window);
  for (const isRestarted of [false, true]) {
    if (isRestarted) { window = await finish(w.restart()); page = yoursPage(t, window); }
    window.asked.length = 0;
    assert.equal(page.number('made:bin'), null, 'nobody asked yet');
    await page.open('bin');
    assert.deepEqual(inBin(page), WAITING);
    assert.equal(page.number('made:bin'), '5');
    assert.deepEqual(writes(window), []);
  }
});

both('Unfinished changes of a skin of which only the name is another one have their row, too, when Rex is deleted.', async its => {
  const { finish, t, w } = its, window = await rex(its), inBinNow = async () => (await window.drafts.deleted()).rows.find(row => row.id === PARTY);
  accepted(await finish(window.skins.open(REX, { skin: PARTY })), PARTY);
  accepted(await finish(window.skins.keep(REX, PARTY, sourceIn(w, REX).skins.find(skin => skin.id === PARTY), 'Birthday')), PARTY);
  accepted(await finish(window.skins.discard(REX, PARTY)), PARTY);
  const row = await inBinNow();
  assert.equal(row.name, 'Birthday', 'the name is not the one of the skin in Rex');
  accepted(await finish(window.drafts.remove(REX)), REX);
  const page = yoursPage(t, await finish(w.restart()));
  await page.open('bin');
  assert.ok((await w.gone()).drafts.includes(row.draft.text), 'its file is still kept');
  assert.deepEqual(page.tiles().filter(tile => tile.name === 'Birthday').map(({ waits, buttons }) => [waits, buttons]), [[FIRST, []]]);
});

both('Rex is brought back there, with the keyboard: the others can be, too, and each goes into him again.', async its => {
  const { finish, w, t } = its, window = await taken(its), page = yoursPage(t, window);
  await page.open('bin');
  await page.key(page.keys().find(key => key.startsWith(`back:${REX}`)));
  await its.tick();
  assert.ok(w.made().has(REX) && page.place.page === 'one' && page.place.id === REX, 'on to his page');
  page.place.go('make'); page.place.into('make', { step: { name: 'bin' } }); page.undo.say(''); page.around.mine.left(); page.redraw(); await settle();
  assert.deepEqual(inBin(page), BACK, 'without asking for the list again');
  for (const id of [PARTY, HOP]) {
    await page.open('bin');
    await page.click(page.keys().find(key => key.startsWith(`back:${REX}:${id}`)));
    await its.tick();
  }
  const { skins, animations } = insideOf(w.made().get(REX));
  assert.deepEqual([skins.map(([, name]) => name).sort(), animations.map(([, name]) => name).sort()], [['Frosty', 'Party'], ['Bow', 'Hop']]);
  await page.open('bin');
  assert.deepEqual(Object.keys(inBin(page)).sort(), ['Bow, An animation for Rex · Unfinished', 'Frosty, A skin for Rex · Unfinished']);
  assert.ok(finish);
});

both('Another window brings Rex back, and deletes him again: the rows follow at once, and are the same ones.', async its => {
  const { finish, w, t } = its;
  if (w.app) return its.skip('the app has one settings window');
  const window = await taken(its), page = yoursPage(t, window), other = await finish(w.open());
  await page.open('bin');
  const row = (await finish(other.drafts.deleted())).rows.find(({ id, kind }) => id === REX && !kind);
  accepted(await finish(other.drafts.restoreDeleted(row)), REX); await its.tick();
  assert.deepEqual(inBin(page), BACK);
  accepted(await finish(other.drafts.remove(REX)), REX); await its.tick();
  assert.deepEqual(inBin(page), WAITING);
  assert.deepEqual(writes(window).slice(-1), ['made.remove'], 'nothing was written here since Rex was deleted');
});

// What the list of the deleted companions says from now on: without Rex, and whether there are older ones.
const listOf = (window, { more = false, isBroken = false } = {}) => { window.hook = async (go, what) => { if (what === 'made.deleted' && isBroken) throw new Error('unreadable'); const answer = await go(); return what === 'made.deleted' ? { all: answer.all.filter(({ id }) => id !== REX), more } : answer; }; };
both('Whether he can come back is said only as far as the list knows it: gone for good, cut short, and unreadable.', async its => {
  const { finish, w, t } = its;
  let window = await taken(its), page = yoursPage(t, window);
  const said = () => new Set(eachOnce(page.tiles()).map(({ waits }) => waits)), count = () => page.tiles().length;
  await page.open('bin');                                      // (from here on the menu knows his name)
  for (const [how, expected, rows] of [[{ more: true }, FIRST, 4], [{ isBroken: true }, FIRST, null], [{}, GONE, 4]]) {
    listOf(window, how);
    await page.open('bin');
    assert.deepEqual([[...said()], rows ?? count()], [[expected], count()], JSON.stringify(how));
  }
  // Nobody knows any more what he was called.
  window = await finish(w.restart());
  for (const how of [{ more: true }, { isBroken: true }, {}]) {
    page = yoursPage(t, window);
    listOf(window, how);
    await page.open('bin');
    assert.deepEqual([...said()], [NOT_HERE], JSON.stringify(how));
    assert.ok(page.tiles().every(({ about, sign, buttons }) => !about.includes('Rex') && !about.includes(STRINGS['made.myDrawing']) && sign === 'file' && !buttons.length));
  }
});

// (The parts for these are small here: what they are asked is only whether they can show one.)
moduleTest(FILE, 'What is for everybody has its row there as before: a hat, blocks and colors belong to no companion that could be missing.', {}, async () => {
  const kinds = ['companion-hat', 'companion-block', 'companion-color'], rows = kinds.map((kind, i) => ({ kind, for: EVERYONE, id: idFor(9001 + i), rev: 1, name: `Mine ${i}`, at: Date.now(), design: null, source: null, draft: null }));
  const bin = createDeleted({ made: { deleted: async () => ({ rows, more: false, days: 30 }) }, runtime: { inspect: { all: {} } }, redraw() {}, during: job => job, partFor: () => ({ canShow: () => true, pictureOf: () => null }) });
  await bin.load();
  const seen = bin.about(null, { w: 80, h: 54 }).rows;
  assert.deepEqual(seen.map(({ name, waits, about }) => [name, waits, about[0]]), kinds.map((kind, i) => [`Mine ${i}`, null, STRINGS[wordsFor(kind).called]]));
});

both('What lies in Rex has no row beside his: a skin that was brought back, changes that are the same as his by now, and what went along with him.', async its => {
  const { finish, w } = its, window = await rex(its), party = tinted(sourceIn(w, REX), 77, PARTY);
  accepted(await finish(window.skins.remove(REX, FROSTY)), FROSTY);
  accepted(await finish(window.skins.restore(REX, FROSTY)), FROSTY);
  const gone = accepted(await finish(removes(window, HOP)), HOP);
  accepted(await finish(window.animations.restore(REX, gone.undo)), HOP);
  // Colors that were discarded, and then used all the same.
  accepted(await finish(window.skins.open(REX, { skin: PARTY })), PARTY);
  accepted(await finish(window.skins.keep(REX, PARTY, party, 'Party')), PARTY);
  accepted(await finish(window.skins.discard(REX, PARTY)), PARTY);
  accepted(await finish(window.skins.open(REX, { skin: PARTY })), PARTY);
  accepted(await finish(window.skins.use(REX, PARTY, { skin: party, name: 'Party' })), PARTY);
  assert.equal(shade(sourceIn(w, REX).skins.find(({ id }) => id === PARTY)), 77);
  const { id } = accepted(await finish(window.animations.open(REX, { as: 'sleep' })));
  accepted(await finish(window.animations.keep(REX, id, nap(id), 'Nap')), id);
  accepted(await finish(window.drafts.remove(REX)), REX);
  for (const isRestarted of [false, true]) {
    const now = isRestarted ? await finish(w.restart()) : window;
    assert.deepEqual((await finish(now.drafts.deleted())).rows.map(({ id: one, kind, waits }) => [one, kind, waits]), [[REX, undefined, undefined]]);
  }
});

both('As long as Rex’s file is here nothing says that he isn’t, also when he isn’t among the loaded ones yet.', async its => {
  const { finish, w, t } = its, window = await taken(its), row = (await finish(window.drafts.deleted())).rows.find(({ id, kind }) => id === REX && !kind);
  accepted(await finish(window.drafts.restoreDeleted(row)), REX);
  const { all } = window.runtime.inspect, page = yoursPage(t, window), here = all[REX];
  delete all[REX];
  await page.open('bin');
  assert.deepEqual(page.tiles(), []);
  all[REX] = here;
  await page.open('bin');
  assert.deepEqual(inBin(page), BACK);
  assert.ok(w.made().has(REX));
});

both('What somebody began for a companion of their own that is gone has its one row still.', async its => {
  const { finish, w, t } = its, window = await rex(its), { id } = accepted(await finish(window.animations.open(REX, { as: 'sleep' })));
  accepted(await finish(window.animations.keep(REX, id, nap(id), 'Nap')), id);
  if (!w.app) return its.skip('the preview deletes no companion of which there is a draft');
  // (His file is lost, not deleted: nothing of him goes along.)
  window.close(); w.made().delete(REX);
  const page = yoursPage(t, await finish(w.restart()));
  await page.open('yours');
  assert.deepEqual(eachOnce(page.tiles()).map(({ name }) => name), ['Nap']);
});
