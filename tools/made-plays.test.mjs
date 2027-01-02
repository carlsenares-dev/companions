// The animations somebody drew for a companion of their own: in its source (engine/made-source.js, maker/source.js), laid into
// what is built from it (maker/plans/plays.js), and in its files (engine/made-file.js, maker/room.js, maker/drafts.js).
//   node --test tools/made-plays.test.mjs        RUNS=5000 for more companions by chance, SEED=100 for others
import { pretendRuntime } from './lib/pretend-runtime.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { colorOf } from '../engine/pixels.js';
import { cleanDesign } from '../engine/design-check.js';
import { withoutPlays } from '../engine/lay-plays.js';
import { LIMITS, bytesIn, isMadeId, newMadeId, readDraft, readKept, readMade, withId, writeDraft, writeMade } from '../engine/made-file.js';
import { MADE_DEFAULTS } from '../engine/made-moves.js';
import { LIMBS } from '../engine/own-file.js';
import { withPlays } from '../engine/plays.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { openColoring } from '../maker/coloring.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { emptied, flipped, laid, moved, pieceAt, pieceOf } from '../maker/editor/selection.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import { hasRoom } from '../maker/room.js';
import * as change from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { STRINGS } from '../ui/strings.js';
import { anySource, anyWalker, drawing, marked, NONE, unnamed } from './lib/drawn-sources.mjs';
import { earlierApp } from './lib/earlier-app.mjs';
import { pretendHost, windowOn } from './lib/kept-window.mjs';
import { animated, anyPlays, everyMoment, flat, given, heaviest, playId } from './lib/made-plays.mjs';
import { anySkin, coloredFor, filler, skinId } from './lib/made-skins.mjs';

const { addSkin, cleanSource, createHistory, keepPlay, MOST, PAINT_LETTERS, pickedOf, playToOpen, removePlay, renamePlay, replaceSkin } = change;
const RUNS = Number(process.env.RUNS) || 150, SEED = Number(process.env.SEED) || 0;
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const ID = 'my-000000007777';
const FIVE = ['bit', 'clawd', 'dachshund', 'jellyfish', 'lamp'].map(name => [name, frozen(cleanSource(JSON.parse(read(`./maker/${name}.json`))))]);
const bit = FIVE[0][1];
// (With an animation for every moment each can have, and one of its skins on it.)
const played = new Map(), withAll = source => { if (!played.has(source)) played.set(source, frozen(everyMoment(source))); return played.get(source); };

const fileOf = (source, { id = ID, name = 'Pebble' } = {}) => writeMade({ design: { id, ...build(source, { name }).design }, source, built: true });
const draftOf = (source, more) => writeDraft({ name: 'Pebble', source, ...more });
const readAgain = text => JSON.parse(text), opened = text => readMade(text, { source: true });
const changed = (text, does) => { const json = readAgain(text); does(json.source, json); return JSON.stringify(json); };

// ---------- in the source and in its files ----------

test('a source without animations is as it always was, to the letter', () => {
  for (const name of ['./maker/saved-free-1.json', './maker/saved-free-2.json']) {
    const text = read(name).trim(), file = opened(text);
    assert.equal(file.locked, undefined, name);
    assert.ok(!('plays' in file.source) && !('follows' in file.source));
    assert.equal(writeMade(file), JSON.stringify(readAgain(text)), name);
  }
  for (const [name, source] of FIVE) assert.ok(!('plays' in source) && !('plays' in build(source).design) && !('plays' in build(source)), name);
  const kept = readKept(read('./skin/saved-1.json'));
  assert.ok(!kept.problem && !kept.locked);
});

test('files with animations: written, read and written again they are the same, and nothing is locked', () => {
  for (const [name, source] of FIVE) {
    const all = withAll(source), text = fileOf(all), draft = draftOf(all), file = opened(text), kept = readDraft(draft);
    assert.deepEqual([file.locked, file.problem, kept.locked, kept.problem], [undefined, undefined, undefined, undefined], name);
    assert.deepEqual([file.source, kept.source], [all, all], name);
    assert.deepEqual([writeMade(file), writeDraft(kept)], [text, draft], name);
    assert.ok(all.plays.length >= 4 && file.design.plays.length === all.plays.length, `${name}: ${file.design.plays.length} of ${all.plays.length}`);
  }
});

test('what a file may hold of animations, and that everything else locks both files', () => {
  const one = given(bit, animated(bit, 'walk', 1)), source = frozen(given(one, animated(one, 'idle', 2))), text = fileOf(source), draft = draftOf(source), [first, second] = source.plays;
  const both = does => [opened(changed(text, does)), readDraft(changed(draft, does))];
  const locks = (does, expected, why) => { for (const file of both(does)) {
    assert.equal(file.locked, true, why);
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(file.source[key], value, `${why}: ${key}`);
  } };
  const opens = (does, why) => { for (const file of both(does)) assert.deepEqual([file.locked, file.problem], [undefined, undefined], why); };
  locks(s => { s.plays[0].later = 1; }, { plays: [first, second] }, 'a field nobody knows');
  locks(s => { s.plays[0].pictures[0].shine = 1; }, { plays: [first, second] }, 'one in a picture');
  locks(s => { s.plays[1].id = 'hop'; }, { plays: [first] }, 'an id of ours');
  locks(s => { s.plays[1].id = s.plays[0].id; }, { plays: [first] }, 'the same id twice');
  locks(s => { s.plays[1].as = 'other'; }, { plays: [first] }, 'a moment nobody can draw for');
  locks(s => { s.plays[0].pictures.length = 1; }, { plays: [second] }, 'a walk of one picture');
  locks(s => { s.plays[0].pictures[1].art[0] = s.plays[0].pictures[1].art[0].replace(/./, '\u00c2'); }, { plays: [second] }, 'a letter that has no color here');
  locks(s => { s.plays.splice(1, 0, null, 5, 'x', []); }, { plays: [first, second] }, 'what is no animation');
  locks(s => { s.plays = { 0: s.plays[0] }; }, { plays: undefined }, 'no list');
  const skin = coloredFor(bit, 1);
  locks(s => { s.skins = [{ ...skin, id: first.id }]; }, { plays: [second] }, 'the id of a skin');
  opens(s => { s.skins = [skin]; }, 'beside a skin');
  opens(s => { s.plays = []; delete s.follows; s.picks = {}; }, 'an empty list says nothing that could be lost');
  // How many there can be.
  assert.equal(MOST.plays, 16);
  const many = n => s => { s.plays = Array.from({ length: n }, (_, i) => ({ ...second, id: playId(i) })); };
  opens(many(16), 'sixteen');
  // A dance: any number of them, and none of the numbers that others have.
  const { times, ...rest } = second, dance = more => s => { s.plays[1] = { ...rest, as: 'dance', ...more }; };
  opens(dance(), 'a dance');
  for (const more of [{ times }, { stride: 3 }, { hit: 0 }]) locks(dance(more), { plays: [first, { ...rest, as: 'dance' }] }, `a dance with ${Object.keys(more)}`);
  const lasts = (...all) => ({ back: undefined, pictures: all.map(ms => ({ ...rest.pictures[0], ms })) });
  opens(dance(lasts(4000, 4000)), 'eight seconds');
  locks(dance(lasts(4000, 4001)), { plays: [first] }, 'a dance that lasts longer');
  opens(s => { s.plays = Array.from({ length: 16 }, (_, i) => ({ ...rest, as: 'dance', id: playId(i) })); }, 'sixteen dances');
  locks(s => { s.plays = Array.from({ length: 17 }, (_, i) => ({ ...rest, as: 'dance', id: playId(i) })); }, { plays: Array.from({ length: 16 }, (_, i) => ({ ...rest, as: 'dance', id: playId(i) })) }, 'one dance too many');
  locks(many(17), { plays: Array.from({ length: 16 }, (_, i) => ({ ...second, id: playId(i) })) }, 'one too many');
  // What a letter was.
  opens(s => { s.follows = { B: 'B', K: 'handsR', E: 'legs' }; }, 'a letter of its own, or a limb');
  for (const [follows, left, why] of [[{ B: 'K', '\u00c2': 'B' }, { B: 'K' }, 'a letter that only a design has'], [{ B: '\u00c2' }, {}, 'one that follows such a letter'], [{ B: 'eye' }, {}, 'a part that is no limb'], [{ B: ['K', 'E'] }, {}, 'two things at once'], [{ Z: 'B' }, {}, 'a letter without a color'], [[], undefined, 'no map']]) {
    locks(s => { s.follows = follows; }, { follows: left }, why);
  }
});

test('what can be picked: one waits for its animation, and what can\'t be picked locks the file', () => {
  const text = fileOf(bit), draft = draftOf(bit), id = playId(1), both = picks => [opened(changed(text, s => { s.picks = picks; })), readDraft(changed(draft, s => { s.picks = picks; }))];
  for (const picks of [{ walk: id }, { fly: id }, { sleep: id }, { attack: id }, { idle: [id] }, { idle: ['peekaboo', id, 'topple', playId(2)] }, { walk: 'waddle', fly: id, idle: Array.from({ length: 12 }, (_, i) => playId(i)) }, { dance: [] }, { dance: [id] }, { idle: [id], dance: Array.from({ length: 12 }, (_, i) => playId(i)) }]) for (const file of both(picks)) {
    assert.deepEqual([file.locked, file.problem, file.source.picks], [undefined, undefined, picks], JSON.stringify(picks));
    const { design, plays } = build(file.source, { name: 'Pebble' }), { walk, ...names } = picks.walk === 'waddle' ? picks : {};
    assert.ok(!('plays' in design) && !plays?.length, 'nothing is laid in');
    if (walk) assert.equal(design.moves.walk, 'waddle'); else if (!picks.idle?.includes('peekaboo')) assert.deepEqual(design, build(bit, { name: 'Pebble' }).design, 'it does what it does by itself');
    else assert.deepEqual(design.moves.idle, ['peekaboo', 'topple']);
  }
  for (const picks of [{ hop: id }, { pointer: id }, { win: id }, { lose: id }, { travel: ['leap', id] }]) for (const file of both(picks)) {
    assert.deepEqual([file.locked, file.problem, file.source.picks], [undefined, undefined, picks], JSON.stringify(picks));
    assert.equal(build(file.source).design.plays, undefined);
  }
  for (const [picks, left] of [[{ no: [id] }, { no: [] }], [{ fly: 'jetpack' }, {}], [{ fly: 'waddle' }, {}], [{ walk: 'my-1' }, {}], [{ idle: id }, {}], [{ walk: [id] }, {}],
    [{ dance: id }, {}], [{ dance: ['bounce', id] }, { dance: [id] }], [{ dance: ['dance.bounce'] }, { dance: [] }], [{ dance: ['peekaboo'] }, { dance: [] }],
    ...['idle', 'dance'].map(as => [{ [as]: Array.from({ length: 13 }, (_, i) => playId(i)) }, { [as]: Array.from({ length: 12 }, (_, i) => playId(i)) }])]) for (const file of both(picks)) {
    assert.deepEqual([file.locked, file.source.picks], [true, left], JSON.stringify(picks));
  }
});

