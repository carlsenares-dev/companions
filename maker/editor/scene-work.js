// The work of the editor in which somebody makes an animation with several things in it, without a page: what is chosen, every action with its
// Undo, what can't be done and why, and drawing in any of its pictures. The actions themselves are functions in scene-acts.js (which also says what a step,
// a drawing and `when` are); hand.js has the tools, the colors and the rule that one thing is open at a time; figure-pictures.js knows the letters of the
// companion's drawings, thing-pictures.js those of a thing's.
//
//   const work = createSceneWork({ design, scene, name, id }, { kept, changed, release, clipboard })
//   design     the companion. It stays the same for as long as the work is there
//   scene      one to go on with (engine/scene-file.js). Without it the companion stands there in one picture
//   name, id   "" until it has one; for a new one
//   kept(about), changed(what), release()      as in play-work.js. clipboard: { piece, steps }: squares as there, and what copy() took. Give the same one to
//              another animation's work, and it can be pasted there
//
// about: one state of it, the scene itself, the same object as long as nothing is different. What a file doesn't know of it, plain() leaves out.
//
//   now(), trial()       the state now, and what is seen while something is pulled or a color is mixed (or null)
//   result(about)        { out, ordinary, problem, empty, advice }. out: { for, scene } to be kept, just as it was given when nothing has changed; null with a problem.
//                        problem: null, "empty" (`empty` has the drawings without a square, { row, pic, view }), "still" (nothing but the companion as it
//                        stands: nothing happens) or "wrong". advice: null or { key }, one line that is good to know. ordinary: the same as an animation
//                        without things (animationOf in scene-from.js), to be kept as one, or null
//   can(action)          true, or the key of a sentence that says why it can't be done with what is chosen now.   cans()    { action: that } for all of them, but
//                        for "movement": which there are takes a tenth of a second to find out the first time, so ask for that when they're to be seen
//   state()              { tool, tip, color, question, message, mirror, mirrors, rows, row, steps, step, last }. rows: those that are chosen, row: the one
//                        everything is about, steps: its chosen ones, step: the open one. last: "row" or "step", whichever was chosen last
//   message              { at: "scene", key, vars }: keys of scene-words.js. Those of colors are at "colors" as everywhere
//   rows(), round()      [{ is, name, steps: [{ ms, from, gone, chosen, open, now }] }]: from: when it begins. now: the one that shows when the open one begins.
//                        round: { ms, times, most }
//   picture()            what is on the grid: { row, step, w, h, art, colors, paper, own, loses, held }. null: it isn't there in that step, or can't be drawn on.
//                        paper: how many free squares are on the grid beside the drawing's paper: [left, above, right, below]. own: it's the
//                        companion's own figure, and becomes a drawing with the first stroke; loses: that takes its joints ("joints"), else null
//
// Choosing isn't a step for Undo, which goes back to the row and the pictures where it was. Known limit: it goes back 200 steps, as in the other editors.
//   take(row, more)      a thing or the companion, with what it shows at that time. more: beside the others, or no longer
//   hold(row)            the one of several that is taken hold of. Let go without being moved it's the only one that is chosen
//   show(row, i, more)   a picture of a row. more: all from the open one up to that
//   everything()         all things, without the companion.   at(place): the rows that are at [right, up], the uppermost first
//
// With the tool "move" a place is [right, up] on the ground everything stands on, with all others [column, row] in the drawing on the grid, from the upper
// left corner of its paper and also outside of it: a drawing grows with what is drawn beside it, on all sides, and what was drawn stays where it is.
//   down(place, how), move(places), up() ...    as in work.js. how: { all, free } with "move": in every picture, and not caught by anything
//   nudge(by, how)       the arrow keys: what is selected, else what is chosen, [right, down]
//
// Every action that takes { all } is meant for the chosen pictures only, unless that is said: nothing in here remembers it.
//   add(object, at), draw(): an empty thing to draw    delete(): what was chosen last, or deletePictures(), deleteThings()    copy(), paste(), duplicate()
//   next(), shift(to), last(ms), often(n), first(), order(way), plane(to, how), face(to, how), sit(on), there(on, how), renew(object)
//   movements()          the ready movements of the companion from where it's seen now, [{ id, view, can }], can: as can() says it.   movement(id): its pictures
//                        go in after the one it shows then, from where it stands (engine/beginnings.js has them; or one that is given: see scene-acts.js)
//   typing(text, row)    its name (row null: that of the animation), until end().   copySquares(cuts)    what is selected
//
// A drawing. A thing's changes in every step that shows it, the companion's in that step alone. Of the companion's own figure nothing is copied until
// somebody draws on it. A color that is changed (chooser, mix, end) changes in all drawings of that thing, or of the companion from that side.
import { begin, beginnings } from '../../engine/beginnings.js';
import { asDrawing } from '../../engine/block.js';
import { crouches } from '../../engine/crouches.js';
import { cleanName, newMadeId } from '../../engine/made-name.js';
import { LARGEST } from '../../engine/made-source.js';
import { MOST, sceneParts, writeScene } from '../../engine/scene-file.js';
import { pictureOf, placeAt, pointAt, roundOf, stepAt } from '../../engine/scene-times.js';
import { rowsIn } from '../edges.js';
import { createHistory } from '../source.js';
import { STARTER } from './colors.js';
import { createFigurePictures, solid } from './figure-pictures.js';
import { createHand } from './hand.js';
import { createSelection } from './play-selection.js';
import * as acts from './scene-acts.js';
import { createPoses } from './scene-figure.js';
import { animationOf } from './scene-from.js';
import { things } from './thing-pictures.js';

