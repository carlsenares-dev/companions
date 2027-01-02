// The animations of a companion somebody drew, each unfinished by itself, and its page, which changes one thing at a time, while its
// drawing can be open in the pixel editor. Tried by somebody who knows only what is promised, in the preview and in the desktop app, and
// judged by what is there in the end:
//   - nothing anybody drew is gone: it's in the companion, among the unfinished ones or among the deleted ones
//   - nothing deleted is back by itself, and nothing is there twice
//   - a press on the page changes that one thing, to the letter
//   - "Use it" of an animation leaves the drawing alone, also the unfinished one
//   - "Use it" of the drawing keeps what the page did meanwhile, or goes on as a companion of its own, whole
//   - a picture shows the colors it had, or that of what it is on the companion
//
//   node --test tools/actions-outside.test.mjs             EVERY=1: also what is left out here to keep it short
// By chance: actions-chance-outside.test.mjs.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { quietly, refusal, stopAt } from './lib/skin-hosts.mjs';                    // (first: it brings what the engine needs of a page while it loads)
import { animate, BELLY, BODY, bodyOf, BOW, choices, companionOf, DANCE, differences, done, draw, hatIn, HOP, HOSTS, ID, idAt, isKept, isOn, letterOf, listIn, NAME, ok, OURS, pebble, placesOf, playIn, rowsOf, repainted, same, says, settle, short, shown, SLEEP, sourceOf, starIn, start, unfinished, unfinishedAnimations, until, WALK, wornOtherwise } from './lib/actions-outside.mjs';
import { markOf, readDraft, writeDraft } from '../engine/made-file.js';
import { changeColor, paint, pickMove, pickPlay, removePlay, renamePlay } from '../maker/source.js';

mock.timers.enable({ apis: ['setTimeout'] });
const EVERY = !!process.env.EVERY, WALKS = 'waddle', RESTS = 'sit';        // (two moves that are ready for it)
function both(name, run, { hosts = HOSTS, how } = {}) {
  for (const kind of hosts) test(`${name} (${kind})`, () => quietly(async () => {
    const worlds = [], make = async (source, more = how) => { const its = await start(kind, source, typeof more === 'function' ? more() : more); worlds.push(its.w); return its; };
    try { await run(make, kind); } finally { worlds.forEach(done); }
  }));
}
const bodyDrafts = w => unfinished(w).map(({ id }) => w.drafts().get(id)), onlyOne = list => { assert.equal(list.length, 1); return list[0]; };
const others = w => [...w.made().keys()].filter(id => id !== ID), newIn = (before, after) => onlyOne(after.plays.filter(({ id }) => !playIn(before, id)));
const animationsIn = source => (source.plays ?? []).map(play => starIn({ play, colors: source.colors }));
// Everything else looks the same, also in its skins.
function looksTheSame(before, after, but = []) { assert.deepEqual([...repainted(before, after, but), ...wornOtherwise(before, after, but)], []); }

// ---------- the page: one thing at a time ----------
// Each: what somebody presses, given the list they see; what is another one then; and whether it's just that.
const PRESSES = {
  'it walks as it does by itself': { go: (a, l) => a.pick(ID, 'walk', null, l), changes: ['choice: walk'], is: s => choices(s, 'walk') === null },
  'a ready way to walk': { go: (a, l) => a.pick(ID, 'walk', WALKS, l), changes: ['choice: walk'], is: s => choices(s, 'walk') === WALKS },
  'nothing now and then': { go: (a, l) => a.pick(ID, 'idle', [], l), changes: ['choice: idle'], is: s => same(choices(s, 'idle'), []) },
  'now and then as by itself': { go: (a, l) => a.pick(ID, 'idle', null, l), changes: ['choice: idle'], is: s => choices(s, 'idle') === null },
  'one of its own off': { go: (a, l) => a.turn(ID, HOP, false, l), changes: ['choice: idle'], is: (s, was) => same(choices(s, 'idle') ?? OURS, choices(was, 'idle').filter(id => id !== HOP)) },
  'one of its own on': { go: (a, l) => a.turn(ID, BOW, true, l), changes: ['choice: idle'], is: (s, was) => same(choices(s, 'idle'), [...choices(was, 'idle'), BOW]) },
  'a ready one off': { go: (a, l) => a.turn(ID, OURS[1], false, { ...l, as: 'idle' }), changes: ['choice: idle'], is: (s, was) => same(choices(s, 'idle'), choices(was, 'idle').filter(id => id !== OURS[1])) },
  'its only dance off': { go: (a, l) => a.turn(ID, DANCE, false, l), changes: ['choice: dance'], is: s => (choices(s, 'dance') ?? []).length === 0 },
  'another order now and then': { go: (a, l) => a.order(ID, 'idle', l.seen.picks.idle.toReversed(), l), changes: ['choice: idle'], is: (s, was) => same(choices(s, 'idle'), choices(was, 'idle').toReversed()) },
  'another order of all of them': { go: (a, l) => a.order(ID, 'plays', l.seen.plays.map(({ id }) => id).toReversed(), l), changes: ['order'], is: (s, was) => same(s.plays.map(({ id }) => id), was.plays.map(({ id }) => id).toReversed()) },
  'another name': { go: (a, l) => a.rename(ID, HOP, 'Leap', l), changes: ['33: name'], is: s => playIn(s, HOP).name === 'Leap' },
  'a copy': { go: (a, l) => a.copy(ID, SLEEP, 'Nap 2', l), changes: ['new'], is: (s, was) => { const one = newIn(was, s); return one.name === 'Nap 2' && !isOn(s, one) && same(shown(s, one), shown(was, playIn(was, SLEEP))); } },
  'one deleted that it does': { go: (a, l) => a.remove(ID, WALK, l), changes: ['31: gone', 'choice: walk'], is: s => choices(s, 'walk') === null },
  'one deleted that is off': { go: (a, l) => a.remove(ID, BOW, l), changes: ['34: gone'], is: () => true },
  'playing with the pointer': { go: (a, l) => a.pointer(ID, true, l), changes: ['pointer'], is: s => s.pointerOn === true },
};
// (The id of a new one can be any.)
const changed = (before, after, how) => differences(before, after, how).map(what => what.replace(/^my-\w+: new$/, 'new'));
function onlyThat(name, before, after, more = []) {
  const { changes, is } = PRESSES[name];
  assert.deepEqual(changed(before, after).toSorted(), [...changes, ...more].toSorted(), name);
  assert.ok(is(after, before), `${name}: it's what was pressed`);
}

both('Each press on the page changes that one thing and nothing else, and writes nothing beside the companion', async (make, kind) => {
  let n = HOSTS.indexOf(kind);
  for (const [name, { go }] of Object.entries(PRESSES)) {
    if (!EVERY && n++ % 2) continue;
    const { w, one } = await make(), before = sourceOf(w), body = await draw(one, { w }), walk = await animate(one, { of: SLEEP, w });
    await body.keeps(); await walk.keeps();
    const drafts = [...w.drafts()];
    ok(await until(go(one.animations, listIn(one))));
    onlyThat(name, before, sourceOf(w));
    looksTheSame(before, sourceOf(w));
    assert.deepEqual([[...w.drafts()], w.made().size, companionOf(w).name], [drafts, 1, NAME], name);
  }
});

// What another window did a moment before, of which this one has heard nothing yet.
const ELSEWHERE = {
  'another name for one': { does: async (two, w) => ok(await until(two.animations.rename(ID, DANCE, 'Whirl', listIn(two)))), changes: ['35: name'] },
  'the drawing used, with a hat and another color for its belly': { does: async (two, w) => { const body = await draw(two, { w }); body.does(now => changeColor(now, letterOf(now, BELLY), '#ffa94d')); await body.keeps(); assert.equal((await body.uses()).became, 'kept'); }, changes: ['body'], isBody: true },
  'a new animation used': { does: async (two, w) => { const it = await animate(two, { as: 'attack', w }); await it.keeps(); ok(await it.uses()); }, changes: ['new', 'choice: attack'] },
  'a skin deleted': { does: async two => { ok(await until(two.skins.remove(ID, idAt(21)))); }, changes: ['skins'] },
};
const MAY_REFUSE = { 'a new animation used': ['another order of all of them'], 'the drawing used, with a hat and another color for its belly': ['a copy', 'another name', 'one deleted that it does', 'one deleted that is off'] };
const deaf = () => ({ tells: (give, window) => { if (window.held) window.held.push(give); else give(); } }), hears = window => { const { held } = window; window.held = null; for (const give of held) give(); };
both('A press on the page keeps what another window wrote a moment before, also when this one has heard nothing of it', async (make, kind) => {
  let n = HOSTS.indexOf(kind);
  for (const [name, { go }] of Object.entries(PRESSES)) for (const [other, { does, changes, isBody }] of Object.entries(ELSEWHERE)) {
    if (!EVERY && n++ % 6) continue;
    const { w, one } = await make(), two = await w.open(), before = sourceOf(w), list = listIn(one);
    one.held = [];
    await does(two, w);
    const between = sourceOf(w), answer = await until(go(one.animations, list));
    hears(one);
    await settle();
    // (When what is pressed is about that very thing, it can also say no.)
    if (answer?.refused && MAY_REFUSE[other]?.includes(name)) { says(answer); assert.deepEqual(differences(between, sourceOf(w)), []); continue; }
    assert.equal(answer?.refused?.text, undefined, `${name}, after ${other}`);
    onlyThat(name, between, sourceOf(w));
    const all = new Set(changed(before, sourceOf(w)));
    for (const what of changes) assert.ok(all.has(what), `${name}, after ${other}: ${what}`);
    if (!isBody) looksTheSame(before, sourceOf(w)); else assert.deepEqual(repainted(before, sourceOf(w)), [], `${name}, after ${other}`);
  }
}, { how: deaf });

