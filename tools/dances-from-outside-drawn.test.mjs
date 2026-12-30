// The dances of a companion somebody drew (maker/source.js, and what is built and saved of it), beside a book that is kept of everything they
// made: whatever they do, and in whatever order, each animation is still there with its name, its moment and its pictures, plays when it
// was put on, and where it can't it is said why. Written from what is promised, without looking at how it works.
//   node --test tools/dances-from-outside-drawn.test.mjs
//   node tools/dances-from-outside-drawn.test.mjs 500 1000       so many orders by chance, from that number on (else 40, from 0)
import { answerOf, byChance, COMPANION, idFor, made, noted, opened, opens, pageOf, painted, people, read, roundOf, saved, WAYS } from './lib/dances-outside.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import test from 'node:test';
import { inspect } from 'node:util';
import { cleanDesign } from '../engine/design-check.js';
import { readDraft, readMade, writeDraft } from '../engine/made-file.js';
import { cleanSource } from '../engine/made-source.js';
import { withPlays } from '../engine/plays.js';
import { openCarry } from '../maker/carry-plays.js';
import { build } from '../maker/plans/free.js';
import { addSkin, changeColor, createHistory, keepPlay, mergeColors, MOST, paint, pickMove, pickPlay, removePlay, removeSkin, renamePlay } from '../maker/source.js';
import { pretendHost, windowOn } from './lib/kept-window.mjs';
import { coloredFor } from './lib/made-skins.mjs';
import { strokesOn } from './lib/strokes.mjs';

const [, , MANY, FIRST] = process.argv, ORDERS = Number(process.env.DANCE_ORDERS ?? MANY) || 40, START = Number(process.env.DANCE_START ?? FIRST) || 0, STEPS = 45;
const isOwn = id => id.startsWith('my-'), isThe = (one, other, about) => assert.ok(one === other, `${about}: nothing changes`), [BIT] = people.map(([, source]) => source), copy = value => structuredClone(value);
const picksOf = ({ picks = {} }) => ({ ...Object.fromEntries(['walk', 'fly', 'sleep', 'attack'].map(as => [as, picks[as] && isOwn(picks[as]) ? picks[as] : null])), idle: (picks.idle ?? []).filter(isOwn), dance: [...picks.dance ?? []] });
const dancesOf = design => (design.plays ?? []).filter(({ as }) => as === 'dance').map(({ id }) => id);
// What is picked plays or is named, what isn't is neither, and the engine finds each dance by a name of the companion's own.
function playsAsPicked(source, about) {
  const { design, plays: waits = [] } = answerOf(source), picks = picksOf(source), on = new Set(Object.values(picks).flat().filter(id => source.plays?.some(play => play.id === id && [picks[play.as]].flat().includes(id))));
  const runs = (design.plays ?? []).map(({ id }) => id), waiting = waits.map(({ id }) => id);
  assert.deepEqual([...runs, ...waiting].sort(), [...on].sort(), `${about}: what is picked plays, or it is said why not`);
  for (const { id, why } of waits) assert.ok(['size', 'kind', 'empty', 'room'].includes(why), `${about}: ${id} waits, "${why}"`);
  assert.deepEqual(cleanDesign({ ...design, id: COMPANION }, { made: true }).notes, [], `${about}: the design is a good one`);
  const names = withPlays({ ...design, id: COMPANION }).moves.dance, dances = dancesOf(design);
  assert.deepEqual(names, dances.length ? dances.map(id => `${COMPANION}.${id}`) : undefined, `${about}: moves.dance`);
}
function keep(source, out, options) {
  const got = keepPlay(source, out, options);
  assert.equal(got.problem, null);
  return got.source;
}
const withDances = (source, ids, how = {}) => ids.reduce((now, id) => keep(now, made(now, 'dance', { id, name: `Dance ${Number(id.slice(3))}`, ...how })), source), many = (n, from = 20) => Array.from({ length: n }, (_, i) => idFor(from + i));

