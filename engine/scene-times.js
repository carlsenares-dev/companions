// An animation in which the companion isn't alone (scene-file.js): what each of its rows shows at a time, where every point of that is,
// and how much of it there is. Whoever checks, plays or draws one asks here. Pure: nothing from Node or the browser.
//
//   Places   [right, up], in squares of the companion, counted at the edges of squares and not at their middles. [0, 0] is where the
//            companion stood when it began: the ground, and the middle of its drawing as the rig has it (placeOf in rig.js). So `at` is
//            the middle of a picture that is even in width, and the left edge of the middle column of an odd one
//   Order    a picture is mirrored, sized, turned (clockwise) and then put at `at`
//   Times    ms from the beginning of the round, which is as long as its longest row; a shorter one stays at the end of its last step.
//            At a border the later step counts, and the last ms of the round is its end, not the next beginning
//
// A step that glides goes to the values of the next one while it lasts, the last one to those of the first. Each value (right, up, turn,
// wide, high, a joint) is a path of its own: [a, b, c, d], which is a + bk + ck² + dk³ for k from 0 to 1. So how far it goes on its way
// is worked out and never tried at moments, which a quick turn would slip through.

const NOWHERE = [0, 0], NONE = {};
const pair = (size = 1) => (Array.isArray(size) ? size : [size, size]);
// What a step says of its place, with what it leaves out.
const RIGHT = ({ at = NOWHERE }) => at[0], UP = ({ at = NOWHERE }) => at[1], TURN = ({ turn = 0 }) => turn;
const WIDE = ({ size }) => pair(size)[0], HIGH = ({ size }) => pair(size)[1], joint = part => ({ joints = NONE }) => joints[part] ?? 0;

// ---------- when ----------

const lengthOf = ({ steps }) => steps.reduce((ms, step) => ms + step.ms, 0);
// How long one round is.
export const roundOf = ({ rows }) => Math.max(...rows.map(lengthOf));

const stepsUntil = ({ steps }, ms) => {
  let i = 0, from = 0;
  while (i < steps.length - 1 && from + steps[i].ms <= ms) from += steps[i++].ms;
  return { i, from };
};
// The number of the step that a row is in then, from 0.
export const stepAt = (row, ms) => stepsUntil(row, ms).i;

// The number of the step whose values this one has reached when it's over: the next one's when it glides there, else its own.
export function goalOf({ steps }, i) {
  const next = (i + 1) % steps.length;
  return steps[i].glide && !steps[next].gone ? next : i;
}
// How long it is from then until this row shows something else, ms: 0 while it glides, and Infinity once it stays at the end of its last step.
export function untilNext(row, ms) {
  const { i, from } = stepsUntil(row, ms), left = from + row.steps[i].ms - ms;
  return left <= 0 ? Infinity : goalOf(row, i) === i ? left : 0;
}
// Joints only glide between two steps seen from the same side, and where neither shows a drawn picture.
const isBare = ({ gone, pic }) => !gone && pic === undefined;
const moveAlong = (a, b) => isBare(a) && isBare(b) && !a.side === !b.side;

// ---------- on the way ----------

// The slope at the border of two soft glides in one line: 0 when it turns back there or stands still on one side. Never so steep that it
// would go past an end.
const both = (p, q) => (p * q <= 0 ? 0 : (2 * p * q) / (p + q));

// The path of one value through step i. isJoint: it is one of a joint.
function pathOf(row, i, valueOf, isJoint = false) {
  const { steps } = row, step = steps[i], from = valueOf(step);
  const goal = n => { const to = goalOf(row, n); return isJoint && !moveAlong(steps[n], steps[to]) ? n : to; };
  const by = valueOf(steps[goal(i)]) - from;
  if (!by) return [from, 0, 0, 0];
  if (step.glide === 'soft') {
    // How fast the soft glide right before and the one right after it go, in the same round.
    const speed = n => (steps[n]?.glide === 'soft' ? (valueOf(steps[goal(n)]) - valueOf(steps[n])) / steps[n].ms : 0);
    const own = by / step.ms, first = both(speed(i - 1), own) * step.ms, last = both(own, speed(i + 1)) * step.ms;
    return [from, first, 3 * by - 2 * first - last, first + last - 2 * by];
  }
  if (step.glide === 'falls' && valueOf === UP) return by < 0 ? [from, 0, by, 0] : [from, 2 * by, -by, 0];
  return [from, by, 0, 0];
}
const along = ([a, b, c, d], k) => a + k * (b + k * (c + k * d));

