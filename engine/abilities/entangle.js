// Entangled with Bit (Qubit): with Bit on screen and free, now and then the two of them get
// entangled for a while, wherever each of them is. They spot each other, and a faint thread of their
// colors reaches out from each and joins between them; from then on, whenever one hops the other
// hops at the very same moment, five times over, with pauses of all sorts between, and the whole
// thread flashes at once each time. Once they spin opposite ways: one looks left just as the other
// looks right. Then the thread lets go in a twinkle and each gives a happy wobble. Alone, it shows
// the trick in small: two little lights come out of it, one to each side, and whenever one changes
// its color, the other takes the opposite one at the very same moment.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, its own hop on the spot, its eyes), so it works however Bit gets about.
// entangled() is the meeting itself, with both run tokens (Qubit's first), for the gallery.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, rand, clamp, lerp, easeInOut } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { friendNow } from './bitride.js';
import { stateColor } from './superposition.js';

const AGAIN = 2.5 * 60000;       // at most once in this long (ms), at normal activity
const GAPS = [650, 1150, 450, 900, 600];   // ms before each of their hops together

// The middle of the top of its drawing, as last drawn.
const topOf = o => (o.bbox ? { x: (o.bbox.l + o.bbox.r) / 2, y: o.bbox.t - o.s } : { x: o.x, y: o.y - 14 * o.s });

// The thread between them: an arc of dots in both their colors, drawn from both ends toward the
// middle as far as `k` (0..1), flashing white for a moment after flash().
function threadProp(Q, B) {
  const colors = [stateColor(Q, 0), B.look.color('@main', 0, 0, 0), '#FFFFFF', stateColor(Q, 1)];
  const prop = { kind: 'entangled', owner: Q, k: 0, flashAt: -Infinity, draw(now) {
    if (prop.k <= 0 || Q.alpha <= 0 || B.alpha <= 0) return;
    const a = topOf(Q), b = topOf(B), s = Math.min(Q.s, B.s), ctx = env.ctx, base = ctx.globalAlpha;
    const len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), lift = clamp(len * 0.22, 6 * s, 60 * s);
    const cx = (a.x + b.x) / 2, cy = Math.min(a.y, b.y) - lift, step = (2.5 * s) / (len * 1.15), q = Math.max(1, Math.round(s * 0.8));
    const flash = Math.max(0, 1 - (now - prop.flashAt) / 380);
    for (let v = 0, i = 0; v <= 1; v += step, i++) {
      if (Math.min(v, 1 - v) > prop.k / 2) continue;           // (it reaches out from both ends)
      const x = (1 - v) * (1 - v) * a.x + 2 * (1 - v) * v * cx + v * v * b.x;
      const y = (1 - v) * (1 - v) * a.y + 2 * (1 - v) * v * cy + v * v * b.y + Math.sin(v * 9 - now / 260) * s;
      ctx.globalAlpha = base * lerp(0.75, 1, flash);
      ctx.fillStyle = flash > 0.3 ? '#FFFFFF' : colors[i % colors.length];
      ctx.fillRect(Math.round(x - q / 2), Math.round(y - q / 2), q, q);
    }
    ctx.globalAlpha = base;
  } };
  props.add(prop);
  return prop;
}

// The meeting, with Qubit's token first.
export async function entangled(gQ, gB) {
  const Q = gQ.me, B = gB.me;
  standHere(Q); standHere(B);
  if (!Q.anchor || !B.anchor) return;
  const look = () => {
    Q.pose.eyes = B.x < Q.x ? 'left' : 'right';
    B.pose.eyes = Q.x < B.x ? 'left' : 'right';
  };
  const thread = threadProp(Q, B);
  try {
    // They spot each other, wherever they are, and the thread reaches out between them.
    look();
    pulse(Q, 'stretch'); pulse(B, 'stretch');
    await animate(700, gQ, t => { thread.k = t; });
    fx.star(topOf(Q).x, topOf(Q).y, 380); fx.star(topOf(B).x, topOf(B).y, 380);
    // When one hops, so does the other, at the very same moment.
    for (const [i, gap] of GAPS.entries()) {
      await wait(gap, gQ);
      if (i === 2) { Q.pose.eyes = 'left'; B.pose.eyes = 'right'; }   // opposite spins
      else look();
      thread.flashAt = clockNow();
      await Promise.all([happyHop(gQ, 1), happyHop(gB, 1)]);
      for (const o of [Q, B]) fx.emit({ kind: 'square', x: o.x + rand(-5, 5) * o.s, y: o.y - rand(1, 3) * o.s, vx: rand(-3, 3) * o.s, vy: -rand(3, 6) * o.s,
        life: 360, size: 0.5, color: '#FFFFFF', shrink: true, fade: 0.9 });
    }
    // The thread lets go in a twinkle, and each gives a happy wobble.
    look();
    await wait(500, gQ);
    await animate(450, gQ, t => { thread.k = 1 - t; });
    for (const o of [Q, B]) { fx.star(topOf(o).x, topOf(o).y, 450); pulse(o, 'squash'); }
    Q.pose.eyes = 'closed'; B.pose.eyes = 'closed';
    await wait(600, gQ);
  } finally {
    props.delete(thread);
    Q.pose.eyes = 'center'; B.pose.eyes = 'center';
  }
}

