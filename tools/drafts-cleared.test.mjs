// When an unfinished drawing goes for good (clear in maker/drafts.js): only when all that is in it is kept elsewhere, and the host still has
// that as this window has seen it. Whatever isn't sure is listed among the deleted ones afterwards, where somebody can bring it back, or stays
// where it is. Each test is one order of events, on the rules of both hosts.
//   node --test tools/drafts-cleared.test.mjs
import { settle } from './lib/skin-windows.mjs';              // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readDraft, readKept, writeDraft } from '../engine/made-file.js';
import { paint, removePlay } from '../maker/source.js';
import { once } from './lib/drawn-sources.mjs';
import { designOf, ID, NAME, put, shade, small, sourceIn, tinted, withTinted } from './lib/drawn-skins.mjs';
import { skinId } from './lib/made-skins.mjs';
import { quietly, refusal, world } from './lib/skin-hosts.mjs';
import { withAnimation } from './lib/skins-outside.mjs';

mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is sent by itself)
const [ONE, TWO, THREE] = [1, 2, 3].map(skinId), PLAIN = small(), START = withTinted(PLAIN, [ONE, 11], [TWO, 22]), MORE = withTinted(PLAIN, [ONE, 11], [TWO, 22], [THREE, 33]);
const drawn = once(n => paint(START, 'front', Array.from({ length: n }, (_, i) => [i, 0]), '#ff5fa2'));
const uses = (window, source, id = ID) => window.drafts.use(id, { source, design: designOf(source), name: NAME });
const strokes = async (window, source, id = ID) => { const kept = window.drafts.keep(id, source, NAME); await window.drafts.flush(); return kept; };
const makes = async (window, n) => { const { id, refused } = await window.skins.open(ID); return refused ? { refused } : window.skins.use(ID, id, { skin: tinted(PLAIN, n, id), name: `Skin ${n}` }); };

// What the host was told of each draft it was asked to take away: the companion that has all of it, or false when that isn't sure.
const usedIn = window => window.asked.filter(([what]) => what === 'drafts.remove').map(([, , , used]) => used && used.into);
const isGoneForGood = async (w, window) => w.drafts().size === 0 && !(await w.gone()).drafts.length && !(await window.drafts.deleted()).rows.length;

// Where somebody at this window finds a skin of this color: "companion", "draft" (one that never was a companion's: in any other there's only
// a copy) and "deleted", which is a row that brings it back. A text that the host still has and that no row shows is nowhere.
async function whereIs(w, window, n) {
  const has = skins => (skins ?? []).some(skin => shade(skin) === n), its = draft => !!draft?.source && draft.was === null && has(draft.source.skins);
  const { rows } = await window.drafts.deleted(), isRow = ({ source, draft }) => its(draft) || (draft?.source !== source && has(source?.skins ?? (source?.skin && [source.skin])));
  return [[...w.made().values()].some(text => has(readKept(text, { source: true }).source?.skins)) && 'companion', [...w.drafts().values()].some(text => its(readDraft(text))) && 'draft', rows.some(isRow) && 'deleted'].filter(Boolean);
}
// The names of the drawings in that list, each of which comes back as it was.
async function backAgain(w, window) {
  const names = [];
  for (const row of (await window.drafts.deleted()).rows) {
    const { id, refused } = await window.drafts.restoreDeleted(row);
    assert.equal(refused, undefined);
    assert.equal(w.drafts().get(id), row.draft.text);
    names.push(readDraft(w.drafts().get(id)).name);
  }
  return names;
}

