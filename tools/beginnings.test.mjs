// Beginnings for an animation somebody makes (engine/beginnings.js), and what goes with its pictures.
//   node --test tools/beginnings.test.mjs                  all of ours and 200 made ones by chance
//   DRAWINGS=5000 node --test tools/beginnings.test.mjs    more of them
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { limbColors } from '../engine/arms.js';
import { mainOf } from '../engine/at-rest.js';
import { asDrawing } from '../engine/block.js';
import { airborne, possible } from '../engine/catalog.js';
import { cleanDesign, kindOf } from '../engine/design-check.js';
import { howLaid, layPlays } from '../engine/lay-plays.js';
import { LONGEST } from '../engine/play-moments.js';
import { cleanAnimation, cleanPlay, writeAnimation } from '../engine/own-file.js';
import { pictureAt, roundMs, roundOf, shapeIn } from '../engine/play-pictures.js';
import { colorOf } from '../engine/pixels.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { figureOf, standingFigure } from '../engine/standing.js';
import { begin, beginnings, headIn, headOn, readyPictures, retimed, withHeads } from '../engine/beginnings.js';
import { build } from '../maker/plans/free.js';
import { anySource, anyWalker } from './lib/drawn-sources.mjs';
import { extras, movementBodies } from './lib/movement-bodies.mjs';

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const designs = read('companions/index.json').map(id => read(`companions/${id}/design.json`));
const ours = designs.filter(({ body }) => body.kind === 'art'), byId = id => ours.find(design => design.id === id), VIEWS = ['front', 'side'], ID = 'my-000000000001';
const made = Array.from({ length: Number(process.env.DRAWINGS) || 200 }, (_, seed) => (seed % 2 ? anySource : anyWalker)(seed)).flatMap((source, seed) => { const { design } = build(source); return design ? [{ design, source, seed }] : []; });

// The squares of the eyes the engine draws, also those an arm lies over, counted as cellsOf does.
const eyesOf = (design, view) => { const { lies, lowest } = figureOf(design, view); return new Set(lies.flatMap(own => [...own]).map(at => `${at % 1024 - 512},${Math.floor(at / 1024) - 512 - lowest}`)); };
// A figure with all that is asked about it. more: `colors` for its letters.
function stood(design, view, floats, more) {
  const figure = standingFigure(design, view, more), of = { design, view, floats };
  return { design, view, floats, figure, of, main: mainOf(design, view), get all() { return (this.found ??= beginnings(figure, of)); }, get lies() { return (this.eyes ??= eyesOf(design, view)); }, begin: (id, as) => begin(id, figure, { ...of, as }) };
}
const oursIn = (id, view = 'front') => stood(byId(id), view, airborne(byId(id)));
const madeIn = ({ design, source }, view) => stood(design, view, kindOf(design.body) === 'floats', { colors: source.colors });
const named = play => ({ id: ID, name: 'Test', ...play });
const each = (it, ask) => { for (const { id, as } of it.all) for (const one of as) ask(it.begin(id, one), id, one); };

// ---------- looking at pictures ----------
const cellsOf = art => { const left = -Math.floor(art[0].length / 2), top = 1 - art.length; return new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[`${c + left},${r + top}`, ch]])))); };
const split = at => at.split(',').map(Number);
const rightOf = cells => Math.max(...[...cells.keys()].map(at => split(at)[0]));
// How many pieces a picture is in (touching at a corner is touching), and which empty squares are closed in.
function groups(squares, beside) {
  const left = new Set(squares), out = [];
  for (const first of left) { left.delete(first); const group = [first]; for (const at of group) { const [c, r] = split(at); for (const [dc, dr] of beside) { const next = `${c + dc},${r + dr}`; if (left.delete(next)) group.push(next); } } out.push(group); }
  return out;
}
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], AROUND = [...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]];
const pieces = cells => groups(cells.keys(), AROUND).length;
function closedIn(cells) {
  const at = [...cells.keys()].map(split), [l, r, t, b] = [Math.min(...at.map(q => q[0])) - 1, Math.max(...at.map(q => q[0])) + 1, Math.min(...at.map(q => q[1])) - 1, Math.max(...at.map(q => q[1])) + 1], empty = [];
  for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) if (!cells.has(`${x},${y}`)) empty.push(`${x},${y}`);
  return groups(empty, SIDES).filter(group => !group.includes(`${l},${t}`)).flat();
}
// Its parts' squares, counted as cellsOf does.
const placed = ({ art }, squares) => squares.map(([c, r]) => [c - Math.floor(art[0].length / 2), r + 1 - art.length]);

// What is true of each picture of a beginning, whatever the body.
function sound({ figure, main, lies }, play, id, as, name) {
  // (Flying it lies where its main drawing does: `under` rows higher.)
  const stands = cellsOf(figure.art), up = as === 'fly' ? figure.under : 0, eyes = placed(figure, figure.parts.eyes.flat()), arms = new Set(placed(figure, figure.parts.arms.flat()).map(String));
  const hips = Math.min(...placed(figure, figure.parts.legs.flat()).map(([, r]) => r)), { art: [first], art: { length: high } } = play.pictures[0];
  const startRight = id === 'bump' ? rightOf(cellsOf(play.pictures[0].art)) : 0;
  assert.equal(first.length % 2, figure.art[0].length % 2, name);
  if (as === 'fly') assert.deepEqual([first.length, high], [main[0].length, main.length], name); else assert.ok(first.length >= figure.art[0].length && high >= figure.art.length, name);
  for (const [i, { art }] of play.pictures.entries()) {
    const cells = new Map([...cellsOf(art)].map(([at, ch]) => { const [c, r] = split(at); return [`${c},${r - up}`, ch]; })), ground = Math.max(...[...cells.keys()].map(at => split(at)[1]));
    const dc = id === 'bump' ? (i === 1 ? -1 : rightOf(cells) - startRight) : 0;
    assert.ok(cells.size >= 4 && ground <= 0, name);
    assert.ok(pieces(cells) <= pieces(stands), `${name}: a part came off`);
    assert.ok(!eyes.length || [0, 1, -1, -2].some(by => eyes.every(([c, r]) => cells.get(`${c + dc},${r + by}`) === stands.get(`${c},${r}`))), `${name}: its eyes are whole`);
    // Where an arm was the body shows, and all the rest is as it was. Else nothing is empty inside it that was filled, there
    // and where it came from. (Between legs that swing it can be.)
    if (id === 'wave') for (const at of stands.keys()) assert.ok(arms.has(at) || cells.has(at), `${name}: ${at} is gone`);
    else {
      const empty = closedIn(cells).map(split).filter(([, r]) => id !== 'step' || r < hips);
      assert.ok([[0, 1], [-1], [-2]].some(from => empty.every(([c, r]) => from.some(by => !stands.has(`${c - dc},${r - by}`)))), `${name}: a hole`);
    }
  }
  // The first picture is it as it stands (of a step the second), only that no arm lies over an eye the engine draws.
  const begins = new Map([...cellsOf(play.pictures[id === 'step' ? 1 : 0].art)].map(([at, ch]) => { const [c, r] = split(at); return [`${c},${r - up}`, ch]; }));
  assert.deepEqual([...new Set([...begins.keys(), ...stands.keys()])].filter(at => begins.get(at) !== stands.get(at) && !lies.has(at)), [], `${name}: it as it stands`);
}

