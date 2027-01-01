// Fits an animation with things in it (scene-file.js) to its companion as that is drawn today: the pictures somebody drew of the companion for it, and
// its limbs where it moves them.
//
//   fitScene(scene, base, lay, was)  → { why, notIn, drawn, own }
//
//   scene    as sceneParts gives it
//   base     the companion's design as it was loaded, without what somebody made for it
//   lay      (design, animations) => { design, rests }: lays animations into a design, with the skins there are (runtime/own.js)
//   was      what came out for the same scene and base before, with other skins
//   → why    why it can't be played now, whatever is worn: "redrawn", "size", "empty" ... (own-play.js), else null. "redrawn", too, when a limb that
//            it moves is gone, or hangs from another place or in another way than when it was made ("uses")
//   → notIn  the keys of the skins it rests in, for both views together: those that show another figure, and those with drawings of their own
//            that don't have its pictures
//   → drawn  { design, front, side }, or null when it has no pictures of the companion. The pictures live in that design, which is the scene's
//            alone: they take no room from the companion's animations, and nothing has to be taken out of its design again. front, side: the
//            pictures of that view as one ordinary animation in there, a step for each
//   → own    the design they were laid into. It is another object for each scene, since what is laid into a design is kept with that
//
//   pictureOn(me, drawn, view, n)    how the companion is while picture n of that view shows: { design, look, shape, variant }, with all it wears
//
//   jointsOf(design, view)           its parts that can turn, seen from there: { part: [right, up, angle] }, as "uses" has them: where each turns, in
//                                    squares from the middle of its feet, and how it hangs at rest, counted the way the part's number does
//   poseOf(design, view, joints)     what those joints are in its pose: { armL, armR, legTurns, tail, wrist }, only those that are turned
//
// Pure: nothing given to it is changed.
import { mainOf, standsAtRest } from './at-rest.js';
import { asDrawing } from './block.js';
import { withoutPlays } from './lay-plays.js';
import { withLayer } from './look-over.js';
import { goesWith, shapeIn } from './play-pictures.js';
import { buildCompanion } from './rig.js';
import { lookFor } from './skins.js';

const VIEWS = ['front', 'side'];
const idFor = view => `my-${String(VIEWS.indexOf(view) + 1).padStart(12, '0')}`;     // (of that animation in the scene's own design: nobody else gets to see it)
const selfOf = ({ rows }) => rows.find(({ is }) => is === 'self');

export function fitScene(scene, base, lay, was = null) {
  const self = selfOf(scene), views = VIEWS.filter(view => self[view]), rests = why => ({ why, notIn: [], drawn: null, own });
  const own = !views.length ? null : was?.own ?? { ...withoutPlays(asDrawing(base)) };
  if (VIEWS.some(view => isRedrawn(self, base, view))) return rests('redrawn');
  if (!views.length) return rests(null);
  if (views.some(view => !mainOf(own, view))) return rests('redrawn');
  const { design, rests: left } = lay(own, views.map(view => {
    const { pictures, colors, follows, on } = self[view];
    return { colors, follows, on: { view, ...on }, play: { id: idFor(view), name: view, as: 'idle', view, times: 1, pictures: inOneSize(pictures, mainOf(own, view)[0].length) } };
  }));
  if (left.length) return rests(left[0].why);
  const drawn = { design, ...Object.fromEntries(views.map(view => [view, design.plays.find(({ id }) => id === idFor(view))])) };
  return { why: null, notIn: notInOf(drawn), drawn, own };
}

// All pictures of an animation have one size, and are as odd or even in width as the main drawing. Each stays where it was: its middle column on
// that of the others (placeOf in rig.js), and its lowest row on theirs.
function inOneSize(pictures, main) {
  const most = Math.max(...pictures.map(({ art }) => art[0].length)), w = most + (most + main) % 2, h = Math.max(...pictures.map(({ art }) => art.length));
  return pictures.map(({ art, head }) => {
    const its = art[0].length, before = Math.floor(w / 2) - Math.floor(its / 2), above = h - art.length;
    return { ms: 200, art: [...Array(above).fill('.'.repeat(w)), ...art.map(row => '.'.repeat(before) + row + '.'.repeat(w - before - its))],
      ...(head && { head: { cols: head.cols.map(col => col + before), top: head.top + above } }) };
  });
}

function notInOf({ design, front, side }) {
  const plays = [front, side].filter(Boolean);
  // (A skin without drawings of its own shows the companion's: then its key is all that is asked about.)
  return Object.keys(design.skins ?? {}).filter(key => { const me = { design, look: design.skins[key].body ? lookFor(design, key) : { key } }; return !plays.every(play => goesWith(me, play)); });
}

