// What the body of one that builds a snowman (building.js) is like, as its design draws it: where a ball lies on its head, what it holds a thing with, how close a ball comes to
// it, how high it reaches and how far down. All of that is asked of its drawing and of what that says of itself (its head, its mouth, its arms), never of who it is.
import { pointOf } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { armOf, armsKind } from '../arms.js';
import { ability } from '../abilities.js';
import { ownTravel, walks } from '../catalog.js';
import { floats } from '../abilities/anybody.js';
import { bodyPoint } from '../abilities/snooze.js';

const designOf = me => me.look?.design || me.design;
export const hasHands = me => armsKind(designOf(me).body) !== 'none';
// How far it can sink to be on the ground, its pixels: one that hovers above it, with all of it.
export const hoversBy = me => (floats(me) ? Math.min(me.shapes.normal.leg, outlineOf(me, 1).free) : 0);

// ---------- its outline ----------
const GIVES = 3;                                          // by so many pixels what sticks out of it gives way: a tail, wings
// How far its front reaches to that side in each row, from the ground up, in its pixels: standing, without its arms and without legs that are spread; and how much is `free`
// under it. `ever`: in every picture that it is drawn in by turns, not only the first (a butterfly's wings), and with nothing that gives way.
const outlines = new WeakMap();
function outlineOf(me, dir, ever = false) {
  const design = designOf(me), kept = outlines.get(design) ?? {}, { cycle } = design.body, name = ever ? `${dir} ever` : dir;
  if (!kept[name]) {
    const mirrored = design.body.faces === 'right' && dir < 0, none = { body: 'none', head: 'none' };
    const rows = [], times = ever && cycle ? cycle.variants.map((_, k) => k * cycle.every) : [0];
    let free = Infinity;
    for (const time of times) {
      const { px, layers, L0, R0 } = buildCompanion(design, { ...me.shapes.normal, view: 'front', face: mirrored ? -1 : 1, legs: 'stand', armL: 'none', armR: 'none', eyes: 'center', outfit: none }, time);
      const last = dir > 0 ? (mirrored ? -L0 : R0 + 1) : mirrored ? R0 + 1 : -L0;
      const reaches = (list, gives) => { for (const [c, r] of list) { const far = dir > 0 ? c + 1 : -c, to = far > last ? far - gives : far; if (r < 0 && (gives < Infinity || far <= last)) rows[-1 - r] = Math.max(rows[-1 - r] ?? -Infinity, to); } };
      reaches(px, Infinity);
      for (const layer of layers) if (layer.px && !layer.of) reaches(layer.px, ever ? 0 : GIVES);
      free = Math.min(free, -1 - Math.max(...px.map(([, r]) => r)));
    }
    kept[name] = { rows, free };
    outlines.set(design, kept);
  }
  return kept[name];
}
// By how many whole pixels of its own something round comes closer to it than to the edge of its body: under a large head on thin legs there is room, before a tail there is less
// than none. `rounds`: what stands there, one above the other, in its pixels: { wide, tall (half of each), up (how high its middle is), blunt: as wide at its ends }. `low`: by how
// many of them it is lower than it is drawn. `leans`: so far it leans over to there, for each pixel up. `ever`: as above.
export function roomFor(me, dir, rounds, { low = 0, leans = 0, ever = false } = {}) {
  const widest = Math.max(...rounds.map(({ wide }) => wide));
  let touches = -Infinity;
  for (const [k, far] of outlineOf(me, dir, ever).rows.entries()) for (const { wide, tall, up, blunt } of far === undefined ? [] : rounds) {
    const off = Math.abs(k + 0.5 - low - up) / tall;
    if (off < 1) touches = Math.max(touches, far + leans * (k + 0.5) + (blunt ? wide : wide * Math.sqrt(1 - off * off)));
  }
  const room = touches === -Infinity ? 0 : me.shapes.normal.bw / 2 + widest - touches;
  return room < 0 ? Math.floor(room) : Math.max(0, Math.floor(room - 0.6));
}

// The boxes its body takes on the page with its middle at x on the ground at y, a row each, { l, t, r, b }: to that side as far as it is drawn there (`leans`: as above), to the other as far as anything of it reaches.
export function rowsOver(me, dir, x, y, { s = me.s, leans = 0 } = {}) {
  const behind = me.shapes.normal.bw / 2, ends = far => x + dir * far * s;
  return outlineOf(me, dir, true).rows.map((far, k) => { const a = ends(far + leans * (k + 0.5)), b = ends(-behind); return { l: Math.min(a, b), r: Math.max(a, b), t: y - (k + 1) * s, b: y - k * s }; }).filter(({ l }) => Number.isFinite(l));
}
// And what it needs besides on its way there, [] or [a box]: where it comes to a stop with its body in that box, or (`off`) where it sets out and goes by, from one end of that to the other. Whoever goes by rises a little: it hops, or
// flies in a low arc. And the way of one that can't walk may have loops in it (`loops`, half as high as they are: where it sets out, where it stops; a bee).
const RISES = 8;                                          // the most that anybody does, its pixels
export function wayBy(me, { l, t, r, b }, { s = me.s, off = false } = {}) {
  const design = designOf(me), way = walks(design) ? null : ownTravel(design).map(ability).find(one => one?.travel);
  const [sets, stops] = way?.loops ?? [0, 0], far = off ? sets : stops, high = off ? Math.max(RISES, 2 * far) : 2 * far;
  return high ? [{ l: l - far * s, t: t - high * s, r: r + far * s, b }] : [];
}

