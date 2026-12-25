// Gone in a puff of soot, as Krampus comes and goes on St. Nicholas Eve: he grins, rattles his
// chain once, and a cloud of soot bursts up around him and he's gone; a moment later soot bursts
// up where he's going, and there he is, landing with a clatter, shaking the soot out of his fur.

import { wait, animate, rand, pick } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { clank } from './chainrattle.js';
import { stomp } from './goatleap.js';

const SOOT = ['#1E1A1C', '#2A2526', '#3A3536', '#5A5455'];

// A cloud of soot billowing out over his whole body, standing at (x, y): n puffs.
function cloud(me, x, y, n = 24) {
  const s = me.s, h = (me.shapes.normal.bh + me.shapes.normal.leg) * s;
  for (let k = 0; k < n; k++) {
    fx.emit({ kind: 'square', x: x + rand(-6, 6) * s, y: y - rand(0.05, 0.9) * h, vx: rand(-9, 9) * s, vy: -rand(1, 7) * s,
      life: rand(450, 850), size: rand(0.9, 1.6), color: pick(SOOT), shrink: true, fade: 0.85 });
  }
}

export default {
  label: 'Comes and goes in a puff of soot',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    // A grin and a rattle, and the soot swallows him.
    setShape(me, 'normal', 'front');
    p.eyes = 'closed';
    clank(me, { notes: 1, links: 3 });
    pulse(me, 'squash');
    await wait(320, g);
    p.eyes = 'center';
    cloud(me, me.x, me.y);
    await animate(260, g, t => { me.alpha = 1 - t; if (Math.random() < 0.5) cloud(me, me.x, me.y, 3); });
    me.alpha = 0;
    await wait(rand(420, 620), g);
    // There: a burst of soot, and out of it he drops onto his hooves.
    end = spotPoint(me, spot) || end;
    Object.assign(me, { x: end.x, y: end.y, s: spotScale(me, spot) });
    cloud(me, me.x, me.y);
    await animate(220, g, t => { me.alpha = t; });
    me.alpha = 1;
    pulse(me, 'squash');
    stomp(me, 6);
    await wait(260, g);
    // A shake, and the last of the soot falls out of his fur.
    me.rotAround = 'feet';
    try {
      await animate(420, g, t => {
        me.rot = 0.09 * Math.sin(t * 6 * Math.PI) * (1 - t);
        if (Math.random() < 0.35) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * me.s, y: me.y - rand(3, 13) * me.s, vy: rand(1, 4) * me.s, g: 30 * me.s,
          life: 380, size: rand(0.4, 0.7), color: pick(SOOT), fade: 1 });
      });
    } finally { me.rot = 0; }
  },
};
