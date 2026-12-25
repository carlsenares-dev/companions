// A pest! It hides behind its hands. The pest comes nearer. And then it screams, without a sound, and there's no more pest.

import { clockNow } from '../clock.js';
import { wait, animate, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { miteTo, killMite } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { knockFlying } from './knockback.js';
import { ringsProp, skyProp, skyTo } from './skywaves.js';

export default {
  label: 'Screams it away',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    let rings = null, sky = null;
    try {
      p.variant = 'mute'; p.eyes = 'wide'; me.rotAround = 'feet';
      const near = duel ? null : miteTo(g, mite, me.x + dir * 15 * s, 900);
      near?.catch(() => {});
      await animate(duel ? 200 : 900, g, t => { me.rot = 0.03 * Math.sin(clockNow() / 19) * t - dir * 0.08 * t; });
      await near;
      setShape(me, 'side', 'side', dir);
      p.variant = 'loud'; p.pace = 4; pulse(me, 'sideSquash');
      rings = ringsProp(me, { dir, far: 40 });
      sky = skyProp(me, { wide: 24, tall: 16 });
      let flight = null;
      await animate(duel ? 420 : 1250, g, t => {
        me.rot = -dir * 0.1 + 0.03 * Math.sin(clockNow() / 21); sky.big = Math.min(0.9, t * 5); sky.fast = 5;
        if (!flight && t > (duel ? 0.5 : 0.22) && mite.alive) {
          if (duel) { mite.hit = 1; killMite(mite); flight = Promise.resolve(); }
          else flight = knockFlying(g, mite, dir, { far: 46, high: 9, ms: 950 });
        }
        if (!duel && Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x + dir * 9 * s, y: me.y - (3 + Math.random() * 10) * s, vx: dir * 40 * s, vy: 0, life: 380, size: 0.5, color: Math.random() < 0.5 ? '#E9702B' : '#3F6CA8', fade: 0.6 });
      });
      rings.on = false; p.pace = 1; p.variant = 'calm'; me.rot = 0;
      const calm = skyTo(g, sky, 0, duel ? 160 : 500);
      calm.catch(() => {});
      await flight; await calm;
      if (!duel) { setShape(me, 'normal', 'front'); p.variant = 'mute'; p.eyes = 'center'; await wait(450, g); }
    } finally {
      if (rings) rings.on = false;
      if (sky) props.delete(sky);
      if (isCurrent(g)) { me.rot = 0; Object.assign(p, { variant: null, eyes: 'center', pace: 1 }); setShape(me, 'normal', 'front'); }
      else if (rings) props.delete(rings);
    }
  },
};
