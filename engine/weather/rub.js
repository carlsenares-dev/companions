// A snowball of one's own: whoever rubs the pointer to and fro through the snow on an edge, with no button down, gets one. From the first turn on there is a track in the snow and specks fly up; after the
// third stroke a ball rolls together beside where the pointer went, and lies there like any other (ball.js), to be taken and thrown.
//
// The pointer is the person's: nothing ever hangs at it that they didn't press on. Going across the snow, along it once, up and down at the edge for a window's size, or with a button down (a drag of whatever
// is there) changes nothing. The ball rolls together beside the pointer's way, and one that comes to lie under the pointer all the same can't be taken before that has left it (runtime/things.js): a click right after the
// rubbing is for what is there.
//
// That is for snow that lies thinly. Where a hill can be pressed into (press.js) nobody has to rub, and the pointer going across it changes nothing.
//
// The strokes are read from the way the pointer went (engine/pointer.js), not from where it is in each frame: a host may draw few of those while snow only lies. The numbers are `rub` in snow.js.
import { clamp, pick, rand } from '../core.js';
import { clockNow } from '../clock.js';
import { eachPlace, pointerAt, restingFor } from '../pointer.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { SNOW } from '../abilities/snowball.js';
import { columnAt, seenAt, take } from './field.js';

