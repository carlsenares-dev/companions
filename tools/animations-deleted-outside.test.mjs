// An animation of a companion somebody drew is deleted, and comes back: with Undo on the page, or from “Recently deleted”, also the next day and in another
// window. What has to hold, whatever is stopped, refused or pressed twice:
//   - what somebody drew is in the companion, unfinished, or in the list, where it can be seen; and each row brings back what it says
//   - nothing deleted is in the companion again without a press, and nothing is there twice, whichever way it came back
//   - what was unfinished of it has a row of its own, and comes back by itself
//   - all of that also when the companion itself was deleted and brought back
//
//   node --test tools/animations-deleted-outside.test.mjs       (EVERY=1: also what is left out here to keep it short)
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { quietly, refusal, stopAt } from './lib/skin-hosts.mjs';            // (first: it brings what the engine needs of a page while it loads)
import { animate, BOW, BODY, differences, done, draw, HOP, HOSTS, ID, isOn, letterOf, listIn, ok, placesOf, playIn, rowsOf, same, says, settle, short, shown, SLEEP, sourceOf, start, starIn, unfinishedAnimations, until, WALK } from './lib/actions-outside.mjs';
import { bring, begun, days, emptied, FIRST, half, holds, later, now, OF, remove, removed, undo, whole } from './lib/deleted-outside.mjs';
import { changeColor } from '../maker/source.js';

mock.timers.enable({ apis: ['setTimeout'] });
const EVERY = !!process.env.EVERY;
const both = (name, run) => { for (const kind of HOSTS) test(`${name} (${kind})`, () => quietly(() => run(() => start(kind), kind))); };

// ---------- 1. stopped at any write ----------
// ready: what was there. go: the press. was, is: the numbers in the companion before and after it.
const PRESSES = {
  'one is deleted': { go: one => remove(one, HOP) },
  'one is deleted that has unfinished changes': { ready: async (one, w) => { const it = await begun(one, w, HOP); it.stop(); return {}; }, go: one => remove(one, HOP) },
  'one is deleted while a stroke in it is on its way': { ready: async (one, w) => { const it = await begun(one, w, HOP); it.step(); return { it }; }, go: (one, { it }) => { it.keep(); return remove(one, HOP); } },
  'one is deleted that another window has unfinished': { ready: async (one, w, two) => { await begun(two, w, SLEEP); return {}; }, go: one => remove(one, SLEEP) },
  'Undo': { ready: async one => ({ gone: await removed(one, HOP) }), go: (one, { gone }) => undo(one, gone) },
  'one is brought back': { ready: async one => { await removed(one, HOP); return { row: whole(await rowsOf(one))[0] }; }, go: (one, { row }) => bring(one, row) },
  'the unfinished one is brought back, and not the animation': { ready: async (one, w) => { await begun(one, w, HOP); await removed(one, HOP); return { row: half(await rowsOf(one))[0] }; }, go: (one, { row }) => bring(one, row) },
  'the unfinished one is brought back, and the animation is there': { ready: async (one, w) => { await begun(one, w, HOP); await removed(one, HOP); ok(await until(bring(one, whole(await rowsOf(one))[0]))); return { row: half(await rowsOf(one))[0] }; }, go: (one, { row }) => bring(one, row) },
  'the unfinished one is brought back and used': { ready: async (one, w) => { await begun(one, w, HOP); await removed(one, HOP); ok(await until(bring(one, half(await rowsOf(one))[0]))); return { it: await animate(one, { of: HOP, w }) }; }, go: (one, { it }) => it.use() },
};
const HOW = { never: 'not done, and no answer', lost: 'done, but no answer', refused: 'refused' };
for (const how of Object.keys(HOW)) both(`Stopped at each write (${HOW[how]}): what was drawn is there or in the list, and it can be pressed again`, async (make, kind) => {
  for (const [name, { ready = async () => ({}), go }] of Object.entries(PRESSES)) for (let at = 0; at < 9; at++) {
    const what = `${name}, write ${at + 1}`, { w, one } = await make(), two = await w.open(), ctx = await ready(one, w, two), before = await now(w, one), asked = stopAt(one, at, how), answer = go(one, ctx);
    await settle();
    if (asked.length <= at) { done(w); break; }
    const all = [...FIRST, ...w.sure], same = JSON.stringify(before.used);
    if (how !== 'refused') await holds(w, two, all, `${what}, in the other window`);
    else {
      const said = await until(answer);
      one.hook = null;
      await later();
      const after = await holds(w, one, all, what);
      if (said?.refused) { says(said, what); assert.equal(JSON.stringify(after.used), same, `${what}: refused, so nothing is another one`); }
      if (said?.refused && name.startsWith('one is deleted')) {
        // (A stroke that was on its way is there, or the one before it.)
        assert.deepEqual([after.whole, after.half, after.open.length], [before.whole, before.half, before.open.length], `${what}: refused, so what was unfinished still is, and the list is as it was`);
        assert.ok(after.open.every(n => before.open.includes(n) || n === ctx.it?.n), `${what}: refused, and ${after.open} is unfinished`);
      }
      if (said?.refused && !name.startsWith('the unfinished one is brought back and')) {
        const { it, row } = ctx, again = await until(row ? bring(one, (await rowsOf(one)).find(({ number }) => number === row.number) ?? row) : go(one, it ? { it: { keep() {} } } : ctx));
        assert.equal(again.refused?.text, undefined, `${what}: pressed again`);
      }
      await later(); await holds(w, one, all, `${what}, pressed again`);
    }
    const { window } = await days(w, all, what);
    await emptied(w, window, all, what);
    await days(w, all, `${what}, all brought back`);
    done(w);
  }
});

