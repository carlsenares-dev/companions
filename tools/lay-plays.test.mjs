// Pictures of animations laid into a companion's design (engine/lay-plays.js), and what the engine then draws.
//   node --test tools/lay-plays.test.mjs                             200 made companions and 500 heaps of plays by chance
//   DRAWINGS=5000 HEAPS=20000 node --test tools/lay-plays.test.mjs   more of them
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { limbColors } from '../engine/arms.js';
import { headOn } from '../engine/beginnings.js';
import { laidFlat, standsAtRest } from '../engine/at-rest.js';
import { laidOver, layPlays, withoutPlays } from '../engine/lay-plays.js';
import { figureOf, standingFigure } from '../engine/standing.js';
import { DesignError, LIMITS, cleanDesign } from '../engine/design-check.js';
import { wardrobe } from '../engine/outfits.js';
import { cleanPlay } from '../engine/own-file.js';
import { LIMB_LETTERS, PICTURE_LETTERS, isPicture, shapeIn } from '../engine/play-pictures.js';
import { colorOf } from '../engine/pixels.js';
import { buildCompanion } from '../engine/rig.js';
import { SKINS, evilLook, lookFor } from '../engine/skins.js';
import { build } from '../maker/plans/free.js';
import { randomFrom } from '../preview/gallery/random.js';
import { anySource, anyWalker } from './lib/drawn-sources.mjs';
import { randomDesign } from './lib/random-designs.mjs';

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const ours = read('companions/index.json').map(id => read(`companions/${id}/design.json`)).filter(({ body }) => body.kind === 'art'), byId = id => ours.find(design => design.id === id), VIEWS = ['front', 'side'];
const made = Array.from({ length: Number(process.env.DRAWINGS) || 200 }, (_, seed) => (seed % 2 ? anySource : anyWalker)(seed)).flatMap((source, seed) => { const { design } = build(source); return design ? [{ design, source, seed }] : []; });
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const idOf = n => `my-${String(n).padStart(12, '0')}`, ONE = idOf(1);
const FIELDS = { idle: { times: 1 }, walk: { stride: 3 }, attack: { hit: 0 }, sleep: {}, fly: {}, dance: {} };
// Pictures as a play the check of files has nothing to say about.
function play(arts, letters, { as = 'idle', view = 'front', id = ONE, ...more } = {}) {
  const got = cleanPlay({ id, name: 'Test', as, view, ...FIELDS[as], pictures: arts.map(art => (Array.isArray(art) ? { art, ms: 200 } : { ms: 200, ...art })), ...more }, letters);
  assert.equal(got?.left, false, 'a clean play');
  return got.play;
}

// What the engine draws of a picture of a play, put on as plays.js does it: "column,row" -> "#rrggbb", its lowest row 0.
function shown(design, i = 0, { pose, look = lookFor(design), number = 0 } = {}) {
  const one = design.plays[number], { px, layers, bottom } = buildCompanion(design, { view: one.view, face: 1, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', pace: 1, variant: one.steps[i][0], ...shapeIn(design, one, i), ...pose }, 0);
  assert.ok(layers.every(layer => layer.px), 'no limb of its own beside it');
  return new Map(px.map(([c, r, tag]) => [`${c},${r - bottom}`, colorOf(tag, c, r, 0, look).slice(0, 7).toLowerCase()]));
}
// The same of a picture as it was painted.
const painted = (art, colors) => new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[`${c - Math.floor(row.length / 2)},${r - art.length + 1}`, colors[ch].toLowerCase()]]))));
const differ = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter(at => a.get(at) !== b.get(at)).length;
const looksIn = (design, view) => (view === 'side' ? design.body.side : design.body).variants;

test('there and back: standing as a picture, it looks as it stands', () => {
  const odd = new Map();
  let seen = 0;
  const back = (design, view, name, given) => {
    const figure = standingFigure(design, view, { colors: given }), engine = design.body.eyes.style !== 'none';
    if (!figure) return;
    const colors = { ...given, ...figure.colors }, { design: laid, left } = layPlays(design, [play([figure.art], colors, { view })], { colors, follows: figure.follows });
    assert.deepEqual(left, [], name);
    const wrong = differ(shown(laid), painted(figure.art, colors)), eyes = looksIn(laid, view)[`${ONE}-0`].eyes, all = [wrong && 'squares', engine && figure.parts.eyes.length && !eyes.length && 'eyes'].filter(Boolean);
    assert.equal(!!eyes, engine, name);
    seen++;
    if (all.length) odd.set(name, all.join());
  };
  for (const design of ours) for (const view of VIEWS) back(design, view, `${design.id} ${view}`);
  // The clock's hands go round over every picture, and the light of the mantis shrimp flickers in them too. (Where an arm
  // hides a square of an eye, what is painted would stay, as the engine would draw all of it. None of ours stands like that now.)
  assert.deepEqual(Object.fromEntries(odd), { 'mantis-shrimp front': 'squares', 'mantis-shrimp side': 'squares', 'clock front': 'squares' });
  odd.clear();
  for (const { design, source, seed } of made) for (const view of VIEWS) for (const colors of [undefined, source.colors]) back(design, view, `made ${seed} ${view}`, colors);
  assert.deepEqual([...odd].filter(([, what]) => what !== 'eyes'), []);
  assert.ok(odd.size < made.length / 20, `${odd.size} keep their painted eyes: ${[...odd.keys()].join(', ')}`);
  assert.ok(seen > made.length * 3);
});

// ---------- eyes ----------
const PALETTE = { K: '#208040', L: '#208040', M: '#60c080', m: '#101010' };
const bird = (more = {}) => ({ name: 'Bird', moves: { walk: 'profile', sleep: 'sit', attack: 'sword' }, outfits: ['head'], body: { kind: 'art', palette: PALETTE, art: ['..KKKKKK..', '.KKKKKKKK.', 'KKLKKKLKKK', 'KLLLKLLLKK', 'KKKKKKKKKK', 'KKKMMMMKKK', 'KKKKKKKKKK', '.KKKKKKKK.'],
  eyes: { style: 'pupil', at: [[2, 2], [6, 2]], color: '#101010' }, legs: { cols: [2, 7], length: 2, color: '#d08020' }, ...more } });
const figure = standingFigure(bird(), 'front');
// That picture with its eyes a few squares away, in an empty frame large enough.
function lookingAside([dc, dr], { art, parts, colors } = figure, over = 'A') {
  const eyes = parts.eyes.flat(), cells = art.map(row => [...row]), was = eyes.map(([c, r]) => cells[r][c]);
  assert.equal(colors[over], '#208040');
  for (const [c, r] of eyes) cells[r][c] = over;
  eyes.forEach(([c, r], i) => { cells[r + dr][c + dc] = was[i]; });
  return cells.map(row => row.join(''));
}
const lay = (design, arts, { colors = figure.colors, follows = figure.follows, ...more } = {}) => layPlays(design, [play(arts, colors, more)], { colors, follows });

test('its eyes are found where they were moved to, up to three squares away, and the engine draws them', () => {
  for (const step of [[0, 0], [1, 0], [-1, 0], [0, 1], [2, 0], [-2, -1], [0, -2], [1, 2], [2, 2], [0, 3], [1, 3]]) {
    const art = lookingAside(step), { design, left } = lay(bird(), [art]), look = design.body.variants[`${ONE}-0`];
    assert.deepEqual([left, look.eyes], [[], [[2 + step[0], 2 + step[1]], [6 + step[0], 2 + step[1]]]], String(step));
    assert.equal(differ(shown(design), painted(art, figure.colors)), 0, String(step));
    // They shut, and look aside.
    assert.ok(differ(shown(design, 0, { pose: { blink: true } }), shown(design)) > 0);
    assert.ok(differ(shown(design, 0, { pose: { eyes: 'left' } }), shown(design)) > 0);
  }
  // Four squares down they are somebody's drawing.
  const { design, left } = lay(bird(), [lookingAside([0, 4])]);
  assert.deepEqual([left, design.body.variants[`${ONE}-0`].eyes], [[], []]);
  assert.equal(differ(shown(design), painted(lookingAside([0, 4]), figure.colors)), 0);
  assert.equal(differ(shown(design, 0, { pose: { blink: true } }), shown(design)), 0);
});

test('one picture without them, and in all of them they stay as they are painted', () => {
  const shut = lookingAside([0, 0]).map(row => row), blind = shut.map(row => row.replace(/[BC]/g, 'A'));
  assert.notDeepEqual(blind, shut);
  const { design } = lay(bird(), [shut, blind, lookingAside([1, 0])]);
  assert.deepEqual(Object.values(design.body.variants).map(look => look.eyes), [[], [], []]);
  [shut, blind, lookingAside([1, 0])].forEach((art, i) => assert.equal(differ(shown(design, i), painted(art, figure.colors)), 0));
  // One of two eyes covered, or painted in another color, is no eye found either.
  const winks = lookingAside([0, 0]).map(row => row.replace(/B(?=[^B]*$)/, 'A'));
  assert.deepEqual(lay(bird(), [winks]).design.body.variants[`${ONE}-0`].eyes, []);
});

test('behind the eyes comes what the standing one has there, in its own letters', () => {
  // (K and L are one color. Its eyes lie over both, and where they lay the pattern goes along.)
  const { design } = lay(bird(), [lookingAside([0, 0])]), { art } = design.body.variants[`${ONE}-0`];
  assert.deepEqual(art.slice(2, 4), bird().body.art.slice(2, 4));
  const down = lay(bird(), [lookingAside([0, 1])]).design.body.variants[`${ONE}-0`].art;
  for (const [r, from] of [[3, 2], [4, 3]]) for (const c of [2, 3, 6, 7]) assert.equal(down[r][c], bird().body.art[from][c], `${c},${r}`);
  // An eye that stands out over nothing leaves nothing.
  const high = bird({ eyes: { style: 'pupil', at: [[0, 0], [8, 0]], color: '#101010' } }), stands = standingFigure(high, 'front');
  const look = layPlays(high, [play([stands.art], stands.colors)], stands).design.body.variants[`${ONE}-0`];
  assert.deepEqual([look.eyes, look.art[0], look.art[1]], [[[0, 0], [8, 0]], '..KKKKKK..', '.KKKKKKKK.']);
});

