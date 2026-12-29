// Somebody colors a companion in the drawing editor while its animations and choices are changed on its page, and both are put together
// (maker/join-plays.js). What has to come out, as a person sees it: the drawing just as it was colored, with the animations and the
// choices of the page, each picture in the very colors it has there. Everything is done with the steps the editors have, and what a picture
// shows is asked of the engine's own drawing.
//
//   node --test tools/join-plays-outside.test.mjs        RUNS=500 for more by chance, SEED=5000 for others
//
// What a picture may show afterwards (faultsOf): the color it has on the page. Or, where that is the color of something on the companion
// that is still there under the same name and only has another color now, that one. In a skin: what that skin shows on the page, or
// what it says of that thing now. Of something that isn't there any more it can't say anything, so there it's the color it was painted in.
import './lib/pretend-runtime.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { limbColors } from '../engine/arms.js';
import { withoutPlays } from '../engine/lay-plays.js';
import { bytesIn, LIMITS, readDraft, readMade, writeDraft, writeMade } from '../engine/made-file.js';
import { newColorName } from '../engine/made-name.js';
import { MOST, same } from '../engine/made-source.js';
import { isSwitched } from '../engine/play-moments.js';
import { lookFor } from '../engine/skins.js';
import { openCarry } from '../maker/carry-plays.js';
import { openColoring } from '../maker/coloring.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { foundAgain } from '../maker/guess.js';
import { joinPlays } from '../maker/join-plays.js';
import { drawingOf, readPicture } from '../maker/picture.js';
import { build } from '../maker/plans/free.js';
import { hasRoom } from '../maker/room.js';
import * as draw from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { frozen, seen } from './lib/carry-outside.mjs';
import { drawing, drawnIn, marked } from './lib/drawn-sources.mjs';
import { filler, withNames } from './lib/made-skins.mjs';

const { addSkin, begun, changeColor, cleanSource, createHistory, emptySource, fill, followsNow, inPlayLetters, keepPlay, lay, lettersPlayed, mergeColors, move, paint, PAINT_LETTERS, pickMove, pickPlay, playToOpen, removePlay, removeSkin, renamePlay, replaceSkin, resize, setKind, setPart, setSide, shift, shownColors } = draw;
const RUNS = Number(process.env.RUNS) || 100, SEED = Number(process.env.SEED) || 0, NAME = 'Pebble';
const idAt = n => `my-${String(n).padStart(12, '0')}`, companionId = idAt(1);
const RED = '#e03131', GREEN = '#2f9e44', GOLD = '#ffd43b', TEAL = '#1fa3a0', VIOLET = '#7a3fd0', PINK = '#ff8fb0', BLUE = '#3db4f5';

// ---------- companions somebody made ----------
const PEBBLE = ['............', '............', '...BBBBBB...', '..BBBBBBBB..', '..BKWBBKWB..', '..BKKBBKKB..', '..BBBBBBBB..', '.LBBPPPPBBL.', '.LBBBBBBBBL.', '..BBBBBBBB..', '...DD..DD...', '...DD..DD...'];
const BELLY = [[4, 7], [5, 7], [6, 7], [7, 7]], HAT = [[4, 1], [5, 1], [6, 1], [7, 1]];
const painted = drawing(PEBBLE, { kind: 'legs', eyes: marked([3, 4, 4, 5], [7, 4, 8, 5]), legs: marked([3, 10, 4, 11], [7, 10, 8, 11]), arms: marked([1, 7, 1, 8], [10, 7, 10, 8]) });
const ARMS = { how: 'added', row: 6, color: '#8b5a2b' };
const ready = drawing(PEBBLE.map(row => row.replace(/[KW]/g, 'B').replace(/[LD]/g, '.')), { kind: 'legs', eyes: { how: 'added', style: 'pupil', at: [[3, 4], [7, 4]], color: '#1b2a40' }, legs: { how: 'added', cols: [3, 7], color: '#1f78c2', length: 2 }, arms: ARMS });
// Its arms aren't alike, and have hands.
const colorful = cleanSource({ ...ready, front: { ...ready.front, arms: { ...ARMS, style: 'block', width: 2, length: 4, hand: '#f0c49a', right: { color: '#862e9c' } } } });
const jelly = drawing(['..BBBBBB..', '.BBBBBBBB.', '.BKBBBBKB.', '.BBBPPBBB.', '..BBBBBB..', '..G.GG.G..', '..G.GG.G..', '....G.....'], { kind: 'floats', height: 3, eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), hanging: marked([2, 5, 2, 6], [4, 5, 5, 7], [7, 5, 7, 6]) });
// A round thing in a picture, each pixel of it a little lighter than the one before it.
function pictured(most) {
  const n = 20, data = new Uint8ClampedArray(n * n * 4);
  let at = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x - 9.5) ** 2 + (y - 9.5) ** 2 < 85) { const c = at++ % most; data.set([(c % 4) * 70 + 20, ((c >> 2) % 4) * 70 + 20, (c >> 4) * 70 + 20, 255], (y * n + x) * 4); }
  const picture = { width: n, height: n, data }, { art, colors } = drawingOf(picture, readPicture(picture)), empty = emptySource('legs', art[0].length, art.length);
  return cleanSource(foundAgain({ ...empty, colors, front: { ...empty.front, art } }, 'front', empty));
}
const bit = cleanSource(JSON.parse(readFileSync(new URL('./maker/bit.json', import.meta.url), 'utf8')));

// ---------- what somebody does ----------
const whole = source => { assert.deepEqual(cleanSource(source), source, 'it is a source'); return frozen(source); };
const looked = (next, was) => ['front', 'side'].reduce((source, view) => foundAgain(source, view, was), next);   // (as the editor does after each stroke)
const stroke = (source, squares, color, view = 'front') => looked(paint(source, view, squares, color), source);
const designs = new WeakMap(), made = source => { if (!designs.has(source)) designs.set(source, build(source, { name: NAME })); return designs.get(source); };
const letterOf = (source, color) => Object.keys(source.colors).find(ch => drawnIn(source).has(ch) && source.colors[ch].toLowerCase() === color) ?? assert.fail(`nothing is ${color}`);
const recolor = (source, from, to) => changeColor(source, letterOf(source, from), to);
function skinned(source, n, does) {
  const { skins, ...bare } = withoutPlays(made(source).design), it = openColoring(withNames(bare, source), { id: idAt(n), name: `Skin ${n}` });
  does(it);
  return it.result();
}
const inColors = (source, n, colors) => addSkin(source, skinned(source, n, it => { for (const [from, to] of Object.entries(colors)) it.choose(letterOf(source, from), to); }));