test('"keep both" gives the companion another id and leaves its animations alone', () => {
  const text = fileOf(withAll(bit)), copy = withId(text, 'my-000000008888'), [one, other] = [text, copy].map(opened);
  assert.equal(copy, text.replace(ID, 'my-000000008888'));
  assert.equal(other.locked, undefined);
  assert.deepEqual([other.source, other.design.plays], [one.source, one.design.plays]);
});

// ---------- laid into the design ----------

const checked = design => cleanDesign({ id: ID, ...structuredClone(design) }, { made: true });
const whole = (source, why) => { const { design } = build(source, { name: 'Pebble' }), got = checked(design); assert.deepEqual([got.notes, got.design], [[], design], why); return design; };
const namesOnly = ({ plays, follows, ...source }) => ({ ...source, picks: Object.fromEntries(Object.entries(source.picks).map(([as, value]) => [as, Array.isArray(value) ? value.filter(one => !isMadeId(one)) : value]).filter(([, value]) => !isMadeId(value))) });
const notesOf = source => build(source, { name: 'Pebble' }).plays;
const idsIn = design => (design.plays ?? []).map(({ id }) => id);
// What one picture shows at rest: the color of every square, with the companion's eyes in it.
function shownIn(design, play, i) {
  const { body } = design, view = play.view === 'side' ? body.side : body, name = design.plays.find(({ id }) => id === play.id).steps[i][0], { art } = view.variants[name];
  const rig = buildCompanion(design, { view: play.view, face: 1, variant: name, bw: art[0].length, bh: art.length, leg: 0, eyes: 'center', armL: 'none', armR: 'none', legs: 'none', pace: 0, outfit: { head: 'none', body: 'none' } }, 0), look = lookFor(design);
  const left = Math.min(...rig.px.map(([c]) => c)), top = Math.min(...rig.px.map(([, r]) => r)), seen = new Map(rig.px.map(([c, r, tag]) => [`${c - left},${r - top}`, colorOf(tag, 0, 0, 0, look).toLowerCase()]));
  return seen;
}
const paintedIn = (art, colors) => { const all = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, colors[ch].toLowerCase()]]))), left = Math.min(...all.map(([c]) => c)), top = Math.min(...all.map(([, r]) => r)); return new Map(all.map(([c, r, color]) => [`${c - left},${r - top}`, color])); };
const sorted = map => [...map].sort(([a], [b]) => (a < b ? -1 : 1));

test('one for each moment: it is laid in, its pictures show what was painted, and the moves are as if nothing was picked there', () => {
  for (const [name, source] of FIVE) {
    const all = withAll(source), design = whole(all, name), { moves } = build(namesOnly(all), { name: 'Pebble' }).design;
    assert.deepEqual(notesOf(all), [], name);
    assert.deepEqual(idsIn(design), all.plays.map(({ id }) => id), name);
    assert.deepEqual(design.plays.map(({ as }) => as), [all.kind === 'floats' ? 'fly' : 'walk', 'sleep', 'attack', 'idle', 'idle', 'dance', 'dance'], name);
    assert.deepEqual(design.moves, moves, name);
    assert.deepEqual(withPlays({ id: ID, ...design }).moves, { ...moves, idle: [...moves.idle, ...all.picks.idle.filter(isMadeId).map(id => `${ID}.${id}`)], dance: all.picks.dance.map(id => `${ID}.${id}`) }, `${name}: as it runs`);
    const { plays, ...rest } = build(all, { name: 'Pebble' }).design, bare = build(namesOnly(all), { name: 'Pebble' }).design;
    assert.deepEqual(withoutPlays(design), bare, `${name}: and all else is as without them`);
    for (const play of all.plays) play.pictures.forEach(({ art }, i) => assert.deepEqual(sorted(shownIn(design, play, i)), sorted(paintedIn(art, all.colors)), `${name}: picture ${i} of ${play.name}`));
  }
});

test('an animation that isn\'t picked isn\'t laid in, and nothing is said of it', () => {
  const all = withAll(bit), { walk, idle, dance, ...picks } = all.picks, design = whole({ ...all, picks: { ...picks, idle: idle.slice(0, 2), dance: dance.slice(1) } });
  assert.deepEqual(idsIn(design), [1, 2, 3, 6].map(i => all.plays[i].id));
  assert.deepEqual(notesOf({ ...all, picks: {} }), []);
  assert.deepEqual(build({ ...all, picks: {} }).design, build({ ...bit, picks: {} }).design);
});

// A small one whose squares are easy to count: 8 wide, 8 high.
const SMALL = ['BBBBBBBB', 'BBBBBBBB', 'BKBBBBKB', 'BBBWWBBB', 'BBBWWBBB', 'BBBBBBBB', '.DD..DD.', '.DD..DD.'];
const small = ({ rows = SMALL, ...more } = {}) => frozen(drawing(rows, { kind: 'legs', legs: marked([1, 6, 2, 7], [5, 6, 6, 7]), eyes: marked([1, 2, 1, 2], [6, 2, 6, 2]), ...more }));
const having = (source, plays, picks, more) => { const next = { ...source, ...more, plays, picks }; assert.deepEqual(cleanSource(next), next, 'that is a source'); return next; };
// Pictures that all differ, each with one square that has another color.
const steps = (n, from = 0, rows = SMALL) => Array.from({ length: n }, (_, i) => rows.map((row, r) => (r === (from + i) % 6 && row[(from + i) % 8] !== 'D' ? `${row.slice(0, (from + i) % 8)}D${row.slice((from + i) % 8 + 1)}` : row)));

test('what can\'t play stays in the source with a note that says why, does what it does by itself there, and is back when it can', () => {
  const source = small(), tall = SMALL.map(row => `.${row}.`), odd = SMALL.map(row => `${row}.`), empty = SMALL.map(row => row.replace(/./g, '.'));
  const said = (play, picks = { [play.as]: play.as === 'idle' ? ['topple', play.id] : play.id }, of = source) => {
    const now = having(of, [play], picks), { moves, ...design } = whole(now);
    assert.deepEqual(moves, whole(namesOnly(now)).moves);
    assert.deepEqual(idsIn(design), notesOf(now).length ? [] : [play.id]);
    return notesOf(now).map(({ id, why }) => { assert.equal(id, play.id); return why; });
  };
  assert.deepEqual(said(flat('walk', [SMALL, tall].map(() => SMALL))), []);
  assert.deepEqual(said(flat('fly', [SMALL, SMALL])), ['kind']);
  assert.deepEqual(said(flat('sleep', [odd])), ['size']);
  assert.deepEqual(said(flat('sleep', [tall])), [], 'wider by one on both sides');
  assert.deepEqual(said(flat('attack', [SMALL, empty])), ['empty']);
  assert.deepEqual(said(flat('idle', [SMALL, empty])), ['empty']);
  // Another kind of body, and back.
  const walks = having(source, [flat('walk', [SMALL, SMALL], { n: 1 }), flat('fly', [SMALL.slice(0, 6), SMALL.slice(0, 6)], { n: 2 })], { walk: playId(1), fly: playId(2) }), floats = change.setKind(walks, 'floats', 2);
  assert.deepEqual([idsIn(whole(walks)), notesOf(walks)], [[playId(1)], [{ id: playId(2), why: 'kind' }]]);
  assert.deepEqual([idsIn(whole(floats)), notesOf(floats)], [[], [{ id: playId(1), why: 'kind' }, { id: playId(2), why: 'size' }]], 'its legs are a part of the body now, so the pictures it flew in are too low');
  assert.equal(floats.plays, walks.plays);
  // Its legs are taken off: then it flies as it was painted.
  const [first] = floats.plays, bare = having(small({ rows: SMALL.slice(0, 6), legs: NONE, kind: 'floats', colors: source.colors, height: 2 }), floats.plays, floats.picks);
  assert.deepEqual([idsIn(whole(bare)), notesOf(bare)], [[playId(2)], [{ id: first.id, why: 'kind' }]]);
});

test('a drawing that is a column wider: its animations wait, and play again when it is two wider or as it was', () => {
  // (The side that is made from the front is one column narrower.)
  const aside = SMALL.map(row => row.slice(1)), source = having(small(), [flat('sleep', [SMALL]), flat('idle', [SMALL, steps(1)[0]], { n: 2 }), flat('walk', [aside, aside], { n: 3, view: 'side' })], { walk: playId(3), sleep: playId(1), idle: [playId(2)] });
  const wider = change.paint(change.resize(source, 'front', { right: 1 }), 'front', [[8, 0]], '#3db4f5'), two = change.paint(change.resize(wider, 'front', { right: 1 }), 'front', [[9, 0]], '#3db4f5');
  assert.deepEqual(notesOf(wider), [3, 1, 2].map(n => ({ id: playId(n), why: 'size' })), 'in the order they are laid in');
  assert.deepEqual(whole(wider).moves.idle, whole({ ...wider, picks: {} }).moves.idle, 'with none of them it does what it does by itself');
  for (const now of [source, two]) assert.deepEqual([notesOf(now), idsIn(whole(now)), whole(now).moves.idle], [[], [3, 1, 2].map(playId), []]);
  // A side of its own that is wide in even: only what is seen from there.
  const own = change.setSide(source, { from: 'drawn', art: SMALL });
  assert.deepEqual([notesOf(own), idsIn(whole(own))], [[{ id: playId(3), why: 'size' }], [1, 2].map(playId)]);
});

