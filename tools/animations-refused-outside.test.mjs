// An animation of a companion somebody drew is deleted, and that doesn't work: the disk is full, a write is refused, another window has changed it. Then it's as if
// nobody had pressed: the animation is there, what was unfinished of it is unfinished as before, and nothing new is in “Recently deleted”. When it does work, both go,
// and both come back, with Undo and from the list.
//
// And an unfinished animation that this version can't read, because it's damaged inside or from a later one, while it still says whose it is: it goes along when its
// companion is deleted, comes back with it word for word, and can be discarded, also back again. It's never opened, used or written over.
//
//   node --test tools/animations-refused-outside.test.mjs       (EVERY=1: every row; without it, each second one)
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { quietly, refusal, stopAt } from './lib/skin-hosts.mjs';            // (first: it brings what the engine needs of a page while it loads)
import { animate, BOW, differences, done, draw, HOP, HOSTS, ID, isOn, listIn, ok, pebble, playIn, rowsOf, says, settle, sourceOf, start, unfinishedAnimations, until } from './lib/actions-outside.mjs';
import { begun, bring, days, FIRST, later, now, remove, removed, undo, whole } from './lib/deleted-outside.mjs';
import { createKept } from '../preview/kept.js';

mock.timers.enable({ apis: ['setTimeout'] });
const EVERY = !!process.env.EVERY;
function each(title, run) {
  for (const kind of HOSTS) test(`${title} (${kind})`, () => quietly(async () => {
    const wrong = [], tries = async (what, does) => { try { await does(); } catch (error) { wrong.push(`${what} | ${(error.code === 'ERR_ASSERTION' ? error.message : error.stack).split('\n').slice(0, error.code === 'ERR_ASSERTION' ? 1 : 3).join(' ')}`); } };
    await run(() => start(kind), tries, HOSTS.indexOf(kind), kind);
    assert.deepEqual(wrong, []);
  }));
}

// ---------- all there is, as a person sees it ----------
async function everything(w, window) {
  const list = window.animations.list(ID), rows = await rowsOf(window);
  return {
    source: sourceOf(w), list: rows.map(({ number, isWhole, row }) => `${number} ${row.name}${isWhole ? '' : ', unfinished'}`).toSorted(),
    open: unfinishedAnimations(w).map(({ of, as, name, number, source }) => `${number} ${name}, ${as} of ${of}${source.deleted ? ', marked as deleted' : ''}`).toSorted(),
    page: [...list.animations.map(({ id, name, on, draft }) => `${id} ${name}${on ? ', on' : ''}${draft ? ', unfinished' : ''}`), ...list.drafts.map(({ id, name }) => `${id} ${name}, only unfinished`)],
  };
}
function isAsBefore(before, after, what) {
  assert.deepEqual(after.open, before.open, `${what}: what is unfinished`);
  assert.deepEqual(after.list, before.list, `${what}: “Recently deleted”`);
  assert.deepEqual(differences(before.source, after.source), [], `${what}: the companion`);
  assert.deepEqual(after.page, before.page, `${what}: its page`);
}

