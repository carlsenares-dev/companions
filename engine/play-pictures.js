// The pictures of the animations a person drew for a companion ("plays" in its design): which of them play now, which
// picture shows when, and how much room they take. Only questions about a design, nothing moves here: plays.js plays them.
//
//   "plays": [{ "id", "label", "as", "view", "steps": [[look, ms], ...], ... }]
//
//   as      when it plays: "walk", "fly", "sleep", "attack" (a bug turns up), "idle" (now and then), "dance",
//           "fight" (one of its attacks in a duel) ... (play-moments.js has all of them)
//   view    "front" or "side" (mirrored when it goes left)
//   steps   its pictures, looks of that view ("variants"), and how long each shows. Each is the whole figure, limbs too
//   back    true: after the last picture it goes backwards to the first (1 2 3 2), and that is one round
//   stride  walk: how many of its own squares it moves in one round
//   times   idle: how many rounds
//   hit     attack, fight: the number of the picture that hits the bug or the other one, from 0
//   notIn   the skins it rests in, by their keys
//
// One with things in it (scenes.js) is among them, too: it has no pictures of these (steps: []) but "scene", as its file has it, and
// "ms", how long one round of that is. Its id is that of its file with another beginning (sceneId).

import { atRest } from './at-rest.js';
import { asDrawing } from './block.js';
import { leftOut } from './opened.js';
import { isSwitched } from './play-moments.js';
import { bringPictures } from './plays-here.js';
import { headOf, shapesOf } from './rig.js';
export { LIMB_LETTERS, PICTURE_LETTERS, isPicture } from './plays-here.js';

// ---------- which ones play ----------
const looksOf = (design, { view }) => { const { body } = asDrawing(design); return (view === 'side' ? body.side?.variants : body.variants) || {}; };
// A skin that a person made of another one counts as that one too ("from").
const rests = ({ look, design }, { notIn }) => !!notIn && [look.key, design.skins?.[look.key]?.from].some(key => notIn.includes(key));

// Whether this one goes with the companion as it is now: it's in its design, doesn't rest in the skin it wears, and that
// skin has its pictures (one with drawings of its own can lack them).
export function goesWith(me, play) {
  if (!me.design.plays?.includes(play) || rests(me, play)) return false;
  const looks = looksOf(me.look.design || me.design, play);
  return play.steps.every(([look]) => looks[look]?.art);
}
// Whether "Less flashing" leaves it out now, as one from a file that somebody opened.
export const isLeftOut = (design, play) => leftOut(play.id) || leftOut(playName(design, play));
// Whether it plays, then. Asked again while it plays, since each of these can change meanwhile.
export const plays = (me, play) => goesWith(me, play) && !isLeftOut(me.design, play);
// (All that go with it: how much room it can need is the same whether they play now or not.)
export const playsOf = me => (me.design.plays || []).filter(play => goesWith(me, play));

// The one that plays instead of what it does by itself, or null.
export const playNow = (me, as) => me.design.plays?.find(play => play.as === as && plays(me, play)) ?? null;

// The name of a switched animation among its moves and for its switch (isPlayName in plays-here.js).
export const playName = (design, { id }) => `${design.id}.${id}`;
// The id of one with things in it, by that of its file. So its name is never that of another animation, whatever ids their files have.
export const sceneId = id => `scene-${id}`;
export const playOf = (me, name) => me.design.plays?.find(play => isSwitched(play.as) && playName(me.design, play) === name && plays(me, play)) ?? null;

// ---------- which picture shows ----------
// The numbers of the pictures of one round, one after the other.
export const roundOf = ({ steps, back }) => { const there = steps.map((_, i) => i); return back ? [...there, ...there.slice(1, -1).reverse()] : there; };
export const roundMs = play => play.ms ?? roundOf(play).reduce((ms, i) => ms + play.steps[i][1], 0);
// The number of the picture that shows `ms` after it began; it repeats.
export function pictureAt(play, ms) {
  let left = ms % roundMs(play);
  for (const i of roundOf(play)) if ((left -= play.steps[i][1]) < 0) return i;
  return 0;
}
// How long it is from then until the next picture comes, ms.
export function untilNext(play, ms) {
  let left = ms % roundMs(play);
  for (const i of roundOf(play)) if ((left -= play.steps[i][1]) < 0) return -left;
  return 0;
}
// How long after it began picture `i` shows for the first time.
export const startOf = ({ steps }, i) => steps.slice(0, i).reduce((ms, step) => ms + step[1], 0);

