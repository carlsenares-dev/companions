// Is typing... (Disco): out comes the keyboard, and over its head the three dots go up and down. They stop. No, that's
// not how to put it. They go again, faster. That goes on for so long that one of the dots nods off, until the next
// one bumps it awake. The bubble gets bigger, and bigger: this will be something really long. Enter! "ok".
// It's very pleased with how that came out.

import { env, wait, animate, lerp, clamp, easeInOut, rand, isCurrent, readable, may } from '../core.js';
import { clockNow } from '../clock.js';
import { blendHex } from '../color.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { drawText, textWidth } from '../pixelfont.js';
import { spoken } from '../speech.js';
import * as fx from '../particles.js';
import { popIn } from './badge.js';
import { itsTurn } from './nowandthen.js';

const FILL = '#2B2D31', EDGE = '#5C5E68', DOT = '#DBDEE1', DOT_LOW = '#80848E', KEY = '#DBDEE1', BOARD = '#3A3C43', HIT = '#8EA1FF';
const SMALL = [15, 8];                       // the bubble with its three dots, its pixels
const COLS = [0, 4, 8];                      // where the dots stand, from the first one's left side

// A dark bubble with rounded corners and a stub of a tail, w by h squares of u, its tail's tip at (x, y).
function box(ctx, x, y, w, h, u) {
  const L = Math.round(clamp(x - w * u / 2, 2, Math.max(2, env.W - w * u - 2))), T = Math.round(y - (h + 2) * u);
  const rect = (c, r, cw, ch, color) => { ctx.fillStyle = color; ctx.fillRect(L + c * u, T + r * u, cw * u, ch * u); };
  rect(1, 0, w - 2, h, EDGE); rect(0, 1, w, h - 2, EDGE);
  rect(2, 1, w - 4, h - 2, FILL); rect(1, 2, w - 2, h - 4, FILL);
  const tip = clamp(Math.round((x - L) / u), 3, w - 4);
  rect(tip - 1, h - 1, 3, 1, FILL); rect(tip - 2, h - 1, 1, 1, EDGE); rect(tip + 2, h - 1, 1, 1, EDGE);
  rect(tip - 1, h, 1, 1, EDGE); rect(tip, h, 1, 1, FILL); rect(tip + 1, h, 1, 1, EDGE); rect(tip, h + 1, 1, 1, EDGE);
  return { L, T };
}

// The bubble over its head: `w`, `h` its size, `k` how far it has popped in, `pace` how fast the dots go (0: they
// stop), `dots`: each one's own place ({ x, y } off its usual one, `tired` 0..1), or the `text` it says.
function typingProp(me, quiet = false) {
  const prop = { kind: 'typing', owner: me, w: SMALL[0], h: SMALL[1], k: 0, pace: 1, phase: 0, last: clockNow(), text: null, shake: 0,
    dots: COLS.map(() => ({ x: 0, y: 0, tired: 0 })), drawFront(now) {
      prop.phase += (now - prop.last) / 1000 * prop.pace; prop.last = now;
      if (prop.k <= 0) return;
      const s = me.s, ctx = env.ctx, y = (me.bbox ? me.bbox.t : me.y - 14 * s) - s, k = prop.k;
      const x = me.x + (prop.shake ? Math.round(Math.sin(now / 17) * prop.shake) * s : 0);
      ctx.save();
      if (quiet) {
        ctx.globalAlpha *= k;
        const { L, T } = box(ctx, x, y, 14, 7, s);
        prop.dots.forEach((d, i) => {
          ctx.fillStyle = blendHex(DOT, DOT_LOW, d.tired);
          ctx.fillRect(L + (2 + COLS[i] + Math.round(d.x)) * s, T + (3 + Math.round(d.y)) * s, 2 * s, (2 - Math.round(d.tired)) * s);
        });
      } else {
        ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y);
      }
      if (!quiet && prop.text) {
        const u = Math.max(1, Math.round(readable(s) * 0.5)), { L, T } = box(ctx, x, y, textWidth(prop.text) + 8, 11, u);
        drawText(ctx, prop.text, L + 4 * u, T + 3 * u, u, DOT);
      } else if (!quiet) {
        const w = Math.round(prop.w), h = Math.round(prop.h), { L, T } = box(ctx, x, y, w, h, s);
        const big = Math.max(1, Math.min(2, Math.floor(h / 8))), c0 = (w - 10 * big) / 2, r0 = (h - 2 * big) / 2;
        prop.dots.forEach((d, i) => {
          const beat = (prop.phase - i * 0.16) % 1, hop = prop.pace && beat > 0 && beat < 0.45 ? Math.sin(beat / 0.45 * Math.PI) : 0, lit = hop > 0.25 && d.tired < 0.5;
          ctx.fillStyle = lit ? DOT : DOT_LOW;
          ctx.fillRect(Math.round(L + (c0 + COLS[i] * big + d.x) * s), Math.round(T + (r0 + d.y - hop * 1.4 * big * (1 - d.tired)) * s), 2 * big * s, Math.round((2 - 0.6 * d.tired) * big * s));
        });
      }
      ctx.restore();
    } };
  props.add(prop);
  return prop;
}

