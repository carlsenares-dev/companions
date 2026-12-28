// When an unfinished drawing goes for good (clear in maker/drafts.js): only when all that is in it is kept elsewhere. Whatever isn't sure is
// among the deleted ones afterwards. Each test is one order of events, on the rules of both hosts.
//   node --test tools/drafts-cleared.test.mjs
import { settle } from './lib/skin-windows.mjs';              // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { isTaken, readDraft, readKept, readTaken, writeDraft } from '../engine/made-file.js';
import { paint } from '../maker/source.js';
import { once } from './lib/drawn-sources.mjs';
import { designOf, ID, NAME, put, shade, small, tinted, withTinted } from './lib/drawn-skins.mjs';
import { skinId } from './lib/made-skins.mjs';
import { quietly, refusal, world } from './lib/skin-hosts.mjs';
import { withAnimation } from './lib/skins-outside.mjs';

mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is sent by itself)
const [ONE, TWO, THREE] = [1, 2, 3].map(skinId), PLAIN = small(), START = withTinted(PLAIN, [ONE, 11], [TWO, 22]), MORE = withTinted(PLAIN, [ONE, 11], [TWO, 22], [THREE, 33]);
const drawn = once(n => paint(START, 'front', Array.from({ length: n }, (_, i) => [i, 0]), '#ff5fa2'));
const uses = (window, source, id = ID) => window.drafts.use(id, { source, design: designOf(source), name: NAME });
const strokes = async (window, source, id = ID) => { const kept = window.drafts.keep(id, source, NAME); await window.drafts.flush(); return kept; };
const makes = async (window, n) => { const { id, refused } = await window.skins.open(ID); return refused ? { refused } : window.skins.use(ID, id, { skin: tinted(PLAIN, n, id), name: `Skin ${n}` }); };

// What the host was asked for when a draft was taken away: whether it may go for good.
const isForGood = window => window.asked.filter(([what]) => what === 'drafts.remove').map(([, , , forGood]) => !!forGood);

// Where a skin of this color is: "companion", "draft" (one that never was a companion's: in any other there's only a copy) and "deleted".
async function whereIs(w, n) {
  const has = skins => (skins ?? []).some(skin => shade(skin) === n), draft = text => { const { was, source } = readDraft(text); return was === null && has(source.skins); };
  const gone = await w.gone(), kept = text => has(isTaken(text) ? [readTaken(text).skin] : readKept(text, { source: true }).source?.skins);
  return [[...w.made().values()].some(kept) && 'companion', [...w.drafts().values()].some(draft) && 'draft', (gone.made.some(kept) || gone.drafts.some(draft)) && 'deleted'].filter(Boolean);
}

// deaf: the windows that hear nothing of what becomes of the companions, as one does whose news are still on their way.
function each(name, run) {
  for (const kind of ['preview', 'app']) test(`${name} (${kind})`, async t => {
    const deaf = new Set(), w = world(kind, { tells: (give, window, what) => { if (what !== 'made' || !deaf.has(window)) give(); } });
    t.after(() => { for (const window of [...w.windows]) window.close(); });
    await quietly(async () => run(w, await w.open(), deaf));
  });
}

each('a drawing goes on as a new companion while another window that hasn’t heard of the first one colors a skin: it’s told no, or the skin is still there', async (w, mine, deaf) => {
  await put(mine, START, { isNew: true });
  const theirs = await w.open();
  deaf.add(theirs);
  // Used for the first time, but the draft can't be taken away. The other window hasn't heard of it, and colors on in the drawing.
  mine.hook = (go, what) => { if (what === 'drafts.remove') throw refusal('write-failed'); return go(); };
  assert.equal((await uses(mine, drawn(1))).became, 'kept');
  await theirs.drafts.open(ID);
  assert.equal((await strokes(theirs, drawn(2))).became, 'kept');
  // Here somebody goes on with that one, and it becomes a companion of its own. The host takes its time.
  const { source } = await mine.drafts.open(ID);
  assert.equal(source.front.art[0], drawn(2).front.art[0]);
  let go = null;
  mine.hook = (ask, what, [id]) => (what === 'made.save' && id !== ID ? new Promise(resolve => { go = () => resolve(ask()); }) : ask());
  const used = uses(mine, drawn(3));
  await settle();
  assert.ok(go, 'it’s being saved');
  const made = await makes(theirs, 33);
  await strokes(mine, drawn(4));
  go();
  const { id, became } = await used;
  assert.equal(became, 'as-new');
  assert.equal((await strokes(mine, drawn(5), id)).became, 'kept');
  // (A drawing that never was used can have no skin made for it, and for that window it’s one. So nothing was finished that could be lost.)
  assert.deepEqual([made.refused?.code, await whereIs(w, 33)], ['gone', []]);
  for (const n of [11, 22]) assert.ok((await whereIs(w, n)).includes('companion'), `${n}`);
});