// ---------- one after the other ----------
test('A second dance joins the first, twelve are picked, the thirteenth is kept and waits, and it comes in when another one is off.', () => {
  const ids = many(16), book = new Map();
  let source = BIT;
  for (const [n, id] of ids.entries()) {
    const out = made(source, 'dance', { id, name: `Dance ${n}` }), { source: next, picked, problem } = keepPlay(source, out);
    book.set(id, noted(out));
    assert.deepEqual([problem, picked, next.picks.dance], [null, n < 12, ids.slice(0, Math.min(12, n + 1))], `dance ${n + 1}`);
    source = next;
    for (const [one, page] of book) assert.deepEqual(pageOf(source, one), page);
    playsAsPicked(source, `${n + 1} dances`);
  }
  opens(source, 'sixteen');
  const last = keepPlay(source, made(source, 'dance', { id: idFor(90) }));
  assert.deepEqual([last.problem, last.picked, last.source === source], ['most', false, true]);
  isThe(pickMove(source, 'dance', ids[13]), source, 'no room among those that are on');
  isThe(pickPlay(source, ids[13], true), source, 'none there either');
  for (const off of [removePlay(source, ids[4]), pickPlay(source, ids[4], false)]) {
    const next = pickPlay(off, ids[13], true);
    assert.deepEqual(next.picks.dance, [...ids.slice(0, 4), ...ids.slice(5, 12), ids[13]]);
    assert.ok(dancesOf(answerOf(next).design).includes(ids[13]));
    opens(next, 'another one is on');
  }
  // The other moments have nothing to do with it.
  const nap = keepPlay(removePlay(source, ids[15]), made(source, 'sleep', { id: idFor(91), way: 'breathe' }));
  assert.deepEqual([nap.problem, nap.picked, nap.source.picks.dance.length], [null, true, 12]);
});

test('Twelve dances and what it does now and then have nothing to do with each other: each has twelve places.', () => {
  const hops = Array.from({ length: 4 }, (_, i) => idFor(50 + i)), dances = many(12);
  const source = hops.reduce((now, id) => keep(now, made(now, 'idle', { id, name: 'Now' })), withDances(BIT, dances));
  assert.deepEqual([picksOf(source).dance, picksOf(source).idle], [dances, hops]);
  playsAsPicked(source, 'sixteen');
  opens(source, 'sixteen');
  const { design } = answerOf(source), order = (design.plays ?? []).map(({ as }) => as);
  assert.deepEqual(order, order.toSorted((a, b) => ['idle', 'dance'].indexOf(a) - ['idle', 'dance'].indexOf(b)), 'those for now and then first, then the dances');
});

test('Where not everything has room, dances wait before anything else does, and come in as soon as there is some.', () => {
  // (Eleven pictures each, one square different in each of them.)
  const long = (id, as, source) => {
    const out = made(source, as, { id, name: as, way: 'still' }), [{ art, ...rest }] = out.play.pictures, letters = Object.keys(out.colors), cells = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]])));
    const pictures = Array.from({ length: 11 }, (_, i) => { const [c, r] = cells[(i * 3) % cells.length], others = letters.filter(ch => ch !== art[r][c]); return { ...rest, ms: 100, art: art.with(r, art[r].slice(0, c) + others[i % others.length] + art[r].slice(c + 1)) }; });
    return { ...out, play: { ...out.play, pictures } };
  };
  let source = BIT;
  for (const [n, as] of ['dance', 'dance', 'dance', 'idle', 'idle', 'sleep', 'attack'].entries()) source = keep(source, long(idFor(30 + n), as, source));
  playsAsPicked(source, 'seven long ones');
  const { design, plays: waits } = answerOf(source), as = Object.fromEntries(source.plays.map(play => [play.id, play.as]));
  assert.ok(waits.length && waits.every(({ why }) => why === 'room'), inspect(waits));
  assert.ok(waits.some(({ id }) => as[id] === 'dance') && !waits.some(({ id }) => ['sleep', 'attack'].includes(as[id])), inspect(waits.map(({ id }) => as[id])));
  if (waits.some(({ id }) => as[id] === 'idle')) assert.deepEqual(dancesOf(design), []);
  opens(source, 'some wait');
  let next = source;
  for (const { id } of source.plays.filter(play => play.as !== 'dance')) next = removePlay(next, id);
  assert.deepEqual([dancesOf(answerOf(next).design), answerOf(next).plays ?? []], [[30, 31, 32].map(idFor), []], 'there is room now');
});