// An animation in its editor. does(work): what somebody does there.
function opened(source, id, more = {}) { const { design } = made(source); return createPlayWork({ ...playToOpen(source, design, more.isNew ? null : id), ...(more.isNew && { id, as: more.as, name: more.name }) }); }
function kept(source, work, how) {
  const { out, problem } = work.result();
  if (!out) return assert.fail(`it can't be kept: ${problem}`);
  const { source: next, problem: why } = keepPlay(source, out, how);
  assert.equal(why, null);
  return next;
}
function animate(source, n, as, { way = 'still', view = null, does = () => {}, ...how } = {}) {
  const work = opened(source, idAt(n), { isNew: true, as, name: `Animation ${n}` }), ways = work.ways().map(({ id }) => id);
  work.begin(ways.includes(way) ? way : ways.at(-1), view);
  does(work);
  return kept(source, work, how);
}
function change(source, n, does) { const work = opened(source, idAt(n)); does(work); return kept(source, work); }
const star = (color, at = [1, 1]) => work => { work.show(0); work.choose(color); work.press(at); };
const mixed = (from, to) => work => { work.choose(from); work.chooser(from); work.mix(to); work.end(); };
function copied(source, n, to) { const play = source.plays.find(({ id }) => id === idAt(n)); return keepPlay(source, { play: { ...play, id: idAt(to), name: `${play.name} 2` }, colors: source.colors, follows: source.follows }).source; }

// A companion that is used: two skins, one with other colors and one that is painted, and three animations, one with a color of its own.
function used(start, { skins = 2 } = {}) {
  let source = whole(start.names || start === old ? start : begun(start));
  const main = source.colors[mostOf(source)];
  if (skins > 0) source = addSkin(source, skinned(source, 21, it => {
    it.choose(letterOf(source, main.toLowerCase()), VIOLET);
    if (Object.values(source.colors).some(color => color.toLowerCase() === PINK)) it.choose(letterOf(source, PINK), '#0c8599');
    Object.keys(limbColors(made(source).design.body)).forEach((limb, i) => it.choose(limb, `#e8590${i}`));
  }));
  if (skins > 1) source = addSkin(source, skinned(source, 22, it => { it.choose(letterOf(source, main.toLowerCase()), GREEN); it.paint('front', [[4, 3], [5, 3]], GOLD); }));
  source = animate(source, 31, 'idle', { way: 'hop' });
  source = animate(source, 32, 'sleep', { does: star(RED) });
  return whole(animate(source, 33, 'dance'));
}
const mostOf = source => { const count = {}; for (const ch of source.front.art.join('').replaceAll('.', '')) count[ch] = (count[ch] ?? 0) + 1; return Object.keys(count).sort((a, b) => count[b] - count[a])[0]; };
const old = whole(structuredClone(painted));                                  // (from before colors had names)

// ---------- what is seen ----------
// Its pictures: [picture][row] -> letters without the empty edges, so a square is the same one however large the paper is.
function trimmed(art) {
  const rows = art.map((row, r) => (/[^.]/.test(row) ? r : -1)).filter(r => r >= 0), cols = [...art[0]].map((_, c) => (art.some(row => row[c] !== '.') ? c : -1)).filter(c => c >= 0);
  return new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[`${c - cols[0]},${r - rows[0]}`, ch]]))));
}
const cornered = squares => { const at = [...squares.keys()].map(spot => spot.split(',').map(Number)), [left, top] = [0, 1].map(i => Math.min(...at.map(one => one[i]))); return new Map([...squares].map(([spot, color]) => { const [c, r] = spot.split(',').map(Number); return [`${c - left},${r - top}`, color]; })); };
// The companion with this one animation alone, and the same without what was painted pixel by pixel in its skins.
const alone = new WeakMap();
function playing(source, play) {
  if (alone.get(play)?.source !== source) {
    const { design } = build({ ...source, plays: [play], picks: { [play.as]: isSwitched(play.as) ? [play.id] : play.id } }, { name: NAME }), bare = ({ ink, ...skin }) => (ink ? { ...skin, ink: { ...ink, drawings: {} } } : skin);
    alone.set(play, { source, design, flat: design?.skins ? { ...design, skins: Object.fromEntries(Object.entries(design.skins).map(([id, skin]) => [id, bare(skin)])) } : design });
  }
  return alone.get(play);
}
function shownBy(source, play, i, skin = 'original', isFlat = false) {
  const { design, flat } = playing(source, play), of = isFlat ? flat : design, its = of?.plays?.[0];
  return its ? cornered(seen(of, play.view, { key: skin, play: its, i })) : null;
}

// ---------- the rules ----------
// Everything that is wrong with `source`, which came from `body` (the drawing) and `page`. tally: how many pixels of the pictures are as on
// the page, went along with another color of the companion, and lost what a skin said of them.
const small = color => color.slice(0, 7).toLowerCase();
function faultsOf(body, page, source, tally = {}) {
  const faults = [], wrong = (what, is) => { if (is) faults.push(what); }, drawn = drawnIn(body);
  // The drawing keeps its body. The skins belong to the companion.
  const itself = ({ plays, picks, pointerOn, follows, colors, names, skins, ...rest }) => rest;
  wrong('other skins than on the page', !same(source.skins, page.skins));
  wrong('something of the drawing itself is another', !same(itself(source), itself(body)));
  for (const ch of drawn) wrong(`${ch} of the drawing was ${body.colors[ch]} ${body.names?.[ch]} and is ${source.colors[ch]} ${source.names?.[ch]}`, source.colors[ch] !== body.colors[ch] || source.names?.[ch] !== body.names?.[ch]);
  wrong('it has a color that nothing has', Object.keys(source.colors).some(ch => !drawn.has(ch) && !lettersPlayed(source.plays, source.follows).has(ch) && !Object.hasOwn(body.colors, ch)));
  // The choices are those of the page, and so are the animations, in their order, but for their letters.
  wrong(`picked is ${JSON.stringify(source.picks)}, not ${JSON.stringify(page.picks)}`, !same(source.picks, page.picks));
  wrong('playing with the pointer', source.pointerOn !== page.pointerOn || Object.hasOwn(source, 'pointerOn') !== Object.hasOwn(page, 'pointerOn'));
  const unlettered = ({ plays = [] }) => plays.map(({ pictures, ...rest }) => ({ ...rest, pictures: pictures.map(({ art, ...more }) => ({ ...more, art: art.map(row => row.replace(/[^.]/g, '#')) })) }));
  if (!same(unlettered(source), unlettered(page))) return [...faults, 'the animations are others, or in another order'];
  const { design } = made(source);
  if (!design) return faults;
  picturesWrong(body, page, source, wrong, what => { tally[what] = (tally[what] ?? 0) + 1; });
  // It can be saved, read again and built, and is the same.
  wrong('cleaned it is another', !same(cleanSource(source), source));
  const text = writeMade({ design: { ...design, id: companionId }, source, built: true }), read = readMade(text, { id: companionId, source: true }), draft = readDraft(writeDraft({ name: NAME, was: null, source }));
  wrong(`its file: ${read.problem ?? 'locked, or another'}`, read.problem || read.locked || !same(read.source, source) || writeMade(read) !== text);
  wrong('its unfinished drawing', draft.problem || draft.locked || !same(draft.source, source));
  wrong('built again it is another', read.source && !same(build(read.source, { name: NAME }).design, design));
  wrong('there is no room for it', !hasRoom(source, NAME));
  return faults;
}