// ---------- 2. two windows at the same moment ----------
both('While one is deleted, another window does something with the same one: nothing is lost, and nobody’s work is written over', async (make, kind) => {
  const others = {
    'calls it something else': two => two.animations.rename(ID, HOP, 'Skip', listIn(two)), 'switches it off': two => two.animations.turn(ID, HOP, false, listIn(two)), 'copies it': two => two.animations.copy(ID, HOP, 'Copy', listIn(two)),
    'draws on it': (two, { it }) => { it.step(); return it.sends(); }, 'uses what it drew': (two, { it }) => { it.step(); return it.presses(); }, 'deletes it, too': two => remove(two, HOP),
    'uses the drawing, with another color for the body': (two, { body }) => { body.does(source => changeColor(source, letterOf(source, BODY), '#8ce99a')); body.step(); return body.presses(); },
    'brings one back that was deleted before': (two, { row }) => bring(two, row),
  };
  let i = HOSTS.indexOf(kind);
  for (const [name, does] of Object.entries(others)) for (const isFirst of [true, false]) for (let at = 0; at < 6; at++) {
    if (!EVERY && i++ % 2) continue;
    const { w, one } = await make(), two = await w.open();
    await removed(one, BOW);
    const row = whole(await rowsOf(two))[0], ctx = { row, ...(name.includes('dr') && { it: await animate(two, { of: HOP, w }) }), ...(name.includes('drawing') && { body: await draw(two, { w }) }) };
    // One press is held at a write, and the other one is done meanwhile.
    const [slow, quick] = isFirst ? [one, two] : [two, one], press = window => (window === one ? remove(one, HOP) : does(two, ctx)), what = `${name}, ${isFirst ? 'while the deletion' : 'and the deletion while that'} waits at write ${at + 1}`;
    let n = 0, release = null;
    slow.hook = (go, which) => (/\.(save|remove|restore)$/.test(which) && which !== 'settings.save' && n++ === at ? new Promise(done => { release = () => done(go()); }) : go());
    const first = press(slow); await settle();
    if (!release) { done(w); break; }
    const second = press(quick); await settle();
    release(); await later();
    const answers = [await until(first), await until(second)], [deleted, other] = isFirst ? answers : answers.toReversed(), isBody = n => w.book.get(n)?.kind === 'body', all = [...FIRST, ...[...w.sure].filter(n => !isBody(n))];
    const places = await placesOf(w);
    assert.deepEqual([...w.sure].filter(n => isBody(n) && !places.has(n)), [], `${what}: the drawing is nowhere`);
    for (const answer of answers) if (answer?.refused) says(answer, what);
    // (Bow, 4, was deleted before, and may be back.)
    await holds(w, two, all, what);
    if (!deleted.refused && !['copies it', 'uses what it drew', 'brings one back that was deleted before'].includes(name)) assert.ok(!playIn(sourceOf(w), HOP), `${what}: it’s deleted, and gone`);
    if (name.startsWith('brings') && !other.refused) assert.ok(playIn(sourceOf(w), BOW), `${what}: it’s back`);
    const { window } = await days(w, all, what);
    await emptied(w, window, all, what);
    done(w);
  }
});