// Three dots take turns rising, until one dozes and its neighbor leans over to wake it.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const eyes = p.eyes;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const bubble = typingProp(me, true), [, mid, last] = bubble.dots;
  const lift = (dot, t) => { dot.y = -2 * Math.sin(Math.PI * clamp(t, 0, 1)) ** 2; };
  try {
    p.eyes = 'up';
    await animate(850, g, t => { bubble.k = t; });
    await animate(4100, g, t => { bubble.dots.forEach((d, i) => lift(d, (4100 * t - i * 1200) / 1700)); });
    await animate(1050, g, t => { last.tired = easeInOut(t); last.y = 2 * last.tired; });
    await wait(750, g);
    await animate(1100, g, t => { mid.x = 2 * easeInOut(t); mid.y = easeInOut(t); });
    await animate(1300, g, t => { const k = easeInOut(t); last.tired = 1 - k; last.y = 2 * (1 - k); mid.x = 2 * (1 - k); mid.y = 1 - k; });
    p.eyes = 'closed';
    await animate(900, g, t => { bubble.k = 1 - t; });
  } finally {
    props.delete(bubble);
    p.eyes = eyes;
  }
}

// The keyboard at its front: its keys light up where it hits them (`busy`: how many a second).
function boardProp(me) {
  const prop = { kind: 'keyboard', owner: me, up: 0, busy: 0, drawFront(now) {
    const s = me.s, ctx = env.ctx, X = Math.round(me.x) - 7 * s, Y = Math.round(me.y - me.jump) - Math.round(4 * prop.up) * s;
    if (prop.up <= 0) return;
    const end = Math.round(me.y);              // (it comes up out of the ground: nothing of it shows below)
    const rect = (c, r, w, h, color) => { const y = Y + r * s, tall = Math.min(h * s, end - y); if (tall > 0) { ctx.fillStyle = color; ctx.fillRect(X + c * s, y, w * s, tall); } };
    rect(0, 0, 14, 4, BOARD); rect(1, -1, 12, 1, EDGE);
    const hit = prop.busy ? Math.floor(now / (1000 / prop.busy)) : -1;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) rect(1 + c * 2 + r % 2, 0.5 + r * 1.5, 1, 1, hit >= 0 && (hit * 5 + r * 3) % 6 === c && hit % 2 === r ? HIT : KEY);
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Types forever',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor || !itsTurn(me, 'typesforages', 2, 5)) return;
    setShape(me, 'normal', 'front');
    let bubble = null, board = null;
    // It types for `ms`, `busy` keys a second, its hands taking turns.
    const type = (ms, busy, each = () => {}) => {
      board.busy = busy;
      return animate(ms, g, t => {
        const n = Math.floor(clockNow() / (1000 / busy));
        p.armL = n % 2 ? 'down' : 'side'; p.armR = n % 2 ? 'side' : 'down';
        me.bob = n % 4 === 0 ? Math.max(1, Math.round(s * 0.3)) : 0;
        each(t);
      });
    };
    const stop = () => { board.busy = 0; bubble.pace = 0; bubble.phase = 0; me.bob = 0; p.armL = p.armR = 'side'; };
    try {
      board = boardProp(me);
      p.eyes = 'closed';
      await animate(260, g, t => { board.up = t; });
      bubble = typingProp(me);
      p.eyes = 'center';
      await type(1500, 9, t => { bubble.k = popIn(Math.min(1, t * 7)); if (t > 0.5) p.eyes = 'left'; });
      // No, that's not how to put it.
      stop(); p.eyes = 'up';
      await wait(420, g);
      await animate(130, g, t => { bubble.k = 1 - t; });
      await wait(420, g);
      p.eyes = 'right'; await wait(260, g);
      // Again, and faster.
      p.eyes = 'center'; bubble.pace = 1.5;
      await type(1000, 13, t => { bubble.k = popIn(Math.min(1, t * 5)); bubble.w = lerp(SMALL[0], 19, t); });
      // It takes so long that the last dot nods off...
      const [, mid, last] = bubble.dots;
      await type(1500, 11, t => { last.tired = clamp(t * 1.6, 0, 1); last.y = 1.6 * last.tired; if (Math.random() < 0.02 && t > 0.5) fx.zed(me.x + 6 * s, (me.bbox?.t ?? me.y) - 9 * s, s * 0.8); });
      // ...and the one beside it notices, and bumps it.
      await type(620, 11, t => { mid.x = t < 0.6 ? -1 * easeInOut(t / 0.6) : lerp(-1, 2.2, (t - 0.6) / 0.4); });
      last.tired = 0;
      fx.burst(me.x + 5 * s, (me.bbox?.t ?? me.y) - 6 * s, s, [DOT, HIT], 5, 7, 0, 240);
      await type(320, 11, t => { mid.x = 2.2 * (1 - t); last.x = 1.2 * Math.sin(t * Math.PI); last.y = 1.6 * (1 - t) - 3 * Math.sin(t * Math.PI); });
      Object.assign(last, { x: 0, y: 0 }); mid.x = 0;
      // Now it knows. This will be something really long.
      p.eyes = 'closed'; bubble.pace = 2.6;
      await type(1900, 22, t => {
        const step = Math.floor(t * 6) / 6 + Math.min(1, (t * 6 % 1) * 3) / 6;
        bubble.w = lerp(19, 33, step); bubble.h = lerp(SMALL[1], 17, step); bubble.shake = t > 0.35 ? 1 : 0;
        if (Math.random() < 0.3) fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * s, y: me.y - 4 * s, vx: rand(-9, 9) * s, vy: -rand(8, 16) * s, g: 40 * s, life: 420, size: 0.6, color: [HIT, '#FFFFFF', '#FEE75C'][Math.floor(rand(0, 3))], fade: 1 });
      });
      // Enter!
      stop(); bubble.shake = 0; bubble.pace = 0;
      p.eyes = 'wide'; p.armL = p.armR = 'up';
      await wait(420, g);
      p.armR = 'down'; p.armL = 'side';
      pulse(me, 'squash');
      await animate(90, g, t => { bubble.k = 1 - t; });
      bubble.text = spoken('ok');
      await animate(150, g, t => { bubble.k = popIn(t); });
      p.armR = 'side'; p.eyes = 'center';
      await wait(1000, g);
      // Very pleased.
      p.eyes = 'closed'; p.armL = p.armR = 'down';
      await animate(260, g, t => { board.up = 1 - t; });
      p.armL = p.armR = 'side';
      fx.star(me.x + 9 * s, me.y - 13 * s, 520, { color: '#FEE75C' });
      await wait(800, g);
      await animate(140, g, t => { bubble.k = 1 - t; });
    } finally {
      for (const q of [bubble, board]) if (q) props.delete(q);
      if (isCurrent(g)) { me.bob = 0; Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' }); }
    }
    await wait(200, g);
  },
};
