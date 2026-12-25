// What pigeons do (Coo). The pest turns up, and she's off, up and over it, quite unhurried. She looks the other way.
// Something small and white drops. It's said to bring luck, and it does, though not to the pest.
//
// She's back on her spot before anyone can prove anything.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, isCurrent, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { beat, clap, feathers, headroom } from './pigeonwings.js';
import { topOf } from '../pests.js';

const DROP = [[0, 0, '#FFFFFF'], [-1, 1, '#FFFFFF'], [0, 1, '#FFFFFF'], [1, 1, '#E6EAF0'], [0, 2, '#E6EAF0'], [0, 1, '#8B93A3']];
const BLOT = [[-2, 1], [-1, 0], [0, 0], [1, 0], [2, 1], [-1, 1], [0, 1], [1, 1], [-2, 2], [1, 2], [1, 3]];
const WHITE = ['#FFFFFF', '#E6EAF0', '#FFFFFF'];

export default {
  label: 'Drops something from above',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, x0 = me.x, dir = Math.sign(mite.x - me.x) || 1;
    let drop = null, blot = null;
    try {
      if (!mite.foe) await miteTo(g, mite, me.x + dir * 21 * s, 600);
      turnTo(me, dir);
      pulse(me, 'sideSquash');
      await wait(80, g);
      turnTo(me, dir);
      clap(me); feathers(me, 2);
      me.moving = true;
      // Over it.
      const up = headroom(me, 22), aim = mite.x;
      await animate(clamp(Math.abs(aim - x0) / (52 * s), 0.45, 1.5) * 1000, g, t => {
        me.x = lerp(x0, aim, easeInOut(t));
        me.jump = up * Math.min(1, Math.sin(Math.PI * Math.min(0.5, t * 0.75)) + 0.08 * Math.sin(t * 20));
        p.variant = beat(me, clockNow(), 170);
      });
      // She looks the other way.
      turnTo(me, 0);
      p.eyes = dir > 0 ? 'left' : 'right';
      const high = me.jump;
      await animate(260, g, t => { me.jump = high + Math.sin(t * Math.PI) * s; p.variant = beat(me, clockNow(), 170); });
      drop = { kind: 'drop', owner: me, x: aim, y: me.y - high - 2 * s, draw(now) { blit(DROP, drop.x, drop.y, s, now, null); } };
      props.add(drop);
      const from = drop.y, down = () => (mite.foe ? mite.foe.y : mite.y) - topOf(mite).h - s;
      await animate(330, g, t => { drop.y = lerp(from, down(), t * t); me.jump = high + 2 * s * t; p.variant = beat(me, clockNow(), 170); });
      props.delete(drop); drop = null;
      // Splat.
      mite.hit = 1;
      const y = down() + s;
      fx.burst(aim, y, s, WHITE, 12, 12, 40, 380);
      if (!mite.foe) {
        blot = { kind: 'blot', owner: me, draw() {}, drawFront(now) { if (mite.alive) blit(BLOT.map(([c, r]) => [c, r, '#FFFFFF']), mite.x, mite.y - mite.back * mite.s, mite.s, now, null); } };
        props.add(blot);
        mite.hit = 0;
        await animate(420, g, () => { p.variant = beat(me, clockNow(), 170); });
      }
      killMite(mite);
      // And back, as if she'd never been away.
      const h = me.jump, back = Math.sign(x0 - me.x);
      if (back) turnTo(me, back);
      const x1 = me.x;
      await animate(620, g, t => { me.x = lerp(x1, x0, easeInOut(t)); me.jump = h * (1 - easeInOut(t)); p.variant = beat(me, clockNow(), 190); });
      p.variant = null;
      me.jump = 0;
      turnTo(me, 0);
      pulse(me, 'squash');
      me.moving = false;
      p.eyes = 'up';
      if (mite.foe) await wait(200, g); else { await wait(260, g); await say(g, 'What?', 700); }
    } finally {
      if (drop) props.delete(drop);
      if (blot) props.delete(blot);
      if (isCurrent(g)) { Object.assign(me, { x: x0, jump: 0, moving: false }); Object.assign(p, { variant: null, eyes: 'center' }); }
    }
    setShape(me, 'normal', 'front');
  },
};