// ---------- 3. back twice ----------
both('Undo and “Recently deleted”, both pressed, in any order, from two windows and from a list that is old by now: it’s back, once, and both say so', async make => {
  const ways = {
    Undo: ({ one, gone }) => undo(one, gone), 'the list': async ({ one, w }) => { const [row] = whole(await rowsOf(one)); return row ? bring(one, row) : null; },
    'the list as it was': ({ one, row }) => bring(one, row), 'the list as it was, in the other window': ({ two, row }) => bring(two, row),
  };
  for (const of of [HOP, SLEEP]) for (const isTogether of [false, true]) for (const [a, first] of Object.entries(ways)) for (const [b, second] of Object.entries(ways)) {
    if (isTogether && [a, b].includes('the list')) continue;
    const { w, one } = await make(), two = await w.open(), before = sourceOf(w), gone = await removed(one, of), [row] = whole(await rowsOf(two)), ctx = { w, one, two, gone, row }, what = `${short(of)}: ${a}, then ${b}${isTogether ? ', at the same moment' : ''}`;
    const asked = first(ctx); if (!isTogether) await until(asked);
    const answers = [await until(asked), await until(second(ctx))]; await later();
    for (const [i, answer] of answers.entries()) assert.equal(answer?.refused?.text, undefined, `${what}, press ${i + 1}`);
    const after = sourceOf(w);
    assert.deepEqual([(await holds(w, two, FIRST, what)).used, after.plays.map(({ id }) => id).toSorted()], [FIRST, before.plays.map(({ id }) => id).toSorted()], `${what}: under its own id`);
    if (a === 'Undo' && !isTogether) assert.deepEqual(differences(before, after), [], `${what}: just as it was`);
    // The next day the old list is pressed again.
    const { window } = await days(w, FIRST, what);
    assert.equal((await until(bring(window, row))).refused?.text, undefined, `${what}, and once more the next day`);
    assert.deepEqual((await holds(w, window, FIRST, what)).used, FIRST);
    done(w);
  }
});

// ---------- 4. the rows ----------
both('A row says what was deleted, and that comes back: its id, its name, its pictures and colors, off and at the end', async make => {
  for (const of of Object.keys(OF)) {
    const { w, one } = await make(), before = sourceOf(w), play = playIn(before, of);
    await removed(one, of);
    const window = await w.restart(), rows = await rowsOf(window), [{ row }] = rows;
    assert.deepEqual([rows.length, row.id, row.name, row.for, OF[of]], [1, of, play.name, ID, rows[0].number]);
    const answer = ok(await until(bring(window, rows[0]))), after = sourceOf(w), back = playIn(after, of);
    says(answer);
    assert.deepEqual([answer.id, back.name, isOn(after, back), after.plays.at(-1).id], [of, play.name, false, of]);
    assert.deepEqual(shown(after, back), shown(before, play));
    assert.deepEqual(differences(before, after).filter(what => !/^(choice: |order$)/.test(what)), [], 'nothing else is another one');
    assert.deepEqual(await rowsOf(window), []);
    done(w);
  }
});