// ---------- refused ----------
// What there is of Hop, and in which editors. mine: the editor in the window where it's deleted.
const THERE = {
  'nothing is unfinished': async () => ({}),
  'it has unfinished changes': async (one, two, w) => { const it = await begun(one, w, HOP); it.stop(); return {}; },
  'it has unfinished changes, and their editor is open': async (one, two, w) => ({ mine: await begun(one, w, HOP) }),
  'the other window has unfinished changes of it': async (one, two, w) => { await begun(two, w, HOP); return {}; },
  'both windows have unfinished changes of it': async (one, two, w) => { const it = await begun(one, w, HOP); it.stop(); await begun(two, w, HOP); return {}; },
};
const isWrite = name => /\.(save|remove|restore)$/.test(name) && name !== 'settings.save';
// n: how many were asked before, saves: how many of them were to save something.
const REFUSALS = {
  'that write is refused': { is: (at, { n }) => n === at, code: 'write-failed' },
  'something has changed, says the host at that write': { is: (at, { n }) => n === at, code: 'changed' },
  'from there on the disk is full': { is: (at, { name, saves }) => /\.save$/.test(name) && saves >= at, code: 'write-failed' },
  'from there on there are too many': { is: (at, { name, saves }) => name === 'drafts.save' && saves >= at, code: 'too-many' },
};
each('A deletion that is refused leaves everything as it was, and pressed again it works', async (make, tries, from) => {
  let turn = from;
  for (const [there, ready] of Object.entries(THERE)) for (const [how, { is, code }] of Object.entries(REFUSALS)) for (let at = 0; at < 9; at++) {
    if (!EVERY && turn++ % 2) continue;
    const { w, one } = await make(), two = await w.open(), { mine } = await ready(one, two, w), before = await everything(w, one), numbers = await now(w, one), what = `${there}, ${how} (${at + 1})`;
    let n = 0, saves = 0, met = 0;
    one.hook = (go, name) => { if (!isWrite(name)) return go(); const no = is(at, { n, name, saves }); n++; if (/\.save$/.test(name)) saves++; if (no) { met++; throw refusal(code); } return go(); };
    const answer = await until(remove(one, HOP));
    one.hook = null; await later();
    if (!met) { done(w); break; }
    await tries(what, async () => {
      if (answer.refused) {
        says(answer, what);
        isAsBefore(before, await everything(w, one), what); isAsBefore(before, await everything(w, two), `${what}, in the other window`);
      } else assert.ok(!playIn(sourceOf(w), HOP), 'it says it’s deleted');
      if (answer.refused && mine) {
        // Its editor goes on with the very same.
        assert.equal((await mine.keeps()).became, 'kept', 'the next stroke in its editor');
        assert.deepEqual(unfinishedAnimations(w).map(({ of, number }) => [of, number]), [[HOP, mine.n]], 'and it’s still of that one');
      }
      const window = await w.restart();
      if (answer.refused && !mine) isAsBefore(before, await everything(w, window), `${what}, the next day`);
      const all = mine && answer.refused ? [mine.n] : numbers.open;
      if (answer.refused) ok(await until(remove(window, HOP)));
      const { rows, open, half, ...gone } = await now(w, window);
      assert.deepEqual(gone, { used: [1, 2, 4, 5], whole: [3] }, 'it’s deleted');
      // (It can be the last write that is refused, the one for what was unfinished. The animation is deleted by then, and that stays unfinished, as one of its own.)
      assert.deepEqual([...open, ...half].toSorted(), all, 'what was unfinished'); assert.ok(!answer.refused || !open.length, 'pressed again, both are gone');
      done(w);
    });
  }
});

each('It works: the animation and what was unfinished of it go, and both come back, with Undo just as they were, and from the list', async (make, tries) => {
  for (const [there, ready] of Object.entries(THERE)) for (const back of ['Undo', 'the list', 'the list, the next day']) await tries(`${there}, back with ${back}`, async () => {
    const { w, one } = await make(), two = await w.open(), { mine } = await ready(one, two, w);
    mine?.stop();
    const before = await everything(w, one), numbers = await now(w, one), gone = await removed(one, HOP), { rows, ...left } = await now(w, one);
    assert.deepEqual(left, { used: [1, 2, 4, 5], open: [], whole: [3], half: numbers.open }, 'both are gone');
    let window = one;
    // (Undo is for the animation: just as it was, in its place and switched on. What was unfinished of it stays in the list until somebody brings it back.)
    if (back === 'Undo') { ok(await until(undo(one, gone))); await later(); }
    if (back === 'the list, the next day') window = await w.restart();
    for (const row of await rowsOf(window)) ok(await until(bring(window, row)));
    await later();
    if (back === 'Undo' && numbers.open.length < 2) isAsBefore(before, await everything(w, one), 'after Undo');
    const { rows: none, ...all } = await now(w, window);
    assert.deepEqual(all, { used: FIRST, open: numbers.open, whole: [], half: [] }, 'both are back');
    const { window: next } = await days(w, [...FIRST, ...numbers.open], back);
    // What was unfinished is of that one again, and can be used in it.
    if (numbers.open.length === 1) {
      const it = await animate(next, { of: HOP, w });
      assert.equal(it.n, numbers.open[0], 'it opens');
      // (From the list the animation comes back switched off. Its picture is the one that was drawn on, so it's the same one, and Use switches it on.)
      const { became } = ok(await it.uses()); assert.equal(became, 'kept');
      assert.deepEqual((await now(w, next)).used, [1, 2, 4, 5, it.n].toSorted());
      const after = sourceOf(w); assert.ok(isOn(after, playIn(after, HOP)), 'and it’s switched on');
    }
    done(w);
  });
});

