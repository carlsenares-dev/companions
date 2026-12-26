// One's hand in the snow: whoever presses into a thick hill and drags has a snowball under the pointer at once (takes() in ball.js), and it is rolled bigger on its way through the hill. What takes a press here the
// window behind doesn't get, so there is little of it, it is calm, and it gives way: a press that didn't move, a turn of the wheel or another button than the left was meant for what lies behind, and then
// that hill takes nothing for a while (runtime/README.md, Things that can be grabbed).
//
// There are always the same few things (`hills` of them), each of them one hill's as long as that is there: added again they would have forgotten that they gave way. A hill is a stretch of an edge on
// which so much snow is drawn that one can aim at it. It has two boxes at most, a low one over nearly all of it and one on top of that in its middle, within what is drawn, and away from whatever a person
// does at the edges of a window: its own (making it larger, its title bar) and every other one there, also one behind it. There are none while a window moves and for a moment after, and none at the bottom of the screen
// while one covers the whole page.
//
// They are worked out anew once in a while, and stay as they are as long as they are about right: the host is told of each change. A box that by then reaches over what is drawn, or that something else came to lie on, is
// held back until the next time. While a ball is in the hand all of them stay. The numbers are `press` in snow.js; a point there is so many page pixels (env.unit).
import { env, pick, rand } from '../core.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { SNOW } from '../abilities/snowball.js';
import { tallAt } from './field.js';

const FLOOR = 'floor';
const overlap = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