// ---------- every body ----------
// What the engine draws of a picture of its last play, in its colors.
function shown(design, i, pose) {
  const play = design.plays.at(-1), rig = buildCompanion(design, { view: play.view, face: 1, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', pace: 0, variant: play.steps[i][0], ...shapeIn(design, play, i), ...pose }, 0), look = lookFor(design);
  return new Map(rig.px.map(([c, r, tag]) => [`${c},${r}`, colorOf(tag, c, r, 0, look)]));
}
const looksOf = (design, view) => { const { body } = asDrawing(design); return Object.entries((view === 'side' ? body.side : body).variants).filter(([key]) => key.startsWith(ID)).map(([, look]) => look); };
// Lays one in: nothing is left out, and its eyes are alive.
function layIn(it, play, name) {
  const { design, view, figure } = it, { colors, follows } = figure, { design: laid, left } = layPlays(design, [named(play)], { colors, follows });
  assert.deepEqual(left, [], name);
  if (design.body.eyes.style !== 'none' && figure.parts.eyes.length) for (const { eyes } of looksOf(laid, view)) assert.ok(eyes.length, `${name}: the engine draws its eyes`);
  return laid;
}

test('ours, every beginning in both views: clean, whole, written and read again, and the engine plays it', () => {
  const count = {};
  for (const design of ours) for (const view of VIEWS) {
    const it = oursIn(design.id, view), { figure, main } = it;
    if (!figure) { assert.deepEqual(it.all, []); continue; }
    assert.ok(it.all.some(({ id }) => id === 'hop') && it.all.some(({ id }) => id === 'breathe') && it.all.at(-1).id === 'still', `${design.id} ${view}`);
    each(it, (play, id, as) => {
      const name = `${design.id} ${view} ${id} ${as}`, whole = named(withHeads(play, figure, headOn(figure, design, view)));
      count[id] = (count[id] || 0) + 1;
      assert.deepEqual(cleanPlay(named(play), figure.colors), { play: named(play), left: false }, name);
      sound(it, play, id, as, name);
      const palette = { ...design.body.palette, ...limbColors(design.body) }, on = { view, palette: Object.fromEntries([...new Set(main.join('').replaceAll('.', ''))].map(ch => [ch, palette[ch]])), art: main };
      const parts = { for: design.id, colors: figure.colors, follows: figure.follows, on: { ...on, palette: { ...on.palette, ...Object.fromEntries(Object.values(figure.follows).map(ch => [ch, palette[ch]])) } }, play: whole };
      assert.deepEqual(cleanAnimation(JSON.parse(writeAnimation(parts))), { ...parts, left: false }, name);
      if (as !== 'sleep' && as !== 'attack') layIn(it, play, name);          // (their pictures are those of the others)
    });
  }
  assert.ok(count.wave > 90 && count.step > 60, JSON.stringify(count));
});

test('made ones by chance: the same, and the check of designs has nothing to say about them', () => {
  const count = {}, none = [];
  for (const one of made) for (const view of VIEWS) {
    const it = madeIn(one, view), name = `made ${one.seed} ${view}`;
    if (!it.figure) continue;
    if (!it.all.length) none.push(name);
    each(it, (play, id, as) => {
      count[id] = (count[id] || 0) + 1;
      assert.deepEqual(cleanPlay(named(play), it.figure.colors), { play: named(play), left: false }, `${name} ${id} ${as}`);
      sound(it, play, id, as, `${name} ${id} ${as}`);
      if (as === 'sleep' || as === 'attack') return;
      const laid = layIn(it, play, `${name} ${id} ${as}`), { design, notes } = cleanDesign(laid);
      assert.deepEqual(notes, [], `${name} ${id} ${as}`);
      assert.deepEqual(design.plays, laid.plays);
    });
  }
  assert.deepEqual(none, []);
  assert.ok(['hop', 'breathe', 'wave', 'step', 'still'].every(id => count[id] >= made.length / 20), JSON.stringify(count));
});

test('which there are: in their order, for the moments the body has', () => {
  assert.deepEqual(oursIn('zombie', 'side').all, [{ id: 'bump', as: ['fight', 'attack'], view: 'side' }, { id: 'hop', as: ['idle', 'dance', 'pointer', 'win', 'fight', 'attack'], view: 'side' }, { id: 'breathe', as: ['idle', 'dance', 'sleep', 'travel'], view: 'side' }, { id: 'step', as: ['walk'], view: 'side' }, { id: 'still', as: ['idle', 'dance', 'walk', 'sleep', 'attack', 'hop', 'travel', 'pointer', 'win', 'lose', 'fight'], view: 'side' }]);
  assert.deepEqual(oursIn('zombie').all.map(({ id }) => id), ['hop', 'breathe', 'wave', 'still']);
  assert.deepEqual(oursIn('bee').all, [{ id: 'hop', as: ['idle', 'dance', 'pointer', 'win', 'fight', 'attack'], view: 'front' }, { id: 'breathe', as: ['idle', 'dance', 'sleep', 'fly'], view: 'front' }, { id: 'still', as: ['idle', 'dance', 'fly', 'sleep', 'attack', 'pointer', 'win', 'lose', 'fight'], view: 'front' }]);
  const { figure, of } = oursIn('zombie', 'side');
  for (const [id, as] of [['hop', 'walk'], ['step', 'idle'], ['step', 'dance'], ['still', 'fly'], ['breathe', 'fly'], ['constructor'], ['nothing'], [undefined]]) assert.equal(begin(id, figure, { ...of, as }), null, `${id} ${as}`);
  assert.equal(begin('still', figure, { ...of, floats: true, as: 'walk' }), null);
  assert.deepEqual([beginnings(null, of), begin('hop', null, of)], [[], null]);
  for (const id of ['hop', 'breathe', 'still']) assert.equal(begin(id, figure, of).as, 'idle');
  assert.equal(begin('step', figure, of).as, 'walk');
});

test('a fight bump is only offered in a view that can turn toward the other companion', () => {
  for (const design of designs) for (const view of VIEWS) {
    const it = stood(design, view, airborne(design)), name = `${design.id} ${view}`;
    const mirror = view === 'side' || design.body.faces === 'right';
    const room = it.figure && rightOf(cellsOf(it.figure.art)) < Math.ceil(48 / 2) - 1;
    for (const as of ['attack', 'fight']) {
      const available = as === 'attack' || possible(design, 'fight.duel');
      assert.equal(!!it.begin('bump', as), !!(it.figure && mirror && room && available), `${name} ${as}`);
      assert.equal(!!it.begin('hop', as), available && !!it.begin('hop', 'idle'), `${name} ${as} hop`);
    }
  }
});

test('a bump hits on its furthest picture and a hop hits as it lands, with eyes and a head in each picture', () => {
  const ground = cells => Math.max(...[...cells.keys()].map(at => split(at)[1]));
  for (const design of designs) for (const view of VIEWS) {
    const it = stood(design, view, airborne(design)), { figure } = it;
    if (!figure) continue;
    const head = headOn(figure, design, view), still = it.begin('still', 'attack');
    if (!still) continue;
    const rest = layIn(it, still, design.id);
    const open = shown(rest, 0);
    const blinks = figure.parts.eyes.length && [...shown(rest, 0, { blink: true })].some(([at, color]) => color !== open.get(at));
    for (const as of ['attack', 'fight']) for (const way of ['bump', 'hop']) {
      const play = it.begin(way, as);
      if (!play) continue;
      const name = `${design.id} ${view} ${as} ${way}`, cells = play.pictures.map(({ art }) => cellsOf(art));
      const laid = layIn(it, play, name);
      sound(it, play, way, as, name);
      for (const [i, { art }] of play.pictures.entries()) {
        assert.ok(headIn(figure, head, art), `${name} ${i}: head`);
        if (blinks) assert.notDeepEqual(shown(laid, i, { blink: true }), shown(laid, i), `${name} ${i}: blink`);
      }
      if (way === 'bump') {
        const right = cells.map(rightOf), far = right[2] - right[0];
        assert.ok(far >= 1 && far <= 3, name);
        assert.equal(play.hit, right.indexOf(Math.max(...right)), name);
        assert.deepEqual(right.slice(2), [right[0] + far, right[0] + (far > 1 ? 1 : 0), right[0]], name);
        const hats = [0, play.hit].map(i => headIn(figure, head, play.pictures[i].art));
        assert.deepEqual(hats[1], { top: hats[0].top, cols: hats[0].cols.map(c => c + far) }, name);
      } else {
        assert.deepEqual(play.pictures, it.begin('hop', 'idle').pictures, name);
        assert.ok(ground(cells[play.hit - 1]) < 0 && ground(cells[play.hit]) === 0, name);
      }
    }
  }
});

// ---------- the longer list ----------
const usual = ['bump', 'hop', 'breathe', 'wave', 'step', 'still'];
const squaresOf = ({ by, squares, colors, others }) => ({ by, squares, colors, others: others() });
const rowsOf = (squares, art, bottom) => {
  const left = -Math.floor(art[0].length / 2), top = bottom - art.length + 1, rows = art.map(row => Array(row.length).fill('.'));
  for (const { c, r, ch } of squares.values()) {
    if (!rows[r - top] || c < left || c >= left + art[0].length) return null;
    rows[r - top][c - left] = ch;
  }
  return rows.map(row => row.join('')).join('\n');
};

test('more movements keep the first list, its order, pictures and paint maps intact', () => {
  for (const { design, colors, floats } of movementBodies()) for (const view of VIEWS) {
    const of = { design, view, floats }, figure = standingFigure(design, view, { colors }), first = beginnings(figure, of);
    const before = first.flatMap(({ id, as }) => as.map(one => begin(id, figure, { ...of, as: one })));
    const ready = [...readyPictures(design, view, { colors })].map(squaresOf);
    const longer = beginnings(figure, { ...of, more: true });
    assert.deepEqual(first.map(one => one.id), usual.filter(id => first.some(one => one.id === id)));
    assert.deepEqual(longer.filter(one => !extras.includes(one.id)), first);
    assert.deepEqual([...readyPictures(design, view, { colors, more: true })].slice(0, ready.length).map(squaresOf), ready);
    assert.deepEqual(beginnings(figure, of), first);
    assert.deepEqual(first.flatMap(({ id, as }) => as.map(one => begin(id, figure, { ...of, as: one }))), before);
    assert.deepEqual([...readyPictures(design, view, { colors, more: false })].map(squaresOf), ready);
  }
});

test('every extra movement fits, stays together, has a paint map and plays after saving', () => {
  const counts = {}, samples = movementBodies().slice(6).filter(one => one.source || one.label === 'player');
  for (const { design, colors, floats, label } of [...designs.map(one => ({ design: asDrawing(one), floats: airborne(one), label: one.id })), ...samples]) for (const view of VIEWS) {
    const of = { design, view, floats, more: true }, figure = standingFigure(design, view, { colors }), list = beginnings(figure, of);
    if (!figure) { assert.deepEqual(list, []); continue; }
    if (view === 'side' && list.some(one => one.id === 'punch')) assert.ok(list.some(one => one.id === 'point'), label);
    const main = mainOf(design, view), { lowest, rig } = figureOf(design, view), loose = pieces(cellsOf(figure.art)), ready = [...readyPictures(design, view, { colors, more: true })];
    for (const { id, as } of list.filter(one => extras.includes(one.id))) {
      const name = [label, view, id].join(' ');
      counts[id] = (counts[id] ?? 0) + 1;
      for (const moment of as) {
        const play = named(begin(id, figure, { ...of, as: moment }));
        assert.deepEqual(cleanPlay(play, figure.colors), { play, left: false }, name);
        const { pictures, back, times = 1 } = play, steps = pictures.map(({ ms }) => [null, ms]);
        assert.ok(roundMs({ steps, back }) * times <= (LONGEST[moment] ?? Infinity), name);
        if (id === 'crouch') assert.ok(pictures.length <= 5, name);
        if (id === 'kick' || id === 'punch') assert.equal(play.hit, 2, name);
        if (moment !== as[0] && moment !== 'fly' && moment !== 'sleep') continue;
        const bottom = moment === 'fly' ? rig.bottom : lowest;
        const file = { for: design.id ?? 'example', colors: figure.colors, follows: figure.follows, play,
          on: { view, art: main, palette: { ...design.body.palette, ...limbColors(design.body) } } };
        const read = cleanAnimation(JSON.parse(writeAnimation(file)));
        assert.equal(read?.left, false, name);
        assert.deepEqual(read.play, play, name);
        const { design: laid, left } = layPlays(design, [read.play], read);
        assert.deepEqual(left, [], name);
        const live = new Map(howLaid(laid).pictures.map(one => [one.name, one]));
        for (const [i, { art, head }] of pictures.entries()) {
          assert.ok(head && head.top >= 0 && head.top < art.length && head.cols.every(c => c >= 0 && c < art[0].length), name);
          if (i) assert.notDeepEqual(art, pictures[i - 1].art, name);
          const cells = cellsOf(art);
          assert.ok(pieces(cells) <= loose, name);
          if (moment !== 'fly' && (id !== 'land' || i >= pictures.length - 2)) assert.match(art.at(-1), /[^.]/, name);
          const found = ready.find(one => one.squares.size === cells.size && rowsOf(one.squares, art, bottom) === art.join('\n'));
          assert.ok(found, name + ' picture ' + i);
          for (const other of found.others()) assert.equal(rowsOf(other, art, bottom), art.join('\n'), name);
          const [dc, dr] = found.by;
          for (const [c, r] of figure.parts.eyes.flat()) assert.equal(art[r + art.length - figure.art.length + dr + lowest - bottom]?.[c + (art[0].length - figure.art[0].length) / 2 + dc], figure.art[r][c], name);
          if (figure.parts.eyes.length) assert.ok(live.get(laid.plays.at(-1).steps[i][0]).eyes, name + ' eyes ' + i);
          if (['look', 'shake', 'nod'].includes(id) || label === 'largest' && ['crouch', 'duck'].includes(id)) {
            assert.notDeepEqual(shown(laid, i), shown(laid, i, { blink: true }), name + ' blink ' + i);
          }
        }
      }
    }
  }
  assert.deepEqual(Object.keys(counts).sort(), [...extras].sort(), JSON.stringify(counts));
});

// ---------- small bodies to look at ----------
const COLORS = { K: '#208040', e: '#101010', L: '#d08020', h: '#c02020' };
const body = (art, more = {}) => ({ name: 'Test', body: { kind: 'art', art, palette: COLORS, eyes: { style: 'none', at: [], closed: { e: 'K' } }, legs: { style: 'none', length: 0 }, ...more } });
const rows = (it, id, as) => it.begin(id, as).pictures.map(({ art }) => art.map(row => row.replace(/[^.]/g, ch => Object.keys(COLORS).find(own => COLORS[own] === it.figure.colors[ch]))));

test('a landing or stretch tries one row when two would cross the edge, a duck one column', () => {
  const box = (w, h) => stood(body(Array(h).fill('K'.repeat(w))), 'front', false);
  for (const id of ['land', 'stretch']) {
    const play = box(8, 47).begin(id);
    assert.ok(play);
    assert.equal(play.pictures[0].art.length, 48);
    assert.equal(box(8, 48).begin(id), null);
  }
  assert.equal(rows(box(46, 6), 'duck')[1][1], 'K'.repeat(46) + '..');
  assert.equal(box(48, 6).begin('duck'), null);
  assert.equal(box(48, 6).begin('shiver'), null);
});

test('shortening ears, steam or cargo alone cannot make a crouch or a landing', () => {
  for (const id of ['easter-bunny', 'coffee', 'docker']) for (const view of VIEWS) {
    const it = oursIn(id, view), list = beginnings(it.figure, { ...it.of, more: true });
    assert.ok(it.figure, id);
    for (const way of ['crouch', 'land', 'duck']) {
      assert.equal(it.begin(way), null, [id, view, way].join(' '));
      assert.ok(!list.some(one => one.id === way));
    }
  }
});

test('a cut above the crown shortens the top of the star without lowering the hat another row', () => {
  const { pictures } = oursIn('spark').begin('crouch');
  const standing = pictures[0], low = pictures.find(one => one.ms === 650);
  assert.equal(standing.head.top, 4);
  assert.equal(low.art.findIndex(row => /[^.]/.test(row)), 2);
  assert.equal(low.art[5], standing.art[4]);
  assert.equal(low.head.top, 5);
});

test('crouching, ducking and landing share the low pose and pass through it in steps of at most two rows', () => {
  const depths = { clawd: 1, bit: 2, ghost: 2, tux: 2, template: 2, largest: 6 };
  for (const { label, design, colors, floats } of movementBodies()) {
    if (!depths[label]) continue;
    const it = stood(design, 'front', floats, { colors });
    const top = art => art.findIndex(row => /[^.]/.test(row)), drop = picture => top(picture.art) - top(it.figure.art) - picture.art.length + it.figure.art.length;
    const depth = Math.max(...it.begin('crouch').pictures.map(drop));
    assert.ok(depth >= depths[label] && depth <= 8, label + ' drops ' + depth);
    for (const way of ['crouch', 'duck', 'land']) {
      const play = it.begin(way);
      if (label === 'largest' && way !== 'crouch') { assert.equal(play, null); continue; }
      assert.equal(Math.max(...play.pictures.map(drop)), depth, label + ' ' + way);
      if (way === 'crouch') {
        const path = roundOf({ steps: play.pictures, back: play.back }).map(i => drop(play.pictures[i]));
        if (depth > 4) assert.equal(play.back, true);
        assert.equal(path[0], 0);
        assert.ok(path.every((n, i) => Math.abs(n - (path[i + 1] ?? 0)) <= 2), label);
      }
      for (const picture of play.pictures) if (drop(picture) > 0 && drop(picture) < depth) assert.equal(picture.ms, 90);
      if (depth > 2) assert.ok(play.pictures.some(p => drop(p) === 2));
    }
  }
  for (const id of ['pigeon', 'spider']) assert.equal(oursIn(id, 'side').begin('stretch'), null, id);
});

test('a rounded hem or wheel can give up a row while the face stays whole', () => {
  for (const [id, view] of [['ghost', 'side'], ['robot', 'front'], ['robot', 'side']]) {
    const it = oursIn(id, view), { art } = it.figure, name = id + ' ' + view;
    const crouch = it.begin('crouch');
    assert.ok(crouch, name);
    const [stand, low, up] = crouch.pictures;
    assert.deepEqual(stand.art, art, name);
    assert.deepEqual(up.art, art, name);
    assert.equal(low.head.top, stand.head.top + 1, name);
    assert.equal(low.art[0], '.'.repeat(art[0].length), name);
    assert.deepEqual(low.art.slice(1, 10), art.slice(0, 9), name);
    assert.equal(low.art.at(-1), art.at(-1), name);
    assert.deepEqual(new Set(low.art.join('')), new Set(art.join('')), name);
    assert.ok(it.begin('land') && it.begin('duck'), name);
  }
});

test('a face without a neck moves together twice and the hat stays still', () => {
  const marks = { bit: [[2, 8], [6, 8], [7, 8], [11, 8]], ghost: [[1, 7], [2, 7], [6, 7], [10, 7], [11, 7]], robot: [[1, 7], [8, 7], [4, 8], [5, 8]], clawd: [], template: [] };
  for (const { label, design, colors, floats } of movementBodies()) if (marks[label]) {
    const it = stood(design, 'front', floats, { colors }), { art, parts, under } = it.figure;
    const x = Math.floor(art[0].length / 2) - Math.floor(it.main[0].length / 2), y = art.length - under - it.main.length;
    const features = [...parts.eyes.flat(), ...marks[label].map(([c, r]) => [x + c, y + r])];
    for (const way of ['nod', 'shake']) {
      const play = it.begin(way), name = label + ' ' + way;
      assert.ok(play, name);
      const { pictures } = play, dr = label === 'robot' ? -1 : 1;
      const steps = way === 'nod' ? [[0, dr], [0, 0], [0, dr]] : [[-1, 0], [1, 0], [-1, 0], [1, 0]];
      assert.equal(pictures.length, steps.length + 2, name);
      for (const [i, [dc, down]] of steps.entries()) {
        const picture = pictures[i + 1];
        assert.deepEqual(picture.head, pictures[0].head, name);
        for (const [c, r] of features) assert.equal(picture.art[r + down][c + dc], art[r][c], name);
      }
    }
  }
});

test('looking aside needs a single face and room between the eyes and the outline', () => {
  for (const way of ['look', 'shake', 'nod']) assert.equal(oursIn('cerberus').begin(way), null);
  for (const { label, design, colors, floats } of movementBodies()) for (const view of VIEWS) {
    const it = stood(design, view, floats, { colors }), play = it.begin('look');
    if (label === 'tall' && view === 'side') assert.equal(play, null);
    if (!play) continue;
    for (const [i, dc] of [[1, -1], [3, 1]]) for (const [c, r] of it.figure.parts.eyes.flat()) {
      for (const [x, y] of SIDES) assert.match(play.pictures[i].art[r + y]?.[c + dc + x] ?? '.', /[^.]/, label + ' ' + view);
    }
  }
});

test('a kick turns the whole foot out on contact and a punch reaches furthest on contact', () => {
  const art = Array(7).fill('KKKKKK');
  const it = stood(body(art, {
    arms: { style: 'block', width: 1, row: 3, length: 5, color: COLORS.h },
    legs: { style: 'block', width: 1, cols: [1, 4], length: 4, color: COLORS.L },
    side: { art, eyes: [], legs: [1, 4], armCol: 4 },
  }), 'side', false);
  for (const way of ['kick', 'punch']) {
    const play = it.begin(way, 'attack');
    assert.ok(play, way);
    // Measure the actual grid. The hand can have a default color outside the test palette.
    const poses = play.pictures.map(one => one.art), reach = poses.map(art => rightOf(cellsOf(art)));
    assert.equal(play.hit, reach.indexOf(Math.max(...reach)), way);
    assert.deepEqual(poses.at(-1), poses[0]);
    if (way === 'kick') {
      const leg = ch => it.figure.colors[ch] === COLORS.L;
      assert.match([...poses[play.hit][7]].map(ch => leg(ch) ? 'L' : '.').join(''), /LLLL/);
      assert.equal([...poses[play.hit].at(-1)].filter(leg).length, 1);
      const back = poses[play.hit + 1];
      assert.equal(back.at(-1), poses[0].at(-1));
      assert.equal(back[0].search(/[^.]/), poses[0][0].search(/[^.]/) - 1);
    }
  }
});

test('a seated sleeper stays down each time the nap repeats', () => {
  const bat = oursIn('bat', 'side'), idle = bat.begin('sit', 'idle'), sleep = bat.begin('sit', 'sleep');
  assert.ok(idle.pictures.length > 1);
  const { design } = layPlays(bat.design, [named(sleep)], bat.figure), play = design.plays.at(-1);
  for (const ms of [0, 500, roundMs(play) - 1, roundMs(play), 4000]) {
    assert.deepEqual(sleep.pictures[pictureAt(play, ms)], idle.pictures.at(-1), ms + ' ms');
  }
  assert.equal(sleep.pictures.length, 1);
});

test('a punch or point can turn toward the other companion or pointer on either side', () => {
  const tux = byId('tux');
  for (const faces of [undefined, 'right']) {
    const it = stood({ ...tux, body: { ...tux.body, faces } }, 'front', false);
    const list = beginnings(it.figure, { ...it.of, more: true });
    for (const [id, as] of [['point', 'pointer'], ['punch', 'attack']]) {
      assert.equal(!!it.begin(id, as), faces === 'right', id);
      assert.equal(list.some(one => one.id === id), faces === 'right', id);
    }
    if (faces === 'right') {
      const { pictures } = it.begin('point');
      assert.deepEqual(pictures.map(one => one.ms), [220, 1050]);
      assert.ok(rightOf(cellsOf(pictures[1].art)) > rightOf(cellsOf(pictures[0].art)));
    }
  }
});

test('every side punch can point with the same arm, hold still and return without a hit', () => {
  const built = designs.map(one => ({ label: one.id, design: asDrawing(one), floats: airborne(one) }));
  const samples = movementBodies().filter(one => one.source || one.label === 'player');
  for (const { label, design, floats, colors } of [...built, ...samples]) {
    const it = stood(design, 'side', floats, { colors }), punch = it.begin('punch', 'attack');
    if (!punch) continue;
    const point = it.begin('point');
    assert.ok(point, label);
    assert.ok(!Object.hasOwn(point, 'hit'), label);
    const { pictures } = point, rest = pictures[0], hold = pictures.at(Math.floor(pictures.length / 2));
    assert.ok([3, 5].includes(pictures.length), label);
    assert.deepEqual(pictures.at(-1).art, rest.art, label);
    assert.deepEqual(cellsOf(rest.art), cellsOf(punch.pictures[0].art), label);
    for (const picture of pictures) assert.deepEqual(picture.head, rest.head, label);
    assert.equal(hold.ms, 1050, label);
    // Compare on the standing grid. A punch advances the entire figure by one or two columns.
    const hit = punch.pictures[punch.hit], advance = hit.head.cols[0] - punch.pictures[0].head.cols[0];
    const still = new Map([...cellsOf(hit.art)].map(([at, ch]) => {
      const [c, r] = split(at);
      return [[c - advance, r].join(','), ch];
    }));
    assert.deepEqual(cellsOf(hold.art), still, label);
  }
  const { pictures } = oursIn('tux', 'side').begin('point', 'pointer');
  assert.deepEqual(pictures.map(one => one.ms), [300, 180, 1050, 180, 320]);
  assert.deepEqual(pictures[1].art, pictures[3].art);
  const [down, near, out] = pictures.map(one => rightOf(cellsOf(one.art)));
  assert.ok(down < near && near < out);
});

test('a short foot stays down, a long leg can kick from behind its twin and free arms can punch', () => {
  const bodies = movementBodies();
  const move = (name, view, id) => {
    const { design, floats, colors } = bodies.find(one => one.label === name);
    return stood(design, view, floats, { colors }).begin(id);
  };
  assert.equal(move('dog', 'front', 'sit'), null);
  assert.ok(move('tall', 'front', 'sit'));
  for (const label of ['pigeon', 'template']) assert.equal(move(label, 'side', 'kick'), null);
  for (const label of ['player', 'tall']) assert.ok(move(label, 'side', 'kick'), label);
  for (const label of ['tux', 'player', 'robot', 'clawd']) {
    assert.equal(move(label, 'front', 'punch'), null, label);
    const play = move(label, 'side', 'punch');
    assert.ok(play, label);
    const [rest, back, hit] = play.pictures.map(one => one.head.cols[0]);
    assert.equal(back, rest - 1, label);
    assert.ok(hit > rest && hit <= rest + 2, label);
    assert.equal(play.hit, 2);
  }
});

test('a bump uses the longest stroke that fits and disappears when it has no room', () => {
  for (const [width, reach] of [[42, 3], [44, 2], [46, 1], [48, 0]]) {
    const it = stood(body(['K'.repeat(width), 'K'.repeat(width)], { faces: 'right' }), 'front', false);
    const play = it.begin('bump', 'fight');
    if (!reach) assert.equal(play, null);
    else {
      assert.ok(play, `a bump fits at width ${width}`);
      assert.deepEqual(play.pictures.map(({ art }) => art[0].length), Array(5).fill(48));
      assert.equal(rightOf(cellsOf(play.pictures[play.hit].art)) - rightOf(cellsOf(play.pictures[0].art)), reach);
    }
  }
});

test('a view whose eye is clipped at rest keeps the hop and leaves out the bump', () => {
  const source = anyWalker(14), { design } = build(source);
  const it = stood(design, 'side', false, { colors: source.colors });
  assert.ok(it.begin('hop', 'fight'));
  assert.equal(it.begin('bump', 'fight'), null);
});

test('a hop: down, up into the air by 1, 2 and 1 rows, and down', () => {
  const legs = { cols: [1, 3], length: 2, color: COLORS.L, style: 'block', width: 1 }, it = stood(body(['.KKK.', 'KeKeK', 'KKKKK'], { legs }), 'front', false), stands = ['.KKK.', 'KeKeK', 'KKKKK', '.L.L.', '.L.L.'], none = '.....';
  const low = [none, none, none, '.KKK.', 'KeKeK', 'KKKKK', '.L.L.'];
  assert.deepEqual(rows(it, 'hop'), [[none, none, ...stands], low, [none, ...stands, none], [...stands, none, none], [none, ...stands, none], low]);
  assert.deepEqual(rows(it, 'breathe'), [stands, low.slice(2)]);
  const { pictures, ...others } = it.begin('hop');
  assert.deepEqual(others, { as: 'idle', view: 'front', times: 3 });
  assert.deepEqual([it.begin('breathe', 'idle').times, it.begin('breathe', 'idle').back, it.begin('breathe', 'sleep').pictures.map(({ ms }) => ms)], [2, true, [1200, 1200]]);
});

test('down without legs: a whole row goes, none with an eye, between two, of its hat or the lowest', () => {
  const down = (art, more) => { const it = stood(body(art, more), 'front', false), breath = it.begin('breathe', 'idle'); assert.equal(it.begin('hop').pictures.length, breath ? 6 : 5); return breath && rows(it, 'breathe', 'idle')[1]; };
  assert.deepEqual(down(['.KKK.', 'KeKeK', 'KKLKK', 'KKKKK', '.KKK.']), ['.....', '.KKK.', 'KeKeK', 'KKLKK', '.KKK.']);
  // Only what is over its eyes can go, or nothing.
  assert.deepEqual(down(['.KKK.', 'KKKKK', 'KeKeK', 'LLLLL']), ['.....', '.KKK.', 'KeKeK', 'LLLLL']);
  assert.equal(down(['KeKK', 'KKKK', 'KKeK', 'KKKK']), null);
  assert.deepEqual(down(['hhhh', 'KKKK', 'KeeK', 'LLLL'], { hat: { letters: 'h', head: { cols: [0, 3], top: 1 } } }), ['....', 'hhhh', 'KeeK', 'LLLL']);
  // Nor one that holds it together.
  assert.equal(down(['KeK....', '...K...', '....K..', '.....KK']), null);
});

test('one whose legs are a row long, or whose arm stands on the ground, goes down by a row of its body', () => {
  const legs = { cols: [1, 3], length: 1, color: COLORS.L }, short = stood(body(['.KKK.', 'KeKeK', 'KKKKK', 'KKKKK'], { legs }), 'front', false);
  assert.deepEqual(rows(short, 'breathe', 'idle')[1], ['.....', '.KKK.', 'KeKeK', 'KKKKK', '.L.L.']);
  const long = stood(body(['.KKK.', 'KeKeK', 'KKKKK', 'KKKKK'], { legs: { ...legs, length: 2, style: 'block', width: 1 }, arms: { style: 'block', row: 2, width: 1, length: 4, color: COLORS.L, hand: COLORS.L } }), 'front', false);
  assert.equal(rows(long, 'still', 'idle')[0].at(-1), 'L.L.L.L');
  const low = rows(long, 'breathe', 'idle')[1];
  assert.deepEqual([low[0], low[1], low.at(-1)], ['.......', '..KKK..', 'L.L.L.L']);
});

test('where a picture can\'t be larger it moves less, and what moves no more isn\'t there', () => {
  const tall = high => stood(body(['.KKK.', 'KeKeK', ...Array(high - 2).fill('KKKKK')]), 'front', false), lifts = it => rows(it, 'hop').map(art => art.length - 1 - art.findLastIndex(row => /[^.]/.test(row)));
  assert.deepEqual(lifts(tall(46)), [0, 0, 1, 2, 1, 0]);
  assert.deepEqual(lifts(tall(47)), [0, 0, 1, 1, 1, 0]);
  assert.deepEqual(tall(48).all.map(({ id }) => id), ['breathe', 'still']);
  assert.equal(tall(49).figure, null);
  // An arm that can't be held out goes straight up.
  const arms = { style: 'block', row: 6, width: 1, length: 4, color: COLORS.L, hand: COLORS.L }, wide = w => stood(body(Array(9).fill('K'.repeat(w)), { arms }), 'front', false);
  assert.equal(wide(20).begin('wave').pictures.length, 6);
  assert.equal(wide(44).begin('wave').pictures.length, 4);
});

test('too few squares to be seen: nothing', () => {
  assert.deepEqual(stood(body(['K...', 'K..K']), 'front', false).all, []);
  assert.deepEqual(stood(body(['K...', 'K.KK']), 'front', false).all.map(({ id }) => id).slice(-1), ['still']);
});

test('a wave: the arm furthest to the right turns at its shoulder, and what it covered shows', () => {
  const arms = { style: 'block', row: 2, width: 1, length: 3, color: COLORS.L, hand: COLORS.L }, it = stood(body(Array(6).fill('KKKK'), { arms }), 'front', false), [stands, out, up, ...others] = rows(it, 'wave');
  const at = art => art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === 'L' && c > art[0].length / 2 ? [`${c - art[0].length / 2},${r}`] : [])));
  assert.deepEqual([at(stands), at(out), at(up)], [['2,2', '2,3', '2,4'], ['2,2', '3,2', '4,2'], ['2,0', '2,1', '2,2']]);
  assert.deepEqual(others, [out, up, out]);
  // One arm alone, whichever it is. None, or none to be seen: no wave.
  const first = only => at(rows(stood(body(Array(6).fill('KKKK'), { arms: { ...arms, only } }), 'front', false), 'wave')[1]).length;
  assert.deepEqual([first('right'), first('left')], [3, 0]);
  // One that lies on the body from the side, in another color and in nearly the same.
  const art = Array(8).fill('KKKKKKKKKK'), side = color => stood(body(art, { arms: { ...arms, color, hand: color }, side: { art, eyes: [], armCol: 4 } }), 'side', false).begin('wave');
  assert.deepEqual([side(COLORS.L)?.pictures.length, side('#228242')], [6, null]);
  for (const id of ['snail', 'cat', 'ghost']) assert.equal(!!oursIn(id).begin('wave'), id === 'ghost', id);
});

