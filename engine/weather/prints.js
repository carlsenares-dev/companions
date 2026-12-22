// The prints that companions leave in the lying snow (field.js): where whoever stands on a heap has its feet, and where those came down on its way
// since the last step. Everything else about it is the snow's: a print is a few columns pressed down.
//
// Where its feet are is asked of its drawing (feetOf): what of it touches the ground as it stands, turned the way it is now. So a wide one
// leaves prints far apart, a big one big ones, one that floats none, and one without feet a groove as wide as it is. A walk's prints lie at
// places that go by the way it went, not by the frames in which it was seen: those places are the same for everybody of its size, so that a
// path which is used a lot is still a row of prints and not swept clean.
import { makeCompanion } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { canSee } from '../clickable.js';
import { columnAt, depthAt, press } from './field.js';

// trails: companion -> { heap: what it was on at the last step, or null, at: where (its middle, in page pixels along the heap's pattern), feet, stood: not on its way }
export const createPrints = kind => ({ kind, trails: new WeakMap() });

// Once a step, before the windows are looked at again (sync): until then the heaps are where they were as the companions moved. `fresh`: the snow
// was just brought up to now, so that some may lie under feet that stand still. ready() brings it up to now, for when somebody treads on it.
export function tread(prints, field, cast, fresh, ready) {
  for (const me of cast) {
    follow(prints, field, me, fresh, ready);
    if (me.babies) for (const baby of me.babies) follow(prints, field, baby.c, fresh, ready);
  }
}

function follow({ kind, trails }, field, me, fresh, ready) {
  const { prints: { leap, ball } } = kind, trail = trails.get(me), heap = groundOf(field, me, trail);
  if (!heap) { if (trail) trail.heap = null; return; }
  const { S } = field, { s, moving } = me, at = me.x - heap.x0 + heap.first * S, feet = feetOf(me), rolls = isRolling(me);
  if (!trail) trails.set(me, { heap, at, feet, stood: !moving });
  const came = trail?.heap === heap && Math.abs(at - trail.at) <= leap * s, from = came ? trail.at : at, turned = trail?.feet !== feet, stops = !moving && !trail?.stood;
  if (trail) { trail.heap = heap; trail.at = at; trail.feet = feet; trail.stood = !moving; }
  if (!feet) return;
  if (feet.slides || rolls) {
    const { runs: [[l, r]] } = feet, half = me.shape.bw * ball / 2;
    if (at !== from || !came || fresh || turned) groove(field, heap, Math.min(from, at) + (rolls ? -half : l) * s, Math.max(from, at) + (rolls ? half : r) * s, ready);
    return;
  }
  if (at !== from) for (const [l, r] of feet.runs) steps(field, heap, from, at, (l + r) / 2 * s, (r - l) * s, feet.widest * s, s, ready);
  // Where it comes down or stays it stands on all its feet.
  if (!came || (!moving && (at !== from || fresh || turned || stops))) for (const [l, r] of feet.runs) print(field, heap, at + (l + r) / 2 * s, (r - l) * s, ready);
}

