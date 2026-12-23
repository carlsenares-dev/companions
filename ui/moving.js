// Companions that move on the spot, for a page of the menu where somebody picks one of a few: those with legs walk, those
// without hop, a floating one rises and sinks, and all blink now and then. It's how they get about, not their own moves.
//
//   const moving = movingPictures([{ canvas, design }, ...])
//       canvas: a new one for each. Its width and height say how large it stands in the page; it gets as many pixels as the
//       screen has there. They all stand on one line and at one scale, the largest that has room for everyone's moves, so a
//       small companion is small beside a large one. One that can't be drawn leaves its canvas empty.
//   moving.point(i)      the pointer or the keyboard is on that one, null: on none. With less motion set in the system all
//                        stand, and only that one moves
//   moving.rest(on)      all stand and nothing is drawn (something lies over them), until rest(false)
//   moving.stop()        the end: what was drawn last stays in the canvases
//
// Two seconds each moves and one second it stands, a second after its neighbor. The time is their own, not the engine's clock:
// that one belongs to a runtime, and in the settings window none runs. It stands while nothing moves and while the page is hidden.
import { env } from '../engine/core.js';
import { drawCompanion, holdIdle, idleIsHeld, makeCompanion } from '../engine/companion.js';
import { whenLost } from './lost.js';

const MOVES = 2000, STANDS = 1000, APART = 1000;               // ms
const STEP = 110, HOP = 500, HIGH = 3, FLOAT = 2;               // STEP: ms a step takes, as in engine/travel.js. HOP: ms. HIGH, FLOAT: how far up, in squares of the drawing
const BLINKS = 3900, SHUT = 130;                                // ms
const LONGEST = 100;                                            // ms one frame can count for: after a while without any they go on where they were
const EDGE = 1;                                                 // squares that stay free on every side

// How each kind moves: at(ms) while it does, { legs, shape, up } with up in squares. all: each way it looks on the way, highest.
const STAND = { legs: 'stand', shape: 'normal', up: 0 };
const KINDS = {
  walks: {
    at: ms => (Math.floor(ms / STEP) % 2 ? { legs: 'walkB', shape: 'normal', up: 0.4 } : { legs: 'walkA', shape: 'normal', up: 0 }),
    all: [{ legs: 'walkA', shape: 'normal', up: 0 }, { legs: 'walkB', shape: 'normal', up: 1 }],
  },
  hops: {
    at(ms) {
      const part = (ms % HOP) / HOP;
      if (part < 0.2) return { ...STAND, shape: 'squash' };
      const air = (part - 0.2) / 0.66;
      return air < 1 ? { legs: 'stand', shape: air < 0.4 ? 'stretch' : 'normal', up: HIGH * 4 * air * (1 - air) } : STAND;
    },
    all: [{ ...STAND, shape: 'squash' }, { ...STAND, shape: 'stretch', up: HIGH }],
  },
  floats: { at: ms => ({ ...STAND, up: FLOAT * (1 - Math.cos(2 * Math.PI * ms / MOVES)) / 2 }), all: [{ ...STAND, up: FLOAT }] },
};
const kindOf = ({ body: { legs } }) => KINDS[legs?.style !== 'none' ? 'walks' : legs.length > 0 ? 'floats' : 'hops'];

