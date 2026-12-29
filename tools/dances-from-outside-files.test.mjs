// What a file can say of a dance, and what becomes of one that says something else: the file of an animation, of a companion somebody drew and
// of a draft, and the design in it. Written from what is promised, without looking at how it works. Files are read as they come from a
// disk: as a text.
//   node --test tools/dances-from-outside-files.test.mjs
//   DANCE_FILES=5000 node --test tools/dances-from-outside-files.test.mjs        so many by chance of each kind (else 400)
import { answerOf, byChance, COMPANION, idFor, made, opens, people, read, roundOf, saved } from './lib/dances-outside.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import test from 'node:test';
import { inspect, isDeepStrictEqual } from 'node:util';
import { cleanDesign } from '../engine/design-check.js';
import { readDraft, readKept, writeDraft } from '../engine/made-file.js';
import { cleanSource } from '../engine/made-source.js';
import { cleanAnimation, cleanPlay, writeAnimation } from '../engine/own-file.js';
import { isSwitched, LONGEST, MOMENTS, PICKED, SWITCHED } from '../engine/play-moments.js';
import { keepPlay } from '../maker/source.js';

const MANY = Number(process.env.DANCE_FILES ?? process.argv[2]) || 400, ID = idFor(7);
const COLORS = { A: '#123456', B: '#ff8800' }, copy = value => structuredClone(value), again = value => JSON.parse(JSON.stringify(value));
const dance = (times = [200, 300], more = {}) => ({ id: ID, name: 'Sway', as: 'dance', view: 'front', pictures: times.map((ms, i) => ({ art: ['AB', i % 2 ? 'B.' : '.A'], ms })), ...more });
const fileWith = play => ({ format: 'companion-animation', version: 1, for: 'bit', colors: { ...COLORS }, follows: { A: 'A' }, on: { view: play?.view === 'side' ? 'side' : 'front', palette: { A: '#123456' }, art: ['AA', 'AA'] }, play });
const readPlay = play => cleanPlay(again(play), COLORS);
const bad = (list, says) => assert.equal(list.length, 0, `${says} (${list.length}): ${list.slice(0, 8).join(' | ')}`);

test('There are twelve moments, eight that are picked and four that are switched, and nothing else is one.', () => {
  assert.deepEqual([[...PICKED], [...SWITCHED], [...MOMENTS]], [['walk', 'fly', 'sleep', 'attack', 'hop', 'pointer', 'win', 'lose'], ['idle', 'dance', 'travel', 'fight'], ['walk', 'fly', 'sleep', 'attack', 'hop', 'pointer', 'win', 'lose', 'idle', 'dance', 'travel', 'fight']]);
  assert.deepEqual(MOMENTS.map(as => isSwitched(as)), [...Array(8).fill(false), true, true, true, true]);
  for (const as of ['Dance', 'dances', 'dance ', '', 'constructor', '__proto__', 'length', '0', 0, 1, null, undefined, ['dance'], {}]) assert.equal(isSwitched(as), false, inspect(as));
  assert.deepEqual({ ...LONGEST }, { idle: 20000, attack: 10000, dance: 8000, hop: 4000, travel: 8000, pointer: 8000, win: 5000, lose: 5000, fight: 4000 });
});