// Where a row is then: { step: its number, gone, at: [right, up], turn, size: [wide, high], joints: { part: radians } }. Of one that isn't
// there only the first two say something.
export function placeAt(row, ms) {
  const { i, from } = stepsUntil(row, ms), step = row.steps[i], goal = goalOf(row, i), next = row.steps[goal];
  const k = Math.min(1, Math.max(0, (ms - from) / step.ms));
  // (The very end is exactly what the next step says.)
  const value = (valueOf, isJoint, to = next) => (k === 1 ? valueOf(to) : along(pathOf(row, i, valueOf, isJoint), k));
  const moves = goal !== i && moveAlong(step, next), parts = Object.keys({ ...step.joints, ...(moves && next.joints) });
  return { step: i, gone: !!step.gone, at: [value(RIGHT), value(UP)], turn: value(TURN), size: [value(WIDE), value(HIGH)],
    joints: Object.fromEntries(parts.map(part => [part, value(joint(part), true, moves ? next : step)])) };
}

// ---------- where ----------

// Where a point of a picture is, [right, up]. (x, y): from the picture's left and lower edge, in its squares. The rest is what shows it:
//   w, h            how large it is
//   at, turn, size, by     as in a step, or as placeAt gives them
//   self            it's the companion's: it turns and grows about `at` itself, and a thing about its own middle
//   under           the companion's pictures stand so many squares over `at` (heightUnder in play-pictures.js)
//   mirrored        the companion's, looking left (isMirrored in rig.js)
export function pointAt(x, y, { w, h, at = NOWHERE, turn = 0, size, by, self = false, under = 0, mirrored = false }) {
  const [wide, high] = pair(size), middle = self ? 0 : (w % 2) / 2, pivot = by === 'feet' ? 0 : (under + h / 2) * high;
  const right = (x - Math.floor(w / 2) - middle) * (mirrored ? -1 : 1) * wide, up = (y + under) * high - pivot;
  return [at[0] + middle + right * Math.cos(turn) + up * Math.sin(turn), at[1] + pivot - right * Math.sin(turn) + up * Math.cos(turn)];
}

// ---------- on the screen ----------
// A square is a whole number of the canvas's pixels wide and high, and never less than one, or what is made smaller would have gaps and what is made
// larger seams. So on a screen a size is a little different from what is written: how long a square of a companion at scale s is at size v, in its
// pixels; dpr: how many of the canvas's go into one of those (density in core.js). At size 1 it is as the companion has it.
export const squareAt = (s, v, dpr) => (v === 1 ? s : Math.max(1, Math.round(s * v * dpr)) / dpr);
// The scene with every size as it is there. Whoever plays, draws or measures one takes this, so what has room is what is drawn. It is the same one
// each time, with the same pictures, and the scene itself where nothing in it has a size.
const scaled = new WeakMap();                                  // a scene -> "s dpr" -> the same at that scale, or null where nothing has a size
export function atScale(scene, s, dpr) {
  if (!scaled.has(scene)) scaled.set(scene, scene.rows.some(({ steps }) => steps.some(({ size }) => size !== undefined)) ? new Map() : null);
  const all = scaled.get(scene);
  if (!all) return scene;
  const key = `${s} ${dpr}`, sizeOf = step => (step.size === undefined ? step : { ...step, size: pair(step.size).map(v => squareAt(s, v, dpr) / s) });
  if (!all.has(key)) all.set(key, { ...scene, rows: scene.rows.map(row => ({ ...row, steps: row.steps.map(sizeOf) })) });
  return all.get(key);
}
// How large the picture of step i is painted, [wide, high]: each as large as it gets while that lasts.
export const paintedSize = ({ steps }, i) => { const [a, b] = [steps[i], steps[goalOf({ steps }, i)]]; return [Math.max(WIDE(a), WIDE(b)), Math.max(HIGH(a), HIGH(b))]; };

// ---------- how much ----------

// The picture a step shows, or null: it isn't there, or it's the companion's own figure.
export const pictureOf = (row, { gone, pic, side }) => (gone || pic === undefined ? null : (row.is === 'self' ? row[side ? 'side' : 'front'] : row).pictures[pic]);