export function movingPictures(list) {
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null, scratch = document.createElement('canvas').getContext('2d');
  let time = 0, last = 0, frame = 0, pointed = null, since = 0, rests = false, over = false, density = null;   // since: when the pointer came to it
  const all = list.map(({ canvas, design }, i) => {
    const one = { canvas, i, size: [canvas.width, canvas.height], me: null, kind: null, box: null, pixels: null, at: null, drawn: null };
    for (const [n, side] of ['width', 'height'].entries()) canvas.style[side] = `${one.size[n]}px`;
    attempt(one, () => { one.me = makeCompanion(design, 1); one.kind = kindOf(design); one.box = roomOf(one); });
    return one;
  });
  const drawable = () => all.filter(({ me }) => me);

  function attempt(one, does) { try { does(); } catch (error) { console.error(error); one.me = null; } }
  // As it looks in a way, at its place, into a context. The same look is always the same picture: nothing about it moves by itself.
  function paint({ me }, ctx, { legs, shape, blink = false }, x, y) {
    const before = env.ctx, held = idleIsHeld();
    Object.assign(me, { x, y, shape: { ...me.shapes[shape] } });
    Object.assign(me.pose, { legs, blink });
    env.ctx = ctx;
    holdIdle(true);
    try { drawCompanion(me, 0); } finally { env.ctx = before; holdIdle(held); }
  }
  // The room it needs around its feet for all it does, in squares.
  function roomOf(one) {
    const boxes = [STAND, ...one.kind.all].map(way => { paint(one, scratch, way, 0, 0); const { l, r, t, b } = one.me.bbox; return { l, r, t: t - way.up, b }; });
    return { l: Math.min(...boxes.map(box => box.l)) - EDGE, r: Math.max(...boxes.map(box => box.r)) + EDGE, t: Math.min(...boxes.map(box => box.t)) - EDGE, b: Math.max(...boxes.map(box => box.b)) + EDGE };
  }

  // ---------- on the screen ----------
  // A whole number of the screen's pixels for each square, so the edges are sharp.
  function layOut() {
    const ratio = globalThis.devicePixelRatio || 1, theirs = drawable(), below = Math.max(...theirs.map(({ box }) => box.b));
    for (const one of theirs) one.pixels = one.size.map(px => Math.max(1, Math.round(px * ratio)));
    const s = Math.max(1, Math.floor(Math.min(...theirs.map(({ box, pixels: [w, tall] }) => Math.min(w / (box.r - box.l), tall / (below - box.t))))));
    for (const one of theirs) {
      const { me, box, pixels: [w, tall] } = one;
      me.s = s;
      one.at = [Math.round((w - (box.l + box.r) * s) / 2), tall - Math.ceil(below * s)];
      one.drawn = null;
    }
  }
  function draw(one) {
    const { me, canvas, at: [x, y], pixels } = one, way = wayOf(one), up = Math.ceil(way.up * me.s), key = `${way.legs} ${way.shape} ${up} ${way.blink}`;
    if (one.drawn === key) return;
    one.drawn = key;
    attempt(one, () => {
      [canvas.width, canvas.height] = pixels;                   // (empties it, and what is set on it is really set: engine/lost.js)
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      paint(one, ctx, way, x, y - up);
    });
  }
  const isCalm = () => !!calm?.matches, moves = ({ i }) => !rests && (!isCalm() || pointed === i);
  function wayOf(one) {
    if (!moves(one)) return { ...STAND, blink: false };
    const ms = isCalm() ? time - since : time + one.i * APART, turn = ms % (MOVES + STANDS);
    return { ...(turn < MOVES ? one.kind.at(turn) : STAND), blink: (ms + BLINKS / 2) % BLINKS < SHUT };
  }

  // ---------- time ----------
  function step(now = performance.now()) {
    frame = 0;
    time += Math.min(LONGEST, Math.max(0, now - last));
    last = now;
    show();
  }
  function show() {
    if (over) return;
    for (const one of drawable()) draw(one);
    if (!frame && document.visibilityState !== 'hidden' && drawable().some(moves)) { last = performance.now(); frame = requestAnimationFrame(step); }
  }
  function halt() { cancelAnimationFrame(frame); frame = 0; }
  const turned = () => { if (document.visibilityState === 'hidden') halt(); else show(); };
  const again = () => { layOut(); show(); };
  // Zoomed, or on a screen with other pixels: a new question each time, because it asks for one value.
  function watchDensity() {
    density?.removeEventListener('change', watchDensity);
    density = globalThis.matchMedia?.(`(resolution: ${globalThis.devicePixelRatio || 1}dppx)`) ?? null;
    density?.addEventListener('change', watchDensity);
    again();
  }

  calm?.addEventListener('change', show);
  document.addEventListener('visibilitychange', turned);
  const unheard = whenLost(again);
  watchDensity();
  return {
    point(i) { if (pointed !== i) { pointed = i; since = time; show(); } },
    rest(on) { rests = on; if (on) halt(); show(); },
    stop() {
      over = true;
      halt();
      unheard();
      calm?.removeEventListener('change', show);
      density?.removeEventListener('change', watchDensity);
      document.removeEventListener('visibilitychange', turned);
    },
  };
}