both('Its colors: the drawing was changed and used meanwhile, and it’s back as it looked, but for the very color it goes along with', async make => {
  for (const [name, change, is] of [['a new color in the drawing', source => source, color => color], ['another color for the body', source => changeColor(source, letterOf(source, BODY), '#8ce99a'), color => (color === BODY ? '#8ce99a' : color)]]) for (const of of [HOP, WALK, SLEEP]) {
    const { w, one } = await make(), before = sourceOf(w), wanted = shown(before, playIn(before, of)).map(picture => ({ ...picture, art: picture.art.map(row => row.split(' ').map(is).join(' ')) }));
    await removed(one, of);
    const body = await draw(one, { w }); body.does(change); await body.keeps(); assert.equal((await body.uses()).became, 'kept');
    const window = await w.restart();
    ok(await until(bring(window, (await rowsOf(window))[0])));
    const after = sourceOf(w);
    assert.deepEqual(shown(after, playIn(after, of)), wanted, `${short(of)}, ${name}`);
    done(w);
  }
});

both('Deleted, back, changed and deleted again: a row for each state somebody saw deleted, and each comes back', async make => {
  const changes = { 'called something else': async window => ok(await until(window.animations.rename(ID, HOP, 'Skip', listIn(window)))), 'drawn on and used': async (window, w) => { const it = await animate(window, { of: HOP, w }); await it.keeps(); ok(await it.uses()); }, nothing: async () => {} };
  for (const [how, back] of Object.entries({ Undo: (one, gone) => undo(one, gone), 'the list': async one => bring(one, whole(await rowsOf(one))[0]) })) for (const [name, change] of Object.entries(changes)) {
    const { w, one } = await make(), what = `back by ${how}, ${name}`, gone = await removed(one, HOP);
    ok(await until(back(one, gone)));
    await change(one, w);
    const last = { number: starIn({ play: playIn(sourceOf(w), HOP), colors: sourceOf(w).colors }), name: playIn(sourceOf(w), HOP).name };
    await removed(one, HOP);
    const { window } = await days(w, [...(name.startsWith('drawn') && how === 'Undo' ? FIRST : [1, 2, 4, 5]), last.number], what), rows = await rowsOf(window), said = rows.map(({ number, row }) => `${number} ${row.name}`).toSorted();
    assert.deepEqual(said, [...new Set([...(how === 'Undo' ? ['3 Hop'] : []), `${last.number} ${last.name}`])].toSorted(), what);
    for (const row of rows) ok(await until(bring(window, row)));
    const plays = sourceOf(w).plays.filter(({ id }) => ![WALK, SLEEP, BOW].includes(id) && !(starIn({ play: playIn(sourceOf(w), id), colors: sourceOf(w).colors }) === 5));
    assert.deepEqual(plays.map(play => `${starIn({ play, colors: sourceOf(w).colors })} ${play.name}`).toSorted(), said, `${what}: each is back`);
    assert.deepEqual(await rowsOf(window), [], what);
    done(w);
  }
});

both('It’s back by a row while that one is there and has changed: both are there then, and the older one is off under an id of its own', async make => {
  const { w, one } = await make(), two = await w.open(), gone = await removed(one, HOP), [old] = whole(await rowsOf(two));
  ok(await until(undo(one, gone)));
  ok(await until(one.animations.rename(ID, HOP, 'Skip', listIn(one))));
  const answer = ok(await until(bring(two, old))), after = sourceOf(w);
  says(answer);
  assert.deepEqual([playIn(after, HOP).name, answer.id === HOP, playIn(after, answer.id).name, isOn(after, playIn(after, answer.id))], ['Skip', false, 'Hop', false]);
  await days(w, FIRST.filter(n => n !== 3), 'both');
});

