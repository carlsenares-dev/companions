// A line of squares under way (Ninety, the snake). Standing, it's a drawing like any other. As soon as it goes
// somewhere it's what it is: a line of squares, its head in front, and every square goes exactly where the one before it
// has been, straight on or round a right angle, a square at a time and nothing in between. Here is that line drawn, and
// the ways for it to go. For its moves (gridwalk, rightangles, tailbite, framed, boxedin, squarecurl). Not an ability itself.
//
//   const line = asLine(me, here);                        // a prop, lying as it stands; it itself isn't seen meanwhile
//   await line.go(g, [...outOf(me, here, 1), ...straight(a, b, s), ...into(there, 1, s)], 120);
//   line.done(1);                                         // it stands there now, coming from the left
//
// A way is a list of places, each a function that says where that is on screen by now ([x, y], the middle of a square), so
// that a window dragged about takes it along. `here` and `there` give its feet ({ x, y }).

import { wait, tick, clamp, rand } from '../core.js';
import { buildCompanion } from '../rig.js';
import { evilLook } from '../skins.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { designOf } from './weapons.js';

export const CELL = 4;                    // from a square to the next (its pixels: three and the joint)
export const BODY = 6;                    // squares it has behind its head
const LOW = -1.5;                         // the middle of a square on the ground
// Its squares as it stands, from its tail to its head, from its feet; coming from the right it lies the other way round.
const STANDS = [[-5.5, LOW], [-1.5, LOW], [2.5, LOW], [6.5, LOW], [6.5, -5.5], [2.5, -5.5], [2.5, -9.5]];
const flip = (x, turned) => (turned ? 1 - x : x);
export const turnedNow = me => me.pose.form === 'turned';

// The place x, y (its pixels) from the feet at at().
export const spot = (at, x, y, s) => () => { const q = at(); return [q.x + x * s, q.y + y * s]; };
// From the place a to the place b in whole steps, a itself left out.
export function straight(a, b, s) {
  const [ax, ay] = a(), [bx, by] = b(), n = Math.round(Math.hypot(bx - ax, by - ay) / (CELL * s));
  return Array.from({ length: n }, (_, k) => () => { const [x0, y0] = a(), [x1, y1] = b(), t = (k + 1) / n; return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; });
}
// A way through these corners, from its first place (left out) to its last.
export const corners = (list, s) => list.slice(1).flatMap((b, k) => straight(list[k], b, s));
// From where it stands off to one side (dir), clear of its own squares, and down to the ground (or, high: not down).
// Down it goes two squares on, on either side: its head is on the ground before its tail leaves it.
export const EXIT = dir => (dir > 0 ? 10.5 : -9.5);
export function outOf(me, at, dir, high = false) {
  const s = me.s, x0 = flip(2.5, turnedNow(me)), x1 = EXIT(dir), down = x0 + 2 * CELL * dir;
  const way = high ? [[x1, -9.5]] : [[down, -9.5], [down, LOW], [x1, LOW]];
  return corners([[x0, -9.5], ...way].map(([x, y]) => spot(at, x, y, s)), s);
}
// The last part of a way: along the ground from the place `from`, going dir, and up into how it stands at at().
export function into(from, at, dir, s) {
  const [x3, x2] = [flip(6.5, dir < 0), flip(2.5, dir < 0)];
  return corners([from, spot(at, x3, LOW, s), spot(at, x3, -5.5, s), spot(at, x2, -5.5, s), spot(at, x2, -9.5, s)], s);
}