test('Any whole dance comes back as it was, also out of a file, and a round of 8000 ms is one while 8001 isn\'t.', () => {
  const wrong = [], seen = { whole: 0, long: 0, edge: 0, over: 0 };
  for (let n = 0; n < MANY; n++) {
    const { whole, one, chance } = byChance(`rounds ${n}`), count = whole(1, 24), back = chance(0.5), times = Array.from({ length: count }, () => one([80, 80, whole(80, 400), whole(80, 5000)]));
    // (Many of them right at the edge: the first picture takes what is missing.)
    const wanted = 8000 + one([-1, 0, 0, 1, 1, 2]), first = wanted - roundOf([0, ...times.slice(1)], back);
    if (chance(0.8) && first >= 80 && first <= 5000) times[0] = first;
    const round = roundOf(times, back), play = dance(times, { view: one(['front', 'side']), ...(back && { back: true }) }), got = readPlay(play), kept = readKept(JSON.stringify(fileWith(play))), says = `${count} pictures, ${round} ms${back ? ', there and back' : ''}`;
    if (round === 8000) seen.edge++;
    if (round === 8001) seen.over++;
    if (round <= 8000) {
      seen.whole++;
      if (!isDeepStrictEqual(got, { play, left: false })) wrong.push(`${says}: ${inspect(got, { depth: 1 })}`);
      if (kept.problem || kept.locked || !isDeepStrictEqual(kept.play, play)) wrong.push(`${says}: its file is ${kept.problem ?? (kept.locked ? 'locked' : 'another one')}`);
    } else {
      seen.long++;
      if (got !== null) wrong.push(`${says}: is one`);
      if (kept.problem !== 'refused') wrong.push(`${says}: its file is ${kept.problem ?? 'one'}`);
    }
  }
  bad(wrong, 'rounds');
  assert.ok(seen.whole > MANY / 5 && seen.long > MANY / 10 && seen.edge > MANY / 40 && seen.over > MANY / 40, JSON.stringify(seen));
});

test('The smallest and the largest dance: one picture of 80 ms, twenty-four of 48 by 48, and one picture of 5000 ms.', () => {
  const large = Array(48).fill('AB'.repeat(24));
  for (const play of [dance([80]), dance([5000]), dance([3000, 5000]), dance([80], { back: true }), dance([80, 80], { back: true }), dance(Array(24).fill(80), { back: true }), dance([], { pictures: Array.from({ length: 24 }, () => ({ art: large, ms: 333 })) })]) assert.deepEqual(readPlay(play), { play, left: false });
  for (const [about, play] of [['no picture', dance([])], ['25 pictures', dance(Array(25).fill(80))], ['79 ms', dance([79])], ['5001 ms', dance([5001])], ['half a millisecond', dance([200.5])], ['two pictures of 5000 ms', dance([5000, 5000])],
    ['three of 2001 there and back', dance([2001, 2000, 2000], { back: true })]]) assert.equal(readPlay(play), null, about);
  assert.deepEqual(readPlay(dance([2000, 2000, 2000], { back: true })).left, false);
});

test('Numbers as texts, a moment in other letters and pictures that are something else are no dance.', () => {
  const wrong = [], refuse = (about, play) => { if (cleanPlay(play, COLORS) !== null) wrong.push(about); if (readKept(JSON.stringify(fileWith(play))).problem !== 'refused') wrong.push(`${about}, as a file`); };
  for (const as of ['Dance', 'DANCE', 'dance ', ' dance', 'dances', 'd\u0430nce', 'dance\u200b', 'dance.bounce', '', 'party', 'bounce', null, 5, true, ['dance'], { dance: true }, ['dance', 'idle']]) refuse(`the moment ${inspect(as)}`, dance(undefined, { as }));
  for (const ms of ['200', '2e2', [200], null, true, {}, -200, 0, 1e400, '__proto__']) refuse(`${inspect(ms)} ms`, dance(undefined, { pictures: [{ art: ['AB'], ms }] }));
  for (const pictures of [null, {}, 'pictures', { 0: { art: ['A'], ms: 200 }, length: 1 }, [null], [[]], [{ art: ['A'], ms: 200 }, null], [{ art: 'A', ms: 200 }], [{ art: [], ms: 200 }], [{ art: ['A', 'AB'], ms: 200 }], [{ art: ['C'], ms: 200 }], [{ art: ['A'], ms: 200 }, { art: ['AA'], ms: 200 }], [{ art: ['A'.repeat(49)], ms: 200 }]]) refuse(`the pictures ${inspect(pictures, { depth: 3 })}`, dance(undefined, { pictures }));
  for (const id of ['bounce', 'dance.bounce', 'my-1', `${ID}0`, ID.toUpperCase(), '__proto__', null, 7]) refuse(`the id ${inspect(id)}`, dance(undefined, { id }));
  for (const view of ['left', 'back', null, 1]) refuse(`the view ${inspect(view)}`, dance(undefined, { view }));
  bad(wrong, 'is a dance');
});