test('behind the eyes comes the color the picture has there, also when that is another than at rest', () => {
  // All in red but the eyes: while they are shut there is only red and the line the engine draws, in every one of ours with eyes of the engine's alone.
  const alone = ours.filter(({ body: { eyes } }) => eyes.style !== 'none' && !eyes.closed);
  let seen = 0;
  for (const design of alone) for (const view of VIEWS) {
    const { art, parts, colors } = standingFigure(design, view) || {};
    if (!art || !parts.eyes.length) continue;
    const its = new Set(parts.eyes.flat().map(String)), red = art.map((row, r) => [...row].map((ch, c) => (ch === '.' || its.has(`${c},${r}`) ? ch : '0')).join('')), all = { ...colors, 0: '#e01818' };
    const { design: laid } = layPlays(design, [play([red], all, { view })], { colors: all }), look = looksIn(laid, view)[`${ONE}-0`];
    if (!look.eyes.length) continue;                                                // (an arm lies over an eye)
    const under = look.art.flatMap((row, r) => [...row].filter((ch, c) => its.has(`${c},${r}`))).filter(ch => ch !== '.');
    assert.deepEqual([...new Set(under)].map(ch => laid.body.palette[ch].toLowerCase()), under.length ? ['#e01818'] : [], `${design.id} ${view}`);
    seen++;
  }
  assert.ok(seen > 150, String(seen));
  // Two colors behind them, each painted another one: each comes under the eye where it was. (Its eyes lie over the edge of its cap.)
  const capped = bird({ art: ['..MMMMMM..', '.MMMMMMMM.', 'MMMMMMMMMM', 'KKKKKKKKKK', 'KKKKKKKKKK', 'KKKKKKKKKK'] }), stands = standingFigure(capped, 'front'), inks = { M: 'x', K: 'y' }, all = { ...stands.colors, x: '#e01818', y: '#f0e020' };
  const other = stands.art.map(row => row.replace(/[^.]/g, ch => inks[stands.follows[ch]] ?? ch)), lid = ([dc, dr], art) => {
    const cells = art.map(row => [...row]), eyes = stands.parts.eyes.flat().map(([c, r]) => [c, r, stands.art[r][c]]);
    for (const [c, r] of eyes) cells[r][c] = r === 2 ? 'x' : 'y';
    for (const [c, r, ch] of eyes) cells[r + dr][c + dc] = ch;
    const { design } = layPlays(capped, [play([cells.map(row => row.join(''))], all)], { colors: all }), look = design.body.variants[`${ONE}-0`];
    return [2, 3].map(row => [...new Set(eyes.filter(([, r]) => r === row).map(([c, r]) => design.body.palette[look.art[r + dr][c + dc]]))].join());
  };
  for (const step of [[0, 0], [1, 0], [-2, 0]]) assert.deepEqual(lid(step, other), ['#e01818', '#f0e020'], String(step));
  // Where the picture has nothing of that color's any more, it's what is around the eyes most.
  const bare = other.map((row, r) => (r > 2 ? row.replaceAll('y', '.') : row));
  assert.deepEqual(lid([0, 0], bare), ['#e01818', '#e01818']);
});

test('painted eyes go on shutting and looking aside, a mouth in their color doesn\'t', () => {
  const eyes = { style: 'none', at: [], closed: { E: 'K' }, gaze: { left: { E: 'W', W: 'E' }, right: {} } }, body = { eyes, palette: { K: '#208040', E: '#101010', W: '#f0f0f0' }, art: ['KKKKKKKK', 'KEWKEWKK', 'KEWKEWKK', 'KKKKKKKK', 'KKKKKKKK', 'KKKKKKKK'], legs: { cols: [1, 6], length: 1, color: '#d08020' } }, design = bird(body);
  const { art, colors, parts } = standingFigure(design, 'front'), eye = Object.keys(colors).find(ch => colors[ch] === '#101010');
  // (No `follows`: as in a source, where only the colors are known.)
  const mouth = art.map((row, r) => (r === 4 ? row.slice(0, 3) + eye.repeat(2) + row.slice(5) : row)), { design: laid, left } = layPlays(design, [play([mouth], colors)], { colors });
  assert.deepEqual(left, []);
  const look = laid.body.variants[`${ONE}-0`], still = shown(laid), blinks = shown(laid, 0, { pose: { blink: true } }), aside = shown(laid, 0, { pose: { eyes: 'left' } });
  assert.equal(look.eyes, undefined);
  assert.deepEqual(look.art.slice(1, 3), body.art.slice(1, 3));
  assert.ok(PICTURE_LETTERS.includes(look.art[4][3]));
  assert.equal(differ(still, painted(mouth, colors)), 0);
  assert.equal(differ(still, blinks), 4);
  assert.equal(differ(still, aside), parts.eyes.flat().length);
  // Moved in one picture, and gone in the next: then they are squares like all others, in both.
  const both = layPlays(design, [play([mouth, mouth.map(row => row.replaceAll(eye, 'A'))], colors)], { colors }).design;
  assert.equal(differ(shown(both), shown(both, 0, { pose: { blink: true } })), 0);
});

test('painted eyes shut into the color the picture has around them', () => {
  const eyes = { style: 'none', at: [], closed: { E: 'K', W: 'K' }, gaze: { left: { E: 'K' }, right: {} } }, palette = { K: '#208040', E: '#101010', W: '#f0f0f0', M: '#60c080' };
  const { design } = cleanDesign(bird({ eyes, palette, art: ['KKKKKKKK', 'KEWKEWKK', 'KEWKEWKK', 'KKKKKKKK', 'MMKKKKMM', 'MMMMMMMM'], legs: { cols: [1, 6], length: 1, color: '#d08020' } })), { art, colors, follows } = standingFigure(design, 'front');
  const over = (from, to) => art.map(row => row.replace(/[^.]/g, ch => (from.includes(follows[ch]) ? to : ch))), all = { ...colors, x: '#e01818', m: '#60c080' };
  const { design: laid, left } = layPlays(design, [play([art, over(['K'], 'x')], all)], { colors: all, follows });
  assert.deepEqual([left, cleanDesign(laid).notes], [[], []]);
  const [same, red] = Object.values(laid.body.variants), at = pose => new Set(['-3,-5', '-2,-5', '1,-4', '2,-4'].map(square => shown(laid, 1, { pose }).get(square)));
  assert.equal(same.lids, undefined, 'nothing to say about a picture in its own colors');
  assert.equal(laid.body.palette[red.lids.K].toLowerCase(), '#e01818');
  assert.deepEqual(at({ blink: true }), new Set(['#e01818']));
  assert.deepEqual(at({ eyes: 'left' }), new Set(['#e01818', '#f0f0f0']));
  assert.deepEqual(new Set(['-3,-5', '1,-4'].map(square => shown(laid, 0, { pose: { blink: true } }).get(square))), new Set(['#208040']));
  // What it takes for something to see counts with them shut like that: here in a color a skin of its own draws hardly at all.
  const misty = { ...design, skins: { mist: { label: 'Mist', opacity: { M: 0.02 } } } }, few = over(['K', 'M', 'legs'], 'm');
  assert.deepEqual(layPlays(misty, [play([few], all)], { colors: all, follows }).left, [{ id: ONE, why: 'empty' }]);
  assert.equal(cleanDesign({ ...laid, body: { ...laid.body, variants: { ...laid.body.variants, [`${ONE}-1`]: { ...red, lids: { K: '?' } } } } }).design.plays, undefined);
});

test('all of ours in red: a painted eye that shuts leaves red, or the line it has', () => {
  for (const design of ours.filter(({ body }) => body.eyes.closed)) for (const view of VIEWS) {
    const { art, parts, colors } = standingFigure(design, view) || {};
    if (!parts?.eyes.length) continue;
    const its = new Set(parts.eyes.flat().map(String)), all = { ...colors, 0: '#e01818' }, red = art.map((row, r) => [...row].map((ch, c) => (ch === '.' || its.has(`${c},${r}`) ? ch : '0')).join(''));
    const { design: laid } = layPlays(design, [play([red], all, { view })], { colors: all }), open = shown(laid);
    const left = [...shown(laid, 0, { pose: { blink: true } })].filter(([at, color]) => color !== open.get(at) && color !== '#e01818');
    assert.ok(left.length <= its.size / 2, `${design.id} ${view}: ${left.length} of ${its.size} in another color`);
  }
});

test('ours as they stand, in each skin of their own: a picture shuts its eyes as they do', () => {
  const noon = new Date(2026, 0, 1, 12).getTime(), odd = new Set();
  let seen = 0;
  for (const design of ours) for (const view of VIEWS) {
    const { art, colors, follows, parts } = standingFigure(design, view) || {};
    if (!parts?.eyes.length) continue;
    const { design: laid } = layPlays(design, [play([art], colors, { view })], { colors, follows }), { design: still, pose } = standsAtRest(design, view), eyes = parts.eyes.flat().map(([c, r]) => `${c - Math.floor(art[0].length / 2)},${r - art.length + 1}`);
    if (looksIn(laid, view)[`${ONE}-0`].eyes?.length === 0) continue;              // (an arm lies over an eye: painted in)
    for (const key of ['original', ...Object.entries(design.skins || {}).filter(([, { body }]) => !body).map(([skin]) => skin)]) {
      const worn = lookFor(design, key), rest = laidFlat(buildCompanion(still, { ...pose, eyes: 'closed' }, 0), worn), low = figureOf(design, view).lowest, was = new Map([...rest.values()].map(({ c, r, tag }) => [`${c},${r - low}`, colorOf(tag, c, r, 0, worn).slice(0, 7).toLowerCase()]));   // (glitter goes by the place)
      const is = shown(laid, 0, { look: lookFor(laid, key), pose: { eyes: 'closed', time: noon } });
      seen++;
      if (eyes.some(at => is.get(at) !== was.get(at))) odd.add(`${design.id} ${view} ${key}`);
    }
  }
  assert.deepEqual([...odd], []);
  assert.ok(seen > 700, String(seen));
});

