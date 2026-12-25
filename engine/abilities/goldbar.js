// A heavy gold bar (King Midas). With a twinkle a gold bar is in his hands, and it's heavy: he sags
// under it and wobbles. Up over his head it goes, and he heaves it off in a high arc, tumbling and
// glinting. Thunk! It comes down on it in a puff of dust and drops to the ground, where it lies a
// moment with a glint and fades. He dusts off his hands.

import { wait, animate, lerp, clamp, pick } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { drawTurned, groundOf } from './weapons.js';
import { headTop } from './ontop.js';
import { glints, SPARKS } from './gilded.js';

// The bar, its middle at (0, 0): a light top face, a gold front, darker underneath.
const BAR = sprite(['.JWJJJ.', 'JYYYYYy', 'YYYYYYy', 'yyyyyyz'].join('\n'), { W: '#FFFFFF', J: '#FFF1A0', Y: '#FFD23F', y: '#C9921A', z: '#9A6A12' }, -3, -2);
const DUST = ['#EDE7DF', '#D8CFC2', '#C9BFB0'];

// The bar as a prop in front of everyone, at (x, y) turned `angle`.
function barProp(me) {
  const bar = { kind: 'goldBar', owner: me, x: me.x, y: me.y, angle: 0, alpha: 1 };
  bar.drawFront = now => drawTurned(BAR, bar.x, bar.y, me.s, bar.angle, null, now);
  props.add(bar);
  return bar;
}

// Between his hands, a little above them.
const between = me => { const a = handPoint(me, 'L'), b = handPoint(me, 'R'); return { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - me.s }; };

export default {
  label: 'A heavy gold bar',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || me.face || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    let bar = null;
    const hold = () => Object.assign(bar, between(me));
    try {
      // A twinkle, and it's in his hands: heavy! He sags and wobbles.
      Object.assign(p, { armL: -0.6, armR: -0.6, armsFront: true });
      await wait(120, g);
      bar = barProp(me);
      hold();
      glints(bar.x, bar.y - s, s, 4, 3);
      p.eyes = 'down';
      pulse(me, 'squash');
      me.rotAround = 'feet';
      await animate(560, g, t => { me.rot = 0.06 * Math.sin(t * Math.PI * 3); hold(); });
      me.rot = 0;
      // Up over his head...
      Object.assign(p, { armL: 'up', armR: 'up', armsFront: false, eyes: dir > 0 ? 'right' : 'left' });
      pulse(me, 'stretch');
      const low = { x: bar.x, y: bar.y };
      await animate(260, g, t => { const top = headTop(me); bar.x = lerp(low.x, top.x, t); bar.y = lerp(low.y, top.y - 2 * s, t); });
      await wait(120, g);
      // ...and off it goes in a high arc, tumbling.
      Object.assign(p, { armL: 'reach', armR: 'reach' });
      const from = { x: bar.x, y: bar.y }, aim = () => (mite.foe ? { x: mite.x, y: mite.y } : { x: mite.x, y: groundOf(mite) - 2 * s });
      const ms = clamp((Math.abs(aim().x - from.x) / s) * 9, 460, 820);
      await animate(ms, g, t => {
        const q = aim();
        bar.x = lerp(from.x, q.x, t);
        bar.y = lerp(from.y, q.y, t) - 4 * 16 * s * t * (1 - t);
        bar.angle = dir * t * Math.PI * 1.5;
        if (Math.random() < 0.25) fx.emit({ kind: 'square', x: bar.x, y: bar.y, vx: 0, vy: 0, life: 260, size: 0.5, color: pick(SPARKS), shrink: true, fade: 0.8 });
      });
      // Thunk!
      bar.angle = 0;
      Object.assign(p, { armL: 'side', armR: 'side' });
      mite.hit = 1;
      fx.burst(bar.x, bar.y + s, s, DUST, 10, 9, 30, 380);
      fx.burst(bar.x, bar.y, s, SPARKS, 6, 7, 0, 300);
      const y0 = bar.y, ground = groundOf(mite) - 2 * s;
      if (ground - y0 > s) await animate(200, g, t => { bar.y = lerp(y0, ground, t * t); });
      fx.burst(bar.x, ground + 2 * s, s, DUST, 6, 6, 20, 300);
      killMite(mite);
      mite.hit = 0;
      // He dusts off his hands.
      p.swap = { M: 'o' };
      for (let k = 0; k < 2; k++) {
        Object.assign(p, { armL: -0.6, armR: -0.6, armsFront: true }); await wait(140, g);
        Object.assign(p, { armL: 'side', armR: 'side', armsFront: false }); await wait(140, g);
      }
      glints(bar.x, bar.y - s, s, 3, 2);
      await animate(400, g, t => { bar.alpha = 1 - t; });
    } finally {
      if (bar) props.delete(bar);
      me.rot = 0;
      p.swap = null;
      Object.assign(p, { armL: 'side', armR: 'side', armsFront: false, eyes: 'center' });
    }
    await wait(150, g);
  },
};
