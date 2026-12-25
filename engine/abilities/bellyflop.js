// Maple's way with a pest: she stands up tall, arms in the air, as dangerous as she can look. The pest isn't
// afraid. It comes closer to have a look, right up to her feet. She sways on her two hind legs, windmills
// with her arms, loses her balance and comes down on it, all of her. She looks about for it, left and right.
// Gone! So it worked.
//
// Standing tall is standtall.js's. In a duel the other isn't curious, so she totters over to it, tall as she
// is, and falls on it from there.

import { wait, animate, clamp, lerp, rand, easeOut } from '../core.js';
import { later } from '../clock.js';
import { setShape, pulse } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { shove, onSurface } from './weapons.js';
import { upTall, hold, onAllFours } from './standtall.js';

const DUST = ['#E9E2D8', '#D8CFC2', '#FFFFFF'];

export default {
  label: 'Stands up tall, and falls on it',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, toward = dir > 0 ? 'right' : 'left';
    let arms = null;
    try {
      arms = await upTall(g, { fright: false });
      p.eyes = toward;
      if (mite.foe) {
        // Over it totters, arms up.
        const near = onSurface(me, mite.x - dir * 8 * s), ms = clamp(Math.abs(near - me.x) / (26 * s), 0.25, 1.1) * 1000;
        await shove(g, near, ms, t => t, t => { me.rot = 0.09 * Math.sin(t * Math.PI * 5); p.legs = Math.sin(t * Math.PI * 5) > 0 ? 'walkA' : 'walkB'; });
        me.rot = 0; p.legs = 'stand';
      } else {
        say(g, 'Grrr!', 900).catch(() => {});
        const curious = miteTo(g, mite, me.x + dir * 10 * s, 1500);
        curious.catch(() => {});                                 // awaited below
        await hold(g, arms, 1300);
        await curious;
        p.eyes = 'down';
        if (mite.alive) await miteTo(g, mite, me.x + dir * 6 * s, 500);
        // Uh-oh: two legs are not a lot.
        p.eyes = 'wide';
        await animate(760, g, t => { me.rot = dir * 0.2 * t * Math.sin(t * Math.PI * 4); arms.l = 2.2 + 0.9 * Math.sin(t * Math.PI * 7); arms.r = 2.2 - 0.9 * Math.sin(t * Math.PI * 7); });
      }
      // Down it comes, belly first.
      const x0 = me.x, x1 = onSurface(me, mite.foe ? mite.x - dir * 4 * s : mite.x);
      p.eyes = 'closed';
      await shove(g, x1, 300, t => t, t => { me.jump = 4 * 5 * s * t * (1 - t); me.rot = dir * 0.28 * Math.sin(Math.PI * t); arms.l = arms.r = lerp(2.6, 1.6, t); });
      Object.assign(me, { jump: 0, rot: 0 });
      onAllFours(me, arms);
      arms = null;
      p.eyes = 'closed';
      const flat = me.shapes.normal;
      me.shape = { bw: flat.bw + 3, bh: flat.bh - 4, leg: 0 };
      me.nextMorph = 0;
      fx.burst(me.x, me.y, s, DUST, 16, 11, 0, 440);
      if (mite.alive) { mite.hit = 1; killMite(mite); }
      await wait(420, g);
      // Where is it? Not there. Not there either.
      if (Math.abs(me.x - x0) > 40 * s) return;
      for (const e of [toward, dir > 0 ? 'left' : 'right']) { p.eyes = e; await wait(mite.foe ? 140 : 380, g); }
      p.eyes = 'center';
      if (mite.foe) return;
      say(g, 'It worked!', 1200).catch(() => {});
      for (let k = 0; k < 3; k++) later(() => fx.star(me.x + rand(-7, 7) * s, me.y - rand(11, 18) * s, 460), k * 170);
      pulse(me, 'stretch');
      await animate(300, g, t => { me.bob = -Math.round(2 * s * Math.sin(Math.PI * easeOut(t))); });
      me.bob = 0;
      await wait(500, g);
    } finally { me.bob = 0; onAllFours(me, arms); setShape(me, 'normal', 'front'); }
  },
};
