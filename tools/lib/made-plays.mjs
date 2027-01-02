// Animations somebody drew for a companion of their own, for tests. playId(n) is an id. animated(source, as, n) is what the editor
// of animations (maker/editor/play-work.js) answers when somebody begins with one of its beginnings and colors a few squares by
// chance: { play, colors, follows }, or null where there is nothing to begin with. (Only with one of the first few: with a new color
// or two in every picture of a longer one a companion soon has no room for another color.) given(source, ...answers) is the source with
// those, each picked for its moment, put together here from the words of engine/made-source.js: tests of what maker/source.js does
// can be held against it. everyMoment(source) has one for each moment its kind of body has, two for now and then and two dances.
// flat(as, more) is a play of plain pictures in letters somebody names, and anyPlays(seed, source) a source with animations by
// chance, also of the wrong size, for the wrong body or without anything to see. heaviest() is the most one that can be saved has to
// lay in: { source, bytes }. The same numbers always give the same.
import { withoutPlays } from '../../engine/lay-plays.js';
import { LIMITS, bytesIn, writeMade } from '../../engine/made-file.js';
import { cleanSource, PAINT_LETTERS, same } from '../../engine/made-source.js';
import { LIMBS, cleanPlay } from '../../engine/own-file.js';
import { isSwitched } from '../../engine/play-moments.js';
import { standingFigure } from '../../engine/standing.js';
import { createPlayWork } from '../../maker/editor/play-work.js';
import { build } from '../../maker/plans/free.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';
import { crowded } from './made-skins.mjs';

export const playId = n => `my-${String(5000 + n).padStart(12, '0')}`;
const byChance = seed => {
  const random = randomFrom(seedOf(seed)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)];
  return { whole, one, chance: p => random() < p, color: () => `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}` };
};
export const lettersOf = play => new Set(play.pictures.flatMap(({ art }) => [...art.join('').replaceAll('.', '')]));

export function animated(source, as, n, { id = playId(n), name = `Animation ${n}`, squares = 2, does } = {}) {
  const design = withoutPlays(build(source, { name: 'Pebble' }).design), { colors, follows = {}, plays = [] } = source, { whole, one, color } = byChance(`animation ${n}`);
  const work = createPlayWork({ design, colors, follows, reserved: Object.keys(colors), others: { plays, colors, follows }, as, name, id }), ways = work.ways().filter(way => !way.more);
  if (!ways.length) return null;
  work.begin(one(ways).id);
  const { pictures } = work.row();
  if (does) does(work);
  else pictures.forEach(({ art }, i) => {
    const drawn = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]])));
    work.show(i);
    for (let k = 0; k < squares; k++) { work.choose(color()); work.press(drawn[whole(0, drawn.length - 1)]); }
  });
  const { out, problem } = work.result();
  if (problem) throw new Error(`That animation can't be kept: ${problem}`);
  return out;
}
// One for now and then as a dance: how often it plays is no field of that.
export const asDance = ({ times, ...play }) => ({ ...play, as: 'dance' });

export function given(source, ...answers) {
  const colors = { ...source.colors }, follows = { ...source.follows }, plays = [...source.plays ?? []], picks = { ...source.picks };
  for (const { play, ...its } of answers) {
    for (const ch of lettersOf(play)) {
      colors[ch] ??= its.colors[ch];
      if (Object.hasOwn(source.colors, its.follows[ch]) || LIMBS.includes(its.follows[ch])) follows[ch] = its.follows[ch];
    }
    plays.push(play);
    const as = play.as;
    picks[as] = isSwitched(as) ? [...picks[as] ?? (as === 'idle' ? ['peekaboo'] : []), play.id] : play.id;
  }
  const next = { ...source, colors, plays, ...(Object.keys(follows).length && { follows }), picks };
  if (!same(cleanSource(next), next)) throw new Error('That isn\'t a source');
  return next;
}
export const everyMoment = (source, { more = [] } = {}) => [source.kind === 'floats' ? 'fly' : 'walk', 'sleep', 'attack', 'idle', 'idle', 'dance', 'dance', ...more]
  .reduce((now, as, i) => { const one = animated(now, as, i + 1); return one ? given(now, one) : now; }, source);

// arts: its pictures, rows of letters. more: any field of a play.
const NUMBER = { walk: { stride: 8 }, idle: { times: 1 }, attack: { hit: 0 } };
export const flat = (as, arts, { n = 1, ...more } = {}) => ({ id: playId(n), name: `Animation ${n}`, as, view: 'front', ...NUMBER[as], pictures: arts.map(art => ({ art, ms: 200 })), ...more });