test('for now and then: only its own when nothing else is picked, and as before as soon as none of them can play', () => {
  const source = small(), fits = flat('idle', [SMALL]), not = flat('idle', [SMALL.map(row => `${row}.`)], { n: 2 }), defaults = whole(source).moves.idle, idle = (...picks) => whole(having(source, [fits, not], { idle: picks })).moves.idle;
  assert.ok(defaults.length > 1);
  assert.deepEqual(idle(fits.id), []);
  assert.deepEqual(idle(not.id, fits.id), []);
  assert.deepEqual(idle('topple', fits.id), ['topple']);
  assert.deepEqual(idle(not.id), defaults);
  assert.deepEqual(idle('topple', not.id), ['topple']);
  assert.deepEqual(idle(playId(9)), defaults, 'one that isn\'t there');
  assert.deepEqual(idle(), [], 'nothing at all is something somebody can want');
  // (And a dance says nothing about it.)
  const dances = whole(having(source, [flat('dance', [SMALL])], { dance: [fits.id] }));
  assert.deepEqual([dances.moves.idle, dances.plays.map(({ as }) => as)], [defaults, ['dance']]);
  // Its own beside what it does by itself, then only its own, and back: each is right straight after the other.
  const both = [...defaults, fits.id];
  for (const picks of [both, [fits.id], both, [fits.id]]) assert.deepEqual(idle(...picks), picks === both ? defaults : [], picks.join());
});

test('too many together: the later one stays out, always the same one, and a smaller one after it still fits', () => {
  const source = small(), big = (as, n) => flat(as, steps(20, 20 * n), { n }), all = [big('idle', 1), big('attack', 2), big('sleep', 3), big('walk', 4), flat('idle', steps(4, 3), { n: 5 })], picks = { idle: [1, 5].map(playId), attack: playId(2), sleep: playId(3), walk: playId(4) };
  for (const plays of [all, all.toReversed()]) {
    const now = having(source, plays, picks);
    assert.deepEqual([idsIn(whole(now)), notesOf(now)], [[4, 3, 5].map(playId), [{ id: playId(2), why: 'room' }, { id: playId(1), why: 'room' }]]);
  }
});

test('its skins are the same as without animations, but for their paint on the pictures, and one is never pushed out by them', () => {
  for (const [name, source] of FIVE) {
    const all = withAll(source), skins = [1, 2, 3].map(n => coloredFor(all, n)), both = { ...all, skins }, { design, skins: notes } = build(both, { name: 'Pebble' }), bare = build({ ...namesOnly(all), skins }, { name: 'Pebble' });
    whole(both, name);
    assert.deepEqual([Object.keys(design.skins), notes], [Object.keys(bare.design.skins), bare.skins], name);
    for (const [id, { ink, ...skin }] of Object.entries(bare.design.skins)) {
      const { ink: now, ...others } = design.skins[id], { drawings } = withoutPlays(design).skins[id].ink;
      assert.deepEqual([others, drawings, now.plain], [skin, ink.drawings, ink.plain], name);
      for (const [key, rows] of Object.entries(ink.drawings)) assert.equal(now.drawings[key], rows, 'it isn\'t fitted again');
      for (const [ch, color] of Object.entries(ink.colors)) assert.equal(now.colors[ch], color, name);
    }
    assert.deepEqual(notesOf(both), [], name);
  }
});

test('in a skin a picture has the colors its letters go along with, and its own where they go with nothing', () => {
  const source = small(), [body, belly] = ['#aa0000', '#00aa00'], skin = { id: skinId(1), name: 'Red', palette: { ...source.colors }, colors: { B: body, W: belly }, inks: {}, drawings: { front: { on: SMALL, plain: true } } };
  const picture = SMALL.map((row, r) => (r === 0 ? 'XYZBBBBB' : row)), colors = { ...source.colors, X: '#111111', Y: '#3db4f5', Z: '#222222' };
  const now = having(source, [flat('sleep', [picture])], { sleep: playId(1) }, { colors, follows: { B: 'B', X: 'W', Y: 'B' }, skins: [skin] }), { body: { variants }, skins, ...design } = whole(now), look = lookFor(whole(now), skinId(1)), { art } = variants[`${playId(1)}-0`];
  assert.ok(skins[skinId(1)]);
  assert.deepEqual([...art[0]].map(ch => look.color(`@${ch}`, 0, 0, 0).toLowerCase()), [belly, body, '#222222', ...Array(5).fill(body)]);
  assert.ok(design);
});

test('the same drawing with the same animations is laid in once, and Undo has it at once', () => {
  const source = withAll(bit), laid = (of, name = 'Pebble') => build(of, { name }).design, first = laid(source);
  for (const [same, name] of [[source], [source, 'Other'], [change.setFirm(source, false)], [{ ...source, skins: undefined }], [change.pickMove(source, 'walk', source.picks.walk)]]) assert.equal(laid(same, name).body, first.body);
  assert.equal(laid(source, 'Other').name, 'Other');
  const next = change.paint(source, 'front', [[5, 5]], '#1fa3a0');
  assert.notEqual(laid(next).body, first.body);
  assert.equal(laid(source).body, first.body);
  for (const other of [{ ...source, follows: {} }, { ...source, plays: source.plays.map((play, i) => (i ? play : { ...play, name: 'Another' })) }]) assert.notEqual(laid(other).body, first.body);
});

test('one square changed at the largest load that can be saved: at most 50 ms more (three times that on a shared computer)', t => {
  // (As many pictures as there can be on a drawing that is as large as they leave room for in the file.)
  const { source, bytes } = heaviest(), bare = { ...namesOnly(source) };
  assert.ok(bytes > LIMITS.file * 0.9 && bytes <= LIMITS.file, `${bytes} bytes`);
  const time = start => {
    let least = Infinity, now = start;
    for (let i = 0; i < 7; i++) { now = change.paint(now, 'front', [[6 + i, 9]], '#0a0b0c'); const at = performance.now(); build(now); least = Math.min(least, performance.now() - at); }
    return least;
  };
  const without = time(bare), all = time(source), start = performance.now();
  writeDraft({ name: 'Pebble', source });
  const draft = performance.now() - start;
  t.diagnostic(`${idsIn(build(source).design).length} animations, ${source.plays.flatMap(p => p.pictures).length} pictures, ${bytes} bytes: ${all.toFixed(1)} ms, ${without.toFixed(1)} without; writing the draft ${draft.toFixed(1)} ms`);
  assert.ok(all - without < (process.env.CI ? 150 : 50), `${all.toFixed(1)} ms with them, ${without.toFixed(1)} without`);
});

test('whatever is drawn and whatever is played: the design is what the check gives back, and each one picked is in it or has a note', () => {
  const why = new Map();
  let there = 0;
  for (let i = SEED; i < SEED + RUNS; i++) {
    const bare = i % 2 ? anySource(i) : anyWalker(i), drawn = anyPlays(i, bare), skins = i % 3 ? [] : [coloredFor(bare, i, { id: skinId(1) }), anySkin(i, skinId(3))].filter(Boolean), source = skins.length ? { ...drawn, skins } : drawn;
    assert.deepEqual(cleanSource(structuredClone(source)), source, `source ${i}`);
    const { design, plays: notes, problem } = build(source, { name: 'Pebble' });
    if (problem) continue;
    const got = checked(design), picked = pickedOf(source).map(({ id }) => id), left = notes.map(({ id }) => id);
    assert.deepEqual([got.notes, got.design], [[], design], `source ${i}`);
    assert.deepEqual([...idsIn(design), ...left].sort(), picked.sort(), `source ${i}`);
    there += idsIn(design).length;
    for (const { why: one } of notes) why.set(one, (why.get(one) ?? 0) + 1);
  }
  assert.ok(there > RUNS / 2 && ['kind', 'size', 'empty'].every(one => why.get(one) > RUNS / 100), `${there} in the design, not: ${[...why].join(' ')}`);
});

// ---------- changing the drawing ----------

// What somebody sees of a picture's colors: each letter in the color of what it goes along with, else in its own.
const inColors = ({ colors, follows = {} }, { pictures }) => pictures.map(({ art }) => art.map(row => [...row].map(ch => (ch === '.' ? null : (colors[follows[ch]] ?? colors[ch]).toLowerCase()))));
const [RED, TEAL, GOLD] = ['#aa0000', '#1fa3a0', '#ffe08a'];