// The very thing is another one by then.
const CLASHES = {
  'how it sleeps was chosen elsewhere': [a => a.pick(ID, 'sleep', RESTS, listIn({ animations: a })), (a, l) => a.pick(ID, 'sleep', null, l)],
  'how it walks was chosen elsewhere': [a => a.pick(ID, 'walk', null, listIn({ animations: a })), (a, l) => a.pick(ID, 'walk', WALKS, l)],
  'it has another name already': [a => a.rename(ID, HOP, 'Jump', listIn({ animations: a })), (a, l) => a.rename(ID, HOP, 'Leap', l)],
  'what is deleted has other pictures by now': [async (a, two, w) => { const it = await animate(two, { of: HOP, w }); await it.keeps(); return it.uses(); }, (a, l) => a.remove(ID, HOP, l)],
  'what is deleted was chosen meanwhile': [a => a.turn(ID, BOW, true, listIn({ animations: a })), (a, l) => a.remove(ID, BOW, l)],
  'the order was changed elsewhere': [a => a.order(ID, 'plays', [DANCE, BOW, HOP, SLEEP, WALK], listIn({ animations: a })), (a, l) => a.order(ID, 'plays', [SLEEP, WALK, HOP, BOW, DANCE], l)],
  'one more was switched on meanwhile, and all are put in another order': [a => a.turn(ID, BOW, true, listIn({ animations: a })), (a, l) => a.order(ID, 'idle', [HOP, ...OURS], l)],
  'one more is on now and then, and nothing is chosen for all': [a => a.turn(ID, BOW, true, listIn({ animations: a })), (a, l) => a.pick(ID, 'idle', [], l)],
};
both('When that very thing is another one than what somebody saw, the press says so and changes nothing', async make => {
  for (const [what, [first, then]] of Object.entries(CLASHES)) for (const isHeard of [true, false]) {
    const { w, one } = await make(), two = await w.open(), list = listIn(one);
    if (!isHeard) one.held = [];
    ok(await until(first(two.animations, two, w)));
    const before = w.made().get(ID), answer = await until(then(one.animations, list));
    if (!isHeard) hears(one);
    await settle();
    assert.ok(answer?.refused, `${what}: it's refused`);
    says(answer);
    assert.equal(w.made().get(ID), before, what);
  }
}, { how: deaf });

both('Several presses right after another, from the same list, all count, each after the one before', async make => {
  const idle = [...OURS, HOP], ROWS = {
    'two switches and a dance': [(a, l) => [a.turn(ID, HOP, false, l), a.turn(ID, BOW, true, l), a.turn(ID, DANCE, false, l)], s => same(choices(s, 'idle').toSorted(), [...OURS, BOW].toSorted()) && !isOn(s, playIn(s, DANCE)), ['choice: dance', 'choice: idle']],
    'off and on again': [(a, l) => [a.turn(ID, HOP, false, l), a.turn(ID, HOP, true, l)], s => same(choices(s, 'idle').toSorted(), idle.toSorted()), []],
    'one choice after the other for sleeping': [(a, l) => [a.pick(ID, 'sleep', RESTS, l), a.pick(ID, 'sleep', null, l), a.pick(ID, 'walk', null, l)], s => choices(s, 'sleep') === null && choices(s, 'walk') === null, ['choice: sleep', 'choice: walk']],
    'two names': [(a, l) => [a.rename(ID, HOP, 'Leap', l), a.rename(ID, HOP, 'Jump', l)], s => playIn(s, HOP).name === 'Jump', ['33: name']],
    'a name and then a copy': [(a, l) => [a.rename(ID, HOP, 'Leap', l), a.copy(ID, HOP, 'Leap 2', l)], s => playIn(s, HOP).name === 'Leap' && s.plays.some(({ name }) => name === 'Leap 2'), ['33: name', 'new']],
    'a name, off, and deleted': [(a, l) => [a.rename(ID, HOP, 'Leap', l), a.turn(ID, HOP, false, l), a.remove(ID, HOP, l)], s => !playIn(s, HOP), ['33: gone', 'choice: idle']],
    'two deleted': [(a, l) => [a.remove(ID, WALK, l), a.remove(ID, SLEEP, l)], s => s.plays.length === 3, ['31: gone', '32: gone', 'choice: sleep', 'choice: walk']],
    'two copies': [(a, l) => [a.copy(ID, WALK, 'Stroll 2', l), a.copy(ID, WALK, 'Stroll 3', l)], s => s.plays.length === 7, ['new', 'new']],
  };
  for (const [what, [go, is, changes]] of Object.entries(ROWS)) {
    const { w, one } = await make(), before = sourceOf(w), answers = go(one.animations, listIn(one));
    for (const answer of answers) { const its = await until(answer); assert.equal(its?.refused?.text, undefined, what); }
    const after = sourceOf(w), found = changed(before, after);
    assert.ok(is(after), `${what}: ${found}`);
    assert.deepEqual(found.filter(one => !(what === 'off and on again' && one === 'choice: idle')).toSorted(), changes, what);
    looksTheSame(before, after);
  }
});

both('Nothing chosen and an empty list stay two things, also after a start and after the drawing was used', async make => {
  for (const [value, is] of [[[], []], [null, null]]) {
    const { w, one } = await make(), body = await draw(one, { w });
    await body.keeps();
    ok(await until(one.animations.pick(ID, 'idle', value, listIn(one))));
    assert.equal((await body.uses()).became, 'kept');
    assert.deepEqual(choices(sourceOf(w), 'idle'), is);
    const later = await w.restart();
    ok(await until(later.animations.rename(ID, HOP, 'Leap', listIn(later))));
    assert.deepEqual(choices(sourceOf(w), 'idle'), is);
  }
});

// ---------- deleted and put back ----------
both('A deleted animation comes back just as it was, in its place, with what was chosen', async make => {
  const twoChoices = { ...pebble(), picks: { ...pebble().picks, sleep: DANCE } };      // (a choice of one that is for another moment waits)
  for (const [of, source] of [[WALK], [SLEEP], [HOP], [BOW], [DANCE], [DANCE, twoChoices]]) {
    const { w, one } = await make(source), before = sourceOf(w), gone = ok(await until(one.animations.remove(ID, of, listIn(one))));
    assert.ok(!playIn(sourceOf(w), of) && !Object.values(sourceOf(w).picks).flat().includes(of), `${short(of)} is gone, wherever it was chosen`);
    const undo = JSON.parse(JSON.stringify(gone.undo)), window = of === BOW ? await w.restart() : one;
    ok(await until(window.animations.restore(ID, undo)));
    assert.deepEqual(differences(before, sourceOf(w)), [], short(of));
    looksTheSame(before, sourceOf(w));
    // Pressed once more it's there already, and that is the answer.
    ok(await until(window.animations.restore(ID, undo)));
    assert.deepEqual(differences(before, sourceOf(w)), [], `${short(of)}, put back twice`);
  }
});

both('What the page and the drawing did meanwhile stays when one is put back', async make => {
  for (const [other, { does, changes, isBody }] of Object.entries(ELSEWHERE)) for (const of of [HOP, WALK]) {
    const { w, one } = await make(), two = await w.open(), before = sourceOf(w), { undo } = ok(await until(one.animations.remove(ID, of, listIn(one))));
    await does(two, w);
    ok(await until(one.animations.restore(ID, undo)));
    const after = sourceOf(w);
    assert.deepEqual(changed(before, after, { exact: false }).filter(what => !/^choice: (idle|walk)$/.test(what) && !(isBody && / pictures$/.test(what))).toSorted(), [...changes].toSorted(), other);
    assert.deepEqual([repainted(before, after), isOn(after, playIn(after, of))], [[], true], other);
  }
});

both('When its place was given to something else meanwhile, it comes back off and says so', async make => {
  const { w, one } = await make(), before = sourceOf(w), { undo } = ok(await until(one.animations.remove(ID, SLEEP, listIn(one))));
  ok(await until(one.animations.pick(ID, 'sleep', RESTS, listIn(one))));
  const answer = await until(one.animations.restore(ID, undo)), after = sourceOf(w);
  assert.equal(answer.on, false);
  says(answer);
  assert.equal(choices(after, 'sleep'), RESTS);
  assert.deepEqual(differences(before, after).filter(what => what !== 'order'), ['choice: sleep']);
  assert.deepEqual(animationsIn(after).toSorted(), animationsIn(before).toSorted());
});

both('Whatever is open in the pixel editor or was unfinished, a deleted animation stays away until somebody puts it back', async make => {
  for (const isKept of [false, true]) {
    const { w, one } = await make(), body = await draw(one, { w });
    if (isKept) await body.keeps();
    const { undo } = ok(await until(one.animations.remove(ID, HOP, listIn(one))));
    for (let round = 0; round < 3; round++) { await body.keeps(); assert.equal((await body.uses()).became, 'kept'); assert.equal(playIn(sourceOf(w), HOP), null, `round ${round}`); }
    const later = await w.restart(), again = await draw(later, { w });
    await again.keeps(); assert.equal((await again.uses()).became, 'kept');
    assert.equal(playIn(sourceOf(w), HOP), null);
    ok(await until(later.animations.restore(ID, undo)));
    assert.equal(starIn({ play: playIn(sourceOf(w), HOP), colors: sourceOf(w).colors }), 3);
  }
});

