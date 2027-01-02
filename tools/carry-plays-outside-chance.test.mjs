// Somebody colors on their companion, takes what is offered for its animations, or doesn't, takes it back, begins an animation in between and
// changes one by hand: by chance, on the ready shapes, the kept drawings, copies of ours and what somebody could have drawn. A book is kept of whose
// each square of each picture is (lib/carry-outside.mjs), and after every step each square that is different has to be one of the companion's.
// One thing is allowed now and then, a known limit (maker/README.md): in a picture somebody changed by hand a stroke is on other squares of the companion
// than it should be. Never on what somebody colored, never in a picture as it was begun, and not more often than one day in RARE.
// Which of ours a day is about goes by its number and their names (winners in lib/strokes.mjs): a new companion changes only the days it wins.
//   node --test tools/carry-plays-outside-chance.test.mjs                     some days: about a minute
//   node tools/carry-plays-outside-chance.test.mjs 300 2000                   from this one on, so many (or CARRY_FROM and CARRY_DAYS)
//   CARRY_DAY=317 node --test ...                                             that one alone (or 317,402; also as an argument), and it says what is done in it
import { ELSEWHERE, alike, asText, ask, begun, changesOf, differing, faults, frozen, further, inTermsOf, isByHand, make, PEOPLE, person, picturesOf, playIn, rest, restShift, said, shifted, skinsIn, taken, wentOn } from './lib/carry-outside.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openCarry } from '../maker/carry-plays.js';
import { foundAgain } from '../maker/guess.js';
import { build } from '../maker/plans/free.js';
import { addSkin, fill, move, paint, resize, viewOf } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { anyWalker } from './lib/drawn-sources.mjs';
import { coloredFor } from './lib/made-skins.mjs';
import { everybody, strokesOn, winners } from './lib/strokes.mjs';

