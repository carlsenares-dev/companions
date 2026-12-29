// The parts of a player skin (maker/skin/read.js) as a companion: the body of the plan "player"
// (engine/plans.js), the same for every skin, in the skin's own pixels. The design has the body and
// nothing else; how it moves, fights and sleeps comes from the plan (applyPlan). What a person colored
// on single pixels of the parts lies over the body as its paint ("ink": engine/ink.js), and changes
// nothing in it. Pure: plain objects in and out.

import { lightness, mixHex } from '../../engine/color.js';
import { PLANS } from '../../engine/plans.js';
import { apart, common, fewerColors, mean } from '../shades.js';
import { bothEyes, eyesMirrored } from '../skin/read.js';

const { arms: ARMS, legs: LEGS, side: SIDE } = PLANS.player.body;
const COLORS = 48;            // the most colors kept, see fewerColors()

// Letters for the palette. Only accented ones: many moves read a plain letter of a palette (a leaf in
// "G", a tongue in "t"), and those would come out in whatever color a skin happens to have there. The
// ones from U+0240 on belong to the plan.
const LETTERS = Array.from({ length: 0x240 - 0xC0 }, (_, i) => String.fromCharCode(0xC0 + i)).filter(ch => /\p{L}/u.test(ch));

// ---------- squashed and stretched ----------
// The engine squashes, stretches and lays a body down by leaving out or doubling a row and a column
// at fixed places, which on a face are the mouth's row and often an eye's column. These drawings,
// one for each such size ("sized" in the design), leave the eyes and the mouth alone: a landing
// (9 wide, a row less, taken from the head's plainest rows) and lying in bed (another row less,
// from the body). Stretched, the engine doubles the row under the eyes, an open mouth in a jump and
// a yawn, which is right, unless an eye is in that row or in the column it leaves out.
// The letters decide which rows and columns those are. Gives for each size what makes the front's rows
// into that drawing's: the letters, and the paint on them just the same.
const DOUBLED = 6, LEFT_OUT = 3, rowsOf = (r, h) => Array.from({ length: h }, (_, i) => r + i);
function sizes(art, palette, both) {
  const eyes = both.flatMap(({ r, h }) => rowsOf(r, h)), eyeCol = c => both.some(eye => c >= eye.c && c < eye.c + eye.w);
  const unlike = (r, q) => mean([...art[r]].map((ch, c) => apart(palette[ch], palette[art[q][c]])));
  const plainest = (from, to, near) => {
    let best = { d: Infinity, r: from };
    for (let r = from; r <= to; r++) {
      if (eyes.includes(r)) continue;
      const d = Math.min(...[r - 1, r + 1].filter(q => q >= near && q <= to).map(q => unlike(r, q)));
      if (d < best.d) best = { d, r };
    }
    return best.r;
  };
  const without = (rows, r) => rows.filter((_, i) => i !== r), twice = (rows, r) => rows.flatMap((row, i) => (i === r ? [row, row] : [row]));
  const col = [4, 3, 0].find(c => !eyeCol(c)) ?? 4;                                       // (the middle, or else the edge)
  const wide = rows => rows.map(row => row.slice(0, col) + row[col] + row.slice(col)), thin = rows => rows.map(row => row.slice(0, col) + row.slice(col + 1));
  const ofHead = plainest(0, 7, 0), ofBody = plainest(8, art.length - 1, 8), low = rows => without(rows, ofHead), lying = rows => without(low(rows), ofBody - 1);
  const H = art.length, list = { [`9x${H - 1}`]: rows => wide(low(rows)), [`9x${H - 2}`]: rows => wide(lying(rows)) };
  if (eyes.includes(DOUBLED) || eyeCol(LEFT_OUT)) list[`7x${H + 1}`] = rows => thin(twice(rows, eyes.includes(DOUBLED) ? 7 : DOUBLED));
  return list;
}

// ---------- what a person colored ----------
// Both take its drawings before they have letters, as rows of cells (a cell: a pixel with what it's drawn as, and its
// paint; null: nothing): front, limbs, and what is around its head in `behind`; its right side, and its left one or null.
const HEAD = 8, mirrored = rows => rows.map(row => [...row].reverse());