each('Another window changes it just while it’s deleted, or before, and the deletion is refused: what is unfinished stays unfinished', async (make, tries, from) => {
  const others = {
    'calls it something else': two => two.animations.rename(ID, HOP, 'Skip', listIn(two)), 'switches it off': two => two.animations.turn(ID, HOP, false, listIn(two)),
    'uses another stroke in it': (two, it) => { it.step(); return it.presses(); }, 'draws on it': (two, it) => { it.step(); return it.sends(); },
  };
  let refused = 0;
  for (const [name, does] of Object.entries(others)) for (const mine of [false, true]) for (let at = -1; at < 6; at++) await tries(`the other window ${name}${mine ? ', and there are unfinished changes here' : ''}, ${at < 0 ? 'before' : `while write ${at + 1} waits`}`, async () => {
    const { w, one } = await make(), two = await w.open(), theirs = await animate(two, { of: HOP, w }), its = mine ? await begun(one, w, HOP) : null, seen = listIn(one);
    let n = 0, release = null, first;
    if (at < 0) { ok(await until(does(two, theirs))); first = one.animations.remove(ID, HOP, seen); } else {
      one.hook = (go, which) => (isWrite(which) && n++ === at ? new Promise(done => { release = () => done(go()); }) : go());
      first = remove(one, HOP); await settle();
      if (!release) { done(w); return; }
      const second = does(two, theirs); await settle(); release(); await until(second);
    }
    const answer = await until(first); await later();
    if (!answer.refused) { done(w); return; }
    refused++; says(answer);
    const after = await now(w, one), open = [...(its ? [its.n] : []), ...(name === 'draws on it' ? [theirs.n] : [])].toSorted();
    assert.ok(playIn(sourceOf(w), HOP), 'it’s there');
    assert.deepEqual([after.open.filter(n => open.includes(n)), after.half], [open, []], 'what is unfinished');
    done(w);
  });
  assert.ok(refused > 4, 'some of these are refused');
});

// ---------- one that can't be read ----------
const LATER = {
  'damaged inside': file => { file.source.play.pictures = 'gone'; },
  'without pictures': file => { delete file.source.play; },
  'with something in the animation that this version doesn’t know': file => { file.source.play.glow = { at: [1, 2], '\u00e9 "source": {': 1 }; },
  'with something beside the animation that this version doesn’t know': file => { file.source.moods = ['calm', 'wild']; },
};
const ANOTHER_KIND = {
  'of a later kind': file => { file.source.by = 3; file.source.scene = { rows: 4 }; }, 'in a later kind of file': file => { file.version = 3; file.scene = { rows: 4 }; },
};
// A text with other spaces than ours, so that word for word is that.
const rawOf = (text, change) => { const file = JSON.parse(text); change(file); return JSON.stringify(file, null, 1).replace('"format": ', '"format" :  '); };
// The companion with an unfinished animation, whose text is another one by the next start. of: Hop, or a new one.
// has: how many unfinished ones have that very text, count: how many there are. (The preview keeps them in the browser's storage, each behind its number.)
async function unread(kind, change, of, beside = false) {
  const kept = new Map(), storage = { getItem: at => kept.get(at) ?? null, setItem: (at, text) => { kept.set(at, String(text)); }, removeItem: at => { kept.delete(at); }, key: i => [...kept.keys()][i] ?? null, get length() { return kept.size; } };
  const isApp = kind === 'app', { w, one } = await start(kind, pebble(), isApp ? {} : { disk: createKept({ storage, setOnScreen() {} }) }), it = await animate(one, of ? { of, w } : { as: 'idle', w });
  await it.keeps(); it.stop();
  const [draft] = [...w.drafts().keys()], raw = rawOf(w.drafts().get(draft), change);
  let others = [];
  if (beside) { const body = await draw(one, { w }), other = await animate(one, { of: BOW, w }); await body.keeps(); await other.keeps(); body.stop(); other.stop(); others = [body.n, other.n]; }
  for (const window of [...w.windows]) window.close();
  if (isApp) w.drafts().set(draft, raw); else { const [at, was] = [...kept].find(([at, text]) => at.endsWith(draft) && /^\d/.test(text)); kept.set(at, `${was.split(' ')[0]} ${raw}`); }
  const texts = () => (isApp ? [...w.drafts().values()] : [...kept].filter(([at, text]) => at.startsWith('draft') && /^\d+ /.test(text)).map(([, text]) => text.slice(text.indexOf(' ') + 1)));
  const window = await w.restart(); await later();
  return { w, window, raw, id: it.id, others, has: () => texts().filter(text => text === raw).length, count: () => texts().length };
}

