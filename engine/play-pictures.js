// The pictures of the animations a person drew for a companion ("plays" in its design): which of them play now, which
// picture shows when, and how much room they take. Only questions about a design, nothing moves here: plays.js plays them.
//
//   "plays": [{ "id", "label", "as", "view", "steps": [[look, ms], ...], ... }]
//
//   as      when it plays: "walk", "fly", "sleep", "attack" (a bug turns up) or "idle" (now and then)
//   view    "front" or "side" (mirrored when it goes left)
//   steps   its pictures, looks of that view ("variants"), and how long each shows. Each is the whole figure, limbs too
//   back    true: after the last picture it goes backwards to the first (1 2 3 2), and that is one round
//   stride  walk: how many of its own squares it moves in one round
//   times   idle: how many rounds
//   hit     attack: the number of the picture that hits the bug, from 0
//   notIn   the skins it rests in, by their keys

// Whether a look is one of a play's pictures. (No look of a design's own has a name like that.)
export const isPicture = look => look.startsWith('my-');

// ---------- which ones play ----------
const looksOf = ({ body }, { view }) => (view === 'side' ? body.side?.variants : body.variants) || {};
// A skin that a person made of another one counts as that one too ("from").
const rests = ({ look, design }, { notIn }) => !!notIn && [look.key, design.skins?.[look.key]?.from].some(key => notIn.includes(key));

// Whether this one plays for the companion as it is now: it's in its design, doesn't rest in the skin it wears, and that
// skin has its pictures (one with drawings of its own can lack them). Asked again while it plays, since each of these
// can change meanwhile.
export function plays(me, play) {
  if (!me.design.plays?.includes(play) || rests(me, play)) return false;
  const looks = looksOf(me.look.design || me.design, play);
  return play.steps.every(([look]) => looks[look]?.art);
}
export const playsOf = me => (me.design.plays || []).filter(play => plays(me, play));

// The one that plays instead of what it does by itself, or null.
export const playNow = (me, as) => me.design.plays?.find(play => play.as === as && plays(me, play)) ?? null;

// One for now and then is among its "idle" moves by a name of its own, which no file of a move can have: with a dot.
export const playName = (design, { id }) => `${design.id}.${id}`;
export const isPlayName = name => name.includes('.');
export const playOf = (me, name) => me.design.plays?.find(play => play.as === 'idle' && playName(me.design, play) === name && plays(me, play)) ?? null;

// ---------- which picture shows ----------
// The numbers of the pictures of one round, one after the other.
const roundOf = ({ steps, back }) => { const there = steps.map((_, i) => i); return back ? [...there, ...there.slice(1, -1).reverse()] : there; };
export const roundMs = play => roundOf(play).reduce((ms, i) => ms + play.steps[i][1], 0);
// The number of the picture that shows `ms` after it began; it repeats.
export function pictureAt(play, ms) {
  let left = ms % roundMs(play);
  for (const i of roundOf(play)) if ((left -= play.steps[i][1]) < 0) return i;
  return 0;
}
// How long after it began picture `i` shows for the first time.
export const startOf = ({ steps }, i) => steps.slice(0, i).reduce((ms, step) => ms + step[1], 0);

// ---------- how big they are ----------
// Its feet and legs are in the picture: one that stands, stands on the picture's lowest row. One that floats keeps the
// height it hovers at.
export const heightUnder = ({ body: { legs } }) => (legs?.style === 'none' && legs.length > 0 ? legs.length : 0);
// The shape of its body in that picture: the picture's own size, so nothing of it is squeezed.
export function shapeIn(design, play, i) {
  const { art } = looksOf(design, play)[play.steps[i][0]];
  return { bw: art[0].length, bh: art.length, leg: heightUnder(design) };
}

// How far what is drawn in its pictures goes, in squares from the middle of its feet: to the left and right as they are
// drawn (from the side: to the right is ahead), and up.
export function edgesOf(play, design) {
  const edges = { left: 0, right: 0, up: 0 }, looks = looksOf(design, play), under = heightUnder(design);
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
// Whether its pictures are mirrored when it faces left.
export const mirrors = (play, { body }) => play.view === 'side' || body.faces === 'right';
// The room it takes, whichever way it faces, as the table of the other moves has it (idle-reach-data.js).
// (edges: how far out it goes, where a skin adds to its pictures: edgesIn in companion.js)
export function roomOf(play, design, edges = edgesOf(play, design)) {
  const { left, right, up } = edges, most = Math.max(left, right), bob = Math.ceil(design.body.bob?.[0] ?? 0);
  return { local: true, up: up + bob, ...(mirrors(play, design) ? { left: most, right: most } : { left, right }) };
}