// What it wears, in that design: the same skin, with everything that lies over it for a while. Kept for as long as it wears that.
const looks = new WeakMap();                                   // a design of a scene -> { from: the companion's look, look: the same in there }
function lookIn(look, design) {
  const kept = looks.get(design);
  if (kept?.from === look) return kept.look;
  const again = one => (one.laid ? withLayer(again(one.laid.under), one.laid.layer, design) : lookFor(design, one.key, one.paint)), its = again(look);
  looks.set(design, { from: look, look: its });
  return its;
}
export function pictureOn(me, drawn, view, n) {
  const { design, [view]: play } = drawn, look = lookIn(me.look, design);
  return { design, look, shape: shapeIn(look.design || design, play, n), variant: play.steps[n][0] };
}

// ---------- its limbs ----------
// Asked of the rig: it is built at rest, once more with every part turned a little, and whatever has turned then can be turned.
const LITTLE = 0.3, NONE = 1e-9;                               // (NONE: a wrist of exactly 0 says nothing in a pose: the item is held as it always is)
const known = new WeakMap();                                   // design -> view -> { parts, wrist: how the item in its hand is held at rest }
function limbsOf(design, view) {
  if (!known.has(design)) known.set(design, {});
  return known.get(design)[view] ??= measured(design, view);
}
function measured(design, view) {
  const rest = standsAtRest(design, view), parts = {};
  if (!rest) return { parts, wrist: 0 };
  const { design: figure, pose: atRest } = rest;
  // (One at a right angle is there as squares, with the limb they are of.)
  const built = pose => { const all = buildCompanion(figure, { ...atRest, ...pose }, 0).layers.flatMap(({ limb, of = limb }) => of ?? []); return kind => all.filter(one => one.kind === kind); };
  const still = built({}), outward = ({ which, angle }) => (which === 'L' ? angle : -angle), hangs = Object.fromEntries(still('arm').map(arm => [`arm${arm.which}`, outward(arm) + LITTLE]));
  const turned = built({ ...hangs, tail: LITTLE, legTurns: still('leg').map(() => LITTLE) });
  const add = (part, { pivot: [right, down], angle }, after, way = 1) => { if (Math.abs(after.angle - angle) > NONE) parts[part] = [right, -down, angle * way]; };
  for (const arm of still('arm')) add(`arm${arm.which}`, arm, turned('arm').find(({ which }) => which === arm.which), arm.which === 'L' ? 1 : -1);
  still('leg').forEach((leg, i) => add(`leg${i}`, leg, turned('leg')[i]));
  if (still('tail').length) add('tail', still('tail')[0], turned('tail')[0]);
  const [level, tipped] = [NONE, LITTLE].map(wrist => built({ wrist })('item')), held = level.findIndex(({ angle }, i) => tipped[i].angle !== angle);
  if (held < 0) return { parts, wrist: 0 };
  const way = Math.sign(tipped[held].angle - level[held].angle), { pivot: [right, down], angle } = still('item')[held];
  parts.held = [right, -down, angle * way];
  return { parts, wrist: (angle - level[held].angle) * way };
}
export const jointsOf = (design, view) => limbsOf(design, view).parts;

export function poseOf(design, view, joints) {
  const { parts, wrist } = limbsOf(design, view), pose = {};
  for (const [part, turn] of Object.entries(joints)) {
    if (!turn || !parts[part]) continue;
    if (part === 'tail') pose.tail = turn;
    else if (part === 'held') pose.wrist = wrist + turn || NONE;
    else if (part.startsWith('leg')) (pose.legTurns ??= [])[part.slice(3)] = turn;
    else pose[part] = parts[part][2] + turn;
  }
  return pose;
}

// Whether a part that it turns, seen from there, isn't where it was when this was made. (One that is only ever at 0 stays as it is, whatever it is.)
const APART = 0.5, ASKEW = 0.1;                                // (squares, radians)
function isRedrawn({ steps, uses }, design, view) {
  const parts = new Set(steps.filter(({ side }) => (side ? 'side' : 'front') === view).flatMap(({ joints = {} }) => Object.keys(joints).filter(part => joints[part])));
  return [...parts].some(part => {
    const was = uses[view][part], now = jointsOf(design, view)[part];
    return !now || Math.hypot(now[0] - was[0], now[1] - was[1]) > APART || Math.abs(now[2] - was[2]) > ASKEW;
  });
}
