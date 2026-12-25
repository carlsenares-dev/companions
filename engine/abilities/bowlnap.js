// A cat's nap, in whatever it fits in: a round glass bowl turns up under it, and it pours itself
// in, fills it to the brim, fur pressed flat against the glass, its chin on the rim and its tail
// hanging out over the side. The tail's tip twitches as it dreams. Waking, it comes out like a long
// noodle, hops down, and the bowl is gone.
//
// The bowl stands where the cat stands, so it never leaves its spot (as in jarhide.js). What the
// cat looks like inside is the design's "poured" look.

import { env, wait, animate, lerp, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { hold } from './meltdown.js';

// The bowl, its bottom middle at (0, 0): the glass G, its shine H, its rim R.
const BOWL = [
  '...RRRRRRRRRRRRRRR...',
  '..G...............G..',
  '.G.................G.',
  'G..................HG',
  'G.H.................G',
  'G.H.................G',
  'G...................G',
  '.G.................G.',
  '..G...............G..',
  '...GGGGGGGGGGGGGGG...',
];
const GLASS = { G: '#A9CFE2', H: '#FFFFFF', R: '#CBE6F2' };
const BOWL_PX = BOWL.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 10, r - BOWL.length, GLASS[ch]]])));
const RIM = BOWL.length;         // from the ground to the rim, its pixels
const naps = new WeakMap();

const twitches = now => Math.sin(now / 900) > 0.55;   // (the tip of the tail)
function bowlProp(me) {
  const b = { kind: 'catBowl', redraw: now => me.sleeping && (twitches(now) ? 'drift' : 'calm'), owner: me, alpha: 0, tail: false, drawFront(now) {
    const s = me.s, ctx = env.ctx, a = ctx.globalAlpha;
    // The tail over the rim, its tip twitching now and then.
    if (b.tail) {
      const color = k => me.look.color(k, 0, 0, now), flick = twitches(now) ? Math.sin(now / 90) > 0 ? 1 : 0 : 0;
      const rows = [[8, -11, 't'], [10, -11, 't'], [11, -10, 'r'], [12, -9, 't'], [12, -8, 't'], [12, -7, 'r'], [12, -6, 't'], [13, -5, 't'], [14 + flick, -4, 'r'], [16 + flick, -4 - flick, 'r'], [17 + flick, -5 - flick, 't']];
      for (const [c, r, k] of rows) { ctx.fillStyle = color('@' + k); ctx.fillRect(Math.round(me.x + c * s), Math.round(me.y + r * s), 2 * s, s); }
    }
    ctx.globalAlpha = a * b.alpha * 0.16;                      // the glass itself, faintly
    ctx.fillStyle = '#CFEAF6';
    BOWL.forEach((row, r) => { const l = row.search(/[^.]/) + 1; if (r && r < RIM - 1) ctx.fillRect(Math.round(me.x + (l - 10) * s), Math.round(me.y + (r - RIM) * s), (21 - 2 * l) * s, s); });
    ctx.globalAlpha = a * b.alpha * 0.9;
    blit(BOWL_PX, me.x, me.y, s, now, null);
    ctx.globalAlpha = a;
  } };
  props.add(b);
  return b;
}

const pouredOf = me => { const a = me.design.body.variants.poured.art; return { w: a[0].length, h: a.length }; };

export default {
  label: 'Naps poured into a bowl',
  sleep: {
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - 19 * me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s, p = me.pose, q = pouredOf(me);
      standHere(me);
      setShape(me, 'normal', 'front');
      snapShape(me);
      pulse(me, 'squash');
      p.eyes = 'down';
      await wait(160, g);
      // Up it springs, and there's a bowl.
      const nap = { bowl: null };
      naps.set(me, nap);
      await animate(560, g, t => {
        me.jump = t < 0.55 ? (RIM + 7) * s * easeOut(t / 0.55) : lerp(RIM + 7, RIM - 1, easeInOut((t - 0.55) / 0.45)) * s;
        if (t > 0.3 && !nap.bowl) { nap.bowl = bowlProp(me); fx.puff(me.x, me.y - 4 * s, s, '#E4F3FA'); }
        if (nap.bowl) nap.bowl.alpha = Math.min(1, nap.bowl.alpha + 0.12);
      });
      nap.bowl.alpha = 1;
      p.eyes = 'closed';
      // In it goes: thin at first, then it spreads and fills the bowl, slopping up and down.
      p.legs = 'none';
      await animate(520, g, t => { me.jump = lerp(RIM - 1, 2, easeInOut(t)) * s; hold(me, 15 - 2 * Math.sin(Math.PI * t), 14 + 3 * Math.sin(Math.PI * t)); });
      me.jump = s;
      p.variant = 'poured';
      nap.bowl.tail = true;
      await animate(700, g, t => { hold(me, q.w, q.h + 2 * Math.sin(t * 3 * Math.PI) * (1 - t)); });
      hold(me, q.w, q.h);
    },
    // It breathes in there, a row up and down.
    sleeping(me, now) {
      if (!naps.get(me)) return;
      const q = pouredOf(me);
      hold(me, q.w, q.h + (Math.sin(now / 1100) > 0.2 ? 0 : -1));
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, p = me.pose, nap = naps.get(me), q = pouredOf(me);
      naps.delete(me);
      if (!nap) return;
      try {
        p.eyes = 'center';
        hold(me, q.w, q.h);
        await wait(450, g);
        p.blink = true; await wait(160, g); p.blink = false;
        await wait(200, g);
        // Out of it, long and thin, and down.
        if (nap.bowl) nap.bowl.tail = false;
        p.variant = null;
        await animate(480, g, t => { me.jump = lerp(1, RIM - 1, easeInOut(t)) * s; hold(me, 15 - 3 * Math.sin(Math.PI * t), 14 + 5 * Math.sin(Math.PI * t)); });
        p.legs = 'stand';
        me.shape = { ...me.shapes.normal };
        setShape(me, 'normal', 'front');
        await wait(140, g);
        const from = me.jump;
        await animate(420, g, t => {
          me.jump = lerp(from, 0, t) + 4 * 4 * s * t * (1 - t);
          if (t > 0.5 && props.has(nap.bowl)) { props.delete(nap.bowl); fx.puff(me.x, me.y - 4 * s, s, '#E4F3FA'); }
        });
        me.jump = 0;
        pulse(me, 'squash');
        await wait(150, g);
      } finally {
        if (nap.bowl) props.delete(nap.bowl);
        me.jump = 0;
        Object.assign(p, { variant: null, legs: 'stand', blink: false });
        me.shape = { ...me.shapes.normal };
        setShape(me, 'normal', 'front');
      }
    },
  },
};