test('whatever is done to the drawing, its animations stay as they were painted, the very same objects', () => {
  for (const [name, bare] of FIVE) {
    const source = withAll(bare), [w, h] = [source.front.art[0].length, source.front.art.length], all = [0, 0, w - 1, h - 1], art = source.front.art.join(''), other = Object.keys(source.colors).filter(ch => art.includes(ch))[1];
    const does = {
      paint: s => change.paint(s, 'front', [[4, 4], [5, 5]], TEAL), erase: s => change.paint(s, 'front', [[4, 4], [5, 5]], null), fill: s => change.fill(s, 'front', [Math.floor(w / 2), Math.floor(h / 2)], TEAL),
      'every square of a color': s => change.paint(s, 'front', s.front.art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === other ? [[c, r]] : []))), GOLD),
      shift: s => change.shift(s, 'front', 1, 0), resize: s => change.resize(s, 'front', { left: 1, right: 1, top: 1 }), flip: s => change.flip(s, 'front', all), move: s => change.move(s, 'front', [0, 0, 5, 5], 1, 1),
      lay: s => change.lay(s, 'front', pieceOf(s, 'front', [2, 2, 8, 8]), [0, 0]),
      // (With what belongs to those squares, as the editor's selection does it.)
      'a selection moved': s => moved(s, 'front', all, [0, 1]), 'a selection flipped': s => flipped(s, 'front', all), 'a selection cut': s => emptied(s, 'front', [0, 0, 5, 5]),
      'cut and pasted beside it': s => laid(emptied(s, 'front', [2, 2, 8, 8]), 'front', pieceAt(pieceOf(s, 'front', [2, 2, 8, 8]), [0, 0], [w, h]), [0, 0]),
      setPart: s => change.setPart(s, 'front', 'arms', { how: 'added', row: 3, color: RED }), setSide: s => change.setSide(s, { from: 'drawn' }),
      setKind: s => change.setKind(s, s.kind === 'floats' ? 'legs' : 'floats'), setFirm: s => change.setFirm(s, !s.firm), setFacing: s => change.setFacing(s, !s.faces), pickMove: s => change.pickMove(s, 'travel', []),
    };
    for (const [what, how] of Object.entries(does)) {
      const next = how(source);
      if (next === source) continue;
      assert.deepEqual([next.plays === source.plays, next.follows === source.follows], [true, true], `${name}: ${what}`);
      for (const play of source.plays) assert.deepEqual(inColors(next, play), inColors(source, play), `${name}: ${what}`);
      const { design, problem } = build(next, { name: 'Pebble' });
      if (problem) continue;
      whole(next, `${name}: ${what}`);
      for (const { id } of design.plays ?? []) { const play = source.plays.find(one => one.id === id); play.pictures.forEach(({ art }, i) => assert.deepEqual(sorted(shownIn(design, play, i)), sorted(paintedIn(art, source.colors)), `${name}: ${what}, ${play.name}`)); }
    }
  }
});

test('another color for one of its colors: its pictures have it too', () => {
  const picture = SMALL.map((row, r) => (r === 0 ? 'XYBBBBBB' : row)), colors = { ...small().colors, X: '#111111', Y: '#3db4f5' };
  const source = frozen(having(small(), [flat('sleep', [picture])], { sleep: playId(1) }, { colors, follows: { B: 'B', Y: 'B' } })), [play] = source.plays, top = of => [...new Set(shownIn(build(of).design, play, 0).entries())].filter(([key]) => key.endsWith(',0')).map(([, color]) => color);
  const next = change.changeColor(source, 'B', RED);
  assert.equal(next.plays, source.plays);
  assert.deepEqual(top(next), ['#111111', RED, RED, RED, RED, RED, RED, RED], 'also what goes along with it');
  // Painted over on the drawing after that, the pictures keep what they showed.
  const gone = change.paint(next, 'front', next.front.art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === 'B' ? [[c, r]] : []))), TEAL);
  assert.ok(!build(gone).design.body.palette.B);
  assert.deepEqual(top(gone), top(next));
  // One that only the pictures have.
  assert.deepEqual(top(change.changeColor(source, 'X', RED))[0], RED);
  const own = change.changeColor(source, 'Y', RED);
  assert.deepEqual([top(own)[1], own.follows], [RED, { B: 'B' }], 'one that went along with another has its own then');
  // A color that only a picture has, for one of the drawing's: two colors that look alike, and nothing becomes one.
  const alike = change.changeColor(source, 'K', '#111111');
  assert.deepEqual([alike.colors.K, alike.colors.X, alike.front.art], ['#111111', '#111111', source.front.art]);
  // Painted with it, the drawing has the letter that it has already.
  assert.equal(change.paint(alike, 'front', [[0, 0]], '#111111').front.art[0][0], 'K');
  assert.equal(change.paint(source, 'front', [[0, 0]], '#111111').front.art[0][0], 'X', 'else the picture\'s');
  assert.notEqual(change.paint(having(source, source.plays, source.picks, { follows: { B: 'B', Y: 'B', X: 'W' } }), 'front', [[0, 0]], '#111111').front.art[0][0], 'X', 'but not one that goes along with something else in a skin');
});

test('two colors become one: in the pictures too where both go along with the same, else the first stays for them in the second color', () => {
  const picture = ['XYBWKDBB', ...SMALL.slice(1)], colors = { ...small().colors, X: '#111111', Y: '#222222' }, of = follows => frozen(having(small(), [flat('sleep', [picture, SMALL]), flat('attack', [picture], { n: 2 })], { sleep: playId(1), attack: playId(2) }, { colors, ...(follows && { follows }) }));
  const each = { B: 'B', W: 'W', K: 'K', D: 'D' };
  const seen = (source, next, from, into, why) => {
    assert.deepEqual(cleanSource(next), next, why);
    const was = inColors(source, source.plays[0]), { colors: now } = next;
    // (What somebody sees: all that has the first color has the second one, and nothing else is different.)
    const expected = was.map((rows, i) => rows.map((row, r) => row.map((color, c) => { const ch = source.plays[0].pictures[i].art[r][c]; return ch === from || source.follows?.[ch] === from ? now[into].toLowerCase() : color; })));
    assert.deepEqual(inColors(next, next.plays[0]), expected, why);
    whole(next, why);
    assert.deepEqual(notesOf(next), [], why);
    return next;
  };
  // Both say what they are: the first goes along with the second then, and both with that. One letter.
  const one = seen(of(each), change.mergeColors(of(each), 'W', 'B'), 'W', 'B', 'both of the drawing');
  assert.deepEqual([one.plays[0].pictures[0].art[0], 'W' in one.colors, one.follows], ['XYBBKDBB', false, { B: 'B', K: 'K', D: 'D' }]);
  // Nothing is said of either.
  const none = seen(of(), change.mergeColors(of(), 'W', 'B'), 'W', 'B', 'none says anything');
  assert.deepEqual([none.plays[1].pictures[0].art[0], 'W' in none.colors], ['XYBBKDBB', false]);
  // Only one of them does, or they say something else.
  for (const follows of [{ W: 'W' }, { B: 'B' }, { W: 'K', B: 'B' }, { W: 'legs', B: 'B' }]) {
    const source = of(follows), next = seen(source, change.mergeColors(source, 'W', 'B'), 'W', 'B', JSON.stringify(follows));
    assert.deepEqual([next.plays === source.plays || next.plays.every((play, i) => play === source.plays[i]), next.colors.W, next.front.art.join('').includes('W')], [true, next.colors.B, false], JSON.stringify(follows));
    assert.deepEqual(next.follows ?? {}, Object.fromEntries(Object.entries(follows).filter(([, to]) => to !== 'K').map(([ch, to]) => [ch, to === 'W' ? 'B' : to])));
  }
  // What pointed to the first points to the second, and has its color, also when nothing is drawn in that any more.
  const along = of({ ...each, X: 'W' }), next = change.mergeColors(along, 'W', 'B');
  assert.deepEqual([next.follows.X, next.colors.X], ['B', next.colors.B]);
  // A letter that no picture has is just gone.
  const plain = having(small(), [flat('sleep', [SMALL.map(row => row.replaceAll('W', 'B'))])], { sleep: playId(1) });
  assert.ok(!('W' in change.mergeColors(plain, 'W', 'B').colors));
  assert.equal(change.mergeColors(plain, 'W', 'B').plays[0], plain.plays[0]);
});

test('a letter that a picture has, or that one goes along with, never gets another color', () => {
  const colors = Object.fromEntries([...PAINT_LETTERS].map((ch, i) => [ch, `#0000${(16 + i).toString(16)}`])), [a, b, c, d] = PAINT_LETTERS, art = Array(6).fill(a.repeat(6)), left = PAINT_LETTERS.slice(4);
  // Everything but two letters is in a picture, and one of those two is what a picture's goes along with.
  const rows = Array.from({ length: 8 }, (_, r) => (left.slice(r * 8, r * 8 + 8) + b.repeat(8)).slice(0, 8)), source = having({ ...change.emptySource('noLegs', 6, 6), colors, front: { ...change.emptySource('noLegs', 6, 6).front, art } }, [flat('sleep', [rows])], { sleep: playId(1) }, { follows: { [b]: c } });
  assert.equal(change.hasRoomFor(source, RED), true);
  const next = change.paint(source, 'front', [[0, 0]], RED);
  assert.equal(next.front.art[0][0], d, 'the only one that nothing needs');
  assert.equal(next.colors[c], source.colors[c]);
  assert.equal(change.hasRoomFor(next, TEAL), false);
  assert.equal(change.paint(next, 'front', [[1, 0]], TEAL), next);
  assert.equal(change.hasRoomFor(removePlay(next, playId(1)), TEAL), true, 'they are free when it is taken out');
});

const DEFAULTS = MADE_DEFAULTS.legs.idle;

test('picked by its id: only for its own moment, alone or in the list', () => {
  const source = having(small(), [flat('walk', [SMALL, SMALL], { n: 1 }), flat('idle', [SMALL], { n: 2 })], {}), [walk, idle] = source.plays.map(({ id }) => id), { pickMove } = change;
  assert.deepEqual(pickMove(source, 'walk', walk).picks, { walk });
  assert.deepEqual(pickMove(pickMove(source, 'walk', walk), 'walk', null).picks, {});
  assert.deepEqual(pickMove(source, 'idle', ['topple', idle]).picks, { idle: ['topple', idle] });
  assert.deepEqual(pickMove(source, 'idle', idle).picks, { idle: [...DEFAULTS, idle] }, 'alone it joins what it does by itself');
  const joined = pickMove(source, 'idle', idle);
  assert.equal(pickMove(joined, 'idle', idle), joined);
  for (const [as, value] of [['walk', idle], ['sleep', walk], ['fly', walk], ['hop', walk], ['idle', walk], ['idle', [walk]], ['travel', [idle]], ['no', [idle]], ['walk', playId(9)], ['idle', ['topple', playId(9)]], ['walk', undefined], ['idle', undefined], ['fly', undefined]]) assert.equal(pickMove(source, as, value), source, `${as}: ${value}`);
  // One that waits there can stay in the list.
  const waits = { ...source, picks: { idle: [playId(9), 'topple'] } };
  assert.deepEqual(pickMove(waits, 'idle', [playId(9), 'topple', idle]).picks, { idle: [playId(9), 'topple', idle] });
  const full = { ...source, picks: { idle: Array.from({ length: 12 }, (_, i) => playId(20 + i)) } };
  assert.equal(pickMove(full, 'idle', idle), full);
});