// What a letter of the page's pictures is on the companion: { letter: the one it has in the drawing now, only by its name, or null; limb: "arms",
// "legs" … for ready ones; stays: the drawing still has ready ones; may: the color it can have got, null without one }.
function thingsOn(body, page, source) {
  const then = made(page).design, now = withoutPlays(made(source).design).body, onPage = drawnIn(page), limbs = then ? limbColors(then.body) : {}, limbsNow = limbColors(now), follows = then ? followsNow(page, then.body) : page.follows ?? {};
  const named = (ch, letters) => (page.names?.[ch] ? letters.find(one => body.names?.[one] === page.names[ch]) ?? null : null), known = new Map();
  return ch => {
    if (!known.has(ch)) {
      const to = follows[ch] ?? ch, limb = Object.hasOwn(limbs, to) ? to : null, letter = limb ? null : onPage.has(to) ? named(to, [...drawnIn(body)]) : null;
      const part = /^(legs|feet)$/.test(limb) ? 'legs' : 'arms', stays = !!limb && !!limbsNow[limb] && [page, body].every(one => one.front[part].how === 'added');
      // (A color that only pictures have has a name too, and can be another in the drawing by now.)
      const own = letter ?? (follows[ch] === undefined ? named(ch, Object.keys(body.colors)) : null);
      known.set(ch, { letter, limb, stays, may: own ? small(body.colors[own]) : stays ? small(limbsNow[limb]) : null });
    }
    return known.get(ch);
  };
}

