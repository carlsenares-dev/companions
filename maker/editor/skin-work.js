// The work of a skin's editor (skin-editor.js), without a page: the companion somebody colors, which side or pose of it is on
// the grid, what is in the hand (hand.js), and every action. What a stroke makes of the skin is ../coloring.js's to say. Here is
// what a person does on the grid, in the words of that.
//
//   const work = createSkinWork({ design, skin, from, id, name }, { kept, changed, release })
//
// design, skin, from: as in coloring.js. id: for a new skin. name: what the person called it, "" as long as they didn't.
// kept(about), changed(what), release(): there is a new step, something else is to be shown, the grid's pointer is to be let go.
//
// about: one state of it, { name, worn, drawings, skin, problem }, the same object as long as nothing is different. A stroke
// only says which squares have which color now: what it makes of all the other pictures takes longer (worn, drawings, skin and
// problem are missing until then), and whoever needs it calls workedOut(now()). skin: for the file, null with a problem:
// "unchanged" or "colors", see result() in coloring.js.
//
// On the grid (place) is the companion from one side, "front", "side" or "left", or one picture of one of its other poses
// (poses.js), by the keys of figure.js. Each of a person's steps is one for Undo, however many the coloring makes of it, and
// remembers where it was made: Undo shows that place again.
//
// What a press with a tool means, for the square it begins on:
//   "part"            all of the thing it belongs to (thingAt in figure.js)
//   a pencil, fill    the square itself. A limb in one color and an eye have no squares of their own: they're colored whole
//   "eraser"          its own color again: what is painted there; where nothing is, all of the thing, if a color was chosen for it
//   "picker"          that color goes into the hand
// Where there is nothing, or something in its hand that only "part" can color, a stroke leaves nothing.
import { limbColors } from '../../engine/arms.js';
import { asDrawing, isBlockDrawing } from '../../engine/block.js';
import { cleanName, isMadeId, newMadeId } from '../../engine/made-file.js';
import { openColoring } from '../coloring.js';
import { colorWord } from './colors.js';
import { colorThings, createFigures, inkOf, thingAt } from './figure.js';
import { createHand } from './hand.js';
import { posesOf, statesOf } from './poses.js';
import { mirrorColumn, tipAt } from './tools.js';

const VIEWS = ['front', 'side', 'left'], UNNAMED = 'My skin';
const BESIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const alike = (a, b) => a?.toLowerCase() === b?.toLowerCase();