// deaf: the windows that hear nothing of what becomes of the companions, as one does whose news are still on their way. tells(): now they come.
function each(name, run) {
  for (const kind of ['preview', 'app']) test(`${name} (${kind})`, async t => {
    const late = [], deaf = new Set(), w = world(kind, { tells: (give, window, what) => { if (what === 'made' && deaf.has(window)) late.push(give); else give(); } });
    deaf.tells = () => { deaf.clear(); for (const give of late.splice(0)) give(); };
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
  assert.deepEqual([made.refused?.code, await whereIs(w, mine, 33)], ['gone', []]);
  for (const n of [11, 22]) assert.ok((await whereIs(w, mine, n)).includes('companion'), `${n}`);
});

// ---------- a drawing that never was used, beside a companion ----------
// An earlier version could leave this behind: the companion is there, and its draft, which says that it never was used, has a skin that nothing
// else has. That companion can't bring it. So the drawing becomes one of its own with it.
async function withExtra(w, first) {
  await put(first, START);
  await first.host.drafts.save(ID, writeDraft({ name: NAME, was: null, source: MORE }), 0);
  first.close();
  const window = await w.open();
  await settle();
  assert.deepEqual([await whereIs(w, window, 33), usedIn(window)], [['draft'], []], 'no start takes it away');
  return { window, ...await window.drafts.open(ID) };
}
const colors = (w, id = ID) => sourceIn(w, id).skins.map(shade);
each('a draft has a skin that its companion hasn’t: used, it’s a companion of its own with all of them', async (w, first) => {
  const { window, source } = await withExtra(w, first), { id, became } = await uses(window, source);
  assert.deepEqual([became, usedIn(window), await isGoneForGood(w, window)], ['as-new', [id], true]);
  // The first one is as it was, also when it’s used again.
  assert.equal((await window.drafts.open(ID)).from, 'companion');
  await strokes(window, drawn(1));
  assert.equal((await uses(window, drawn(1))).became, 'kept');
  await w.restart();
  assert.deepEqual([colors(w), colors(w, id), w.made().size, w.drafts().size], [[11, 22], [11, 22, 33], 2, 0]);
});
for (const hasStroke of [false, true]) each(`the same when that draft can’t be taken away${hasStroke ? ', and somebody colors on while “Use it” waits' : ', and somebody colors on after it'}`, async (w, first) => {
  const { window, source } = await withExtra(w, first);
  let late = null;
  window.hook = (go, what) => {
    if (what !== 'drafts.remove') return go();
    if (hasStroke) late = window.drafts.keep(ID, drawn(2), NAME);
    throw refusal('write-failed');
  };
  const { id, became } = await uses(window, source);
  window.hook = null;
  if (!hasStroke) late = window.drafts.keep(id, drawn(2), NAME);
  await window.drafts.flush();
  assert.deepEqual([became, (await late).became], ['as-new', 'kept']);
  const next = await w.restart();
  assert.deepEqual([colors(w), colors(w, id)], [[11, 22], [11, 22, 33]]);
  assert.ok((await whereIs(w, next, 33)).includes('companion'));
});
each('the same when there’s no room for another companion: it stays an unfinished one, and the next stroke takes no skin away', async (w, first) => {
  const { window, source } = await withExtra(w, first);
  window.hook = (go, what) => { if (what === 'made.save') throw refusal('too-many'); return go(); };
  assert.equal((await uses(window, source)).refused.code, 'too-many');
  assert.equal((await strokes(window, drawn(2))).became, 'kept');
  assert.deepEqual([colors(w), readDraft(w.drafts().get(ID)).source.skins.map(shade)], [[11, 22], [11, 22, 33]]);
});
each('its companion had that skin and somebody has deleted it: it’s still that companion’s drawing, and the skin is among the deleted ones', async (w, first) => {
  await put(first, MORE);
  await first.host.drafts.save(ID, writeDraft({ name: NAME, was: null, source: MORE }), 0);
  assert.equal((await first.skins.remove(ID, THREE)).refused, undefined);
  const window = await w.restart(), { source } = await window.drafts.open(ID);
  assert.equal((await uses(window, source)).became, 'kept');
  assert.deepEqual([colors(w), w.made().size, w.drafts().size, await whereIs(w, window, 33)], [[11, 22], 1, 0, ['deleted']]);
});
// A skin that both have is the companion's, since only there it's changed. What it was in the draft can still be found.
const OTHERS = withTinted(PLAIN, [ONE, 12], [TWO, 22]);
async function withOtherColors(w, first) {
  await put(first, START);
  await first.host.drafts.save(ID, writeDraft({ name: NAME, was: null, source: OTHERS }), 0);
  first.close();
  const window = await w.open();
  return { window, ...await window.drafts.open(ID) };
}
each('a skin has other colors in the draft than in its companion: used, the companion keeps its own, and the draft is among the deleted ones', async (w, first) => {
  const { window, source } = await withOtherColors(w, first);
  assert.equal((await uses(window, source)).became, 'kept');
  assert.deepEqual([colors(w), w.made().size, w.drafts().size, await whereIs(w, window, 12)], [[11, 22], 1, 0, ['deleted']]);
});
each('the same when that draft can’t be taken away, and somebody colors on while “Use it” waits: it keeps its colors until it’s a companion of its own', async (w, first) => {
  const { window, source } = await withOtherColors(w, first);
  let late = null;
  window.hook = (go, what) => {
    if (what !== 'drafts.remove') return go();
    late ??= window.drafts.keep(ID, drawn(2), NAME);
    throw refusal('write-failed');
  };
  assert.equal((await uses(window, source)).became, 'kept');
  window.hook = null;
  await window.drafts.flush();
  assert.deepEqual([(await late).became, colors(w), await whereIs(w, window, 12)], ['kept', [11, 22], ['draft']]);
  const next = await w.restart(), { source: left } = await next.drafts.open(ID), { id, became } = await uses(next, left);
  assert.deepEqual([became, colors(w), colors(w, id), w.drafts().size], ['as-new', [11, 22], [12, 22], 0]);
});

// ---------- used ----------
each('a drawing is used the first time, and changed and used again: each time the companion has all of it, and its draft goes for good', async (w, window) => {
  await put(window, START, { isNew: true });
  for (const source of [drawn(1), drawn(2)]) assert.equal((await uses(window, source)).became, 'kept');
  assert.deepEqual([usedIn(window), await isGoneForGood(w, window)], [[ID, ID], true]);
});
each('it’s used as a new companion: that one has all of it, and the draft it came from goes for good', async (w, window) => {
  await put(window, START);
  await window.drafts.open(ID);
  await strokes(window, drawn(1));
  await window.made.changeDrawn(ID, { source: drawn(5), design: designOf(drawn(5)) }, () => true);
  const { id, became } = await uses(window, drawn(1));
  assert.deepEqual([became, usedIn(window), await isGoneForGood(w, window)], ['as-new', [id], true]);
});

// ---------- the companion has changed by the time its draft goes ----------
// Once, right after this window has saved the companion: does().
const meanwhile = (window, does) => { let n = 0; window.hook = async (go, what) => { const answer = await go(); if (what === 'made.save' && !n++) await does(); return answer; }; };
each('it has another name: the draft is among the deleted ones, with the name it had', async (w, window) => {
  await put(window, START, { isNew: true });
  const theirs = await w.open();
  meanwhile(window, () => theirs.made.change(ID, { name: 'Moss' }));
  assert.equal((await uses(window, drawn(1))).became, 'kept');
  assert.deepEqual([w.drafts().size, usedIn(window), await backAgain(w, window)], [0, [false], [NAME]]);
});
for (const isLate of [false, true]) each(`somebody has finished a skin of it${isLate ? ', and this window hears of that only later: the draft stays until then' : ': the draft goes for good all the same'}`, async (w, window, deaf) => {
  await put(window, START);
  await window.drafts.open(ID);
  const theirs = await w.open();
  meanwhile(window, async () => { if (isLate) deaf.add(window); assert.equal((await makes(theirs, 33)).became, 'kept'); });
  assert.equal((await uses(window, drawn(1))).became, 'kept');
  assert.deepEqual([w.drafts().size, colors(w)], [isLate ? 1 : 0, [11, 22, 33]]);
  if (isLate) {
    assert.equal((await window.drafts.open(ID)).from, 'draft');
    assert.equal(usedIn(window).length, 1, 'the same is never asked twice');
    deaf.tells();
    await settle();
    assert.equal((await window.drafts.open(ID)).from, 'companion');
  }
  assert.equal(await isGoneForGood(w, window), true);
});
// The window that opens the drawing knows the companion only as it was before: with the walk that is only in the draft by now.
for (const isEarly of [false, true]) each(`the draft has an animation that the companion hasn’t any more, and the window that opens it hasn’t heard: it stays${isEarly ? ' (undone while “Use it” waits)' : ''}`, async (w, window, deaf) => {
  const walks = withAnimation(PLAIN, 'walk', 1), theirs = await w.open();
  await put(window, walks);
  deaf.add(window);
  await theirs.drafts.open(ID);
  if (isEarly) meanwhile(theirs, async () => { theirs.drafts.keep(ID, walks, NAME); });
  assert.equal((await uses(theirs, removePlay(walks, walks.plays[0].id))).became, 'kept');
  if (isEarly) await theirs.drafts.flush(); else await strokes(theirs, walks);
  const { from, source } = await window.drafts.open(ID);
  assert.deepEqual([from, source.plays.length, w.drafts().size, usedIn(window)], ['draft', 1, 1, [ID]]);
  deaf.tells();
  await w.restart();
  assert.deepEqual([sourceIn(w).plays, readDraft(w.drafts().get(ID)).source.plays], [undefined, walks.plays]);
});
