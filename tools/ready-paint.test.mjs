// The paint of a skin in animations that somebody began with a ready one (engine/beginnings.js): there it is known which square is which, and
// not guessed from the colors (engine/play-paint.js).
//   node --test tools/ready-paint.test.mjs
import './lib/pretend-runtime.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { mainOf, standsAtRest, underLimb } from '../engine/at-rest.js';
import { drawingOf } from '../engine/drawings.js';
import { layPlays, withoutPlays } from '../engine/lay-plays.js';
import { readKept } from '../engine/made-file.js';
import { cleanOwnSkin, writeAnimation } from '../engine/own-file.js';
import { fitSkin } from '../engine/own-skin.js';
import { colorOf } from '../engine/pixels.js';
import { paintPictures, whichSquares } from '../engine/play-paint.js';
import { shapeIn } from '../engine/play-pictures.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { figureOf, standingFigure } from '../engine/standing.js';
import { begin, beginnings, readyPictures } from '../engine/beginnings.js';
import { openColoring } from '../maker/coloring.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { build } from '../maker/plans/free.js';
import { PAINT_LETTERS, addSkin, cleanSource, keepPlay, paint as paintOn, playToOpen, replaceSkin } from '../maker/source.js';
import { anySource, anyWalker, drawing, marked } from './lib/drawn-sources.mjs';
import { playId } from './lib/made-plays.mjs';
import { skinId } from './lib/made-skins.mjs';
import { extras, movementBodies } from './lib/movement-bodies.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')), shapes = read('../maker/shapes.json');
const ID = skinId(1), ANEW = '#0badf0', [SLEEVE, SOCK, NOSE, BELT] = ['#e6007e', '#00b7c3', '#ff0000', '#ffd000'], STRIPES = ['#e6007e', '#00b7c3', '#ff0000', '#ffd000', '#7b2ff7', '#2f9e5b', '#c04020', '#404040', '#8090ff', '#a0a000'];
const made = source => build(source, { name: 'Pebble' }), bare = source => made({ ...source, plays: undefined, follows: undefined, skins: undefined, picks: {} }).design;

// What the engine draws of it in a skin: "column,row" -> color, counted as when it stands. play, i: that picture.
function shown(design, view, play, i, key = ID) {
  const look = lookFor(design, key), { design: still, pose } = standsAtRest(look.design || design, view), out = new Map();
  const { layers } = buildCompanion(still, { ...pose, eyeColors: look.eyes, ...(play && { variant: play.steps[i][0], ...shapeIn(design, play, i) }) }, 0);
  const put = (c, r, [, , tag, ink]) => out.set(`${c},${r}`, colorOf(tag, c, r, 0, look, ink).slice(0, 7).toLowerCase());
  for (const { px, limb } of layers) if (px) for (const q of px) put(q[0], q[1], q); else for (const [c, r, at] of underLimb(limb)) put(c, r, limb.px[at]);
  return out;
}
const pictures = design => design.plays[0].steps.map((_, i) => shown(design, design.plays[0].view, design.plays[0], i));
const moved = (squares, [dc, dr]) => new Map([...squares].map(([at, color]) => { const [c, r] = at.split(',').map(Number); return [`${c + dc},${r + dr}`, color]; }));
const differing = (one, other) => [...new Set([...one.keys(), ...other.keys()])].filter(at => one.get(at) !== other.get(at)).sort();
const placesOf = (squares, color) => [...squares].filter(([, one]) => one === color).map(([at]) => at).sort();
// Whether all that has this color is there as at rest, or all of it a row further down.
const isWhole = (now, rest, color) => placesOf(rest, color).length > 0 && [0, 1].some(by => String(placesOf(now, color)) === String(placesOf(moved(rest, [0, by]), color)));

