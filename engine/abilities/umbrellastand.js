// Where umbrellas sleep (the Kasa-obake): a painted umbrella stand pops up under it as it hops,
// and it plops down into it, furled tight with its ribbon round it, its foot out of sight and its
// eye shut. It leans on the rim, rocks a little now and then, and snores. Awake, it springs out,
// the stand goes away in a puff and it shakes itself loose.
//
// A design needs a "furled" look for it.

import { env, animate, easeOut, lerp, wait } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';

const COLORS = { W: '#F7F5EE', w: '#DEDDD6', d: '#BDBFC0', B: '#3E6FB5', b: '#2C5190', k: '#4A5568' };
// Its far rim (behind whoever's in it) and the rest, the middle of its foot on (0, 0).
const BACK = sprite(['.kkkkkkkkk.', 'kkkkkkkkkkk'].join('\n'), COLORS, -5, -10);
const FRONT = sprite([
  'BWWWWWWWWwB',
  '.WWWWWWWwd.',
  '.WWBWWWBwd.',
  '.WBBBWBBBd.',
  '.BWWWBWWwB.',
  '.WWWWWWWwd.',
  '.WWWWWWWwd.',
  '.BBBBBBBbb.',
].join('\n'), COLORS, -5, -8);
const DEEP = 1;                  // its foot is this far above the ground in it, its pixels
const LEAN = 0.09;               // how far it leans on the rim (radians)

// The stand under it, coming up out of the ground as grow goes from 0 to 1.
function stand(me, x, y) {
  const s = me.s, st = { kind: 'umbrellastand', redraw: 'still', owner: me, x, y, grow: 0, rattle: 0 };
  const part = px => now => {
    const ctx = env.ctx, X = st.x + st.rattle * s;
    ctx.save();
    ctx.beginPath(); ctx.rect(X - 8 * s, st.y - 12 * s, 16 * s, 12 * s); ctx.clip();
    blit(px, X - s / 2, st.y + 10 * s * (1 - st.grow), s, now, null);
    ctx.restore();
  };
  st.draw = part(BACK); st.drawFront = part(FRONT);
  props.add(st);
  return st;
}

export default {
  label: 'Sleeps in an umbrella stand',
  sleep: {
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - me.jump - (me.shape.leg + 13) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      me.umbrellaStand = null;                                    // (from a nap that was cut short)
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      pulse(me, 'squash');
      await wait(180, g);
      const st = stand(me, me.x, me.y);
      st.dir = Math.random() < 0.5 ? -1 : 1;                      // the way it leans
      me.umbrellaStand = st;
      // A hop, furled at the top of it, as the stand comes up under it, and in it goes.
      await animate(300, g, t => { me.jump = 15 * s * easeOut(t); st.grow = easeOut(Math.min(1, t * 1.3)); });
      p.variant = 'furled';
      await wait(90, g);
      await animate(200, g, t => { me.jump = lerp(15, DEEP, t * t) * s; });
      fx.burst(me.x, me.y - 8 * s, s, ['#FFFFFF', '#E4E9EE'], 5, 6, 0, 260);
      await animate(420, g, t => { st.rattle = 0.7 * Math.sin(t * Math.PI * 6) * (1 - t); me.rot = st.dir * LEAN * easeOut(t) + 0.05 * Math.sin(t * Math.PI * 4) * (1 - t); });
      st.rattle = 0;
    },
    // Leaning on the rim, rocking a little now and then.
    sleeping(me, now) {
      const nap = me.umbrellaStand;
      if (!nap) return;
      const wave = Math.max(0, Math.sin(now / 2600) - 0.6) / 0.4;
      me.jump = DEEP * me.s;
      me.rot = nap.dir * (LEAN + 0.03 * wave * Math.sin(now / 240));
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, st = me.umbrellaStand;
      me.umbrellaStand = null;
      me.rot = 0;
      // Out it springs, the stand gone in a puff under it.
      await animate(240, g, t => { me.jump = lerp(DEEP, 15, easeOut(t)) * s; });
      if (st) { props.delete(st); fx.puff(st.x, st.y - 4 * s, s); }
      p.variant = null;
      await animate(210, g, t => { me.jump = 15 * s * (1 - t * t); });
      me.jump = 0;
      pulse(me, 'squash');
      // A shake to get loose.
      await animate(360, g, t => { me.rot = 0.09 * Math.sin(t * Math.PI * 6) * (1 - t); });
      me.rot = 0;
    },
  },
};
