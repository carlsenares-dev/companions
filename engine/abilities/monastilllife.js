// A pest! Off comes the frame, over it flies, and lands round the pest: now that is a painting, too. It keeps quite still. She looks at it
// for a moment, as people do. Then it falls off the wall.

import { wait, animate, lerp, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { killMite } from '../acts.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { placeOn } from './footing.js';
import { groundOf } from './weapons.js';
import { besideIt, itself } from './heavyblow.js';
import { pictureProp, FRAME, UNDER } from './monaparts.js';

export default {
  label: 'Still life',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, { s } = me, dir = Math.sign(mite.x - me.x) || 1;
    let frame = null, land = null, k = 0, back = 0;
    // Large enough for who is to go in: one in a duel can be larger than she is.
    const wide = mite.foe ? Math.max(mite.foe.shapes.normal.bw, mite.foe.shapes.normal.bh + mite.foe.shapes.normal.leg) * mite.foe.s / s + 2 : 0;
    const big = Math.max(s, Math.ceil(s * wide / (FRAME - 2)));
    const o = mite.foe && itself(mite), there = placeOn(mite.ledge ?? (me.anchor && baseOf(me.anchor)), mite.foe?.x ?? mite.x, groundOf(mite));
    const aim = () => { const q = there(); return { x: besideIt(mite, o, q.x, FRAME * big, FRAME * big), y: q.y }; };
    const at = () => {
      const a = { x: me.x, y: me.y - UNDER * s }, b = aim(), u = k - back;
      return { x: lerp(a.x, b.x - big / 2, u), y: lerp(a.y, b.y, u) - 26 * s * u * (1 - u), s: Math.round(lerp(s, big, u)) };
    };
    try {
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left'; p.variant = 'straight';
      await wait(200, g);
      pulse(me, 'squash'); await wait(100, g);
      // (Out from behind her, and from then on in front of everybody.)
      frame = pictureProp(me, at, { layer: -1 });
      me.frameAt = frame;
      pulse(me, 'stretch');
      await animate(440, g, t => { k = t; frame.front = t > 0.3; frame.turn = dir * t * Math.PI * 2; });
      k = 1; frame.turn = 0; frame.land = 0;
      for (const d of [-1, 1]) fx.puff(aim().x + d * 6 * big, aim().y, s);
      mite.hit = 1;
      if (mite.foe) {
        land = pictureProp(me, at, { bare: true, layer: -1 });
        killMite(mite);
        await wait(420, g);
      } else {
        mite.ledge = null;
        land = pictureProp(me, at, { bare: true, layer: -1 });
        await wait(200, g);
        mite.hit = 0;
        p.variant = null;
        await wait(260, g);
        await say(g, 'A still life.', 1100);
        // Down it comes, on its face.
        frame.land = 1; props.delete(land); land = null;
        await animate(240, g, t => { frame.flat = 1 - 0.92 * t * t; });
        killMite(mite);
        fx.burst(aim().x, aim().y - s, s, ['#FFD866', '#E0A32E', ...mite.colors], 14, 14, 20, 460);
        pulse(me, 'squash');
        await wait(200, g);
        await animate(180, g, t => { frame.flat = 0.08 + 0.92 * t; });
      }
      if (land) { props.delete(land); land = null; }
      frame.land = 1;
      // And back round her.
      await animate(400, g, t => { back = t; frame.front = t < 0.7; frame.turn = -dir * t * Math.PI * 2; });
      props.delete(frame); frame = null;
      pulse(me, 'squash');
      p.variant = null; p.eyes = 'center';
      await wait(260, g);
    } finally {
      for (const o of [frame, land]) if (o) props.delete(o);
      me.frameAt = null;
      if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