// The source with a skin that `colors` paints: paint(a question about each square, color), for each drawing.
function dressed(source, colors, id = ID) {
  const it = openColoring(bare(source), { id, name: 'Mine' });
  for (const { key, on } of it.drawings()) colors({ key, on, paint: (is, color) => it.paint(key, on.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && is(c, r) ? [[c, r]] : []))), color) });
  return addSkin(source, it.result());
}
const inStripes = ({ key, paint }) => { if (key === 'front') STRIPES.forEach((color, i) => paint((_, r) => r === 3 * i, color)); };
const inClothes = ({ key, on, paint }) => {
  if (/^arm/.test(key)) paint((_, r) => r < 3, SLEEVE);
  if (/^leg/.test(key)) paint((_, r) => r > on.length - 3, SOCK);
  if (key === 'front') paint((c, r) => r === 5 && (c === 5 || c === 6), NOSE);
};
// The source with an animation as the editor begins it.
function begun(source, way, view = 'front', as = 'idle') {
  const work = createPlayWork({ ...playToOpen(source, made(source).design), id: playId(1), as, name: way });
  work.look(view);
  work.begin(way);
  return keepPlay(source, work.result().out).source;
}
// That source with other pictures: change(rows as lists of letters, which picture, the letter of a new color).
function changed(source, change) {
  const [play] = source.plays, fresh = [...PAINT_LETTERS].find(ch => !Object.hasOwn(source.colors, ch));
  const next = cleanSource({ ...source, colors: { ...source.colors, [fresh]: ANEW }, plays: [{ ...play, pictures: play.pictures.map((one, i) => { const rows = one.art.map(row => [...row]); return { ...one, art: (change(rows, i, fresh) ?? rows).map(row => row.join('')) }; }) }] });
  assert.ok(next?.plays, 'an animation');
  return next;
}

// In one color but for its eyes, with straight sides and a flat top: with a row less nearly all of it is where it was.
const box = drawing(Array.from({ length: 28 }, (_, r) => Array.from({ length: 16 }, (_, c) => ((r === 9 || r === 10) && (c === 4 || c === 11) ? 'K' : 'B')).join('')), { kind: 'floats', colors: { B: '#3db4f5', K: '#1b2a40' }, eyes: marked([4, 9, 4, 10], [11, 9, 11, 10]) });
const blob = cleanSource(shapes.blob), jellyfish = cleanSource(shapes.jellyfish), bit = cleanSource(read('./maker/bit.json'));
const person = drawing(['...HHHHHH...', '..HHHHHHHH..', '..HSSSSSSH..', '..SSKSSKSS..', '..SSKSSKSS..', '...SSSSSS...', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.SSRRRRRRSS.', '...TTTTTT...', '...TT..TT...', '...TT..TT...', '...OO..OO...'], { kind: 'legs',
  colors: { H: '#5a3a22', S: '#f0c49a', K: '#1b2a40', R: '#e0a030', T: '#3d5a80', O: '#33272a' }, eyes: marked([4, 3, 4, 4], [7, 3, 7, 4]), legs: marked([3, 11, 4, 13], [7, 11, 8, 13]), arms: marked([1, 6, 2, 9], [9, 6, 10, 9]) });