// ---------- 5. no room ----------
// Unfinished ones until the host takes no more. (The app's here takes any number, so it's told to refuse.)
async function crowded(window, w) { if (w.app) return; for (let i = 0; i < 60; i++) { const it = await animate(window, { as: 'idle', w }); it.stop(); if ((await it.keeps()).refused) return; } assert.fail('there is always room'); }
both('No room for one more unfinished one: nothing is deleted without being asked, and what is in the list stays there and says why', async make => {
  const { w, one } = await make(), before = sourceOf(w);
  await removed(one, BOW);
  await begun(one, w, SLEEP);
  await crowded(one, w);
  const window = await w.restart();
  if (w.app) window.hook = async (go, which, [id]) => { if ((which === 'drafts.save' && !w.drafts().has(id)) || which === 'drafts.restore') throw refusal('too-many'); return go(); };
  const rows = await rowsOf(window), was = sourceOf(w), no = await until(bring(window, rows[0]));
  if (no.refused) { says(no); assert.deepEqual([differences(was, sourceOf(w)), (await rowsOf(window)).map(({ number }) => number)], [[], [4]], 'it’s still in the list'); }
  const answer = await until(remove(window, HOP));
  if (answer.refused) {
    says(answer);
    assert.equal(answer.refused.code, 'no-undo'); assert.equal(typeof answer.forGood, 'function');
    assert.deepEqual(differences(was, sourceOf(w)), [], 'nothing is deleted');
    ok(await until(answer.forGood()));
    assert.ok(!playIn(sourceOf(w), HOP));
    assert.deepEqual(whole(await rowsOf(window)).map(({ number }) => number), [4], 'for good: it’s in no list');
  }
  assert.ok(before);
  // With room again it comes back.
  window.hook = null;
  const [{ of }] = unfinishedAnimations(w); ok(await until(window.animations.discard(ID, of)));
  if (no.refused) ok(await until(bring(window, whole(await rowsOf(window))[0])));
  assert.ok(playIn(sourceOf(w), BOW));
  done(w);
});

both('The companion has as many animations as it may: one from the list stays there and says why, and comes back when there is room', async make => {
  const { w, one } = await make();
  await removed(one, BOW);
  let copies = 0;
  while (!(await until(one.animations.copy(ID, HOP, `Copy ${copies}`, listIn(one)))).refused) assert.ok(copies++ < 60);
  const was = sourceOf(w), window = await w.restart(), no = await until(bring(window, (await rowsOf(window))[0]));
  assert.ok(no.refused, 'there is no room'); says(no);
  const next = await w.restart();
  assert.deepEqual([differences(was, sourceOf(w)), (await rowsOf(next)).map(({ number }) => number), unfinishedAnimations(w).length], [[], [4], 0]);
  await removed(next, WALK);
  ok(await until(bring(next, whole(await rowsOf(next)).find(({ number }) => number === 4))));
  assert.ok(playIn(sourceOf(w), BOW));
  done(w);
});

both('Nothing can be saved: nothing is deleted. “For good” takes only what somebody saw', async make => {
  for (const isChanged of [false, true]) {
    const { w, one } = await make(), two = await w.open(), before = sourceOf(w);
    one.hook = (go, which) => { if (which === 'drafts.save') throw refusal('write-failed'); return go(); };
    const answer = await until(remove(one, HOP));
    assert.ok(answer.refused); says(answer);
    assert.deepEqual(differences(before, sourceOf(w)), []);
    assert.equal(typeof answer.forGood, 'function', 'it’s offered for good');
    if (isChanged) ok(await until(two.animations.rename(ID, HOP, 'Skip', listIn(two))));
    const gone = await until(answer.forGood());
    assert.deepEqual([!!gone.refused, !!playIn(sourceOf(w), HOP)], [isChanged, isChanged], isChanged ? 'another window has changed it' : 'gone');
    if (gone.refused) says(gone);
    const window = await w.restart();
    assert.deepEqual(await rowsOf(window), []);
    done(w);
  }
});