for (const [name, change] of Object.entries(LATER)) each(`An unfinished animation ${name} goes along when its companion is deleted, and comes back with it word for word`, async (make, tries, from, kind) => {
  let turn = from;
  const backs = { Undo: (window, { rev }) => window.drafts.restore(ID, rev), 'the list': async window => window.drafts.restoreDeleted((await window.drafts.deleted()).rows.find(({ id, kind }) => id === ID && kind !== 'companion-animation')) };
  for (const of of [HOP, null]) for (const beside of [false, true]) for (const [how, back] of Object.entries(backs)) for (const isNextDay of how === 'Undo' ? [false] : [false, true]) {
    await tries(`${of ? 'of Hop' : 'a new one'}${beside ? ', with other unfinished work beside it' : ''}, back with ${how}${isNextDay ? ' the next day' : ''}`, async () => {
      const { w, window, others, has, count } = await unread(kind, change, of, beside), before = sourceOf(w), drafts = count(), answer = await until(window.drafts.remove(ID));
      assert.equal(answer.refused?.text, undefined, 'the companion can be deleted');
      await later();
      assert.deepEqual([sourceOf(w), count()], [null, 0], 'all of it is gone');
      const next = isNextDay ? await w.restart() : window; ok(await until(back(next, answer))); await later();
      assert.deepEqual(differences(before, sourceOf(w)), []);
      assert.deepEqual([has(), count()], [1, drafts], 'word for word');
      const last = await w.restart(); await later();
      assert.deepEqual([has(), count(), others.filter(n => !unfinishedAnimations(w).some(({ number }) => number === n)).length], [1, drafts, others.length ? 1 : 0], 'also the next day');
      ok(await until(last.drafts.remove(ID)));
      done(w);
    });
  }
  // Stopped at each write on the way: it's there or can come back.
  for (const how of ['never', 'lost', 'refused']) for (let at = 0; at < 9; at++) {
    if (!EVERY && turn++ % 3) continue;
    const { w, window, has } = await unread(kind, change, HOP, true), asked = stopAt(window, at, how), answer = window.drafts.remove(ID);
    await settle(); await later();
    if (asked.length <= at) { done(w); break; }
    await tries(`stopped at write ${at + 1} (${how})`, async () => {
      if (how === 'refused') { const said = await until(answer); window.hook = null; await later(); if (said.refused) assert.deepEqual([!!sourceOf(w), has()], [true, 1], 'refused, so all is there'); }
      const next = await w.restart(); await later();
      if (!sourceOf(w)) ok(await until(backs['the list'](next))); await later();
      assert.deepEqual([!!sourceOf(w), has()], [true, 1], 'the next day, brought back');
      ok(await until(next.drafts.remove(ID)));
      done(w);
    });
  }
});

// A known limit: while there is an unfinished animation of a kind that only a later version writes, the app doesn't delete its companion. Nothing is lost, and no
// version writes such a one yet. (On the preview page the companion can be deleted, and that one stays where it is.)
for (const [name, change] of Object.entries(ANOTHER_KIND)) each(`An unfinished animation ${name}, and all this version can tell is whose it is: whatever becomes of its companion, it’s there word for word`, async (make, tries, from, kind) => {
  for (const of of [HOP, null]) await tries(of ? 'of Hop' : 'a new one', async () => {
    const { w, window, has } = await unread(kind, change, of), before = sourceOf(w), answer = await until(window.drafts.remove(ID)); await later();
    assert.equal(!!answer.refused, kind === 'app', `it’s ${answer.refused ? 'refused' : 'deleted'}`); assert.equal(has(), 1, 'it’s there');
    if (answer.refused) { says(answer); assert.deepEqual(differences(before, sourceOf(w)), [], 'and so is the companion'); } else { assert.equal(sourceOf(w), null); ok(await until(window.drafts.restore(ID, answer.rev))); }
    await later(); await w.restart(); await later();
    assert.deepEqual([differences(before, sourceOf(w)), has()], [[], 1], 'the next day');
    done(w);
  });
});

each('An unfinished animation that can’t be read can be discarded and put back, and is never opened, used or written over', async (make, tries, from, kind) => {
  for (const [name, change] of Object.entries(LATER)) for (const of of [HOP, null]) await tries(`${name}, ${of ? 'of Hop' : 'a new one'}`, async () => {
    const { w, window, id, has } = await unread(kind, change, of), list = window.animations.list(ID), row = of ? list.animations.find(one => one.id === of)?.draft : list.drafts[0];
    assert.equal(has(), 1);
    assert.ok(row, 'the page says that there is something');
    // Opened: refused, or it's the animation in the companion. Whatever is drawn then, that text stays.
    const opened = await until(window.animations.open(ID, { animation: id }));
    if (opened.refused) says(opened); else {
      assert.ok(of, 'there is nothing to open');
      const it = await animate(window, { opened, w }); assert.equal(it.n, 3, 'what is in the companion'); await it.keeps(); const used = await it.uses(); it.stop();
      assert.equal(used.refused?.text, undefined);
    }
    await later();
    assert.equal(has(), 1, 'it’s there, word for word');
    if (of) { const other = await until(window.animations.rename(ID, of, 'Skip', listIn(window))); if (other.refused) says(other); await later(); assert.equal(has(), 1, 'called something else: it’s there, word for word'); }
    const gone = ok(await until(window.animations.discard(ID, id))); await later();
    assert.equal(has(), 0, 'it’s discarded');
    ok(await until(window.animations.undoDiscard(ID, id, gone.rev))); await later();
    assert.equal(has(), 1, 'and back, word for word');
    await w.restart(); await later();
    assert.equal(has(), 1, 'also the next day');
    done(w);
  });
});