test('a raised arm has its own colors, also where it was behind the body until then', () => {
  const colors = { G: '#008000', r: '#ff0000', b: '#0000ff', y: '#ffff00', d: '#007c02' };
  const it = (inset, artR) => stood({ name: 'Test', body: { kind: 'art', art: Array(8).fill('GGGGGGGG'), palette: colors, eyes: { style: 'none', at: [] }, arms: { style: 'block', width: 1, length: 6, row: 5, at: inset, art: [...'yyyyyy'], artR: [...artR] }, legs: { style: 'none', length: 0 } } }, 'front', false);
  // What of the raised arm shows outside the body, by its colors.
  const outside = one => { const { art } = one.begin('wave').pictures[1], w = art[0].length; return new Set(art.join('').match(/./g).filter((ch, i) => ch !== '.' && i % w >= w / 2 + 4).map(ch => one.figure.colors[ch])); };
  assert.deepEqual(outside(it(0, 'rrrbbb')), new Set([colors.r, colors.b]));
  // Red can't be seen while it stands, so no letter has it: blue is what else is on that arm. Neither green, which looks
  // most like it, nor the yellow of the other arm.
  const hidden = it(1, 'rrrbbb');
  assert.ok(!Object.values(hidden.figure.colors).includes(colors.r) && Object.values(hidden.figure.colors).includes(colors.y));
  assert.deepEqual(outside(hidden), new Set([colors.b]));
  // One that the eye can't tell from another there is that one.
  assert.deepEqual(outside(it(1, 'dddbbb')), new Set([colors.G, colors.b]));
});