// ---------- 6. what was unfinished ----------
both('What was unfinished of a deleted one has a row of its own: each comes back by itself, in either order, and can be used', async make => {
  for (const order of [['half', 'whole'], ['whole', 'half'], ['half']]) for (const isUsedBetween of [false, true]) {
    const { w, one } = await make(), it = await begun(one, w, HOP), { n } = it, what = `${order}${isUsedBetween ? ', used in between' : ''}`;
    await removed(one, HOP);
    const window = await w.restart(), rows = await rowsOf(window);
    assert.deepEqual([rows.map(({ number }) => number).toSorted(), unfinishedAnimations(w)], [[n, 3].toSorted(), []], what);
    const uses = async () => { const next = await animate(window, { of: HOP, w }); assert.equal(next.n, n, what); const answer = ok(await next.uses()); return answer; };
    let used = null;
    for (const which of order) {
      ok(await until(bring(window, rows.find(({ isWhole }) => isWhole === (which === 'whole')))));
      if (which === 'half') { assert.deepEqual(unfinishedAnimations(w).map(({ number }) => number), [n], `${what}: it’s unfinished`); if (isUsedBetween) used = await uses(); }
    }
    const all = order.length === 2 ? isUsedBetween && order[0] === 'whole' ? [1, 2, n, 4, 5] : [...FIRST, n] : [1, 2, 4, 5, n];
    if (used && order[0] === 'half') assert.notEqual(used.id, HOP, `${what}: it’s one of its own`);
    await days(w, all, what);
    done(w);
  }
});

both('An open editor goes on after deletion and can use the picture restored by Undo or the list', async make => {
  for (const back of ['Undo', 'the list']) for (const isKept of [false, true]) {
    const { w, one } = await make(), two = await w.open(), it = await animate(two, { of: HOP, w });
    if (isKept) await it.keeps();
    const gone = await removed(one, HOP);
    for (let i = 0; i < 2; i++) assert.equal((await it.keeps()).refused?.text, undefined, 'the next strokes are kept');
    ok(await until(back === 'Undo' ? undo(one, gone) : bring(one, whole(await rowsOf(one))[0])));
    await it.keeps();
    const answer = ok(await it.uses());
    // With no unfinished work taken away, only the switch differs between Undo and the list.
    if (!isKept) {
      const after = sourceOf(w);
      assert.equal(answer.id, HOP);
      assert.ok(isOn(after, playIn(after, HOP)));
    }
    const isAsBefore = !isKept, { used } = await days(w, isAsBefore ? [1, 2, 4, 5, it.n] : [...FIRST, it.n], `${back}, ${isKept}`);
    assert.deepEqual(used, [1, 2, ...(isAsBefore ? [] : [3]), 4, 5, it.n].toSorted(), `${back}, ${isKept}`);
    done(w);
  }
});

both('A drawing that was opened before one was deleted is used: it doesn’t bring that one back, and doesn’t take it away again once it’s back', async make => {
  for (const back of ['Undo', 'the list', null]) for (const isKept of [false, true]) for (const isBackFirst of [true, false]) {
    if (!back && !isBackFirst) continue;
    const { w, one } = await make(), two = await w.open(), body = await draw(two, { w }), what = `${back ? `back with ${back} ${isBackFirst ? 'before' : 'after'} the drawing is used` : 'not brought back'}${isKept ? ', unfinished before' : ''}`;
    if (isKept) await body.keeps();
    const gone = await removed(one, HOP), brings = async () => { if (back) ok(await until(back === 'Undo' ? undo(one, gone) : bring(one, whole(await rowsOf(one))[0]))); };
    if (isBackFirst) await brings();
    await body.keeps(); assert.equal((await body.uses()).refused?.text, undefined, what);
    if (!isBackFirst) await brings();
    await later();
    assert.deepEqual([(await days(w, FIRST, what)).used, (await placesOf(w)).get(body.n)], [back ? FIRST : [1, 2, 4, 5], ['companion']], what);
    done(w);
  }
});