function picturesWrong(body, page, source, wrong, count) {
  const [then, now] = [page, source].map(one => made(one).design), before = then ? shownColors(page, then) : page.colors, after = shownColors(source, now), thingOf = thingsOn(body, page, source);
  // (Eyes have colors of their own, which a skin's color for a letter leaves alone. Where the drawing is another now, they may not be found
  // in the old pictures any more, and stare.)
  const isAsDrawn = ['front', 'side'].every(view => same(body[view], page[view])), eyes = new Set([page, source].flatMap(one => ['front', 'side'].flatMap(view => (one[view]?.eyes?.boxes ?? []).flatMap(([a, b, c, d]) => (one[view].art ?? one.front.art).slice(b, d + 1).flatMap(row => [...row.slice(a, c + 1)])))));
  page.plays?.forEach((play, n) => play.pictures.forEach(({ art }, i) => {
    const mine = source.plays[n], [was, is] = [trimmed(art), trimmed(mine.pictures[i].art)], where = `${play.name}, picture ${i}`, plain = new Map([...is].map(([spot, ch]) => [spot, small(after[ch])]));
    for (const [spot, ch] of was) {
      const { letter, may } = thingOf(ch), it = plain.get(spot), had = small(before[ch]);
      if (it !== had && it !== may) wrong(`${where}: ${spot} is ${it}, and was ${had}${may ? ` (or ${may})` : ''}`, true);
      else if (letter && it !== may) wrong(`${where}: ${spot} stays ${it}, and on the companion that is ${may} now`, true);
      else count(it !== had ? 'recolored' : may && may !== had ? 'notRecolored' : 'asItWas');
    }
    const played = shownBy(source, mine, i);
    if (!played) { count('waits'); wrong(`${where} doesn't play any more`, isAsDrawn && body.kind === page.kind && shownBy(page, play, i)); return; }
    wrong(`${where} looks another way than it's painted`, played.size !== is.size || [...plain].some(([spot, color]) => played.get(spot) !== color && (isAsDrawn || !eyes.has(was.get(spot)))));
    for (const skin of page.skins ?? []) if (now.skins?.[skin.id]) inSkin(skin, was, plain, where, { play, mine, i });
  }));

  function inSkin(skin, was, plain, where, { play, mine, i }) {
    // (Of the page's only when it has the very same skin. flat: without what was painted there pixel by pixel.)
    const isThere = page.skins?.some(one => same(one, skin)) && !!then?.skins?.[skin.id], look = lookFor(playing(source, mine).flat, skin.id), { palette } = withoutPlays(now).body, colorIn = tag => small(look.color(`@${tag}`, 0, 0, 0));
    const both = (one, its) => { const all = shownBy(one, its, i, skin.id); return [all, playing(one, its).design.skins[skin.id]?.ink ? shownBy(one, its, i, skin.id, true) : all]; };
    const [there, flatThere] = isThere ? both(page, play) : [], [here, flatHere] = both(source, mine);
    for (const [spot, ch] of was) {
      const { letter, limb, stays, may } = thingOf(ch), it = here.get(spot), had = there?.get(spot), wasPainted = had !== flatThere?.get(spot), isPainted = it !== flatHere.get(spot), color = plain.get(spot);
      const says = letter && Object.hasOwn(palette, letter) ? colorIn(letter) : stays ? colorIn(limb) : null, isPlain = it === color && !isPainted;
      if (it === had || (it === says && !wasPainted && !isPainted)) count('asInSkin');
      else if (isPlain && ((!letter && !stays) || (stays && may !== small(before[ch])) || eyes.has(ch))) count('plainInSkin');
      else wrong(`${where}, skin ${Number(skin.id.slice(3))}: ${spot} is ${it}${isPainted ? ' (painted)' : ''}, and was ${had}${wasPainted ? ' (painted)' : ''}${says ? `, and the companion's is ${says}` : ''}`, true);
    }
  }
}

// The simplest way to put the two together, to hold a refusal against: a letter that has the same name in the drawing is that letter, any other
// gets one of its own, in the color it shows, and goes along with whatever it went along with, as far as that is there by its name.
function simplest(body, page) {
  const { plays, picks, pointerOn, follows: gone, ...rest } = draw.withSkins(body, page.skins ?? []), drawn = drawnIn(body), then = made(page).design, shows = then ? shownColors(page, then) : page.colors, were = then ? followsNow(page, then.body) : page.follows ?? {}, onPage = drawnIn(page);
  const colors = Object.fromEntries([...drawn].map(ch => [ch, body.colors[ch]])), names = Object.fromEntries([...drawn].filter(ch => body.names?.[ch]).map(ch => [ch, body.names[ch]])), follows = {}, to = {};
  const found = ch => [...drawn].find(one => body.names?.[one] && body.names[one] === page.names?.[ch]), limbs = limbColors(made(body).design.body);
  for (const ch of new Set(page.plays?.flatMap(play => play.pictures.flatMap(({ art }) => [...art.join('').replaceAll('.', '')])))) {
    const goal = were[ch] ?? (onPage.has(ch) ? ch : undefined), its = goal?.length === 1 ? found(goal) : undefined, isLimb = goal?.length > 1 && limbs[goal] && [page, body].every(one => one.front[/^(legs|feet)$/.test(goal) ? 'legs' : 'arms'].how === 'added');
    if (its && onPage.has(ch) && goal === ch) { to[ch] = its; if (were[ch]) follows[its] = its; continue; }
    const letter = [ch, ...PAINT_LETTERS].find(one => !Object.hasOwn(colors, one));
    if (!letter) return { problem: 'colors' };
    to[ch] = letter; colors[letter] = its ? colors[its] : isLimb ? limbs[goal].slice(0, 7).toLowerCase() : shows[ch].slice(0, 7).toLowerCase(); names[letter] = newColorName();
    if (its || isLimb) follows[letter] = its ?? goal;
  }
  return { source: cleanSource({ ...rest, colors, ...(Object.keys(names).length && { names }), ...(page.plays && { plays: page.plays.map(play => inPlayLetters(play, to)) }), ...(Object.keys(follows).length && { follows }), picks: page.picks, ...(page.pointerOn && { pointerOn: true }) }) };
}

// Was there nothing to refuse, as the simplest way keeps every rule with these two?
const isNeedless = (body, page) => { const { source } = simplest(body, page); return !!source && !faultsOf(body, page, source).length; };

const few = faults => (faults.length > 6 ? [...faults.slice(0, 6), `and ${faults.length - 6} more`] : faults);
// Joined, held against the rules. Neither of the two is changed (they are frozen).
function joined(body, page, what, tally) {
  whole(body); whole(page);
  const answer = joinPlays(body, page, NAME);
  assert.deepEqual(Object.keys(answer), [answer.source ? 'source' : 'problem'], `${what}: one of the two`);
  if (answer.problem) return answer;
  frozen(answer.source);
  assert.deepEqual(few(faultsOf(body, page, answer.source, tally)), [], what);
  return answer;
}

// ---------- one after the other, as a person does it ----------
const pebble = used(painted), plain = used(painted, { skins: 0 }), withArms = used(ready), floating = used(jelly), many = used(pictured(40), { skins: 1 }), bitten = used(bit, { skins: 1 }), twoArms = used(colorful);
const companions = { pebble, plain, withArms, floating, bitten, twoArms };
const mainOf = source => source.colors[mostOf(source)].toLowerCase(), squaresOf = (source, color) => { const ch = letterOf(source, color); return source.front.art.flatMap((row, r) => [...row].flatMap((it, c) => (it === ch ? [[c, r]] : []))); };
const undone = (source, ...steps) => { const history = createHistory(source); for (const step of steps) if (typeof step === 'string') history[step](); else history.push(step(history.now())); return history.now(); };
const drawingDoes = {                                          // in the drawing editor
  'nothing': one => one,
  'a hat in a new color': one => stroke(one, HAT, GOLD),
  'a hat in a color it has': one => stroke(one, HAT, mainOf(one)),
  'a hat in the color of a star that only an animation has': one => stroke(one, HAT, RED),
  'its body in another color': one => recolor(one, mainOf(one), VIOLET),
  'its belly in another color': one => recolor(one, PINK, GOLD),
  'its body and its belly change colors': one => { const was = mainOf(one); return recolor(recolor(one, was, VIOLET), PINK, was); },
  'its belly gone': one => stroke(one, squaresOf(one, PINK), null),
  'its belly painted over with its body': one => stroke(one, squaresOf(one, PINK), mainOf(one)),
  'its belly made one with its body': one => mergeColors(one, letterOf(one, PINK), mostOf(one)),
  'its belly gone, and painted again just the same': one => { const at = squaresOf(one, PINK); return stroke(stroke(one, at, null), at, PINK); },
  'all of its body painted over': one => stroke(one, squaresOf(one, mainOf(one)), GOLD),
  'a hat, undone, done again, another color, undone': one => undone(one, now => stroke(now, HAT, GOLD), 'undo', 'redo', now => recolor(now, mainOf(now), VIOLET), 'undo'),
  'another color, undone': one => undone(one, now => recolor(now, mainOf(now), VIOLET), 'undo'),
  'more paper at both sides, and a pixel further on': one => shift(resize(one, 'front', { left: 1, right: 1 }), 'front', 1, 0),
  'a side of its own': one => stroke(setSide(one, { from: 'drawn' }), [[4, 3], [5, 3]], GOLD, 'side'),
  'a pasted piece': one => looked(lay(one, 'front', { cells: [[0, 0, GOLD], [1, 0, PINK], [0, 1, TEAL]] }, [5, 0]), one),
  'no arms': one => setPart(one, 'front', 'arms', { how: 'none' }),
  'ready arms in another place': one => setPart(one, 'front', 'arms', { ...ARMS, row: 7 }),
  'arms it colors itself, in another color than the ready ones': one => setPart(stroke(one, [[0, 6], [0, 7], [11, 6], [11, 7]], GOLD), 'front', 'arms', marked([0, 6, 0, 7], [11, 6, 11, 7])),
};
const pageDoes = {                                             // and meanwhile with its animations and choices
  'another name for one': one => renamePlay(one, idAt(31), 'Jump'),
  'one more, with a color of its own': one => animate(one, 41, 'attack', { does: star(TEAL) }),
  'one more, as it stands': one => animate(one, 41, 'pointer'),
  'one gone': one => removePlay(one, idAt(32)),
  'all gone': one => [31, 32, 33].reduce((now, n) => removePlay(now, idAt(n)), one),
  'one twice, and the copy has a star': one => change(copied(one, 32, 42), 42, star(TEAL, [2, 1])),
  'a pixel in another color': one => change(one, 31, star(TEAL)),
  'the star in another color': one => change(one, 32, mixed(RED, TEAL)),
  'its body in another color in one of them': one => change(one, 33, mixed(mainOf(one), TEAL)),
  'one gone and made anew, so it is the last': one => animate(removePlay(one, idAt(31)), 31, 'idle', { way: 'hop' }),
  'one for another moment': one => change(one, 33, work => work.moment('idle')),
  'one switched off': one => pickPlay(one, idAt(31), false),
  'it sleeps as it does by itself': one => pickMove(one, 'sleep', null),
  'a ready way to sleep': one => pickMove(one, 'sleep', 'sit'),
  'nothing now and then': one => pickMove(one, 'idle', []),
  'other ways to travel, in another order': one => pickMove(pickMove(one, 'travel', ['teleport', 'fly']), 'idle', [idAt(31), 'peekaboo'].reverse()),
};
const everyPair = (does, acts, ask) => Object.entries(does).forEach(([drawn, edit], d) => Object.entries(acts).forEach(([done, act], a) => ask(drawn, edit, done, act, d, a)));
const later = new Map(), after = (one, step) => { const known = later.get(one) ?? later.set(one, new Map()).get(one); if (!known.has(step)) known.set(step, whole(step(one))); return known.get(step); };
// How many pixels of each color one of its pictures has, as it plays.
function tints(source, n, { skin = 'original', i = 0 } = {}) {
  const count = {};
  for (const color of shownBy(source, source.plays.find(({ id }) => id === idAt(n)), i, skin).values()) count[color] = (count[color] ?? 0) + 1;
  return count;
}
const mustJoin = (body, page, what, tally) => joined(body, page, what, tally).source ?? assert.fail(`${what}: refused, ${joinPlays(body, page, NAME).problem}`);

// (These have a test of their own below, for the companions that can't be joined then. Elsewhere it may refuse only what the simplest way
// can't do either.)
const ALONE = /painted again just the same|a pixel further on|ready arms in another place/;
test('whatever is colored, with whatever is done on its page meanwhile', t => {
  const refused = [], known = [], tally = {}, names = Object.keys(companions), { ALL } = process.env;      // (ALL=pebble: every pair with that one)
  let asked = 0;
  everyPair(drawingDoes, pageDoes, (drawn, edit, done, act, d, a) => {
    if (!ALL && (d + a) % 2) return;
    const name = ALL ?? names[(d + (a >> 1)) % names.length], what = `${name}, ${drawn}; ${done}`, [body, page] = [after(companions[name], edit), after(companions[name], act)], { problem } = joined(body, page, what, tally);
    asked++;
    if (problem) (ALONE.test(drawn) || !isNeedless(body, page) ? known : refused).push(`${what}: ${problem}`);
  });
  t.diagnostic(`${asked} asked, ${refused.length + known.length} refused${known.map(one => `\n  ${one}`).join('')}\n  pixels: ${JSON.stringify(tally)}`);
  assert.deepEqual(refused, []);
});

// With nothing done on the page, compare the pictures even if letters changed or a connection went away.
function asSeen(source) {
  const colors = shownColors(source, made(source).design), skins = ['original', ...(source.skins ?? []).map(one => one.id)];
  return { picks: source.picks, pointerOn: source.pointerOn, plays: source.plays.map((play) => ({
    ...play, pictures: play.pictures.map(({ art, ...rest }, i) => ({
      ...rest, art: art.map(row => [...row].map(ch => ch === '.' ? '.' : small(colors[ch]))),
      shown: skins.map(id => shownBy(source, play, i, id)),
    })),
  })) };
}
const isDrawing = (...those) => {
  const others = [];
  for (const [names, edits] of those) for (const name of names) for (const drawn of edits) {
    const body = after(companions[name], drawingDoes[drawn]), { source, problem } = joined(body, companions[name], `${name}, ${drawn}`);
    if (!source) others.push(`${name}, ${drawn}: ${problem}`);
    else assert.deepEqual(asSeen(source), asSeen(body), `${name}, ${drawn}`);
  }
  assert.deepEqual(others, []);
};
const ERASED = Object.keys(drawingDoes).filter(drawn => /belly gone|painted over/.test(drawn)), NO_ARMS = ['no arms', 'arms it colors itself, in another color than the ready ones'], ARMS_MOVED = ['ready arms in another place', 'more paper at both sides, and a pixel further on'];
test('nothing done on its page: the same pictures and choices as in the drawing', () => {
  // (Of what became one with something else, its own copy says something else than the page.)
  const others = Object.keys(drawingDoes).filter(drawn => !ERASED.includes(drawn) && !/made one/.test(drawn));
  isDrawing([Object.keys(companions).filter(name => !/Arms/.test(name)), others], [['withArms', 'twoArms'], others.filter(drawn => ![...NO_ARMS, ...ARMS_MOVED].includes(drawn))]);
  // Also when somebody did something there and took it back.
  const back = whole(pickPlay(pickPlay(removePlay(animate(pebble, 41, 'attack', { does: star(TEAL) }), idAt(41)), idAt(33), false), idAt(33))), hat = after(pebble, drawingDoes['a hat in a new color']);
  assert.deepEqual(back, pebble);
  assert.deepEqual(asSeen(mustJoin(hat, back, 'there and back')), asSeen(hat));
});
test('nothing done on its page, and a color or the arms are gone: the same pictures and choices', () => isDrawing([['pebble', 'plain'], ERASED], [['withArms', 'twoArms'], NO_ARMS]));
// A person would see: a companion with ready arms and a skin that colors them, moved by one pixel in the drawing: it can't be joined, though
// nothing was done on its page.
test('nothing done on its page, and its ready arms are somewhere else in the drawing: the drawing itself', () => isDrawing([['withArms', 'twoArms'], ARMS_MOVED]));
// A person would see: its arms are gold now, and still brown in every animation, though nothing was done on its page (in the drawing's own copy
// they are gold there too).
test('ready arms or legs in another color, nothing done on its page: the drawing itself', () => {
  for (const [part, value] of [['arms', { ...ARMS, color: GOLD }], ['legs', { how: 'added', cols: [3, 7], color: GOLD, length: 2 }]]) {
    const body = whole(setPart(withArms, 'front', part, value)), source = mustJoin(body, withArms, `gold ${part}`);
    assert.deepEqual([part, tints(source, 33)[GOLD]], [part, tints(body, 33)[GOLD]]);
    assert.deepEqual(asSeen(source), asSeen(body));
  }
});

test('a wrong answer is noticed', () => {
  const body = whole(stroke(recolor(pebble, BLUE, VIOLET), HAT, GOLD)), page = whole(animate(pickMove(pebble, 'walk', 'waddle'), 41, 'attack', { does: star(TEAL) })), source = mustJoin(body, page, 'right'), gold = letterOf(source, GOLD), plays = source.plays;
  const drawnAs = (n, from, to) => plays.map((play, i) => (i === n ? { ...play, pictures: play.pictures.map(one => ({ ...one, art: one.art.map(row => row.replace(from, to)) })) } : play));
  const wrong = {
    'its old animations': body, 'the page as it is': page, 'a skin less': removeSkin(source, idAt(22)), 'a choice less': pickMove(source, 'walk', null), 'another order': { ...source, plays: [plays[1], plays[0], ...plays.slice(2)] },
    'one pixel of a picture': { ...source, plays: drawnAs(3, 'B', gold) }, 'all of the belly in the animations': { ...source, plays: drawnAs(0, /P/g, 'B') }, 'the old color': { ...source, colors: { ...source.colors, B: BLUE } },
    'another name for a color': { ...source, names: { ...source.names, B: 'abc123' } }, 'the arms go along with the body': { ...source, follows: { ...source.follows, L: 'B' } },
  };
  assert.deepEqual(Object.keys(wrong).filter(what => !faultsOf(body, page, wrong[what]).length), []);
});

test('its body and its belly change colors: in the animations too, and each stays what it is in a skin', () => {
  const body = whole(drawingDoes['its body and its belly change colors'](pebble)), page = whole(animate(pebble, 41, 'attack', { does: star(TEAL) })), source = mustJoin(body, page, 'changed');
  const [was, is] = [page, source].map(one => tints(one, 41));
  assert.deepEqual([is[VIOLET], is[BLUE], is[PINK], is[TEAL]], [was[BLUE], was[PINK], undefined, 1]);
  assert.deepEqual(tints(source, 41, { skin: idAt(22) })[GOLD], 2, 'what is painted on its face in a skin');
});

test('a letter that is something else by now: the belly in the animation stays a belly', () => {
  const start = whole(pageDoes['all gone'](plain)), page = whole(animate(start, 41, 'attack', { does: star(RED) })), was = letterOf(start, PINK), free = [...PAINT_LETTERS].filter(ch => !Object.hasOwn(start.colors, ch));
  // (A new color gets the first letter that is free and no skin knows: so many others first that the hat gets the belly's.)
  let body = start;
  free.slice(0, free.findIndex(ch => ch > was)).forEach((_, i) => { body = stroke(body, [[2 + (i % 8), 8 + Math.floor(i / 8)]], `#${(0x40a000 + i).toString(16)}`); });
  body = whole(stroke(stroke(body, BELLY, null), HAT, TEAL));
  assert.equal(letterOf(body, TEAL), was);
  const count = tints(mustJoin(body, page, 'another thing'), 41);
  assert.deepEqual([count[PINK], count[TEAL], count[RED]], [4, undefined, 1]);
});

test('a color that one animation was given there stays, whatever the body gets', () => {
  const page = whole(change(pebble, 33, mixed(BLUE, TEAL))), body = whole(recolor(pebble, BLUE, VIOLET)), source = mustJoin(body, page, 'its own');
  assert.deepEqual([tints(source, 33)[TEAL], tints(source, 33)[VIOLET], tints(source, 31)[VIOLET]], [tints(page, 33)[TEAL], undefined, tints(page, 31)[BLUE]]);
});

test('choices exactly as they are there: an empty list, none, a ready move, their order, playing with the pointer', () => {
  const mine = whole(pickMove(pickMove(animate(pebble, 43, 'pointer'), 'walk', 'waddle'), 'travel', ['teleport'])), body = after(pebble, drawingDoes['a hat in a new color']), hatOn = whole(stroke(mine, HAT, GOLD));
  const pages = [pebble, mine, pickMove(pebble, 'idle', []), pickMove(pebble, 'dance', []), pickMove(pickMove(pebble, 'dance', null), 'sleep', null), pickMove(pebble, 'sleep', 'bed'), pickMove(animate(pebble, 44, 'idle'), 'idle', [idAt(44), 'peekaboo', idAt(31)]), pickMove(pebble, 'no', ['fight.duel']), pickMove(pebble, 'pointer', idAt(43))];
  for (const page of pages) for (const one of [body, hatOn]) {
    const source = mustJoin(one, whole(page), 'choices');
    assert.deepEqual([source.picks, source.pointerOn, Object.hasOwn(source, 'pointerOn')], [page.picks, page.pointerOn, Object.hasOwn(page, 'pointerOn')]);
    assert.deepEqual(Object.fromEntries(Object.entries(source.picks).map(([as, value]) => [as, JSON.stringify(value)])), Object.fromEntries(Object.entries(page.picks).map(([as, value]) => [as, JSON.stringify(value)])));
  }
});

test('all animations gone there, or none in the drawing, or as many as there can be', () => {
  const none = whole(pageDoes['all gone'](pebble)), hat = one => whole(stroke(one, HAT, GOLD));
  const bare = mustJoin(hat(pebble), none, 'none left');
  assert.deepEqual([bare.plays ?? [], bare.follows ?? {}, Object.keys(bare.colors).length], [[], {}, Object.keys(hat(none).colors).length], 'and nothing of them stays');
  mustJoin(hat(none), pebble, 'the drawing has none');
  let full = pebble;
  for (let n = 50; full.plays.length < MOST.plays; n++) full = n % 3 ? copied(full, 32, n) : animate(full, n, n % 2 ? 'idle' : 'dance', { pick: false });
  const others = whole(animate(animate(none, 71, 'dance'), 72, 'walk', { way: 'walk' }));
  assert.equal(mustJoin(hat(others), whole(full), 'sixteen').plays.length, MOST.plays);
  assert.equal(mustJoin(hat(full), others, 'two of its own').plays.length, 2);
  // (No step there gets this far.)
  const over = { ...full, plays: [...full.plays, { ...full.plays[0], id: idAt(99) }] };
  assert.deepEqual(joinPlays(hat(pebble), over, NAME), { problem: 'most' });
});

test('one that floats, and flies; and from the side somebody colored', () => {
  const flying = whole(animate(floating, 41, 'fly', { way: 'fly' })), sided = whole(stroke(setSide(pebble, { from: 'drawn' }), [[4, 3], [5, 3]], GOLD, 'side')), walking = whole(animate(sided, 41, 'walk', { way: 'walk', view: 'side' }));
  assert.ok(flying.plays.some(({ as }) => as === 'fly') && walking.plays.some(({ view }) => view === 'side'));
  for (const [body, page] of [[recolor(floating, BLUE, VIOLET), flying], [stroke(floating, [[3, 0]], GOLD), flying], [setKind(floating, 'legs'), flying], [recolor(sided, GOLD, TEAL), walking], [stroke(sided, [[5, 6]], RED, 'side'), walking], [setSide(sided, { from: 'front' }), walking]]) mustJoin(whole(body), page, 'seen so');
  assert.equal(tints(mustJoin(whole(recolor(sided, GOLD, TEAL)), walking, 'from the side'), 41)[TEAL], tints(walking, 41)[GOLD]);
});

test('its animations got what was colored too, in the drawing: those of the page count', () => {
  const next = whole(stroke(pebble, [[5, 6], [6, 6]], RED)), carry = openCarry(pebble, { build });
  let answer;
  while (!answer) answer = carry.look(next, 50);
  const body = whole(answer.source ?? next), page = whole(renamePlay(pebble, idAt(31), 'Jump'));
  assert.ok(tints(body, 33)[RED], 'they have it there');
  assert.equal(tints(mustJoin(body, page, 'carried'), 33)[RED], undefined);
});

test('a companion from a picture with many colors, up to the last letter', t => {
  const page = whole(change(animate(many, 41, 'attack', { does: star('#0badf0') }), 31, star('#0badf1'))), free = MOST.colors - Object.keys(many.colors).length, spots = many.front.art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === mostOf(many) ? [[c, r]] : [])));
  const answers = [];
  for (let n = 0; n <= free; n += n < free - 3 ? 5 : 1) {
    let body = many;
    for (let i = 0; i < n; i++) body = paint(body, 'front', [many.front.art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [[c, r]] : [])))[i]], `#${(0x505000 + i).toString(16)}`);
    const answer = joined(whole(looked(body, many)), page, `${n} more`), left = MOST.colors - drawnIn(body).size;
    answers.push(`${left} left: ${answer.problem ?? 'joined'}`);
    // (Three of its pixels have colors of their own: the star, and the two new ones.)
    assert.equal(answer.problem ?? null, left < 3 ? 'colors' : null, `${left} letters are left`);
  }
  t.diagnostic(answers.join(', '));
  assert.ok(spots.length);
});

