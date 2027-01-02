// When an unfinished drawing goes for good (clear in maker/drafts.js): only when all that is in it is kept elsewhere, and the host still has
// that as this window has seen it. Whatever isn't sure stays where it is, unfinished. Each test is one order of events, on the rules of both hosts.
//   node --test tools/drafts-cleared.test.mjs
import { settle } from './lib/skin-windows.mjs';              // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { EVERYONE, readDraft, readKept, writeDraft } from '../engine/made-file.js';
import { paint, removePlay } from '../maker/source.js';
import { once } from './lib/drawn-sources.mjs';
import { designOf, ID, NAME, put, ROWS, shade, small, sourceIn, tinted, withTinted } from './lib/drawn-skins.mjs';
import { skinId } from './lib/made-skins.mjs';
import { moved } from './lib/play-windows.mjs';
import { quietly, refusal, world } from './lib/skin-hosts.mjs';
import { withAnimation } from './lib/skins-outside.mjs';
import { flat } from './lib/made-plays.mjs';

mock.timers.enable({ apis: ['setTimeout'] });                  // (nothing is sent by itself)
const [ONE, TWO, THREE] = [1, 2, 3].map(skinId), PLAIN = small(), START = withTinted(PLAIN, [ONE, 11], [TWO, 22]), MORE = withTinted(PLAIN, [ONE, 11], [TWO, 22], [THREE, 33]);
const drawn = once(n => paint(START, 'front', Array.from({ length: n }, (_, i) => [i, 0]), '#ff5fa2'));
const uses = (window, source, id = ID) => window.drafts.use(id, { source, design: designOf(source), name: NAME });
const strokes = async (window, source, id = ID) => { const kept = window.drafts.keep(id, source, NAME); await window.drafts.flush(); return kept; };
const makes = async (window, n) => { const { id, refused } = await window.skins.open(ID); return refused ? { refused } : window.skins.use(ID, id, { skin: tinted(PLAIN, n, id), name: `Skin ${n}` }); };

// The companions of which the host was told that they have all of a draft it was asked to take away.
const usedIn = window => window.asked.filter(([what]) => what === 'drafts.remove').map(([, , , used]) => used && used.into);
const isGoneForGood = async (w, window) => w.drafts().size === 0 && !(await w.gone()).drafts.length && !(await window.drafts.deleted()).rows.length;