test('another name, or taken out: one step each, and all else is the same object', () => {
  const source = withAll(bit), [first, ...others] = source.plays, named = renamePlay(source, first.id, '  Big hop '), without = removePlay(source, first.id), history = createHistory(source);
  assert.deepEqual([named.plays[0], named.plays.slice(1)], [{ ...first, name: 'Big hop' }, others]);
  assert.deepEqual([named.plays[1] === source.plays[1], named.front === source.front, named.colors === source.colors, named.follows === source.follows], [true, true, true, true]);
  for (const [id, name] of [[first.id, first.name], [first.id, ''], [first.id, ' \u200b '], [playId(9), 'Other']]) assert.equal(renamePlay(source, id, name), source);
  assert.deepEqual([without.plays, without.front === source.front], [others, true]);
  assert.ok(others.every(play => without.plays.includes(play)));
  assert.equal(removePlay(source, playId(9)), source);
  whole(without);
  history.push(named); history.push(without);
  assert.deepEqual([history.undo(), history.undo()].map(one => one === source), [false, true]);
  // All of them: nothing is left of them.
  const none = source.plays.reduce((now, { id }) => removePlay(now, id), source);
  const { dance, ...names } = namesOnly(source).picks;
  assert.deepEqual([none, dance], [{ ...bit, picks: names }, []], 'no dance picked is as if nothing was said of them');
});

test('a skin that was colored with the animations in the design is kept without their pictures', () => {
  const source = withAll(bit), coloring = design => { const it = openColoring(design, { id: skinId(1), name: 'Sunset' }); for (const { key, on } of it.drawings()) it.paint(key, [[Math.floor(on[0].length / 2), Math.floor(on.length / 2)]], RED); return it.result(); };
  const { design } = build(source, { name: 'Pebble' }), all = coloring(design), right = coloring(withoutPlays(design)), next = addSkin(source, all), keys = Object.keys(next.skins[0].drawings);
  assert.ok(Object.keys(all.drawings).some(key => key.includes('.my-')), 'it has some to begin with');
  assert.ok(!keys.some(key => key.includes('my-')));
  assert.deepEqual(keys.sort(), Object.keys(right.drawings).sort());
  const other = replaceSkin(addSkin(source, right), { ...all, name: 'Other' });
  assert.ok(!JSON.stringify(other.skins).includes('.my-'));
  assert.equal(addSkin(source, right).skins[0], right, 'any other is taken as it is');
});

// ---------- what a screen calls ----------

const kept = (source, answer, more) => { const got = keepPlay(source, answer, more); assert.equal(got.problem, null); assert.deepEqual(cleanSource(got.source), got.source, 'that is a source'); return got.source; };
const answered = (source, play, colors = {}, follows = {}) => ({ play, colors: { ...source.colors, ...colors }, follows: { ...source.follows, ...follows } });

test('what the editor of animations answers is taken in, in one step: opened again and not changed it is no step', () => {
  for (const [name, bare] of FIVE) {
    let source = bare;
    for (const [i, play] of withAll(bare).plays.entries()) {
      const answer = animated(source, play.as, i + 1), before = source, { source: next, picked, problem } = keepPlay(source, frozen(answer));
      assert.deepEqual([picked, problem], [true, null], name);
      assert.deepEqual([next.front === before.front, next.side === before.side], [true, true]);
      assert.deepEqual(inColors(next, next.plays.at(-1)), inColors(answer, answer.play), `${name}: ${play.as} looks as it was painted`);
      const its = new Set(play.pictures.flatMap(({ art }) => [...art.join('')])), came = Object.keys(next.colors).filter(ch => !Object.hasOwn(before.colors, ch));
      assert.ok(came.every(ch => its.has(ch)), 'only colors that are in its pictures come in');
      source = next;
    }
    const { picks, ...rest } = source, { picks: other, ...expected } = withAll(bare);
    assert.deepEqual(unnamed(rest), expected, name);
    assert.deepEqual(picks.idle, [...(bare.picks.idle ?? MADE_DEFAULTS[bare.kind].idle), ...source.plays.filter(({ as }) => as === 'idle').map(({ id }) => id)], 'the first for now and then joins what it does by itself');
    assert.deepEqual(picks.dance, source.plays.filter(({ as }) => as === 'dance').map(({ id }) => id), 'the ready dances aren\'t picks');
    whole(source, name);
    for (const { id, as } of source.plays) {
      const opened = playToOpen(source, build(source).design, id);
      assert.equal(opened.play, source.plays.find(one => one.id === id));
      if (as === 'dance') { assert.equal(keepPlay(source, { play: opened.play, colors: opened.colors, follows: opened.follows }).source, source, name); continue; }   // (the editor itself has none yet)
      const work = createPlayWork(opened);
      const { out, problem } = work.result();
      assert.equal(problem, null, `${name}: ${as}`);
      assert.equal(keepPlay(source, out).source, source, `${name}: ${as}`);
    }
  }
});

test('what a screen opens one with: all colors that something has, what pictures go along with, and which of its letters something else needs', () => {
  const colors = { ...small().colors, X: '#111111', Y: '#222222', Z: '#333333', V: '#444444', T: '#555555' }, line = (ch, ...more) => [ch.repeat(8), ...more, ...SMALL.slice(1 + more.length)];
  const skin = { id: skinId(1), name: 'Red', palette: { V: '#444444' }, colors: { V: RED }, inks: {}, drawings: {} };
  const plays = [flat('sleep', [line('X')], { n: 1 }), flat('idle', [line('Y')], { n: 2 }), flat('idle', [line('Y', 'TTTTTTTT')], { n: 3 }), flat('walk', [SMALL, SMALL], { n: 4 })];
  const source = having(small(), plays, { sleep: playId(1), idle: ['topple', playId(3), playId(2)] }, { colors, follows: { X: 'Z', Y: 'B' }, skins: [skin] }), sorted = list => [...list].sort(), { design } = build(source);
  const first = playToOpen(source, design, playId(1)), { V, ...used } = colors;
  assert.deepEqual(first.design, withoutPlays(design), 'it is opened on the companion without animations');
  assert.deepEqual([first.play, first.colors, first.follows, sorted(first.reserved)], [plays[0], used, { X: 'Z', Y: 'B' }, sorted('BDKWYT')], 'not V, which only a skin says something about');
  assert.deepEqual(first.others, { plays: [plays[2], plays[1]], colors: used, follows: { X: 'Z', Y: 'B' } }, 'the others that are picked, as they are laid in');
  assert.deepEqual(sorted(playToOpen(source, design, playId(3)).reserved), sorted('BDKWXYZ'), 'not the one letter only it has');
  const fresh = playToOpen(source, design);
  assert.deepEqual([fresh.play, sorted(fresh.reserved), fresh.others.plays], [null, sorted('BDKWXYZT'), [plays[0], plays[2], plays[1]]]);
  assert.equal(playToOpen(source, design, playId(9)), null);
  assert.deepEqual(playToOpen(small(), build(small()).design), { design: build(small()).design, play: null, colors: small().colors, follows: {}, reserved: Object.keys(small().colors), later: [], others: { plays: [], colors: small().colors, follows: {} } });
});