test('Taken off and put on, one alone, a list of them or none: it says what was asked, and nothing that isn\'t a dance of its own gets in.', () => {
  const [a, b, c] = many(3), hop = idFor(60), all = keep(withDances(BIT, [a, b, c]), made(BIT, 'idle', { id: hop, name: 'Hop' })), dances = source => picksOf(source).dance;
  assert.deepEqual(dances(pickMove(all, 'dance', [c, a])), [c, a]);
  assert.deepEqual(dances(pickMove(all, 'dance', [])), []);
  assert.deepEqual(dances(pickMove(all, 'dance', null)), []);
  assert.deepEqual(dances(pickMove(pickMove(all, 'dance', null), 'dance', b)), [b]);
  assert.deepEqual(dances(pickMove(pickMove(all, 'dance', [a]), 'dance', b)), [a, b], 'one joins those that are on');
  for (const off of [pickPlay(all, b, false), pickMove(all, 'dance', [a, c])]) {
    assert.deepEqual([dances(off), off.plays], [[a, c], all.plays]);
    isThe(pickPlay(off, b, false), off, 'off is off');
    assert.deepEqual(dances(pickPlay(off, b, true)), [a, c, b]);
    playsAsPicked(off, 'one is off');
    opens(off, 'one is off');
  }
  isThe(pickPlay(all, b, true), all, 'on is on');
  assert.deepEqual(dances(pickMove(all, 'dance', a)), [a, b, c]);
  for (const id of [hop, idFor(99), 'bounce', 'dance.bounce', 'peekaboo', '', '__proto__', `${COMPANION}.${a}`, 7, {}, true]) {
    isThe(pickMove(all, 'dance', id), all, inspect(id));
    const list = pickMove(all, 'dance', [a, id]);
    assert.ok(dances(list).every(one => [a, b, c].includes(one)) && dances(list).includes(a), `[a, ${inspect(id)}]: ${dances(list)}`);
    assert.deepEqual([cleanSource(list), list.plays], [list, all.plays]);
  }
  assert.deepEqual(pickMove(all, 'dance', undefined)?.plays, all.plays);
  for (const as of ['idle', 'walk', 'sleep', 'attack', 'fly']) isThe(pickMove(all, as, a), all, `a dance for ${as}`);
  isThe(pickPlay(all, idFor(99), true), all, 'one that is not there');
});

test('A dance taken out leaves nothing of itself, in whatever order they go, and the others stay as they were.', () => {
  for (const [who, start] of people) {
    const ids = many(5), { one } = byChance(`out ${who}`);
    let source = withDances(start, ids), left = [...ids];
    const pages = new Map(ids.map(id => [id, pageOf(source, id)]));
    while (left.length) {
      const id = one(left);
      left = left.filter(other => other !== id);
      source = removePlay(source, id);
      assert.deepEqual([picksOf(source).dance, (source.plays ?? []).map(play => play.id)], [left, left], who);
      for (const other of left) assert.deepEqual(pageOf(source, other), pages.get(other), who);
      playsAsPicked(source, who);
    }
    assert.deepEqual(answerOf(source).design, answerOf(start).design, `${who}: as if there had never been a dance`);
    assert.deepEqual([source.colors, source.follows, source.plays?.length ?? 0], [start.colors, start.follows, start.plays?.length ?? 0], who);
    opens(source, who);
  }
});

test('Another name for a dance is all that changes, also the name of a ready one, and nothing but blanks is none.', () => {
  const [a, b] = many(2), source = withDances(BIT, [a, b]);
  for (const name of ['Bounce', 'dance.bounce', '__proto__', 'Dance 21', '👩‍🎨 東京']) {
    const next = renamePlay(source, b, name);
    assert.deepEqual(next, { ...source, plays: source.plays.map(play => (play.id === b ? { ...play, name } : play)) });
    opens(next, name);
    assert.equal(answerOf(next).design.plays.find(({ id }) => id === b).label, name);
  }
  for (const none of ['', '  ', '\u200b']) isThe(renamePlay(source, b, none), source, inspect(none));
});