test('too large for a file: refused, and just small enough: joined', () => {
  const sizeOf = source => bytesIn(writeMade({ design: { ...made(source).design, id: companionId }, source, built: true })), left = LIMITS.file - sizeOf(plain);
  let start = plain;
  for (const [i, share] of [[0, 0.33], [1, 0.33], [2, 0.32]]) start = addSkin(start, filler(Math.round(left * share), idAt(80 + i)));
  whole(start);
  assert.ok(hasRoom(start, NAME));
  const room = LIMITS.file - sizeOf(start), page = whole(animate(animate(animate(start, 41, 'attack'), 42, 'walk', { way: 'walk' }), 43, 'idle', { way: 'hop' })), body = whole(stroke(resize(start, 'front', { left: 8, right: 8, top: 16 }), Array.from({ length: 28 * 16 }, (_, i) => [i % 28, Math.floor(i / 28)]), GOLD));
  assert.ok(hasRoom(page, NAME) && hasRoom(body, NAME), `each has room by itself (${room} left)`);
  const mine = simplest(body, page).source, answer = joined(body, page, 'large');
  assert.equal(answer.problem ?? null, hasRoom(mine, NAME) ? null : 'large');
  assert.equal(hasRoom(mine, NAME), false);
  assert.equal(joined(whole(stroke(start, HAT, GOLD)), whole(renamePlay(start, idAt(31), 'Jump')), 'small').problem, undefined);
});