// ---------- one animation, unfinished by itself ----------
both('A new animation is begun, left, gone on with the next day and used: the drawing and all others stay to the letter', async make => {
  for (const [as, changes] of Object.entries({ walk: ['choice: walk'], sleep: ['choice: sleep'], attack: ['choice: attack'], idle: ['choice: idle'], dance: ['choice: dance'], hop: ['choice: hop'], travel: ['choice: travel'], pointer: ['choice: pointer', 'pointer'], win: ['choice: win'] })) {
    const { w, one } = await make(), before = sourceOf(w), body = await draw(one, { w });
    await body.keeps();
    const [text] = bodyDrafts(w), first = await animate(one, { as, w, name: 'Fresh' });
    assert.equal((await first.keeps()).became, 'kept');
    assert.deepEqual([differences(before, sourceOf(w)), onlyOne(unfinishedAnimations(w)).number], [[], first.n], as);
    const later = await w.restart(), row = onlyOne(listIn(later).drafts), next = await animate(later, { of: row.id, w });
    assert.deepEqual([row.name, next.from, next.n, next.name], ['Fresh', 'draft', first.n, 'Fresh'], as);
    await next.keeps();
    const answer = ok(await next.uses()), after = sourceOf(w), it = newIn(before, after);
    assert.deepEqual([answer.id, it.name, it.as, starIn({ play: it, colors: after.colors }), isOn(after, it)], [it.id, 'Fresh', as, next.n, true], as);
    assert.deepEqual(changed(before, after).toSorted(), ['new', ...changes].toSorted(), as);
    assert.deepEqual([bodyDrafts(w), unfinishedAnimations(w).length], [[text], 0], as);
    looksTheSame(before, after);
  }
});

both('One that is there is changed: the old one plays on until “Use it”, and then only that one is another', async make => {
  for (const of of [WALK, SLEEP, HOP, BOW, DANCE]) {
    const { w, one } = await make(), before = sourceOf(w), body = await draw(one, { w }), it = await animate(one, { of, w }), was = isOn(before, playIn(before, of));
    await body.keeps();
    const texts = bodyDrafts(w);
    for (let i = 0; i < 3; i++) { await it.keeps(); assert.deepEqual(differences(before, sourceOf(w)), []); }
    assert.equal(listIn(one).animations.find(({ id }) => id === of).draft, true);
    const answer = ok(await it.uses()), after = sourceOf(w);
    assert.deepEqual([answer.id, answer.became, starIn({ play: playIn(after, of), colors: after.colors })], [of, 'kept', it.n]);
    assert.deepEqual(differences(before, after).filter(what => what !== `choice: ${playIn(after, of).as}`), [`${short(of)}: pictures`]);
    if (was) assert.ok(isOn(after, playIn(after, of)));
    assert.deepEqual([bodyDrafts(w), unfinishedAnimations(w).length], [texts, 0]);
    looksTheSame(before, after, [of]);
  }
});

both('Used again and again from the same open editor, there is one of it, and never an older one', async make => {
  for (const how of [{ of: HOP }, { as: 'idle' }]) {
    const { w, one } = await make(), it = await animate(one, { ...how, w }), count = how.of ? 5 : 6;
    for (let i = 0; i < 4; i++) {
      if (i !== 2) await it.keeps(); else it.step();
      assert.equal(ok(await it.uses()).became, 'kept');
      const now = sourceOf(w);
      assert.deepEqual([now.plays.length, starIn({ play: playIn(now, it.id), colors: now.colors }), unfinishedAnimations(w).length], [count, it.n, 0]);
    }
    // Once more, with nothing new in it.
    const before = sourceOf(w);
    ok(await it.uses());
    assert.deepEqual([differences(before, sourceOf(w)), unfinishedAnimations(w).length], [[], 0]);
  }
});

// Another window changed the picture, removed it, or only changed the name or choice.
const MEANWHILE = {
  'used with other pictures': async (two, w, theirs) => { await theirs.keeps(); ok(await theirs.uses()); },
  'called something else': async two => ok(await until(two.animations.rename(ID, SLEEP, 'Doze', listIn(two)))),
  'deleted': async two => ok(await until(two.animations.remove(ID, SLEEP, listIn(two)))),
  'not chosen any more': async two => ok(await until(two.animations.pick(ID, 'sleep', RESTS, listIn(two)))),
};
both('Use keeps a rename or chooses again, but starts another animation for a changed or deleted picture', async (make, kind) => {
  let i = HOSTS.indexOf(kind);
  for (const [what, does] of Object.entries(MEANWHILE)) for (const how of ['open', 'after a start']) {
    if (!EVERY && i++ % 2) continue;
    const { w, one } = await make();
    let it = await animate(one, { of: SLEEP, w });
    const two = await w.open(), theirs = await animate(two, { of: SLEEP, w });
    await it.keeps();
    await does(two, w, theirs);
    const { n } = it;
    if (how !== 'open') {
      const later = await w.restart();
      // (What was unfinished of a deleted one is among the deleted ones, too.)
      if (what === 'deleted') ok(await until(later.drafts.restoreDeleted((await rowsOf(later)).find(({ isWhole }) => !isWhole).row)));
      it = await animate(later, { of: SLEEP, w });
    }
    assert.equal(it.n, n, `${what}: what is opened is the unfinished one`);
    const between = sourceOf(w), answer = await it.uses(), after = sourceOf(w);
    assert.equal(answer.refused, undefined, what);
    if (what === 'called something else' || what === 'not chosen any more') {
      const mine = playIn(after, SLEEP);
      assert.deepEqual([answer.id, answer.became, isOn(after, mine), mine.name], [SLEEP, 'kept', true, playIn(between, SLEEP).name]);
      assert.equal(starIn({ play: mine, colors: after.colors }), n);
      assert.equal(after.plays.length, between.plays.length);
      assert.equal(unfinishedAnimations(w).length, 0);
      looksTheSame(between, after, [SLEEP]);
      continue;
    }
    says(answer, `${what}, ${how}: the answer says why`);
    const mine = newIn(between, after);
    assert.deepEqual([starIn({ play: mine, colors: after.colors }), isOn(after, mine), answer.id], [it.n, false, mine.id], `${what}, ${how}`);
    assert.deepEqual(changed(between, after), ['new'], `${what}, ${how}`);
    looksTheSame(between, after);
    assert.equal(unfinishedAnimations(w).length, 0, `${what}, ${how}`);
  }
});

both('Use picks a new one even after another was chosen meanwhile', async make => {
  const { w, one } = await make(), it = await animate(one, { as: 'sleep', w });
  await it.keeps();
  const two = await w.open();
  ok(await until(two.animations.pick(ID, 'sleep', RESTS, listIn(two))));
  const between = sourceOf(w), answer = await it.uses(), after = sourceOf(w);
  assert.equal(answer.became, 'kept');
  assert.equal(choices(after, 'sleep'), it.id);
  assert.equal(starIn({ play: newIn(between, after), colors: after.colors }), it.n);
  looksTheSame(between, after);
});

// Now and then, and dances: what counts is only whether this one is on. (What is else switched there while somebody draws one is no reason to go
// apart. Without that a new one lies there switched off, and one that was there gets a second one beside it, because of a click for another.)
both('While an animation for now and then or a dance is worked on, others are switched on, off or put in another order: it’s used as if that had been so before', async (make, kind) => {
  const turns = (id, on) => async one => { const list = listIn(one), own = playIn(list.seen, id); ok(await until(one.animations.turn(ID, id, on, own ? list : { ...list, as: 'idle' }))); };
  const picks = (as, value) => async one => { ok(await until(one.animations.pick(ID, as, value, listIn(one)))); };
  const clicks = {
    'another of its own off': turns(HOP, false), 'another of its own on': turns(BOW, true), 'a ready one off': turns(OURS[1], false), 'another order': async one => { const list = listIn(one); ok(await until(one.animations.order(ID, 'idle', list.seen.picks.idle.toReversed(), list))); },
    'none for now and then': picks('idle', []), 'now and then as by itself': picks('idle', null), 'the dance off': turns(DANCE, false),
    'one more dance': async (one, w) => { const more = await animate(one, { as: 'dance', w, name: 'Spin' }); await more.keeps(); ok(await more.uses()); },
  };
  const ROWS = [
    [{ as: 'idle' }, ['another of its own off', 'another of its own on', 'a ready one off', 'another order', 'none for now and then', 'now and then as by itself']],
    [{ of: HOP }, ['another of its own on', 'a ready one off', 'another order']], [{ of: BOW }, ['another of its own off', 'a ready one off', 'another order']],
    [{ as: 'dance' }, ['the dance off', 'one more dance']], [{ of: DANCE }, ['one more dance']],
  ];
  const wrong = [];
  let i = HOSTS.indexOf(kind);
  for (const [what, all] of ROWS) for (const click of all) for (const when of ['before it’s used', 'and it’s used once more', 'a day later']) {
    if (when === 'and it’s used once more' && /^(none|now and then)/.test(click)) continue;       // (that switches off this one itself)
    if (!EVERY && i++ % 5) continue;
    const ends = [];
    for (const isBefore of [true, false]) {
      const { w, one } = await make(), two = await w.open();
      if (isBefore) await clicks[click](two, w);
      w.next = 200;
      let it = await animate(one, { ...what, w });
      await it.keeps();
      if (when === 'and it’s used once more') assert.equal((await it.uses()).became, 'kept');
      if (!isBefore) { w.next = 100; await clicks[click](two, w); }
      if (when === 'a day later') it = await animate(await w.restart(), { of: it.id, w });
      const { n } = it, answer = await it.uses(), after = sourceOf(w), called = id => { const play = playIn(after, id); return play ? starIn({ play, colors: after.colors }) : id; };
      if (!isBefore && answer.became !== 'kept') { wrong.push(`${what.as ?? short(what.of)}, ${click}, ${when}: ${answer.text ?? answer.refused?.text}`); continue; }
      assert.equal(answer.became, 'kept');
      ends.push({ it: called(it.id), lists: ['idle', 'dance'].map(as => { const list = choices(after, as); return list && list.map(called).filter(one => when !== 'and it’s used once more' || one !== n); }), all: after.plays.map(({ id, name, as }) => [called(id), name, as]).toSorted(([a], [b]) => a - b), isOn: isOn(after, playIn(after, it.id)) });
    }
    if (ends.length === 2) assert.deepEqual(ends[1], ends[0], `${what.as ?? short(what.of)}, ${click}, ${when}`);
  }
  assert.deepEqual(wrong, []);
});