test('an eye is painted anew, an animation is made, and the eye is changed again: its colors stay, and it still blinks', () => {
  const rows = ['BBBBBBBBBB', 'BRWBBBBRWB', 'BKRBBBBKRB', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', '.DD....DD.', '.DD....DD.'];
  const start = drawing(rows, { kind: 'legs', colors: { B: '#3db4f5', R: '#808080', W: '#ffffff', K: '#1b2a40', D: '#1f78c2' }, legs: marked([1, 6, 2, 7], [7, 6, 8, 7]), eyes: marked([1, 1, 2, 2], [7, 1, 8, 2]) });
  const eyed = change.paint(start, 'front', [[1, 1]], '#00aa55'), answer = animated(eyed, 'idle', 1, { does() {} });
  assert.ok(Object.values(answer.follows).some(to => to.length === 1 && !Object.hasOwn(eyed.colors, to)), 'it answers with a letter that only the design has');
  const source = kept(eyed, answer), [play] = source.plays;
  assert.ok(Object.values(source.follows).every(to => Object.hasOwn(source.colors, to) || LIMBS.includes(to)));
  const blinks = of => { const { design } = build(of), { closed } = design.body.eyes; return Object.keys(design.body.variants).every(name => { const { art, lids = {} } = design.body.variants[name]; return [...art.join('')].some(ch => ch in { ...closed, ...lids }); }); };
  const right = (of, why) => { whole(of); play.pictures.forEach(({ art }, i) => assert.deepEqual(sorted(shownIn(build(of).design, play, i)), sorted(paintedIn(art, eyed.colors)), why)); };
  right(source, 'as it was made');
  assert.equal(blinks(source), true);
  // Another square of it in another color, so that its letters in the design are others.
  const changed = change.paint(source, 'front', [[8, 1]], '#cc2299');
  right(changed, 'after the eye was changed');
  // And back: the eye is as it is in the pictures again.
  const back = change.paint(changed, 'front', [[8, 1]], '#ffffff');
  right(back, 'as it was');
  assert.equal(blinks(back), true);
  // Something else that is painted anew in it, but no eye: it goes on blinking.
  const belly = change.paint(source, 'front', [[4, 3], [5, 3]], '#cc2299');
  right(belly, 'after the belly was changed');
  assert.equal(blinks(belly), true);
});

test('of its answer only what its pictures use comes in, and where another animation says something else of a letter it gets its own', () => {
  const line = ch => [ch.repeat(8), ...SMALL.slice(1)], blue = small().colors.B, colors = { ...small().colors, X: blue };
  const source = having(small(), [flat('sleep', [line('X')])], { sleep: playId(1) }, { colors, follows: { X: 'B', K: 'K' } });
  const taken = (play, more, follows) => { const next = kept(source, answered(source, play, more, follows)); assert.deepEqual([next.plays[0], next.follows.X], [source.plays[0], 'B'], 'the other one is as it was'); return { next, play: next.plays[1], letters: [...new Set(next.plays[1].pictures[0].art[0])] }; };
  // The same said of it: the same letter.
  const same = taken(flat('idle', [line('X')], { n: 2 }));
  assert.deepEqual([same.letters, same.next.colors, same.next.follows], [['X'], source.colors, { X: 'B', K: 'K' }]);
  // Something else, or nothing.
  for (const to of ['K', 'legs', undefined, '\u00c2']) {
    const { next, letters: [own], play } = taken(flat('idle', [line('X')], { n: 2 }), {}, { X: to });
    assert.ok(own !== 'X' && !Object.hasOwn(source.colors, own), String(to));
    assert.deepEqual([next.follows[own], next.colors[own]], [to === '\u00c2' ? undefined : to, to === 'K' ? source.colors.K : blue]);
    assert.deepEqual(play.pictures[0].art.slice(1), SMALL.slice(1), 'the letters of the drawing are the same');
  }
  // A letter of the drawing with another color than it has here (somebody changed the drawing meanwhile), and one that only it has.
  const { next, letters: [own] } = taken(flat('idle', [line('B')], { n: 2 }), { B: RED });
  assert.deepEqual([own === 'B', next.colors[own], next.colors.B], [false, RED, source.colors.B]);
  // What isn't in its pictures stays outside.
  assert.deepEqual(kept(source, answered(source, flat('idle', [line('W')], { n: 2 }), { Q: GOLD, X: RED }, { Q: 'B' })).colors, source.colors);
  assert.ok(!('D' in kept(source, answered(source, flat('idle', [Array(4).fill('WWWWWWWW')], { n: 2 }), {}, { D: 'legs' })).follows));
  // Two new letters for two that are taken, never one for both.
  const two = keepPlay(source, { play: flat('idle', [['XXXXBBBB', ...SMALL.slice(1, 6), '.KK..KK.', '.KK..KK.']], { n: 2 }), colors: { X: GOLD, B: RED, K: TEAL, W: '#ffffff', D: '#1f78c2' }, follows: {} }).source;
  assert.deepEqual(inColors(two, two.plays[1])[0][0], [...Array(4).fill(GOLD), ...Array(4).fill(RED)]);
});

test('changed again: it stays in its place, and the colors only it had go with them, but no step of Undo loses any', () => {
  const line = ch => [ch.repeat(8), ...SMALL.slice(1)], first = kept(small(), answered(small(), flat('sleep', [line('X')], { n: 1 }), { X: '#111111' }, { K: 'K' })), source = kept(first, answered(first, flat('idle', [line('Y')], { n: 2 }), { Y: '#222222' })), history = createHistory(first);
  history.push(source);
  const next = kept(source, answered(source, flat('sleep', [line('Z')], { n: 1, name: 'Other' }), { Z: '#333333' }, { X: undefined }));
  assert.deepEqual(next.plays.map(({ id, name }) => [id, name]), [[playId(1), 'Other'], [playId(2), 'Animation 2']]);
  assert.equal(next.plays[1], source.plays[1]);
  assert.deepEqual([Object.keys(next.colors).sort(), next.follows], [[...'BDKWYZ'], { K: 'K' }]);
  history.push(next);
  assert.equal(history.undo().colors.X, '#111111');
  whole(history.now());
  assert.equal(history.redo(), next);
  // The same letter in another color, where only it has that.
  assert.equal(kept(next, answered(next, next.plays[0], { Z: RED })).colors.Z, RED);
  // One that the drawing has, too, stays. One that only a skin says something about goes, and the skin stays as it is.
  const drawn = change.paint(source, 'front', [[0, 0]], '#111111'), skin = { id: skinId(1), name: 'Red', palette: { X: '#111111' }, colors: { X: RED }, inks: {}, drawings: {} };
  assert.equal(drawn.front.art[0][0], 'X');
  assert.equal(removePlay(drawn, playId(1)).colors.X, '#111111');
  const left = removePlay(addSkin(source, skin), playId(1));
  assert.deepEqual([Object.hasOwn(left.colors, 'X'), left.skins], [false, addSkin(source, skin).skins]);
  assert.ok(!('X' in removePlay(source, playId(1)).colors));
});

test('picked for its moment or not, and what becomes of its picks when that changes or it goes', () => {
  const source = small(), play = (as, n = 1) => flat(as, [SMALL, SMALL], { n }), id = playId(1), take = (s, one, pick) => keepPlay(s, answered(s, one), pick === undefined ? undefined : { pick });
  // A new one is, unless somebody says no.
  assert.deepEqual([take(source, play('walk')).picked, take(source, play('walk')).source.picks], [true, { walk: id }]);
  assert.deepEqual([take(source, play('walk'), false).picked, take(source, play('walk'), false).source.picks], [false, {}]);
  assert.deepEqual(take(change.setKind(source, 'floats'), play('fly')).source.picks, { fly: id });
  // It joins what is there.
  assert.deepEqual(take(source, play('idle')).source.picks, { idle: [...DEFAULTS, id] });
  assert.deepEqual(take(change.pickMove(source, 'idle', ['stretch']), play('idle')).source.picks, change.pickMove(source, 'idle', ['stretch']) === source ? { idle: [...DEFAULTS, id] } : { idle: ['stretch', id] });
  const both = take(take(source, play('idle')).source, play('idle', 2)).source;
  assert.deepEqual(both.picks, { idle: [...DEFAULTS, id, playId(2)] });
  // Changed and kept again it is as it was, picked or not.
  const off = take(source, play('walk'), false).source, other = { ...play('walk'), stride: 20 };
  assert.deepEqual([take(off, other).source.picks, take(off, other, true).source.picks, take(take(source, play('walk')).source, other).source.picks, take(take(source, play('walk')).source, other, false).source.picks], [{}, { walk: id }, { walk: id }, {}]);
  assert.deepEqual(take(both, { ...play('idle'), times: 2 }).source.picks, both.picks, 'in the same place of the list');
  // Another moment: it leaves the pick of the old one, and is picked for the new one.
  assert.deepEqual(take(both, play('sleep')).source.picks, { idle: [...DEFAULTS, playId(2)], sleep: id });
  assert.deepEqual(take(take(source, play('idle')).source, play('attack')).source.picks, { attack: id }, 'and all is as by itself again');
  assert.deepEqual(take(take(source, play('walk')).source, play('idle')).source.picks, { idle: [...DEFAULTS, id] });
  assert.deepEqual(take(take(source, play('walk')).source, play('idle'), false).source.picks, {});
  // A second dance is beside the first one. The ready ones aren't in the list, so nothing is what it says without any.
  const one = take(source, play('dance')).source, two = take(one, play('dance', 2)).source;
  assert.deepEqual([one.picks, two.picks], [{ dance: [id] }, { dance: [id, playId(2)] }]);
  assert.deepEqual(take(one, play('dance', 2), false).source.picks, one.picks);
  assert.deepEqual([take(two, { ...play('dance'), name: 'Other' }).source.picks, take(two, { ...play('dance'), name: 'Other' }, false).source.picks], [two.picks, { dance: [playId(2)] }]);
  assert.deepEqual([take(two, play('sleep')).source.picks, take(two, play('idle')).source.picks], [{ dance: [playId(2)], sleep: id }, { dance: [playId(2)], idle: [...DEFAULTS, id] }]);
  assert.deepEqual(take(both, play('dance')).source.picks, { idle: [...DEFAULTS, playId(2)], dance: [id] });
  assert.deepEqual([change.pickMove(two, 'dance', null).picks, change.pickMove(two, 'dance', [playId(2)]).picks, change.pickMove(one, 'dance', id)], [{}, { dance: [playId(2)] }, one]);
  assert.deepEqual(change.pickMove(change.pickMove(two, 'dance', [playId(2)]), 'dance', id).picks, { dance: [playId(2), id] }, 'its id alone joins them');
  assert.deepEqual([change.pickPlay(two, id, false).picks, change.pickPlay(one, id, false).picks, change.pickPlay(one, id, false).plays], [{ dance: [playId(2)] }, {}, one.plays], 'and off it stays kept');
  assert.deepEqual([removePlay(two, id).picks, removePlay(removePlay(two, id), playId(2))], [{ dance: [playId(2)] }, source]);
  for (const wrong of ['bounce', ['bounce'], 'dance.bounce', playId(9)]) assert.equal(change.pickMove(one, 'dance', wrong), one, String(wrong));
  assert.equal(change.pickMove(one, 'walk', id), one);
  // Twelve for now and then, or twelve dances: it's kept, and not picked.
  for (const as of ['idle', 'dance']) {
    const twelve = { ...source, picks: { [as]: Array.from({ length: 12 }, (_, i) => playId(20 + i)) } }, more = take(twelve, play(as));
    assert.deepEqual([more.problem, more.picked, more.source.plays.length, more.source.picks], [null, false, 1, twelve.picks], as);
  }
  // Taken out.
  const walk = take(change.pickMove(source, 'walk', 'waddle'), play('walk')).source;
  assert.deepEqual(removePlay(walk, id).picks, {}, 'not what was picked before it');
  assert.deepEqual(removePlay(both, id).picks, { idle: [...DEFAULTS, playId(2)] });
  assert.deepEqual(removePlay(removePlay(both, id), playId(2)), source, 'both, and it is as it was before them');
  const only = change.pickMove(take(source, play('idle')).source, 'idle', [id]);
  assert.deepEqual([only.picks, whole(only).moves.idle], [{ idle: [id] }, []]);
  assert.deepEqual([removePlay(only, id).picks, whole(removePlay(only, id)).moves.idle], [{}, DEFAULTS]);
  assert.deepEqual(removePlay({ ...both, picks: { ...both.picks, sleep: id } }, id).picks, { idle: [...DEFAULTS, playId(2)] }, 'wherever it is');
});

test('what can\'t be taken in changes nothing, and it says why', () => {
  const line = ch => [ch.repeat(8), ...SMALL.slice(1)], source = small(), play = flat('sleep', [line('X')]), no = (of, answer, problem) => { const got = keepPlay(of, answer); assert.deepEqual([got.source === of, got.picked, got.problem], [true, false, problem]); };
  for (const answer of [undefined, null, {}, { play: null }, { play, colors: source.colors, follows: {} }, { play: { ...play, id: 'hop' }, colors: { ...source.colors, X: RED } }, { play: { ...play, later: 1 }, colors: { ...source.colors, X: RED } }, { play, colors: { ...source.colors, X: 'red' } }]) no(source, answer, 'wrong');
  no(addSkin(source, coloredFor(source, 1, { id: play.id })), answered(source, play, { X: RED }), 'wrong');
  // (Both ways round: no skin gets the id of an animation.)
  const has = kept(source, answered(source, play, { X: RED }));
  assert.equal(addSkin(has, coloredFor(source, 1, { id: play.id })), has);
  const sixteen = having(source, Array.from({ length: 16 }, (_, i) => flat('sleep', [SMALL], { n: 20 + i })), {});
  no(sixteen, answered(source, play, { X: RED }), 'most');
  assert.equal(keepPlay(sixteen, answered(source, { ...play, id: playId(20) }, { X: RED })).problem, null, 'one of them can be changed');
  // Every letter is taken: by the drawing, or by another animation.
  const letters = [...PAINT_LETTERS], colors = Object.fromEntries(letters.map((ch, i) => [ch, `#0000${(16 + i).toString(16)}`])), rows = Array.from({ length: 8 }, (_, r) => letters.slice(r * 8, r * 8 + 8).join('')), full = having({ ...change.emptySource('noLegs', 8, 8), colors, front: { ...change.emptySource('noLegs', 8, 8).front, art: rows } }, [flat('sleep', [rows])], { sleep: playId(1) }, { follows: { A: 'B' } });
  no(full, answered(full, flat('idle', [rows], { n: 2 }), { A: RED }), 'colors');
  no(full, answered(full, flat('idle', [rows], { n: 2 }), {}, { A: 'C' }), 'colors');
  assert.equal(keepPlay(full, answered(full, flat('idle', [rows], { n: 2 }))).problem, null);
});

test('two hundred steps by chance, animations among them: Undo gives every state back, and what didn\'t change is shared', () => {
  for (const [n, [name, source]] of FIVE.entries()) {
    const random = randomFrom(seedOf(`steps ${n}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)];
    const color = () => `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}`, history = createHistory(source), states = [[source, JSON.stringify(source)]];
    const id = s => (s.plays?.length ? one(s.plays).id : playId(0)), place = s => [whole(0, s.front.art[0].length - 1), whole(0, s.front.art.length - 1)], letter = s => one(Object.keys(s.colors));
    // An animation as the editor could answer: of the letters there are, some new ones, and what they are.
    let made = 0;
    const play = (s, of) => {
      const had = Object.keys(s.colors), free = [...PAINT_LETTERS].filter(ch => !s.colors[ch]).slice(0, 2), goes = free.map(() => (random() < 0.5 ? one(had) : null)), colors = { ...s.colors, ...Object.fromEntries(free.map((ch, i) => [ch, s.colors[goes[i]] ?? color()])) }, letters = Object.keys(colors), rows = () => s.front.art.map(row => [...row].map(ch => (random() < 0.05 ? one(letters) : ch)).join(''));
      const as = one([s.kind === 'floats' ? 'fly' : 'walk', 'sleep', 'attack', 'idle', 'idle', 'dance']);
      return { play: { ...flat(as, [rows(), rows()]), id: of }, colors, follows: { ...s.follows, ...Object.fromEntries(had.filter(() => random() < 0.4).map(ch => [ch, one([ch, ch, 'arms', '\u00c2'])])), ...Object.fromEntries(free.flatMap((ch, i) => (goes[i] ? [[ch, goes[i]]] : []))) } };
    };
    const colorful = new Set();                                // (what changes a color, for all that is painted in it)
    const does = [
      s => change.paint(s, 'front', [place(s), place(s)], one([color(), null])), s => change.fill(s, 'front', place(s), color()), s => change.shift(s, 'front', whole(-1, 1), whole(-1, 1)), s => change.resize(s, 'front', { top: whole(-1, 2) }),
      s => change.setKind(s, one(change.KINDS)), s => change.setSide(s, { from: one(['front', 'plain', 'drawn']) }), s => change.setFacing(s, one([true, false])), s => change.pickMove(s, 'idle', one([null, [], ['topple']])),
      s => keepPlay(s, play(s, playId(++made)), { pick: one([undefined, true, false]) }).source, s => keepPlay(s, play(s, id(s)), { pick: one([undefined, true, false]) }).source, s => renamePlay(s, id(s), `Name ${whole(1, 99)}`), s => removePlay(s, id(s)),
      s => { const got = coloredFor(s, ++made); return got ? addSkin(s, got) : s; }, s => (s.skins ? change.removeSkin(s, one(s.skins).id) : s),
      ...[s => change.changeColor(s, letter(s), color()), s => change.changeColor(s, letter(s), s.colors[letter(s)]), s => change.mergeColors(s, letter(s), letter(s))].map(it => { colorful.add(it); return it; }),
    ];
    let tries = 0;
    while (states.length <= 200) {
      assert.ok(tries++ < 3000);
      const now = history.now(), how = one(does), next = how(now);
      if (next === now) continue;
      history.push(next);
      states.push([next, JSON.stringify(next)]);
      if (states.length % 10 === 0) assert.deepEqual(cleanSource(structuredClone(next)), next, name);
      for (const part of next.plays ?? []) {
        const was = now.plays?.find(other => other.id === part.id);
        if (was && JSON.stringify(was) === JSON.stringify(part)) assert.equal(part, was, `${name}: an animation that isn't changed is shared`);
        if (was === part && !colorful.has(how)) assert.deepEqual(own(next, part), own(now, part), `${name}: its pictures are as they were`);
      }
      for (const field of ['follows', 'picks', 'plays', 'skins']) if (next[field] !== now[field]) assert.notDeepEqual(next[field], now[field], `${name}: ${field} is another object and says the same`);
    }
    assert.ok(states.filter(([s]) => s.plays?.length).length > 60, name);
    for (const [state, text] of states.slice(0, -1).reverse()) { assert.equal(history.undo(), state, name); assert.equal(JSON.stringify(state), text, name); }
    for (const [state] of states.filter((_, i) => i % 20 === 7)) if (!build(state).problem) { const got = checked(build(state, { name: 'Pebble' }).design); assert.deepEqual(got.notes, [], name); }
  }
});
// Its pictures in the colors of its own letters.
const own = ({ colors }, { pictures }) => pictures.map(({ art }) => art.map(row => [...row].map(ch => colors[ch] ?? null)));

