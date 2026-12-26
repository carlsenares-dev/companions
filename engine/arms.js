// A companion's two arms: which there are, how each is made, and which of them shows from the side. Whoever wants to
// know that asks here: the rig, the check of a design, its colors and the moves.
//
// "arms" in a body describes one arm, and the other one is its mirror image. What makes them differ stands in it:
//   "right": { "row", "at", "width", "length", "sleeve", "color", "hand", "rest" }, all optional: the right arm, as seen
//            from the front, where it isn't like the left one. What it doesn't say is the left one's, in "arms" itself.
//            Its drawing is "artR", else "art", where that has its size. With only {} both are alike, and each
//            shows its own drawing from the side.
//   "only":  "left" or "right": there is just that one, and "arms" describes it ("right" and "artR" mean nothing then).
//   "side":  the same fields as "right" for the arm painted for the side view ("sideArt").
// Turned to the side one arm shows, the near one: facing right the left one, facing left the right one, or the one there is.
// It moves as armR in a pose says. Without these three fields the near one is the right one both ways, as it always was.
// A painted "sideArt" is used both ways. Where it hangs there: nearColumn.
//
// "lift": true (block arms; in "right" and "side" too, where false counts as well) says that an arm was drawn going up from
// the body, with its hand at the bottom. It never turns away from how it is at rest: a pose lifts it (liftOf).

const FULL = { width: 2, length: 4, sleeve: 2 };
// The colors of the right arm and its hand have names of their own where it's described by itself; a skin that says
// nothing about those means both arms (or hands) with the left one's name.
export const RIGHT_COLORS = { armsR: 'arms', handsR: 'hands' };
export function forBoth(named) {
  const more = Object.entries(RIGHT_COLORS).filter(([key, both]) => named && !Object.hasOwn(named, key) && Object.hasOwn(named, both));
  return more.length ? { ...named, ...Object.fromEntries(more.map(([key, both]) => [key, named[both]])) } : named;
}
// The colors of its limbs by those names, for a body: of its arms, hands, legs and feet, where it says one.
export function limbColors({ arms, legs }) {
  const right = arms?.right;
  return Object.fromEntries(Object.entries({ arms: arms?.color, hands: arms?.hand, armsR: right && (right.color ?? arms.color), handsR: right && (right.hand ?? arms.hand), legs: legs?.color, feet: legs?.foot }).filter(([, color]) => color));
}

// What arms it has: 'block' (they turn to any angle), 'stick' (they only have drawn poses) or 'none'.
export function armsKind({ kind, arms }) {
  if (kind !== 'art') return 'stick';                  // a plain block of a body (Clawd) has stick arms
  return !arms || arms.style === 'none' ? 'none' : arms.style === 'block' ? 'block' : 'stick';
}
// Which of its arms there are to see from the front, by the names a pose has for them: ['L', 'R'], one of them or neither. (One
// can be drawn with nothing: the Lisp alien's left.)
export function armsSeen(body) {
  const kind = armsKind(body), { arms = {} } = body;
  if (kind === 'none') return [];
  return ['L', 'R'].filter(which => {
    if (kind === 'stick') return !arms.only || arms.only[0].toUpperCase() === which;
    const { missing, rows } = armOf(arms, which);
    return !missing && (!rows || rows.some(row => /[^. ]/.test(row)));
  });
}
// Whether anything is said about one arm alone.
export const differ = arms => !!(arms && (arms.right || arms.only || arms.side));

// Whether a drawing is one of an arm: as wide as it, and as long, or longer. (One no longer than the first arm may
// repeat its last row, as that one's does.) A drawing with no rows is an arm that isn't there.
export function fitsArm(rows, { width, length }, arms) {
  return !rows.length || (rows.every(row => row.length === width) && (rows.length >= length || length === (arms.length ?? FULL.length)));
}