both('Use switches this one on in place even after its switch changed', async make => {
  for (const [of, on] of [[HOP, false], [BOW, true], [DANCE, false]]) for (const isUsed of [false, true]) {
    if (isUsed && on) continue;                                 // (it's on once it was used)
    const { w, one } = await make(), two = await w.open(), it = await animate(one, { of, w });
    await it.keeps();
    if (isUsed) { assert.equal((await it.uses()).became, 'kept'); await it.keeps(); }
    ok(await until(two.animations.turn(ID, of, on, listIn(two))));
    const before = sourceOf(w), answer = await it.uses(), after = sourceOf(w);
    assert.equal(answer.became, 'kept', `${short(of)}, ${isUsed}`);
    const mine = playIn(after, of);
    assert.deepEqual([answer.id, after.plays.length, isOn(after, mine)], [of, before.plays.length, true]);
    assert.equal(starIn({ play: mine, colors: after.colors }), it.n);
    looksTheSame(before, after, [of]);
  }
});

both('The same animation in two windows, and its drawing in a third: every last state is there', async make => {
  const { w, one } = await make(), two = await w.open(), [a, b, body] = [await animate(one, { of: HOP, w }), await animate(two, { of: HOP, w }), await draw(await w.open(), { w })];
  for (const it of [a, b, body, a, b]) await it.keeps();
  await a.uses(); await body.uses(); await b.uses();
  const places = await placesOf(w), after = sourceOf(w);
  for (const { n } of [a, b, body]) assert.deepEqual(places.get(n), ['companion']);
  assert.deepEqual([after.plays.length, a.id === b.id, hatIn(after)], [6, false, body.n]);
});

both('The companion got another color, and another hat, since the pictures were painted: a picture shows the color it had, or that of what it is there', async make => {
  for (const how of ['before the last step', 'after it']) {
    const { w, one } = await make(), begun = sourceOf(w), it = await animate(one, { of: HOP, w }), fresh = await animate(one, { as: 'attack', w }), body = await draw(await w.open(), { w });
    await it.keeps(); await fresh.keeps();
    body.does(now => changeColor(now, letterOf(now, BELLY), '#ffa94d'));
    await body.keeps(); assert.equal((await body.uses()).became, 'kept');
    if (how === 'before the last step') { await it.keeps(); await fresh.keeps(); }
    // (The one that was there has another color by now, so what somebody made of it can also be one of its own.)
    const between = sourceOf(w), answers = [ok(await it.uses()), ok(await fresh.uses())], after = sourceOf(w);
    assert.equal(answers[1].became, 'kept');
    assert.deepEqual(changed(between, after).toSorted(), [answers[0].became === 'kept' ? '33: pictures' : 'new', 'choice: attack', 'new'].toSorted(), how);
    assert.deepEqual([bodyOf(after), repainted(begun, after, [HOP]), wornOtherwise(between, after, [HOP])], [bodyOf(between), [], []], how);
    // Its own pictures: just as they were on the screen, but for the belly.
    for (const one of [it, fresh]) {
      const { pictures } = one.screen(), now = shown(after, playIn(after, one.id)).map(({ art }) => art), body = art => { const cells = art.map(row => row.split(' ')), rows = cells.filter(row => row.some(color => color !== '.')), cols = cells[0].map((_, c) => c).filter(c => rows.some(row => row[c] !== '.')); return rows.map(row => cols.map(c => row[c]).join(' ')); };
      now.forEach((art, i) => { const [is, was] = [art, pictures[i]].map(body); assert.ok(same(is, was) || same(is, was.map(row => row.replaceAll(BELLY, '#ffa94d'))), `${how}, picture ${i}`); });
    }
  }
});

both('A companion that never was used can’t have an animation by itself, and says what to do', async make => {
  const { w, one } = await make(null);
  one.drafts.keep(ID, pebble(), NAME); await one.drafts.flush(); await settle();
  const before = [...w.drafts()];
  assert.equal(before.length, 1);
  const answer = await until(one.animations.open(ID, { as: 'walk' }));
  assert.equal(answer?.refused?.text, 'Use the companion first.');
  for (const go of [a => a.pick(ID, 'walk', null, listIn(one)), a => a.rename(ID, HOP, 'Leap', listIn(one)), a => a.remove(ID, HOP, listIn(one))]) { let given; try { given = await until(go(one.animations)); } catch (error) { given = { refused: { text: String(error) } }; } assert.ok(given?.refused); }
  assert.deepEqual([[...w.drafts()], w.made().size], [before, 0]);
});

both('An unfinished animation is discarded, and back with Undo or from the deleted ones; the companion stays as it is', async make => {
  for (const how of ['undo', 'list', 'list after a start']) for (const what of [{ of: HOP }, { as: 'sleep' }]) {
    const { w, one } = await make(), before = w.made().get(ID), it = await animate(one, { ...what, w });
    await it.keeps();
    ok(await until(one.animations.discard(ID, it.id)));
    assert.deepEqual([unfinishedAnimations(w).length, w.made().get(ID)], [0, before]);
    const window = how === 'list after a start' ? await w.restart() : one;
    assert.equal(unfinishedAnimations(w).length, 0, 'it stays away');
    if (how === 'undo') ok(await until(one.animations.undoDiscard(ID, it.id)));
    else { const row = onlyOne((await until(window.drafts.deleted())).rows); ok(await until(window.drafts.restoreDeleted(row))); }
    assert.deepEqual([unfinishedAnimations(w).map(({ number, of }) => [number, of]), w.made().get(ID)], [[[it.n, it.id]], before], how);
  }
});

// ---------- the drawing and the page ----------
both('Nothing happened on the page: “Use it” of the drawing keeps just what is on the screen', async make => {
  for (const touched of [false, true]) {
    const { w, one } = await make(), before = sourceOf(w), body = await draw(one, { w });
    if (touched) body.does(now => renamePlay(pickPlay(now, HOP, false), WALK, 'March'));
    for (let round = 0; round < 3; round++) {
      await body.keeps();
      assert.deepEqual(await body.uses(), { id: ID, became: 'kept' });
      const { skins, ...now } = sourceOf(w), { skins: were, ...screen } = body.source;
      assert.deepEqual([now, skins, unfinished(w).length], [screen, before.skins, 0]);
    }
  }
});

// Everything the page can do while a drawing is open.
const PAGE = { ...Object.fromEntries(Object.entries(PRESSES).map(([name, { go }]) => [name, async one => ok(await until(go(one.animations, listIn(one))))])),
  'a new animation': async (one, w) => { const it = await animate(one, { as: 'sleep', w }); await it.keeps(); ok(await it.uses()); },
  'other pictures': async (one, w) => { const it = await animate(one, { of: HOP, w }); await it.keeps(); ok(await it.uses()); },
  'another name for its dance': async one => { ok(await until(one.animations.rename(ID, DANCE, 'Whirl', listIn(one)))); },
  'all deleted': async one => { for (const id of [WALK, SLEEP, HOP, BOW, DANCE]) ok(await until(one.animations.remove(ID, id, listIn(one)))); } };
// The page's animations and choices, on the drawing's body.
// (isRecolored: something of the companion has another color there, and pictures go along with it: repainted.)
function joined(page, body, after, what, isRecolored = false) {
  assert.deepEqual(bodyOf(after), bodyOf(body), `${what}: it's the drawing on the screen`);
  assert.deepEqual(differences(page, after, { exact: false }).filter(one => one !== 'body' && !(isRecolored && / pictures$/.test(one))), [], `${what}: all else is the page's`);
  assert.deepEqual(repainted(page, after), [], what);
}
both('Whatever the page did while the drawing was open, “Use it” keeps it, the second and third time too, from the same open editor', async (make, kind) => {
  let n = HOSTS.indexOf(kind);
  for (const [what, does] of Object.entries(PAGE)) {
    if (!EVERY && n++ % 3) continue;
    const { w, one } = await make(), body = await draw(one, { w }), page = (EVERY ? n++ : Math.floor(n / 3)) % 2 ? one : await w.open();
    await body.keeps();
    await does(page, w);
    for (let round = 1; round < 4; round++) {
      if (round === 3) ok(await until(page.animations.pick(ID, 'sleep', RESTS, listIn(page))));
      const now = sourceOf(w);
      await body.keeps();
      const answer = await body.uses();
      assert.deepEqual([answer.became, answer.id, others(w)], ['kept', ID, []], `${what}, round ${round}: ${answer.text ?? answer.refused?.text ?? ''}`);
      joined(now, body.source, sourceOf(w), `${what}, round ${round}`);
      if (round === 1) assert.deepEqual(wornOtherwise(now, sourceOf(w)), [], what);
      assert.equal(unfinished(w).length, 0, what);
    }
  }
});

// Whatever is on the screen, whole: under an id of its own, with the skins of the one it was, and that one is as it was.
function wentApart({ w, body, answer, before, text }, what) {
  assert.equal(answer.became, 'as-new', `${what}: ${answer.refused?.text ?? 'it was joined, or written over'}`);
  says(answer, `${what}: the answer says why`);
  assert.ok(answer.id !== ID && w.made().has(answer.id), what);
  const { skins, ...now } = sourceOf(w, answer.id), { skins: were, ...screen } = body.source;
  assert.deepEqual(now, screen, `${what}: it has all that was on the screen, and nothing else`);
  assert.deepEqual([sourceOf(w), w.made().get(ID)], [before, text], `${what}: the companion is as it was`);
}
const TOUCHES = {
  'one off': now => pickPlay(now, HOP, false), 'another name': now => renamePlay(now, WALK, 'March'), 'one gone': now => removePlay(now, BOW), 'a ready way to sleep': now => pickMove(now, 'sleep', RESTS), 'nothing now and then': now => pickMove(now, 'idle', []),
};
const pageDoes = async (window, w, name = 'one of its own on') => { await PAGE[name](window, w); await settle(); };