// ---------- its head and its mouth ----------
// The row of its drawing something on its head lies on, in the middle of that: between its ears, but on what stands up there, and never before its eyes (a mantis
// shrimp's; a snail's are far from the shell that things lie on).
const seats = new WeakMap();
function seatOf(body) {
  if (!seats.has(body)) {
    const { art, head, eyes } = body, c = (head.cols[0] + head.cols[1]) / 2, high = art.findIndex(row => /[^.]/.test(row.slice(Math.ceil(c - 1), Math.floor(c + 1) + 1)));
    seats.set(body, [c, Math.min(head.top, high < 0 ? head.top : high, ...(eyes?.at ?? []).filter(([col]) => col > head.cols[0] - 5 && col < head.cols[1] + 3).map(([, row]) => row))]);
  }
  return seats.get(body);
}
// Where that is on screen, wherever on its body its head is; on the hat, if it wears one.
export function onHead(me) {
  const { body } = designOf(me), { rig, shape, s } = me, hat = rig && rig.seatTop < rig.top ? rig.seatTop : null, top = row => me.y - me.jump + row * s;
  if (!body.head) return { x: me.x, y: top(hat ?? -shape.leg - shape.bh) };                      // (one that marks no head is all head)
  const q = pointOf(me, seatOf(body)), x = q.x - Math.round(me.x);
  if (hat !== null) return { x: me.x + x, y: top(hat) };
  // (Without its bob: a step doesn't shake what lies there. One that is drawn in several pictures by turns is lower in some, a jellyfish.)
  const col = Math.floor(x / s), drawn = body.cycle && rig ? Math.min(...rig.px.filter(([c]) => Math.abs(c - col) <= 1).map(([, r]) => r)) : -Infinity;
  return { x: me.x + x, y: Math.max(q.y - s / 2 - me.bob, Number.isFinite(drawn) ? top(drawn) : -Infinity) };
}
// The mouth of one without hands, on screen: where its design says that it is, else right under its nose. Null for one without, or behind glass.
export function mouthOf(me) {
  const { mouths, beak, nose, level, art } = designOf(me).body, at = mouths?.[0] ?? beak ?? (nose && [nose[0], nose[1] + 1]);
  return at && !level && !hasHands(me) && at[0] >= 1 && at[0] <= art[0].length - 2 ? bodyPoint(me, at) : null;
}

// ---------- its arms ----------
const mirrored = me => designOf(me).body.faces === 'right' && me.face < 0;
// Its arm that shows on that side of it, as a pose names it (L, R): one that is mirrored has the other one there, and one that is drawn with a single arm (Dino's near one) only that.
export function armOn(me, side) {
  const { body } = designOf(me), which = (side > 0) !== mirrored(me) ? 'R' : 'L';
  return armsKind(body) === 'block' && !isDrawn(body.arms, which) ? (which === 'L' ? 'R' : 'L') : which;
}
const isDrawn = (arms, which) => { const { missing, rows } = armOf(arms, which); return !missing && (!rows || rows.some(row => /[^.]/.test(row))); };
// Its arm on that side of it, if it turns to any angle, where it was last drawn: { which: as a pose names it, x, y: its shoulder on screen, long: from there to its end, thick: half
// of that (page pixels), angle: how it is turned on the screen (0: hanging down, then clockwise), turn(angle): what a pose says for one, full: that hand is never free }. Else null.
export function limbOf(me, side) {
  const { body } = designOf(me), { arms } = body;
  if (armsKind(body) !== 'block' || arms.lift) return null;
  // (Faced to the left it is mirrored, and so are its arms; one that lies on the pixels is told as it was before that.)
  const turned = mirrored(me), found = [];
  for (const { limb, of } of me.rig?.layers ?? []) {
    const one = limb ?? of;
    if (one?.kind === 'arm' && isDrawn(arms, one.which)) found.push({ which: one.which, x: limb || !turned ? one.pivot[0] : -one.pivot[0], y: one.pivot[1], angle: limb || !turned ? one.angle : -one.angle });
  }
  const [one] = found.sort((a, b) => (b.x - a.x) * side || (a.which === 'R' ? -side : side));
  if (!one) return null;
  const { length, width } = armOf(arms, one.which), way = (one.which === 'L') === turned ? -1 : 1;
  return { which: `arm${one.which}`, angle: one.angle, x: me.x + one.x * me.s, y: me.y - me.jump + one.y * me.s, long: (length - width / 2) * me.s, thick: width / 2 * me.s, turn: angle => way * angle, full: one.which === 'L' && !!arms.gripL };
}