const ODD = [1, 2, 0, -1, 8.5, '1', null, true, false, {}, [], [1], { stride: 4 }];
test('What belongs to another moment or to nobody is left out of a dance, and locks its file; the dance itself is all there.', () => {
  const wrong = [], play = dance();
  for (const field of ['stride', 'times', 'hit', 'beats', 'tempo', 'sound', 'constructor', '__proto__', 'toString']) for (const value of ODD) {
    const more = copy(play);
    Object.defineProperty(more, field, { value, enumerable: true, configurable: true, writable: true });
    const about = `${field}: ${inspect(value)}`, got = cleanPlay(JSON.parse(JSON.stringify(more)), COLORS), kept = readKept(JSON.stringify(fileWith(more)));
    if (!got || !isDeepStrictEqual(got.play, play) || got.left !== true || Object.keys(got.play).length !== 5) wrong.push(`${about}: ${inspect(got, { depth: 1 })}`);
    if (kept.problem || !kept.locked || !isDeepStrictEqual(kept.play, play)) wrong.push(`${about}: its file is ${kept.problem ?? (kept.locked ? 'another one' : 'not locked')}`);
  }
  bad(wrong, 'left out');
  assert.equal({}.stride, undefined);
});

test('An animation for now and then that is only called a dance now has lost nothing but how often it plays, and the other way round it needs that.', () => {
  const { as, ...rest } = dance(), idle = { ...rest, as: 'idle', times: 2 };
  assert.deepEqual(readPlay(idle), { play: idle, left: false });
  assert.deepEqual(readPlay({ ...idle, as: 'dance' }), { play: dance(), left: true });
  assert.equal(readPlay({ ...rest, as: 'idle' }), null);
  assert.equal(readPlay({ ...rest, as: 'walk' }), null);
  assert.equal(as, 'dance');
});

test('A dance can be called whatever somebody calls it, also like a ready one or like a part of every object.', () => {
  for (const name of ['bounce', 'Bounce', 'dance.bounce', 'dance', 'idle', `bit.${ID}`, ID, '__proto__', 'constructor', 'toString', 'null', '0', 'Été 東京 👩‍🎨']) {
    const play = dance(undefined, { name }), text = writeAnimation(fileWith(play)), kept = readKept(text);
    assert.deepEqual([kept.problem, !!kept.locked, kept.play], [undefined, false, play], name);
    assert.equal(writeAnimation(kept), text, name);
    assert.deepEqual([JSON.parse(text).version, Object.keys(JSON.parse(text).play).sort()], [1, ['as', 'id', 'name', 'pictures', 'view']]);
  }
});

test('Thousands of pictures, very long rows and very deep things are answered at once, and nothing throws.', () => {
  const text = play => JSON.stringify(fileWith(play)), deep = `${'['.repeat(40_000)}${']'.repeat(40_000)}`, started = process.cpuUsage();
  for (const [about, given] of [['20,000 pictures', text(dance(Array(20_000).fill(80), { pictures: Array(20_000).fill(0) }))], ['4,000 whole ones', text(dance(Array(4000).fill(80)))], ['a row of 200,000', text(dance([], { pictures: [{ art: ['A'.repeat(200_000)], ms: 200 }] }))],
    ['100,000 rows', text(dance([], { pictures: [{ art: Array(60_000).fill('A'), ms: 200 }] }))], ['a name of 200,000', text(dance([], { name: 'x'.repeat(200_000) }))]]) {
    let got;
    assert.doesNotThrow(() => { got = readKept(given); }, about);
    assert.ok(got.problem, about);
  }
  const kept = readKept(text(dance()).replace('"as":"dance"', `"as":"dance","more":${deep}`));
  assert.deepEqual([kept.problem, kept.locked, kept.play], [undefined, true, dance()]);
  assert.equal(cleanPlay(dance([], { pictures: Array(500_000).fill({ art: ['A'], ms: 80 }) }), COLORS), null);
  const { user, system } = process.cpuUsage(started);
  assert.ok((user + system) / 1000 < 3000, `${(user + system) / 1000} ms`);
});