// A picture of one of ours with another color on all but its eyes: on which squares its eyes lie, how the picture looks with
// them shut, how it does at rest, and the color of a square there.
const BLUE = '#5a8fe8', DARKER = '#4670b5';
function inBlue(design, view, paint = () => 'x', more = {}) {
  const { art, parts, colors, follows } = standingFigure(design, view) || {};
  if (!parts?.eyes.length) return null;
  const its = new Set(parts.eyes.flat().map(String)), all = { ...colors, x: BLUE, ...more }, blue = art.map((row, r) => [...row].map((ch, c) => (ch === '.' || its.has(`${c},${r}`) ? ch : paint(ch, c, r))).join(''));
  const { design: laid } = layPlays(design, [play([blue], all, { view })], { colors: all, follows }), look = looksIn(laid, view)[`${ONE}-0`], { design: still, pose } = standsAtRest(design, view), { lowest } = figureOf(design, view);
  const rest = new Map([...laidFlat(buildCompanion(still, { ...pose, eyes: 'closed' }, 0), lookFor(design)).values()].map(({ c, r, tag, color }) => [`${c},${r - lowest}`, { tag, color }]));
  const eyes = parts.eyes.map(eye => eye.map(([c, r]) => `${c - Math.floor(art[0].length / 2)},${r - art.length + 1}`)), shut = shown(laid, 0, { pose: { eyes: 'closed' } });
  return { laid, look, eyes, shut, rest };
}
// The squares its lids lie on: those the engine draws with the "lid" of its eyes, or with "C" where it has none.
const lidsOn = ({ body }, { eyes, rest }) => eyes.map(eye => eye.filter(at => rest.get(at)?.tag === (body.eyes.style === 'notch' ? 'C' : body.eyes.lid ?? 'C')));

test('all of ours in blue: a lid is the skin of the face around it, there as at rest, where it is no other color on purpose', () => {
  const is = { [BLUE]: [], [DARKER]: [], same: [] }, others = [];
  for (const design of ours.filter(({ body: { eyes } }) => ['block', 'notch'].includes(eyes.style) || (eyes.style === 'bead' && eyes.lid))) for (const view of VIEWS) {
    const picture = inBlue(design, view);
    if (!picture) continue;
    const on = lidsOn(design, picture).flat(), colors = new Set(on.map(at => picture.shut.get(at))), was = new Set(on.map(at => picture.rest.get(at).color));
    assert.deepEqual([on.length > 0, colors.size, was.size], [true, 1, 1], `${design.id} ${view}`);
    const [color] = colors, [before] = was;
    (is[color] ?? (color === before ? is.same : others)).push(`${design.id} ${view}`);
  }
  const both = (...ids) => ids.flatMap(id => VIEWS.map(view => `${id} ${view}`)), sorted = list => [...list].sort();
  assert.deepEqual(others, []);
  // Its color, or a shade darker, as it is on them.
  assert.deepEqual(sorted(is[BLUE]), sorted(['discord front', ...both('ferris', 'ares', 'anubis')]));
  assert.deepEqual(sorted(is[DARKER]), sorted(both('android', 'zeus', 'poseidon', 'hades', 'cerberus', 'athena', 'artemis', 'hermes', 'apollo', 'persephone', 'phoenix', 'medusa', 'puss-in-boots')));
  // A mask, the dark round an eye, a line that stays of it.
  assert.deepEqual(sorted(is.same), sorted(both('corner', 'panda', 'skeleton', 'spider', 'bastet', 'anansi', 'cheshire-cat', 'dracula', 'frankenstein', 'snake', 'nota-bot')));
});

test('each eye goes with the face around it, and one that is as it was shuts as ever', () => {
  const zeus = byId('zeus'), half = side => (ch, c) => (side(c) ? 'x' : ch), { art } = standingFigure(zeus, 'front'), middle = art[0].length / 2, lid = zeus.body.palette.s.toLowerCase();
  const one = inBlue(zeus, 'front', half(c => c < middle)), two = inBlue(zeus, 'front', (ch, c) => (c < middle ? 'x' : 'y'), { y: '#e01818' });
  const colorsOf = picture => lidsOn(zeus, picture).map(on => [...new Set(on.map(at => picture.shut.get(at)))].join());
  assert.deepEqual(colorsOf(one), [DARKER, lid]);
  assert.deepEqual([one.look.eyelids.length, one.look.eyelids[1]], [2, '']);
  assert.deepEqual(colorsOf(two), [DARKER, '#af1313']);
  // Only what most of its face is made of in blue, not the shade beside its nose that its lids have, too.
  const { S } = Object.fromEntries(Object.entries(standingFigure(zeus, 'front').follows).map(([ch, name]) => [name, ch]));
  assert.deepEqual(colorsOf(inBlue(zeus, 'front', ch => (ch === S ? 'x' : ch))), [DARKER, DARKER]);
  // In a skin it is a shade of what that makes of the blue.
  const look = lookFor(two.laid, 'red'), shut = shown(two.laid, 0, { look, pose: { eyes: 'closed' } }), letter = two.look.eyelids[0].slice(2);
  for (const at of lidsOn(zeus, two)[0]) assert.equal(shut.get(at), look.color(`@~${letter}`, 0, 0, 0).toLowerCase());
  // An eye without a lid shuts to a line in its own color: Hannah's are as dark as her hood, so nothing is seen of them.
  for (const view of VIEWS) {
    const { eyes, shut, rest } = inBlue(byId('hannah'), view), dark = eyes.flat().filter(at => rest.get(at).tag === byId('hannah').body.eyes.iris);
    assert.deepEqual([dark.length, ...new Set(dark.map(at => shut.get(at)))], [view === 'front' ? 2 : 1, BLUE], view);
  }
  // Painted ones as well: the frog's lids are a shade of its green that it has elsewhere too.
  const frog = byId('frog'), follows = standingFigure(frog, 'front').follows, green = inBlue(frog, 'front', ch => (follows[ch] === 'G' ? 'x' : ch));
  assert.ok(![...green.eyes.flat()].some(at => green.shut.get(at) === frog.body.palette.q.toLowerCase()));
});

test('what a picture says of its lids is checked like the rest of it', () => {
  const { design } = cleanDesign(bird({ eyes: { style: 'bead', w: 2, h: 1, at: [[2, 2], [6, 2]], lid: '@~K' } })), { laid, look } = inBlue(design, 'front');
  assert.deepEqual([look.eyelids.map(one => one.slice(0, 2)), cleanDesign(laid).notes], [['@~', '@~'], []]);
  const other = more => cleanDesign({ ...laid, body: { ...laid.body, variants: { ...laid.body.variants, [`${ONE}-0`]: { ...look, ...more } } } }).design.plays;
  assert.equal(other({}).length, 1);
  for (const eyelids of ['@K', ['K'], ['@?'], ['@~?'], ['red'], [null], Array(9).fill('')]) assert.equal(other({ eyelids }), undefined, JSON.stringify(eyelids));
});

// ---------- where its body is ----------
// That picture as somebody moves it: so many columns and rows, in a frame with room for it.
const ROOM = 6, moving = (art, [dc, dr], room = ROOM) => Array.from({ length: art.length + 2 * room }, (_, r) => Array.from({ length: art[0].length + 2 * room }, (_, c) => art[r - 2 * room - dr]?.[c - room - dc] ?? '.').join(''));
const PLACES = [[0, 0], [0, -1], [0, -5], [2, 0], [-3, -2], [4, -9]], shift = (map, [dc, dr]) => new Map([...map].map(([at, color]) => { const [c, r] = at.split(',').map(Number); return [`${c + dc},${r + dr}`, color]; }));

test('a clock\'s hands stay on its face in a picture in which it hops or leans, and are as long as ever', () => {
  const clock = byId('clock'), { art, colors, follows } = standingFigure(clock, 'front'), other = { ...colors, x: BLUE }, white = Object.keys(follows).find(ch => follows[ch] === 'W');
  // As it is, with a place for a hat, and in other colors: its face alone, and all but its eyes.
  const eyes = new Set(standingFigure(clock, 'front').parts.eyes.flat().map(String)), inks = [ch => ch, ch => (ch === white ? 'x' : ch), (ch, c, r) => (ch === '.' || eyes.has(`${c},${r}`) ? ch : 'x')];
  for (const [n, ink] of inks.entries()) for (const head of [false, true]) {
    const all = art.map((row, r) => [...row].map((ch, c) => ink(ch, c, r)).join('')), pictures = PLACES.map(([dc, dr]) => ({ art: moving(all, [dc, dr]), ...(head && { head: { cols: [ROOM + 6 + dc, ROOM + 10 + dc], top: 2 * ROOM + dr } }) }));
    const { design, left } = layPlays(clock, [play(pictures, other)], { colors: other, follows });
    assert.deepEqual(left, []);
    for (const time of [0, 5, 11].flatMap(hour => [0, 10, 25, 50].map(minute => new Date(2026, 0, 1, hour, minute).getTime()))) {
      const still = laidFlat(buildCompanion({ ...standsAtRest(clock, 'front').design, body: { ...clock.body, blink: undefined } }, { ...standsAtRest(clock, 'front').pose, time }, 0), lookFor(clock)), { lowest } = figureOf(clock, 'front');
      const rest = new Map([...still.values()].map(({ c, r, color }) => [`${c},${r - lowest}`, color])), first = shown(design, 0, { pose: { time } });
      if (!n) assert.equal(differ(first, rest), 0, new Date(time).toTimeString());
      PLACES.forEach((by, i) => assert.equal(differ(shown(design, i, { pose: { time } }), shift(first, by)), 0, `${n} ${head} ${by} ${new Date(time).toTimeString()}`));
    }
  }
});