// One arm, `which` of 'L', 'R' and 'side' (the painted one), with all it doesn't say itself filled in. rows: its drawing,
// the inner side first, or undefined: a plain bar, in the colors `tag` and `handTag` name. key: which drawing that is, as
// paint names it (ink.js), or undefined. missing: it has none there.
export function armOf(arms, which) {
  const own = which === 'R' ? !arms.only && arms.right : which === 'side' ? arms.side : null;
  const { row, at, width, length, sleeve, color, hand, rest, lift } = { ...FULL, ...arms, ...own }, R = which === 'R' && !!own;
  const arm = { which, row, at, width, length, sleeve, color, hand, rest, lift, tag: R ? '@armsR' : '@arms', handTag: R ? '@handsR' : '@hands', missing: !!arms.only && which === (arms.only === 'left' ? 'R' : 'L') };
  arm.rows = which === 'side' ? arms.sideArt : which === 'L' || arms.only ? arms.art : !own ? arms.artR || arms.art : [arms.artR, arms.art].find(rows => rows && fitsArm(rows, arm, arms));
  arm.key = !arm.rows ? undefined : which === 'side' ? 'armSide' : which === 'R' && !arms.only && arm.rows === arms.artR ? 'armR' : 'arm';
  return arm;
}
// The arms it has from the front.
export const eachArm = arms => ['L', 'R'].map(which => armOf(arms, which)).filter(arm => !arm.missing);
// What is drawn of them there, for counting colors: a list of drawings. (Of two that are alike the one drawing once.)
export const armDrawings = arms => (differ(arms) ? eachArm(arms).map(arm => arm.rows) : [arms?.art, arms?.artR]).filter(Boolean);
// The painted one for the side view, or null.
export function sideArm(arms) {
  const arm = arms.style === 'block' && arms.sideArt ? armOf(arms, 'side') : null;
  return arm && (!arms.side || fitsArm(arm.rows, arm, arms)) ? arm : null;
}

// Whose arm each arm of a pose (armL, armR) moves: { L, R }. From the front the left and the right one's; turned, R is the
// near one and L the one behind it. face: 1 right, -1 left. of: whose hand the painted one's is there, 'L' or 'R'.
export function armsInView(arms, side, face) {
  const L = armOf(arms, 'L'), R = armOf(arms, 'R');
  if (!side) return { L, R };
  const right = arms.only ? arms.only === 'right' : !arms.right || face < 0;
  const [near, far] = right ? [R, L] : [L, R], painted = sideArm(arms);
  return { L: far, R: painted ? { ...painted, of: near.which } : near };
}
// The row an arm starts at. armRow: where the side view says its arm is, if it does. The right one stays as much
// higher or lower there as it is from the front.
export function rowOfArm(arms, arm, armRow) {
  if (armRow === undefined || (arm.which === 'side' && arms.side?.row !== undefined)) return arm.row;
  return arm.row === arms.row ? armRow : armRow + arm.row - arms.row;
}
// The column of a side view the near arm begins at, or undefined where that view says none. "armCol" there is the first arm's,
// counted from the drawing's back edge, whichever way it looks. One of another width has the same middle, on whole squares. The
// right one can have a place of its own, "armColR", said as if it were as wide as the first. An arm painted for the side, and
// one with a left side of its own, go by "armCol" alone. to: where a column goes in a drawing that is resized.
export function nearColumn(arms, arm, { armCol, armColR, left }, to = c => c) {
  if (arm.which === 'side') return armCol === undefined ? undefined : to(armCol);
  const col = (arm.which === 'R' && arms.right && !arms.only && !left ? armColR : undefined) ?? armCol;
  return col === undefined ? undefined : to(col) + Math.floor(((arms.width ?? FULL.width) - arm.width) / 2);
}
// How many rows a pose lifts an arm that never turns ("lift"): three for half a turn away from how it is at rest, fewer in
// proportion below that. angle: how far out the pose turns others, rest: how far out it is itself at rest.
const LIFT = 3, TURN = 2 * Math.PI;
export function liftOf(angle, rest) {
  const off = Math.abs(angle - rest) % TURN;
  return Math.round(LIFT * Math.min(off, TURN - off) / Math.PI);
}
// How many rows above a drawing of so many rows (below 0) or below it a row is. An arm that differs stays so far out
// however its body is resized, as it keeps its own size. (16 is the furthest a place may be: OUTSIDE in design-check.js.)
export const rowsOut = (row, high) => Math.max(-16, Math.min(16, row < 0 ? row : Math.max(0, row + 1 - high)));

const RESTS = new Set([undefined, 'side', 'down']), AWAY = new Set(['none', 'back']);
// One arm does what one hand does: while it has nothing to do itself it does what the missing one is told to, and
// it holds what that would. With both raised, whatever hangs from them hangs from this one. Seen from the front.
// { pose: its own now, lent: whether the missing hand is this one }.
export function soleArm(p, which) {
  const other = which === 'L' ? 'R' : 'L', own = p['arm' + which], its = p['arm' + other];
  const takes = RESTS.has(own) && !RESTS.has(its) && !AWAY.has(its);
  return { pose: takes ? its : own, lent: takes || (own === 'up' && its === 'up') || (!!(p.hold || p.grip) && (p.holdArm || 'R') === other) };
}
// Arms up in turn, the left one or the right one. One arm alone goes up and down.
export function inTurn({ arms }, left) {
  return { armL: left ? 'up' : 'side', armR: left === !!arms?.only ? 'up' : 'side' };
}