// ---------- in a design ----------
const LETTERS = ['K', 'A', 'B'], sheet = ch => Array(8).fill(ch.repeat(8));
const paper = () => ({ name: 'Paper', body: { kind: 'art', art: sheet('K'), palette: { K: '#657483', A: '#345672', B: '#456783' }, eyes: { style: 'none', at: [] }, legs: { cols: [1, 5], length: 2, color: '#543221' } }, moves: { walk: 'scoot', idle: ['peekaboo'] } });
const FIELD = { walk: { stride: 8 }, idle: { times: 1 }, attack: { hit: 0 } };
function withPlay(design, as, n, { times = as === 'walk' ? [100, 100] : [100], ...more } = {}) {
  const id = idFor(100 + n), steps = times.map((ms, i) => [`${id}-${i}`, ms]);
  design.body.variants ??= {};
  for (const [i, [look]] of steps.entries()) design.body.variants[look] = { art: sheet(LETTERS[(n + i) % 3]), arms: false, legs: [], hanging: false };
  const play = { id, label: `Play ${n}`, as, view: 'front', ...FIELD[as], steps, ...more };
  (design.plays ??= []).push(play);
  return play;
}
const looksOf = design => Object.keys(design.body.variants ?? {}).filter(name => name.startsWith('my-')).sort();
const ofPlays = plays => [...new Set(plays.flatMap(({ steps }) => steps.map(([look]) => look)))].sort();

test('A design keeps twelve dances, twelve for now and then and sixteen in all: whole ones, in their order, with just their pictures, and a word about the others.', () => {
  const wrong = [], seen = { all: 0, some: 0 };
  for (let n = 0; n < Math.max(60, MANY / 4); n++) {
    const { whole, one, chance } = byChance(`designs ${n}`), design = paper(), singles = ['walk', 'sleep', 'attack'].filter(() => chance(0.4)), plays = [];
    const all = [...singles, ...Array(whole(0, 14)).fill('dance'), ...Array(chance(0.5) ? whole(0, 14) : 0).fill('idle')].sort(() => whole(0, 1) - 0.5);
    for (const [i, as] of all.entries()) plays.push(withPlay(design, as, i, { times: Array(as === 'walk' ? 2 : 1).fill(one([80, 100, 999])) }));
    const before = copy(design), { design: got, notes } = cleanDesign(design, { made: true }), kept = got.plays ?? [], count = as => kept.filter(play => play.as === as).length, says = `${n}: ${all.join(' ')}`;
    if (!isDeepStrictEqual(design, before)) wrong.push(`${says}: what was given is another one now`);
    // (What was among the first sixteen and has room at its moment is there in any case.)
    const taken = {}, sure = plays.slice(0, 16).filter(({ as }) => (taken[as] = (taken[as] ?? 0) + 1) <= 12), fits = sure.length === plays.length;
    seen[fits ? 'all' : 'some']++;
    if (sure.some(play => !kept.some(other => isDeepStrictEqual(other, play)))) wrong.push(`${says}: one is gone or changed`);
    if (kept.some(play => !plays.some(other => isDeepStrictEqual(other, play))) || !isDeepStrictEqual(kept.map(({ id }) => id), plays.filter(play => kept.some(({ id }) => id === play.id)).map(({ id }) => id))) wrong.push(`${says}: other ones, or in another order`);
    if (count('dance') > 12 || count('idle') > 12 || kept.length > 16) wrong.push(`${says}: ${count('dance')} dances, ${kept.length} in all`);
    if (!isDeepStrictEqual(looksOf(got), ofPlays(kept))) wrong.push(`${says}: pictures of others, or not all`);
    if (fits !== !notes.length) wrong.push(`${says}: ${notes.length} notes`);
    const twice = cleanDesign(got, { made: true });
    if (!isDeepStrictEqual(twice.design, got) || twice.notes.length) wrong.push(`${says}: checked once more it is another one`);
  }
  bad(wrong, 'designs');
  assert.ok(seen.all > 15 && seen.some > 15, JSON.stringify(seen));
});