test('a bump carries an own skin sideways and maps the squares under its shifted eyes', () => {
  const source = dressed(bit, ({ key, on, paint }) => {
    if (key === 'side') paint((c, r) => (c + 2 * r) % 4 === 0, BELT);
  });
  const { design } = made(begun(source, 'bump', 'side', 'fight'));
  const [play] = design.plays, rest = shown(design, 'side'), all = pictures(design);
  assert.equal(play.hit, 2);
  assert.ok(placesOf(rest, BELT).length > 8);
  for (const [i, dc] of [[0, 0], [2, 3], [3, 1], [4, 0]]) {
    assert.deepEqual(differing(all[i], moved(rest, [dc, 0])), [], `picture ${i}`);
  }
  const ready = [...readyPictures(bare(bit), 'side', { colors: bit.colors })];
  assert.ok(ready.some(({ by: [dc, dr] }) => dc === -1 && dr === 1), 'the wind-up moves the eyes back and down');
  assert.ok(ready.some(({ by: [dc, dr] }) => dc === 3 && dr === 0), 'the strike moves the eyes three squares');

  const gopher = read('../companions/gopher/design.json'), view = 'side', figure = standingFigure(gopher, view);
  const bump = begin('bump', figure, { design: gopher, view, as: 'fight' });
  const { design: laid } = layPlays(gopher, [{ id: playId(1), name: 'Bump', ...bump }], figure);
  const [stand, , hit] = laid.plays[0].steps.map(([name]) => name);
  const where = whichSquares(laid, view => readyPictures(gopher, view));
  const [first, strike] = [stand, hit].map(name => where.find(one => one.name === name));
  const { lies, squares } = figureOf(gopher, view);
  const at = (picture, c, r) => (r - picture.corner[1]) * picture.w + c - picture.corner[0];
  const under = [...lies[0]].map(n => squares.get(n)).filter(q => q?.engine);
  assert.ok(under.length);
  for (const { c, r } of under) {
    const from = first.ways[0][at(first, c, r)];
    assert.deepEqual(from, [{ c, r }], `under the eye at ${c},${r}`);
    assert.deepEqual(strike.ways[0][at(strike, c + 3, r)], from);
  }
});

test('a tall one in one color without legs has its whole skin in every picture of a breath and a hop', () => {
  for (const way of ['breathe', 'hop']) {
    const { design } = made(begun(dressed(box, inStripes), way)), rest = shown(design, 'front'), all = pictures(design);
    assert.equal(all.length, way === 'hop' ? 6 : 2);
    for (const i of way === 'hop' ? [1, 5] : [1]) assert.deepEqual(STRIPES.filter(color => !isWhole(all[i], rest, color)), [], `${way}, picture ${i}`);
    if (way === 'hop') assert.deepEqual([[2, 1], [3, 2], [4, 1]].flatMap(([i, up]) => differing(all[i], moved(rest, [0, -up]))), []);
  }
});

test('one pixel colored anew in a picture moves nothing of the paint, wherever it is', () => {
  const source = begun(dressed(blob, inStripes), 'breathe'), rest = made(source).design, was = pictures(rest)[1], { art } = source.plays[0].pictures[1];
  assert.ok(STRIPES.slice(0, 4).every(color => isWhole(was, shown(rest, 'front'), color)));
  const left = -Math.floor(art[0].length / 2), top = figureOf(bare(blob), 'front').lowest - art.length + 1, wrong = [];
  let count = 0;
  art.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    count++;
    const now = pictures(made(changed(source, (rows, i, fresh) => { if (i === 1) rows[r][c] = fresh; })).design)[1], at = `${left + c},${top + r}`;
    assert.equal(now.get(at), ANEW);
    if (String(differing(now, was)) !== at) wrong.push(at);
  }));
  assert.ok(count > 100);
  assert.deepEqual(wrong, []);
});

test('tentacles in different colors keep them when it breathes', () => {
  const [first, middle, last] = [SLEEVE, SOCK, BELT], source = dressed(jellyfish, ({ key, paint }) => { const color = { 'hanging.0': first, 'hanging.1': middle, 'hanging.2': last }[key]; if (color) paint(() => true, color); });
  const { design } = made(begun(source, 'breathe')), rest = shown(design, 'front'), [, down] = pictures(design), column = at => Number(at.split(',')[0]);
  for (const color of [first, middle, last]) {
    const its = placesOf(rest, color), now = placesOf(down, color);
    assert.ok(its.length >= 6, color);
    assert.deepEqual([...new Set(now.map(column))].sort(), [...new Set(its.map(column))].sort(), color);
    assert.ok(now.length >= its.length - 2, `${now.length} of ${its.length}`);
  }
});