test('A hop that becomes a dance and a hop again has the same pictures all the way, is where it was, and plays at the moment it is for.', () => {
  for (const [who, start] of people) for (const way of WAYS) {
    const id = idFor(40), out = made(start, 'idle', { id, name: 'Hop', way });
    if (!out) continue;
    const hop = keep(withDances(start, [idFor(41)]), out), page = pageOf(hop, id), { times, ...play } = opened(hop, id).play;
    const dance = keep(hop, { ...opened(hop, id), play: { ...play, as: 'dance' } });
    assert.deepEqual([pageOf(dance, id), picksOf(dance)], [{ ...page, as: 'dance' }, { ...picksOf(hop), idle: [], dance: [idFor(41), id] }], `${who}, ${way}`);
    assert.deepEqual(answerOf(dance).design.moves, answerOf(withDances(start, [idFor(41)])).design.moves, `${who}: it does by itself what it did before`);
    playsAsPicked(dance, who);
    opens(dance, who);
    const back = keep(dance, { ...opened(dance, id), play: { ...opened(dance, id).play, as: 'idle', times } });
    assert.deepEqual([pageOf(back, id), picksOf(back), back.plays.map(one => one.id)], [page, picksOf(hop), hop.plays.map(one => one.id)], `${who}, ${way}`);
    assert.deepEqual([back.colors, back.follows], [hop.colors, hop.follows]);
  }
});

test('With twelve dances on, one for now and then that becomes a dance is kept, is off, and isn\'t what it does now and then any more.', () => {
  const dances = many(12), id = idFor(40), full = keep(withDances(BIT, dances), made(BIT, 'idle', { id, name: 'Hop' })), { play, ...its } = opened(full, id), { times, ...rest } = play;
  const { source, picked, problem } = keepPlay(full, { ...its, play: { ...rest, as: 'dance' } });
  assert.deepEqual([problem, picked, picksOf(source).dance, picksOf(source).idle], [null, false, dances, []]);
  assert.deepEqual(pageOf(source, id), { ...pageOf(full, id), as: 'dance' });
  playsAsPicked(source, 'thirteen');
  opens(source, 'thirteen');
  assert.ok(times >= 1, 'it had a number');
});

test('A dance with a field of another moment, with too long a round or in no colors is never taken in as it is, and what was there stays.', () => {
  const [a, b] = many(2), source = withDances(BIT, [a]), good = made(source, 'dance', { id: b, name: 'New' });
  for (const id of [a, b]) for (const [about, change] of [['times', out => { out.play.times = 2; }], ['stride', out => { out.play.stride = 8; }], ['hit', out => { out.play.hit = 0; }], ['8001 ms', out => { out.play.pictures = [4000, 4001].map(ms => ({ ...out.play.pictures[0], ms })); }], ['texts', out => { out.play.pictures[0].ms = '200'; }],
    ['no pictures', out => { out.play.pictures = []; }], ['no colors', out => { out.colors = {}; }], ['another word', out => { out.play.as = 'Dance'; }], ['a list', out => { out.play.as = ['dance']; }], ['its id', out => { out.play.id = 'bounce'; }]]) {
    const out = copy({ ...good, play: { ...good.play, id } }), before = copy(source);
    change(out);
    const got = keepPlay(source, out);
    assert.deepEqual(source, before, about);
    if (got.problem) { assert.deepEqual([got.problem, got.source === source, got.picked], ['wrong', true, false], about); continue; }
    const page = pageOf(got.source, id), whole = got.source.plays.find(play => play.id === id);
    assert.deepEqual([page.as, 'times' in whole || 'stride' in whole || 'hit' in whole, roundOf(page.ms, page.back) <= 8000], ['dance', false, true], about);
    opens(got.source, about);
  }
});

// ---------- on the disk ----------
const NAME = 'Pebble', designFor = source => answerOf(source).design;
test('A companion with dances, used, closed, opened, taken in once more beside itself: each has all of them, and changing one leaves the other.', async t => {
  const ids = many(14), source = pickPlay(withDances(BIT, ids), ids[3], false), { host, texts } = await pretendHost({}), { made: here, drafts } = await windowOn(t, host);
  assert.deepEqual([picksOf(source).dance.length, source.plays.length], [11, 14]);
  const used = await drafts.use(COMPANION, { design: designFor(source), source, name: NAME });
  assert.deepEqual([used.refused, used.id], [undefined, COMPANION]);
  const text = texts.made.get(COMPANION);
  assert.deepEqual([read(text).source, !!read(text).locked], [source, false]);
  const copied = await here.takeIn(text, { how: 'both' });
  assert.ok(!copied.refused && copied.id !== COMPANION);
  const there = readMade(texts.made.get(copied.id), { id: copied.id, source: true });
  assert.deepEqual([there.source, !!there.locked, dancesOf(there.design)], [source, false, dancesOf(designFor(source))]);
  const next = removePlay(source, ids[0]);
  assert.ok(!(await drafts.use(copied.id, { design: designFor(next), source: next, name: NAME })).refused);
  assert.equal(texts.made.get(COMPANION), text, 'the first one is as it was');
  assert.deepEqual(readMade(texts.made.get(copied.id), { id: copied.id, source: true }).source, next);
  assert.equal((await here.saveFile(COMPANION)).text, text);
  const again = await windowOn(t, host);
  assert.deepEqual([(await again.drafts.open(COMPANION)).source, (await again.drafts.open(copied.id)).source], [source, next]);
});