test('joined, and joined again: its page goes on, and the drawing does, from what came out or from where it was', () => {
  const steps = [
    [one => stroke(one, HAT, GOLD), one => animate(one, 41, 'attack', { does: star(TEAL) })],
    [one => recolor(one, mainOf(one), VIOLET), one => change(one, 32, mixed(RED, '#0badf0'))],
    [one => stroke(one, squaresOf(one, PINK), null), one => copied(one, 41, 45)],
    [one => recolor(one, GOLD, '#123456'), one => pickPlay(removePlay(one, idAt(33)), idAt(31), false)],
  ];
  for (const [name, one] of Object.entries(companions)) for (const goesOn of [true, false]) {
    let body = one, page = one;
    steps.forEach(([edit, act], i) => {
      body = whole(edit(body)); page = whole(act(page));
      const source = mustJoin(body, page, `${name}, round ${i + 1}${goesOn ? '' : ', the drawing from where it was'}`);
      assert.deepEqual(joinPlays(source, source, NAME).source, source, 'with itself it is itself');
      assert.deepEqual(mustJoin(body, source, 'the same once more'), source, 'and once more it is the same');
      page = source;
      if (goesOn) body = source;
    });
  }
});

// ---------- what a person does every day, and can't be joined ----------
const jump = one => renamePlay(one, idAt(31), 'Jump');
// Each of these companions, with edit() in the drawing and act() on its page, is joined.
function allJoin(named, edit, act = jump) {
  const refused = [];
  for (const [name, one] of Object.entries(named)) { const [body, page] = [whole(edit(one)), whole(act(one))], { problem } = joined(body, page, name); if (problem) refused.push(`${name}: ${problem}${isNeedless(body, page) ? ', though the simplest way does it' : ''}`); }
  assert.deepEqual(refused, []);
}
const skinsDone = { made: one => inColors(one, 24, { [mainOf(one)]: GOLD }), deleted: one => removeSkin(one, idAt(21)), 'colored anew': one => replaceSkin(one, skinned(one, 21, it => it.choose(mostOf(one), GOLD))) };
for (const [done, act] of Object.entries(skinsDone)) {
  const those = done === 'made' ? { plain, pebble, withArms, floating } : { pebble, withArms, floating };
  // A person would see: after this, nothing they do to an animation on its page comes together with their drawing any more, not even another name.
  test(`a skin was ${done} on its page meanwhile`, () => allJoin(those, one => one, one => jump(act(one))));
  // The same.
  test(`a skin was ${done} in the drawing meanwhile`, () => allJoin(those, act));
}
// A person would see: they painted all of the body gold, and then in its own color again. From then on the two can't be joined.
test('all of its body painted over, and again just as it was', () => allJoin({ plain, pebble, withArms, floating, twoArms }, one => { const at = squaresOf(one, mainOf(one)); return stroke(stroke(one, at, GOLD), at, mainOf(one)); }));
// A person would see: of the one that floats, they erased the belly and painted it once more, and the two can't be joined.
test('its belly gone, and painted again just the same', () => allJoin({ plain, pebble, withArms, floating, twoArms }, drawingDoes['its belly gone, and painted again just the same']));
// The same as without anything done on its page: with a skin that colors the ready arms, it can't be joined.
test('ready arms, and the drawing is a pixel further on, or larger, or has its arms lower', () => {
  for (const edit of [one => shift(one, 'front', 1, 0), one => resize(one, 'front', { left: 1, right: 1 }), drawingDoes['ready arms in another place']]) allJoin({ plain: used(ready, { skins: 0 }), withArms, twoArms }, edit);
});
test('a companion from before colors had names, without skins', () => {
  const one = used(old, { skins: 0 });
  assert.ok(Object.keys(one.colors).some(ch => !one.names?.[ch]));
  for (const edit of [drawingDoes['a hat in a new color'], drawingDoes['its belly gone'], now => now]) allJoin({ old: one }, edit, pageDoes['one more, with a color of its own']);
  // (Nothing says for sure that a color without a name is the same one, so its animations stay as they are.)
  assert.equal(tints(mustJoin(whole(recolor(one, BLUE, VIOLET)), whole(jump(one)), 'in another color'), 33)[VIOLET], undefined);
});
// A person would see: a companion they made some time ago, with a skin: a hat in the drawing and another name for an animation can't be joined.
test('a companion from before colors had names, with a skin', () => allJoin({ old: used(old, { skins: 1 }) }, drawingDoes['a hat in a new color']));