test('where rows look the same, the one that goes is one without paint, and one square anew changes nothing of that', () => {
  // (The ready breath leaves out the row in the middle between its eyes and the ground: right where a belt is.)
  const art = begun(box, 'breathe').plays[0].pictures[1].art, stands = standingFigure(bare(box), 'front', { colors: box.colors }).art;
  assert.equal(art.filter(row => /[^.]/.test(row)).length, stands.length - 1);
  for (let belt = 13; belt < 26; belt++) {
    const source = begun(dressed(box, ({ key, paint }) => { if (key === 'front') paint((_, r) => r === belt, BELT); }), 'breathe'), rest = shown(made(source).design, 'front');
    for (const one of [source, changed(source, (rows, i, fresh) => { if (i === 1) rows[2][3] = fresh; })]) assert.ok(isWhole(pictures(made(one).design)[1], rest, BELT), `row ${belt}`);
  }
  // (Also when it's a square of the paint that somebody colors anew.)
  const source = begun(dressed(box, inStripes), 'breathe'), was = pictures(made(source).design)[1];
  for (let row = 1; row < art.length; row++) {
    const now = pictures(made(changed(source, (rows, i, fresh) => { if (i === 1) rows[row][3] = fresh; })).design)[1];
    assert.deepEqual(differing(now, was), placesOf(now, ANEW), `row ${row}`);
  }
});

test('what somebody moved in a ready picture by hand is found all the same', () => {
  const source = begun(dressed(person, inClothes), 'hop'), wide = changed(source, rows => rows.map(row => ['.', '.', ...row, '.', '.'])), rest = shown(made(source).design, 'front');
  // All of it two columns aside, at the top of the hop.
  const aside = pictures(made(changed(wide, (rows, i) => (i === 3 ? rows.map(row => [...row.slice(2), '.', '.']) : rows))).design)[3];
  assert.deepEqual(differing(aside, moved(rest, [-2, -2])), []);
  // One arm two rows up, while it stands. (Nothing is behind it.)
  const { parts, lowest } = figureOf(bare(person), 'front'), [arm] = parts.arms, { art } = wide.plays[0].pictures[0], [left, top] = [-Math.floor(art[0].length / 2), lowest - art.length + 1], at = ({ c, r }) => [r - top, c - left];
  const [up] = pictures(made(changed(wide, (rows, i) => { if (i) return; const its = arm.map(q => { const [r, c] = at(q); return rows[r].splice(c, 1, '.')[0]; }); arm.forEach((q, n) => { const [r, c] = at(q); rows[r - 2][c] = its[n]; }); })).design);
  assert.deepEqual(arm.map(({ c, r }) => up.get(`${c},${r - 2}`)), arm.map(({ c, r }) => rest.get(`${c},${r}`)));
  assert.ok(arm.some(({ c, r }) => rest.get(`${c},${r}`) === SLEEVE));
});

test('a companion that was changed a little after its animation was made keeps its paint in the old pictures', () => {
  const source = begun(dressed(box, inStripes), 'breathe'), before = pictures(made(source).design)[1];
  // It gets a mouth, where nothing is painted. The pictures don't have it: there it stays as it was.
  const later = paintOn(source, 'front', [[7, 13], [8, 13], [7, 14], [8, 14]], '#7a1020'), { design } = made(later), rest = shown(design, 'front'), now = pictures(design)[1];
  assert.equal(placesOf(rest, '#7a1020').length, 4);
  assert.deepEqual(differing(now, before), []);
  assert.deepEqual(STRIPES.filter(color => !isWhole(now, rest, color)), []);
});