test('With no room on the disk a companion keeps the dances it had, the new one isn\'t lost, and it is there once there is room.', async t => {
  const [a, b] = many(2), before = withDances(BIT, [a]), after = withDances(before, [b]), old = saved(before, NAME), { host, texts } = await pretendHost({ made: { [COMPANION]: old } }), { save } = host;
  let isFull = true;
  host.save = (...its) => { if (isFull) throw Object.assign(new Error('There is no room'), { code: 'write-failed' }); return save(...its); };
  const { drafts } = await windowOn(t, host);
  assert.deepEqual((await drafts.open(COMPANION)).source, before);
  const keeping = drafts.keep(COMPANION, after, NAME);
  assert.ok((await drafts.use(COMPANION, { design: designFor(after), source: after, name: NAME })).refused);
  await drafts.flush();
  await keeping;
  assert.equal(texts.made.get(COMPANION), old);
  assert.deepEqual(readDraft(texts.drafts.get(COMPANION)).source, after);
  isFull = false;
  assert.deepEqual((await (await windowOn(t, host)).drafts.open(COMPANION)).source, after, 'it goes on with what was new');
  assert.ok(!(await drafts.use(COMPANION, { design: designFor(after), source: after, name: NAME })).refused);
  assert.deepEqual(read(texts.made.get(COMPANION)).source, after);
});

for (const [about, change] of [['has a dance its drawing hasn\'t', source => removePlay(source, idFor(21))], ['has a dance on that is off in its drawing', source => pickPlay(source, idFor(21), false)], ['has none of the dances of its drawing', null]]) {
  test(`A file by hand of a companion that ${about}: opening it writes nothing, and what somebody makes of it afterwards never drops a dance without a word.`, async t => {
    const source = withDances(BIT, [20, 21].map(idFor)), text = change ? saved(change(source), NAME, { design: designFor(source) }) : saved(source, NAME, { design: designFor(BIT) }), { host, texts, writes } = await pretendHost({ made: { [COMPANION]: text } }), { drafts } = await windowOn(t, host), opened = await drafts.open(COMPANION);
    assert.deepEqual([texts.made.get(COMPANION), writes], [text, []]);
    if (opened.refused) return;
    const next = paint(opened.source, 'front', [[2, 2]], '#ff00aa'), answer = await drafts.use(COMPANION, { design: designFor(next), source: next, name: NAME }), shown = readMade(text, { id: COMPANION, source: true }).design.plays?.map(({ id }) => id) ?? [];
    const kept = new Set([...texts.made].flatMap(([id, its]) => dancesOf(readMade(its, { id, source: true }).design)));
    for (const id of shown) assert.ok(kept.has(id) || opened.source.plays.some(play => play.id === id) || JSON.stringify([opened, answer]).includes(`Dance ${Number(id.slice(3))}`), `${id} is gone without a word`);
    for (const { id } of opened.source.plays) assert.ok(next.plays.some(play => play.id === id));
    if (answer.became === 'as-new') assert.equal(texts.made.get(COMPANION), text, 'the first one is as it was');
  });
}