test('In a design a dance of 8001 ms goes, one of 8000 stays, and what isn\'t its own is dropped with a word about it.', () => {
  for (const [times, back] of [[[4000, 4000]], [[2000, 3000, 80, 2920]], [[2000, 2000, 2000], true], [[80, 3960], true]]) for (const more of [0, 1]) {
    const design = paper(), play = withPlay(design, 'dance', 1, { times: times.with(0, times[0] + 8000 - roundOf(times, back) + more), ...(back && { back }) }), first = play.steps[0][1], { design: got, notes } = cleanDesign(design, { made: true });
    if (first > 5000) continue;
    assert.deepEqual([got.plays ?? [], notes.length > 0], more ? [[], true] : [[play], false], `${times} ${back ? 'there and back' : ''} and ${more}`);
  }
});

test('In a design a field that isn\'t the dance\'s own is dropped, with a word about it, and the dance stays, just as with one for now and then.', () => {
  const wrong = [], stays = { idle: [], dance: [] };
  for (const as of ['idle', 'dance']) for (const [field, value] of [['times', 1], ['stride', 8], ['hit', 0], ['times', '1'], ['stride', '8'], ['hit', '0'], ['beats', 4], ['path', './knife.js'], ['notIn', ['gold']]]) {
    if (as === 'idle' && field === 'times') continue;
    const design = paper(), other = withPlay(design, 'sleep', 1), play = withPlay(design, as, 2), whole = copy(play);
    play[field] = value;
    const { design: got, notes } = cleanDesign(design, { made: true }), says = `${as} with ${field}: ${JSON.stringify(value)}`;
    assert.deepEqual([got.plays[0], notes.length], [other, 1], says);
    if (field === 'stride' || field === 'hit') stays[as].push([field, value, got.plays.length === 2, notes]);
    // (A number that is a text is no number at any moment: there the whole animation goes, with a word, and the file of such a companion is locked.)
    if (as === 'dance' && !(typeof value === 'string' && field !== 'path' && got.plays.length === 1) && !isDeepStrictEqual(got.plays, [other, whole])) wrong.push(`${says}: ${got.plays.length === 2 ? JSON.stringify(got.plays[1]) : 'the whole dance is gone'}, ${JSON.stringify(notes)}`);
  }
  bad(wrong, 'dances');
  assert.deepEqual(stays.dance, stays.idle);
});

test('A companion\'s file whose design says something wrong of a dance opens with that dance in its drawing, or it is locked.', () => {
  const [[, start]] = people, id = idFor(20), source = keepPlay(start, made(start, 'dance', { id })).source, text = saved(source);
  for (const [field, value] of [['times', 1], ['times', '1'], ['stride', '8'], ['hit', '0'], ['beats', 4], ['as', 'idle'], ['as', 'Dance'], ['id', 'bounce'], ['steps', []], ['back', 'yes']]) {
    const file = JSON.parse(text), play = file.design.plays.find(one => one.id === id);
    play[field] = value;
    const got = read(JSON.stringify(file)), says = `${field}: ${JSON.stringify(value)}`;
    assert.ok(got.locked || got.problem || isDeepStrictEqual(got.source, source), says);
    if (got.locked && got.source) assert.ok(got.source.plays.some(one => one.id === id), says);
  }
});

test('Two dances with one id, a dance with the pictures of another one and one named like a look of ours do no harm to the others.', () => {
  const design = paper(), one = withPlay(design, 'dance', 1), two = withPlay(design, 'dance', 2), other = withPlay(design, 'idle', 3);
  for (const change of [plays => { plays[1].id = one.id; }, plays => { plays[1].steps = one.steps; }, plays => { plays[1].steps = [['peekaboo', 100]]; }, plays => { plays[1].steps = [['__proto__', 100]]; }, plays => { plays[1].id = 'dance.bounce'; }]) {
    const spoiled = copy(design);
    change(spoiled.plays);
    const { design: got, notes } = cleanDesign(spoiled, { made: true });
    assert.deepEqual(got.plays, [one, other]);
    assert.ok(notes.length);
  }
  assert.deepEqual(cleanDesign(design, { made: true }).design.plays, [one, two, other]);
});