export function createSkinWork({ design: ours, skin, from, id = newMadeId(), name = '' }, { kept, changed, release }) {
  // (Of a block, Clawd's body, it's the drawing that is on the grid: engine/block.js.)
  const design = asDrawing(ours), mine = skin?.id ?? id, coloring = openColoring(design, { skin, from, id: mine, name: name || UNNAMED }), figures = createFigures(design, mine);
  const all = posesOf(design, coloring.drawings()), first = coloring.worn(), things = colorThings(design, first, mine);
  const views = VIEWS.filter(view => (view === 'front' || coloring.drawings().some(({ key }) => key === view)) && figures.at(view, first));
  let view = 'front', open = null, mirror = true;              // open: the other pose on the grid, { id, i }: which of its pictures
  let fresh = null;                                            // the id of the new skin, when this can't be the kept one any more

  // ---------- the steps ----------
  const stateOf = (called, quick = null) => ({ name: called, quick, seen: new Map() });
  let steps = [{ about: stateOf(cleanName(skin?.name ?? name)), count: 0, where: null }], at = 0;
  const now = () => steps[at].about;
  // (Only the newest can be: the coloring is there.)
  function workedOut(about = now()) {
    if (about.worn || about !== now()) return about;
    const result = coloring.result(), problem = result.problem ?? null;
    if (result.fresh) fresh ??= newMadeId();
    return Object.assign(about, { worn: coloring.worn(), drawings: coloring.drawings(), problem, skin: problem ? null : result.fresh ? { ...result, id: fresh } : result, quick: null });
  }
  // count: how many steps of the coloring it was. where: the place it was made at, if it was on the grid.
  function keep(count, { called = now().name, quick = null, where = { view, open } } = {}) {
    if (!count && called === now().name) return;
    steps = [...steps.slice(0, at + 1), { about: stateOf(called, quick), count, where }]; at++;
    kept(now());
  }
  const canGo = by => (by < 0 ? at > 0 && (!steps[at].count || coloring.can().undo) : at < steps.length - 1);
  function go(by) {
    if (!canGo(by)) return;
    const { count, where } = steps[by < 0 ? at : at + 1];
    for (let i = 0; i < count; i++) coloring[by < 0 ? 'undo' : 'redo']();
    at += by;
    if (where) ({ view, open } = where);
    kept(now());
  }

  // ---------- what is on the grid ----------
  const entry = () => all.find(one => one.id === open?.id) ?? null, place = () => entry()?.poses[open.i] ?? view;
  const figure = (where = place()) => figures.at(where, first);
  const indexAt = ([c, r]) => { const { w, h, index } = figure(); return c >= 0 && r >= 0 && c < w && r < h ? index.get(r * w + c) : undefined; };
  // The color of each square, by its number.
  function colorsOf(about = now(), where = place()) {
    if (!about.worn && about.quick?.where === where) return about.quick.colors;
    const { seen } = about, { worn } = workedOut(about);
    if (!seen.has(where)) seen.set(where, figures.colors(where, worn));
    return seen.get(where);
  }
  // The same without anything that is painted: what the eraser leaves.
  function bareColors() {
    const about = workedOut(now()), where = place(), key = `bare ${where}`, { ink, ...bare } = about.worn;
    if (!about.seen.has(key)) about.seen.set(key, figures.colors(where, bare));
    return about.seen.get(key);
  }
  // (A square of a limb's drawing can be there twice: both arms are one.)
  function sameSquares(indexes) {
    const { squares } = figure(), of = ({ key, col, row }) => `${key} ${col} ${row}`, has = new Set(indexes.map(i => of(squares[i])));
    return squares.flatMap((square, i) => (square.key && has.has(of(square)) ? [i] : []));
  }
  const isOwn = i => i !== undefined && !!figure().squares[i].key;   // it can be painted by itself
  const paintedAt = i => inkOf(figure().squares[i], workedOut(now()).worn);

  // What a press on that square would color as a whole, { letters, part, squares, paint } as in figure.js, or null.
  function aimAt(square, tool = hand.tool) {
    const i = square && indexAt(square);
    if (i === undefined || i === null) return null;
    const { squares } = figure(), { part, key } = squares[i];
    if (tool === 'part' || (tool === 'eraser' && !part && !key)) return thingAt(figure(), i, { things, skin: workedOut(now()).worn });
    return tool === 'picker' || !part ? null : { letters: [part], part, paint: false, squares: squares.flatMap((one, n) => (one.part === part ? [n] : [])) };
  }

  // Whether somebody chose a color for that letter or part. (What a skin says of a block's arms and legs can be just the color they
  // have anyway: engine/own-skin.js.)
  const limbs = isBlockDrawing(design.body) ? limbColors(design.body) : {};
  const isChosen = ({ colors, eyes }, letter) => !!eyes?.[letter] || (!!colors?.[letter] && !alike(colors[letter], limbs[letter]));

  // What is seen to be meant by it before the press. (The eraser takes a whole thing back where nothing is painted.)
  function meantAt(square) {
    const i = square && indexAt(square), { worn } = now();
    if (i === undefined || i === null || !worn) return null;
    if (hand.tool !== 'eraser' || !isOwn(i) || paintedAt(i)) return aimAt(square);
    const thing = aimAt(square, 'part');
    return thing.letters.some(letter => isChosen(worn, letter)) ? thing : null;
  }

  // ---------- what a step does ----------
  function paintAt(indexes, color) {
    const by = new Map();
    for (const i of indexes) { const { key, col, row } = figure().squares[i]; by.set(key, [...(by.get(key) ?? []), [col, row]]); }
    let count = 0;
    for (const [key, squares] of by) count += coloring.paint(key, squares, color);
    return count;
  }
  // Paints them and shows it at once. (What becomes of the rest is worked out when the hand rests.)
  function paintNow(indexes, color) {
    const colors = [...colorsOf()], own = color === null ? bareColors() : null;
    for (const i of sameSquares(indexes)) colors[i] = color ?? own[i];
    keep(paintAt(indexes, color), { quick: { where: place(), colors } });
  }
  function paint(squares, color) {
    const hit = squares.map(indexAt).filter(isOwn);
    if (color !== null) { if (hit.length) paintNow(hit, color); return; }
    const painted = hit.filter(paintedAt);
    if (painted.length) paintNow(painted, null);
    else if (pressed) { const thing = aimAt(pressed, 'part'); if (thing?.letters) keep(coloring.choose(thing.letters, null)); }
  }
  function fill(square, color) {
    const colors = colorsOf(), { w } = figure(), area = new Set();
    for (const start of mirrored() ? [square, [mirrorColumn(square[0], w), square[1]]] : [square]) {
      const i = indexAt(start), found = new Set(isOwn(i) ? [i] : []);
      for (const one of found) for (const [dc, dr] of BESIDE) {
        const { c, r } = figure().squares[one], next = indexAt([c + dc, r + dr]);
        if (isOwn(next) && colors[next] === colors[i]) found.add(next);
      }
      for (const one of found) area.add(one);
    }
    if (area.size) paintNow([...area], color);
  }
  function colorAll({ letters, squares, paint: isPaint }, color) {
    const count = isPaint ? paintAt(squares, color) : coloring.choose(letters, color);
    if (count && color) hand.uses(color);
    keep(Number(count));
  }
  // Everything that has that color gets the other one: letters that are seen in it, and squares painted with it.
  function lettersIn(color) {
    const { worn } = workedOut(now()), letters = new Set();
    for (const where of new Set([...views, place()])) {
      const colors = colorsOf(now(), where);
      figure(where).squares.forEach((one, i) => { if (alike(colors[i], color) && !inkOf(one, worn) && (one.part ?? one.letter)) letters.add(one.part ?? one.letter); });
    }
    return [...letters];
  }
  function recolor({ was, to }) {
    const { worn, drawings } = workedOut(now()), inks = Object.entries(worn.ink?.colors ?? {}).filter(([, color]) => alike(color, was)).map(([ch]) => ch);
    let count = 0;
    for (const letter of lettersIn(was)) count += coloring.choose([letter], to);
    for (const { key, ink, state } of inks.length ? drawings : []) if (ink && state === 'painted') count += coloring.paint(key, ink.flatMap((row, r) => [...row].flatMap((ch, c) => (inks.includes(ch) ? [[c, r]] : []))), to);
    keep(count);
  }
  // What is seen while a color is changed, or null: like now(), but nothing of it is kept.
  function trial() {
    const open = hand?.open;
    if (open?.kind !== 'color' || !open.letter || !hand.isAnother(open)) return null;
    if (!open.trial) {
      const { worn, drawings } = workedOut(now()), swap = colors => Object.fromEntries(Object.entries(colors ?? {}).map(([one, color]) => [one, alike(color, open.was) ? open.to : color]));
      const colors = swap(worn.colors), eyes = swap(worn.eyes);
      for (const letter of open.letters ??= lettersIn(open.was)) if (['white', 'iris', 'lid'].includes(letter)) eyes[letter] = open.to; else colors[letter] = open.to;
      open.trial = { ...stateOf(now().name), worn: { ...worn, colors, ...(Object.keys(eyes).length && { eyes }), ...(worn.ink && { ink: { ...worn.ink, colors: swap(worn.ink.colors) } }) }, drawings, skin: null, problem: null };
    }
    return open.trial;
  }

  // ---------- its colors ----------
  // Those of the companion as it looks now, on all sides and on what is on the grid. Each keeps its place in the row. At the
  // start the colors of a thing lie beside one another, those of the largest thing first, and one that is new comes to the front.
  let order = null;
  function ownColors() {
    const about = trial() ?? now(), isQuick = !about.worn && about.quick, seen = new Set(isQuick ? [...(ownOf ?? []), ...about.quick.colors] : [...new Set([...views, place()])].flatMap(where => colorsOf(about, where)));
    if (!order) {
      const sizes = new Map(), of = new Map();
      for (const where of views) figure(where).squares.forEach((one, i) => {
        const color = colorsOf(about, where)[i], thing = things.get(one.letter)?.[0] ?? one.part ?? one.letter ?? '';
        sizes.set(thing, (sizes.get(thing) ?? 0) + 1);
        const [, n] = of.get(color) ?? [thing, 0]; of.set(color, [thing, n + 1]);
      });
      order = [...of].sort(([, [a, n]], [, [b, m]]) => sizes.get(b) - sizes.get(a) || (a < b ? -1 : a > b ? 1 : m - n)).map(([color]) => color);
    }
    const isNew = [...seen].filter(color => !order.includes(color));
    if (hand?.open?.kind === 'color' && isNew.length) return order.map(color => (alike(color, hand.open.was) ? hand.open.to : color)).filter((color, i, list) => seen.has(color) && list.indexOf(color) === i);   // (while it's mixed it stays where it was)
    order = [...isNew, ...order];
    ownOf = order.filter(color => seen.has(color));
    return ownOf;
  }
  let ownOf = null;

  // ---------- the hand ----------
  // paints: the last one used comes first, for after a color was picked up.
  const paints = ['part', 'pencil', 'fill'], mirrored = () => mirror && !!figure()?.axis;
  let pressed = null;                                          // the square a stroke began on
  // A strong color is in the hand from the start, another one than most of the companion has. (White, gray and black don't count:
  // Santa is red, however much beard there is.)
  const counted = new Map();
  for (const color of colorsOf(now(), 'front')) counted.set(color, (counted.get(color) ?? 0) + 1);
  const byNumber = [...counted].sort(([, a], [, b]) => b - a), [RED, BLUE] = ['#e5484d', '#3db4f5'];
  const most = byNumber.map(([color]) => colorWord(color).word).find(word => !['white', 'gray', 'black'].includes(word));
  const hand = createHand({
    tool: 'part', paints, color: most === 'red' ? BLUE : RED, size: () => { const { w, h } = figure(); return [w, h]; }, mirrored,
    colorAt: square => { const i = indexAt(square); return i === undefined ? null : colorsOf()[i]; }, own: () => ownColors().map(color => [color, color]),
    paint, fill, recolor, canUndo: () => canGo(-1) || trial() !== null,
    rename(text) { const called = cleanName(text); if (called && called !== now().name) keep(Number(coloring.rename(called)), { called, where: null }); },
    takes(spot) {
      const { tool } = hand, square = tipAt(spot), i = indexAt(square), one = i === undefined ? null : figure().squares[i], aim = aimAt(square);
      pressed = square;
      if (tool === 'part' || aim) { hand.begin({ kind: 'part', aim, square, tool }); return true; }
      if (tool === 'picker' || !one || one.key) return false;
      hand.say({ at: 'top', key: 'skin.onlyPart' });
      return true;
    },
    goes: { part(held, spot) {
      const square = tipAt(spot);
      if (held.tool !== 'part' || String(square) === String(held.square)) return;
      Object.assign(held, { square, aim: aimAt(square) });
      changed('picture');
    } },
    ends: { part({ aim, tool }) { if (aim) colorAll(aim, tool === 'eraser' ? null : hand.state().color); } },
  }, { changed, release });

  // The squares of a stroke that are the companion's, in the color they will have: [{ squares, color }]. Beside it there is nothing to color.
  function shownOf(stroke) {
    if (!stroke) return [];
    const hit = sameSquares(stroke.squares.map(indexAt).filter(i => isOwn(i) && (stroke.color !== null || paintedAt(i)))), { squares } = figure(), by = new Map();
    for (const i of hit) { const color = stroke.color ?? bareColors()[i]; by.set(color, [...(by.get(color) ?? []), [squares[i].c, squares[i].r]]); }
    return [...by].map(([color, list]) => ({ squares: list, color }));
  }
  // (The screen shows a stroke in one color. What the eraser leaves has many: that is drawn with the rest.)
  function given(stroke) {
    if (!stroke) return null;
    const shown = shownOf(stroke);
    if (stroke.color === null) { if (shown.length) changed('picture'); return null; }
    return shown[0] ?? null;
  }

  // ---------- the other poses ----------
  const isOn = keys => workedOut(now()).drawings.filter(({ key }) => keys.includes(key));
  const keysOn = side => [...new Set(figure(side).squares.map(({ key }) => key).filter(Boolean))], keysHere = () => entry()?.keys ?? keysOn(view);
  function each(keys, does) { let count = 0; for (const key of keys) count += does(key); return count; }
  const bring = keys => each(keys, key => (coloring.drawings().find(one => one.key === key)?.state === 'unsure' ? coloring.colorToo(key) : 0));
  // How a side is, or the pose on the grid: "unsure", "plain" or "colored" (statesOf in poses.js).
  function stateIn(side) {
    if (!side) return statesOf([entry()], workedOut(now()).drawings)[0].state;
    const states = isOn(keysOn(side)).map(({ state }) => state);
    return states.includes('unsure') ? 'unsure' : isOn([side])[0]?.state === 'plain' ? 'plain' : 'colored';
  }

  const work = hand.work({
    ...hand.does,
    tool(next) { hand.does.tool(next); if (paints.includes(next)) paints.sort((a, b) => (b === next) - (a === next)); },
    undo() { go(-1); }, redo() { go(1); }, mirror() { mirror = !mirror; },
    look(next) { if (views.includes(next)) { view = next; open = null; } },
    // Another pose on the grid, by its id, and its next or previous picture. Back: the side that was there before.
    pose(one) { if (all.some(({ id: other }) => other === one)) open = { id: one, i: 0 }; },
    turn(by) { const n = entry()?.poses.length; if (n) open = { ...open, i: (open.i + by + n) % n }; },
    back() { open = null; },
    plain(on) { if (entry() && !entry().stands) keep(each(entry().keys, key => coloring.setPlain(key, on))); },
    // The paint that was found for one in plain colors, though too little of it was: for what is on the grid, or for a pose.
    bring(one) { const its = one ? all.find(({ id: other }) => other === one) : null; keep(bring(its?.keys ?? keysHere()), its ? { where: null } : {}); },
    // What was said is read.
    no() {},
  });

  return {
    ...work, id: mine, views, poses: all, now, trial, workedOut,
    down: (...press) => given(work.down(...press)), move: places => given(work.move(places)),
    can: () => ({ undo: canGo(-1) || trial() !== null, redo: canGo(1) }),
    state: () => ({ ...hand.state(), mirror, view, pose: entry(), picture: open?.i ?? 0 }),
    // What the grid shows: { key, w, h, axis, colors, held }. colors: rows of colors, null where there is nothing. held: a stroke
    // that isn't kept yet, [{ squares, color }].
    picture() {
      const { w, h, squares, axis } = figure(), colors = colorsOf(trial() ?? now()), rows = Array.from({ length: h }, () => Array(w).fill(null));
      squares.forEach(({ c, r }, i) => { rows[r][c] = colors[i]; });
      return { key: place(), w, h, axis, colors: rows, held: shownOf(hand.held()) };
    },
    // The squares that a press on this one would color as a whole, or null. While one is held it's what letting go would color.
    aim(square) { const held = work.open('part'), aim = held ? held.aim : hand.open ? null : meantAt(square); return aim ? aim.squares.map(i => { const { c, r } = figure().squares[i]; return [c, r]; }) : null; },
    colorAt: square => { const i = indexAt(square); return i === undefined ? null : colorsOf()[i]; },
    // A picture of it from any side or in any pose, in the colors of that state: { figure, colors }, or null.
    seen: (about, where) => (figures.at(where, first) ? { figure: figures.at(where, first), colors: colorsOf(about, where) } : null),
    // How the one on the grid is, and which sides have too little of the paint. hasPixels: there's paint on the open pose, not only colors of its parts.
    hasPixels: () => !!entry() && isOn(entry().keys).some(({ ink }) => ink?.some(row => /[^.]/.test(row))),
    here: () => stateIn(entry() ? null : view), unsureSides: () => views.filter(side => stateIn(side) === 'unsure'), states: () => statesOf(all, workedOut(now()).drawings),
    // What there is to say about how it was opened: moving, lost (drawings, by their keys) and another as in coloring.js.
    moving: coloring.moving, lost: coloring.lost, another: coloring.another,
    // The companion with this skin on, for the preview: its own skins and this one.
    dressed: about => ({ ...ours, skins: { ...Object.fromEntries(Object.entries(design.skins ?? {}).filter(([key]) => !isMadeId(key))), [mine]: about.worn } }),
  };
}