const FIRST_MS = 400, EMPTY = 16;                              // how long the first picture shows; how large the paper is on which somebody begins a thing
const VARS = { rows: { n: MOST.rows }, steps: { n: MOST.steps }, pictures: { n: MOST.pictures }, time: { n: MOST.ms / 1000 }, paper: { n: LARGEST } };
const isEmpty = ({ art }) => art.every(row => /^\.*$/.test(row));

export function createSceneWork({ design: ours, scene: given = null, name = '', id = newMadeId() }, { kept = () => {}, changed = () => {}, release = () => {}, clipboard = { piece: null, steps: null } } = {}) {
  const design = asDrawing(ours), figures = createFigurePictures(design), poses = createPoses(design, figures);
  const opening = given ?? { id, name: cleanName(name), as: 'idle', times: 1, rows: [{ is: 'self', steps: [{ ms: FIRST_MS }] }] };
  const history = createHistory(opening), now = () => history.now(), places = new WeakMap();   // places: a step for Undo -> what was chosen before and after
  for (const view of ['front', 'side']) { const its = opening.rows[acts.selfIn(opening)][view]; if (its) figures.keeps(its); }

  // ---------- what is chosen ----------
  let chosen = (() => { const row = acts.selfIn(opening); return { rows: [row], row, steps: [0], step: 0, last: 'row' }; })();
  const rowNow = () => now().rows[chosen.row], when = ({ all = false } = {}) => (all ? 'all' : { row: chosen.row, steps: chosen.steps });
  const at = (row, step = 0, more = {}) => ({ rows: [row], row, steps: [step], step, last: 'step', ...more });
  // Where the time comes from that something is done at: a thing somebody takes shows what it shows then, and that can have begun long before.
  const since = () => (chosen.from && now().rows[chosen.from.row]?.steps[chosen.from.steps[0]] ? chosen.from : when());
  // The step another row shows when the open one begins.
  const meanwhile = row => (row === chosen.row ? chosen.step : stepAt(now().rows[row], acts.beginOf(rowNow(), chosen.step)));
  function choose(next) { select.drop(); picked = null; chosen = next; }
  // (After an action rows or steps can be gone that were chosen.)
  function fitted(next, { rows } = now()) {
    const its = next.rows.filter(n => n < rows.length), row = next.row < rows.length ? next.row : its.at(-1) ?? rows.findIndex(acts.isSelf), last = rows[row].steps.length - 1, steps = next.steps.filter(i => i <= last), step = Math.min(next.step, last);
    return { ...next, rows: its.includes(row) ? its : [...its, row], row, steps: steps.includes(step) ? steps : [...steps, step], step };
  }

  function keep(next, to = chosen) {
    if (next === now()) return;
    const before = chosen;
    history.push(next);
    chosen = fitted(to);
    places.set(next, { before, after: chosen });
    for (const view of ['front', 'side']) { const its = next.rows[acts.selfIn(next)][view]; if (its) figures.keeps(its); }
    kept(next);
  }
  function go(back) {
    if ((back && select.unpasted()) || !history.can()[back ? 'undo' : 'redo']) return;
    const left = now();
    history[back ? 'undo' : 'redo']();
    select.drop(); picked = null;
    chosen = places.get(back ? left : now())[back ? 'before' : 'after'];
    kept(now());
  }

  // ---------- what is said ----------
  const say = (key, vars) => hand.say({ at: 'scene', key, vars });
  const refuse = no => say(`no.${no}`, ['self', 'last', 'movement'].includes(no) ? { name: design.name } : VARS[no]);
  const noColorLeft = () => hand.say({ at: 'colors', key: 'tooMany' });        // (while somebody paints: it says to take one that is there)
  // What an action gave: kept as one step, or said why not. to(got): what is chosen then.
  function did(got, to = () => chosen) {
    if (got.no) { refuse(got.no); return false; }
    if (got.scene !== now()) { select.drop(); keep(got.scene, to(got)); }
    return true;
  }

  // ---------- the drawing on the grid ----------
  // Everything about it is asked of a scene in which it's a drawing already, and one that this step alone shows if it's the companion's. That one
  // is only kept once something in it is another: { scene, row, i, pic, sheet, tools, own, free: around its paper }, or { no }.
  const desks = new WeakMap();
  // Around its paper there is as much on the grid as it could grow to each side. While somebody draws the grid stays where it is, and the paper takes its room
  // from there: so what is selected is still selected when the drawing has grown, and both halves stay the same ones.
  const frees = new WeakMap();                                 // a drawing -> [left, top, right, bottom], once somebody has drawn on it
  function stays(scene, { row, i, free }, { left, top, right, bottom } = { left: 0, top: 0, right: 0, bottom: 0 }) {
    frees.set(pictureOf(scene.rows[row], scene.rows[row].steps[i]), free.map((v, k) => v - [left, top, right, bottom][k]));
    return scene;
  }
  function desk(about = now()) {
    if (!desks.has(about)) desks.set(about, new Map());
    const known = desks.get(about), { row: n, step: i } = chosen, key = `${n} ${i}`;
    if (!known.has(key)) known.set(key, deskOf(about, n, i));
    return known.get(key);
  }
  function deskOf(about, n, i) {
    const row = about.rows[n], step = row?.steps[i], self = !!row && acts.isSelf(row);
    if (!step || step.gone) return { no: 'gone' };
    const view = acts.viewIn(step), own = self && step.pic === undefined, seen = own ? poses.drawn(step) : null;
    if (own && !seen) return { no: 'view' };
    const { scene, no } = !self ? { scene: about } : own ? acts.drawnAs(about, i, seen.made, seen.at) : acts.apart(about, i);
    if (no) return { no };
    const { pic } = scene.rows[n].steps[i], sheet = acts.sheetOf(scene, n, i), { art } = sheet.pictures[pic], most = self ? poses.most(view) : [LARGEST, LARGEST];
    return { scene, row: n, i, pic, sheet, own, tools: self ? figures : things, how: { ...(self && poses.how), most }, free: frees.get(sheet.pictures[pic]) ?? [0, 1, 0, 1].map(axis => Math.max(0, most[axis] - (axis ? art.length : art[0].length))), loses: own && step.joints ? 'joints' : null };
  }
  const sizeAt = ({ sheet, pic, free }) => { const { art } = sheet.pictures[pic]; return [art[0].length + free[0] + free[2], art.length + free[1] + free[3]]; };
  const size = () => { const its = desk(); return its.no ? null : sizeAt(its); };
  const grids = new WeakMap();                                 // rows -> those on the grid: { free, rows }
  function onGrid(art, free) {
    if (free.every(v => !v)) return art;
    if (grids.get(art)?.free.join() !== free.join()) grids.set(art, { free, rows: rowsIn(art, [art[0].length + free[0] + free[2], art.length + free[1] + free[3]], free.slice(0, 2)) });
    return grids.get(art).rows;
  }
  const gridArt = (its = desk()) => (its.no ? null : onGrid(its.sheet.pictures[its.pic].art, its.free));
  const letterAt = ([c, r]) => gridArt()?.[r]?.[c] ?? '.', colorAt = square => { const its = desk(), ch = its.no ? '.' : letterAt(square); return ch === '.' ? null : its.tools.shades(its.sheet)[ch]; };
  // More paper for squares beside it: { edges, inside(square) }. What would make it too large is left out, the last ones first.
  function paperFor({ sheet, pic, free, how }, squares) {
    const { art } = sheet.pictures[pic], box = [free[0], free[1], free[0] + art[0].length - 1, free[1] + art.length - 1], first = [...box];
    let isCut = false;
    for (const [c, r] of squares) {
      const next = [Math.min(box[0], c), Math.min(box[1], r), Math.max(box[2], c), Math.max(box[3], r)];
      if (next[2] - next[0] < how.most[0] && next[3] - next[1] < how.most[1]) next.forEach((v, k) => { box[k] = v; }); else isCut = true;
    }
    return { edges: { left: first[0] - box[0], top: first[1] - box[1], right: box[2] - first[2], bottom: box[3] - first[3] }, isCut, isInside: ([c, r]) => c >= box[0] && c <= box[2] && r >= box[1] && r <= box[3], corner: box.slice(0, 2) };
  }
  // Its sheet put back, with what was changed in it: a step for Undo.
  function redrawn(scene, sheet, { edges, isCut }) {
    const its = desk(), got = acts.withSheet(scene, its.row, 'view' in sheet ? { ...sheet, pictures: sheet.pictures.map(one => (one.finds ? { ...figures.settled(sheet, one), head: figures.headFor(sheet, one) } : one)) } : sheet);
    if (got.no) { refuse(got.no); return; }
    keep(stays(got.scene, its, edges));
    if (isCut) refuse('paper');
  }
  function paint(squares, color) {
    const its = desk();
    if (its.no) return;
    const { sheet, tools, pic, free } = its, { art } = sheet.pictures[pic], isOn = ([c, r]) => art[r - free[1]]?.[c - free[0]] !== undefined;
    // (Nothing is drawn beside the paper by emptying it.)
    const all = color === null ? squares.filter(isOn) : squares, others = all.filter(square => (colorAt(square) ?? null) !== color);
    if (!others.length) return;
    const { edges, isCut, isInside, corner } = paperFor(its, others), more = acts.grown(its.scene, its.row, its.i, edges, its.how);
    if (more.no) { refuse(more.no); return; }
    const next = tools.painted(acts.sheetOf(more.scene, its.row, its.i), pic, others.filter(isInside).map(([c, r]) => [c - corner[0], r - corner[1]]), color, picked);
    if (next) redrawn(more.scene, next, { edges, isCut }); else if (color !== null) noColorLeft();
  }
  function fill(square, color) {
    const its = desk(), { free, sheet, pic, tools } = its, { art } = sheet.pictures[pic], squares = (mirrored() ? [square, [sizeAt(its)[0] - 1 - square[0], square[1]]] : [square]).map(([c, r]) => [c - free[0], r - free[1]]).filter(([c, r]) => art[r]?.[c] !== undefined);
    if (!squares.length) { say('outside'); return; }
    paint(tools.touching(sheet, pic, squares).map(([c, r]) => [c + free[0], r + free[1]]), color);
  }
  // Rows of the grid put back on a paper, which has got larger where something lies beside it.
  function putBack(rows, { sheet: with_ } = {}) {
    const its = desk(), before = gridArt(its), others = [];
    if (its.no || rows === before) return;
    rows.forEach((row, r) => { if (row !== before[r]) [...row].forEach((ch, c) => { if (ch !== '.' && ch !== before[r][c]) others.push([c, r]); }); });
    const { edges, isCut, isInside, corner } = paperFor(its, others), more = acts.grown(its.scene, its.row, its.i, edges, its.how);
    if (more.no) { refuse(more.no); return; }
    const now_ = acts.sheetOf(more.scene, its.row, its.i), [w, h] = [now_.pictures[its.pic].art[0].length, now_.pictures[its.pic].art.length];
    const art = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => (isInside([c + corner[0], r + corner[1]]) ? rows[r + corner[1]]?.[c + corner[0]] ?? '.' : '.')).join(''));
    // (with_: the letters a pasted piece has brought along.)
    const sheet = with_ ? { ...now_, colors: with_.colors, ...(with_.follows && { follows: with_.follows, was: with_.was }), pictures: now_.pictures.map((one, k) => (k === its.pic ? one : { ...one, art: with_.pictures[k].art })) } : now_;
    const next = { ...sheet, pictures: sheet.pictures.map((one, k) => (k === its.pic ? its.tools.repainted(sheet, one, art) : one)) };
    redrawn(more.scene, its.tools.used && !('view' in next) ? things.used(next) : next, { edges, isCut });
  }

  // ---------- pulling ----------
  // What is open while something is pulled or pushed with the keys: { kind: "carry", rows, all, free, from, by, keys, next: what is seen meanwhile }.
  function carried(one, by) {
    let to = by, at_ = null;
    if (!one.free && !one.all && one.rows.length) {
      // (The one that was taken hold of is caught, and the others go along.)
      const step = rowNow().steps[chosen.step], place = step.gone ? null : (step.at ?? [0, 0]).map((v, axis) => v + by[axis]);
      at_ = place && acts.snapped(now(), chosen.row, chosen.step, place, one.rows);
      if (at_) to = at_.at.map((v, axis) => v - (step.at ?? [0, 0])[axis]);
    }
    let got = acts.moved(now(), one.rows, one.all ? 'all' : when(), to);
    // (With one of the others at the edge it can't get there. Then nothing has caught it.)
    if (at_ && !got.no && got.by.some((v, axis) => Math.abs(v - to[axis]) > 1e-6)) { at_ = null; got = acts.moved(now(), one.rows, when(), by); }
    const self = acts.selfIn(now());
    const sits = !got.no && at_ && chosen.row === self && rowNow().steps[chosen.step].pic === undefined ? acts.seated(got.scene, chosen.step, at_.place === 'sit' || at_.place === 'sit2') : got;
    return { by, no: got.no, next: sits.no ? got.scene : sits.scene, on: got.no ? null : at_ };
  }
  const isFar = by => by[0] !== 0 || by[1] !== 0;
  const goes = { carry(open, place) { const by = [0, 1].map(axis => Math.round(place[axis] - open.from[axis])); if (by.join() !== open.by.join()) hand.goesOn('picture', () => Object.assign(open, carried(open, by))); } };
  const ends = {
    carry({ next, no, by, alone }) { if (no && isFar(by)) refuse(no); else if (next !== now()) keep(next); else if (alone && !isFar(by)) chosen = { ...chosen, rows: [chosen.row] }; },
    float(one) {
      select.ends.float(one);
      if (brought?.of === now()) one.of = gridArt();           // (nothing of it could be seen, so that's no step)
      brought = null;
    },
  };
  const takes = (place, how = {}) => {
    const { no } = hand.tool === 'move' ? {} : desk();
    if (no) { refuse(no); return true; }
    if (hand.tool !== 'move') return select.takes(place, how?.copies);
    hand.begin({ kind: 'carry', rows: [...chosen.rows], all: !!how.all, free: !!how.free, alone: chosen.rows.length > 1, from: place, by: [0, 0], next: now() });
    return true;
  };
  function nudge([dx, dy], { all = false } = {}) {
    if (hand.tool !== 'move') return select.nudge([dx, dy]);
    const { no } = acts.moved(now(), chosen.rows, when({ all }), [0, 0]);
    if (no) { hand.act(() => refuse(no)); return true; }
    if (hand.open?.kind !== 'carry' || !hand.open.keys || hand.open.all !== all) hand.act(() => hand.begin({ kind: 'carry', keys: true, rows: [...chosen.rows], all, free: true, from: null, by: [0, 0], next: now() }));
    const { open } = hand;
    if (open?.kind !== 'carry') return false;
    const wanted = [open.by[0] + dx, open.by[1] - dy], { by } = acts.moved(now(), open.rows, open.all ? 'all' : when(), wanted);
    hand.goesOn('picture', () => { Object.assign(open, carried(open, by)); if (by.join() !== wanted.join()) refuse('far'); });
    return true;
  }
  function trial() {
    const { open } = hand;
    if (open?.kind === 'carry') return open.next === now() ? null : open.next;
    if (open?.kind !== 'color' || !open.letter || !hand.isAnother(open)) return null;
    return (open.trial ??= recoloredTo(open.was, open.to)) ?? null;
  }
  function recoloredTo(from, to) {
    const its = desk(), next = its.no ? null : its.tools.recolored(its.sheet, from, to), got = next && acts.withSheet(its.scene, its.row, next);
    return got && !got.no ? stays(got.scene, its) : null;
  }

  // ---------- the hand ----------
  let picked = null, mirror = false, brought = null;           // what the color picker took; whether both halves are drawn at once; a state with the colors of a piece that floats over it
  const mirrors = () => { const its = desk(); return !its.no && (its.tools === things || (its.sheet.view === 'front' && design.body.faces === undefined)); }, mirrored = () => mirror && mirrors();
  const sheetNow = () => (brought?.of === now() ? brought.next : desk().sheet);
  // (Where a piece was counts from the paper, as with every other editor: drawings of another size have another grid.)
  const placed = (piece, way) => { const { free } = desk(); return piece && free ? { ...piece, at: piece.at.map((v, axis) => (way > 0 ? Math.max(0, v + free[axis]) : v - free[axis])) } : piece; };
  const select = createSelection({
    hand: () => hand, size, changed, clipboard: { get piece() { return placed(clipboard.piece, 1); }, set piece(one) { clipboard.piece = placed(one, -1); } }, art: () => { const its = desk(); return its.no ? null : brought?.of === now() ? onGrid(brought.next.pictures[its.pic].art, its.free) : gridArt(its); },
    colorOf: ch => desk().tools.shades(sheetNow())[ch], keep: art => putBack(art, { sheet: brought?.of === now() ? brought.next : null }),
    bring(cells) {
      const its = desk(), got = its.tools.lettered(its.sheet, cells, copiedHere?.cells === cells ? copiedHere : null);
      if (!got) return null;
      brought = { of: now(), next: got.next };
      return { cells: got.cells };
    },
  });
  let copiedHere = null;
  const stands = figures.standing('front'), all = stands?.art.join('') ?? '', [most] = [...new Set(all.replaceAll('.', ''))].sort((a, b) => all.split(b).length - all.split(a).length);
  const hand = createHand({
    tool: 'move', paints: ['pencil', 'fill'], color: most ? solid(stands.colors[most]) : STARTER[10], size, mirrored, colorAt(square) { const color = colorAt(square), its = desk(); if (color) picked = its.tools.pickedUp(its.sheet, letterAt(square)); return color; },
    hasRoom: color => { const its = desk(); return !!its.no || its.tools.hasRoom(its.sheet, color, picked); },
    own() { const its = desk(); return its.no ? [] : its.tools.colorsIn(its.sheet).map(color => [color, color]); },
    paint, fill, recolor({ was, to }) { const next = recoloredTo(was, to); if (next) keep(next); else noColorLeft(); },
    rename(text) { did(acts.called(now(), naming, text)); }, canUndo, coloring() { return hand.tool !== 'select' && select.drop(); }, takes,
    goes: { ...select.goes, ...goes }, ends: { ...select.ends, ...ends }, back: { ...select.back, float(open) { brought = null; select.back.float(open); } },
  }, { changed, release });
  let naming = null;                                           // whose name is typed: a row, or null for that of the animation
  function canUndo() { return history.can().undo || select.isMoved() || trial() !== null; }

  // ---------- every action ----------
  const things_ = () => chosen.rows.filter(n => !acts.isSelf(now().rows[n]));
  const single = does => (chosen.rows.length > 1 ? { scene: now(), no: 'several' } : does());
  // What each would do now, by its name: what an action and can() both ask. more: what somebody chose besides.
  const WOULD = {
    add: (object = { name: '', colors: {}, pictures: [{ art: Array(EMPTY).fill('.'.repeat(EMPTY)) }] }, at_ = acts.nextTo(now(), selfStep(), object)) => acts.added(now(), object, at_),
    renew: object => acts.renewed(now(), chosen.row, object ?? now().rows[chosen.row]),
    next: () => acts.nextPicture(now(), chosen.row, chosen.step), duplicate: () => acts.duplicated(now(), chosen.row, chosen.step),
    deletePictures: () => acts.removed(now(), chosen.row, chosen.steps), deleteThings: () => acts.takenAway(now(), chosen.rows),
    shift: (to = chosen.step) => acts.shifted(now(), chosen.row, chosen.step, to), last: (ms = rowNow().steps[chosen.step].ms) => acts.lasts(now(), chosen.row, chosen.steps, ms), often: (n = now().times) => acts.rounds(now(), n),
    backward: () => acts.ordered(now(), chosen.rows, 'back'), forward: () => acts.ordered(now(), chosen.rows, 'front'),
    plane: (to = null, how) => acts.plane(now(), chosen.rows, when(how), to),
    face: (to = 'front', how) => (to !== 'front' && !poses.has('side') ? { scene: now(), no: 'view' } : acts.turned(now(), when(how), to)),
    sit: on => (acts.isSelf(rowNow()) ? acts.seated(now(), chosen.step, on) : { scene: now(), no: 'onlySelf' }),
    there: (on = true, how) => single(() => acts.gone(now(), chosen.row, on && !how?.all ? since() : when(how), on)), first: () => single(() => acts.onlyFirst(now(), chosen.row)),
    move: (by = [0, 0], how) => acts.moved(now(), chosen.rows, when(how), by),
    movement: which => { const made = typeof which === 'string' ? readyOne(which, selfView()) : which; return made ? acts.movement(now(), selfStep(), made) : { scene: now(), no: 'movement' }; },
  };
  const selfStep = () => meanwhile(acts.selfIn(now())), selfView = () => acts.viewIn(now().rows[acts.selfIn(now())].steps[selfStep()]);
  // The ready movements for now and then, and one of them as acts.movement() takes it. They stay the same for as long as the companion does.
  const readies = {}, readyIn = view => (readies[view] ??= (figures.standing(view) ? beginnings(figures.standing(view), { design, view }) : []).filter(({ id: way, as }) => way !== 'still' && as.includes('idle') && (way !== 'crouch' || crouches(design))).map(({ id: way }) => way));
  function readyOne(way, view) {
    if (!readyIn(view).includes(way)) return null;
    const { colors, follows } = figures.begun(view), { pictures, back } = begin(way, figures.standing(view), { design, view, as: 'idle' });
    return { view, on: { palette: figures.madeOn(view, follows).palette, art: figures.madeOn(view, follows).art }, colors, follows, back, pictures };
  }
  function after(got, n = chosen.row) { return at(n, got.i ?? chosen.step, got.steps && { steps: got.steps, step: got.steps[0] }); }
  function deleteThings() {
    const its = things_(), named = its.map(n => now().rows[n].name), hadSelf = its.length < chosen.rows.length, from = acts.beginOf(rowNow(), chosen.step), got = WOULD.deleteThings();
    if (!did(got, () => { const row = acts.selfIn(got.scene); return at(row, stepAt(got.scene.rows[row], from), { last: 'row' }); })) return;
    say(hadSelf ? 'deleted.self' : got.down.length ? 'deleted.down' : named.length > 1 ? 'deleted.things' : 'deleted.thing', { name: hadSelf ? design.name : named[0], n: named.length });
  }
  const work = hand.work({
    ...hand.does, ...select.does,
    choose(color) { picked = null; hand.does.choose(color); },
    undo() { go(true); }, redo() { go(false); }, no(key) { say(key); },
    mirror() { if (mirrors()) mirror = !mirror; },
    paste() { if (hand.tool === 'select' && clipboard.piece) select.does.paste(); else pasteSteps(); },
    // (Said why, when nothing can be drawn there. A tool of its own, "move", is for everything.)
    tool(next) { const { no } = desk(); if (next !== 'move' && no) refuse(no); else hand.take(next); },

    take: (n, more) => work_.take(n, more),
    hold(n) { if (!chosen.rows.includes(n)) work_.take(n); else if (n !== chosen.row) { const step = meanwhile(n); choose({ ...chosen, row: n, steps: [step], step, last: 'row' }); } },
    show(n, i, more = false) {
      if (!now().rows[n]?.steps[i]) return;
      const from = chosen.step, isSame = more && n === chosen.row, steps = isSame ? Array.from({ length: Math.abs(i - from) + 1 }, (_, k) => Math.min(i, from) + k) : [i];
      choose({ rows: [n], row: n, steps, step: isSame ? from : i, last: 'step' });
    },
    everything() { const rows = now().rows.flatMap((row, n) => (acts.isSelf(row) ? [] : [n])); if (rows.length) { const row = rows.at(-1), step = meanwhile(row); choose({ rows, row, steps: [step], step, last: 'row' }); } else say('noThings'); },
    turn(by) { const n = rowNow().steps.length, step = (chosen.step + by + n) % n; choose(at(chosen.row, step)); },

    add(object, place) { const got = WOULD.add(object, place); if (did(got, () => at(got.row, 0, { last: 'row' })) && got.note) say(`added.${got.note}`, { name: got.scene.rows[got.row].name }); },
    draw() { const got = WOULD.add(); if (did(got, () => at(got.row, 0, { last: 'row' }))) hand.take('pencil'); },
    renew(object) { did(WOULD.renew(object)); },
    next() { did(WOULD.next(), got => after(got)); },
    duplicate() { if (chosen.last === 'row' && things_().length) { const piece = acts.copied(now(), { rows: things_() }); pasteRows(piece); } else did(WOULD.duplicate(), got => after(got)); },
    // What was chosen last goes: the pictures, or the things.
    delete() { if (chosen.last === 'step') work_.deletePictures(); else deleteThings(); },
    deletePictures() { work_.deletePictures(); }, deleteThings,
    shift(to) { did(WOULD.shift(to), got => after(got)); },
    last(ms) { const got = WOULD.last(ms); if (did(got) && got.limit) say(`time.${got.limit}`); },
    often(n) { did(WOULD.often(n)); },
    order(way) { const got = way === 'front' ? WOULD.forward() : WOULD.backward(); did(got, () => ({ ...chosen, rows: got.rows, row: got.rows[chosen.rows.indexOf(chosen.row)] })); },
    plane(to, how) { did(WOULD.plane(to, how)); }, face(to, how) { did(WOULD.face(to, how)); }, sit(on) { did(WOULD.sit(on)); },
    there(on, how) { did(WOULD.there(on, how), got => (got.i === undefined ? chosen : { ...chosen, steps: [got.i], step: got.i })); }, first() { did(WOULD.first(), got => after({ i: 0, ...got })); },
    movement(made) { did(WOULD.movement(made), got => after(got, acts.selfIn(now()))); },
    copy() {
      const isRow = chosen.last === 'row' && things_().length, piece = acts.copied(now(), isRow ? { rows: things_() } : { row: chosen.row, steps: chosen.steps }, design.id ?? null);
      clipboard.steps = piece;
      say(isRow ? 'copied.things' : 'copied.pictures', { n: isRow ? piece.rows.length : piece.steps.length, name: isRow ? piece.rows[0].name : rowName(chosen.row) });
    },
  });
  const rowName = n => (acts.isSelf(now().rows[n]) ? design.name : now().rows[n].name);
  const work_ = {
    take(n, more = false) {
      if (!now().rows[n]) return;
      const row = n, from = n === chosen.row ? undefined : chosen.last === 'step' ? { row: chosen.row, steps: [chosen.step] } : chosen.from, step = from ? stepAt(now().rows[n], acts.beginOf(now().rows[from.row], from.steps[0])) : meanwhile(n), isIn = chosen.rows.includes(n), one = { row, steps: [step], step, last: 'row', ...(from && { from }) };
      if (!more) choose({ ...one, rows: [n] });
      else if (!isIn) choose({ ...one, rows: [...chosen.rows, n] });
      else if (chosen.rows.length > 1) { const rows = chosen.rows.filter(one => one !== n), to = rows.includes(chosen.row) ? chosen.row : rows.at(-1), its = meanwhile(to); choose({ rows, row: to, steps: [its], step: its, last: 'row' }); }
    },
    deletePictures() {
      const { row, steps } = chosen, named = rowName(row), n = steps.length, first = Math.min(...steps) + 1, got = WOULD.deletePictures();
      if (!did(got, () => (got.went ? at(acts.selfIn(got.scene), 0, { last: 'row' }) : after(got)))) return;
      say(got.went ? 'deleted.thing' : n > 1 ? 'deleted.pictures' : 'deleted.picture', { name: named, n: n > 1 ? n : first });
    },
  };
  function pasteRows(piece) { did(acts.pasted(now(), chosen.row, chosen.step, piece), got => { const row = got.rows.at(-1), step = stepAt(got.scene.rows[row], acts.beginOf(rowNow(), chosen.step)); return { rows: got.rows, row, steps: [step], step, last: 'row' }; }); }
  function pasteSteps() {
    const { steps: piece } = clipboard;
    if (!piece) { say('nothingCopied'); return; }
    if (piece.rows) { pasteRows(piece); return; }
    const got = acts.pasted(now(), chosen.row, chosen.step, piece, design.id ?? null);
    if (did(got, () => after(got)) && got.note) say('pasted.place', { name: acts.isSelf(piece.from) ? design.name : piece.from.name });
  }

  // ---------- what can be done ----------
  const KNOWN = {
    undo: () => canUndo() || 'nothing.undo', movement: () => { const all = movements(); return all.some(({ can: one }) => one === true) || (all[0]?.can ?? 'no.movement'); }, redo: () => history.can().redo || 'nothing.redo', copy: () => true, paste: () => !!(clipboard.steps ?? clipboard.piece) || 'nothingCopied',
    draw: () => { const { no } = desk(); return !no || `no.${no}`; }, everything: () => now().rows.length > 1 || 'noThings', play: () => now().rows.some(({ steps }) => steps.length > 1) || 'one',
    sit: () => { const { no } = WOULD.sit(true); return !no || `no.${no}`; }, duplicate: () => { const { no } = chosen.last === 'row' && things_().length ? acts.pasted(now(), 0, 0, acts.copied(now(), { rows: things_() })) : WOULD.duplicate(); return !no || `no.${no}`; },
    delete: () => canOf(chosen.last === 'step' ? 'deletePictures' : 'deleteThings'), left: () => canOf('face', 'left'), right: () => canOf('face', 'right'), front: () => canOf('face', 'front'), hide: () => canOf('there', false),
  };
  function movements() { const view = selfView(); return readyIn(view).map(way => { const { no } = WOULD.movement(way); return { id: way, view, can: !no || `no.${no}` }; }); }
  function canOf(action, ...more) {
    if (KNOWN[action]) return KNOWN[action]();
    const { no } = WOULD[action](...more);
    return !no || `no.${no}`;
  }
  const cans = new WeakMap();                                  // what is chosen -> { about, of: action -> the answer }
  const can = action => {
    if (['undo', 'redo', 'paste'].includes(action)) return canOf(action);
    if (cans.get(chosen)?.about !== now()) cans.set(chosen, { about: now(), of: {} });
    return (cans.get(chosen).of[action] ??= canOf(action));
  };
  const ACTIONS = [...new Set([...Object.keys(KNOWN), ...Object.keys(WOULD)])].filter(one => one !== 'movement');

  // ---------- what comes out ----------
  const results = new WeakMap(), none = { out: null, ordinary: null, problem: null, empty: [], advice: null };
  function worked(about) {
    const scene = acts.plain(about), empty = about.rows.flatMap((row, n) => (acts.isSelf(row) ? ['front', 'side'].flatMap(view => (row[view]?.pictures ?? []).flatMap((one, pic) => (isEmpty(one) ? [{ row: n, pic, view }] : []))) : row.pictures.flatMap((one, pic) => (isEmpty(one) ? [{ row: n, pic }] : []))));
    const isStill = about.rows.length === 1 && about.rows[0].steps.length === 1 && Object.keys(about.rows[0].steps[0]).every(key => key === 'ms');
    if (empty.length || isStill) return { ...none, problem: empty.length ? 'empty' : 'still', empty };
    const file = JSON.parse(writeScene({ for: design.id ?? id, scene }));
    if (!sceneParts(file)) return { ...none, problem: 'wrong' };
    return { ...none, out: { for: file.for, scene }, ordinary: animationOf(scene, design), advice: about.rows.every(({ steps }) => steps.length === 1) ? { key: 'one' } : null };
  }

  // Which rows are there at a place, by what is really seen of them, a square around it as well.
  function rowsAt([x, y]) {
    const ms = acts.beginOf(rowNow(), chosen.step), order = { behind: 0, front: 2 };
    return now().rows.flatMap((row, n) => {
      const { step: i, gone, at: place, turn, size: large } = placeAt(row, ms), step = row.steps[i], self = acts.isSelf(row);
      if (gone) return [];
      const drawn = pictureOf(row, step), view = acts.viewIn(step), [left, right, up, down] = drawn ? [0, drawn.art[0].length, drawn.art.length, 0] : poses.boxOf(step);
      const of = drawn ? { w: right, h: up, under: self ? poses.how.under[view] : 0 } : { w: 0, h: 0, under: 0 }, how = { ...of, at: place, turn, size: large, by: step.by, self, mirrored: self && !!step.left && (view === 'side' || poses.how.faces === 'right') };
      const near = (c, r) => { const [a, b] = pointAt(c, r, how); return Math.abs(a - x) <= 1 && Math.abs(b - y) <= 1; };
      let isThere = false;
      for (let c = left; c < right && !isThere; c++) for (let r = down; r < up && !isThere; r++) isThere = (!drawn || drawn.art[up - 1 - r][c] !== '.') && near(c + 0.5, r + 0.5);
      return isThere ? [{ n, order: (order[step.plane] ?? 1) * MOST.rows + n }] : [];
    }).sort((a, b) => b.order - a.order).map(({ n }) => n);
  }
  function rows(about = trial() ?? now()) {
    const ms = acts.beginOf(about.rows[chosen.row], chosen.step);
    return about.rows.map((row, n) => ({ is: row.is, name: acts.isSelf(row) ? design.name : row.name, chosen: chosen.rows.includes(n),
      steps: row.steps.map((step, i) => ({ ms: step.ms, from: acts.beginOf(row, i), gone: !!step.gone, chosen: n === chosen.row && chosen.steps.includes(i), open: n === chosen.row && i === chosen.step, now: n !== chosen.row && i === stepAt(row, ms) })) }));
  }
  const inPaper = place => { const { free, no } = desk(); return no || hand.tool === 'move' ? place : place.map((v, axis) => v + free[axis]); }, outOf = squares => { const { free } = desk(); return squares.map(([c, r]) => [c - free[0], r - free[1]]); };
  const freed = got => (got?.squares && !desk().no ? { ...got, squares: outOf(got.squares) } : got);
  const boxed = box => { const { free, no } = desk(); return box && !no ? box.map((v, k) => v - free[k % 2]) : box; };

  return {
    ...work, id: opening.id, opening, now, trial, size, can, rows, movements,
    cans: () => Object.fromEntries(ACTIONS.map(action => [action, can(action)])),
    down(place, how) { const at_ = inPaper(place); return select.holds(at_, how?.copies) ? null : freed(hand.down(at_, how)); }, move: places_ => freed(work.move(places_.map(inPaper))), up() { if (!select.letsGo()) hand.up(); },
    press: square => work.press(inPaper(square)), pick: square => work.pick(inPaper(square)), colorAt: square => colorAt(inPaper(square)),
    mix(to, ...more) { if (to !== hand.state().color) picked = null; work.mix(to, ...more); },
    typing(text, row = null) { if (hand.open?.kind !== 'name' || naming !== row) hand.end(); naming = row; work.typing(text); },
    nudge, confirm: square => select.confirm(square && inPaper(square)), reach: square => select.reach(inPaper(square)), selected: () => boxed(select.selected()), empty: select.empty,
    copySquares(cuts) { const { piece: before } = clipboard; select.copy(cuts); if (clipboard.piece !== before) copiedHere = { cells: clipboard.piece.cells, follows: desk().sheet.follows ?? {} }; },
    at: rowsAt, result(about = now()) { if (!results.has(about)) results.set(about, worked(about)); return results.get(about); },
    round(about = now()) { const ms = roundOf(about); return { ms, times: about.times, most: Math.min(MOST.times, Math.floor(MOST.ms / ms)) }; },
    state: () => ({ ...hand.state(), ...(hand.state().message?.at === 'locked' && { message: { at: 'scene', key: `no.${desk().no ?? 'gone'}` } }), mirror: mirrored(), mirrors: mirrors(), ...chosen, rows: [...chosen.rows], steps: [...chosen.steps] }),
    caught: () => (hand.open?.kind === 'carry' ? hand.open.on ?? null : null),
    picture() {
      const tried = hand.open?.kind === 'color' ? trial() : null, its = desk(tried ?? now());
      if (its.no) return null;
      const art = tried ? gridArt(its) : select.shown().art;
      return { row: chosen.row, step: chosen.step, w: art[0].length, h: art.length, art, colors: its.tools.shades(tried ? its.sheet : sheetNow()), paper: its.free, own: its.own, loses: its.loses, held: freed(hand.held()) };
    },
  };
}