// ---------- colors ----------
test('What is colored on the companion later goes into a dance just as into the same thing for now and then.', () => {
  let asked = 0, went = 0;
  for (const [who, start] of people) for (const way of WAYS) {
    const id = idFor(40), out = made(start, 'idle', { id, name: 'Hop', way, squares: 0 });
    if (!out) continue;
    const { times, ...play } = out.play, idle = keep(start, out), dance = keep(start, { ...out, play: { ...play, as: 'dance' } });
    const [one, other] = [idle, dance].map(source => openCarry(source, { build })), look = (carry, after) => { for (let n = 0; n < 20000; n++) { const answer = carry.look(after, 50); if (answer !== undefined) return answer; } throw new Error('no end'); };
    const [forIdle, forDance] = [idle, dance].map(source => Object.entries(strokesOn(source, 'front')));
    for (const [i, [word, after]] of forIdle.slice(0, 5).entries()) {
      const got = look(one, after), its = look(other, forDance[i][1]), about = `${who}, ${way}, ${word}`;
      asked++;
      assert.deepEqual([its.none, !!its.source], [got.none, !!got.source], about);
      if (!got.source) continue;
      went++;
      assert.deepEqual(pageOf(its.source, id), { ...pageOf(got.source, id), as: 'dance' }, about);
      assert.deepEqual(picksOf(its.source).dance, [id]);
      opens(its.source, about);
    }
  }
  assert.ok(asked > 40 && went > 20, `${went} of ${asked}`);
});