// Of many of ours the engine draws only the pupils: the white around them is drawn, and shuts with them.
test('the white around a pupil keeps its paint, guessed or known, when only some of it is painted', () => {
  for (const id of ['gopher', 'duo', 'cat']) {
    const design = read(`../companions/${id}/design.json`), { art, eyes } = design.body, figure = standingFigure(design, 'front'), play = way => ({ id: playId(1), name: way, ...begin(way, figure, { design, view: 'front', as: 'idle' }) });
    const ink = art.map((row, r) => [...row].map((ch, c) => (Object.hasOwn(eyes.closed, ch) && (c + r) % 2 ? 'a' : '.')).join(''));
    const { skin } = cleanOwnSkin({ id: ID, name: 'Mine', palette: design.body.palette, colors: {}, inks: { a: ANEW }, drawings: { front: { on: art.map(row => row.replaceAll(' ', '.')), ink } } });
    for (const way of ['still', 'hop']) {
      const { design: laid } = layPlays(design, [play(way)], { colors: figure.colors, follows: figure.follows }), fitted = { ...laid, skins: { ...laid.skins, [ID]: fitSkin(skin, design).skin } };
      for (const ready of [undefined, view => readyPictures(design, view)]) {
        const it = { ...fitted, skins: { ...fitted.skins, [ID]: paintPictures(fitted, ID, ready) } }, rest = placesOf(shown(it, 'front'), ANEW);
        assert.ok(rest.length > 1, `${id}: ${rest.length} painted`);
        pictures(it).forEach((now, i) => assert.equal(placesOf(now, ANEW).length, rest.length, `${id}, ${way}, picture ${i + 1}, ${ready ? 'known' : 'guessed'}`));
      }
    }
  }
});

test('hat positions after putting in a movement, keeping it and opening it again, including the guess for look', () => {
  const heads = play => play.pictures.map(one => one.head), missed = [];
  for (const { label, design, source, colors, floats } of movementBodies()) for (const view of ['front', 'side']) {
    const of = { design, view, floats, more: true }, figure = standingFigure(design, view, { colors });
    for (const { id, as } of beginnings(figure, of).filter(one => extras.includes(one.id))) {
      const name = [label, view, id].join(' '), wanted = begin(id, figure, { ...of, as: as[0] });
      const work = createPlayWork({ ...(source ? playToOpen(source, design) : { design }), id: playId(1), as: as[0], name: id, floats });
      work.begin(id, view);
      const { out, problem } = work.result();
      assert.equal(problem, null, name);
      assert.equal(out.play.view, view, name);
      let given;
      if (source) {
        const kept = keepPlay(source, out);
        assert.equal(kept.problem, null, name);
        const saved = cleanSource(JSON.parse(JSON.stringify(kept.source)));
        given = playToOpen(saved, made(saved).design, playId(1));
      } else {
        const file = readKept(writeAnimation({ for: design.id, ...out }));
        assert.equal(file.locked, false, name);
        given = { design, ...file };
      }
      const again = createPlayWork(given).result();
      assert.equal(again.problem, null, name);
      assert.deepEqual(heads(again.out.play), heads(out.play), name);
      // The editor guesses a head from the eyes, even for look and a face moving inside a still head.
      const faceOnly = id === 'look' || (['nod', 'shake'].includes(id) && !(view === 'side' ? design.body.side : design.body).neck);
      out.play.pictures.forEach(({ head }, i) => {
        const expected = wanted.pictures[i].head;
        if (faceOnly) {
          assert.deepEqual(expected, wanted.pictures[0].head, name);
          if (i && i < wanted.pictures.length - 1 && head) {
            const dx = id === 'nod' ? 0 : 1, dy = id === 'nod' ? 1 : 0;
            assert.ok(Math.abs(head.top - expected.top) <= dy && head.cols.every((c, j) => Math.abs(c - expected.cols[j]) <= dx), name);
            return;
          }
        }
        if (head?.top !== expected.top || String(head?.cols) !== String(expected.cols)) missed.push([name, i, expected, head]);
      });
    }
  }
  assert.deepEqual(missed, []);
});

// A separate layout each time: matching a picture is remembered for all the skins of that layout.
function paintedWith(source, more) {
  const { plays, colors, follows } = source;
  const base = made({ ...source, plays: undefined, follows: undefined, picks: {} }).design;
  const { design, left } = layPlays(base, plays, { colors, follows });
  assert.deepEqual(left, []);
  const skin = paintPictures(design, ID, view => readyPictures(base, view, { colors, more }));
  return { ...design, skins: { ...design.skins, [ID]: skin } };
}