test('an arm has to be seen where it waves, or it doesn\'t', () => {
  // An arm that lies over a belly of another color, and in the color of the chest once it's raised or held out: all that is
  // seen of it then is a square or two of its hand. With a hand twice as long it waves.
  const art = [...Array(5).fill('KKKKKKKKKKKK'), ...Array(6).fill('hhhhhhhhhhhh')];
  const from = hand => stood(body(art, { palette: { ...COLORS, S: '#218141' }, arms: { style: 'block', row: 4, width: 1, length: 6, art: [...'SSSSSS'.slice(hand), ...'L'.repeat(hand)] }, side: { art, eyes: [], armCol: 3 } }), 'side', false).begin('wave');
  assert.deepEqual([from(1), !!from(3)], [null, true]);
  for (const [id, view] of [['zombie', 'side'], ['axolotl', 'side'], ['cupid', 'front']]) assert.equal(oursIn(id, view).begin('wave'), null, id);
});

test('feet have to be told apart where they step, or they don\'t', () => {
  // Legs so many and so close together that several feet meet in both halves of the step, or change places with others like
  // them, and two that never part. (With four it can be one pair.)
  const long = ['K'.repeat(20), 'K'.repeat(20), 'K'.repeat(20)], legs = (cols, width) => stood(body(long, { legs: { style: 'block', width, cols, length: 4, color: COLORS.L }, side: { art: long, eyes: [], legs: cols } }), 'side', false).begin('step');
  assert.ok(legs([2, 6, 13, 17], 1) && legs([4, 14], 2) && legs([2, 6, 10, 14], 2));
  assert.deepEqual([legs([0, 3, 6, 9, 12, 15, 18], 2), legs([0, 2, 4, 6, 8, 10], 1)], [null, null]);
  assert.equal(oursIn('tux', 'side').begin('step'), null);
  // One whose two halves look the same: only what is behind another leg goes anywhere.
  assert.equal(madeIn(made.find(({ seed }) => seed === 74), 'side').begin('step'), null);
  for (const id of ['koro', 'lisp-alien', 'tardigrade', 'ziggy']) assert.ok(oursIn(id, 'side').begin('step'), id);
});