test('all of ours: their eyes, a hat, clothes and what a skin adds go with the body, too', () => {
  const noon = new Date(2026, 0, 1, 12).getTime();
  const stiff = [], beep = ours.find(({ id }) => id === 'robot');
  // (And Beep with its arm further to the front than it has it: over the corner of its eye.)
  const held = { ...beep, id: 'held', body: { ...beep.body, side: { ...beep.body.side, armCol: 3 } } };
  let seen = 0;
  for (const design of [...ours, held]) for (const view of VIEWS) {
    const { art, colors, follows } = standingFigure(design, view) || {};
    if (!art || Math.max(art.length, art[0].length) + 2 * ROOM > 48) continue;
    const { design: laid, left } = layPlays(design, [play(PLACES.map(by => moving(art, by)), colors, { view })], { colors, follows });
    if (left[0]?.why === 'room') continue;                                          // (too many looks of its own)
    assert.deepEqual(left, []);
    const badge = [[1, 1, [Object.keys(design.body.palette)[0]]]], added = { front: badge, side: badge };
    seen++;
    // Its eyes are the engine's in all of them, also in a high hop, and not where something else has their color (Zeus's white hair).
    const eyes = laid.plays[0].steps.map(([name]) => looksIn(laid, view)[name].eyes);
    assert.deepEqual(eyes, PLACES.map(([dc, dr]) => eyes[0]?.map(([c, r]) => [c + dc, r + dr])), `${design.id} ${view}`);
    if (eyes[0]?.length === 0) stiff.push(`${design.id} ${view}`);
    for (const pose of [{ outfit: { head: 'tophat', body: design.outfits?.includes('body') ? 'suit' : 'none' } }, { outfit: { head: 'nightcap', body: 'none' } }, { extra: added }]) {
      // (Which color each square is meant to have: some glitter by their place.)
      const quiet = { ...laid, body: { ...laid.body, flicker: undefined } }, look = { ...lookFor(laid), color: tag => tag }, at = i => shown(quiet, i, { look, pose: { ...pose, time: noon } }), first = at(0);
      PLACES.forEach((by, i) => assert.equal(differ(at(i), shift(first, by)), 0, `${design.id} ${view} ${JSON.stringify(pose)} ${by}`));
    }
  }
  assert.deepEqual(stiff, ['held side']);                         // (its eye is part of the picture: an arm lies over it)
  assert.ok(seen > 150, String(seen));
});

test('a body that stays where it is, or that nobody could say of where it went, isn\'t moved', () => {
  const movedIn = (design, arts, colors, more) => Object.values(looksIn(layPlays(design, [play(arts, colors, more)], { colors }).design, more?.view ?? 'front')).filter(look => look.arms === false).map(look => look.moved);
  // Its eyes look up, its arms wave, it bends its knees: its body is where it was.
  assert.deepEqual(movedIn(bird(), [figure.art, lookingAside([0, -1]), lookingAside([2, 1])], figure.colors), [undefined, undefined, undefined]);
  // Rolled up on the ground, a few squares of it.
  const curled = moving(figure.art, [0, 0], 0).map((row, r) => (r < figure.art.length - 3 ? row.replace(/./g, '.') : row));
  assert.deepEqual(movedIn(bird(), [curled], figure.colors), [undefined]);
  assert.deepEqual(movedIn(bird(), [moving(figure.art, [0, 0]), moving(figure.art, [-3, -4])], figure.colors), [undefined, [-3, -4]]);
});

test('a large body is found where it went when much of it has other colors, and that takes no time', () => {
  // (Every other square has another color. Looked at square by square, each place it could be in takes nearly all of them.)
  const palette = { K: '#208040', L: '#60c080', M: '#c02020', N: '#e0e0e0' }, art = Array.from({ length: 32 }, (_, r) => Array.from({ length: 32 }, (_, c) => (Math.hypot(c - 15.5, r - 15.5) < 16 ? 'KLMN'[(c * 7 + r * 3 + (c * r) % 5) % 4] : '.')).join(''));
  const large = bird({ palette, art, eyes: { style: 'pupil', at: [[9, 9], [21, 9]], color: '#101010' }, legs: { cols: [10, 21], length: 2, color: '#d08020' } }), whole = standingFigure(large, 'front'), letters = Object.keys(whole.colors).filter(ch => Object.values(palette).includes(whole.colors[ch]));
  assert.equal(letters.length, 4);
  const other = (rows, k) => rows.map((row, r) => [...row].map((ch, c) => (letters.includes(ch) && (c + r + k) % 2 ? letters[(letters.indexOf(ch) + 1 + (c * r) % 3) % 4] : ch)).join('')), ways = [[0, 0], [3, 0], [-2, -1], [5, -6], [-6, -3], [0, -9], [6, -2]];
  const pictures = ways.map((by, k) => other(moving(whole.art, by), k)), lay = arts => layPlays(large, [play(arts, whole.colors)], { colors: whole.colors }).design;
  assert.deepEqual(Object.values(looksIn(lay(pictures))).map(look => look.moved ?? [0, 0]), ways);
  const many = Array.from({ length: 24 }, (_, i) => other(moving(whole.art, ways[i % 7]).map((row, r) => (r === i ? `${row.slice(0, 20)}.${row.slice(21)}` : row)), i));
  const took = Array.from({ length: 3 }, () => { const from = process.cpuUsage(); lay(many); const { user, system } = process.cpuUsage(from); return (user + system) / 1000; });
  assert.ok(Math.min(...took) < (process.env.CI ? 150 : 60), `${took} ms`);   // (a shared computer is slower; square by square it would be several times as long there, too)
});

// How a picture of a companion looks in clothes or a hat, and at rest in the same: the tags by their squares. (Some glitter by their place.)
const NOON = new Date(2026, 0, 1, 12).getTime(), TAGS = { color: tag => tag }, clothesOf = design => Object.keys(wardrobe(design, 'body')).filter(body => body !== 'none'), clothed = ours.filter(({ outfits }) => outfits?.includes('body'));
const worn = (laid, i, outfit) => shown({ ...laid, body: { ...laid.body, flicker: undefined } }, i, { look: { ...lookFor(laid), ...TAGS }, pose: { time: NOON, outfit: { head: 'none', body: 'none', ...outfit } } });
const atRestIn = (design, view, outfit) => { const { design: still, pose } = standsAtRest(design, view), { lowest } = figureOf(design, view); return new Map(buildCompanion(still, { ...pose, outfit: { head: 'none', body: 'none', ...outfit } }, 0).layers.flatMap(({ px, limb }) => px || limb.px).map(([c, r, tag]) => [`${c},${r - lowest}`, tag])); };
const squaresOf = map => [...map.keys()].map(at => at.split(',').map(Number)), rowsOf = map => squaresOf(map).map(([, r]) => r), colsOf = map => squaresOf(map).map(([c]) => c);
const picturesOf = (laid, view, number = 0) => laid.plays[number].steps.map(([name]) => looksIn(laid, view)[name]);
// What the outfit puts on it: the squares that are others with it.
const puts = (laid, i, outfit) => { const bare = worn(laid, i), dressed = worn(laid, i, outfit); return new Map([...dressed].filter(([at, tag]) => bare.get(at) !== tag)); };

test('all clothes go along in a hop or a lean, a cape as long as when it stands, and none goes under the ground', () => {
  let seen = 0;
  for (const design of clothed) for (const view of VIEWS) {
    const { art, colors, follows } = standingFigure(design, view) || {};
    if (!art || Math.max(art.length, art[0].length) + 2 * ROOM > 48) continue;
    const { design: laid } = layPlays(design, [play(PLACES.map(by => moving(art, by)), colors, { view })], { colors, follows });
    // (The glints of the armor and the stripes of a scarf or a chain go by the place: of these which squares they are.)
    for (const body of clothesOf(design)) {
      const on = i => { const all = puts(laid, i, { body }); return ['armor', 'scarf', 'chain'].includes(body) ? new Map([...all.keys()].map(at => [at, body])) : all; }, first = on(0);
      PLACES.forEach((by, i) => assert.equal(differ(on(i), shift(first, by)), 0, `${design.id} ${view} ${body} ${by}`));
    }
    // The cape is the one it has at rest: as wide, and down to the same row.
    const cape = map => { const red = new Map([...map].filter(([, tag]) => ['#d23a3a', '#8f2020'].includes(tag.toLowerCase()))); return [Math.min(...colsOf(red)), Math.max(...colsOf(red)), Math.max(...rowsOf(red))]; };
    if (clothesOf(design).includes('cape')) assert.deepEqual(cape(worn(laid, 0, { body: 'cape' })), cape(atRestIn(design, view, { body: 'cape' })), `${design.id} ${view}`);
    seen++;
  }
  assert.ok(seen > 30, String(seen));
  // With its knees bent the body is two rows lower: the cape lies on the ground then.
  const { art, colors, follows, parts } = standingFigure(byId('skeleton'), 'front'), legs = Math.min(...parts.legs.flat().map(([, r]) => r)), bent = moving(art.filter((_, r) => r !== legs && r !== legs + 1), [0, 0]);
  const { design } = layPlays(byId('skeleton'), [play([moving(art, [0, 0]), ['.'.repeat(bent[0].length), '.'.repeat(bent[0].length), ...bent]], colors)], { colors, follows });
  assert.deepEqual(looksIn(design)[`${ONE}-1`].moved, [0, 2]);
  for (const i of [0, 1]) assert.equal(Math.max(...rowsOf(puts(design, i, { body: 'cape' }))), 0);
});

// A picture of one of ours with its head moved over a body that stays, in a frame with room for it. (neck: the first row of art that isn't its head)
const nodding = ({ art }, neck, [dc, dr], room = 4) => {
  const frame = moving(art, [0, 0], room), from = 2 * room;
  return frame.map((row, r) => [...row].map((ch, c) => { const head = r - dr < from + neck ? frame[r - dr]?.[c - dc] ?? '.' : '.'; return head !== '.' ? head : r >= from + neck ? ch : '.'; }).join(''));
};

