// Its code (Glyph): to a computer every letter is a number, and a byte holds it. With Byte on screen
// and free, now and then Byte comes over and shows Glyph's letter in its cells, in binary: "A" is
// 01000001, 65. Glyph changes letter, "!" (00100001, 33), "?" (00111111, 63), and each time Byte
// keeps up, the number popping up over it; then Glyph turns into a heart and every one of Byte's
// cells flashes. Alone, it shows its own code over its head: eight little bits lighting up, and 65.
//
// Byte needs the host's hooks.playWith (runtime/index.js); Byte's cells are bitcells.js. asciiByte()
// is the meeting itself, with both run tokens (Glyph's first), for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate } from '../core.js';
import { pulse } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turn } from './bounce.js';
import { beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { turnTo } from './jump.js';
import { ALL, showBits } from './bitcells.js';
import { drawPill, popIn, unitOf } from './badge.js';
import { flipTo, setLetter, colorOf, overHead } from './glyphlooks.js';

const AGAIN = 2.5 * 60000;       // with Byte at most once in this long (ms), at normal activity
const CODES = [['A', 65], ['!', 33], ['?', 63]];
const PILL = '#26324A';

// A number on a pill over `o`'s head, popping in as `k` goes to 1.
function numberProp(owner, o) {
  const pill = { kind: 'code', owner, text: '', k: 0, drawFront() {
    if (pill.k <= 0 || !pill.text) return;
    const q = overHead(o, 3);
    drawPill(env.ctx, { x: q.x, y: q.y, u: unitOf(o.s), color: PILL, text: pill.text, k: popIn(Math.min(1, pill.k)) });
  } };
  props.add(pill);
  return pill;
}

// Byte lights its cells to `value`, bit by bit from the top left.
async function lightUp(gY, value) {
  const Y = gY.me;
  for (let b = 7; b >= 0; b--) {
    showBits(Y, value & ~((1 << b) - 1) & 255);
    if (value >> b & 1) { pulse(Y, 'squash'); await wait(110, gY); } else await wait(50, gY);
  }
  showBits(Y, value);
}

// A place for Byte beside it, with room for Byte's width (it's wider than Glyph).
function besideFor(G, Y, side) {
  const base = baseOf(G.anchor), q = base.geom(), s = G.s;
  if (!q) return beside(G, side);
  const off = (G.shape.bw / 2 + Y.shapes.normal.bw / 2 + 4) * s;
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s;
  for (const d of [side, -side]) {
    const x = G.x + d * off;
    if (x >= lo && x <= hi) return { ledge: base, dx: x - q.x1, rest: 'stand' };
  }
  return beside(G, side);
}

// The meeting, with Glyph's token first.
export async function asciiByte(gG, gY) {
  const G = gG.me, Y = gY.me;
  standHere(G); standHere(Y);
  if (!G.anchor) return;
  await travelTo(besideFor(G, Y, Math.sign(Y.x - G.x) || 1), gY);
  if (!sameSurface(Y, G)) return;
  const side = Math.sign(Y.x - G.x) || 1;
  turn(G, 0);
  G.pose.eyes = side > 0 ? 'right' : 'left';
  turnTo(Y, 0);
  const s = G.s, pill = numberProp(G, Y);
  try {
    Y.pose.eyes = side > 0 ? 'left' : 'right';
    showBits(Y, 0);
    await wait(400, gG);
    for (const [ch, code] of CODES) {
      await flipTo(gG, ch);
      G.pose.eyes = side > 0 ? 'right' : 'left';
      pill.k = 0;
      await lightUp(gY, code);
      pill.text = String(code);
      await animate(200, gG, t => { pill.k = t; });
      Y.pose.eyes = 'up';
      await wait(900, gG);
      Y.pose.eyes = side > 0 ? 'left' : 'right';
      await animate(140, gG, t => { pill.k = 1 - t; });
      showBits(Y, 0);
      await wait(200, gG);
    }
    // A heart: every cell flashes, and lights up.
    await flipTo(gG, '♥');
    G.pose.eyes = 'closed'; Y.pose.eyes = 'closed';
    showBits(Y, 0, { white: ALL });
    fx.burst(Y.x, Y.y - 8 * s, s, ['#FFFFFF', '#E9F8FF', '#FFE38A'], 12, 10, 0, 420);
    await wait(160, gY);
    showBits(Y, ALL);
    fx.heart((G.x + Y.x) / 2, Math.min(G.y, Y.y) - 16 * s, s);
    await Promise.allSettled([happyHop(gG, 1), happyHop(gY, 1)]);
    await wait(300, gG);
    await flipTo(gG, 'A');
  } finally {
    props.delete(pill);
    showBits(Y, ALL);
    setLetter(G, 'A');
    G.pose.eyes = 'center'; Y.pose.eyes = 'center';
  }
}

// Alone: its code in eight little bits over its head, lit one by one, then the number.
async function ownCode(g) {
  const me = g.me, s = me.s, code = 65;
  const bits = { kind: 'bits', owner: me, lit: 0, alpha: 1, drawFront(now) {
    const ctx = env.ctx, u = Math.max(1, Math.round(s * 0.6)), size = 3 * u, gap = u, top = overHead(me, 4);
    const x0 = top.x - (8 * size + 7 * gap) / 2, a = ctx.globalAlpha;
    ctx.globalAlpha = a * bits.alpha;
    for (let i = 0; i < 8; i++) {
      const b = 7 - i, on = i < bits.lit && (code >> b & 1);
      ctx.fillStyle = i < bits.lit ? (on ? colorOf(me, 'L', now) : colorOf(me, 'd', now)) : '#00000022';
      ctx.fillRect(Math.round(x0 + i * (size + gap)), Math.round(top.y - size), size, size);
      if (on) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(Math.round(x0 + i * (size + gap)), Math.round(top.y - size), u, u); }
    }
    ctx.globalAlpha = a;
  } };
  props.add(bits);
  const pill = numberProp(me, me);
  try {
    me.pose.eyes = 'up';
    for (let i = 1; i <= 8; i++) { bits.lit = i; await wait(code >> (8 - i) & 1 ? 220 : 120, g); }
    await wait(400, g);
    await animate(160, g, t => { bits.alpha = 1 - t; });
    pill.text = String(code);
    await animate(200, g, t => { pill.k = t; });
    me.pose.eyes = 'center';
    await happyHop(g, 1);
    await wait(700, g);
    await animate(160, g, t => { pill.k = 1 - t; });
  } finally {
    props.delete(bits); props.delete(pill);
    me.pose.eyes = 'center';
  }
}

export default {
  label: 'Code with Byte',
  size: ['small', 'big'],
  // Who it does this with (Show me brings Byte on screen when it isn't: runtime/showme.js).
  partners: ['byte'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    turn(me, 0);
    const due = !me.idle || clockNow() - (me.codeAt ?? -Infinity) > AGAIN * gatherings().wait;
    const byte = due ? await friendNow(g, 'byte') : null;
    if (byte && hooks.playWith?.(me, [byte], ([gG, gY]) => asciiByte(gG, gY))) { me.codeAt = clockNow(); return; }   // together from here
    await ownCode(g);
  },
};