// The star of an animation gets the very color the body has now: in a skin nobody can tell the two apart, so it isn't joined.
test('what can\'t be told is refused as a whole', () => {
  const body = whole(recolor(pebble, BLUE, TEAL)), page = whole(animate(pebble, 41, 'attack', { does: star(TEAL) }));
  assert.deepEqual(joined(body, page, 'the same color'), { problem: 'unsure' });
  assert.ok(faultsOf(body, page, simplest(body, page).source).length, 'the star would be as the body in a skin');
  assert.ok(mustJoin(whole(recolor(plain, BLUE, TEAL)), whole(animate(plain, 41, 'attack', { does: star(TEAL) })), 'without skins it can be'));
});

// ---------- by chance ----------
const PALETTE = [BLUE, PINK, RED, GREEN, GOLD, TEAL, '#8b5a2b', '#1f78c2'];
function byChance(seed) {
  const random = randomFrom(seedOf(seed)), below = n => Math.floor(random() * n), one = list => list[below(list.length)], chance = p => random() < p;
  return { below, one, chance };
}
// One thing somebody does to the drawing, and one on the companion's page. n: a number nothing has yet, for an id.
function drawingStep(now, { below, one, chance }, n) {
  const { art } = now.front, spot = () => [below(art[0].length), below(art.length)], squares = () => Array.from({ length: 1 + below(6) }, spot), letters = [...drawnIn(now)], ch = one(letters), color = one(PALETTE);
  const all = art.flatMap((row, r) => [...row].flatMap((it, c) => (it === ch ? [[c, r]] : [])));
  return one([
    () => stroke(now, squares(), color), () => stroke(now, squares(), color), () => stroke(now, squares(), null),
    () => looked(fill(now, 'front', spot(), color), now),
    () => stroke(now, all, one([color, null])),                // all of one color painted over, or gone
    () => stroke(stroke(now, all, null), all, now.colors[ch]), // ... and painted once more just as it was
    () => changeColor(now, ch, color), () => changeColor(now, ch, `#${(0x100000 + below(0xe00000)).toString(16)}`), () => changeColor(changeColor(now, ch, color), one(letters), now.colors[ch]),
    () => mergeColors(now, ch, one(letters)),
    () => setPart(now, 'front', 'arms', one([{ ...ARMS, color }, { how: 'none' }, { how: 'auto', boxes: [] }, { ...ARMS, only: 'left', color }])),
    () => setKind(now, one(['legs', 'noLegs', 'floats'])),
    () => looked(move(now, 'front', [2, 2, 6, 6], one([-1, 1]), 0), now), () => shift(now, 'front', one([-1, 1]), 0), () => resize(now, 'front', { left: 1, right: 1 }),
    () => setSide(now, one([{ from: 'plain' }, { from: 'drawn' }])),
    () => (now.skins?.length ? removeSkin(now, one(now.skins).id) : now), () => anySkin(now, n, { one, chance, below }),
  ])();
}
function anySkin(now, n, { one, below }) {
  if (!made(now).design) return now;
  const json = skinned(now, n, it => { it.choose(one([...drawnIn(now)]), one(PALETTE)); it.choose(one([...drawnIn(now)]), `#${(0x100000 + below(0xe00000)).toString(16)}`); });
  return json.problem ? now : addSkin(now, json);
}
const MOVES = { walk: ['waddle', 'hop'], sleep: ['sit', 'bed'], attack: ['bite', 'stomp'], idle: [['peekaboo'], []], travel: [['teleport'], []] };
function pageStep(now, { below, one, chance }, n) {
  const { plays = [] } = now, play = plays.length ? one(plays) : null, number = play && Number(play.id.slice(3)), color = one(PALETTE), as = one(['idle', 'dance', 'sleep', 'attack', 'walk']), moment = one(Object.keys(MOVES));
  const paints = work => { const { pictures } = work.row(); for (let k = 1 + below(3); k > 0; k--) { const i = below(pictures.length), { art } = pictures[i]; work.show(i); work.choose(color); work.press([below(art[0].length), below(art.length)]); } };
  if (!made(now).design) return now;
  return one([
    () => animate(now, n, as, { way: one(['still', 'hop', 'walk']), ...(chance(0.3) && { pick: false }), ...(chance(0.7) && { does: paints }) }),
    () => animate(now, n, as, { does: paints }),
    () => (play ? change(now, number, paints) : now),
    () => (play ? change(now, number, work => mixed(one(work.colors().own)[1], color)(work)) : now),
    () => (play && plays.length < MOST.plays ? copied(now, number, n) : now),
    () => (play ? removePlay(now, play.id) : now),
    () => (play ? renamePlay(now, play.id, `Called ${n}`) : now),
    () => (play ? pickPlay(now, play.id, chance(0.5)) : now),
    () => pickMove(now, moment, one([null, ...MOVES[moment]])),
    () => anySkin(now, n, { one, below }),
  ])();
}