both('An animation or a choice was changed in the drawing itself, and then something on the page: the drawing goes on as a companion of its own, whole', async (make, kind) => {
  let n = HOSTS.indexOf(kind);
  for (const [what, does] of Object.entries(TOUCHES)) for (const how of ['open', 'after a start', 'undone', 'undone, and nothing else to keep']) {
    if (!EVERY && n++ % 2) continue;
    const { w, one } = await make();
    let body = await draw(one, { w }), window = one;
    const { source } = body;
    if (!how.endsWith('keep')) await body.keeps();
    body.does(does); await body.keeps();
    // (An Undo in the editor leads back to the very drawing it was opened with.)
    if (how.startsWith('undone')) { body.source = how === 'undone' ? body.source = paint(source, 'front', [[5, 1]], '#b1ffff') : source; await until((body.sends(), one.drafts.flush(), body.last)); }
    if (how === 'after a start') { window = await w.restart(); body = await draw(window, { w }); assert.equal(body.from, 'draft'); }
    await pageDoes(window, w);
    if (how !== 'after a start') await body.keeps();
    const before = sourceOf(w), text = w.made().get(ID);
    wentApart({ w, body, answer: await body.uses(), before, text }, `${what}, ${how}`);
  }
});

both('Changed in the drawing itself, and nothing on the page: it’s used as it is, and from then on the page counts again', async make => {
  for (const [what, does] of Object.entries(TOUCHES)) {
    const { w, one } = await make(), body = await draw(one, { w });
    body.does(does); await body.keeps();
    assert.deepEqual(await body.uses(), { id: ID, became: 'kept' }, what);
    const { skins, ...now } = sourceOf(w), { skins: were, ...screen } = body.source;
    assert.deepEqual(now, screen, what);
    await pageDoes(one, w, 'another name for its dance');
    await body.keeps();
    const page = sourceOf(w), answer = await body.uses();
    assert.equal(answer.became, 'kept', `${what}: ${answer.text}`);
    joined(page, body.source, sourceOf(w), what);
  }
});

both('Another body by then: the drawing goes on as a companion of its own, whole, whatever the page did', async make => {
  for (const page of [null, 'other pictures', 'one deleted that it does']) for (const how of ['open', 'after a start', 'kept before']) {
    const { w, one } = await make(), two = await w.open();
    let body = await draw(one, { w });
    const other = await draw(two, { w });
    if (how === 'kept before') await body.keeps();
    other.does(now => changeColor(now, letterOf(now, BODY), '#8ce99a'));
    await other.keeps();
    const first = await other.uses(), mine = how === 'kept before' ? other : body;      // (kept second, it's the one that goes on beside the other)
    if (how !== 'kept before') assert.equal(first.became, 'kept');
    if (page) await pageDoes(two, w, page);
    const before = sourceOf(w), text = w.made().get(ID);
    if (mine === other) { wentApart({ w, body: other, answer: { ...first, became: other.id === ID ? 'kept' : 'as-new', text: first.text ?? 'It goes on beside it.' }, before, text }, `${page}, ${how}`); continue; }
    const kept = await body.keeps();
    if (how === 'after a start') body = await draw(await w.restart(), { w, id: body.id });
    const answer = await body.uses();
    wentApart({ w, body, answer: kept.became === 'as-new' ? { ...kept, id: body.id } : answer, before, text }, `${page}, ${how}`);
  }
});

both('An unfinished drawing, a start, and the page: used after that it still has what the page did, again and again', async make => {
  const { w, one } = await make(), first = await draw(one, { w });
  await first.keeps();
  await pageDoes(one, w, 'other pictures');
  let window = await w.restart(), body = await draw(window, { w });
  assert.deepEqual([body.from, body.n], ['draft', first.n]);
  for (const does of ['one of its own off', 'a copy', 'one deleted that it does', 'nothing now and then']) {
    await pageDoes(window, w, does);
    const page = sourceOf(w);
    await body.keeps();
    assert.equal((await body.uses()).became, 'kept', does);
    joined(page, body.source, sourceOf(w), does);
    if (does === 'a copy') { window = await w.restart(); body = await draw(window, { w }); }
  }
});

both('Steps back in the open editor after “Use it”, also to before the page did something: what the page has stays', async make => {
  const { w, one } = await make(), body = await draw(one, { w }), steps = [body.source];
  for (let i = 0; i < 3; i++) { await body.keeps(); steps.push(body.source); if (i === 1) await pageDoes(one, w, 'other pictures'); assert.equal((await body.uses()).became, 'kept'); }
  await pageDoes(one, w, 'one deleted that is off');
  for (const at of [2, 1, 0, 3]) {
    const page = sourceOf(w);
    body.source = steps[at];
    body.sends(); await one.drafts.flush(); await until(body.last);
    assert.equal((await body.uses()).became, 'kept', `step ${at}`);
    joined(page, body.source, sourceOf(w), `step ${at}`);
  }
});

both('A color of the companion is another one in the drawing: the page’s pictures go along with it, and the rest of them stays', async make => {
  for (const color of [BELLY, BODY]) for (const isLater of [false, true]) {
    const { w, one } = await make(), body = await draw(one, { w });
    body.does(now => changeColor(now, letterOf(now, color), '#ffa94d'));
    await body.keeps();
    const it = await animate(one, { of: HOP, w }), fresh = await animate(one, { as: 'attack', w });
    await it.keeps(); await fresh.keeps();
    if (!isLater) { ok(await it.uses()); ok(await fresh.uses()); }
    const page = sourceOf(w);
    assert.equal((await body.uses()).became, 'kept');
    joined(page, body.source, sourceOf(w), color, true);
    if (isLater) {
      const between = sourceOf(w);
      for (const one of [it, fresh]) ok(await one.uses());
      assert.deepEqual(repainted(between, sourceOf(w), [HOP]), []);
      assert.deepEqual(bodyOf(sourceOf(w)), bodyOf(between));
      for (const { n } of [it, fresh]) assert.deepEqual((await placesOf(w)).get(n), ['companion']);
    }
  }
});

both('A drawing kept by the version before, which only knew the whole: it’s used as ever, or goes on as one of its own when the page did something', async make => {
  for (const isChanged of [false, true]) {
    const { w, one } = await make(), { source } = await draw(one, { w }), { skins, ...bare } = source, was = markOf(bare), old = paint(source, 'front', [[5, 1]], '#b10063');
    const text = writeDraft({ name: null, was, source: old });
    assert.equal(readDraft(text).source.front.art.length, old.front.art.length);
    await one.host.drafts.save(ID, text, 0); await settle();
    if (isChanged) await pageDoes(one, w);
    const later = await w.restart(), body = await draw(later, { w }), before = sourceOf(w), kept = w.made().get(ID);
    assert.deepEqual([body.from, body.n], ['draft', 0x63]);
    const answer = await body.uses();
    if (isChanged) wentApart({ w, body, answer, before, text: kept }, 'from before');
    else { assert.equal(answer.became, 'kept', answer.text); joined(before, body.source, sourceOf(w), 'from before'); }
  }
});

// ---------- both at once ----------
both('The drawing and an animation are used at the same moment, in whichever order: both are in the companion, once', async (make, kind) => {
  let i = HOSTS.indexOf(kind);
  for (const at of ['made.save', 'drafts.save', 'drafts.remove']) for (const first of ['body', 'animation']) for (const windows of [1, 2]) {
    if (first === 'animation' && at === 'drafts.remove') continue;            // (a test of its own, below)
    if (!EVERY && i++ % 2) continue;
    const { w, one } = await make(), two = windows === 1 ? one : await w.open(), body = await draw(one, { w }), it = await animate(two, { of: HOP, w }), fresh = await animate(two, { as: 'sleep', w }), before = sourceOf(w);
    await body.keeps(); await it.keeps(); await fresh.keeps();
    const [holds, then] = first === 'body' ? [one, two] : [two, one], both = { body: () => body.uses(), animation: () => Promise.all([it.uses(), fresh.uses()]) };
    let go = null;
    holds.hook = (ask, what) => (what === at && !go ? new Promise(done => { go = () => done(ask()); }) : ask());
    const one1 = both[first](); await settle();
    if (!go) { assert.deepEqual([first, at], ['body', 'drafts.save'], 'only what is kept already isn’t written once more'); await one1; continue; }
    const other = both[first === 'body' ? 'animation' : 'body'](); await settle();
    go(); then.hook ??= null;
    const answers = [await one1, await other].flat();
    holds.hook = null;
    for (const answer of answers) assert.equal(answer?.became, 'kept', `${first} first, held at ${at}, ${windows}: ${answer?.text ?? answer?.refused?.text}`);
    // (The companion has been saved again before the drawing's draft could go. So that stays until the next start, which finds nothing of its own in it.)
    if (at === 'drafts.remove') { assert.equal(w.drafts().size, 1, `${windows}`); await w.restart(); await settle(); }
    const after = sourceOf(w), places = await placesOf(w);
    for (const { n } of [body, it, fresh]) assert.deepEqual(places.get(n), ['companion'], `${first} first, held at ${at}, ${windows}`);
    assert.deepEqual(changed(before, after, { exact: false }).toSorted(), ['33: pictures', 'body', 'choice: sleep', 'new'], `${first}, ${at}, ${windows}`);
    assert.equal(w.drafts().size, 0);
    looksTheSame(before, after, [HOP]);
  }
});