// The paint as a grid beside each drawing that has some, by its key (engine/ink.js). sized: [size, what makes the front's
// rows into that drawing's]. copied: its left side is the right one's drawings, with the paint of the left (`other`).
function gridsOf({ front, behind, limbs, right, left }, sized, copied) {
  const grids = {}, paint = (rows, which = 'ink') => rows.map(row => row.map(q => q?.[which] ?? '.').join(''));
  const add = (key, grid) => { if (/[^.]/.test(grid.join(''))) grids[key] = grid; };
  const side = ({ rows, behind, arm, leg }, [ofBody, ofArm, ofLeg, ofBehind], which) => {
    add(ofBody, paint(rows, which)); add(ofArm, paint(arm, which)); add(ofLeg, paint(leg, which));
    behind.forEach(([, , cells], i) => add(`${ofBehind}.${i}`, paint(cells, which)));
  };
  add('front', paint(front));
  for (const [size, resized] of sized) add(`front@${size}`, resized(paint(front)));
  behind.forEach(([, , cells], i) => add(`behind.${i}`, paint(cells)));
  add('arm', paint(mirrored(limbs.armR))); add('armR', paint(limbs.armL)); add('leg.0', paint(limbs.legR)); add('leg.1', paint(limbs.legL));
  side(right, ['side', 'armSide', 'legSide', 'sideBehind']);
  if (left || copied) side(left ?? right, ['left', 'leftArm', 'leftLeg', 'leftBehind'], copied ? 'other' : 'ink');
  return grids;
}

// Every cell that is drawn, by the part of the figure it's on.
function placesOf({ front, behind, limbs, right, left }) {
  const sides = left ? [right, left] : [right], around = [behind, ...sides.map(side => side.behind)].flat().map(([, , cells]) => cells);
  return { head: [front.slice(0, HEAD), ...sides.map(side => side.rows.slice(0, HEAD)), ...around].flat(2), body: [front, ...sides.map(side => side.rows)].flatMap(rows => rows.slice(HEAD)).flat(),
    arm: [limbs.armR, limbs.armL, ...sides.map(side => side.arm)].flat(2), leg: [limbs.legR, limbs.legL, ...sides.map(side => side.leg)].flat(2) };
}