// ---------- in a companion somebody drew ----------
const [, PEBBLE] = people[0], [one, two, three, nap, now] = [11, 12, 13, 14, 15].map(idFor);
const DANCER = [[one, 'dance', 'hop'], [now, 'idle', 'hop'], [two, 'dance', 'breathe'], [nap, 'sleep', 'breathe'], [three, 'dance', 'still']].reduce((source, [id, as, way]) => {
  const { source: next, problem } = keepPlay(source, made(source, as, { id, way, name: `${as} ${way}` }));
  assert.equal(problem, null);
  return next;
}, PEBBLE);
const good = answerOf(DANCER), textWith = source => saved(source, 'Pebble', good), dancesIn = design => (design.plays ?? []).filter(({ as }) => as === 'dance').map(({ id }) => id);

test('A companion with three dances opens as it was saved, and `picks` has them in a list.', () => {
  const got = opens(DANCER, 'three dances');
  assert.deepEqual([DANCER.picks.dance, dancesIn(got.design), good.plays ?? []], [[one, two, three], [one, two, three], []]);
  const draft = writeDraft({ name: 'Pebble', was: null, source: DANCER }), opened = readDraft(draft);
  assert.deepEqual([opened.problem, !!opened.locked, opened.source, writeDraft(opened)], [undefined, false, DANCER, draft]);
});

test('A list without a dance, with fewer of them, in another order or with an id that nobody has here is a good one, and stays as it is.', () => {
  const twelve = [one, two, three, ...Array.from({ length: 9 }, (_, i) => idFor(70 + i))];
  for (const dance of [[], [two], [three, one], [idFor(77)], [one, idFor(77), two], twelve, [nap], [now, one]]) {
    const source = { ...DANCER, picks: { ...DANCER.picks, dance } }, got = opens(source, inspect(dance));
    const its = dance.filter(id => [one, two, three].includes(id));
    assert.deepEqual([got.source.picks.dance, dancesIn(got.design)], [dance, its], inspect(dance));
    assert.deepEqual((answerOf(source).plays ?? []).filter(({ id }) => its.includes(id)), []);
  }
  const { dance, ...picks } = DANCER.picks, none = { ...DANCER, picks };
  assert.deepEqual([dancesIn(opens(none, 'no list').design), dance.length], [[], 3]);
});

test('A ready dance, a text, a thirteenth and anything else in the place of that list locks the file, and all of its animations are still in what is read.', () => {
  const wrong = [], thirteen = Array.from({ length: 13 }, (_, i) => idFor(60 + i));
  for (const dance of ['bounce', 'dance.bounce', one, true, 1, null, {}, { 0: one }, { [one]: true }, ['bounce'], ['dance.bounce'], [one, 'bounce'], [one, 'peekaboo'], [''], [null], [7], [[one]], [{ id: one }], ['my-1'], [one.toUpperCase()], ['__proto__'], ['constructor'], [`bit.${one}`], thirteen, [...thirteen, one], Array(5000).fill(one)]) {
    const source = { ...DANCER, picks: { ...DANCER.picks, dance } }, about = inspect(dance, { maxArrayLength: 3 });
    for (const [what, got] of [['its file', read(textWith(source))], ['its draft', readDraft(writeDraft({ name: 'Pebble', was: null, source }))]]) {
      if (!got.locked && !got.problem) wrong.push(`${about}: ${what} isn't locked`);
      if (got.source && !isDeepStrictEqual(got.source.plays, DANCER.plays)) wrong.push(`${about}: ${what} has other animations`);
      if (got.source && !isDeepStrictEqual({ ...got.source.picks, dance: 0 }, { ...DANCER.picks, dance: 0 })) wrong.push(`${about}: ${what} has other picks besides`);
    }
    if (!isDeepStrictEqual(dancesIn(read(textWith(source)).design ?? {}), [one, two, three])) wrong.push(`${about}: what is in the design isn't shown`);
  }
  bad(wrong, 'picks');
});

test('The same dance twice in the list is never two dances: the file says so, or it is locked.', () => {
  const source = { ...DANCER, picks: { ...DANCER.picks, dance: [one, one, two] } }, got = read(textWith(source)), clean = cleanSource(source);
  assert.ok(got.locked || got.problem || isDeepStrictEqual(got.source, source));
  assert.deepEqual(dancesIn(answerOf(clean).design), [one, two]);
});