test('an arm and a leg that are one color: a picture goes along with them in a skin, and stays when somebody paints over them', () => {
  const rows = ['..BBBBBB..', '..BBBBBB..', 'AABBBBBBAA', '..BBBBBB..', '..BBBBBB..', '..D....D..', '..D....D..'], start = drawing(rows, { kind: 'legs', arms: marked([0, 2, 1, 2], [8, 2, 9, 2]), legs: marked([2, 5, 2, 6], [7, 5, 7, 6]), colors: { A: '#aa3355', B: '#3db4f5', D: '#1f78c2' } });
  const source = kept(start, animated(start, 'idle', 1, { does() {} })), [play] = source.plays, legs = Object.keys(source.follows).find(ch => source.follows[ch] === 'legs'), seen = of => { const { design } = build(of); return play.pictures.map((_, i) => sorted(shownIn(design, play, i))); }, painted = colors => play.pictures.map(({ art }) => sorted(paintedIn(art, colors)));
  assert.equal(legs, 'D');
  assert.deepEqual(seen(source), painted(source.colors));
  // Another color for that color: the pictures have it too.
  const other = change.changeColor(source, 'D', GOLD);
  assert.deepEqual(seen(other), painted({ ...source.colors, D: GOLD }));
  // Painted over: they stay, and the editor is opened with what is seen.
  const over = change.paint(source, 'front', [[2, 5], [2, 6], [7, 5], [7, 6]], RED);
  assert.equal(build(over).design.body.legs.color, RED);
  assert.deepEqual(seen(over), painted(source.colors));
  const open = of => playToOpen(of, build(of).design, play.id), its = open(over);
  assert.ok(!('D' in its.follows));
  // Kept again as it is, nothing is different: with their first color back they go along with it as before.
  const again = keepPlay(over, createPlayWork(its).result().out);
  assert.deepEqual([again.problem, again.source.follows, again.source.plays, again.source.colors], [null, over.follows, over.plays, over.colors]);
  // Two animations with that leg: one that is kept again keeps its letters, too.
  const two = kept(source, animated(source, 'idle', 2, { does() {} })), overTwo = change.paint(two, 'front', [[2, 5], [2, 6], [7, 5], [7, 6]], RED), same = keepPlay(overTwo, createPlayWork(open(overTwo)).result().out);
  assert.deepEqual([same.problem, same.source.follows, same.source.plays, same.source.colors], [null, overTwo.follows, overTwo.plays, overTwo.colors]);
  // One that was added has its color by itself: there the pictures go along with it.
  const added = drawing(rows.slice(0, 5).map(row => row.replaceAll('A', '.')), { kind: 'legs', legs: { how: 'added', cols: [3, 6], color: '#1f78c2', length: 2 }, colors: { B: '#3db4f5' } }), walks = kept(added, animated(added, 'idle', 1, { does() {} })), leg = Object.keys(walks.follows).find(ch => walks.follows[ch] === 'legs');
  const tinted = change.setPart(walks, 'front', 'legs', { ...walks.front.legs, color: RED }), { design } = build(tinted);
  assert.ok(leg);
  assert.deepEqual(walks.plays[0].pictures.map((_, i) => sorted(shownIn(design, walks.plays[0], i))), walks.plays[0].pictures.map(({ art }) => sorted(paintedIn(art, { ...walks.colors, [leg]: RED }))));
});