// ---------- 7. the companion ----------
both('Undo or a row of an animation while the companion itself is deleted: it says so, and later both come back', async make => {
  for (const by of ['Undo', 'the list']) {
    const { w, one } = await make(), it = await begun(one, w, HOP), gone = await removed(one, HOP), rows = await rowsOf(one), what = `with ${by}`;
    ok(await until(one.drafts.remove(ID)));
    for (const press of by === 'Undo' ? [() => undo(one, gone)] : rows.map(row => () => bring(one, row))) { const no = await until(press()); assert.ok(no.refused, `${what}: there is nothing to put it into`); says(no, what); }
    await later();
    assert.equal(sourceOf(w), null, `${what}: the companion stays deleted`);
    const window = await w.restart();
    ok(await until(window.drafts.restoreDeleted(await rowOf(window)))); await later();
    const back = await holds(w, window, [...FIRST, it.n], what);
    assert.deepEqual([back.used, back.whole, back.half], [[1, 2, 4, 5], [3], [it.n]], what);
    await emptied(w, window, [...FIRST, it.n], what);
    done(w);
  }
});
// A drawing that isn't finished, two animations that aren't, and two that were deleted before.
async function crammed(make) {
  const { w, one } = await make(), body = await draw(one, { w }); await body.keeps(); body.stop();
  await removed(one, WALK); await removed(one, BOW);
  const hop = await begun(one, w, HOP), fresh = await animate(one, { as: 'idle', w }); await fresh.keeps();
  hop.stop(); fresh.stop();
  return { w, one, all: [...FIRST, hop.n, fresh.n], body: body.n, open: [hop.n, fresh.n].toSorted() };
}
const rowOf = async window => (await window.drafts.deleted()).rows.find(({ id, source, kind }) => id === ID && !source?.play && kind !== 'companion-animation');
const drawing = async w => [...(await placesOf(w))].filter(([n]) => w.book.get(n)?.kind === 'body').map(([n, where]) => `${n} ${where}`);
both('The companion is deleted and brought back, with unfinished work and deleted animations around it: all is as it was, wherever it’s stopped', async (make, kind) => {
  const backs = { Undo: (one, { rev }) => one.drafts.restore(ID, rev), 'the list': async one => one.drafts.restoreDeleted(await rowOf(one)) };
  let i = HOSTS.indexOf(kind);
  for (const [name, back] of Object.entries(backs)) for (const isBack of [false, true]) for (const how of ['none', ...Object.keys(HOW)]) for (let at = 0; at < 10; at++) {
    if (how === 'none' ? at || isBack : !EVERY && i++ % 3) continue;
    const { w, one, all, body, open } = await crammed(make), was = sourceOf(w), what = `back with ${name}, ${how === 'none' ? 'not stopped' : `${isBack ? 'coming back' : 'going'} stopped at write ${at + 1}, ${HOW[how]}`}`;
    const whose = isBack ? ok(await until(one.drafts.remove(ID))) : null, asked = how === 'none' ? [] : stopAt(one, at, how), answer = isBack ? back(one, whose) : one.drafts.remove(ID);
    await settle();
    if (how !== 'none' && asked.length <= at) { done(w); break; }
    const window = await w.restart(), isGone = !sourceOf(w);
    if (isGone) {
      const waiting = (await rowsOf(window)).map(({ number, isWhole, row }) => [number, isWhole, row.waits]).toSorted(([a], [b]) => a - b);
      assert.deepEqual(waiting, [[1, true, 'first'], [4, true, 'first']], `${what}: those deleted before wait for the companion, and what went with it has no row`);
      ok(await until(window.drafts.restoreDeleted(await rowOf(window)))); await settle();
    }
    assert.deepEqual(differences(was, sourceOf(w)), [], what);
    const next = await w.restart(), it = await holds(w, next, all, what);
    assert.deepEqual([it.used, it.whole], [[2, 3, 5], [1, 4]], `${what}: those deleted before are still deleted`);
    assert.deepEqual([...it.open, ...it.half].toSorted(), open, `${what}: what was unfinished`);
    if (how !== 'refused') assert.deepEqual([it.open, await drawing(w)], [open, [`${body} unfinished`]], `${what}: is unfinished again`);
    await emptied(w, next, all, what);
    assert.ok(answer);
    done(w);
  }
});