// An earlier version could leave this behind: the companion is there, and its draft, which says that it never was used, has a skin that nothing
// else has.
each('a draft has a skin that its companion hasn’t: no start takes it away, and after “Use it” it’s among the deleted ones and comes back', async (w, first) => {
  await put(first, START);
  await first.host.drafts.save(ID, writeDraft({ name: NAME, was: null, source: MORE }), 0);
  first.close();
  const window = await w.open();
  await settle();
  assert.deepEqual([await whereIs(w, 33), isForGood(window)], [['draft'], []]);
  const { source } = await window.drafts.open(ID);
  assert.equal((await uses(window, source)).became, 'kept');
  assert.deepEqual([w.drafts().size, await whereIs(w, 33), isForGood(window)], [0, ['deleted'], [false]]);
  const { rows } = await window.drafts.deleted(), row = rows.find(({ id, kind }) => id === ID && !kind);
  assert.equal((await window.drafts.restoreDeleted(row)).id, ID);
  assert.deepEqual(await whereIs(w, 33), ['draft']);
});

each('everything in a drawing that never was used is undone, and it has skins: they are among the deleted ones', async (w, window) => {
  await put(window, MORE, { isNew: true });
  assert.equal((await window.drafts.undone(ID)).became, 'empty');
  assert.deepEqual([w.drafts().size, await whereIs(w, 33)], [0, ['deleted']]);
});
each('the same with an animation in it: it’s among the deleted ones', async (w, window) => {
  const source = withAnimation(PLAIN, 'walk', 1);
  await put(window, source, { isNew: true });
  assert.equal((await window.drafts.undone(ID)).became, 'empty');
  assert.deepEqual([w.drafts().size, (await w.gone()).drafts.map(text => readDraft(text).source.plays)], [0, [source.plays]]);
});

// ---------- used ----------
each('a drawing is used the first time, and changed and used again: each time the companion has all of it, and its draft goes for good', async (w, window) => {
  await put(window, START, { isNew: true });
  for (const source of [drawn(1), drawn(2)]) assert.equal((await uses(window, source)).became, 'kept');
  assert.deepEqual([w.drafts().size, isForGood(window), (await w.gone()).drafts], [0, [true, true], []]);
});
each('it’s used as a new companion: that one has all of it, and the draft it came from goes for good', async (w, window) => {
  await put(window, START);
  await window.drafts.open(ID);
  await strokes(window, drawn(1));
  await window.made.changeDrawn(ID, { source: drawn(5), design: designOf(drawn(5)) }, () => true);
  assert.equal((await uses(window, drawn(1))).became, 'as-new');
  assert.deepEqual([w.drafts().size, isForGood(window), (await w.gone()).drafts], [0, [true], []]);
});
each('the companion has another name by the time its draft goes: the draft is among the deleted ones', async (w, window) => {
  await put(window, START, { isNew: true });
  const theirs = await w.open();
  let n = 0;
  window.hook = async (go, what) => { if (what === 'made.save' && !n++) { const kept = await go(); await theirs.made.change(ID, { name: 'Moss' }); return kept; } return go(); };
  assert.equal((await uses(window, drawn(1))).became, 'kept');
  assert.deepEqual([w.drafts().size, isForGood(window), (await w.gone()).drafts.map(text => readDraft(text).name)], [0, [false], [NAME]]);
});