test(`${RUNS} companions by chance, joined and joined again`, t => {
  const starts = [painted, ready, jelly, bit, used(painted, { skins: 1 }), used(ready), used(jelly), used(bit), used(pictured(40), { skins: 1 })].map(source => (source.names ? source : begun(source)));
  const tally = {}, refused = {}, known = {}, needless = [];
  let asked = 0;
  for (let seed = SEED; seed < SEED + RUNS; seed++) {
    const q = byChance(`joined ${seed}`), { below, one, chance } = q;
    let body = one(starts), page = body, n = 100;
    for (let round = 0; round < 1 + below(3); round++) {
      const history = createHistory(body);
      for (let k = below(6); k > 0; k--) if (chance(0.15)) history.undo(); else { const next = drawingStep(history.now(), q, n++); if (next !== history.now()) history.push(next); }
      body = history.now();
      for (let k = below(4); k > 0; k--) page = pageStep(page, q, n++);
      if (!made(body).design) { body = page; continue; }
      const what = `SEED=${seed} RUNS=1, round ${round + 1}`, { source, problem } = joined(body, page, what, tally);
      asked++;
      if (problem) {
        // Held against the simplest way: does that one keep every rule here?
        const why = !isNeedless(body, page) ? 'the simplest way fails too' : same(body.skins ?? [], page.skins ?? []) ? 'the simplest way does it' : 'the simplest way does it, skins differ';
        refused[problem] = (refused[problem] ?? 0) + 1; known[why] = (known[why] ?? 0) + 1;
        if (why === 'the simplest way does it') needless.push(`${seed}.${round + 1}`);
        if (chance(0.5)) page = body; else body = page;
        continue;
      }
      page = source;
      if (chance(0.6)) body = source;
    }
  }
  t.diagnostic(`${asked} asked, refused: ${JSON.stringify(refused)}; ${JSON.stringify(known)}\n  the same skins, and refused where the simplest way does it: ${needless.join(' ')}\n  pixels: ${JSON.stringify(tally)}`);
  assert.ok(asked > RUNS);
});
