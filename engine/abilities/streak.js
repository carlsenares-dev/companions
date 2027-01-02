// Showing off its streak, Duolingo's way (Duo): it turns to you, puffs up proudly, and its streak
// flame pops up over its head with the number of days beside it. The flame flickers, then flares
// up in a shower of sparks as the number goes up by one, and Duo throws its wings up and hops for
// joy in a burst of confetti. Duo has never missed a day: its streak counts the days since
// Duolingo started (19 June 2012), so it really does go up every day.
//
// The flame is shared with its other moves (flameProp): lit, it's Duolingo's orange; unlit, the
// grey of a streak not yet kept today (nudge.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, clamp, readable } from '../core.js';
import { setShape, aboveHead, heightOf } from '../companion.js';
import { props } from '../stage.js';
import { drawText, textWidth } from '../pixelfont.js';
import * as fx from '../particles.js';
import { standHere, happyHop } from '../acts.js';
import { confetti } from './confetti.js';

const START = new Date(2012, 5, 19).getTime();   // Duolingo opened to everyone
const DAY = 86400000;
// Its streak today: every day since then, the first one too.
export const streakDays = () => Math.floor((Date.now() - START) / DAY) + 1;

// The flame, a few looks of it flickering (its tip sways), 6 x 9: o its color, y its heart.
const FLAMES = [
  ['...o..', '..oo..', '..ooo.', '.oooo.', '.ooyo.', 'ooyyyo', 'ooyyyo', '.oyyo.', '..oo..'],
  ['..o...', '..oo..', '.ooo..', '.oooo.', '.ooyo.', 'ooyyyo', 'ooyyyo', '.oyyo.', '..oo..'],
  ['......', '..oo..', '.oooo.', '.oooo.', '.ooyo.', 'ooyyyo', 'ooyyyo', '.oyyo.', '..oo..'],
];
const W = 6, H = 9;
// Lit and grey: o and y, and its number with a darker edge under it, so it shows on anything.
const LIT = { o: '#FF9600', y: '#FFC800', ink: '#FF9600', edge: '#A85400' }, UNLIT = { o: '#AFAFAF', y: '#E5E5E5', ink: '#AFAFAF', edge: '#6E6E6E' };
const SPARKS = ['#FFF3B0', '#FFC800', '#FF9600'];

// A quick pop: from nothing a little past full size and back, for t from 0 to 1.
export const pop = t => (t < 0.7 ? (t / 0.7) * 1.15 : 1.15 - ((t - 0.7) / 0.3) * 0.15);

// How big its pixels are: with the number beside it big enough to read.
const unitFor = (me, f) => Math.max(1, Math.round((f.n == null ? me.s : readable(me.s)) * 0.5));
// Where the flame stands (its bottom middle): over its head, or as high as there is room for.
function flameAt(me, u) {
  const head = aboveHead(me) || { x: me.x, y: me.y - heightOf(me) };
  return { x: head.x, y: Math.max(head.y - 2 * u, (H + 2) * u) };
}

// The flame over its head as a prop, drawn in front of everyone: `k` its size (0 .. 1, it pops in
// and out), `lit` (else grey), `n` the number beside it (or none), `flare` when it last flared up.
export function flameProp(me, { n = null, lit = true } = {}) {
  const f = { kind: 'streak', owner: me, k: 0, lit, n, flare: -Infinity };
  f.drawFront = now => {
    if (f.k <= 0 || me.alpha <= 0) return;
    const ctx = env.ctx, u = unitFor(me, f), at = flameAt(me, u);
    const text = f.n == null ? '' : String(f.n), gap = text ? 2 : 0, w = W + gap + textWidth(text);
    const flaring = clamp(1 - (now - f.flare) / 400, 0, 1), k = f.k * (1 + 0.25 * flaring);
    const look = Math.floor(now / 110 + Math.sin(now / 370) * 2), rows = FLAMES[((look % FLAMES.length) + FLAMES.length) % FLAMES.length];
    const colors = f.lit ? LIT : UNLIT;
    ctx.save();
    ctx.translate(Math.round(at.x), Math.round(at.y));
    ctx.scale(k, k);
    const x0 = -Math.round(w / 2) * u, y0 = -H * u;
    rows.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.') return;
      ctx.fillStyle = colors[ch];
      ctx.fillRect(x0 + c * u, y0 + r * u, u, u);
    }));
    if (text) {
      const tx = x0 + (W + gap) * u, ty = y0 + 3 * u;
      drawText(ctx, text, tx, ty + u, u, colors.edge);
      drawText(ctx, text, tx, ty, u, colors.ink);
    }
    ctx.restore();
  };
  props.add(f);
  return f;
}

// The flame flares up in a shower of sparks (and lights, if it was grey).
export function flareUp(me, f) {
  const u = unitFor(me, f), at = flameAt(me, u), w = W + (f.n == null ? 0 : 2 + textWidth(String(f.n)));
  const x = at.x + (-Math.round(w / 2) + W / 2) * u, y = at.y - H * u / 2;
  f.lit = true; f.flare = clockNow();
  for (let k = 0; k < 12; k++) {
    fx.emit({ kind: 'square', x: x + rand(-2, 2) * u, y: y + rand(-2, 2) * u, vx: rand(-12, 12) * me.s, vy: -rand(6, 16) * me.s, g: 18 * me.s,
      life: rand(350, 600), size: rand(0.35, 0.6), color: SPARKS[k % SPARKS.length], shrink: true, fade: 1 });
  }
}

export default {
  label: 'Shows streak',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, days = streakDays();
    standHere(me);
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    await wait(200, g);
    const f = flameProp(me, { n: days - 1 });
    try {
      // Up pops the flame, and it stands proud, chest out.
      await animate(280, g, t => { f.k = pop(t); });
      setShape(me, 'squash');
      await wait(900, g);
      // It flares up, the number goes up, and up go its wings.
      flareUp(me, f);
      f.n = days;
      Object.assign(p, { variant: 'joy', armL: 'up', armR: 'up' });
      setShape(me, 'normal');
      confetti(me.x, me.y - 8 * s, s, 14);
      await happyHop(g, 2);
      await wait(700, g);
      Object.assign(p, { variant: null, armL: 'side', armR: 'side' });
      await wait(300, g);
      await animate(220, g, t => { f.k = 1 - t; });
    } finally {
      props.delete(f);
      Object.assign(p, { variant: null, armL: 'side', armR: 'side' });
      setShape(me, 'normal');
    }
  },
};