// ---------- any order ----------
const NAMES = ['Sway', 'Bounce', 'dance.bounce', 'Été', '__proto__', 'Hop hop', '東京'];
function anyOrder(seed) {
  const by = byChance(`dances ${seed}`), { whole, one, chance, color } = by, [who, start] = people[seed % people.length], floats = who === 'jellyfish', trail = [who];
  let now = { source: start, book: new Map(), picks: picksOf(start) }, ids = 100;
  // (Every fourth one has 9 to 15 dances when it begins: near to where no more are on, and no more are kept.)
  for (let n = seed % 4 === 3 ? 9 + (seed >> 2) % 7 : 0; n > 0; n--) { const out = made(now.source, 'dance', { id: idFor(ids++) }); now = { source: keep(now.source, out), book: new Map(now.book).set(out.play.id, noted(out)), picks: { ...now.picks, dance: [...now.picks.dance, ...(now.picks.dance.length < 12 ? [out.play.id] : [])] } }; }
  const history = createHistory(now.source), past = [], ahead = [], did = {};
  const usual = answerOf(start).design.moves.idle.length;
  const isFull = ({ source, picks }, as) => (as === 'dance' ? picks.dance.length >= 12 : as === 'idle' && (source.picks.idle?.length ?? usual) >= MOST.idle);
  const without = (picks, id) => Object.fromEntries(Object.entries(picks).map(([as, its]) => [as, Array.isArray(its) ? its.filter(other => other !== id) : its === id ? null : its]));
  const joined = (state, as, id) => { if (as !== 'dance' && as !== 'idle') return { ...state.picks, [as]: id }; return isFull(state, as) || state.picks[as].includes(id) ? state.picks : { ...state.picks, [as]: [...state.picks[as], id] }; };
  const isOn = ({ picks }, id, as) => (Array.isArray(picks[as]) ? picks[as].includes(id) : picks[as] === id);
  const moments = [floats ? 'fly' : 'walk', 'sleep', 'attack', 'idle', 'idle', 'dance', 'dance', 'dance', 'dance'];

  // What a new source has to be, from the one before: { source, book, picks }. Null: nothing was to change.
  const ways = {
    make() {
      const as = one(moments), id = idFor(ids++), long = chance(0.2), out = made(now.source, as, { id, name: one(NAMES), way: one(WAYS), view: chance(0.3) && now.source.side ? 'side' : 'front', by, ...(long && { ms: [whole(80, 900)] }) });
      if (!out || (as === 'dance' && roundOf(out.play.pictures.map(({ ms }) => ms), out.play.back) > 8000)) return null;
      const pick = chance(0.8), { source, picked, problem } = keepPlay(now.source, out, pick ? undefined : { pick: false });
      if (now.book.size >= MOST.plays) { assert.deepEqual([problem, picked, source === now.source], ['most', false, true]); return null; }
      if (problem === 'colors') { isThe(source, now.source, 'no room for a color'); return null; }
      assert.equal(problem, null);
      const picks = pick ? joined(now, as, id) : now.picks;
      assert.equal(picked, isOn({ picks }, id, as), 'it says whether it is on');
      return { source, book: new Map(now.book).set(id, noted(out)), picks };
    },
    color() {
      const id = one([...now.book.keys()]), out = opened(now.source, id), ch = one(Object.keys(out.colors)), free = 'zyxwvutsrq'.split('').find(letter => !Object.hasOwn(out.colors, letter) && !Object.hasOwn(now.source.colors, letter));
      if (!free) return null;
      out.colors[free] = color();
      const picture = one(out.play.pictures), r = whole(0, picture.art.length - 1), c = whole(0, picture.art[0].length - 1);
      picture.art[r] = picture.art[r].slice(0, c) + (chance(0.8) ? free : ch) + picture.art[r].slice(c + 1);
      const { source, picked, problem } = keepPlay(now.source, out);
      if (problem === 'colors') return null;
      assert.deepEqual([problem, picked], [null, isOn(now, id, out.play.as)], 'on or off as it was');
      return { source, book: new Map(now.book).set(id, noted(out)), picks: now.picks };
    },
    moment() {
      const id = one([...now.book.keys()]), { as: was, ms, back } = now.book.get(id), as = was === 'dance' ? one(['idle', 'idle', 'sleep']) : 'dance';
      if (as === 'dance' && roundOf(ms, back) > 8000) return null;
      const { play: { times, stride, hit, ...play }, ...its } = opened(now.source, id), out = { ...its, play: { ...play, as, ...(as === 'idle' && { times: whole(1, 2) }) } };
      const { source, picked, problem } = keepPlay(now.source, out);
      if (problem === 'colors') return null;
      assert.equal(problem, null);
      const wasOn = isOn(now, id, was), rest = { ...now, picks: without(now.picks, id) }, picks = picked ? { ...joined(rest, as, id) } : rest.picks;
      // (One that was on is on at its new moment, where that has room. One that was off can be either: it says which.)
      if (wasOn) assert.equal(picked, !isFull({ ...rest, source: { ...source, picks: { ...source.picks, idle: source.picks.idle?.filter(other => other !== id) } } }, as), `${was} to ${as}`);
      return { source, book: new Map(now.book).set(id, { ...now.book.get(id), as }), picks };
    },
    rename() { const id = one([...now.book.keys()]), name = one(NAMES); return { source: renamePlay(now.source, id, name), book: new Map(now.book).set(id, { ...now.book.get(id), name }), picks: now.picks }; },
    remove() { const id = one([...now.book.keys()]), book = new Map(now.book); book.delete(id); return { source: removePlay(now.source, id), book, picks: without(now.picks, id) }; },
    off() { const id = one([...now.book.keys()]); return { source: pickPlay(now.source, id, false), book: now.book, picks: without(now.picks, id) }; },
    on() { const id = one([...now.book.keys()]), { as } = now.book.get(id); return { source: pickPlay(now.source, id, true), book: now.book, picks: isOn(now, id, as) ? now.picks : joined(now, as, id) }; },
    list() {
      const dances = [...now.book].filter(([, { as }]) => as === 'dance').map(([id]) => id), some = dances.filter(() => chance(0.6)).sort(() => whole(0, 1) - 0.5).slice(0, 12), none = chance(0.2);
      return { source: pickMove(now.source, 'dance', none ? null : some), book: now.book, picks: { ...now.picks, dance: none ? [] : some } };
    },
    junk() { const id = one([...now.book.keys()]), { as } = now.book.get(id), what = one(['bounce', idFor(99), as === 'dance' ? null : id, `x.${id}`]); if (what) isThe(pickMove(now.source, 'dance', what), now.source, `${what} is picked`); return null; },
    stroke() {
      const { art } = now.source.front, squares = Array.from({ length: whole(1, 4) }, () => [whole(0, art[0].length - 1), whole(0, art.length - 1)]);
      return { source: paint(now.source, 'front', squares, chance(0.7) ? one(Object.values(now.source.colors)) : null), book: now.book, picks: now.picks, isStroke: true };
    },
    recolor() {
      const letters = Object.keys(now.source.colors), from = one(letters), into = chance(0.3) ? one(letters) : null, to = (into ? now.source.colors[into] : color()).toLowerCase(), follows = now.source.follows ?? {};
      trail.push(`(${from} is ${now.source.colors[from]} and gets ${into ? `the color of ${into}, ` : ''}${to}; ${JSON.stringify(follows)} follow)`);
      // (One that goes along with it can be on the companion itself by now, where somebody made another color that one: then it's a color of its own.)
      const source = into ? mergeColors(now.source, from, into) : changeColor(now.source, from, to), onIt = new Set([now.source.front, now.source.side].flatMap(view => view?.art?.join('').split('') ?? []));
      const its = new Set([from, ...Object.keys(follows).filter(ch => follows[ch] === from && (!onIt.has(ch) || source.colors[ch]?.toLowerCase() === to))]), book = new Map([...now.book].map(([id, page]) => [id, { ...page, grids: now.source.plays.find(play => play.id === id).pictures.map(({ art }, i) => painted(art, now.source.colors).map((row, r) => row.map((was, c) => (its.has(art[r][c]) ? to : page.grids[i][r][c])))) }]));
      return { source, book, picks: now.picks, isStroke: true };
    },
    skin() { const skins = now.source.skins ?? []; return { source: skins.length < 2 ? addSkin(now.source, coloredFor(now.source, 1, { id: idFor(ids++) })) : removeSkin(now.source, one(skins).id), book: now.book, picks: now.picks }; },
    file() {
      const text = saved(now.source), got = read(text), draft = readDraft(writeDraft({ name: 'Pebble', was: null, source: got.source }));
      assert.deepEqual([got.problem, !!got.locked, draft.problem, !!draft.locked], [undefined, false, undefined, false]);
      assert.deepEqual([got.source, draft.source, saved(draft.source)], [now.source, now.source, text]);
      return { ...now, source: draft.source };
    },
  };
  const check = about => {
    assert.deepEqual(cleanSource(now.source), now.source, `${about}: the drawing is a good one`);
    assert.deepEqual((now.source.plays ?? []).map(({ id }) => id).sort(), [...now.book.keys()].sort(), `${about}: which animations there are`);
    for (const [id, page] of now.book) assert.deepEqual(pageOf(now.source, id), page, `${about}: ${id}`);
    assert.deepEqual(picksOf(now.source), now.picks, `${about}: what is on`);
    playsAsPicked(now.source, about);
  };
  try {
    for (let step = 0; step < STEPS; step++) {
      if (past.length && chance(0.1)) { trail.push('undo'); ahead.push(now); now = past.pop(); assert.ok(history.undo() === now.source, 'Undo gives back what was there'); check('undo'); continue; }
      if (ahead.length && chance(0.4)) { trail.push('redo'); past.push(now); now = ahead.pop(); assert.ok(history.redo() === now.source, 'Redo too'); check('redo'); continue; }
      const way = one(['make', 'make', 'make', 'make', ...Object.keys(ways), 'moment', 'on', 'off']);
      if (!now.book.size && !['make', 'stroke', 'recolor', 'file', 'skin'].includes(way)) continue;
      trail.push(way);
      const next = ways[way]();
      if (!next || next.source === now.source) { if (next) assert.deepEqual([next.book, next.picks], [now.book, now.picks], `${way} did nothing`); continue; }
      // (A stroke can leave a drawing that is none any more, whatever its animations are.)
      if (next.isStroke && build({ ...next.source, plays: undefined, follows: undefined, skins: undefined, picks: {} }, { name: 'Pebble' }).problem) continue;
      const { isStroke, ...state } = next;
      past.push(now); ahead.length = 0;
      now = state;
      history.push(now.source);
      did[way] = (did[way] ?? 0) + 1;
      check(way);
    }
    opens(now.source, 'in the end');
  } catch (error) { throw new Error(`order ${seed} (node tools/dances-from-outside-drawn.test.mjs 1 ${seed}): ${trail.join(', ')}: ${error.message}`, { cause: error }); }
  did.most = now.picks.dance.length >= 12 ? 1 : 0;
  did.over = now.book.size >= MOST.plays ? 1 : 0;
  did.waits = answerOf(now.source).plays?.some(({ id }) => now.book.get(id).as === 'dance') ? 1 : 0;
  return did;
}
test(`${ORDERS} orders by chance, from number ${START}: made, colored, moved from now and then to dancing and back, renamed, switched, deleted, taken back and saved, no dance is lost, changed or silently missing.`, t => {
  const did = {}, wrong = [];
  for (let seed = START; seed < START + ORDERS && wrong.length < 4; seed++) { try { for (const [way, n] of Object.entries(anyOrder(seed))) did[way] = (did[way] ?? 0) + n; } catch (error) { wrong.push(error.message); } }
  t.diagnostic(JSON.stringify(did));
  assert.deepEqual(wrong, []);
  if (ORDERS >= 40) for (const way of ['make', 'color', 'moment', 'rename', 'remove', 'on', 'off', 'list', 'stroke', 'recolor', 'skin']) assert.ok(did[way] > 5, `${way}: ${did[way]}`);
});