test('a step: neighbors go opposite ways, their hips stay, and the body is lower with its legs apart', () => {
  const art = ['KKKKKKKKKK', 'KKKKKKKKKK', 'KKKKKKKKKK'], legs = { style: 'block', width: 1, cols: [1, 8], length: 4, color: COLORS.L }, it = stood(body(art, { legs, side: { art, eyes: [], legs: [1, 8] } }), 'side', false), [apart, together, back, last] = rows(it, 'step');
  assert.deepEqual(together, last);
  const footOf = pic => [...pic.at(-1)].flatMap((ch, c) => (ch === 'L' ? [c - (pic[0].length - 10) / 2] : [])), hips = pic => [...pic.find(row => row.includes('L'))].flatMap((ch, c) => (ch === 'L' ? [c - (pic[0].length - 10) / 2] : []));
  assert.deepEqual([footOf(together), hips(together), hips(apart), hips(back)], [[1, 8], [1, 8], [1, 8], [1, 8]]);
  const [far] = footOf(apart).map(c => c - 1);
  assert.ok(far >= 1);
  assert.deepEqual([footOf(apart), footOf(back)], [[1 + far, 8 - far], [1 - far, 8 + far]]);
  assert.deepEqual([apart, together].map(pic => pic.findIndex(row => row.includes('K'))), [1, 0]);
  assert.equal(it.begin('step').stride, 6);
  // Legs two rows long, of which one is behind the body when it's lower: that one doesn't swing out beside it.
  const short = stood(body(art, { legs: { ...legs, cols: [0, 9], length: 2 }, side: { art, eyes: [], legs: [0, 9] } }), 'side', false);
  for (const pic of rows(short, 'step')) assert.equal(pic.slice(0, -1).filter(row => /K/.test(row) && /L/.test(row)).length, 0, pic.join('\n'));
  // One leg, or none to be seen from the side.
  for (const cols of [[4], []]) assert.equal(stood(body(art, { legs: { ...legs, cols }, side: { art, eyes: [], legs: cols } }), 'side', false).begin('step'), null);
});

