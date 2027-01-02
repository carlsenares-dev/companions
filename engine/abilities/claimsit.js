// All this is his. He has a sign for it: with a crown on it, and he knocks it into the ground wherever he stands. He takes a step back and
// likes it very much. Then it tips. By the time it would fall he is leaning on it, and that was the idea from the start.

import { wait, animate, easeInOut, easeOut, isCurrent, lerp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { lookAround, standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { nowhereToPut, roomierSide, tight } from './endsof.js';
import { footing } from './footing.js';
import { DUST, SHINE } from './pussparts.js';

// (0, 0) is where it stands in the ground.
const SIGN = sprite(`
bbbbbbbbbbb
bYYYYYYYYYb
bYGYYGYYGYb
bYGGYGYGGYb
bYGGGGGGGYb
bYgRgUgRgYb
bYYYYYYYYYb
bbbbbbbbbbb
....BBb....
....BBb....
....BBb....
....BBb....
....BBb....`, { b: '@b', B: '@B', Y: '#FFF4DC', G: '#F8C642', g: '#D9992A', R: '#DF3F3C', U: '#4D8FE0' }, -5, -13);
const AT = 12;                   // how far beside him it goes into the ground (his pixels)
const TIPS = 0.3;               // how far it tips toward him before he has it (radians)

export default {
  label: 'Puts up a sign',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, { s } = me;
    standHere(me);
    if (!me.anchor) return;
    if (nowhereToPut(me) || tight(me, AT + 6)) return lookAround(g);
    const leans = a => { me.rot = a; p.legsTurn = -a; me.bob = -Math.abs(Math.sin(a)) * 3 * s; };      // (his boots stay flat)
    const dir = roomierSide(me), arm = dir > 0 ? 'armR' : 'armL', toIt = dir > 0 ? 'right' : 'left', foot = footing(me);
    const sign = { kind: 'puss-sign', owner: me, up: 9, rot: 0, alpha: 0, drawFront(now) {
      const q = foot.at();
      drawTurned(SIGN, q.x + dir * AT * s, q.y - sign.up * s, s, -dir * sign.rot, me.look, now);
    } };
    try {
      setShape(me, 'normal', 'front');
      p.eyes = toIt;
      props.add(sign);
      // Up, and into the ground, in three knocks.
      await animate(300, g, t => { sign.alpha = t; sign.up = lerp(3, 7, easeOut(t)); p[arm] = 2.4 * easeOut(t); });
      await wait(200, g);
      for (const [from, to] of [[7, 2], [3, 1], [2, 0]]) {
        await animate(170, g, t => { sign.up = lerp(from, to, t * t); me.jump = (1 - t) * 2 * s; });
        me.jump = 0;
        pulse(me, 'squash');
        fx.burst(foot.at().x + dir * AT * s, me.y, s, DUST, 5, 6, 8, 280);
        if (to) await animate(150, g, t => { sign.up = lerp(to, to + 1, t); me.jump = 2 * s * t; });
      }
      await animate(160, g, t => { p[arm] = 2.4 * (1 - t); });
      p[arm] = 'side';
      // A step back. Very good.
      await animate(420, g, t => { foot.by(-dir * 3 * s * easeInOut(t)); me.jump = Math.abs(Math.sin(2 * Math.PI * t)) * s; });
      me.jump = 0;
      await wait(400, g);
      p.eyes = 'closed';
      for (const k of [-1, 1]) fx.star(foot.at().x + dir * (AT + 4 * k) * s, me.y - (k > 0 ? 14 : 11) * s, 480);
      await wait(900, g);
      p.eyes = 'center';
      await wait(500, g);
      // It tips. A little. And a little more.
      await animate(260, g, t => { sign.rot = 0.09 * easeInOut(t); });
      await wait(420, g);
      p.eyes = toIt;
      await wait(260, g);
      p.eyes = 'wide';
      // And he is there, and leans on it. What?
      await animate(420, g, t => {
        sign.rot = lerp(0.09, TIPS, t * t);
        leans(dir * 0.15 * easeOut(t));
        p[arm] = 2 * easeOut(t);
      });
      await wait(260, g);
      p.eyes = 'center';
      await wait(700, g);
      p.eyes = 'closed';
      await animate(1700, g, t => { const k = Math.sin(t * 2 * Math.PI) * 0.02; leans(dir * (0.15 + k)); sign.rot = TIPS + k; });
      p.eyes = dir > 0 ? 'left' : 'right';
      await wait(500, g);
      // He takes it along again. There is so much more to own.
      p.eyes = 'center';
      await animate(260, g, t => { leans(dir * 0.15 * (1 - t)); sign.rot = TIPS * (1 - t); foot.by(-dir * 3 * (1 - t) * s); });
      await animate(260, g, t => { sign.up = 4 * easeOut(t); sign.alpha = 1 - t; });
      fx.burst(foot.at().x + dir * AT * s, me.y - 9 * s, s, SHINE, 5, 7, 10, 380);
      props.delete(sign);
      p[arm] = 'side';
      await wait(250, g);
    } finally {
      props.delete(sign);
      foot.restore();
      if (isCurrent(g)) { Object.assign(me, { rot: 0, jump: 0, bob: 0 }); Object.assign(p, { legsTurn: 0, armL: 'side', armR: 'side', eyes: 'center' }); setShape(me, 'normal', 'front'); }
    }
  },
};