// `things`: the runtime's. `ball`: ball.js. inTheWay(heap, x1, x2): whether a snowman stands there; standing(): another number whenever that may have changed. covered(): whether a window covers the page. calm(): whether there is to be less motion.
export function createPress({ kind, things, ball, inTheWay = () => false, standing = () => 0, covered = () => false, calm = () => false }) {
  const own = kind.press, { hops, far } = kind.caught.stuck;
  let field = null, added = false;
  let mark = null, moved = 0, due = 0, stood = 0;        // the world as the snow saw it last (field.js), since when it has been like that, when the boxes are worked out again, and what stood there the last time
  // heap: whose snow it is, or null: this one has no hill now; from, to: its first column and the one after its last, in the numbers of the heap's pattern. boxes: [{ x, y, width, height }] or null; fits: those of
  // them that are within what is drawn, looked for when so many pictures of heaps had been made (`drawn`).
  const hills = Array.from({ length: own.hills }, (_, i) => {
    const hill = { heap: null, from: 0, to: 0, boxes: null, fits: null, drawn: -1 };
    return Object.assign(hill, { thing: { id: `snow-${i + 1}`, lets: true, front: false, box: () => boxesOf(hill), down: pt => down(hill, pt) } });
  });
  const points = n => n * env.unit;

  // ---------- where one can press ----------
  // How high the snow is drawn everywhere on column c (page pixels).
  function drawnOn({ strip: { fine, m } }, c) {
    let least = Infinity;
    for (let k = m * c; k < m * (c + 1); k++) least = Math.min(least, fine[k]);
    return least * field.S / m;
  }
  const isDrawn = ({ strip, n }) => !!strip && !strip.bare && strip.fine.length === strip.m * n;
  // Where a press on that edge is for a window: { l, t, r, b } each. The own one's ends are `ends` points wide; of all the others it is the title bar and a little on both sides of every edge.
  function kept(owner) {
    const wide = points(own.beside), ends = points(own.ends), all = [];
    for (const { id, l, t, r, b } of world.windowList()) {
      if (id === owner) all.push({ l: l - ends, t: t - ends, r: l + ends, b }, { l: r - ends, t: t - ends, r: r + ends, b });
      else all.push({ l: l - wide, t: t - wide, r: r + wide, b: t + points(own.title) }, { l: l - wide, t, r: l + wide, b: b + wide }, { l: r - wide, t, r: r + wide, b: b + wide }, { l, t: b - wide, r, b: b + wide });
    }
    return all;
  }
  // The ball where it lies or is held out: a press there is its own.
  function ballBox() {
    const has = ball.now();
    if (!has || has.state === 'flying' || has.state === 'rolling' || has.state === 'inHand') return null;
    // (One with somebody stuck in it hops about there: a press on it is theirs.)
    const R = (has.r + 1) * field.S, wide = R + (has.state === 'stuck' ? hops.at(-1) * far * field.S : 0);
    return { x: has.x - wide, y: has.y - R, width: 2 * wide, height: 2 * R };
  }
  // Another number whenever what stands in the snow may have changed.
  const changed = () => standing() + (ball.now()?.state === 'stuck' ? 0.5 : 0);
  // How high over the edge a box may get on each of its columns (page pixels): 0 where there can be none.
  function roomOn(heap) {
    const { S, W } = field, { n, x0, y, owner } = heap, room = new Float64Array(n), least = leastHigh(), low = y - points(own.above), has = ballBox();
    const near = kept(owner).filter(({ l, r, t, b }) => r > x0 && l < x0 + n * S && t < y && b > y - heap.max * S), side = owner === FLOOR ? points(own.ends) : 0;
    for (let c = 0; c < n; c++) {
      const l = x0 + c * S, r = l + S, high = drawnOn(heap, c), box = { x: l, y: y - high, width: S, height: high };
      if (high < least || l < side || r > W - side) continue;
      // (Under what hangs over the hill there may still be room.)
      let free = high;
      for (const one of near) if (one.l < r && one.r > l) free = Math.min(free, Math.max(0, y - one.b));
      if (free < least || y - free >= low || world.overIn(box) || (has && overlap(has, box)) || inTheWay(heap, l, r)) continue;
      room[c] = free;
    }
    return room;
  }
  const leastHigh = () => Math.max(own.deep * field.S, points(own.high));
  // The longest stretch of columns between `from` and `to` that have so much room: [first, the one after the last].
  function longest(room, from, to, least) {
    let best = [from, from];
    for (let a = from; a < to; a++) {
      let b = a;
      while (b < to && room[b] >= least) b++;
      if (b - a > best[1] - best[0]) best = [a, b];
      a = b;
    }
    return best;
  }
  // The hills in a stretch of columns, as [first, the one after the last]: two where it goes down between them to less than that share (`valley`) of the lower one.
  function hillsIn(room, from, to) {
    if (from === to) return [];
    const right = new Float64Array(to - from);
    let high = 0, least = own.valley, at = 0;
    for (let c = to - 1; c >= from; c--) right[c - from] = high = Math.max(high, room[c]);
    high = 0;
    for (let c = from; c < to; c++) { high = Math.max(high, room[c]); const part = room[c] / Math.min(high, right[c - from]); if (part < least) { least = part; at = c; } }
    return at ? [...hillsIn(room, from, at), ...hillsIn(room, at, to)] : [[from, to]];
  }
  // The boxes of a hill, the lower one first: of all pairs, one on top of the other, the one that covers most of it, or a single one that covers hardly less. On the grid, and never further out than there is room.
  function boxesIn({ x0, y }, room, from, to) {
    const { S } = field, grid = points(own.grid), out = v => Math.ceil(v / grid) * grid, back = v => Math.floor(v / grid) * grid, peak = room.slice(from, to).reduce((a, b) => Math.max(a, b)), bottom = back(y - points(own.above)), levels = [];
    for (let top = out(y - peak); top <= y - leastHigh(); top += grid) {
      const [a, b] = longest(room, from, to, y - top), l = out(x0 + (a + own.inside) * S), r = back(x0 + (b - own.inside) * S);
      if (top < bottom && r - l >= points(own.wide)) levels.push({ x: l, y: top, width: r - l });
    }
    let best = [], most = 0;
    const tries = (...these) => { const size = these.reduce((sum, { width, y: top }, i) => sum + width * ((i ? these[0].y : bottom) - top), 0) * (these[1] ? own.enough : 1); if (size > most) { most = size; best = these; } };
    levels.forEach((low, i) => {
      tries(low);
      for (const high of levels.slice(0, i)) if (high.x >= low.x && high.x + high.width <= low.x + low.width) tries(low, high);
    });
    return best.map((box, i) => ({ ...box, height: (i ? best[0].y : bottom) - box.y }));
  }
  const sizeOf = boxes => boxes.reduce((sum, { width, height }) => sum + width * height, 0);
  // All hills on the page, the largest first.
  function look() {
    const all = [];
    for (const heap of field.heaps.values()) {
      if (heap.goneAt != null || !isDrawn(heap) || (heap.owner === FLOOR && covered())) continue;
      const room = roomOn(heap);
      for (let a = 0; a < heap.n; a++) {
        let b = a;
        while (b < heap.n && room[b]) b++;
        for (const [from, to] of hillsIn(room, a, b)) {
          const boxes = boxesIn(heap, room, from, to);
          if (boxes.length) all.push({ heap, room, from: heap.first + from, to: heap.first + to, boxes });
        }
        a = b;
      }
    }
    return all.sort((a, b) => sizeOf(b.boxes) - sizeOf(a.boxes));
  }
  // Each keeps its hill, whatever that looks like by now; those without one get the largest that are left.
  function workOut() {
    const left = look(), shared = (one, { heap, from, to }) => (one.heap === heap ? Math.min(one.to, to) - Math.max(one.from, from) : 0);
    for (const hill of hills) {
      if (!hill.heap) continue;
      const its = left.reduce((best, one) => (shared(one, hill) > (best ? shared(best, hill) : 0) ? one : best), null);
      if (its) { left.splice(left.indexOf(its), 1); is(hill, its); } else Object.assign(hill, { heap: null, boxes: null });
    }
    for (const hill of hills) if (!hill.heap && left.length) is(hill, left.shift());
  }
  // (The boxes it has are as good: there is room for them, and the new ones would be hardly any larger, or in the same place but for a step of the grid.)
  function is(hill, { heap, room, from, to, boxes }) {
    const near = (a, b) => Math.abs(a - b) <= points(own.grid) + 1e-6, sides = ({ x, y, width, height }) => [x, y, x + width, y + height], had = hill.boxes;
    const same = had?.length && had.every(box => within(heap, box, c => room[c])) && (sizeOf(had) >= own.enough * sizeOf(boxes) || (had.length === boxes.length && had.every((box, i) => sides(box).every((at, k) => near(at, sides(boxes[i])[k])))));
    Object.assign(hill, { heap, from, to }, !same && { boxes, drawn: -1 });
  }
  // Whether the snow is as high as the box everywhere under it: high(c), in page pixels.
  function within(heap, { x, y, width }, high) {
    for (let c = Math.floor((x - heap.x0) / field.S + 1e-6); heap.x0 + c * field.S < x + width - 1e-6; c++) if (c < 0 || c >= heap.n || heap.y - high(c) > y + 1e-6) return false;
    return true;
  }
  // The boxes as the snow is drawn now. As it settles and melts it sinks a little in many pictures, and they sink with it until they are worked out again: were they gone for as much as a frame, a pointer that rests there would have to
  // leave the hill first (runtime/things.js). Where hardly anything is left there is none.
  function fitting(hill) {
    if (hill.drawn === field.drawn) return hill.fits;
    const { heap, boxes } = hill, grid = points(own.grid), fits = [];
    hill.drawn = field.drawn;
    if (!isDrawn(heap)) return hill.fits = null;
    for (const box of boxes) {
      const y = Math.max(box.y, Math.ceil((heap.y - lowest(heap, box)) / grid - 1e-6) * grid), bottom = fits.length ? fits[0].y : box.y + box.height;
      if (bottom - y >= grid) fits.push(y === box.y && bottom === box.y + box.height ? box : { ...box, y, height: bottom - y });
    }
    return hill.fits = fits;
  }
  // How high the snow is drawn everywhere under that box (page pixels).
  function lowest(heap, { x, width }) {
    let least = Infinity;
    for (let c = Math.floor((x - heap.x0) / field.S + 1e-6); heap.x0 + c * field.S < x + width - 1e-6; c++) least = Math.min(least, c < 0 || c >= heap.n ? 0 : drawnOn(heap, c));
    return least;
  }
  // Asked once in a frame, when all is drawn.
  function boxesOf(hill) {
    if (!hill.boxes || ball.now()?.state === 'inHand') return hill.boxes;
    const boxes = fitting(hill), has = ballBox(), free = one => !world.overIn(one) && !(has && overlap(has, one));
    return !boxes || boxes.every(free) ? boxes : boxes.filter(free);
  }

  // ---------- pressed ----------
  function down({ heap, thing }, pt) {
    let hand = null, moves = false;
    // (A host can tell of the release before the last moves.)
    function move(at) {
      if (!moves && Math.hypot(at.x - pt.x, at.y - pt.y) >= points(own.begins)) { moves = true; hand = ball.takes(pt, heap); if (!hand) puff(heap, pt); }
      hand?.move(at);
    }
    return {
      move,
      up(at) { move(at); if (hand) hand.up(at); else if (!moves) { puff(heap, pt); things.lets(thing); } },
      cancel() { hand?.cancel(); },
    };
  }
  // A little of it jumps up from the top of the hill there, and that is all.
  function puff(heap, { x }) {
    if (calm()) return;
    const { S } = field, y = heap.y - tallAt(heap, Math.floor((x - heap.x0) / S)) * S;
    for (let i = 0; i < own.puff; i++) fx.emit({ kind: 'square', x: x + rand(-2.5, 2.5) * S, y, vx: rand(-9, 9) * S, vy: -rand(9, 22) * S, g: 90 * S, life: rand(260, 420), size: rand(0.5, 1), color: pick(SNOW), fade: 1 });
  }

  return {
    // Each frame, after the ball has moved.
    step(at, snow) {
      if (!added) { for (const { thing } of hills) things.add(thing); added = true; }
      if (field !== snow) { field = snow; mark = null; for (const hill of hills) Object.assign(hill, { heap: null, boxes: null }); }
      if (field.mark !== mark) { mark = field.mark; moved = at; }
      if (at - moved < kind.windows.still) { for (const hill of hills) hill.boxes = null; due = at; return; }
      if (ball.now()?.state === 'inHand') { due = at; return; }
      // (Where a ball has just been set down it takes the press, and no hill does any more.)
      if (at < due && stood === changed()) return;
      due = at + own.every; stood = changed();
      workOut();
    },
    // Whether there is a hill at x that can be pressed into, whether it gave way just now or not: nobody rubs there (rub.js).
    isHill: (heap, x) => hills.some(hill => hill.heap === heap && hill.boxes?.some(box => x >= box.x && x <= box.x + box.width)),
    clear() { field = null; added = false; for (const hill of hills) Object.assign(hill, { heap: null, boxes: null }); },
  };
}