test('by name: Dewdrop, Bobbin, Bloop, Marigold, Polly, the Snowman', () => {
  // Dewdrop's eyes stand on its top row, and it has no legs: a row under them goes.
  const snail = oursIn('snail'), [stands, low] = snail.begin('breathe', 'idle').pictures.map(({ art }) => art);
  assert.deepEqual([low.length, low[0], low[1], low.at(-1)], [stands.length, '.'.repeat(low[0].length), stands[0], stands.at(-1)]);
  // Bobbin has eight legs from the side, so close to each other that his feet can't be told apart when he steps. The
  // zombie's arm from the side is behind his head and his jacket when it's raised.
  assert.equal(oursIn('spider', 'side').figure.parts.legs.length, 8);
  assert.deepEqual([oursIn('spider', 'side').begin('step'), oursIn('zombie', 'side').begin('wave')], [null, null]);
  assert.ok(oursIn('zombie').begin('wave') && oursIn('zombie', 'side').begin('step') && oursIn('cat', 'side').begin('step'));
  // Bloop floats, with tentacles that go down with it.
  assert.deepEqual(oursIn('jellyfish').all.map(({ id }) => id), ['hop', 'breathe', 'still']);
  assert.ok(oursIn('jellyfish').begin('breathe', 'fly'));
  // Marigold's left side is a drawing of its own: her pictures from the side face right.
  assert.ok(byId('goldfish').body.side.left && oursIn('goldfish', 'side').begin('hop'));
  for (const view of VIEWS) {
    // Camelia's wings and Mallow's arms reach out of their main drawings: without those they aren't themselves.
    for (const id of ['camelia', 'ghost']) assert.deepEqual([oursIn(id, view).begin('still', 'fly'), oursIn(id, view).begin('breathe', 'fly'), !!oursIn(id, view).begin('still', 'idle')], [null, null, true], `${id} ${view}`);
    const bee = oursIn('bee', view), { side, art } = byId('bee').body, main = view === 'side' ? side.art : art;
    for (const id of ['breathe', 'still']) for (const { art: pic } of bee.begin(id, 'fly').pictures) assert.deepEqual([pic.length, pic[0].length], [main.length, main[0].length]);
  }
  // The Snowman keeps his top hat in every picture, whole.
  const { figure, design, begin: of } = oursIn('snowman'), hat = design.body.hat.letters, count = art => art.join('').split('').filter(ch => hat.includes(figure.follows[ch])).length;
  for (const id of ['hop', 'breathe', 'wave']) for (const { art } of of(id, 'idle').pictures) assert.equal(count(art), count(figure.art), id);
});