// Somebody uses an animation, and in the instant before its draft goes the drawing is used, with a color that is new in it. (If this breaks: the
// companion has both, but the list says for good that the animation has unfinished changes, and “Use it” of those makes a second one, off.)
both('An animation is used, and the drawing with a new color just before that is all written: the animation isn’t unfinished any more, and is there once', async make => {
  const { w, one } = await make(), body = await draw(one, { w }), it = await animate(one, { as: 'sleep', w });
  await body.keeps(); await it.keeps();
  let go = null;
  one.hook = (ask, what) => (what === 'drafts.remove' && !go ? new Promise(done => { go = () => done(ask()); }) : ask());
  const using = it.uses(); await settle();
  assert.equal((await body.uses()).became, 'kept');
  go(); assert.equal((await using).became, 'kept');
  const later = await w.restart(), left = unfinishedAnimations(w).length;
  if (left) await (await animate(later, { of: it.id, w })).uses();
  assert.deepEqual([left, animationsIn(sourceOf(w)).filter(n => n === it.n).length], [0, 1]);
});

// Somebody has a drawing that isn't finished, uses an animation with a new color, goes on with it, uses the drawing with another new color, and
// then the animation again. Nobody else did anything. (If this breaks: the old one goes on playing, and the new one lies beside it, switched off.)
both('Only its drawing was used meanwhile, with a new color: “Use it” of an animation still changes that one', async make => {
  const wrong = [];
  for (const what of [{ of: HOP }, { as: 'sleep' }]) for (const isLeft of [false, true]) {
    const { w, one } = await make(), body = await draw(one, { w });
    let it = await animate(one, { ...what, w });
    if (isLeft) await body.keeps();
    await it.keeps(); assert.equal((await it.uses()).became, 'kept');
    if (isLeft) it = await animate(one, { of: it.id, w });
    await it.keeps();
    const before = sourceOf(w);
    if (!isLeft) await body.keeps();
    assert.equal((await body.uses()).became, 'kept');
    joined(before, body.source, sourceOf(w), 'the page’s are as they were');
    if (isLeft) it = await animate(one, { of: it.id, w });
    const answer = await it.uses(), after = sourceOf(w);
    assert.deepEqual((await placesOf(w)).get(it.n), ['companion']);
    if (answer.became !== 'kept' || after.plays.length !== before.plays.length) wrong.push(`${what.as ?? 'one that was there'}${isLeft ? ', left and opened again' : ''}: ${answer.text}`);
  }
  assert.deepEqual(wrong, []);
});

// What somebody works on gets another id while its editor is open: it went on as one of its own with a step or with “Use it”, or was added anew.
// (If this breaks: nothing more of it is kept, each step and each “Use it” answers “That didn’t work. Try again.”, and all of it goes with the editor.)
both('Whatever happens to an animation while its editor is open, also when it gets another id: somebody can draw on there, and that is kept and used', async (make, kind) => {
  // (wrong: is a step kept, is it unfinished then, is it used, how often is it in the companion, how often unfinished then, and is there no other new one)
  const wrong = [], used = async it => ok(await it.uses());
  const elsewhere = (does, asNew = true) => async ({ two, it, w }) => { ok(await until(does(two.animations, it, listIn(two), w))); if (asNew !== null) assert.equal((await it.uses()).became, asNew ? 'as-new' : 'kept'); };
  const WAYS = {
    'copied': elsewhere((a, it, list) => a.copy(ID, it.id, 'Two', list), null),
    'copied, and used': elsewhere((a, it, list) => a.copy(ID, it.id, 'Two', list), false),
    'deleted and put back': async ({ one, it }) => { const { undo } = ok(await until(one.animations.remove(ID, it.id, listIn(one)))); ok(await until(one.animations.restore(ID, undo))); },
    'deleted and put back twice': async ({ one, it }) => { const { undo } = ok(await until(one.animations.remove(ID, it.id, listIn(one)))); for (let i = 0; i < 2; i++) ok(await until(one.animations.restore(ID, structuredClone(undo)))); },
    'deleted, used, and put back': async ({ one, it }) => { const { undo } = ok(await until(one.animations.remove(ID, it.id, listIn(one)))); await used(it); ok(await until(one.animations.restore(ID, undo))); },
    'deleted elsewhere, and used': elsewhere((a, it, list) => a.remove(ID, it.id, list)),
    'called something else, and used': elsewhere((a, it, list) => a.rename(ID, it.id, 'Whirl', list), false),
    'another one is chosen, and it’s used': elsewhere((a, it, list) => (it.out().play.as === 'sleep' ? a.pick(ID, 'sleep', RESTS, list) : a.turn(ID, it.id, false, list)), false),
    'used elsewhere with other pictures, and here': async ({ theirs, it }) => { await theirs.keeps(); await used(theirs); assert.equal((await it.uses()).became, 'as-new'); },
    'somebody else goes on with its draft': async ({ two, it, w }) => { await (await animate(two, { of: it.id, w })).keeps(); assert.equal((await it.keeps()).became, 'as-new'); },
    'somebody else uses its draft': async ({ two, it, w }) => { const theirs = await animate(two, { of: it.id, w }); await theirs.keeps(); await used(theirs); assert.equal((await it.keeps()).became, 'as-new'); },
    'its draft is discarded elsewhere': async ({ two, it }) => { ok(await until(two.animations.discard(ID, it.id))); ok(await it.keeps()); },
    'its draft is discarded elsewhere, and it’s used': async ({ two, it }) => { ok(await until(two.animations.discard(ID, it.id))); ok(await it.uses()); },
    'discarded here, one step more, and Undo': async ({ one, it }) => { const { id } = it; ok(await until(one.animations.discard(ID, id))); ok(await it.keeps()); await until(one.animations.undoDiscard(ID, id)); },
    'the drawing goes on as a companion of its own': async ({ one, two, w }) => { const body = await draw(one, { w }), theirs = await draw(two, { w }); await theirs.keeps(); await used(theirs); await body.keeps(); await used(body); assert.equal(w.made().size, 2); },
    'the companion is deleted and brought back': async ({ one }) => { const { rev } = ok(await until(one.drafts.remove(ID))); ok(await until(one.drafts.restore(ID, rev))); },
    'the companion is deleted elsewhere, and brought back there': async ({ two }) => { const { rev } = ok(await until(two.drafts.remove(ID))); ok(await until(two.drafts.restore(ID, rev))); },
  };
  let i = HOSTS.indexOf(kind);
  for (const [name, does] of Object.entries(WAYS)) for (const what of [{ of: HOP }, { of: SLEEP }]) {
    if (!EVERY && i++ % 3) continue;
    const { w, one } = await make(), two = await w.open(), it = await animate(one, { ...what, w }), theirs = await animate(two, { ...what, w });
    await it.keeps();
    await does({ w, one, two, it, theirs });
    const found = [];
    for (let round = 1; round < 3; round++) {
      const step = await it.keeps(), places = (await placesOf(w)).get(it.n), before = sourceOf(w).plays.length, answer = await it.uses(), isIn = animationsIn(sourceOf(w)).filter(n => n === it.n).length;
      const left = unfinishedAnimations(w).filter(({ number }) => number === it.n).length, more = sourceOf(w).plays.length - before;
      found.push([step.refused?.text ?? 'kept', places?.includes('unfinished') ?? false, answer.refused?.text ?? 'used', isIn, left, round === 1 || more === 0]);
    }
    const at = found.findIndex(round => !same(round, ['kept', true, 'used', 1, 0, true]));
    if (at >= 0) wrong.push(`${name}, ${what.of === HOP ? 'now and then' : 'asleep'}, step ${at + 1} after it: ${found[at].join(', ')}`);
  }
  assert.deepEqual(wrong, []);
});

// (Then it's added under another id, and that is no “one of its own”.)
both('“Use it” of a new one was cut short, somebody deleted it, and it’s used the next day: also from there somebody can draw on', async make => {
  for (const as of ['sleep', 'idle']) {
    const { w, one } = await make(), two = await w.open(), it = await animate(one, { as, w });
    await it.keeps();
    stopAt(one, 1, 'lost'); it.use(); await settle();
    ok(await until(two.animations.remove(ID, it.id, listIn(two))));
    const later = await w.restart();
    ok(await until(later.drafts.restoreDeleted((await rowsOf(later)).find(({ isWhole }) => !isWhole).row)));
    const again = await animate(later, { of: it.id, w });
    ok(await again.uses());
    for (let round = 1; round < 3; round++) {
      assert.equal((await again.keeps()).refused?.text, undefined, `${as}, round ${round}: what is drawn after it is kept`);
      ok(await again.uses());
      assert.deepEqual([animationsIn(sourceOf(w)).filter(n => n === again.n).length, sourceOf(w).plays.length, unfinishedAnimations(w).length], [1, 6, 0], `${as}, round ${round}`);
    }
  }
});

both('A new one for the pointer is used, and the switch for that can’t be kept: it says so, stays unfinished, and pressed again there is one of it', async make => {
  const { w, one } = await make(), it = await animate(one, { as: 'pointer', w }), before = sourceOf(w);
  await it.keeps();
  one.hook = (ask, what) => { if (what === 'settings.save') throw refusal('write-failed'); return ask(); };
  const answer = await it.uses();
  says(answer);
  assert.deepEqual((await placesOf(w)).get(it.n), ['companion', 'unfinished']);
  one.hook = null;
  assert.equal((await it.uses()).became, 'kept');
  assert.deepEqual([(await placesOf(w)).get(it.n), listIn(one).pointerSwitch, choices(sourceOf(w), 'pointer')], [['companion'], true, it.id]);
  assert.deepEqual(changed(before, sourceOf(w)).toSorted(), ['choice: pointer', 'new', 'pointer']);
});