// The trick in small, for one alone.
const LIGHT = [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]];
async function smallPair(g) {
  const me = g.me, p = me.pose, { eyes } = p, state = [stateColor(me, 0), stateColor(me, 1)];
  // out: how far they have come (0..1). one: which color the left one has, `was` before; k: how far the change is. link: the dots between them.
  const pair = { kind: 'smallPair', owner: me, out: 0, one: 0, k: 1, link: 0, draw(now) { pair.out < 0.45 && lights(now); }, drawFront(now) { pair.out >= 0.45 && lights(now); } };
  const lights = now => {
    const s = me.s, ctx = env.ctx, base = ctx.globalAlpha, wide = me.shapes.normal.bw / 2 + 2.5, high = 7;
    const at = side => [Math.round(side * wide * pair.out), -Math.round(high + 1.4 * Math.sin(Math.PI * pair.out) + (Math.sin(now / 800 + side) > 0 ? 1 : 0) * pair.out)];
    if (pair.link > 0) for (let i = 1; i < 8; i++) {
      const c = Math.round(lerp(-wide, wide, i / 8)), up = Math.round(high + 10 * Math.sin(Math.PI * i / 8));
      ctx.globalAlpha = base * pair.link * (i % 2 ? 0.75 : 0.45);
      blit([[c, -up, state[i % 2]]], me.x - s / 2, me.y, s, now, null);
    }
    for (const side of [-1, 1]) {
      const to = side < 0 ? pair.one : 1 - pair.one, color = blendHex(state[1 - to], state[to], pair.k), [c, r] = at(side);
      const light = Math.sin(Math.PI * pair.k) * 0.6;
      ctx.globalAlpha = base * Math.min(1, pair.out * 3);
      blit(LIGHT.map(([x, y]) => [c + x, r + y, x || y ? blendHex(color, '#FFFFFF', light) : '#FFFFFF']), me.x - s / 2, me.y, s, now, null);
    }
    ctx.globalAlpha = base;
  };
  const change = async side => {
    p.eyes = side < 0 ? 'left' : 'right';
    await wait(700, g);
    pair.one = 1 - pair.one; pair.k = 0;
    await animate(650, g, t => { pair.k = t; pair.link = Math.sin(Math.PI * t); });
    pair.link = 0;
    await wait(600, g);
  };
  setShape(me, 'normal', 'front');
  props.add(pair);
  try {
    p.eyes = 'down';
    await animate(1500, g, t => { pair.out = easeInOut(t); });
    for (const side of [-1, 1, -1]) await change(side);
    p.eyes = 'closed';
    await wait(500, g);
    await animate(1500, g, t => { pair.out = 1 - easeInOut(t); });
    await wait(400, g);
  } finally {
    props.delete(pair);
    p.eyes = eyes;
  }
}

export default {
  label: 'Linked to Bit',
  size: ['small', 'big'],
  // Who it does this with (Show me brings Bit on screen when it isn't: runtime/showme.js).
  partners: ['bit'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever Bit is free.
    const due = !me.idle || clockNow() - (me.entangledAt ?? -Infinity) > AGAIN * gatherings().wait;
    const bit = due ? await friendNow(g, 'bit') : null;
    if (bit && may(g, 'big', [bit]) && hooks.playWith?.(me, [bit], ([gQ, gB]) => entangled(gQ, gB))) { me.entangledAt = clockNow(); return; }   // together from here
    await smallPair(g);
  },
};