export function anyPlays(seed, source, { most = 5 } = {}) {
  const { whole, one, chance, color } = byChance(`animations ${seed}`), colors = { ...source.colors }, plays = [], follows = {}, picks = { ...source.picks };
  for (const ch of PAINT_LETTERS) if (Object.keys(colors).length < 64 && !colors[ch] && chance(0.05)) colors[ch] = color();
  const letters = Object.keys(colors), drawn = { front: source.front.art, side: (source.side?.art ?? source.front.art) };
  for (let n = whole(1, most); n > 0; n--) {
    const as = one(['walk', 'fly', 'sleep', 'attack', 'idle', 'idle', 'dance']), view = one(['front', 'side']), main = drawn[view], [w, h] = chance(0.6) ? [main[0].length, main.length] : [whole(1, 48), whole(1, 48)];
    const art = () => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => (chance(0.03) ? one([...letters, '.']) : main[r]?.[c] ?? '.')).join('')), empty = Array(h).fill('.'.repeat(w));
    const pictures = Array.from({ length: whole(as === 'walk' || as === 'fly' ? 2 : 1, 4) }, () => ({ art: chance(0.04) ? empty : art(), ms: whole(80, 900), ...(chance(0.2) && { head: { cols: [0, w - 1], top: whole(0, h - 1) } }) }));
    const play = { id: playId(n), name: `Any ${n}`, as, view, ...(chance(0.3) && { back: true }), ...(as === 'walk' && { stride: whole(2, 40) }), ...(as === 'idle' && { times: whole(1, 2) }), ...(as === 'attack' && { hit: 0 }), pictures };
    const got = cleanPlay(play, colors);
    if (!got || got.left) throw new Error('That isn\'t an animation');
    plays.push(play);
    if (chance(0.85)) { if (as === 'idle' || as === 'dance') picks[as] = [...new Set([...picks[as] ?? [], play.id])]; else picks[as] = play.id; }
  }
  for (const ch of letters) if (chance(0.3)) follows[ch] = chance(0.2) ? one(LIMBS) : one(letters);
  if (chance(0.1)) picks[one(['walk', 'fly', 'sleep', 'attack'])] = playId(77);
  return cleanSource({ ...source, colors, plays, ...(Object.keys(follows).length && { follows }), picks });
}

// Every square of the drawing is colored, and there are nearly as many pictures as a design can have squares for, half of them
// from the side. Each is the whole figure, some a row or two higher, with one square changed. What is left of the file is
// full of animations that aren't picked.
let most = null;
export function heaviest() {
  if (most) return most;
  const start = crowded(32, 32), { design } = build(start, { name: 'Pebble' }), letters = Object.keys(start.colors), plays = [], follows = {};
  for (const view of ['front', 'side']) {
    const { art, follows: goes } = standingFigure(design, view, { colors: start.colors }), w = art[0].length;
    Object.assign(follows, goes);
    for (let k = 0; k < 5; k++) plays.push(flat('idle', Array.from({ length: 9 }, (_, i) => {
      const at = plays.length * 9 + i, r = (at * 3) % (art.length - 2), c = (at * 5) % w;
      return art.map((_, row) => art[row + i % 3] ?? '.'.repeat(w)).map((row, y) => (y === r ? row.slice(0, c) + letters[at % letters.length] + row.slice(c + 1) : row));
    }), { n: plays.length + 1, view }));
  }
  const idle = plays.map(({ id }) => id), of = all => ({ ...start, plays: all, follows, picks: { idle } }), sizeOf = source => bytesIn(writeMade({ design: { id: playId(0), ...build(source, { name: 'Pebble' }).design }, source, built: true }));
  for (const count of [24, 24, 1, 1, 1]) {
    const left = LIMITS.file - sizeOf(of(plays)), more = (w, h) => flat('sleep', Array(count).fill(Array(h).fill('B'.repeat(w))), { n: plays.length + 1 }), least = JSON.stringify(more(1, 1)).length + 1;
    let best = [0];
    for (let h = 1; h <= 48; h++) for (let w = 1; w <= 48; w++) { const size = least + count * (w - 1 + (h - 1) * (w + 3)); if (size <= left && size > best[0]) best = [size, w, h]; }
    if (best[0]) plays.push(more(best[1], best[2]));
  }
  most = { source: cleanSource(of(plays)), bytes: sizeOf(of(plays)) };
  if (!same(most.source, of(plays))) throw new Error('That isn\'t a source');
  return most;
}