test('where only its head moves, clothes stay on the body, and the hat and the eyes go with the head', () => {
  let seen = 0;
  for (const id of ['skeleton', 'elf', 'zombie', 'gingerbread']) for (const view of VIEWS) {
    const design = byId(id), stands = standingFigure(design, view), { art, colors, follows } = stands, { rig, lowest } = figureOf(design, view), neck = rig.ar - lowest + art.length - 1, ways = [[0, 0], [2, 0], [-2, 0], [3, 0], [0, 1], [0, 2], [1, 1]];
    const { design: laid } = layPlays(design, [play(ways.map(by => nodding(stands, neck, by)), colors, { view })], { colors, follows }), looks = picturesOf(laid, view), below = neck - art.length + 1;
    assert.deepEqual(looks.map(look => look.moved), ways.map(() => undefined), `${id} ${view}`);
    const hat = puts(laid, 0, { head: 'tophat' });
    ways.forEach((by, i) => {
      const at = `${id} ${view} ${by}`;
      for (const body of clothesOf(design)) {
        // Under what the head covers it is dressed as ever.
        const as = map => new Map([...map].filter(([square]) => Number(square.split(',')[1]) >= below + by[1])), still = as(worn(laid, 0, { body }));
        assert.equal(differ(as(worn(laid, i, { body })), still), 0, `${at} ${body}`);
      }
      assert.equal(differ(puts(laid, i, { head: 'tophat' }), shift(hat, by)), 0, `${at} hat`);
      assert.deepEqual(looks[i].eyes, looks[0].eyes?.map(([c, r]) => [c + by[0], r + by[1]]), `${at} eyes`);
      seen++;
    });
  }
  assert.equal(seen, 56);
});

test('no head goes its own way for an arm in front of the body, a few squares in other colors, or a pattern all over it', () => {
  for (const design of clothed) {
    const { art, colors, follows } = standingFigure(design, 'front'), all = { ...colors, x: BLUE, y: '#e8c05a' }, by = [1, -3], hop = moving(art, by), { rig, lowest } = figureOf(design, 'front'), chest = rig.ar - lowest + hop.length - 1 + by[1], middle = Math.floor(hop[0].length / 2);
    const inks = [row => row, (row, r) => (r === chest || r === chest + 1 ? `${row.slice(0, middle - 3)}xxxxx${row.slice(middle + 2)}` : row), (row, r) => row.replace(/[^.]/g, (ch, c) => ((r * 7 + c * 3) % 11 ? ch : 'x')), (row, r) => row.replace(/[^.]/g, (_, c) => ((r + c) % 3 ? 'x' : 'y'))];
    const { design: laid } = layPlays(design, [play(inks.map(ink => hop.map(ink)), all)], { colors: all, follows });
    for (const look of picturesOf(laid)) assert.deepEqual([look.moved, look.head], [by, undefined], design.id);
  }
});

test('where its body isn\'t as it stands, a hat sits on top of what is drawn, in the middle', () => {
  // A low heap of one color with its eyes shut, as wide as it stands: asleep.
  const heap = (w, ch, high = 6) => Array.from({ length: high }, (_, r) => Array.from({ length: w }, (_, c) => { const x = (c + 0.5 - w / 2) / (w / 2), y = (high - r - 0.5) / high; return x * x + y * y > 1.02 ? '.' : r === 3 && Math.abs(c + 0.5 - w / 2) > 1 && Math.abs(c + 0.5 - w / 2) < 4 ? 'x' : ch; }).join(''));
  const over = [];
  const sits = (laid, art, name) => {
    const top = art.findIndex(row => /[^.]/.test(row)) - art.length + 1, hat = puts(laid, 0, { head: 'tophat' }), low = Math.max(...rowsOf(hat)), cols = colsOf(new Map([...hat].filter(([at]) => at.endsWith(`,${low}`)))), first = art.find(row => /[^.]/.test(row)), left = Math.floor(first.length / 2);
    assert.ok(low >= top - 1, `${name}: ${top - 1 - low} rows above it`);
    const brim = (Math.min(...cols) + Math.max(...cols)) / 2, off = brim - ((first.search(/[^.]/) + first.search(/\.*$/) - 1) / 2 - left), deep = art.filter((row, r) => r - art.length + 1 <= low && /[^.]/.test(row[Math.round(brim) + left] ?? '.')).length;
    assert.ok(deep <= 1, `${name}: ${deep} rows inside it`);
    // (Now and then a heap has the color of its body where that is, so it is taken for it and wears the hat where that does: a
    // row lower, or where it slopes. How often: below.)
    if ({ ...laid.body.variants, ...laid.body.side?.variants }[`${ONE}-0`].moved) { if (deep || Math.abs(off) > 1) over.push(name); return; }
    assert.equal(low, top - 1, `${name}: right on top`);
    assert.ok(Math.abs(off) <= 1, `${name}: ${off} beside the middle`);
  };
  let seen = 0, bare = 0;
  for (const design of ours) for (const view of VIEWS) {
    const { art, colors } = standingFigure(design, view) || {};
    if (!art || !(view === 'side' ? design.body.side : design.body).art) continue;
    const count = ch => art.join('').split(ch).length, ch = Object.keys(colors).sort((a, b) => count(b) - count(a))[0], all = { ...colors, x: '#101010' };
    for (const high of [3, 4, 6]) {
      const low = heap(art[0].length, ch, high), { design: laid, left } = layPlays(design, [play([low], all, { view, as: 'sleep' })], { colors: all });
      if (left.length || high > art.length / 2) continue;
      sits(laid, low, `${design.id} ${view} ${high}`);
      seen++;
      if (!(view === 'side' ? design.body.side : design.body).head) bare++;
    }
  }
  assert.ok(seen > 500 && bare > 11 && over.length < seen / 20, `${seen}, ${bare}, ${over.join(', ')}`);
  // Another shape altogether, in a frame with room above it: Glyph as a question mark.
  const { art, letters } = { art: ['..............', '..............', '....xxxxxx....', '...xx....xx...', '.........xx...', '........xx....', '.......xx.....', '......xx......', '..............', '......xx......'], letters: { x: '#101010' } }, { design: asks } = layPlays(byId('glyph'), [play([art], letters)], { colors: letters });
  sits(asks, art, 'glyph');
  // Beep on its head, its feet up: nothing sits in the middle of it, where its head is as it stands.
  const beep = byId('robot'), { art: stands, colors } = standingFigure(beep, 'front');
  sits(layPlays(beep, [play([[...stands].reverse()], colors)], { colors }).design, [...stands].reverse(), 'robot');
  // A head somebody marked stays where it is.
  const marked = layPlays(byId('mail'), [play([{ art: heap(14, 'm'), head: { cols: [1, 3], top: 2 } }], { m: '#3088e8', x: '#101010' })], { colors: { m: '#3088e8', x: '#101010' } }).design;
  assert.deepEqual(looksIn(marked)[`${ONE}-0`].head, { cols: [1, 3], top: 2 });
});

test('with something painted on its head it is still found where it went', () => {
  let seen = 0;
  for (const design of ours) for (const view of VIEWS) {
    const stands = standingFigure(design, view);
    if (!stands || Math.max(stands.art.length, stands.art[0].length) + 2 * ROOM > 48) continue;
    // A party hat of its own, as wide as its head.
    const { cols: [from, to], top } = headOn(stands, design, view), by = [2, -3], all = { ...stands.colors, x: '#e0a010' };
    const hat = moving(stands.art, by).map((row, r) => [...row].map((ch, c) => { const [hc, hr] = [c - ROOM - by[0], r - 2 * ROOM - by[1]]; return hc >= from && hc <= to && hr < top && hr >= top - 3 ? 'x' : ch; }).join(''));
    const { design: laid, left } = layPlays(design, [play([hat], all, { view })], { colors: all, follows: stands.follows });
    if (left.length) continue;                                                       // (too many looks of its own)
    assert.deepEqual(picturesOf(laid, view)[0].moved, by, `${design.id} ${view}`);
    seen++;
  }
  assert.ok(seen > 150, String(seen));
});

test('a picture that is there twice, also in two animations, is looked at once', () => {
  const still = moving(figure.art, [0, 0]), hop = moving(figure.art, [1, -2]), { design } = layPlays(bird(), [play([hop], figure.colors), play([still, hop], figure.colors, { id: idOf(2) })], { colors: figure.colors }), { [`${ONE}-0`]: one, [`${idOf(2)}-1`]: two } = looksIn(design);
  assert.deepEqual(one.moved, [1, -2]);
  // (The very same answer, not only an equal one.)
  assert.equal(one.moved, two.moved);
});

test('one that is left out is left out before anybody looks for its body', () => {
  // 96 large pictures in 237 kB, in a color that a skin of its own hardly shows: looking in each of them took most of a second.
  const large = Array.from({ length: 46 }, (_, r) => Array.from({ length: 48 }, (_, c) => 'KLM'[(c * 7 + r * 3 + (c * r) % 5) % 3]).join('')), misty = { ...bird({ art: large, eyes: { style: 'pupil', at: [[2, 2], [40, 2]], color: '#101010' }, legs: { cols: [2, 45], length: 2, color: '#d08020' }, palette: { ...PALETTE, L: '#c04020' } }), skins: { mist: { label: 'Mist', opacity: { K: 0.02 } } } }, green = { K: '#208040' };
  const plays = [1, 2, 3, 4].map(n => play(Array.from({ length: 24 }, (_, i) => Array.from({ length: 48 }, (_, r) => (r === 0 ? `${'K'.repeat(i)}.${'K'.repeat(47 - i)}` : r === 1 ? `${'K'.repeat(n)}.${'K'.repeat(47 - n)}` : 'K'.repeat(48)))), green, { id: idOf(n) }));
  const took = Array.from({ length: 3 }, () => { const from = process.cpuUsage(), { left } = layPlays(misty, plays, { colors: green, follows: { K: 'K' } }), { user, system } = process.cpuUsage(from); assert.deepEqual(left.map(({ why }) => why), Array(4).fill('empty')); return (user + system) / 1000; });
  assert.ok(Math.min(...took) < 250, `${took} ms`);
});