test('the editor, both kinds of skin and carrying paint ask for the short list', async t => {
  // Load each caller separately so a picture remembered by one cannot hide another request.
  const engine = new URL('../engine/beginnings.js', import.meta.url).href;
  const observed = new URL('./lib/asked-beginnings.mjs', import.meta.url).href;
  const hook = registerHooks({ resolve(specifier, context, next) {
    const found = next(specifier, context);
    return context.parentURL?.endsWith('?lists') && found.url === engine ? { ...found, url: observed } : found;
  } });
  t.after(() => hook.deregister());
  const asked = await import('./lib/asked-beginnings.mjs');
  const { createPlayWork: open } = await import('../maker/editor/play-work.js?lists');
  const { effective } = await import('../runtime/own.js?lists');
  const { playsOn } = await import('../maker/plans/plays.js?lists');
  const { openCarry } = await import('../maker/carry-plays.js?lists');
  const short = (name, fn = asked.readyPictures) => {
    assert.ok(fn.mock.callCount(), name);
    for (const call of fn.mock.calls) assert.ok(!call.arguments.at(-1)?.more, name);
    fn.mock.resetCalls();
  };

  const design = read('../companions/bit/design.json');
  const work = open({ design, id: playId(1), as: 'idle', name: 'Saved' });
  work.templates();
  short('editor', asked.beginnings);
  work.begin('crouch', 'front');
  const color = openColoring(design, { id: ID, name: 'Mine' });
  color.paint('front', [[6, 2]], BELT);
  effective(design, { skins: [color.result()], animations: [work.result().out] }, error => { throw error; });
  short('skin on an existing companion');

  const source = begun(dressed(person, inClothes), 'crouch');
  const base = made({ ...source, plays: undefined, follows: undefined, picks: {} }).design;
  playsOn(base, source);
  short('skin on a made companion');
  openCarry(source, { build }).look(paintOn(source, 'front', [[6, 5]], BELT));
  short('carrying paint');
});

test('a kept animation still uses the short list even after another one used the longer list', () => {
  const source = begun(dressed(person, inClothes), 'hop'), file = JSON.stringify(source);
  const before = pictures(paintedWith(source, false));
  paintedWith(begun(dressed(person, inClothes), 'shiver'), true);
  assert.deepEqual(pictures(made(JSON.parse(file)).design), before);
  assert.equal(JSON.stringify(source), file);
});

test('a shiver takes sleeves, shoes and a painted nose with it, leaving a hand-colored square alone', () => {
  const source = begun(dressed(person, inClothes), 'shiver'), design = paintedWith(source, true);
  const rest = shown(design, 'front'), all = pictures(design);
  for (const color of [SLEEVE, SOCK, NOSE]) assert.ok(placesOf(rest, color).length);
  for (const [i, dc] of [0, -1, 1, -1, 1, -1, 1, 0].entries()) assert.deepEqual(differing(all[i], moved(rest, [dc, 0])), []);
  const [at] = placesOf(all[1], NOSE), [c, r] = at.split(',').map(Number), { lowest } = figureOf(bare(source), 'front');
  const edited = changed(source, (rows, i, fresh) => { if (i === 1) rows[r - lowest + rows.length - 1][c + Math.floor(rows[0].length / 2)] = fresh; });
  const now = pictures(paintedWith(edited, true));
  assert.deepEqual(differing(now[1], all[1]), [at]);
  assert.equal(now[1].get(at), ANEW);
  assert.deepEqual(now[3], all[3]);
});