// ---------- how much there is room for ----------

// A companion with animations, and skins that fill its file, so many bytes are left.
function filledTo(left, start) {
  const room = of => LIMITS.file - bytesIn(fileOf(of));
  let now = start, n = 900;
  while (room(now) - left > 95000) now = addSkin(now, filler(90000, skinId(n++)));
  for (let size = room(now) - left - 200, tries = 0; tries < 20; tries++) {
    const full = addSkin(now, filler(size, skinId(n))), more = room(full) - left;
    if (!more) return full;
    size += more;
  }
  throw new Error('It never came to that');
}

test('a change its files have no room for isn\'t made: an animation, a skin or a stroke, whichever comes last', () => {
  const { source: heavy, bytes } = heaviest();
  assert.ok(bytes <= LIMITS.file && hasRoom(heavy, 'Pebble'));
  // Without any skin.
  const more = having(heavy, [...heavy.plays, { ...heavy.plays[1], id: playId(400) }], heavy.picks);
  assert.equal(hasRoom(more, 'Pebble', heavy), bytesIn(fileOf(more)) <= LIMITS.file);
  const all = having(heavy, Array.from({ length: 16 }, (_, i) => ({ ...heavy.plays[0], id: playId(300 + i), pictures: Array.from({ length: 24 }, (_, k) => heavy.plays[k % 5].pictures[k % 9]) })), {});
  assert.ok(bytesIn(fileOf(all)) > LIMITS.file);
  assert.deepEqual([hasRoom(all, 'Pebble'), hasRoom(all, 'Pebble', heavy)], [false, false]);
  assert.equal(hasRoom(removePlay(all, playId(300)), 'Pebble', all), true, 'one that is too large already may become smaller');
  assert.equal(hasRoom(change.paint(all, 'front', [[9, 9]], TEAL), 'Pebble', heavy), false);
  // Beside skins: neither makes way for the other.
  const full = filledTo(300, bit), answer = animated(bit, 'idle', 1), over = keepPlay(full, answer);
  assert.deepEqual([over.problem, hasRoom(over.source, 'Pebble', full)], [null, false]);
  const both = filledTo(300, withAll(bit)), skin = coloredFor(bit, 1);
  assert.equal(hasRoom(addSkin(both, skin), 'Pebble', both), false);
  assert.equal(hasRoom(renamePlay(both, both.plays[0].id, 'x'), 'Pebble', both), true);
  // To the byte.
  const last = filledTo(0, withAll(bit)), { id, name } = last.plays[0];
  assert.deepEqual([hasRoom(last, 'Pebble'), hasRoom(renamePlay(last, id, `${name}s`), 'Pebble'), opened(fileOf(last)).locked], [true, false, undefined]);
});

test('of one whose companion is too large already, the draft still has to fit: it can\'t grow because the other gets smaller', () => {
  // (Its skins are in the companion's file twice. The wider animation is longer, and can't be played on this body.)
  const pictures = steps(24), source = having(small(), [flat('idle', pictures)], { idle: [playId(1)] }), left = LIMITS.file - bytesIn(draftOf(source));
  let was = source;
  for (let n = 0, size = left - 60; size > 0; n++, size -= 90000) was = addSkin(was, filler(Math.min(size, 90000), skinId(700 + n)));
  const now = having(was, [flat('idle', pictures.map(art => art.map(row => `${row}..`.slice(0, 9))))], was.picks), files = of => [bytesIn(draftOf(of)), bytesIn(fileOf(of))];
  const [[draft, file], [longer, shorter]] = [files(was), files(now)];
  assert.ok(draft <= LIMITS.file && file > LIMITS.file && longer > LIMITS.file && shorter <= file, `${[draft, file, longer, shorter]}`);
  assert.equal(hasRoom(now, 'Pebble', was), false);
  assert.equal(hasRoom(was, 'Pebble', now), false, 'nor the other way round, where the companion grows');
  assert.equal(hasRoom(renamePlay(was, playId(1), 'x'), 'Pebble', was), true);
});

test('in the editor: a stroke that is too much for the file isn\'t there, and it says why', () => {
  // (With only animations in it: no skin.)
  const { source } = heaviest(), left = LIMITS.file - bytesIn(fileOf(source)), text = 'x'.repeat(24);
  const work = createWork({ source, name: 'Pebble' }), before = work.now(), next = having(source, source.plays.map(play => ({ ...play, name: text })), source.picks);
  assert.ok(left >= 0 && next);
  work.tool('pencil');
  let n = 0;
  const stroke = () => { work.choose(`#1fa3${(0x10 + n).toString(16)}`); work.down([4.5 + n++, 9.5]); work.up(); return work.state().message; };
  while (!stroke() && n < 20);
  assert.ok(n < 20 && bytesIn(fileOf(work.now().source)) <= LIMITS.file, `${left} bytes left, ${n} strokes`);
  assert.deepEqual(work.state().message, { at: 'top', key: 'fileFull' });
  assert.match(STRINGS['editor.fileFull'], /no room left/);
  for (; work.can().undo;) work.undo();
  assert.equal(work.now(), before);
});

// ---------- in this app, and in one from before ----------

test('a new one with its squares wiped away and an animation or a skin still there isn\'t nothing: it\'s kept', async t => {
  const wiped = source => ({ ...source, front: { ...source.front, art: source.front.art.map(row => '.'.repeat(row.length)) } }), start = small();
  const made = { animation: having(wiped(start), [flat('idle', [SMALL])], { idle: [playId(1)] }), skin: wiped(addSkin(start, coloredFor(start, 1))), nothing: wiped(start) };
  for (const [what, source] of Object.entries(made)) {
    assert.deepEqual(cleanSource(source), source, what);
    const { host, texts } = await pretendHost({}), { drafts } = await windowOn(t, host), id = newMadeId(), waits = drafts.keep(id, source, 'Pebble');
    await drafts.flush();
    assert.equal((await waits).became, what === 'nothing' ? 'empty' : 'kept', what);
    if (what !== 'nothing') assert.deepEqual(readDraft(texts.drafts.get(id)).source, source, what);
  }
});

test('using it keeps its animations, in both parts of the file, and they are there after another start', async t => {
  const { host, texts } = await pretendHost({ made: { [ID]: fileOf(bit) } }), { drafts } = await windowOn(t, host), { source, name } = await drafts.open(ID), next = keepPlay(source, animated(source, 'walk', 1)).source;
  const waits = drafts.keep(ID, next, name);
  await drafts.flush();
  assert.equal((await waits).became, 'kept');
  assert.deepEqual(readDraft(texts.drafts.get(ID)).source, next);
  assert.equal((await drafts.use(ID, { design: build(next, { name }).design, source: next, name })).became, 'kept');
  const file = opened(texts.made.get(ID));
  assert.deepEqual([file.source, idsIn(file.design), file.locked], [next, [playId(1)], undefined]);
  const later = await windowOn(t, (await pretendHost({ made: Object.fromEntries(texts.made) })).host);
  assert.deepEqual((await later.drafts.open(ID)).source, next);
});

// EARLIER=<a commit from before animations like these>: which version that is. Without it these are left out.
test('an app from before animations leaves the file as it is, and this one has all of it afterwards', async t => {
  const app = process.env.EARLIER ? await earlierApp(process.env.EARLIER, ['engine/made-file.js', 'maker/companions.js']) : null;
  if (!app) return t.skip('name an earlier version with EARLIER');
  t.after(app.close);
  const before = { ...await app.load('engine/made-file.js'), ...await app.load('maker/companions.js'), ...await app.load('runtime/made.js') };
  for (const [name, bare] of FIVE) {
    const source = withAll(bare), text = fileOf(source), old = before.readMade(text, { source: true });
    // It runs, with its animations (that version plays them already), and nothing may write over its file.
    assert.deepEqual([old.locked, old.problem], [true, undefined], name);
    assert.ok(!('plays' in old.source));
    const { host, texts, writes } = await pretendHost({ made: { [ID]: text } }), runtime = pretendRuntime(), made = before.createMade({ runtime, host });
    t.after(() => before.bindMade(runtime, host).stop());
    await made.ready;
    assert.equal(made.get(ID).locked, true, name);
    assert.ok((await made.change(ID, { name: 'Other' })).refused, name);
    assert.deepEqual([texts.made.get(ID) === text, writes], [true, []], name);
    assert.deepEqual(opened(text).source, source, name);
  }
  // (Those have more in them that is new. Here nothing else is: a file from back then, with one thing of an animation in its source.)
  const file = read('./maker/saved-free-1.json'), locks = does => before.readMade(does ? changed(file, does) : file, { source: true }).locked;
  assert.deepEqual([undefined, s => { s.plays = [flat('sleep', [SMALL.map(row => row.replace(/./g, Object.keys(s.colors)[0]))])]; }, s => { s.follows = {}; }, s => { s.picks.sleep = playId(1); }].map(locks), [undefined, true, true, true]);
});
