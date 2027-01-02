// She hangs up her picture, and climbs out of it to see how it looks from over there. Nice sky. Nice bridge. But something is
// missing. She comes closer, and hangs it straight. No, that isn't it. Then she knows, and gets back in. There.

import { may, wait, animate, lerp, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { footing } from './footing.js';
import { roomBeside } from './roombeside.js';
import { pictureProp, hangUp, comeDown, takeDown, highAt, UNDER } from './monaparts.js';

const BESIDE = 15;               // how far from it she looks at it (her pixels)

export default {
  label: 'Something\'s gone',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, { s } = me;
    standHere(me);
    const room = me.anchor && roomBeside(me, 13, { gap: 3 });
    let wall = null, picture = null;
    try {
      p.eyes = 'center'; p.variant = null;
      wall = await hangUp(g);
      await wait(700, g);
      if (!room || baseOf(me.anchor) !== room.ledge || !may(g, 'medium')) {         // (nowhere to look at it from: she's a painting for a while)
        for (const eyes of ['left', 'right', 'center']) { p.eyes = eyes; await wait(700, g); }
        await comeDown(g, wall); wall = null;
        return;
      }
      const { side } = room, feet = footing(me), high = highAt(me.y, s), to = side > 0 ? 'left' : 'right';
      const hop = (a, b, up) => animate(380, g, t => { feet.by(side * BESIDE * s * lerp(a, b, t)); me.jump = (lerp(a ? 0 : high, b ? 0 : high, t) + up * 4 * t * (1 - t)) * s; });
      // Out of it, over the edge.
      picture = pictureProp(me, () => { const q = feet.at(); return { x: q.x, y: q.y - (high + UNDER) * s, s }; }, { nail: 1, layer: -1 });
      me.frameAt = picture;
      takeDown(me, wall); wall = null;
      me.jump = high * s;
      await hop(0, 1, 5);
      pulse(me, 'squash'); fx.puff(me.x, me.y, s);
      await wait(260, g);
      // So this is what everybody comes to see.
      setShape(me, 'side', 'side', -side);
      p.eyes = to;
      await wait(900, g);
      p.variant = 'straight';
      await say(g, 'Something is missing.', 1500);
      // Closer. It hangs a little crooked. Now it hangs a little crooked the other way.
      const step = (a, b, ms) => animate(ms, g, t => { feet.by(side * lerp(a, b, t) * s); p.legs = Math.floor(t * 6) % 2 ? 'walkA' : 'walkB'; });
      await step(BESIDE, BESIDE - 4, 420); p.legs = 'stand';
      for (const [a, b] of [[0, 0.1], [0.1, -0.07], [-0.07, 0]]) { pulse(me, 'lean'); await animate(260, g, t => { picture.tilt = side * lerp(a, b, t); }); await wait(300, g); }
      await step(BESIDE - 4, BESIDE, 420); p.legs = 'stand';
      await wait(500, g);
      // No. She looks at you. Oh.
      setShape(me, 'normal', 'front');
      p.eyes = 'up'; await wait(800, g);
      p.eyes = 'wide'; p.variant = 'ooh'; fx.star(me.x + s / 2, me.y - 19 * s, 600);
      await wait(620, g);
      p.eyes = to; p.variant = null;
      pulse(me, 'squash'); await wait(110, g);
      await hop(1, 0, 6);
      feet.by(0); props.delete(picture); picture = null;
      wall = pictureProp(me, () => ({ x: me.x, y: me.y - me.jump - UNDER * s, s }), { bare: true, nail: 1, layer: -1 });
      Object.assign(me, { hungOn: wall, jump: high * s, rotAround: 'top' }); p.legs = 'none'; p.eyes = 'center'; p.variant = 'grin';
      await animate(600, g, t => { me.rot = wall.tilt = 0.09 * Math.cos(t * 11) * (1 - t); });
      me.rot = wall.tilt = 0;
      await say(g, 'There.', 900);
      await comeDown(g, wall); wall = null;
    } finally {
      if (picture) props.delete(picture);
      takeDown(me, wall); me.frameAt = null;
      if (isCurrent(g)) { Object.assign(p, { eyes: 'center', variant: null }); setShape(me, 'normal', 'front'); }
    }
  },
};