test('what a picture says of where its body is is checked like the rest of it', () => {
  const { design } = layPlays(cleanDesign(bird()).design, [play([moving(figure.art, [1, -2])], figure.colors)], { colors: figure.colors }), look = looksIn(design)[`${ONE}-0`];
  assert.deepEqual([look.moved, cleanDesign(design).notes], [[1, -2], []]);
  const other = moved => cleanDesign({ ...design, body: { ...design.body, variants: { ...design.body.variants, [`${ONE}-0`]: { ...look, moved } } } }).design.plays;
  assert.equal(other([-2, -48]).length, 1);
  for (const moved of [3, [1], [1, 2, 3], [0.5, 0], [0, 49], ['0', '0'], [null, 0]]) assert.equal(other(moved), undefined, JSON.stringify(moved));
});

test('ours as they stand: a blink changes only their eyes', () => {
  const noon = new Date(2026, 0, 1, 12).getTime();
  for (const design of ours) for (const view of VIEWS) {
    const { art, colors, follows, parts } = standingFigure(design, view) || {};
    if (!parts?.eyes.length) continue;
    const { design: laid } = layPlays(design, [play([art], colors, { view })], { colors, follows }), [open, shut] = [false, true].map(blink => shown(laid, 0, { pose: { blink, time: noon } }));
    const eyes = new Set(parts.eyes.flat().map(([c, r]) => `${c - Math.floor(art[0].length / 2)},${r - art.length + 1}`));
    assert.deepEqual([...open].filter(([at, color]) => shut.get(at) !== color && !eyes.has(at)), [], `${design.id} ${view}`);
  }
});