// One thing in a file is something else, by chance. Whatever is read without a word about it has to be all that the file says.
const placesIn = (value, path = []) => [path, ...(value && typeof value === 'object' ? Object.keys(value).flatMap(key => placesIn(value[key], [...path, key])) : [])];
const VALUES = [null, undefined, '', 'dance', 'idle', 'Dance', 'dance.bounce', '__proto__', -1, 0, 1, 79, 80, 5000, 8001, 1e9, 0.5, '200', true, false, [], {}, ['dance'], [one], [now], one, 'x'.repeat(3000), Array(300).fill(one)];
function spoiled(value, { one: pick, chance }, near) {
  const file = copy(value), places = placesIn(file).filter(path => path.length && near(path)), path = pick(places), last = path.at(-1), holder = path.slice(0, -1).reduce((at, key) => at[key], file), is = pick(VALUES);
  if (is === undefined) { if (Array.isArray(holder)) holder.splice(last, 1); else delete holder[last]; }
  else if (chance(0.15)) holder[pick(['times', 'stride', 'hit', 'as', 'dance', 'more', '__proto__'])] = copy(is);
  else if (Array.isArray(holder) && chance(0.3)) holder.splice(last, 0, copy(chance(0.5) ? holder[last] : is));
  else Object.defineProperty(holder, last, { value: copy(is), enumerable: true, configurable: true, writable: true });
  return { file, about: `${path.join('.')} and ${inspect(is, { maxArrayLength: 2, maxStringLength: 20 })}` };
}
test('With one thing in it changed by chance, a file of a dance is read as all that it says, or it is locked or refused; nothing throws.', () => {
  const whole = JSON.parse(writeAnimation(fileWith(dance([100, 200, 300], { back: true })))), wrong = [], seen = { read: 0, locked: 0, no: 0 };
  for (let n = 0; n < MANY; n++) {
    const { file, about } = spoiled(whole, byChance(`spoiled ${n}`), () => true), text = JSON.stringify(file);
    let got;
    try { got = readKept(text); } catch (error) { wrong.push(`${about}: throws ${error.message}`); continue; }
    if (got.problem) { seen.no++; continue; }
    const { colors, follows, on, play } = got, parts = { for: got.for, colors, follows, on, play };
    if (got.locked) { seen.locked++; if (cleanAnimation(parts)?.left !== false) wrong.push(`${about}: what is left of it isn't clean`); continue; }
    seen.read++;
    const { format, version, ...says } = JSON.parse(text);
    if (!isDeepStrictEqual(parts, says)) wrong.push(`${about}: something else is read, and nobody is told`);
    if (readKept(writeAnimation(got)).locked !== got.locked || !isDeepStrictEqual(JSON.parse(writeAnimation(got)), JSON.parse(text))) wrong.push(`${about}: written again it is another file`);
  }
  bad(wrong, 'spoiled');
  assert.ok(seen.locked > MANY / 40 && seen.no > MANY / 4, JSON.stringify(seen));
});

test('With one thing changed in what it says of its animations, a companion\'s file is read as all that it says, or it is locked or refused.', () => {
  const whole = JSON.parse(saved(DANCER)), wrong = [], seen = { read: 0, locked: 0, no: 0 };
  const near = path => (path[0] === 'source' && ['plays', 'picks', 'follows'].includes(path[1])) || (path[0] === 'design' && ['plays', 'moves'].includes(path[1]));
  for (let n = 0; n < MANY; n++) {
    const { file, about } = spoiled(whole, byChance(`companions ${n}`), near), text = JSON.stringify(file);
    let got;
    try { got = read(text); } catch (error) { wrong.push(`${about}: throws ${error.message}`); continue; }
    if (got.problem) { seen.no++; continue; }
    if (got.locked) { seen.locked++; continue; }
    seen.read++;
    const { source, design } = JSON.parse(text);
    if (!isDeepStrictEqual(got.source, source)) wrong.push(`${about}: another drawing is read, and nobody is told`);
    if (!isDeepStrictEqual({ ...got.design, id: 0 }, { ...design, id: 0 })) wrong.push(`${about}: another design is read, and nobody is told`);
    if (got.design.id !== COMPANION) wrong.push(`${about}: another id`);
  }
  bad(wrong, 'spoiled');
  assert.ok(seen.locked > MANY / 4 && seen.read > 0, JSON.stringify(seen));
});
