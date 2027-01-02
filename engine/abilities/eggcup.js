// He sleeps where eggs do, in an egg cup, with a knitted cosy on. Two of the King's men stand guard: soldiers of toast. One of them has a look at
// him now and then, and leans over a little, and thinks of something. The other one sees it. Then they both look straight ahead again.

import { env, wait, animate, easeInOut, easeOut, rand } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { turnedAbout } from './whaleparts.js';
import { placeOn } from './footing.js';
import { composed, toastProp, popsUp, CRUMBS, DUST } from './humptyparts.js';

const DEEP = 3;                  // how high over the ground his feet are in there (his pixels)
const FAR = 13;                  // where the guards stand
const CUP = sprite(`
WWWWWWWWWWWw
BWBWBWBWBWBb
WBWBWBWBWBWw
.WWWWWWWWWw.
..wWWWWWww..
....WWWw....
...WWWWWw...
..BBBBBBBb..`, { W: '#E8EDF8', w: '#BCC6DC', B: '#5C86D8', b: '#3E62AE' }, -6, -8);
const COSY = sprite(`
....YY....
....YY....
...RRRR...
..YRYRYR..
.RRRRRRRR.
.YRYRYRYR.
RRRRRRRRRR
yYyYyYyYyY`, { R: '#C8504A', Y: '#F4C95A', y: '#FFF2B0' }, -5, -8);

// The cup and the cosy: `up` how much of the cup has come out of the ground, `cosy` how far over his head that is (his pixels), `on` whether it is there.
function bedProp(me) {
  const o = { kind: 'eggcup', owner: me, up: 0, cosy: 14, on: false, alpha: 1 };
  o.drawFront = now => {
    const { s } = me, { ctx } = env, x = Math.round(me.x), y = Math.round(me.y);
    ctx.save(); ctx.beginPath(); ctx.rect(x - 20 * s, y - 60 * s, 40 * s, 60 * s); ctx.clip();
    blit(CUP, x, y + Math.round(8 * (1 - o.up)) * s, s, now, null);
    ctx.restore();
    if (!o.on) return;
    // (It is pulled down to his brows, and goes along when he rocks.)
    const high = (13 + o.cosy) * s, a = me.rot;
    turnedAbout(x + Math.sin(a) * high, y - me.jump - Math.cos(a) * high, 10 * s, a, (X, Y) => blit(COSY, X, Y, s, now, null));
  };
  props.add(o);
  return o;
}

export default {
  label: 'Egg cup nap',
  sleep: {
    zeds: me => ({ x: me.x + 6 * me.s, y: me.y - me.jump - 19 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, { s } = me;
      standHere(me);
      setShape(me, 'normal', 'front'); snapShape(me);
      p.eyes = 'down'; await wait(280, g);
      const bed = bedProp(me), gear = me.napGear = { bed, guards: [], next: 0, from: -1e9 };
      // Up it comes under him, and in he drops.
      fx.burst(me.x, me.y, s, DUST, 8, 10, 0, 300);
      p.eyes = 'wide';
      await animate(420, g, t => { bed.up = easeOut(t); me.jump = (14 * Math.sin(Math.PI * t * 0.5)) * s; });
      await animate(200, g, t => { me.jump = (DEEP + (14 - DEEP) * (1 - t * t)) * s; });
      me.jump = DEEP * s; pulse(me, 'squash');
      p.eyes = 'center';
      await animate(620, g, t => { me.rot = 0.12 * Math.sin(t * 9) * (1 - t); });
      me.rot = 0;
      bed.on = true;
      await animate(460, g, t => { bed.cosy = 14 * (1 - easeInOut(t)); });
      bed.cosy = 0; pulse(me, 'squash');
      // The guards, where there is room for them.
      const base = me.anchor && baseOf(me.anchor), q = base?.geom();
      for (const side of [-1, 1]) {
        const x = me.x + side * FAR * s;
        if (!q || x < q.x1 + 3 * s || x > q.x2 - 3 * s || x < 3 * s || x > env.W - 3 * s) continue;
        const man = toastProp(me, placeOn(base, x, me.y));
        man.side = side; gear.guards.push(man);
        fx.burst(x, me.y, s, CRUMBS, 4, 7, 30, 300);
        await popsUp(g, man, 360);
      }
      p.eyes = 'closed'; await wait(420, g);
    },
    sleeping(me, now) {
      const gear = me.napGear;
      if (!gear) return;
      me.jump = DEEP * me.s;
      me.rot = 0.03 * Math.sin(now / 1100);
      me.pose.breath = false;
      gear.next ||= now + rand(3500, 6000);
      if (now > gear.next) { gear.from = now; gear.next = now + rand(11000, 19000); gear.hungry = Math.random() < 0.5 ? 0 : 1; }
      const t = (now - gear.from) / 1000, [a, b] = gear.hungry ? [...gear.guards].reverse() : gear.guards;
      for (const man of gear.guards) Object.assign(man, { eyes: now % 3700 < 130 ? 'closed' : 'center', lean: 0, hop: 0 });
      if (!a || t > 4.6) return;
      const to = man => (man.side < 0 ? 'right' : 'left');
      // He looks. He leans over. (Butter.) The other one looks at him, and stamps.
      if (t < 3.3) { a.eyes = to(a); a.lean = -a.side * 0.26 * easeInOut(Math.min(1, Math.max(0, (t - 0.7) / 1.4))); }
      else a.eyes = t < 3.9 ? (a.side < 0 ? 'left' : 'right') : 'center';
      if (b && t > 2.2) { b.eyes = t < 4.2 ? to(b) : 'center'; b.hop = t > 2.9 && t < 3.3 ? 2.4 * Math.sin(Math.PI * (t - 2.9) / 0.4) : 0; }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, { s } = me, gear = me.napGear;
      me.rot = 0;
      p.eyes = 'closed'; await wait(200, g);
      p.eyes = 'left'; await wait(360, g); p.eyes = 'right'; await wait(360, g); p.eyes = 'center';
      if (!gear) return;
      const { bed, guards } = gear;
      await animate(300, g, t => { bed.cosy = 9 * t; for (const man of guards) man.up = 1 - t * t; });
      for (const man of guards) props.delete(man);
      fx.puff(me.x, me.y - 26 * s, s);
      bed.on = false;
      await animate(260, g, t => { me.jump = (DEEP + 11 * Math.sin(Math.PI * t * 0.5)) * s; });
      await animate(220, g, t => { me.jump = (DEEP + 11) * s * (1 - t * t); bed.up = 1 - t; });
      props.delete(bed);
      me.jump = 0; pulse(me, 'squash');
      me.napGear = null;
    },
    cutShort(me) {
      if (me.napGear) { props.delete(me.napGear.bed); for (const man of me.napGear.guards) props.delete(man); }
      composed(me);
    },
  },
};