// ---------- the design ----------
// parts: what readSkin() gave. Returns { design, notes }: the design is { plan, body }, without an id and a
// name; the notes say what was found out and guessed:
//   eyes    "found", "unsure" (a person should look: see findEyes in read.js) or "none"
//   patch   where its left eye is on the face, { c, r, w, h }, or null; the right one is mirrored, or in `other`
//   arms    "wide" or "slim";  old: the file has the old layout
//   creature   it's one color all over, no clothes, so shared skins paint all of it
//   colors, kept   how many colors its pixels had, and how many are left
//
// What a person colored, if anything, as it's kept in the companion's source (engine/made-file.js):
//   painted   { front: { head, body, armR, armL, legR, legL }, right: { head, body, arm, leg }, left: the same }: a
//             grid of letters of `colors` over each part, as readSkin gives it. "." or missing: not painted
//   colors    { letter: "#rrggbb" }
//   follows   { letter: { part: "head", "body", "arm" or "leg", color } }: a color that goes along with one of the
//             figure's, that of the picture on that part, in the shared skins
// The paint goes with the pixel: wherever one of a part is drawn (in the ring round the head, as an eye side-on,
// mirrored, in a drawing for a size), its paint is. All else is worked out from the picture alone, so the body is the same
// with and without. Only when its left side is painted and the picture has none of its own, the right one is copied for it.
export function build({ arms, old, eyes, tone, ...parts }, { painted, colors = {}, follows = {} } = {}) {
  // Each pixel with its paint, a letter of `colors` or ".". One of the right side has two: `ink`, and `other` for its
  // place on the left side, which looks like the right one unless it's drawn by itself.
  const inkAt = (grid, r, c) => (Object.hasOwn(colors, grid?.[r]?.[c] ?? '') ? grid[r][c] : '.');
  const inked = (sides, grids = {}, others = {}) => Object.fromEntries(Object.entries(sides).map(([name, rows]) => [name,
    rows.map((row, r) => row.map((p, c) => ({ ...p, ink: inkAt(grids[name], r, c), other: inkAt(others[name], r, c) })))]));
  const face = painted?.front?.head, ofRight = { ...painted?.right, face }, ofLeft = { ...painted?.left, face: face?.map(row => [...row].reverse().join('')) };
  const seen = inked(parts.front, painted?.front), right = inked(parts.right, ofRight, ofLeft), left = inked(parts.left, ofLeft);
  const at = eyes.patch, both = at ? bothEyes(at) : [], cloth = common(seen.body.flat().map(p => p.color));
  const bare = apart(cloth, tone) < 0.06;                                                   // a creature, all one hide
  const isSkin = color => !bare && apart(color, tone) < 0.08 && apart(color, tone) < apart(color, cloth);

  // Every pixel gets a part (its head, its top: the body and the arms, or its legs) and a kind, and there's
  // a letter for each part, kind and color. The kinds: what the shared skins paint (clothes), what they leave
  // (the head and bare skin), and each eye pixel by itself. The parts: so that a person can color the jacket
  // and leave the trousers, also when both are the same black (engine/paint.js).
  const cells = [];
  const cell = (part, kind, { color, ink, other }) => { const q = { part, kind, color, ink, other }; cells.push(q); return q; };
  const head = p => cell('head', 'head', p), wear = (p, part) => cell(part, isSkin(p.color) ? 'head' : 'wear', p);
  const none = null, dressed = (rows, part = 'top') => rows.map(row => row.map(p => wear(p, part)));
  const front = [...seen.head.map(row => row.map(head)), ...dressed(seen.body)];
  const limbs = { armR: dressed(seen.armR), armL: dressed(seen.armL), legR: dressed(seen.legR, 'legs'), legL: dressed(seen.legL, 'legs') };

  // The eyes: each pixel its own letter, so they can shut (skin, with a darker line at the bottom)
  // and look to a side (white and iris change places).
  const shut = [], lookLeft = [], lookRight = [], marks = at ? [[at.c, at.r], [7 - at.c, at.r]] : [[1, 4], [6, 4]];   // (marks: where sunglasses go)
  // Behind goggles or a visor (what's between the eyes isn't skin) the glass stays, and its color shuts.
  const between = at && at.c + at.w <= 3 ? seen.head[at.r + at.h - 1][3].color : tone, lid = apart(between, tone) > 0.1 ? between : tone;
  const line = lightness(lid) > 0.35 ? mixHex(lid, 0.8) : mixHex(lid, 1.12);
  const eye = (q, low) => { q.kind = 'eye' + shut.length; shut.push([q, cell('head', 'lid', { color: low ? line : lid })]); };
  for (const { c, r: top, w, h } of both) {
    for (const r of rowsOf(top, h)) {
      const row = front[r].slice(c, c + w);
      row.forEach(q => eye(q, r === top + h - 1));
      if (w === 2 && apart(row[0].color, row[1].color) > 0.1) {
        const iris = lightness(row[0].color) < lightness(row[1].color) ? 0 : 1;
        (iris ? lookLeft : lookRight).push([row[0], row[1]], [row[1], row[0]]);
      }
    }
  }
  // What stands out: the second layer of the head (a hood, a cap, hair, an antenna) is a bigger box
  // around it in the game; here, one more pixel around the drawing, behind it.
  const around = rows => {
    const list = [], edge = (c, r, cells) => { if (cells.flat().some(Boolean)) list.push([c, r, cells]); };
    edge(0, -1, [rows[0].map(p => (p.over ? head(p) : none))]);
    for (const c of [0, 7]) edge(c ? 8 : -1, 0, rows.map(row => [row[c].over ? head(row[c]) : none]));
    return list;
  };
  const behind = around(seen.head);
  // Side-on: the head and body with the arm and leg on that side, all facing right. Its left side is
  // only drawn when it isn't its right side mirrored (a glove, a bag, a patch over one eye, another eye). at: the eye on that side.
  const sideOn = (part, at) => {
    const rows = [...part.head.map(row => row.map(head)), ...dressed(part.body).map(row => [none, none, ...row, none, none])];
    const behind = around(part.head);
    // The file has no eye there: eyes are on the front. Where the side of the face shows skin, one pixel
    // of the eye goes there; where it doesn't (a hood), the face looks out of it: two columns of the
    // front take the place of the side's.
    if (at) {
      const eyeRows = rowsOf(at.r, at.h), low = at.r + at.h - 1;
      if (eyeRows.every(r => apart(part.head[r][6].color, tone) < 0.15)) {
        for (const r of eyeRows) {
          // (On a copied left side it's the other eye, with the paint of that one's own darkest pixel.)
          const iris = row => row.slice(at.c, at.c + at.w).reduce((a, b) => (lightness(b.color) < lightness(a.color) ? b : a));
          eye((rows[r][6] = head({ ...iris(part.face[r]), other: iris([...part.face[r]].reverse()).ink })), r === low);
        }
      } else {
        for (let r = 0; r < 8; r++) for (const c of [6, 7]) {
          const q = (rows[r][c] = head(part.face[r][c - 5]));
          if (eyeRows.includes(r) && c - 5 >= at.c && c - 5 < at.c + at.w) eye(q, r === low);
        }
        const hood = behind.findIndex(([c]) => c === 8);
        if (hood >= 0) behind.splice(hood, 1);
      }
    }
    return { rows, behind, arm: dressed(part.arm), leg: dressed(part.leg, 'legs') };
  };
  const unlike = ['head', 'body', 'arm', 'leg'].flatMap(k => right[k].flatMap((row, r) => row.map((p, c) => apart(p.color, left[k][r][c].color))));
  const onRight = sideOn(right, both[0]), onLeft = at?.other || mean(unlike) > 0.02 || Math.max(...unlike) > 0.15 ? sideOn(left, at && eyesMirrored(at)[0]) : null;

  // Fewer colors, then letters.
  const counts = new Map();
  for (const q of cells) counts.set(q.color, (counts.get(q.color) || 0) + 1);
  const to = fewerColors(counts, COLORS), byKey = new Map(), palette = {}, kinds = {};
  const letter = q => {
    if (!q) return '.';
    const color = to.get(q.color), key = q.part + q.kind + color;
    if (!byKey.has(key)) { const ch = LETTERS[byKey.size]; byKey.set(key, ch); palette[ch] = color; kinds[ch] = q.kind; }
    return byKey.get(key);
  };
  const art = rows => rows.map(row => row.map(letter).join(''));
  const map = pairs => Object.fromEntries(pairs.map(([a, b]) => [letter(a), letter(b)]));
  const draw = list => list.map(([c, r, rows]) => [c, r, art(rows)]);
  const main = rows => to.get(common(rows.flat().map(p => p.color)));
  // How much of an arm clothes cover: down to its bare skin, but a hand always shows.
  const wrist = seen.armR.findIndex((_, r) => seen.armR.slice(r).every(row => row.every(p => isSkin(p.color))));
  const sleeve = wrist > 0 ? wrist : wrist < 0 ? ARMS.length - 1 : ARMS.length - 2;

  const body = { kind: 'art', art: art(front), palette, main: '', eyes: { style: 'none', at: marks } };
  if (at) Object.assign(body.eyes, { closed: map(shut) }, lookLeft.length || lookRight.length ? { gaze: { left: map(lookLeft), right: map(lookRight) } } : {});
  // (An arm's "art" is drawn mirrored on the left, where its right arm is.)
  body.arms = { ...structuredClone(ARMS), sleeve, color: main(seen.armR), hand: to.get(seen.armR.at(-1)[0].color),
    art: art(mirrored(limbs.armR)), artR: art(limbs.armL), sideArt: art(onRight.arm) };
  body.legs = { ...structuredClone(LEGS), color: main(seen.legR), foot: to.get(seen.legR.at(-1)[1].color),
    art: [art(limbs.legR), art(limbs.legL)], sideArt: art(onRight.leg) };
  // (Side-on the eye is a column in from the front of the face, see sideOn(): where sunglasses go there.)
  body.side = { art: art(onRight.rows), eyes: [[6, marks[0][1]]], ...structuredClone(SIDE) };
  if (behind.length) body.behind = draw(behind);
  if (onRight.behind.length) body.side.behind = draw(onRight.behind);
  if (onLeft) body.side.left = { art: art(onLeft.rows), ...(onLeft.behind.length && { behind: draw(onLeft.behind) }), arm: art(onLeft.arm), leg: art(onLeft.leg) };
  body.main = letter(wear({ color: cloth }, 'top'));
  body.gap = 0.01;                                                                          // shaded by hand: keep the shading fine
  if (!bare) body.paint = [...Object.keys(palette).filter(ch => kinds[ch] === 'wear'), 'arms', 'legs'];
  else if (at) body.keep = Object.keys(palette).filter(ch => /^(eye|lid)/.test(kinds[ch]));
  const sized = Object.entries(sizes(body.art, palette, both));
  body.sized = Object.fromEntries(sized.map(([size, resized]) => [size, { art: resized(body.art) }]));

  const drawn = { front, behind, limbs, right: onRight, left: onLeft }, copied = !onLeft && !!painted?.left, drawings = gridsOf(drawn, sized, copied);
  const used = new Set(Object.values(drawings).flat().join(''));
  if (used.size) {
    if (copied) body.side.left = structuredClone({ art: body.side.art, ...(body.side.behind && { behind: body.side.behind }), arm: body.arms.sideArt, leg: body.legs.sideArt });
    // The letter a color of the picture has on a part: that of its clothes before that of its skin, and none of an eye.
    const places = placesOf(drawn), letterOf = ({ part, color }) => {
      const hex = color.toUpperCase(), kept = to.get(hex) ?? hex;                            // (one of the picture's, or one of those left of them)
      const there = places[part].filter(q => q && !q.kind.startsWith('eye') && to.get(q.color) === kept);
      return there.length ? letter(there.find(q => q.kind === 'wear') ?? there[0]) : null;
    };
    const inks = Object.keys(colors).filter(ch => used.has(ch)), followed = inks.filter(ch => Object.hasOwn(follows, ch)).map(ch => [ch, letterOf(follows[ch])]);
    body.ink = { colors: Object.fromEntries(inks.map(ch => [ch, colors[ch]])), drawings, follows: Object.fromEntries(followed.filter(([, letter]) => letter)) };
  }

  return { design: { plan: 'player', body },
    notes: { eyes: eyes.sure, patch: at, arms, old, creature: bare, colors: counts.size, kept: new Set(to.values()).size } };
}