// `ball`: ball.js. upToNow() brings the field to this moment. inTheWay(heap, x1, x2): whether a snowman stands there. isHill(heap, x): whether there is a hill to press into. calm(): whether there is to be less motion.
export function createRub({ kind, ball, cast, upToNow, inTheWay = () => false, isHill = () => false, calm = () => false }) {
  const own = kind.rub, size = kind.ball.size;
  let field = null, heap = null;                         // the snow, and which heap it goes through now
  let last = null;                                       // the column it left its track in last, while it rubs
  let went = 0;                                          // columns since the last speck
  let wants = null;                                      // a ball that is about to roll together: { heap, x, to, since }
  let over = 0;                                          // when the last one was done: strokes from before that don't count for another
  // The strokes it went last, the newest first: how many columns long each is, how many there are (up to one more than are asked for: the newest may have only just begun), and between where
  // and where. dir: which way the newest one goes; end, at: where the one that is looked at ended, and how far back that is. (Kept: it's asked in every frame.)
  const way = { n: 0, long: new Array(own.strokes + 1).fill(0), left: 0, right: 0, dir: 0, end: 0, at: 0 };

  // Whether a place is in the snow of that heap or right above it.
  function inSnow(one, x, y) {
    const above = own.above + (last === null ? 0 : own.strokes * own.track);        // (it is lower there by its own track)
    return y < one.y && columnAt(field, one, x) >= 0 && !isHill(one, x) && y >= one.y - (seenAt(field, one, x) + above) * field.S;
  }
  function heapAt({ x, y }) {
    for (const one of field.heaps.values()) if (one.goneAt == null && x >= one.x0 && inSnow(one, x, y)) return one;
    return null;
  }
  // One place further back: on in the same stroke, or, once it goes the other way by a turn, the end of the one before it.
  function back(x, y) {
    if (!inSnow(heap, x, y)) return false;
    way.left = Math.min(way.left, x); way.right = Math.max(way.right, x);
    const turn = own.turns * field.S;
    if (!way.n) {                                        // (a hand is never quite still: it goes some way when it has gone as far as a turn)
      if (way.right - way.left < turn) return true;
      way.n = 1; way.dir = x === way.left ? 1 : -1; way.end = way.dir > 0 ? way.right : way.left; way.at = x;
    } else {
      const dir = way.n % 2 ? way.dir : -way.dir;        // (which way that one goes)
      if ((x - way.at) * dir <= 0) way.at = x;
      else if ((x - way.at) * dir >= turn) {
        if (way.n === way.long.length) return false;
        way.n++; way.end = way.at; way.at = x;
      }
    }
    way.long[way.n - 1] = Math.abs(way.end - way.at) / field.S;
    return true;
  }
  function strokes(p) {
    way.n = 0; way.left = way.right = way.at = p.x;
    way.long.fill(0);
    eachPlace(back, Math.min(own.within, clockNow() - over), own.after);
  }
  // Whether it has turned round after a stroke, and is on its way back; and whether so many strokes came one after the other (the newest one can be the next already).
  const isWide = i => way.long[i] >= own.wide, turned = () => (isWide(1) && way.long[0] >= own.begins) || (isWide(1) && isWide(2));
  function rubbed() {
    for (let i = 0, n = 0; i < way.long.length; i++) { n = isWide(i) ? n + 1 : 0; if (n === own.strokes) return true; if (i && !n) return false; }
    return false;
  }

  // It leaves its track from the column it was in to where it is now.
  function track(x) {
    const { S } = field, c = clamp(Math.floor((x - heap.x0) / S), 0, heap.n - 1);
    if (last === null) last = c;
    if (c === last) return;
    upToNow();
    const to = Math.sign(c - last);
    for (let k = last; k !== c; k += to) {
      const at = heap.x0 + (k + 0.5) * S, lies = heap.show[k] ? heap.h[k] : 0;
      if (lies <= own.leaves) continue;
      take(field, heap, at, Math.min(own.track, lies - own.leaves));
      if (++went >= own.specks && !calm()) { went = 0; speck(at, heap.y - lies * S, to); }
    }
    last = c;
    if (heap.dirty) heap.waits = false;                  // (right under the person's eyes: it shows at once)
  }
  function speck(x, y, to) {
    const { S } = field;
    fx.emit({ kind: 'square', x, y, vx: (to * rand(4, 16) + rand(-5, 5)) * S, vy: -rand(10, 26) * S, g: 90 * S, life: rand(260, 420), size: rand(0.5, 1), color: pick(SNOW), fade: 1 });
  }

  // How much lies there on average where it went.
  function depth() {
    const { S } = field, from = Math.max(0, Math.floor((way.left - heap.x0) / S)), to = Math.min(heap.n - 1, Math.floor((way.right - heap.x0) / S));
    let sum = 0;
    for (let c = from; c <= to; c++) if (heap.show[c]) sum += heap.h[c];
    return sum / Math.max(1, to - from + 1);
  }
  // Where the ball is to lie: past the end of the last stroke, or else on its other side; where all the way it rolls shows, on the screen and with nothing in the way. { x, to } or null.
  function place() {
    const { S, W } = field, R = size * S, off = R + own.beside * S, dir = way.dir;
    const free = (x1, x2) => !cast().some(({ bbox: b, anchor }) => b && anchor && b.r > x1 && b.l < x2 && b.b > heap.y - 2 * R && b.t < heap.y);
    for (const alone of [true, false]) for (const to of [dir, -dir]) {      // (rather where nobody stands)
      const x = (to > 0 ? way.right : way.left) + to * off, from = x + to * own.along * S;
      if (Math.min(x, from) - R < 0 || Math.max(x, from) + R > W || heap.y - 2 * R < (world.ceiling() ?? 0)) continue;
      if (alone && !free(Math.min(x, from) - R, Math.max(x, from) + R)) continue;
      if ([x - R / 2, x, x + R / 2, from].every(at => columnAt(field, heap, at) >= 0) && !inTheWay(heap, Math.min(x, from) - R, Math.max(x, from) + R)) return { x, to: -to };
    }
    return null;
  }
  // Enough of it. A ball that lies there gets larger by it; any other one makes room for a new one.
  function done() {
    over = clockNow(); last = null; went = 0;
    const has = ball.now();
    if (has && has.state !== 'lying' && !ball.full()) return;      // (somebody has one for them, or it is on its way)
    if (!ball.full() && has?.on?.heap === heap && Math.min(Math.abs(has.x - way.left), Math.abs(has.x - way.right)) <= own.near * field.S) { ball.fatter(own.grows); return; }
    const at = place();
    if (!at) return;
    if (!ball.frees()) ball.crumble();                   // (whoever is in it is out at once)
    wants = { heap, ...at, since: over };
  }
  // As soon as the old one is gone. (It has a moment for that: a click can still come for it.)
  function forms() {
    const { x, to, since } = wants, there = field.heaps.get(wants.heap.owner) === wants.heap && wants.heap.goneAt == null;
    if (!ball.now() && there) { upToNow(); ball.form(wants.heap, x, to, { along: own.along, ms: own.forms }); }
    else if (there && clockNow() - since < own.within) return;
    wants = null;
  }

  return {
    step(snow) {
      field = snow;
      if (wants) forms();
      const p = restingFor() <= own.lasts ? pointerAt() : null;
      heap = p && heapAt(p);
      if (!heap) { last = null; return; }
      strokes(p);
      if (!turned()) { last = null; return; }
      if (last === null && depth() < own.deep) return;   // (as it begins: what it takes itself doesn't count against it)
      track(p.x);
      if (rubbed()) done();
    },
    // While it leaves its track, and until its ball has begun to roll together, every frame counts.
    busy: () => last !== null || wants !== null,
    clear() { field = heap = last = wants = null; },
  };
}