// Where somebody at this window finds a skin of this color: "companion", "draft" (one that never was a companion's: in any other there's only
// a copy) and "deleted", which is a row that brings it back. A text that the host still has and that no row shows is nowhere.
async function whereIs(w, window, n) {
  const has = skins => (skins ?? []).some(skin => shade(skin) === n), its = draft => !!draft?.source && draft.was === null && has(draft.source.skins);
  const { rows } = await window.drafts.deleted(), isRow = ({ source, draft }) => its(draft) || (draft?.source !== source && has(source?.skins ?? (source?.skin && [source.skin])));
  return [[...w.made().values()].some(text => has(readKept(text, { source: true }).source?.skins)) && 'companion', [...w.drafts().values()].some(text => its(readDraft(text))) && 'draft', rows.some(isRow) && 'deleted'].filter(Boolean);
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
each('its companion had that skin and somebody has deleted it: it’s still that companion’s drawing, the skin is among the deleted ones, and the draft that has it, too, stays', async (w, first) => {
  await put(first, MORE);
  await first.host.drafts.save(ID, writeDraft({ name: NAME, was: null, source: MORE }), 0);
  assert.equal((await first.skins.remove(ID, THREE)).refused, undefined);
  const window = await w.restart(), { source } = await window.drafts.open(ID);
  assert.equal((await uses(window, source)).became, 'kept');
  assert.deepEqual([colors(w), w.made().size, w.drafts().size, await whereIs(w, window, 33)], [[11, 22], 1, 1, ['draft', 'deleted']]);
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
each('a skin has other colors in the draft than in its companion: used, the companion keeps its own, and the draft stays with its own until somebody discards it', async (w, first) => {
  const { window, source } = await withOtherColors(w, first);
  assert.equal((await uses(window, source)).became, 'kept');
  assert.deepEqual([colors(w), w.made().size, usedIn(window), await whereIs(w, window, 12)], [[11, 22], 1, [], ['draft']]);
  assert.deepEqual(window.drafts.all().map(({ id, new: isNew }) => [id, isNew]), [[ID, false]], 'it’s listed as unfinished');
  assert.equal((await window.drafts.discard(ID)).refused, undefined);
  assert.deepEqual([w.drafts().size, await whereIs(w, window, 12)], [0, ['deleted']]);
});
each('the same, and somebody colors on while “Use it” waits: it keeps its colors until it’s a companion of its own', async (w, first) => {
  const { window, source } = await withOtherColors(w, first);
  let late = null;
  window.hook = async (go, what) => {
    const answer = await go();
    if (what === 'made.save') late ??= window.drafts.keep(ID, drawn(2), NAME);
    return answer;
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
each('it has another name: the draft stays, with the name it had, and nothing is among the deleted ones', async (w, window) => {
  await put(window, START, { isNew: true });
  const theirs = await w.open();
  meanwhile(window, () => theirs.made.change(ID, { name: 'Moss' }));
  assert.equal((await uses(window, drawn(1))).became, 'kept');
  assert.deepEqual([[...w.drafts().values()].map(text => readDraft(text).name), usedIn(window), (await window.drafts.deleted()).rows], [[NAME], [], []]);
  const next = await w.restart();
  assert.deepEqual([(await next.drafts.open(ID)).name, w.drafts().size, readKept(w.made().get(ID)).design.name], [NAME, 1, 'Moss']);
});
each('it’s another drawing by then: the draft stays', async (w, window) => {
  await put(window, START, { isNew: true });
  const theirs = await w.open();
  meanwhile(window, () => theirs.made.changeDrawn(ID, { source: drawn(5), design: designOf(drawn(5)) }, () => true));
  const { id } = await uses(window, drawn(1));
  assert.notEqual(id, ID, 'what was used is a companion of its own');
  assert.deepEqual([usedIn(window), await isGoneForGood(w, window)], [[id], true]);
  // The same, but by the time this window looks again it has gone back to what the draft was begun with.
  await strokes(window, drawn(2), id);
  let n = 0;
  window.hook = async (go, what) => { if (what === 'drafts.remove' && !n++) await theirs.made.changeDrawn(id, { source: drawn(5), design: designOf(drawn(5)) }, () => true); return go(); };
  assert.equal((await uses(window, drawn(2), id)).became, 'kept');
  assert.deepEqual([[...w.drafts().values()].map(text => readDraft(text).source.front.art[0]), (await window.drafts.deleted()).rows], [[drawn(2).front.art[0]], []]);
});
for (const isLate of [false, true]) each(`somebody has finished a skin of it${isLate ? ', and this window hears of that only later' : ''}: the draft stays, and goes when it’s opened and says nothing of its own`, async (w, window, deaf) => {
  await put(window, START);
  await window.drafts.open(ID);
  const theirs = await w.open();
  meanwhile(window, async () => { if (isLate) deaf.add(window); assert.equal((await makes(theirs, 33)).became, 'kept'); });
  assert.equal((await uses(window, drawn(1))).became, 'kept');
  assert.deepEqual([w.drafts().size, colors(w), usedIn(window).length], [1, [11, 22, 33], Number(isLate)]);
  if (isLate) {
    assert.equal((await window.drafts.open(ID)).from, 'draft');
    assert.equal(usedIn(window).length, 1, 'the same is never asked twice');
    deaf.tells();
    await settle();
  }
  assert.equal((await window.drafts.open(ID)).from, 'companion');
  assert.equal(await isGoneForGood(w, window), true);
});
// Another window saves the very same once more: right after this one, or right before the draft goes. That's another number than this press has got.
const PRESSES = {
  async 'a companion'(window) { await put(window, PLAIN, { isNew: true }); return () => uses(window, PLAIN); },
  async 'a hat'(window) { const { id } = await window.hats.open('bit'); return () => window.hats.use(EVERYONE, id, { hat: hat(id, '#e9c46a'), name: 'Sunny' }, 'bit'); },
  async 'a skin in a companion'(window) { await put(window, PLAIN); const { id } = await window.skins.open(ID); return () => window.skins.use(ID, id, { skin: tinted(PLAIN, 44, id), name: 'Sunny' }); },
  async 'an animation in a companion'(window) {
    await put(window, PLAIN);
    const { id } = await window.animations.open(ID, { as: 'sleep' });
    return () => window.animations.use(ID, id, { play: flat('sleep', [ROWS], { name: 'Nap', id }), name: 'Nap', colors: PLAIN.colors, follows: {} });
  },
};
for (const [what, begins] of Object.entries(PRESSES)) for (const at of ['made.save', 'drafts.remove']) each(`${what} is used, and another window saves the same again right ${at === 'made.save' ? 'after that' : 'before the draft goes'}: the draft stays`, async (w, window) => {
  const press = await begins(window), theirs = await w.open();
  let written = null, n = 0;
  const again = async () => { if (written && !n++) { await theirs.host.save(written.id, written.text, written.rev); await settle(); } };
  window.asked.length = 0;
  window.hook = async (go, name) => {
    if (name === at && name === 'drafts.remove') await again();
    const answer = await go();
    if (name === 'made.save') { written = answer; if (name === at) await again(); }
    return answer;
  };
  assert.equal((await press()).refused, undefined);
  await settle();
  const asked = window.asked.filter(([name]) => name === 'drafts.remove').map(([, , , used]) => used);
  assert.deepEqual([n, w.drafts().size, (await w.gone()).drafts, asked], [1, 1, [], at === 'made.save' ? [] : [{ into: written.id, rev: written.rev }]]);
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

// ---------- used without its draft saying so ----------
// Somebody opened an unfinished hat or animation, chose a ready one in its place and pressed "Use it" right away. The draft is the one from before
// then, and no look at it says what was used. So it goes by the number that this very press has got for what it kept.
const hat = (id, color) => ({ name: 'Straw hat', for: EVERYONE, colors: { a: color, b: '#2a9d8f' }, rows: ['aaaaaaaa', '..bbbb..'], id });
const THINGS = {
  hat: { list: EVERYONE, of: window => window.hats, begin: window => window.hats.open('bit'), looks: (n, id) => hat(id, ['#e9c46a', '#ff5fa2', '#112233'][n]),
    uses: (window, id, its, more) => window.hats.use(EVERYONE, id, { hat: its, name: 'Sunny', ...more }, 'bit') },
  animation: { list: 'bit', of: window => window.animations, begin: window => window.animations.open('bit', { as: 'idle' }), looks: (n, id) => moved(n + 1, id),
    uses: (window, id, its, more) => window.animations.use('bit', id, { ...its, name: 'Sunny', ...more }) },
};
for (const [what, { list, of, begin, looks, uses: usesIt }] of Object.entries(THINGS)) {
  const use = (window, id) => usesIt(window, id, looks(1, id), { draft: true });
  // Its draft is on the disk. isKept: and so is what was used before that.
  async function begun(window, isKept) {
    const { id } = await begin(window);
    if (isKept) assert.equal((await usesIt(window, id, looks(2, id))).became, 'kept');
    const saving = of(window).keep(list, id, looks(0, id), 'Sunny');
    await window.drafts.flush();
    assert.equal((await saving).became, 'kept');
    window.asked.length = 0;
    return id;
  }
  const asked = window => window.asked.filter(([name]) => name === 'drafts.remove').map(([, , , used]) => used);
  // Another window, and what it was told last of what is kept with an id: { rev, text }.
  async function other(w) {
    const theirs = await w.open(), told = new Map();
    theirs.host.subscribe(one => told.set(one.id, one));
    return { theirs, newest: async id => { await settle(); return told.get(id); } };
  }
  // Right before the host is asked to take the draft away.
  const before = (window, does) => { let n = 0; window.hook = async (go, name) => { if (name === 'drafts.remove' && !n++) await does(); return go(); }; };

  for (const isKept of [false, true]) each(`${what}${isKept ? ' that was used before' : ''}: the ready one is used, and the draft from before goes with the number that this has got`, async (w, window) => {
    const { newest } = await other(w), id = await begun(window, isKept);
    assert.equal((await use(window, id)).became, 'kept');
    assert.deepEqual([w.made().size, asked(window), w.drafts().size], [1, [{ into: id, rev: (await newest(id)).rev }], 0]);
    assert.deepEqual([await w.gone(), window.drafts.unsent()], [{ made: [], drafts: [] }, []]);
  });
  for (const does of ['deletes', 'changes']) for (const isDeaf of [false, true]) each(`${what}: another window ${does} it before the draft from before goes, ${isDeaf ? 'and this one hasn’t heard' : 'and this one has heard'}: that draft stays`, async (w, window, deaf) => {
    const { theirs, newest } = await other(w), id = await begun(window, false), drafts = [...w.drafts()];
    before(window, async () => {
      if (isDeaf) deaf.add(window);
      const { rev, text } = await newest(id);
      if (does === 'deletes') await theirs.host.remove(id, rev); else await theirs.host.save(id, text.replaceAll('Sunny', 'Windy'), rev);
    });
    assert.equal((await use(window, id)).refused, undefined);
    await settle();
    assert.deepEqual([[...w.drafts()], asked(window).length, window.drafts.unsent()], [drafts, 1, []]);
    // Nobody asks for it again, and it's there at the next start: unfinished, and not among the deleted ones.
    await settle(); await window.drafts.flush();
    deaf.tells();
    await settle();
    assert.deepEqual([asked(window).length, (await w.gone()).drafts], [1, []]);
    const next = await w.restart();
    assert.deepEqual([[...w.drafts()], next.drafts.unfinished().map(one => one.name)], [drafts, ['Sunny']]);
  });
  each(`${what}: the draft from before can’t be taken away right now, and by the next try another window has deleted what was used: it stays`, async (w, window) => {
    const { theirs, newest } = await other(w), id = await begun(window, false), drafts = [...w.drafts()];
    let refuses = true;
    window.hook = (go, name) => { if (name === 'drafts.remove' && refuses) throw refusal('write-failed'); return go(); };
    assert.equal((await use(window, id)).became, 'kept');
    await settle();
    assert.equal(window.drafts.unsent().length, 1, 'it’s tried again');
    await theirs.host.remove(id, (await newest(id)).rev);
    refuses = false;
    await window.drafts.flush();
    assert.deepEqual([[...w.drafts()], window.drafts.unsent(), (await w.gone()).drafts], [drafts, [], []]);
  });
}