test('an eye with an arm over its corner blinks in every picture too', () => {
  // (Beep with its arm further to the front than it has it.)
  const beep = byId('robot'), held = { ...beep, body: { ...beep.body, side: { ...beep.body.side, armCol: 3 } } };
  const it = stood(held, 'side', airborne(held)), { lies } = it, stands = cellsOf(it.figure.art), eye = new Set(placed(it.figure, it.figure.parts.eyes.flat()).map(String));
  assert.equal([...lies].filter(at => !eye.has(at)).length, 1);
  each(it, (play, way, as) => {
    if (as === 'sleep' || as === 'attack') return;
    const laid = layIn(it, play, `Beep ${way}`);
    play.pictures.forEach((_, i) => assert.notDeepEqual(shown(laid, i, { blink: true }), shown(laid, i), `${way} ${i}`));
  });
  // Nothing else of him changes for it.
  const [{ art }] = it.begin('still', 'idle').pictures, cells = cellsOf(art);
  assert.deepEqual([...cells.keys()].filter(at => cells.get(at) !== stands.get(at)), [...lies].filter(at => !eye.has(at)));
});

test('painted eyes blink in every picture', () => {
  for (const id of ['snail', 'hamster', 'duck']) {
    const it = oursIn(id);
    assert.equal(it.design.body.eyes.style, 'none');
    each(it, (play, way, as) => { if (as !== 'idle' && as !== 'dance') return; const laid = layIn(it, play, id); play.pictures.forEach((_, i) => assert.notDeepEqual(shown(laid, i, { blink: true }), shown(laid, i), `${id} ${way} ${i}`)); });
  }
});

test('nothing it is given is changed', () => {
  const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
  const it = stood(frozen(structuredClone(byId('zombie'))), 'side', false);
  frozen(it.figure);
  each(it, play => { frozen(play); withHeads(play, it.figure, headOn(it.figure, it.design, it.view)); retimed(play, { ...it.of, as: 'attack' }); });
});

// ---------- where a hat sits ----------
test('a hat: in the figure as it stands exactly where its drawing says', () => {
  for (const { id } of ours) for (const view of VIEWS) {
    const { figure, design, main } = oursIn(id, view);
    if (!figure) continue;
    const head = headOn(figure, design, view), own = (view === 'side' ? design.body.side : design.body).head;
    assert.deepEqual(headIn(figure, head, figure.art), head, `${id} ${view}`);
    // (The same place counted from the middle and from the ground.)
    if (own) assert.deepEqual([head.cols[0] - Math.floor(figure.art[0].length / 2), figure.art.length - head.top], [own.cols[0] - Math.floor(main[0].length / 2), main.length - (own.top || 0) + figure.under], `${id} ${view}`);
  }
});

test('a hat goes along with its head: in a hop, a breath, and in one larger or smaller than the figure', () => {
  for (const id of ['zombie', 'snowman', 'cat', 'snail', 'chrome']) {
    const { figure, design, begin: of } = oursIn(id), head = headOn(figure, design, 'front'), hop = of('hop'), down = hop.pictures[0].art.length - figure.art.length;
    assert.deepEqual(withHeads(hop, figure, head).pictures.map(one => one.head), [2, 3, 1, 0, 1, 3].map(by => ({ cols: head.cols, top: head.top + by + down - 2 })), id);
    const moved = figure.art.map(row => `...${row}.`);
    assert.deepEqual(headIn(figure, head, moved), { cols: head.cols.map(c => c + 3), top: head.top }, id);
  }
  // One a person set stays.
  const { figure, design, begin: of } = oursIn('cat'), play = of('breathe', 'idle'), own = { cols: [1, 2], top: 0 };
  assert.deepEqual(withHeads({ ...play, pictures: [{ ...play.pictures[0], head: own }, play.pictures[1]] }, figure, headOn(figure, design, 'front')).pictures[0].head, own);
});

test('one of ours that never walks has no beginning for a walk, and none of its animations can become one', () => {
  for (const view of VIEWS) {
    const { all, begin: of, of: about } = oursIn('corner', view), hop = of('hop');
    assert.ok(all.length && all.every(({ as }) => !as.includes('walk') && !as.includes('fly')), view);
    assert.equal(of('still', 'walk'), null);
    assert.deepEqual(retimed(hop, { ...about, as: 'walk' }), { play: null, less: [], why: 'kind' });
  }
  assert.ok(oursIn('bit').begin('still', 'walk'), 'one that walks has one');
});

test('a hat goes along as high as they hop, and as low as they land, whoever it is: a flat head too, one that comes down by a row of its own, and one all in one color', () => {
  const one = art => stood(body(art, { eyes: { style: 'none', at: [] }, head: { cols: [1, 3], top: 0 } }), 'front', false);
  for (const it of [...ours.flatMap(({ id }) => VIEWS.map(view => oursIn(id, view))), one(Array(8).fill('KKKKK'))]) {
    const { figure, design, view } = it, hop = figure && it.begin('hop');
    if (!hop) continue;
    const head = headOn(figure, design, view), stands = hop.pictures[0].art, down = stands.length - figure.art.length;
    withHeads(hop, figure, head).pictures.forEach(({ art, head: at }, i) => {
      const lift = art.length - 1 - art.findLastIndex(row => /[^.]/.test(row)), low = lift || art.join() === stands.join() ? 0 : 1;
      assert.deepEqual(at, { cols: head.cols, top: head.top + down - lift + low }, `${design.id ?? design.name} ${view} ${i}`);
    });
  }
  // Nor does it sink into one in the color of its body while an arm goes up over that.
  const arms = { style: 'block', width: 1, length: 6, row: 5, at: 1, color: COLORS.L, hand: COLORS.L }, waves = stood(body(Array(8).fill('KKKKKKKK'), { arms }), 'front', false);
  assert.deepEqual(withHeads(waves.begin('wave'), waves.figure, headOn(waves.figure, waves.design, 'front')).pictures.map(at => at.head.top), [0, 0, 0, 0, 0, 0]);
  const { figure, design, begin: of } = oursIn('frog');
  assert.deepEqual(withHeads(of('hop'), figure, headOn(figure, design, 'front')).pictures.map(one => one.head.top), [3, 4, 2, 1, 2, 4]);
});