both('One click on the page while “Use it” of the drawing or of an animation is still being written: both count', async (make, kind) => {
  let n = HOSTS.indexOf(kind);
  for (const [name, { go, changes }] of Object.entries(PRESSES)) for (const what of ['body', 'animation']) {
    if (!EVERY && n++ % 2) continue;
    const { w, one } = await make(), it = what === 'body' ? await draw(one, { w }) : await animate(one, { of: DANCE, w }), before = sourceOf(w);
    await it.keeps();
    const list = listIn(one);
    let release = null;
    one.hook = (ask, asked) => (asked === 'made.save' && !release ? new Promise(done => { release = () => done(ask()); }) : ask());
    const using = it.uses(); await settle();
    const pressed = go(one.animations, list); await settle();
    release(); one.hook = null;
    const answer = await using, page = await until(pressed), after = sourceOf(w);
    assert.equal(answer.became, 'kept', name);
    assert.equal((await placesOf(w)).get(it.n)?.[0], 'companion', name);
    if (page?.refused) { assert.ok(name.startsWith('its only dance') || name.includes('order') || name === 'a copy', `${name}, during ${what}: ${page.refused.text}`); continue; }
    const mine = what === 'body' ? ['body'] : ['35: pictures', 'choice: dance'], all = changed(before, after, { exact: false });
    assert.deepEqual(all.filter(one => !mine.includes(one)).toSorted(), changes.filter(one => !mine.includes(one)).toSorted(), `${name}, during ${what}`);
  }
});

// ---------- the companion is deleted, and comes back ----------
both('Deleted with everything unfinished about it: all of it goes along, and all comes back, also after a start, and can be used', async make => {
  for (const how of ['undo', 'list', 'list after a start']) {
    const { w, one } = await make(), body = await draw(one, { w }), it = await animate(one, { of: HOP, w }), fresh = await animate(one, { as: 'sleep', w }), text = w.made().get(ID);
    for (const work of [body, it, fresh]) await work.keeps();
    const gone = ok(await until(one.drafts.remove(ID)));
    assert.deepEqual([w.made().size, w.drafts().size], [0, 0]);
    const window = how === 'list after a start' ? await w.restart() : one;
    assert.deepEqual([w.made().size, w.drafts().size], [0, 0], 'nothing is back by itself');
    if (how === 'undo') ok(await until(one.drafts.restore(ID, gone.rev)));
    else { const { rows } = await until(window.drafts.deleted()), row = rows.find(({ id, kind }) => id === ID && kind !== 'companion-animation'); assert.ok(row, 'it’s in the list'); ok(await until(window.drafts.restoreDeleted(row))); }
    const places = await placesOf(w);
    assert.equal(w.made().get(ID), text);
    for (const { n } of [body, it, fresh]) assert.ok(places.get(n)?.includes('unfinished'), `${how}: ${n} is unfinished again`);
    assert.equal(w.drafts().size, 3, how);
    const later = how === 'undo' ? one : await w.restart(), before = sourceOf(w);
    for (const { of } of unfinishedAnimations(w)) ok(await (await animate(later, { of, w })).uses());
    ok(await (await draw(later, { w })).uses());
    assert.deepEqual([changed(before, sourceOf(w), { exact: false }).toSorted(), w.drafts().size], [['33: pictures', 'body', 'choice: sleep', 'new'], 0], how);
  }
});

both('Its editor is open, or a step is just being kept, while the companion is deleted elsewhere: the step is there again once the companion is', async make => {
  for (const how of ['kept before', 'just being kept', 'colored after it']) for (const what of [{ of: HOP }, { as: 'sleep' }]) for (const isRestarted of [false, true]) {
    const { w, one } = await make(), two = await w.open(), it = await animate(one, { ...what, w });
    await it.keeps();
    const { n } = it;
    if (how === 'just being kept') { it.step(); it.sends(); }
    const gone = await until(two.drafts.remove(ID));
    if (gone.refused) { says(gone); await until(it.last); ok(await until(two.drafts.remove(ID))); }
    if (how === 'colored after it') { it.step(); it.sends(); one.drafts.flush(); }
    const answer = it.last && await until(it.last);
    await settle();
    assert.equal(w.made().has(ID), false, 'it isn’t back by itself');
    const refused = !!answer?.refused || answer?.became === 'discarded', window = isRestarted ? await w.restart() : two;
    assert.equal(w.made().has(ID), false);
    const { rows } = await until(window.drafts.deleted()), row = rows.find(({ id, kind }) => id === ID && kind !== 'companion-animation');
    ok(await until(window.drafts.restoreDeleted(row)));
    if (!isRestarted) { mock.timers.tick(6000); await settle(); }
    // (What it said it couldn't keep is on that screen only.)
    const places = await placesOf(w), found = [it.n, n].find(one => places.get(one)?.some(where => where === 'unfinished' || where === 'deleted'));
    assert.ok(found, `${how}: what was kept of it is there`);
    if (!refused) assert.equal(found, it.n, `${how}: ${answer?.became}, and the last step is there`);
    assert.equal(unfinishedAnimations(w).filter(({ number }) => number === found).length <= 1, true);
  }
});

both('The companion is deleted, or brought back, with everything unfinished about it, and that is stopped at each write: it’s all there, or comes back from the list', async (make, kind) => {
  let i = HOSTS.indexOf(kind);
  const apart = [], presses = { deleted: (one, rev) => until(one.drafts.remove(ID)), 'back with Undo': (one, rev) => until(one.drafts.restore(ID, rev)), 'back from the list': async one => until(one.drafts.restoreDeleted(await rowOf(one))) };
  const rowOf = async one => (await until(one.drafts.deleted())).rows.find(({ id, kind }) => id === ID && kind !== 'companion-animation');
  for (const [name, go] of Object.entries(presses)) for (const how of ['never', 'lost', 'refused']) for (let at = 0; ; at++) {
    if (!EVERY && at === 0 && i++ % 2) break;
    const { w, one } = await make(), body = await draw(one, { w }), all = [body, await animate(one, { of: HOP, w }), await animate(one, { as: 'sleep', w })], text = w.made().get(ID), what = `${name}, ${how} at write ${at + 1}`;
    for (const work of all) await work.keeps();
    const rev = name === 'deleted' ? null : ok(await until(one.drafts.remove(ID))).rev, asked = stopAt(one, at, how), answer = await go(one, rev); await settle();
    if (asked.length <= at) { assert.ok(at > 0, name); break; }
    if (how === 'refused') { one.hook = null; if (answer?.refused) says(answer); }
    let window = await w.restart();
    // (All of it, or nothing.)
    const isThere = w.made().has(ID);
    if (isThere) assert.equal(w.made().get(ID), text, what); else assert.equal(w.drafts().size, 0, `${what}: nothing of it is among the unfinished ones without it`);
    if (!isThere) { const row = await rowOf(window); assert.ok(row, `${what}: it’s in the list`); ok(await until(window.drafts.restoreDeleted(row))); window = await w.restart(); }
    const places = await placesOf(w);
    assert.equal(w.made().get(ID), text, what);
    for (const { n, kind } of all) assert.ok(places.get(n)?.includes('unfinished') || places.get(n)?.includes('deleted'), `${what}: ${n}, unfinished ${kind}, is gone`);
    for (const { n } of all) assert.ok((places.get(n) ?? []).filter(where => where === 'unfinished').length <= 1, `${what}: ${n} is there twice`);
    assert.equal(w.made().size, 1, what);
    if (all.some(({ n }) => !places.get(n).includes('unfinished'))) apart.push(what);
  }
  assert.deepEqual(apart, []);
});