const SQUARE = [-1, 0, 1].flatMap(r => [-1, 0, 1].map(c => [c, r]));
// lying: where its squares are to begin with, from its tail to its head, if it doesn't stand (its pixels from its feet).
export function asLine(me, at, lying = null, { turned = turnedNow(me), view = 'front', face = 1, elbows = false } = {}) {
  const s = me.s;
  let light = null;
  const unseen = c => (props.has(line) ? '#00000000' : c), hide = () => { if (me.tint !== unseen) { light = me.tint; me.tint = unseen; } };
  const line = {
    kind: 'snakeline', owner: me, way: (lying || STANDS.map(([x, y]) => [flip(x, turned), y])).map(([x, y]) => spot(at, x, y, s)), head: STANDS.length - 1, long: BODY,
    // blink: not seen for a moment. eyes: a look of its own.
    blink: false, eyes: null, scale: null,
    place: k => (k >= 0 && k < line.way.length ? line.way[k]() : null),
    // The square `i` of its body (0: the one behind its head) is there.
    square: i => line.place(line.head - 1 - i),
    drawFront(now) {
      hide();
      if (line.blink) return;
      const z = line.scale ?? me.s, look = me.evil ? evilLook(me.design, me.look) : me.look, put = (px, x, y) => blit(px, Math.round(x), Math.round(y), z, now, look, light);
      const at = line.place(line.head);
      for (let i = line.long - 1; i >= 0; i--) {
        const p = line.square(i), q = i ? line.square(i - 1) : at;
        if (!p) continue;
        // The joint to the one before it (all the way there: a way isn't always in whole squares), then the square itself.
        const across = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]), far = across ? q[0] - p[0] : q[1] - p[1], n = Math.round(Math.abs(far) / z);
        put(Array.from({ length: n }, (_, k) => (k + 1) * Math.sign(far)).flatMap(d => [-1, 0, 1].map(k => (across ? [d, k, '@g'] : [k, d, '@g']))), p[0] - z / 2, p[1] - z / 2);
        if (elbows) {
          const d = across ? q[1] - p[1] : q[0] - p[0];
          put(Array.from({ length: Math.round(Math.abs(d) / z) }, (_, k) => k * Math.sign(d)).flatMap(step =>
            [-1, 0, 1].map(k => across ? [k, step, '@g'] : [step, k, '@g'])),
          (across ? q[0] : p[0]) - z / 2, (across ? p[1] : q[1]) - z / 2);
        }
        put(SQUARE.map(([c, r]) => [c, r, i % 2 ? '@L' : '@G']), p[0] - z / 2, p[1] - z / 2);
      }
      const rig = buildCompanion(designOf(me), { ...me.pose, variant: null, form: null, eyes: line.eyes || me.pose.eyes, sit: false, breath: false,
        outfit: me.outfit, eyeColors: look.eyes, extra: look.extra, view, face, ...me.shapes.normal }, now);
      // Its head sits a little to the side of its neck while it stands; under way it's right over its place.
      const off = line.headOffset ?? (!lying && line.head === STANDS.length - 1 ? headOver(turned ? -1 : 1) : line.end && line.head === line.way.length - 1 ? line.end : 0);
      put(rig.px.filter(q => q[1] < -8), at[0] + (off - 0.5) * z, at[1] + 9.5 * z);
    },
    // It itself is where its head is, also while that waits somewhere and its window is dragged about.
    be() { const [x, y] = line.place(line.head); me.x = x; me.y = y - LOW * z(me, line); },
    async stay(g) { while (props.has(line)) { line.be(); await tick(g); } },
    // It goes that way, `ms` a square; each(k) after every step.
    async go(g, way, ms, each) {
      if (!line.stays) { line.stays = true; line.stay(g).catch(() => {}); }
      line.way.push(...way);
      for (let k = 0; k < way.length; k++) {
        const [x0, y0] = line.place(line.head), [x, y] = line.place(++line.head);
        line.be();
        line.eyes = Math.abs(x - x0) > Math.abs(y - y0) ? (x > x0 ? 'right' : 'left') : y > y0 ? 'down' : 'up';
        each?.(k);
        await wait(ms, g);
      }
    },
    // It has bitten itself: it flickers, and what it had grown falls off it.
    async crash(g, short = BODY) {
      line.eyes = 'wide';
      for (let k = 0; k < 3; k++) { await wait(130, g); line.blink = true; await wait(110, g); line.blink = false; }
      const look = me.look;
      for (let i = line.long - 1; i >= short; i--) {
        const p = line.square(i);
        if (p) fx.emit({ kind: 'square', x: p[0], y: p[1], vx: rand(-7, 7) * s, vy: -rand(3, 11) * s, g: 46 * s, life: rand(520, 800), size: 3, color: look.color(i % 2 ? '@L' : '@G', 0, 0, 0), shrink: true });
        line.long = i;
        await wait(38, g);
      }
    },
    // dir: which way it came, so how it lies now.
    done(dir) {
      props.delete(line);
      if (me.tint === unseen) me.tint = null;
      if (dir) me.pose.form = dir < 0 ? 'turned' : null;
    },
  };
  props.add(line);
  hide();
  return line;
}
const z = (me, line) => line.scale ?? me.s;

// Where its head ends up beside its neck once it stands, for line.end.
export const headOver = dir => flip(0.5, dir < 0) - flip(2.5, dir < 0);

// ---------- a dot ----------
// The square it's after, blinking; at() is the place it's in.
export function dotProp(me, at, color = '@R', blink = true) {
  const D = { kind: 'dot', owner: me, big: 1, draw(now) {
    const s = me.s, [x, y] = at();
    if (blink && now % 460 > 360) return;
    blit(D.big < 1 ? [[0, 0, color]] : SQUARE.map(([c, r]) => [c, r, color]), Math.round(x - s / 2), Math.round(y - s / 2), s, now, me.look);
  } };
  props.add(D);
  return D;
}
export const eaten = (me, at, colors) => { const [x, y] = at(); fx.burst(x, y, me.s, colors, 5, 8, 10, 260); };
export const stepOf = (steps, all, lo, hi) => clamp(all / Math.max(1, steps), lo, hi);