test('a hat where the head isn\'t found: on top of the largest piece', () => {
  const { figure, design } = oursIn('dog'), head = headOn(figure, design, 'front'), none = '.'.repeat(figure.art[0].length);
  // (A row of its drawing that is one piece, and wide enough for a hat: from where to where.)
  const across = row => { const [, before, piece] = row.match(/^(\.*)([^.]{3,})\.*$/); return [before.length, before.length + piece.length - 1]; };
  // A nap: squeezed to half its height, on the ground. The hat is on it, not in the air above.
  const nap = figure.art.filter((_, r) => r % 2), empty = Array(figure.art.length - nap.length).fill(none);
  assert.deepEqual(headIn(figure, head, [...empty, ...nap]), { cols: across(nap[0]), top: empty.length });
  // Turned over: on its belly, for its feet are two wide.
  const { length: legs } = design.body.legs;
  assert.deepEqual([...figure.art.at(-1).matchAll(/[^.]+/g)].map(([foot]) => foot.length), [2, 2]);
  assert.deepEqual(headIn(figure, head, [...figure.art].reverse()), { cols: across(figure.art.at(-1 - legs)), top: legs });
  const letters = Object.keys(figure.colors)[0], paint = rows => rows.map(row => row.replaceAll('#', letters));
  assert.deepEqual(headIn(figure, head, paint(['#.......', '........', '..#.....', '..##.##.', '..#####.', '.######.'])), { cols: [2, 6], top: 4 });
  assert.deepEqual(headIn(figure, head, paint(['......', '..##..', '..#...'])), { cols: [2, 3], top: 1 });
  assert.equal(headIn(figure, head, ['....', '....']), null);
});

// ---------- its numbers ----------
const FOUR = { design: body(['KKKK', 'KKKK']) }, ONE = { id: ID, name: 'Test', as: 'idle', view: 'front', times: 3, pictures: [200, 300, 400].map(ms => ({ art: ['aaaa', 'aaaa'], ms })) }, LETTERS = { a: '#208040' };
const clean = play => { assert.deepEqual(cleanPlay(play, LETTERS), { play, left: false }); return play; };

test('for another moment its numbers are worked out anew', () => {
  const of = (play, more) => { const { play: next, less } = retimed(play, { ...FOUR, floats: more?.as === 'fly', ...more }); clean(next); return [Object.fromEntries(['times', 'stride', 'hit'].filter(key => key in next).map(key => [key, next[key]])), less]; };
  assert.deepEqual(of(ONE), [{ times: 2 }, []]);
  assert.deepEqual(of({ ...ONE, back: true }), [{ times: 2 }, []]);                                  // (1.2 s there and back)
  assert.deepEqual(of(ONE, { as: 'walk' }), [{ stride: 5 }, []]);
  assert.deepEqual(of({ ...ONE, back: true }, { as: 'walk' }), [{ stride: 6 }, []]);
  assert.deepEqual(of(ONE, { as: 'attack' }), [{ hit: 2 }, []]);
  assert.deepEqual(of(ONE, { as: 'sleep' }), [{}, []]);
  const single = { ...ONE, pictures: ONE.pictures.slice(0, 1) };
  assert.equal(retimed(single, { ...FOUR, as: 'walk' }).play.pictures.length, 2);
  assert.deepEqual([of(single), of(single, { as: 'walk' }), of(single, { as: 'fly' })], [[{ times: 10 }, []], [{ stride: 3 }, []], [{}, []]]);
});

test('what a person set stays, unless it would be too much', () => {
  const set = (play, key, more) => { const { play: next, less } = retimed(play, { ...FOUR, set: [key], ...more }); clean(next); return [next[key], less]; };
  assert.deepEqual(set({ ...ONE, times: 7 }, 'times'), [7, []]);
  assert.deepEqual(set({ ...ONE, times: 20, pictures: ONE.pictures.map(one => ({ ...one, ms: 500 })) }, 'times'), [13, ['times']]);
  const { times, ...rest } = ONE;
  assert.deepEqual(set({ ...rest, as: 'attack', hit: 0 }, 'hit'), [0, []]);
  assert.deepEqual(set({ ...rest, as: 'attack', hit: 2, pictures: ONE.pictures.slice(0, 2) }, 'hit'), [1, ['hit']]);
  assert.deepEqual(set({ ...rest, as: 'walk', stride: 2.5 }, 'stride'), [2.5, []]);
  // A dance has none of them, and gets the one of now and then with it.
  assert.deepEqual([retimed(ONE, { ...FOUR, as: 'dance' }), retimed({ ...rest, as: 'dance' }, FOUR)], Array(2).fill({ play: { ...rest, as: 'dance' }, less: [] }));
  assert.deepEqual(retimed({ ...rest, as: 'dance' }, { ...FOUR, as: 'idle' }), { play: { ...rest, as: 'idle', times: 2 }, less: [] });
  // It has no such number for the other moment, or never had one.
  assert.deepEqual(retimed(ONE, { ...FOUR, as: 'attack', set: ['times'] }), { play: { ...rest, as: 'attack', hit: 2 }, less: [] });
  assert.equal(retimed(rest, { ...FOUR, set: ['times'] }).play.times, 2);
});

test('one round longer than its moment may take gets shorter, all pictures in proportion', () => {
  for (const back of [false, true]) for (const [as, most] of [['idle', 20000], ['attack', 10000], ['dance', 8000]]) for (const all of [Array(24).fill(5000), [80, 5000, 5000, 5000, 5000, 80, 700], [5000, 5000, 5000, 5000, 5000]]) {
    const { play, less } = retimed({ ...ONE, ...(back && { back }), pictures: all.map(ms => ({ ...ONE.pictures[0], ms })) }, { ...FOUR, as }), long = roundMs({ back, steps: play.pictures.map(({ ms }) => [null, ms]) });
    clean(play);
    assert.ok(long <= most && long > most - 100, `${long}`);
    assert.deepEqual(less, ['ms']);
    assert.equal(play.times, as === 'idle' ? 1 : undefined);
  }
  assert.deepEqual(retimed({ ...ONE, as: 'sleep', pictures: Array(24).fill({ ...ONE.pictures[0], ms: 5000 }) }, FOUR).less, []);
});

test('for a moment its pictures can\'t be used for, it says so', () => {
  // Polly's hop needs two rows more than her main drawing has: flying has no room for those.
  const { of, begin: from } = oursIn('bee'), hop = named(from('hop'));
  assert.deepEqual([hop.pictures[0].art.length, byId('bee').body.art.length], [15, 13]);
  assert.deepEqual(retimed(hop, { ...of, as: 'fly' }), { play: null, less: [], why: 'size' });
  assert.deepEqual(retimed(hop, { ...of, as: 'walk' }), { play: null, less: [], why: 'kind' });
  assert.deepEqual(retimed(ONE, { ...FOUR, as: 'fly' }), { play: null, less: [], why: 'kind' });
  assert.equal(retimed(ONE, { design: body(['KKKKK', 'KKKKK']) }).why, 'size');
  assert.equal(retimed({ ...ONE, view: 'side' }, FOUR).why, 'size');
  // Every beginning for every other moment: what it gives is taken by the file and by the engine, and what it doesn't give
  // the engine wouldn't take either.
  let given = 0, refused = 0;
  for (const it of [...ours.map(({ id }) => id).filter((id, i) => i % 5 === 0 || airborne(byId(id))).map(id => oursIn(id)), ...made.slice(0, 40).map(one => madeIn(one, 'side'))]) if (it.figure) each(it, (play, id, was) => {
    for (const as of ['idle', 'dance', 'walk', 'fly', 'sleep', 'attack']) {
      const name = `${it.design.id} ${id} ${was} ${as}`, { play: next, less, why } = retimed(named(play), { ...it.of, as }), { colors, follows } = it.figure;
      if (next) { given++; assert.deepEqual([why, cleanPlay(next, colors)], [undefined, { play: next, left: false }], name); } else { refused++; assert.deepEqual(less, [], name); }
      const { left } = layPlays(it.design, [next ?? { ...named(play), as }], { colors, follows });
      assert.deepEqual(left, next ? [] : [{ id: ID, why }], name);
    }
  });
  assert.ok(given > 500 && refused > 100, `${given} ${refused}`);
});