test('looking aside uncovers plain face squares without borrowing the paint beside the eyes', () => {
  const source = begun(dressed(box, ({ key, paint }) => {
    if (key === 'front') paint((c, r) => (r === 9 || r === 10) && c !== 4 && c !== 11, BELT);
  }), 'look');
  const [rest, left, , right] = pictures(paintedWith(source, true));
  assert.ok(placesOf(rest, BELT).length > 12);
  for (const at of placesOf(rest, '#1b2a40')) {
    assert.equal(left.get(at), '#3db4f5');
    assert.equal(right.get(at), '#3db4f5');
  }
  assert.equal(placesOf(rest, '#1b2a40').length, 4);
  for (const one of [left, right]) assert.equal(placesOf(one, BELT).length, placesOf(rest, BELT).length - 4);
});

test('the ready pictures are asked for once for all skins, and no more of them are made than it takes', () => {
  const source = begun(dressed(dressed(person, inClothes), inStripes, skinId(2)), 'hop'), { plays, follows, colors } = source, whole = made({ ...source, plays: undefined, follows: undefined, picks: {} }).design;
  const { design } = layPlays(whole, plays, { colors, follows }), base = withoutPlays(design), asked = [];
  let count = 0;
  const ready = view => { asked.push(view); return (function* () { for (const one of readyPictures(base, view, { colors })) { count++; yield one; } })(); };
  const painted = [ID, skinId(2)].map(id => paintPictures(design, id, ready));
  assert.deepEqual(painted, [ID, skinId(2)].map(id => made(source).design.skins[id]));
  // Somebody colors one square of a skin: the body is the same.
  const { skins } = made(dressed(person, ({ paint, ...it }) => { inClothes({ ...it, paint }); if (it.key === 'front') paint((c, r) => c === 4 && r === 7, BELT); })).design;
  assert.notDeepEqual(paintPictures({ ...design, skins }, ID, ready), painted[0]);
  assert.deepEqual(asked, ['front']);
  assert.ok(count < [...readyPictures(base, 'front', { colors })].length, `${count} pictures were made`);
  assert.deepEqual(made(replaceSkin(source, { ...source.skins[0], name: 'Another' })).design.skins[skinId(2)], painted[1]);
});

test('every picture of a ready animation is one of the ready pictures, and each of its squares is where they say', () => {
  let count = 0;
  for (const source of [box, blob, jellyfish, bit, person, ...Array.from({ length: 30 }, (_, i) => (i % 2 ? anySource : anyWalker)(i))]) {
    const design = bare(source), floats = source.kind === 'floats';
    for (const view of design ? ['front', 'side'] : []) {
      const figure = standingFigure(design, view, { colors: source.colors });
      if (!figure) continue;
      const { lowest, rig } = figureOf(design, view), all = [...readyPictures(design, view, { colors: source.colors, more: true })].map(({ squares, colors, others }) => [squares, ...others()].map(its => {
        for (const { ch, place } of its.values()) if (place) { const letter = drawingOf(design.body, place.key)[place.r][place.c]; if (Object.values(colors).includes(design.body.palette[letter].toLowerCase())) assert.equal(colors[ch], design.body.palette[letter].toLowerCase()); }
        return new Map([...its.values()].map(({ c, r, ch }) => [`${c},${r}`, colors[ch]]));
      }));
      for (const [first, ...others] of all) for (const other of others) assert.deepEqual(differing(first, other), [], 'another row that is gone looks the same');
      for (const { id, as } of beginnings(figure, { design, view, floats, more: true })) for (const moment of as) for (const { art } of begin(id, figure, { design, view, floats, as: moment }).pictures) {
        const top = (moment === 'fly' ? rig.bottom : lowest) - art.length + 1, left = -Math.floor(art[0].length / 2), its = new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[`${left + c},${top + r}`, figure.colors[ch].toLowerCase()]]))));
        assert.ok(all.some(([one]) => !differing(one, its).length), `${id} for ${moment}, from the ${view}, ${mainOf(design, view).join(' ')}`);
        count++;
      }
    }
  }
  assert.ok(count > 300, `${count} pictures`);
});
