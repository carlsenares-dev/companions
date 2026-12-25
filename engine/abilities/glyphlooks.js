// A letter come alive (Glyph): which of its looks shows which character, turning from one into
// another (a quick flip, like the letters of a split-flap board), a text caret, and little letter
// tiles to spell with. Not an ability itself: what Glyph's moves share.
//
// Its letter is a look of its design shown with pose.variant: resetPose (standing up, arriving
// somewhere) turns it back into its own A, so a move cut short never leaves it another letter.
// (Its eyes going wide shows its "!" by itself: "wide" in its eyes.)

import { env, wait, animate, rand } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawPill, popIn, unitOf } from './badge.js';

// Its looks by character: its own A, and the moods it shows ("!" surprised, "?" puzzled, "Z"
// sleepy, a little "z" asleep, "X" fighting, a heart in love). Its "!" without the dot is the look
// "nodot" (Bit stands in for the dot: dotbit.js).
export const LOOK = { 'A': null, '!': 'exclaim', '?': 'question', 'Z': 'sleepy', 'z': 'asleep', 'X': 'cross', '♥': 'heart' };

// It's that letter from now on, at once ('A': its own again).
export function setLetter(me, ch) { me.pose.variant = LOOK[ch] ?? null; }

// Its size now, `bw` columns by `bh` rows, kept there (the morph doesn't pull it back).
export function sizeTo(me, bw, bh) {
  const base = me.view === 'side' ? me.shapes.side : me.shapes.normal;
  me.shape = { bw: Math.round(bw), bh: Math.round(bh), leg: base.leg };
  me.target = { ...me.shape, view: me.view, face: me.face };
}

// Its colors, as its look draws them now (palette letters of its design: 'B' its body, 'D' its
// darker edge, 'L' its light edge).
export const colorOf = (me, letter, now) => me.look.color('@' + letter, 0, 0, now);
// The ink of its eyes, for things it writes.
export const inkOf = me => me.look.eyes?.iris || me.look.eye || '#1B2A40';

// A flip, like a split-flap letter turning over: it folds flat toward its middle, change() makes it
// something else (another letter, another typeface) at the flattest moment, a few specks flying
// off, and it unfolds again.
const FOLD = [3, 6, 9, 6, 3, 0];        // rows folded away in each step
export async function flip(g, change, { ms = 40 } = {}) {
  const me = g.me, base = me.view === 'side' ? me.shapes.side : me.shapes.normal, s = me.s, jump = me.jump;
  let changed = false;
  try {
    for (let i = 0; i < FOLD.length; i++) {
      const k = Math.min(FOLD[i], base.bh - 2);
      if (i === 3) {
        change(); changed = true;
        const y = me.y - jump - (base.bh / 2) * s;
        for (let j = 0; j < 5; j++) {
          fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: y + rand(-1, 1) * s, vx: rand(-6, 6) * s, vy: rand(-6, -2) * s,
            life: rand(220, 360), size: rand(0.4, 0.7), color: j % 2 ? '#FFFFFF' : colorOf(me, 'L'), shrink: true, fade: 0.9 });
        }
      }
      sizeTo(me, base.bw, base.bh - k);
      me.jump = jump + (k / 2) * s;                   // folding about its middle, not down to its feet
      await wait(ms, g);
    }
  } finally {
    if (!changed) change();
    me.jump = jump;
    sizeTo(me, base.bw, base.bh);
  }
}

// Into the letter `ch` with a flip. Nothing happens when it's that letter already.
export async function flipTo(g, ch, opts) {
  const me = g.me, look = LOOK[ch] ?? null;
  if ((me.pose.variant ?? null) === look) return;
  await flip(g, () => { me.pose.variant = look; }, opts);
}

// A text caret, the thin blinking bar where typing goes: standing on (x, y), `h` of its pixels
// tall, in its darker color. `steady` keeps it from blinking (while it moves).
export function caretProp(me, x, y, h) {
  const caret = { kind: 'textCaret', owner: me, x, y, h, steady: false, drawFront(now) {
    if (!caret.steady && Math.floor(now / 380) % 2) return;
    const s = me.s, w = Math.max(1, Math.round(s * 0.7)), ctx = env.ctx;
    ctx.fillStyle = colorOf(me, 'D', now);
    ctx.fillRect(Math.round(caret.x - w / 2), Math.round(caret.y - caret.h * s), w, Math.round(caret.h * s));
  } };
  props.add(caret);
  return caret;
}

// A dot of its own (an "!"'s, a full stop): a soft square `n` of its pixels wide, with its light top,
// dark edges and underside, its bottom middle at (x, y), squashed `flat` rows, drawn in front.
export function dotProp(me, n) {
  const dot = { kind: 'glyphDot', owner: me, x: me.x, y: me.y, n, flat: 0, alpha: 1, drawFront(now) {
    const ctx = env.ctx, s = me.s, w = dot.n + dot.flat, h = dot.n - dot.flat, foot = Math.max(2 + w % 2, w - 4);
    const x = Math.round(dot.x - (w / 2) * s), y = Math.round(dot.y - (h + 1) * s), a = ctx.globalAlpha;
    ctx.globalAlpha = a * dot.alpha;
    const rect = (c, r, cw, rh, k) => { ctx.fillStyle = colorOf(me, k, now); ctx.fillRect(x + c * s, y + r * s, cw * s, rh * s); };
    rect(1, 0, w - 2, 1, 'L'); rect(0, 1, w - 1, h - 2, 'B'); rect(0, 1, 1, h - 2, 'L');
    rect(w - 1, 1, 1, h - 2, 'D'); rect(1, h - 1, w - 2, 1, 'D'); rect((w - foot) / 2, h, foot, 1, 'd');
    ctx.globalAlpha = a;
  } };
  props.add(dot);
  return dot;
}

// A letter on a little tile in its color, standing on the point at() gives (screen pixels, read as
// it's drawn), popping in: set its `k` (0..1, see popIn) and its `glow` (0..1: it flashes white).
export function tileProp(me, ch, at) {
  const tile = { kind: 'letterTile', owner: me, ch, k: 0, glow: 0, drawFront(now) {
    const q = at();
    if (!q || tile.k <= 0) return;
    const color = tile.glow > 0.5 ? '#FFFFFF' : colorOf(me, 'B', now);
    drawPill(env.ctx, { x: q.x, y: q.y, u: unitOf(me.s), color, text: tile.ch, ink: inkOf(me), k: popIn(Math.min(1, tile.k)) });
  } };
  props.add(tile);
  return tile;
}

// Just over a companion's head (as last drawn), `up` of its pixels higher.
export const overHead = (o, up = 2) => ({ x: o.x, y: (o.bbox ? o.bbox.t : o.y - 14 * o.s) - up * o.s });

// Pops the tile in, as a key is typed.
export const typeTile = (g, tile) => animate(180, g, t => { tile.k = t; });