// ---------- how big they are ----------
// How high the lowest row of a picture of that view is above the ground: as high as the lowest square of the companion at
// rest, so its body stays where it is when an animation begins. Its feet and legs are in the picture: one that stands,
// stands on that row (0), and one that floats, or has no legs in that view, has it further up. Below 0 for one that reaches
// under the ground at rest (a spider's claws from the side, a long arm): just as far, and no picture of it any further.
export const heightUnder = (design, view) => -1 - lowestOf(design, view).row;
// How many rows that square lies below the last row of the main drawing.
export const belowDrawing = (design, view) => lowestOf(design, view).below;
const lowest = new WeakMap();                                  // design -> view -> the lowest square at rest: { row, below }
function lowestOf(design, view) {
  if (!lowest.has(design)) lowest.set(design, {});
  const known = lowest.get(design);
  if (!known[view]) { const rest = atRest(design, view); known[view] = rest ? { row: rest.lowest, below: rest.lowest - rest.rig.bottom } : { row: -1, below: 0 }; }
  return known[view];
}
// The shape of its body in that picture: the picture's own size, so nothing of it is squeezed.
export function shapeIn(design, play, i) {
  const { art } = looksOf(design, play)[play.steps[i][0]];
  return { bw: art[0].length, bh: art.length, leg: heightUnder(design, play.view) };
}

// How far what is drawn in its pictures goes, in squares from the middle of its feet: to the left and right as they are
// drawn (from the side: to the right is ahead), and up.
export function edgesOf(play, design) {
  const edges = { left: 0, right: 0, up: 0 }, looks = looksOf(design, play), under = heightUnder(design, play.view);
  for (const [look] of play.steps) {
    const { art } = looks[look], middle = Math.floor(art[0].length / 2);         // (as placeOf in rig.js puts it)
    art.forEach((row, r) => {
      const first = row.search(/[^. ]/);
      if (first < 0) return;
      edges.left = Math.max(edges.left, middle - first);
      edges.right = Math.max(edges.right, row.search(/[. ]*$/) - middle);
      edges.up = Math.max(edges.up, art.length - r + under);
    });
  }
  return edges;
}

// The square of picture `i` that goes furthest to a side, as it is drawn: { out: how far from the middle of its feet, up: how
// high the middle of it is above the ground }.
export function tipOf(play, design, i, right) {
  const { art } = looksOf(design, play)[play.steps[i][0]], middle = Math.floor(art[0].length / 2), under = heightUnder(design, play.view), tip = { out: -Infinity, up: 0 };
  art.forEach((row, r) => {
    const first = row.search(/[^. ]/), out = right ? row.search(/[. ]*$/) - middle : middle - first;
    if (first >= 0 && out > tip.out) Object.assign(tip, { out, up: art.length - r - 0.5 + under });
  });
  return tip;
}

// Where its main drawing (of the view) lies in one of its pictures, { w, h, body, head, below }: how big it is, how far a
// place on its body and one on its head are from there, each [columns, rows], and how many rows of a picture come after its
// last one at rest: its legs, and what reaches further down. A picture can have another size and has its legs in it, so a
// body that stands as it does at rest is as far from the middle of its feet, and one that hops or leans is so much further
// ("moved": lay-plays.js). Its head goes with it, or lies where the picture says that it is ("head").
// (rig.js asks, for what the picture doesn't say itself. W, H: the picture's size)
function placeIn(main, { head: its, moved: [c, r] = [0, 0] }, W, H, below) {
  const w = main.art[0].length, h = main.art.length, from = headOf(main), middle = ({ cols: [l, r] }) => (l + r) / 2;
  const body = [Math.floor(W / 2) - Math.floor(w / 2) + c, H - h - below + r];
  return { w, h, body, head: its ? [Math.round(middle(its) - middle(from)), (its.top || 0) - (from.top || 0)] : body, below };
}

// Whether its pictures are mirrored when it faces left.
export const mirrors = (play, { body }) => play.view === 'side' || body.faces === 'right';
// Whether it is a small thing to see, for one that is played now and then or on the way: over in 20 seconds, and its pictures go no further
// than its own width to each side of its body, and no higher than twice as high as it stands. The same in every skin. (One with things in it
// isn't one: they come from somewhere.)
export function staysClose(design, play) {
  if (play.scene || roundMs(play) * (play.as === 'idle' ? play.times : 1) > 20000) return false;
  const { bw, bh, leg } = shapesOf(design)[play.view === 'side' ? 'side' : 'normal'], { left, right, up } = edgesOf(play, design), half = Math.floor(bw / 2);
  return left <= half + bw && right <= 2 * bw - half && up <= 2 * (bh + leg);
}

// The room it takes, whichever way it faces, as the table of the other moves has it (idle-reach-data.js).
// (edges: how far out it goes, where a skin adds to its pictures: edgesIn in plays.js)
export function roomOf(play, design, edges = edgesOf(play, design)) {
  const { left, right, up } = edges, most = Math.max(left, right), bob = Math.ceil(design.body.bob?.[0] ?? 0);
  return { local: true, up: up + bob, ...(mirrors(play, design) ? { left: most, right: most } : { left, right }) };
}

bringPictures({ belowDrawing, placeIn, asDrawing });
