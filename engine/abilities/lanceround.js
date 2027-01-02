// Don Quixote against a pest: lance level, and off he charges, right over it and on. Where did it go? He turns round to look, the lance,
// far too long for that, comes round after him, over his head and down. On the pest, as it happens. He takes it for skill.
// (Beside the other one in a duel he charges nowhere: he lowers the lance the wrong way first, and it comes round just the same.)

import { animate, clamp, easeInOut, easeOut, isCurrent, lerp, tick, wait } from '../core.js';
import { setShape } from '../companion.js';
import { killMite } from '../acts.js';
import { topOf } from '../pests.js';
import * as fx from '../particles.js';
import { shove } from './weapons.js';
import { DOWN, LEVEL, couch, roomAlong, shoulder } from './quixoteparts.js';

const PAST = 15, FIST = 5;                       // how far beyond it he stops, and how high his fist is (his pixels)
const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];

// How far down the lance comes until it lies on that one's back or head.
function onto(me, mite) {
  const top = topOf(mite), far = Math.max(3 * me.s, Math.abs(top.x - me.x));
  return clamp(Math.atan2(far, top.h - FIST * me.s), 0.45, DOWN);
}

export default {
  label: 'Wrong-way charge',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, quick = !!mite.foe;
    const toward = Math.sign(mite.x - me.x) || me.face || 1, room = Math.abs(mite.x - me.x) / s + PAST, passes = !quick && roomAlong(me, toward, room) >= room - 3;
    // The way he charges, and the way it comes round again. (No room beyond it: then he only gets as far as it, and heaves the lance up.)
    const dir = quick ? -toward : toward, back = quick || passes ? -dir : dir;
    const look = way => (way > 0 ? 'right' : 'left');
    try {
      setShape(me, 'side', 'side', dir);
      p.eyes = look(dir);
      await animate(quick ? 190 : 380, g, t => { couch(me, lerp(1.07, LEVEL - 0.04, easeInOut(t)), 0.9 * t); me.rot = -dir * 0.1 * t; });
      if (!quick) {
        await wait(160, g);
        const far = passes ? room : Math.max(0, room - PAST - 13), from = me.x;
        p.legs = 'walk';
        await shove(g, from + dir * far * s, 240 + far * 17, t => t * t * (1.6 - 0.6 * t), t => {
          const gone = Math.abs(me.x - from) / s, over = passes ? clamp(1 - Math.abs(gone - (room - PAST)) / 9, 0, 1) : 0;
          p.stride = gone / 1.7;
          me.rot = dir * lerp(-0.1, 0.12, t);
          me.jump = 8.5 * s * Math.sin(over * Math.PI / 2);         // (He doesn't even notice what he jumped over.)
          couch(me, LEVEL - 0.04, 0.9);
        });
        Object.assign(p, { legs: 'stand', stride: 0 });
        me.jump = 0;
        fx.burst(me.x + dir * 3 * s, me.y - s, s, DUST, 6, 6, 20, 320);
        await animate(160, g, t => { me.rot = dir * 0.12 * (1 - easeOut(t)); });
        // Gone?
        if (passes) { p.eyes = 'wide'; await wait(300, g); p.eyes = look(dir); await wait(260, g); p.eyes = 'up'; await wait(240, g); }
      } else await wait(150, g);
      me.rot = 0;
      // Round he turns, and round comes the lance.
      await animate(quick ? 110 : 260, g, t => couch(me, lerp(LEVEL - 0.04, 0, easeInOut(t)), 0.9));
      setShape(me, 'side', 'side', back);
      p.eyes = look(back);
      for (let i = 0; me.face !== back && i < 40; i++) await tick(g);          // (upright until he has turned)
      const end = onto(me, mite);
      await animate(quick ? 150 : 210, g, t => { couch(me, lerp(0, end, t * t), 0.9); me.rot = back * 0.08 * t; });
      const top = topOf(mite);
      killMite(mite);
      fx.star(top.x, me.y - Math.max(top.h, 2 * s), 460);
      fx.burst(top.x, me.y - Math.max(top.h, 2 * s), s, ['#FFF3A0', '#FFD84A', '#FFFFFF'], 8, 9, 24, 380);
      // It springs up, and comes to rest. Oh!
      p.eyes = 'wide';
      await animate(340, g, t => { couch(me, (quick ? end : lerp(end, DOWN, easeOut(t))) - 0.24 * Math.sin(Math.PI * t) * (1 - 0.4 * t), 0.9); me.rot = back * 0.08 * (1 - t); });
      me.rot = 0;
      await wait(quick ? 60 : 420, g);
      // Just as he meant it.
      const a = quick ? end : DOWN;
      await animate(quick ? 200 : 360, g, t => couch(me, lerp(a, 0.2, easeInOut(t)), lerp(0.9, 0.2, t)));
      shoulder(me);
      setShape(me, 'normal', 'front');
      if (!quick) {
        Object.assign(p, { eyes: 'closed', armR: 'up' });
        await wait(480, g);
        Object.assign(p, { eyes: 'center', armR: 'side' });
      }
      await wait(160, g);
    } finally {
      shoulder(me);
      me.jump = 0;
      if (isCurrent(g)) { Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center' }); me.rot = 0; setShape(me, 'normal', 'front'); }
    }
  },
};