// ---------- colors ----------
const many = Object.fromEntries([...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef'].map((ch, i) => [ch, `#${((i * 0x2f1b3d + 0x10305) % 0x1000000).toString(16).padStart(6, '0')}`]));

test('32 new colors change nothing of the main drawing, in any shared skin or as an evil one', () => {
  for (const design of [...['bit', 'fox', 'santa', 'slime', 'unread', 'dog', 'clippy', 'ares', 'jellyfish', 'lull'].map(byId), ...made.slice(0, 30).map(one => one.design)]) {
    const [first] = design.body.art, w = first.length + (first.length < 34 ? 2 * Math.ceil((34 - first.length) / 2) : 0), art = Array(6).fill(Object.keys(many).join('').padEnd(w, 'A')), { design: laid, left } = layPlays(design, [play([art], many)], { colors: many });
    assert.deepEqual(left, []);
    assert.ok(Object.keys(laid.body.palette).length > Object.keys(design.body.palette).length + 20);
    const pose = { view: 'front', face: 1, bw: first.length, bh: design.body.art.length, leg: 1, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', pace: 0 };
    for (const key of Object.keys(SKINS)) for (const evil of [false, true]) {
      const [a, b] = [design, laid].map(one => { const look = lookFor(one, key); return evil ? evilLook(one, look) : look; }), [was, is] = [[design, a], [laid, b]].map(([one, look]) => buildCompanion(one, pose, 0).layers.flatMap(({ px, limb }) => px || limb.px).map(([c, r, tag]) => colorOf(tag, c, r, 700, look)));
      assert.equal(b.main, a.main);
      assert.deepEqual(is, was, `${design.id ?? 'made'}, ${key}${evil ? ', evil' : ''}`);
    }
  }
});

test('a square gets the letter it follows, else the design\'s of its color, else a new one, in the order of the pictures', () => {
  const colors = { a: '#208040', b: '#60C080', c: '#abcdef', d: '#fedcba', e: '#101010' }, art = ['dcdcdcdcdc', 'aaaaabbbbb', 'eeeeeaaaaa', 'aaaaaaaaaa'], bald = bird({ eyes: { style: 'none', at: [], closed: { m: 'K' } } });
  const [x, y, z] = PICTURE_LETTERS, laid = (design, follows, plays = [play([art], colors)]) => layPlays(design, plays, { colors, follows }).design.body;
  const { palette, variants } = laid(bald, {});
  assert.deepEqual(variants[`${ONE}-0`].art, [(x + y).repeat(5), 'KKKKKMMMMM', `${z.repeat(5)}KKKKK`, 'K'.repeat(10)]);          // (m shuts with its eyes: not that one)
  assert.deepEqual(palette, { ...PALETTE, [x]: '#fedcba', [y]: '#abcdef', [z]: '#101010' });
  assert.deepEqual(laid(bald, { a: 'L', c: 'M', e: 'm', d: 'gone' }).variants[`${ONE}-0`].art, [(x + 'M').repeat(5), 'LLLLLMMMMM', 'mmmmmLLLLL', 'L'.repeat(10)]);
  // Another play has the same new colors: the same letters. And one that is used already isn't given out.
  const two = laid(bald, {}, [play([art], colors), play([[...art].reverse()], colors, { id: idOf(2) })]);
  assert.deepEqual([Object.keys(two.palette).length, two.variants[`${idOf(2)}-0`].art[3]], [7, (x + y).repeat(5)]);
  assert.equal(laid(bird({ ...bald.body, palette: { ...PALETTE, [x]: '#222222' }, art: bald.body.art.map(row => row.replace('M', x)) }), {}).variants[`${ONE}-0`].art[0], (y + z).repeat(5));
});

test('no letter that something else is drawn for now and then, nor one that can hardly be seen', () => {
  const swaps = { flicker: { every: 100, frames: [{ m: 'K' }] }, blink: { letter: 'm', off: 'K', period: 400 }, reads: ['mK'], hat: { letters: 'm', head: { cols: [1, 2], top: 0 } } }, colors = { a: '#101010', k: '#208040' }, art = Array(4).fill('aaaakkkkkk');
  for (const [field, value] of Object.entries(swaps)) assert.equal(layPlays(bird({ [field]: value }), [play([art], colors)], { colors }).design.body.variants[`${ONE}-0`].art[0][0], PICTURE_LETTERS[0], field);
  for (const see of ['#10101008', '#101010ff', '#101010C0']) {
    const letter = layPlays(bird({ palette: { ...PALETTE, m: see } }), [play([art], colors)], { colors }).design.body.variants[`${ONE}-0`].art[0][0];
    assert.equal(letter, see === '#10101008' ? PICTURE_LETTERS[0] : 'm', see);
  }
});

test('a limb keeps the color it has in a skin of its own, also when the body has the same one', () => {
  const pink = '#ff70b0', android = byId('android'), rosy = { ...android, skins: { ...android.skins, rosy: { label: 'Rosy', colors: { legs: pink } } } }, { art, colors, follows, parts } = standingFigure(rosy, 'front');
  const { design, left } = layPlays(rosy, [play([art], colors)], { colors, follows }), count = look => [...shown(design, 0, { look }).values()].filter(color => color === pink).length;
  assert.deepEqual([left, cleanDesign(design).notes], [[], cleanDesign(rosy).notes]);
  assert.equal(count(lookFor(design, 'rosy')), art.join('').split(Object.keys(follows).find(ch => follows[ch] === 'legs')).length - 1);
  assert.ok(count(lookFor(design, 'rosy')) >= parts.legs.length && count(lookFor(design)) === 0);
  // Laid in again it is the same, and without plays the letters are gone.
  assert.deepEqual(layPlays(design, [play([art], colors)], { colors, follows }).design, design);
  assert.deepEqual(layPlays(design, [], {}).design, rosy);
  // What a picture follows in a design without that limb, or with that letter in its drawing, is its color.
  const legs = { cols: [1, 6], length: 1, color: '#208040' }, one = play([Array(4).fill('aaaaaa')], { a: '#208040' }), drawn = more => layPlays(bird(more), [one], { colors: { a: '#208040' }, follows: { a: 'legs' } }).design.body;
  assert.deepEqual([drawn({ legs }), drawn({ legs: { style: 'none', length: 0 } }), drawn({ legs, palette: { ...PALETTE, [LIMB_LETTERS.legs]: '#222222' } })].map(body => body.variants[`${ONE}-0`].art[0][0]), [LIMB_LETTERS.legs, 'K', 'K']);
});

test('ours in each skin of their own: as a picture they have the colors they have at rest', () => {
  const odd = new Map();
  let seen = 0;
  for (const design of ours.filter(({ skins }) => skins)) for (const view of VIEWS) {
    const figure = standingFigure(design, view);
    if (!figure) continue;
    const { colors, follows } = figure, { design: laid } = layPlays(design, [play([figure.art], colors, { view })], { colors, follows }), rest = figureOf(design, view);
    for (const [key, { body, colors: its }] of Object.entries(design.skins)) if (!body && its) {
      const look = lookFor(design, key), is = shown(laid, 0, { look: lookFor(laid, key), pose: { time: new Date(2026, 0, 1, 3).getTime() } });
      const was = new Map([...rest.squares.values()].map(({ c, r, tag, ink }) => [`${c},${r - rest.lowest}`, colorOf(tag, c, r, 0, look, ink).slice(0, 7).toLowerCase()]));
      const n = differ(was, is);
      seen++;
      if (n) odd.set(`${design.id} ${view}`, Math.max(n, odd.get(`${design.id} ${view}`) || 0));
    }
  }
  // Two have what goes on over every picture, and a thin arm behind the body is a shade darker, which only a color of its own can be.
  assert.ok(seen > 800);
  assert.deepEqual(Object.fromEntries(odd), { 'ghost side': 1, 'mantis-shrimp front': 8, 'mantis-shrimp side': 8, 'cassette side': 1, 'clock front': 6, 'mail side': 1, 'steam side': 1 });
});

// ---------- looks ----------
test('its looks: the whole figure is in the picture, the same picture is one look, a head goes along', () => {
  const colors = { a: '#208040' }, art = Array(4).fill('aaaa'), head = { cols: [1, 2], top: 0 }, design = { ...bird(), body: { ...bird().body, side: { art: ['KKKKKK', 'KKKKKK', 'KKKKKK'], eyes: [[3, 0]], legs: [1, 4] }, variants: { leap: { art: bird().body.art } } } };
  const one = play([art, { art, head }, art, { art, head: { ...head, top: 1 } }], colors, { as: 'walk', view: 'side', back: true }), { design: laid } = layPlays(design, [one], { colors });
  assert.deepEqual(laid.plays, [{ id: ONE, label: 'Test', as: 'walk', view: 'side', back: true, stride: 3, steps: [[`${ONE}-0`, 200], [`${ONE}-1`, 200], [`${ONE}-0`, 200], [`${ONE}-2`, 200]] }]);
  // (Without its legs in it, its body is on the ground: a row lower than at rest.)
  const look = { art: Array(4).fill('KKKK'), arms: false, legs: [], hanging: false, tail: false, moved: [0, 1], eyes: [] };
  assert.deepEqual(laid.body.side.variants, { [`${ONE}-0`]: look, [`${ONE}-1`]: { ...look, head }, [`${ONE}-2`]: { ...look, head: { ...head, top: 1 } } });
  assert.deepEqual([laid.body.variants, laid.moves, laid.body.art], [design.body.variants, design.moves, design.body.art]);
});

test('without plays the design comes back as it is, and its earlier ones go with all they had', () => {
  const design = frozen(bird()), first = play([lookingAside([0, 1])], figure.colors), colors = { a: '#abcdef', b: '#fedcba' }, second = play([Array(4).fill('abab')], colors, { id: idOf(2) });
  assert.equal(layPlays(design, [], {}).design, design);
  const once = layPlays(design, [first, second], { colors: { ...figure.colors, ...colors }, follows: figure.follows });
  assert.equal(once.design.plays.length, 2);
  assert.deepEqual(layPlays(once.design, [], {}), { design, left: [] });
  assert.deepEqual(layPlays(frozen(once.design), [first, second], { colors: { ...figure.colors, ...colors }, follows: figure.follows }), once);
  // A look of its own stays.
  const more = bird({ variants: { leap: { art: design.body.art } } });
  assert.deepEqual(layPlays(layPlays(more, [second], { colors }).design, [], {}).design, more);
});

// ---------- each with letters of its own ----------
test('each has the letters of its own file: the same letter is another color, and follows another one, in each', () => {
  const art = Array(4).fill('aabbcc'), [one, two, three] = [{ a: '#abcdef', b: '#208040', c: '#fedcba' }, { a: '#fedcba', b: '#60c080', c: '#123456' }, { a: '#d08020', b: '#208040', c: '#208040' }];
  const plays = [one, two, three].map((colors, i) => play([art], colors, { id: idOf(i + 1) })), each = { [idOf(1)]: { colors: one, follows: { b: 'L' } }, [idOf(2)]: { colors: two }, [idOf(3)]: { colors: three, follows: { a: 'legs', b: 'K', c: 'X' } } };
  const { design, left } = layPlays(frozen(bird()), frozen(plays), frozen({ each })), rows = i => design.body.variants[`${idOf(i)}-0`].art[0], [x, y, z] = PICTURE_LETTERS;
  assert.deepEqual(left, []);
  // (A color two of them have is one letter of the design. A letter the design doesn't have is followed by nothing.)
  assert.deepEqual([1, 2, 3].map(rows), [`${x}${x}LL${y}${y}`, `${y}${y}MM${z}${z}`, `${LIMB_LETTERS.legs.repeat(2)}KKKK`]);
  [one, two, three].forEach((colors, number) => assert.equal(differ(shown(design, 0, { number }), painted(art, colors)), 0, String(number)));
  // Those for all count for one that has none of its own, and only for that.
  const mixed = layPlays(bird(), plays, { colors: two, follows: { b: 'M' }, each: { [idOf(1)]: { colors: one } } }).design;
  assert.deepEqual([shown(mixed), shown(mixed, 0, { number: 1 })].map((is, i) => differ(is, painted(art, [one, two][i]))), [0, 0]);
  // Where its body went is asked of each in its own colors: the same rows in two files are two pictures. (All of it is full, so only
  // the colors say where the body is, and with one color for all of them nothing does.)
  const colors = { ...figure.colors, q: '#7788ff' }, gray = Object.fromEntries(Object.keys(colors).map(ch => [ch, '#445566'])), hop = [...figure.art, ...Array(3).fill(figure.art[0])].map((row, r) => (r < figure.art.length ? row.replaceAll('.', 'q') : 'q'.repeat(row.length)));
  // (Beside the same rows in gray, and beside another picture in gray: the letters are the same.)
  const beside = rows => layPlays(bird(), [play([rows], colors, { id: idOf(2) }), play([hop], colors, { id: idOf(1) })], { each: { [idOf(2)]: { colors: gray }, [idOf(1)]: { ...figure, colors } } }).design.body.variants[`${idOf(1)}-0`];
  assert.deepEqual(beside(hop), beside(hop.slice(1)));
});

test('with a list of the skins it rests in, its pictures go into the looks of the others, and a skin it rests in doesn\'t count', () => {
  const look = { art: bird().body.art }, skins = { hat: { label: 'Hat', body: { variants: { leap: look } } }, cap: { label: 'Cap', body: { variants: { leap: look } } }, red: { label: 'Red', colors: { K: '#a02020' } } }, design = frozen({ ...bird(), skins });
  const green = { g: '#60c080' }, one = play([Array(4).fill('g'.repeat(10))], green), at = `${ONE}-0`, lay = (notIn, design_ = design) => layPlays(design_, [one], { each: { [ONE]: { colors: green, notIn } } });
  const { design: laid } = lay(['cap']);
  assert.deepEqual(laid.plays[0].notIn, ['cap']);
  assert.equal(laid.skins.hat.body.variants[at], laid.body.variants[at]);
  assert.deepEqual([laid.skins.red, laid.skins.hat.body.variants.leap], [skins.red, look]);
  assert.deepEqual([lay([]).design.plays[0].notIn, Object.keys(lay([]).design.skins.cap.body.variants)], [undefined, ['leap', at]]);
  // Without a list it's as ever, and taken out again nothing is left in a skin.
  assert.equal(layPlays(design, [one], { colors: green }).design.skins, skins);
  assert.deepEqual(layPlays(laid, [], {}), { design, left: [] });
  // Too faint to be seen in one skin: it can't play at all, unless it rests in that one.
  const pale = more => frozen({ ...design, skins: { ...skins, cap: { label: 'Cap', opacity: { M: 0.1 }, ...more } } });
  for (const more of [{}, { body: { variants: { leap: look } } }]) assert.deepEqual([[], ['cap']].map(notIn => lay(notIn, pale(more)).left), [[{ id: ONE, why: 'empty' }], []]);
});

// ---------- what can't play ----------
test('why one is left out, and that it leaves nothing behind', () => {
  const colors = { a: '#208040', b: '#abcdef', z: '#445566' }, art = (w = 10, h = 8, ch = 'b') => Array(h).fill(ch.repeat(w)), noise = (n, w = 10, h = 8) => art(w, h).map((row, r) => (r === 0 ? row.slice(1) + 'a' : r === 1 ? [...row].map((_, c) => ((n >> c) & 1 ? 'z' : 'b')).join('') : row));
  const floats = bird({ legs: { style: 'none', length: 3 } });
  floats.moves = { walk: 'none', travel: ['swim'], sleep: 'sit', attack: 'sword' };
  const left = (design, ...plays) => {
    const all = plays.map((one, k) => ({ ...one, id: idOf(k) })), got = layPlays(frozen(design), all, { colors });
    const gone = new Set(got.left.map(({ id }) => id));
    assert.deepEqual(got, { ...layPlays(design, all.filter(({ id }) => !gone.has(id)), { colors }), left: got.left });   // (as if it had never been there)
    assert.deepEqual((got.design.plays || []).map(({ id }) => id), all.map(({ id }) => id).filter(id => !gone.has(id)));
    if (!cleanDesign(design).notes.length) assert.deepEqual(cleanDesign(got.design), { design: got.design, notes: [] });
    return got.left.map(({ id, why }) => `${Number(id.slice(3))} ${why}`).join();
  };
  const idle = (...arts) => play(arts, colors), walk = play([art(), art()], colors, { as: 'walk' }), fly = play([art(), art()], colors, { as: 'fly' });
  assert.equal(left(bird(), walk, idle(art())), '');
  assert.equal(left(floats, walk, fly), '0 kind');
  assert.equal(left(bird(), fly), '0 kind');
  assert.equal(left(bird(), idle(art(9)), play([art()], colors, { view: 'side' }), idle(art(12, 20))), '0 size,1 size');
  assert.equal(left(floats, play([art(12), art(12)], colors, { as: 'fly' }), play([art(10, 7), art(10, 7)], colors, { as: 'fly' }), fly), '0 size,1 size');
  // Too little to see: three squares, or eyes that shut into nothing, or in a skin of its own.
  const few = ['bbb.......', ...art(10, 3, '.')], pale = bird({ eyes: { style: 'none', at: [], closed: { m: 'n' } }, palette: { ...PALETTE, n: '#10101000' } });
  assert.equal(left(bird(), idle(few), idle(['bbbb......', ...few.slice(1)])), '0 empty');
  const eyesOnly = layPlays(pale, [play([['eeee......', ...few.slice(1)]], { e: '#101010' })], { colors: { e: '#101010' }, follows: { e: 'm' } });
  assert.deepEqual(eyesOnly, { design: pale, left: [{ id: ONE, why: 'empty' }] });
  const ghostly = { ...bird(), skins: { mist: { label: 'Mist', opacity: { M: 0.1 } } } }, green = { g: '#60c080' };
  assert.deepEqual(layPlays(ghostly, [play([art(10, 4, 'g')], green)], { colors: green }).left, [{ id: ONE, why: 'empty' }]);
  // Too many: at one moment, of all, of looks, of drawings and squares, of letters.
  assert.equal(left(bird(), walk, walk, idle(art())), '1 room');
  assert.equal(left(bird(), ...Array(14).fill(idle(art()))), '12 room,13 room');
  const full = Array.from({ length: 24 }, (_, i) => noise(i));
  assert.equal(left(bird(), idle(...full), idle(...full.slice(0, 20)), idle(...full.slice(0, 5)), idle(...full.slice(0, 4))), '2 room');
  assert.equal(left(bird(), idle(...Array.from({ length: 24 }, (_, i) => noise(i, 48, 48))), idle(...Array.from({ length: 24 }, (_, i) => noise(i, 48, 48))), idle(art())), '1 room');
  const paints = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÀÁ'], each = Object.fromEntries(paints.map((ch, i) => [ch, `#${(i * 1111 + 4096).toString(16).padStart(6, '0')}`])), rows = [paints.slice(0, 32).join(''), paints.slice(32).join('')];
  const crowded = bird({ palette: { ...PALETTE, [PICTURE_LETTERS[5]]: '#fafafa' }, art: bird().body.art.map(row => row.replace('M', PICTURE_LETTERS[5])) });
  // (The legs of the bird have a color, whose letter is set aside: 63 are left.)
  assert.deepEqual([bird({ legs: { style: 'none', length: 0 } }), bird()].map(design => layPlays(design, [play([rows], each)], { colors: each }).left), [[], [{ id: ONE, why: 'room' }]]);
  assert.deepEqual(layPlays(crowded, [play([rows], each), play([[rows[0]]], each, { id: idOf(2) })], { colors: each }).left, [{ id: ONE, why: 'room' }]);
});

test('a block (Clawd) gets them on the drawing there is of it, and comes out as the block with the pictures in it', () => {
  const clawd = frozen(read('companions/clawd/design.json')), colors = { b: '#abcdef' };
  for (const [view, fits, not] of [['front', 10, 11], ['side', 11, 10]]) {
    const one = w => ({ ...play([Array(8).fill('b'.repeat(w))], colors), view }), { design, left } = layPlays(clawd, [one(fits)], { colors });
    assert.deepEqual(left, []);
    // Nothing of him is another but that, and he hasn't got a side now: a block has none.
    const { plays, body, ...others } = design, { palette, variants, sideVariants, ...block } = body, { body: was, ...ours } = clawd;
    assert.deepEqual([others, block], [ours, was]);
    assert.deepEqual([Object.values(palette), Object.keys({ ...variants, ...sideVariants }), !!sideVariants], [['#abcdef'], [plays[0].steps[0][0]], view === 'side']);
    // The other ways: laid in once more, taken out, and laid over by one who knows only what was sent.
    assert.deepEqual(layPlays(design, [one(fits)], { colors }).design, design);
    assert.deepEqual(withoutPlays(design), clawd);
    assert.deepEqual(laidOver(clawd, frozen(structuredClone(design))), design);
    assert.equal(laidOver(clawd, { ...structuredClone(design), plays: [{ ...plays[0], steps: [['none', 100]] }] }), null);
    assert.deepEqual(layPlays(clawd, [one(not)], { colors }), { design: clawd, left: [{ id: ONE, why: 'size' }] });
  }
  assert.equal(layPlays(clawd, [], {}).design, clawd);
  assert.equal(withoutPlays(clawd), clawd);
});

test('a design that is nearly full gives an answer', () => {
  // 43 drawings of 48 x 48 are 99,072 squares, so 928 are left. A skin of its own is looked at too.
  const large = Array(48).fill('K'.repeat(48)), full = frozen(cleanDesign(bird({ art: large, side: undefined, eyes: { style: 'none', at: [] }, variants: Object.fromEntries(Array.from({ length: 42 }, (_, i) => [`look${i}`, { art: large.map((row, r) => (r === i ? row.replace('K', 'M') : row)) }])) })).design);
  for (const [w, h, left] of [[32, 29, []], [32, 30, [{ id: ONE, why: 'room' }]], [48, 48, [{ id: ONE, why: 'room' }]]])
    for (const design of [full, { ...full, skins: { mint: { label: 'Mint', colors: { K: '#80e0b0' } } } }]) assert.deepEqual(layPlays(design, [play([Array(h).fill('b'.repeat(w))], { b: '#abcdef' })], { colors: { b: '#abcdef' } }).left, left, `${w} x ${h}`);
});

test('one of ours that has more than the check lets anybody have: only the pictures count', () => {
  const colors = { b: '#abcdef' };
  for (const id of ['ares', 'slime', 'medusa', 'goldfish', 'duck', 'jellyfish', 'cupid']) {
    const design = frozen(byId(id)), w = design.body.art[0].length, h = design.body.art.length, floats = ['jellyfish', 'cupid'].includes(id), pair = (w, h) => [Array(h).fill('b'.repeat(w)), Array(h).fill(`${'b'.repeat(w - 1)}.`)];
    const plays = ['walk', 'fly', 'idle', 'dance'].map((as, k) => play(pair(w, h), colors, { as, id: idOf(k) })), { design: laid, left } = layPlays(design, plays, { colors });
    assert.deepEqual(left, [{ id: idOf(floats ? 0 : 1), why: 'kind' }], id);
    const { plays: _, body, ...rest } = laid, { body: own, ...others } = design;
    assert.deepEqual([rest, body.art, Object.keys(own.variants || {})], [others, own.art, Object.keys(body.variants).filter(name => !isPicture(name))]);
  }
  // Corner stands on the ground and never walks: it has only its own way to get about.
  const corner = frozen(byId('corner')), art = [corner.body.art.map(row => row.replace(/[^.]/g, 'b'))];
  assert.deepEqual(layPlays(corner, ['walk', 'fly'].map((as, k) => play([...art, ...art], colors, { as, id: idOf(k) })), { colors }).left, [0, 1].map(k => ({ id: idOf(k), why: 'kind' })));
});

test('heaps of plays by chance: the check takes the design without a word, the same every time', () => {
  const HEAPS = Number(process.env.HEAPS) || 500, whys = new Map();
  let laidIn = 0;
  for (let seed = 0; seed < HEAPS; seed++) {
    let design, own = {};
    if (seed % 3 === 2) { try { design = cleanDesign(randomDesign(seed)).design; } catch (e) { assert.ok(e instanceof DesignError); continue; } } else { const source = (seed % 3 ? anySource : anyWalker)(seed); ({ design } = build(source)); own = source.colors; }
    if (!design || cleanDesign(design).notes.length) continue;
    const random = randomFrom(Math.imul(seed + 1, 2654435761) >>> 0), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), pick = list => list[whole(0, list.length - 1)], chance = p => random() < p;
    const stands = Object.fromEntries(VIEWS.map(view => [view, standingFigure(design, view, { colors: own })])), colors = { ...own, ...stands.front?.colors, ...stands.side?.colors };
    for (const ch of 'zyxwvutsrqponm') if (chance(0.4)) colors[ch] ??= `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}`;
    const letters = Object.keys(colors);
    if (!letters.length) continue;
    const plays = Array.from({ length: pick([1, 2, 3, 17]) }, (_, k) => {
      const as = pick(['idle', 'dance', 'idle', 'walk', 'fly', 'sleep', 'attack']), view = pick(VIEWS), main = (view === 'side' ? design.body.side?.art : design.body.art) ?? ['KKKK'], stand = stands[view]?.art;
      const w = as === 'fly' && chance(0.8) ? main[0].length : Math.max(4, Math.min(48, pick([main[0].length, main[0].length + 2, 47, 48, whole(4, 24)]))), h = as === 'fly' && chance(0.8) ? main.length : pick([main.length, 48, whole(2, 24)]), holes = pick([0, 0.4, 0.99]);
      // (Noise, or the standing one a little moved, with a few squares painted over.)
      const picture = () => { const cells = Array.from({ length: h }, () => Array.from({ length: w }, () => (stand && holes || chance(holes) ? '.' : pick(letters)))), left = Math.floor(w / 2) - Math.floor((stand?.[0].length ?? 0) / 2) + whole(-2, 2), top = h - (stand?.length ?? 0) - whole(0, 2);
        if (holes) stand?.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.' && cells[r + top]?.[c + left]) cells[r + top][c + left] = ch; }));
        for (let i = whole(0, 5); i; i--) cells[whole(0, h - 1)][whole(0, w - 1)] = pick(letters);
        return { art: cells.map(row => row.join('')), ms: whole(80, 300), ...(chance(0.2) && { head: { cols: [0, 1], top: whole(0, 1) } }) }; };
      const json = { id: idOf(k), name: `Play ${k}`, as, view, ...FIELDS[as], ...(chance(0.3) && { back: true }), pictures: Array.from({ length: as === 'walk' || as === 'fly' ? whole(2, 6) : pick([1, 2, 6, 24]) }, picture) };
      return cleanPlay(json, colors)?.play;
    }).filter(Boolean);
    const follows = Object.assign({}, chance(0.5) && stands.front?.follows), before = JSON.stringify(design), got = layPlays(frozen(design), frozen(plays), { colors, follows });
    assert.equal(JSON.stringify(design), before);
    assert.deepEqual(layPlays(design, plays, { colors, follows }), got, `${seed}: twice the same`);
    const { id, group, ...bare } = got.design;
    assert.deepEqual(cleanDesign(got.design, { made: true }), { design: bare, notes: [] }, `${seed}`);
    assert.deepEqual([...(got.design.plays || []).map(one => one.id), ...got.left.map(one => one.id)].sort(), plays.map(one => one.id).sort());
    laidIn += got.design.plays?.length ?? 0;
    for (const { why } of got.left) whys.set(why, (whys.get(why) || 0) + 1);
    // And it looks as it was painted, a color that follows a letter as that one is now. (Without what goes on over every
    // picture: a clock's hands, and lights that flicker. And the engine draws nothing smaller than 4 by 2.)
    const now = Object.fromEntries(letters.map(ch => [ch, ({ ...design.body.palette, ...limbColors(design.body) }[follows[ch]] ?? colors[ch]).slice(0, 7)]));
    const still = { ...got.design, body: { ...got.design.body, hands: undefined, flicker: undefined, blink: undefined } };
    (got.design.plays || []).forEach((one, number) => { const { pictures } = plays.find(({ id }) => id === one.id); if (pictures[0].art[0].length >= 4 && pictures[0].art.length > 1) assert.equal(differ(shown(still, 0, { number }), painted(pictures[0].art, now)), 0, `${seed} ${one.id}`); });
  }
  assert.ok(laidIn > HEAPS, `${laidIn} laid in`);
  assert.deepEqual([...whys.keys()].sort(), ['empty', 'kind', 'room', 'size']);
  assert.ok(LIMITS.plays === 16);
});