// ---------- stopped ----------
// Each: what somebody has begun (ready), and what they press (go). All of it is done once as it should be, and that is what may come of it.
const works = async (one, w, all) => { const out = {}; for (const [name, how] of Object.entries(all)) { out[name] = how ? await animate(one, { ...how, w }) : await draw(one, { w }); await out[name].keeps(); } return out; };
const STOPS = {
  ...Object.fromEntries(Object.entries(PRESSES).map(([name, { go }]) => [name, { go: (_, one) => until(go(one.animations, listIn(one))) }])),
  'one put back': { ready: async (one, w) => ({ undo: ok(await until(one.animations.remove(ID, HOP, listIn(one)))).undo }), go: ({ undo }, one) => until(one.animations.restore(ID, undo)), mayTwice: true },
  '“Use it” of a new animation': { ready: (one, w) => works(one, w, { it: { as: 'sleep' }, body: null }), go: ({ it }) => it.uses(), uses: 'it' },
  '“Use it” of a new one that is still being kept': { ready: async (one, w) => { const its = await works(one, w, { it: { as: 'idle' } }); its.it.step(); return its; }, go: ({ it }) => it.uses(), uses: 'it' },
  '“Use it” of one that is there': { ready: (one, w) => works(one, w, { it: { of: HOP }, body: null }), go: ({ it }) => it.uses(), uses: 'it' },
  '“Use it” of one that was deleted meanwhile': { ready: async (one, w) => { const its = await works(one, w, { it: { of: HOP } }); ok(await until(one.animations.remove(ID, HOP, listIn(one)))); return its; }, go: ({ it }) => it.uses(), uses: 'it' },
  '“Use it” of one that was used elsewhere': { ready: async (one, w) => { const two = await w.open(), theirs = await animate(two, { of: HOP, w }), its = await works(one, w, { it: { of: HOP } }); await theirs.keeps(); ok(await theirs.uses()); return { ...its, theirs }; }, go: ({ it }) => it.uses(), uses: 'it' },
  'one more step in an animation': { ready: (one, w) => works(one, w, { it: { of: HOP } }), go: ({ it }) => it.keeps(), keeps: 'it' },
  'an unfinished animation discarded': { ready: (one, w) => works(one, w, { it: { of: HOP } }), go: ({ it }, one) => until(one.animations.discard(ID, it.id)), discards: 'it' },
  'and brought back': { ready: async (one, w) => { const its = await works(one, w, { it: { of: HOP } }); ok(await until(one.animations.discard(ID, its.it.id))); return its; }, go: ({ it }, one) => until(one.animations.undoDiscard(ID, it.id)) },
  '“Use it” of the drawing': { ready: (one, w) => works(one, w, { body: null, it: { of: HOP } }), go: ({ body }) => body.uses(), uses: 'body' },
  '“Use it” of the drawing after the page did something': { ready: async (one, w) => { const its = await works(one, w, { body: null }); await pageDoes(one, w, 'other pictures'); await pageDoes(one, w, 'one deleted that is off'); return its; }, go: ({ body }) => body.uses(), uses: 'body' },
  '“Use it” of the drawing with a step that isn’t kept yet': { ready: async (one, w) => { const its = await works(one, w, { body: null }); await pageDoes(one, w, 'a new animation'); its.body.step(); return its; }, go: ({ body }) => body.uses(), uses: 'body' },
  '“Use it” of a drawing that goes on as one of its own': { ready: async (one, w) => { const its = await works(one, w, { body: null }); its.body.does(TOUCHES['one off']); await its.body.keeps(); await pageDoes(one, w, 'other pictures'); return its; }, go: ({ body }) => body.uses(), uses: 'body' },
};
const newest = (w, places, n) => [...places.keys()].filter(one => w.book.get(one)?.from === n || one === n).at(-1);
const lasts = ctx => ['it', 'body', 'theirs'].flatMap(name => (ctx[name] ? [ctx[name]] : []));
// All companions there are, as one list of what is in them.
const allIn = w => [...w.made().keys()].map(id => sourceOf(w, id)), twice = list => list.filter((one, i) => list.indexOf(one) !== i);
const isAsWas = (was, now) => !changed(was, now, { exact: false }).length;
async function whole(ctx, w, what) {
  const places = await placesOf(w), stars = allIn(w).flatMap(animationsIn);
  // Each last state that was kept is there, or one that somebody made of it.
  for (const { sure, id } of lasts(ctx)) assert.ok(isKept(w, places, sure), `${what}: ${sure}, somebody's last state of ${short(id)}, is gone`);
  if (w.made().size === 1) assert.deepEqual(twice(stars.filter(n => n !== 2)), [], `${what}: nothing is there twice`);
  return places;
}
for (const how of ['never', 'lost', 'refused']) both(`Stopped at each write (${{ never: 'not done, and no answer', lost: 'done, but no answer', refused: 'refused, and pressed again' }[how]}): it’s as it was, or as it was pressed, nothing is lost and nothing there twice`, async (make, kind) => {
  let n = HOSTS.indexOf(kind) + ['never', 'lost', 'refused'].indexOf(how);
  for (const [name, { ready = async () => ({}), go, uses, keeps, mayTwice }] of Object.entries(STOPS)) {
    // Once as it should be.
    const right = await make(), its = await ready(right.one, right.w), was = sourceOf(right.w), size = right.w.made().size;
    let writes = 0;
    right.one.hook = (ask, what) => { if (/^(made|drafts)\.(save|remove|restore)$/.test(what)) writes++; return ask(); };
    await go(its, right.one);
    const wanted = changed(was, sourceOf(right.w), { exact: false }), more = right.w.made().size - size;
    assert.ok(writes > 0, name);
    for (let at = 0; at < writes; at++) {
      if (!EVERY && n++ % 5) continue;
      const what = `${name}, write ${at + 1} of ${writes}`, { w, one } = await make(), ctx = await ready(one, w), before = sourceOf(w);
      const asked = stopAt(one, at, how), answer = await go(ctx, one);
      await settle();
      if (asked.length <= at) continue;
      if (how !== 'refused') {
        const window = await w.restart(), now = sourceOf(w), found = changed(before, now, { exact: false }), places = await whole(ctx, w, what);
        assert.ok(!found.length || same(found.toSorted(), wanted.toSorted()), `${what}: ${found}`);
        // What is in the companion now isn't unfinished any more, and what isn't can be used now.
        if (uses) {
          // (A drawing that is a companion of its own already can be unfinished as well. That is said in maker/README.md.)
          const { kind: of, sure } = ctx[uses], last = newest(w, places, sure), isIn = places.get(last)?.includes('companion'), left = places.get(last)?.includes('unfinished');
          assert.ok(!(isIn && left) || more, `${what}: it's used, and unfinished as well`);
          if (isIn && left) continue;
          if (left) {
            const id = of === 'body' ? ID : unfinishedAnimations(w).find(({ number }) => number === last).of, work = of === 'body' ? await draw(window, { w }) : await animate(window, { of: id, w });
            assert.equal(work.n, last, what);
            ok(await work.uses());
          }
          if (isIn || left) {
            assert.deepEqual([changed(before, sourceOf(w), { exact: false }).toSorted(), w.made().size - 1], [wanted.toSorted(), more], `${what}: pressed again`);
            await whole(ctx, w, `${what}, pressed again`);
          }
        }
        // Nothing comes back or goes with one more start.
        const texts = [...w.made(), ...w.drafts()].map(([, text]) => text).toSorted();
        await w.restart();
        assert.deepEqual([...w.made(), ...w.drafts()].map(([, text]) => text).toSorted(), texts, `${what}: another start changes nothing`);
      } else {
        one.hook = null;
        await whole(ctx, w, what);
        const now = sourceOf(w), found = changed(before, now, { exact: false });
        assert.ok(!found.length || same(found.toSorted(), wanted.toSorted()), `${what}: ${found}`);
        if (answer?.refused || answer?.became === 'refused') {
          says(answer.refused ? answer : { text: answer.text });
          if (!mayTwice || !found.length) { const again = await go(ctx, one); assert.equal(again?.refused?.text, undefined, `${what}: pressed again`); }
        }
        mock.timers.tick(6000); await settle(); mock.timers.tick(6000); await settle();
        assert.deepEqual([changed(before, sourceOf(w), { exact: false }).toSorted(), w.made().size - 1], [wanted.toSorted(), more], `${what}: pressed again`);
        await whole(ctx, w, `${what}, pressed again`);
      }
    }
  }
});

// “Use it” had got as far as the companion, or not even that, when the app was gone. By itself nothing more happens then, and the next press is
// one for the companion as it is by now.
both('“Use it” was cut short, something else happened, and it’s pressed again the next day: judged by what is there now', async (make, kind) => {
  let i = HOSTS.indexOf(kind);
  const elsewhere = {
    nothing: async () => {}, 'another one is chosen': async (one, id, as) => ok(await until(as === 'idle' ? one.animations.turn(ID, id, false, listIn(one)) : one.animations.pick(ID, as, null, listIn(one)))),
    deleted: async (one, id) => ok(await until(one.animations.remove(ID, id, listIn(one)))), 'called something else': async (one, id) => ok(await until(one.animations.rename(ID, id, 'Whirl', listIn(one)))),
  };
  for (const stop of ['written', 'before intent', 'before companion']) for (const what of [{ as: 'sleep' }, { as: 'idle' }, { of: HOP }, { of: WALK }]) for (const [name, does] of Object.entries(elsewhere)) {
    const isWritten = stop === 'written';
    if (what.as && !isWritten && name !== 'nothing') continue;                    // (there is nothing yet to do that with)
    if (!EVERY && i++ % 3) continue;
    const { w, one } = await make(), two = await w.open(), it = await animate(one, { ...what, w });
    await it.keeps();
    stopAt(one, stop === 'before intent' ? 0 : 1, isWritten ? 'lost' : 'never');               // (the draft with what was asked, the companion, and the draft goes)
    it.use(); await settle();
    const { id } = it, as = it.out().play.as, landed = playIn(sourceOf(w), id) !== null && starIn({ play: playIn(sourceOf(w), id), colors: sourceOf(w).colors }) === it.n;
    assert.equal(landed, isWritten);
    const text = `${what.as ?? short(id)}, ${stop}, ${name}`;
    await does(two, id, as);
    const later = await w.restart();
    if (name === 'deleted') ok(await until(later.drafts.restoreDeleted((await rowsOf(later)).find(({ isWhole }) => !isWhole).row)));   // (what was unfinished went along)
    const before = sourceOf(w), left = unfinishedAnimations(w);
    // (Its draft goes at the start when the companion has just that, chosen and all.)
    if (!left.length) { assert.deepEqual([isWritten, name], [true, 'nothing'], text); assert.ok(isOn(before, playIn(before, id)), text); continue; }
    assert.equal(!!left[0].source.pending, stop !== 'before intent', text);
    const again = await animate(later, { of: left[0].of, w });
    assert.equal(again.n, it.n, text);
    const answer = ok(await again.uses()), after = sourceOf(w);
    // Before even the intent was kept, the next press is the first one.
    const first = stop === 'before intent';
    const all = after.plays.filter(play => starIn({ play, colors: after.colors }) === it.n && (first || play.name !== 'Whirl'));
    const isAnother = (what.of && name === 'deleted') || (!first && (name === 'called something else' || (!isWritten && name === 'another one is chosen')));
    if (first && name === 'called something else') assert.equal(playIn(after, id).name, 'Whirl', text);
    assert.equal(all.length, 1, `${text}: there is one of it`);
    assert.equal(isOn(after, all[0]), !isAnother, `${text}: ${answer.became}`);
    assert.equal(answer.became, isAnother ? 'as-new' : 'kept', text);
    if (isAnother) says(answer);
    if (name === 'deleted') assert.notEqual(all[0].id, id, `${text}: the deleted one stays deleted`);
    looksTheSame(before, after, [id, all[0].id]);
    assert.equal(w.drafts().size, 0, text);
  }
});