const [first, many] = process.argv.slice(2), ONE = process.env.CARRY_DAY ?? (first?.includes(',') ? first : undefined), DAYS = Number(many ?? process.env.CARRY_DAYS) || 200, FROM = Number(first ?? process.env.CARRY_FROM ?? 0);
const days = ONE ? ONE.split(',').map(Number) : Array.from({ length: DAYS }, (_, i) => FROM + i);
const all = everybody(), WAYS = [['hop', 'idle'], ['wave', 'idle'], ['breathe', 'idle'], ['breathe', 'sleep'], ['step', 'walk'], ['still', 'attack'], ['still', 'idle'], ['still', 'walk'], ['breathe', 'fly'], ['still', 'fly'], ['still', 'sleep']];
const chances = day => {
  const random = randomFrom(seedOf(`carrying day ${day}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)];
  return { whole, one, chance: p => random() < p, color: () => `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}` };
};
const spot = text => text.split(',').map(Number);

// What somebody does by hand in the pictures of an animation.
const byHand = ({ whole, one, chance, color }, words) => hand => {
  for (let n = whole(0, 3); n > 0; n--) {
    const i = whole(0, hand.count() - 1), its = [...hand.squares(i).keys()];
    if (its.length < 8) continue;
    const from = one(its), [c, r] = spot(from), near = its.filter(q => { const [x, y] = spot(q); return Math.abs(x - c) + Math.abs(y - r) < whole(1, 3); }), deed = one(['color', 'color', 'theirs', 'erase', 'beside', 'square', 'part', 'anew', 'copy']);
    words.push(`  by hand in picture ${i}: ${deed} at ${from}`);
    if (deed === 'color') hand.color(i, near, color());
    if (deed === 'theirs') hand.color(i, near, one([...hand.squares(i).values()]).color);
    if (deed === 'erase' && near.length < its.length - 6) hand.erase(i, near);
    if (deed === 'beside') hand.color(i, [[1, 0], [-1, 0], [0, -1], [0, 1]].map(by => further(from, by)).filter(q => !hand.squares(i).has(q)), one([...hand.squares(i).values()]).color);
    if (deed === 'square') hand.lift(i, [from, from], one([[1, 0], [-1, 0], [0, -1], [0, 1]]));
    if (deed === 'part') { const cs = its.map(q => spot(q)[0]), rs = its.map(q => spot(q)[1]); hand.lift(i, [`${Math.min(...cs)},${Math.min(...rs)}`, `${Math.max(...cs)},${r}`], one([[1, 0], [-1, 0], [0, 1], [0, -1]])); }
    // (In a color of its own: carry-plays-outside-hands.test.mjs has those in the companion's.)
    if (deed === 'anew') hand.anew(i, anyBlob({ whole, one }, [color(), color()]));
    if (deed === 'copy' && hand.count() < 8) hand.copy(i);
  }
};
// Something round on the ground, in the colors that were there.
function anyBlob({ whole, one }, colors) {
  const out = new Map(), [w, h] = [whole(2, 4), whole(2, 4)];
  for (let r = 0; r < h; r++) for (let c = -w; c < w; c++) if (!(r % (h - 1) === 0 && (c === -w || c === w - 1))) out.set(`${c},${-r}`, r === 1 && Math.abs(c + 0.5) < 1 ? one(colors) : colors[0]);
  return out;
}

// What somebody colors on the companion: { word, source }.
function colored({ whole, one, chance, color }, source) {
  const view = chance(0.75) || !viewOf(source, 'side') ? 'front' : 'side', { art } = viewOf(source, view), how = one(['thing', 'thing', 'squares', 'squares', 'squares', 'over', 'erase', 'beside', 'beside', 'fill', 'piece']);
  if (how === 'thing') { const [word, next] = one([...Object.entries(strokesOn(source, view)), ['', source]]); return { word: `${word} (${view})`, source: next }; }
  const its = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]]))), at = one(its), tint = chance(0.25) ? one(Object.values(source.colors)) : color(), inside = ([c, r]) => (art[r]?.[c] ?? '.') !== '.';
  if (how === 'fill') return { word: `fill at ${at} (${view})`, source: foundAgain(fill(source, view, at, tint), view, source) };
  if (how === 'piece') return { word: `a piece moved at ${at} (${view})`, source: foundAgain(move(source, view, [at[0], at[1], at[0] + whole(0, 2), at[1] + whole(0, 1)], ...one([[1, 0], [-1, 0], [0, 1], [0, -1]])), view, source) };
  const squares = [at], size = one([1, 2, 3, 4, 6, 9]);
  for (let n = 0; squares.length < size && n < 40; n++) { const [c, r] = one(squares), [x, y] = one([[1, 0], [-1, 0], [0, 1], [0, -1]]), next = [c + x, r + y]; if (!squares.some(q => q[0] === next[0] && q[1] === next[1]) && (how === 'beside' || inside(next))) squares.push(next); }
  const out = how === 'beside' ? squares.filter(q => !inside(q)) : squares, more = { left: Math.max(0, -Math.min(0, ...out.map(q => q[0]))), top: Math.max(0, -Math.min(0, ...out.map(q => q[1]))), right: Math.max(0, ...out.map(q => q[0] - art[0].length + 1)), bottom: Math.max(0, ...out.map(q => q[1] - art.length + 1)) };
  const roomy = Object.values(more).some(Boolean) ? resize(source, view, more) : source;
  if (!out.length || (roomy === source && Object.values(more).some(Boolean))) return { word: 'nothing', source };
  return { word: `${how} ${out.length} at ${at} (${view})`, source: foundAgain(paint(roomy, view, out.map(([c, r]) => [c + more.left, r + more.top]), how === 'erase' ? null : tint), view, roomy) };
}

// Whether nearly all of a picture stands somewhere else than it should, as words.
function movedAs(i, was, now, to) {
  const other = by => differing(was, shifted(now, by.map((v, k) => -v - to[k]))).length, none = other([0, 0]);
  let best = [0, 0], least = none / 2;
  for (let c = -4; c <= 4; c++) for (let r = -4; r <= 4; r++) { const n = other([c, r]); if (n < least) [best, least] = [[c, r], n]; }
  return best.some(Boolean) ? `all of picture ${i} is ${best} further than it should be; ` : '';
}

const sum = { answers: 0, carried: 0, squares: 0, missing: 0, silent: 0, asked: 0, other: 0 }, quiet = [], elsewhere = [], RARE = 250;
function live(day) {
  const q = chances(day), { whole, one, chance } = q, words = [], [name, get] = chance(0.12) ? (n => [`any one, ${n}`, () => anyWalker(n)])(whole(0, 5000)) : chance(0.2) ? (who => [who, () => person(who)])(one(PEOPLE)) : winners(all, `day ${day}`)[0];
  words.push(name);
  let source = get();
  if (!source || !build(source, { name: 'Pebble' }).design) return null;
  for (let n = chance(0.35) ? whole(1, 2) : 0; n > 0; n--) source = addSkin(source, coloredFor(source, 900 + n));
  // state: the companion now, and as it was when it was asked first, with a book of each animation in each: about how it was. walk: how much further it stands.
  // since: an animation begun after that -> the companion as it was in that step, for whoever asks.
  let made = 0, state = { source: frozen(source), books: [], base: null, walks: {}, since: {} };
  const begin = () => {
    const [way, as] = one(WAYS), view = chance(0.6) ? 'front' : 'side', got = begun(state.source, { way, as, view, n: ++made, does: byHand(q, words) });
    words.push(`an animation: ${way}, ${as}, ${view}${got ? '' : ': there is none'}`);
    if (got) state = { ...state, source: frozen(got.source), since: state.base ? { ...state.since, [got.book.id]: got.source } : {}, books: [...state.books, got.book], walks: { ...state.walks, [got.book.id]: [0, 0] } };
  };
  for (let n = whole(1, 3); n > 0; n--) begin();
  state.base = state.source;
  let carry = openCarry(state.base, { build }), answer = null, steps = [];
  const fail = what => assert.fail(`day ${day}: ${what}\n${words.join('\n')}`);
  const check = () => {
    const { base, source: after, books, walks, since } = state;
    sum.answers++;
    const fresh = ask(openCarry(base, { build }), after, Infinity, id => since[id]);
    if (!alike(answer, fresh)) fail(`asked anew it answers something else: ${JSON.stringify({ ...answer, source: 0 }).slice(0, 300)}, not ${JSON.stringify({ ...fresh, source: 0 }).slice(0, 300)}`);
    if (carry.look(after, 0) !== answer) fail('asked again with the same drawing it is another answer');
    const wrong = faults(answer, base, after);
    if (wrong.length) fail(wrong.join('; '));
    if (answer.none) return true;
    sum.carried++;
    let isOff = false;
    for (const { id } of after.plays) {
      const book = books.find(one => one.id === id), told = answer.plays.find(one => one.id === id), held = since[id] ?? base, got = changesOf(book, held, after, answer.source, walks[id]);
      if (ONE && got.wrong.length) for (const i of new Set(got.wrong.map(one => one.i))) {
        const [was, now] = [after, answer.source].map(one => picturesOf(one, id)[i]);
        console.log(asText([held, after].map(one => rest(make(one), book.view)).concat(was, shifted(now, got.tos[i].map(v => -v))), ['before', 'now', `picture ${i}`, 'carried']));
      }
      if (got.wrong.length) {
        const moved = [...new Set(got.wrong.map(({ i }) => i))].map(i => movedAs(i, picturesOf(after, id)[i], picturesOf(answer.source, id)[i], got.tos[i])).join(''), what = `animation ${id.slice(-2)} (${book.way}, ${book.view}): ${moved}${said(got.wrong)}`;
        // (Asked for that day alone it's shown as wrong.)
        if (ONE || moved || !got.wrong.every(({ i, why }) => why === ELSEWHERE && isByHand(book.pictures[i]))) fail(what);
        elsewhere.push(`day ${day}: ${what}`);
        isOff = true;
        continue;
      }
      const silent = got.missing.filter(({ i }) => told && !told.left.some(one => one.i === i));
      if (silent.length) { quiet.push(`${day}: ${silent.length} in animation ${id.slice(-2)}`); if (ONE) console.log(`missing, and nothing is said of it: ${said(silent)}`); }
      sum.squares += got.changed.length; sum.missing += got.missing.length; sum.silent += silent.length;
      const pictures = new Set(got.changed.map(({ i }) => i));
      if (told && [...pictures].some(i => !told.pictures.some(one => one.i === i))) fail(`it says nothing of picture ${[...pictures]} of ${id.slice(-2)}`);
      if (told && told.pictures.some(({ i }) => !pictures.has(i))) fail(`nothing is different in a picture it names: ${told.pictures.map(({ i }) => i)} of ${id.slice(-2)}, and there is in ${[...pictures]}`);
      if (playIn(after, id) !== playIn(answer.source, id)) { const { asked, other } = skinsIn(book, held, after, answer.source, got, walks[id]); sum.asked += asked; sum.other += other.length; if (ONE && other.length) console.log(other.slice(0, 5)); }
    }
    return !isOff;
  };
  for (let n = whole(3, 8); n > 0; n--) {
    const what = one(['color', 'color', 'color', 'color', 'color', 'yes', 'yes', 'yes', 'undo', 'begin', 'hand']);
    if (what === 'color') {
      const { word, source: next } = colored(q, state.source);
      if (next === state.source || !build(next, { name: 'Pebble' }).design) continue;
      words.push(word);
      steps.push(state);
      state = { ...state, source: frozen(next), walks: Object.fromEntries(state.books.map(({ id, view }) => [id, restShift(state.source, next, view).map((v, i) => v + state.walks[id][i])])) };
    } else if (what === 'yes') {
      if (!answer?.source) continue;
      words.push(`yes: ${answer.squares}`);
      steps.push(state);
      const { base, source: after, books, walks, since } = state, next = answer.source;
      state = { source: frozen(next), base: next, walks: Object.fromEntries(books.map(({ id }) => [id, [0, 0]])), since: {}, books: books.map(book => { const by = walks[book.id], held = since[book.id] ?? base, got = changesOf(book, held, after, next, by); return taken(book, held, after, next, got, by); }) };
      carry = openCarry(state.base, { build });
      const again = ask(carry, state.source);
      if (again.none !== 'same') fail(`once it's in, it's offered again: ${JSON.stringify({ ...again, source: 0 }).slice(0, 300)}`);
    } else if (what === 'undo') {
      if (!steps.length) continue;
      words.push('undo');
      const { base } = state;
      state = steps.pop();
      if (state.base !== base) carry = openCarry(state.base, { build });
    } else if (what === 'begin') { if ((state.source.plays?.length ?? 0) < 6) { steps.push(state); begin(); } } else {
      if (!state.books.length) continue;
      const book = one(state.books), walk = state.walks[book.id], at = words.length, got = wentOn(state.source, inTermsOf(book, walk), byHand(q, words));
      if (!got) { words.length = at; continue; }
      words.push(`(in animation ${book.id.slice(-2)})`);
      steps.push(state);
      state = { ...state, source: frozen(got.source), books: state.books.map(one => (one === book ? inTermsOf(got.book, walk.map(v => -v)) : one)) };
    }
    answer = null;
    const { since } = state, begunOn = id => since[id];
    if (chance(0.25)) { carry.look(state.source, 0, begunOn); continue; }       // (left in the middle: somebody goes on)
    answer = ask(carry, state.source, one([0, 1, 8, Infinity]), begunOn);
    words.push(`  asked: ${answer.none ?? `${answer.squares} squares in ${answer.plays.map(({ id, pictures, left }) => `${id.slice(-2)} [${pictures.map(({ i }) => i)}]${left.map(({ i, why, squares }) => ` ${why} ${squares} in ${i}`)}`).join(', ')}`}`);
    if (!check()) break;                                       // (what comes after that would be wrong by it)
  }
  return words;
}

for (let at = 0; at < days.length; at += 20) {
  const some = days.slice(at, at + 20);
  test(`days ${ONE ?? `${some[0]} to ${some.at(-1)}`}: what somebody did in a picture stays, and all that is new there is the companion's`, () => {
    const wrong = [];
    for (const day of some) {
      if (ONE) console.log(`\n---------- day ${day}`);
      try { const words = live(day); if (ONE) console.log(words?.join('\n') ?? 'nobody to color on'); } catch (e) { wrong.push(e.message ?? String(e)); if (!(e instanceof assert.AssertionError)) wrong.push(`day ${day}: ${e.stack?.split('\n').slice(0, 4).join('\n').replaceAll(new URL('..', import.meta.url).href, '')}`); }
    }
    assert.equal(wrong.length, 0, `${wrong.length} of ${some.length} days went wrong\n\n${wrong.slice(0, 6).join('\n\n')}`);
  });
}
test('and most of what can be seen of a new color gets into the pictures, and looks in each skin as on the companion', { skip: !!ONE }, t => {
  t.diagnostic(JSON.stringify(sum));
  t.diagnostic(`days with something missing that nothing is said of: ${quiet.slice(0, 40).join(', ')}`);
  t.diagnostic(`days with a stroke on other squares of the companion, in a picture changed by hand: ${elsewhere.length}${elsewhere.map(one => `\n${one}`).join('')}`);
  assert.ok(elsewhere.length <= Math.ceil(DAYS / RARE), `${elsewhere.length} of ${DAYS} days have a stroke on other squares of the companion than it should be`);
  assert.ok(sum.carried > DAYS / 2, `${sum.carried} times something was carried`);
  assert.ok(sum.other <= sum.asked * 0.005, `${sum.other} of ${sum.asked} squares look otherwise in a skin`);
});
