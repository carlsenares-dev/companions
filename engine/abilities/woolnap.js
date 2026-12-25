// The sheep's nap: it turns round once, sinks down and pulls its legs into its wool, until it's one
// soft heap with a face, rising and falling. Over it floats a dream, a little cloud where a tiny sheep
// hops over a tiny fence, again and again, and the count goes up. Waking, the dream pops.
//
// Its design draws the look "tuck", a size of its own.

import { env, wait, animate, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawText, textWidth } from '../pixelfont.js';
import { wisps } from './woolcloud.js';

const HOP = 2400;                // ms for each tiny sheep to come, hop and go
const W = 21, H = 13;            // the dream, in dream pixels (a little smaller than the sheep's)
const naps = new WeakMap();

const TINY = ['.lll.', 'WWWWF', 'WWWWF', '.o.o.'];
const FENCE = [[0, 0], [0, 1], [0, 2], [0, 3], [3, 0], [3, 1], [3, 2], [3, 3], [1, 1], [2, 1]];

function dreamProp(me) {
  const d = { kind: 'dream', owner: me, alpha: 1, grown: 0, t0: 0, drawFront(now) {
    if (d.grown <= 0 || me.alpha <= 0) return;
    const ctx = env.ctx, s = me.s, u = Math.max(1, Math.round(s * 0.7)), a = ctx.globalAlpha;
    const tone = k => me.look.color('@' + k, 0, 0, 0);
    const bx = Math.round(me.x + 6 * s), by = Math.round(me.y - (me.shape.bh + 5) * s);      // the dream's bottom left
    const dot = (x, y, n, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), n * u, n * u); };
    if (d.grown > 0.2) dot(me.x + 3.5 * s, me.y - (me.shape.bh + 1.5) * s, 1, '#FFFFFF');
    if (d.grown > 0.45) dot(me.x + 4.5 * s, me.y - (me.shape.bh + 4) * s, 2, '#FFFFFF');
    if (d.grown < 0.7) return;
    ctx.globalAlpha = a * Math.min(1, (d.grown - 0.7) / 0.3);
    // The cloud it's in, white all round, and the sky in it.
    const rows = [[5, 4], [12, 4], null];
    const bar = (c, r, n, color) => { ctx.fillStyle = color; ctx.fillRect(bx + c * u, by - (H - r) * u, n * u, u); };
    for (let r = 0; r < H; r++) {
      const cut = r === 0 ? null : r === 1 ? 3 : r < 3 ? 1 : r > H - 2 ? 3 : r > H - 3 ? 1 : 0;
      if (cut === null) { for (const q of rows) if (q) bar(q[0], r, q[1], '#FFFFFF'); continue; }
      bar(cut, r, W - 2 * cut, r > H - 2 ? '#DCE4FA' : '#FFFFFF');
      if (r > 1 && r < H - 2) bar(2, r, W - 4, r < 5 ? '#A9C2F5' : '#C3D6FA');       // its evening sky
    }
    // The meadow line, the fence, the tiny sheep and its number.
    const ground = H - 3, k = ((now - d.t0) % HOP) / HOP, n = 1 + Math.floor((now - d.t0) / HOP) % 99;
    bar(2, ground, W - 4, '#8CC26B');
    for (const [c, r] of FENCE) bar(8 + c, ground - 4 + r, 1, '#B98A55');
    const x = Math.round(1 + k * (W - 7)), up = k > 0.28 && k < 0.72 ? Math.round(4 * Math.sin((k - 0.28) / 0.44 * Math.PI)) : Math.round(Math.abs(Math.sin(k * 40)) * 0.8);
    TINY.forEach((line, r) => [...line].forEach((ch, c) => { if (ch !== '.') bar(x + c, ground - 4 + r - up, 1, ch === 'o' ? '#5E4742' : tone(ch)); }));
    if (k > 0.5) drawText(ctx, String(n), bx + (W - 2 - textWidth(String(n))) * u, by - (H - 2) * u, u, '#FFFFFF');
    ctx.globalAlpha = a;
  } };
  props.add(d);
  return d;
}

export default {
  label: 'Naps in its wool, dreaming of sheep',
  sleep: {
    zeds: () => false,                                       // (the dream says it)
    async fallAsleep(g) {
      const me = g.me, p = me.pose, art = me.design.body.variants.tuck.art;
      // Round once, as animals do.
      for (const face of [1, -1]) { setShape(me, 'side', 'side', face); await wait(230, g); }
      setShape(me, 'normal', 'front');
      await wait(180, g);
      Object.assign(p, { variant: 'tuck', legs: 'none', eyes: 'closed' });
      me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: 1 };
      wisps(me, 5, { y: me.y - 4 * me.s, rise: 4, spread: 7 });
      await wait(700, g);
      const dream = dreamProp(me);
      naps.set(me, dream);
      await animate(900, g, t => { dream.grown = t; });
    },
    sleeping(me, now) {
      const dream = naps.get(me);
      if (!dream) return;
      dream.t0 ||= now;
      me.bob = Math.round(0.5 + 0.5 * Math.sin(now / 900)) * me.s * 0.5;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, dream = naps.get(me);
      naps.delete(me);
      me.bob = 0;
      if (dream) {
        fx.burst(me.x + 13 * me.s, me.y - (me.shape.bh + 9) * me.s, me.s, ['#FFFFFF', '#D5DEF8', '#9CCB7E'], 14, 9, 4, 420);
        props.delete(dream);
      }
      p.eyes = 'wide';
      await wait(320, g);
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
      setShape(me, 'normal', 'front');
      pulse(me, 'stretch');
      wisps(me, 3, { rise: 5 });
      await wait(260, g);
      await animate(360, g, t => { me.rot = 0.09 * Math.sin(t * Math.PI * 6) * easeOut(1 - t); });
      me.rot = 0;
    },
  },
};