// How many squares are painted for a step, at most: its picture (the companion's own figure counts as FIGURE) as large as it gets, and
// twice when it's turned, which takes a picture of its own.
const FIGURE = 400;
function areaOf(row, i) {
  const step = row.steps[i], end = row.steps[goalOf(row, i)], picture = pictureOf(row, step);
  if (step.gone) return 0;
  const squares = picture ? picture.art.length * picture.art[0].length : FIGURE;
  return squares * Math.max(1, WIDE(step), WIDE(end)) * Math.max(1, HIGH(step), HIGH(end)) * (TURN(step) || TURN(end) ? 2 : 1);
}
// The most squares that are painted at once at any time of the round, to a millionth: the last digits of a sum depend on the order of the rows,
// and whether there are too many mustn't.
export function mostAtOnce({ rows }) {
  const now = rows.map(row => ({ row, i: 0, until: row.steps[0].ms, area: areaOf(row, 0) }));
  for (let most = 0; ;) {
    most = Math.max(most, now.reduce((all, { area }) => all + area, 0));
    const going = now.filter(({ row, i }) => i < row.steps.length - 1), border = Math.min(...going.map(({ until }) => until));
    if (!going.length) return Math.round(most * 1e6) / 1e6;
    for (const one of going) if (one.until === border) { one.i++; one.until += one.row.steps[one.i].ms; one.area = areaOf(one.row, one.i); }
  }
}

// The least and the most of a path: at its ends, or where it turns back on the way. (b + 2ck + 3dk² is 0 there. Worked out so that c or d can be 0.)
function rangeOf(path) {
  const [, b, c, d] = path, inside = c * c - 3 * b * d, q = -(c + (c < 0 ? -1 : 1) * Math.sqrt(Math.max(0, inside)));
  const at = [0, 1, ...(inside < 0 ? [] : [q / (3 * d), b / q].filter(k => k > 0 && k < 1))].map(k => along(path, k));
  return [Math.min(...at), Math.max(...at)];
}

// How far things and drawn pictures go in a round, from [0, 0]: { left, right, up, down }, all counted away from there, so one of them is below 0
// when everything lies on the other side. All 0 when there are none. under: { front, side }, that of the companion's pictures of each view.
// The companion's own figure isn't in it. (Whether one that looks left without being turned to the side is mirrored is for its design to say: both ways count.)
export function boxOf(scene, under = NONE) {
  const box = { left: -Infinity, right: -Infinity, up: -Infinity, down: -Infinity };
  const add = ([least, most], [low, high]) => {
    box.left = Math.max(box.left, 0 - least); box.right = Math.max(box.right, most); box.down = Math.max(box.down, 0 - low); box.up = Math.max(box.up, high);
  };
  for (const row of scene.rows) row.steps.forEach((step, i) => {
    const picture = pictureOf(row, step);
    if (!picture) return;
    const w = picture.art[0].length, h = picture.art.length, self = row.is === 'self', corners = [[0, 0], [w, 0], [0, h], [w, h]];
    const [right, up, wide, high, turn] = [RIGHT, UP, WIDE, HIGH, TURN].map(valueOf => pathOf(row, i, valueOf));
    const view = step.side ? 'side' : 'front', how = { w, h, self, under: self ? under[view] ?? 0 : 0, by: step.by, turn: turn[0] };
    // The path of a point of it: pointAt gives a sum of place and size, so it can be asked for each part of their paths by itself.
    const pathsOf = ([x, y], shown) => {
      const still = pointAt(x, y, { ...shown, at: NOWHERE, size: 0 });
      const parts = right.map((_, n) => pointAt(x, y, { ...shown, at: [right[n], up[n]], size: [wide[n], high[n]] }).map((v, axis) => v - (n ? still[axis] : 0)));
      return [0, 1].map(axis => parts.map(part => part[axis]));
    };
    for (const mirrored of !self || !step.left ? [false] : step.side ? [true] : [false, true]) {
      const shown = { ...how, mirrored };
      if (!turn.slice(1).some(Boolean)) { for (const corner of corners) add(...pathsOf(corner, shown).map(rangeOf)); continue; }
      // It turns on the way: the whole circle about the point it turns about, as large as it gets.
      const about = [Math.floor(w / 2) + (self ? 0 : (w % 2) / 2), step.by === 'feet' ? -how.under : h / 2];
      const largest = { ...shown, turn: 0, size: [Math.max(...rangeOf(wide)), Math.max(...rangeOf(high))] }, [x, y] = pointAt(...about, largest);
      const far = Math.max(...corners.map(corner => { const [c, r] = pointAt(...corner, largest); return Math.hypot(c - x, r - y); }));
      add(...pathsOf(about, shown).map(rangeOf).map(([least, most]) => [least - far, most + far]));
    }
  });
  return box.left === -Infinity ? { left: 0, right: 0, up: 0, down: 0 } : box;
}