// One foot on its way from `from` to `at`: a print at each of its places that it came past. (The one it stood on was passed as it came there.)
function steps(field, heap, from, at, foot, width, widest, s, ready) {
  const { S, kind: { prints: { stride, apart, wide } } } = field, one = Math.max(wide * S, widest), each = Math.max(stride * s, one + Math.max(apart * S, one));
  const a = (from + foot) / each, b = (at + foot) / each;
  if (b > a) for (let k = Math.floor(a) + 1; k <= b; k++) print(field, heap, k * each, width, ready);
  else for (let k = Math.ceil(a) - 1; k >= b; k--) print(field, heap, k * each, width, ready);
}
function print(field, heap, middle, width, ready) {
  const { S, kind: { prints: { wide } } } = field, n = Math.max(wide, Math.round(width / S)), from = Math.round(middle / S - n / 2);
  tramp(field, heap, from, from + n, ready);
  crumble(field, heap, from, -1, ready); crumble(field, heap, from + n - 1, 1, ready);
}
// What is left of the snow between this print and one right beside it is too thin to stand: no more than `wide` columns of it are trodden down, too.
function crumble(field, heap, edge, way, ready) {
  const { kind: { prints: { wide } } } = field, { first, trod } = heap;
  for (let k = 2; k <= wide + 1; k++) if (trod[edge + way * k - first]) { if (way < 0) tramp(field, heap, edge - k + 1, edge, ready); else tramp(field, heap, edge + 1, edge + k, ready); return; }
}
const groove = (field, heap, from, to, ready) => tramp(field, heap, Math.round(from / field.S), Math.round(to / field.S), ready);
// The columns [from, to) of its pattern.
function tramp(field, heap, from, to, ready) {
  const { S, kind: { prints: { deep } } } = field;
  for (let c = from; c < to; c++) {
    const x = heap.x0 + (c - heap.first + 0.5) * S;
    if (depthAt(field, heap, x) > deep) { ready(); press(field, heap, x); }
  }
}

// ---------- who stands where ----------
// The heap it stands or walks on; null for whoever is in the air, sits, hangs, is carried, dug in or can't be seen.
function groundOf(field, me, trail) {
  const { pose, rot, s } = me;
  if (!me.rig || me.held || me.atHome || pose.sit || !(me.alpha >= 0.5) || me.sink > 0) return null;
  const rolls = isRolling(me);
  if ((!rolls && Math.cos(rot) < 0.5) || me.jump >= (rolls ? me.shape.bw * s / 4 : 1)) return null;   // (what isn't round goes over its corners as it rolls)
  if (trail?.heap && isOn(field, trail.heap, me)) return trail.heap;
  for (const heap of field.heaps.values()) if (isOn(field, heap, me)) return heap;
  return null;
}
const isRolling = me => me.rotAround === 'center' && me.rot !== 0;
const isOn = (field, heap, { x, y }) => field.heaps.get(heap.owner) === heap && Math.abs(y - heap.y) < 1 && columnAt(field, heap, x) >= 0;

// What of it touches the ground as it stands there, seen from the front or from the side: { runs: [[from, to]], widest, slides }, in its own pixels from
// its middle, from left to right; null when nothing does (nor as it bobs up and down). slides: it has no feet, it moves along on its body. Worked out once for each of its drawings.
const known = new WeakMap();                               // design -> form -> [from the front, turned round, from the side, turned round]
function feetOf(me) {
  const { look, pose: { form }, target: { view, face } } = me, design = look.design || me.design, which = (view === 'side' ? 2 : 0) + (face < 0 ? 1 : 0);
  let forms = known.get(design);
  if (!forms) known.set(design, forms = new Map());
  let ways = forms.get(form);
  if (!ways) forms.set(form, ways = []);
  return ways[which] === undefined ? ways[which] = lookedAt(me, design, view, face, form) : ways[which];
}
function lookedAt(me, design, view, face, form) {
  const { pose, outfit, shapes } = makeCompanion(design, 1), { look } = me, cols = new Set(), seen = canSee(look, 0), dips = design.body.bob?.[0] ?? 0;
  try {
    const { px } = buildCompanion(design, { ...pose, ...shapes[view === 'side' ? 'side' : 'normal'], view, face, form, outfit, extra: look.extra }, 0);
    for (const q of px) if (q[1] >= -1 - dips && seen(q)) cols.add(q[0]);
  } catch { /* it can't be drawn like that: said where it's drawn, and here it has no feet */ }
  const runs = [];
  for (const c of [...cols].sort((a, b) => a - b)) if (runs.at(-1)?.[1] === c) runs.at(-1)[1]++; else runs.push([c, c + 1]);
  return runs.length ? { runs, widest: Math.max(...runs.map(([l, r]) => r - l)), slides: design.body.legs?.style === 'none' && runs.length === 1 } : null;
}
