// Wanting a letter back (Maili). It has written one, folds it into a tiny paper plane, sends it off and waves. Then its
// eyes go wide. What did it write there? It runs after it, and the plane circles just out of reach: it jumps and
// misses, it jumps and misses, it jumps and misses. It gives up. The plane lands on its head. It reads the letter once
// more, all of it, and it's a nice one. Off it goes again, and Maili waves. And then its eyes go wide.

import { wait, animate, clamp, easeInOut, easeOut, isCurrent, lerp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { BANG } from '../props.js';
import { blit, mirror, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { LETTER } from './letters.js';
import { endsOf } from './endsof.js';
import { asLongAs, footing, unmoved } from './footing.js';

// The letter as a paper plane, its seal on it.
const PLANE = sprite(`
eeeeeeeee..
.dWWWWWWWee
..ddWRRWWd.
....ddWd...
.....dd....
`, { W: '#FFFFFF', e: '#C3D3E4', d: '#8FA9C4', R: '#E5484D' }, -5, -2);
const RUN = 11;                  // how far it runs to each side (its pixels), as far as there's room

export default {
  label: 'Chases letter',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const ends = endsOf(me);
    if (!ends) return;
    const own = footing(me), x0 = me.x, top = () => me.y - me.jump - (me.shape.bh + me.shape.leg) * s, half = (me.shape.bw / 2 + 2) * s;
    const clear = x => clamp(x, Math.min(x0, ends.x1 + half), Math.max(x0, ends.x2 - half));
    const dir = ends.x2 - x0 >= x0 - ends.x1 ? 1 : -1;
    const mail = { kind: 'letterback', owner: me, look: 'open', x: x0, y: top(), face: dir, alpha: 1, drawFront(now) {
      const u = Math.max(1, Math.round(s * 0.7)), art = mail.look === 'plane' ? PLANE : LETTER[mail.look];
      blit(mail.face < 0 ? mirror(art) : art, mail.x - u / 2, mail.y - u / 2, u, now, null);
    } };
    // The plane from where it is to (x, y), `sag` of its pixels under the straight line on the way (over it: below 0).
    const glide = (x, y, ms, sag = 3, also = () => {}) => {
      const from = { x: mail.x, y: mail.y };
      if (Math.abs(x - from.x) > s) mail.face = Math.sign(x - from.x);
      return animate(ms, g, t => { const k = easeInOut(t); mail.x = lerp(from.x, x, k); mail.y = lerp(from.y, y, k) + Math.sin(t * Math.PI) * sag * s; also(t); });
    };
    // It throws it, and waves after it.
    const send = async () => {
      p.armR = p.armL = 'side';
      p[dir > 0 ? 'armR' : 'armL'] = 'up';
      p.eyes = dir > 0 ? 'right' : 'left';
      mail.look = 'plane'; mail.face = dir;
      fx.burst(mail.x, mail.y, s, ['#FFFFFF'], 5, 6, 0, 220);
      await wait(170, g);
      p[dir > 0 ? 'armR' : 'armL'] = 'reach';
      await glide(x0 + dir * 26 * s, top() - 13 * s, 620, 2);
      p.eyes = 'closed';
      const x = mail.x, y = mail.y;
      await animate(760, g, t => { p.armR = p.armL = 'side'; p[dir > 0 ? 'armR' : 'armL'] = Math.floor(t * 5) % 2 ? 'hold' : 'up'; mail.x = x + dir * t * 7 * s; mail.y = y - Math.sin(t * Math.PI) * 2 * s; });
      p.armR = p.armL = 'side';
    };
    const oh = async ms => {
      p.eyes = 'wide';
      pulse(me, 'stretch');
      fx.emit({ kind: 'sprite', art: BANG, x: me.x, y: top() - 6 * s, vy: -2 * s, life: 700, scale: Math.max(1, Math.round(s * 0.8)) });
      await wait(ms, g);
    };
    const mine = g;
    [g] = asLongAs([g], unmoved(ends.base));          // (the letter is off in the air: over when it's moved)
    try {
      setShape(me, 'normal', 'front');
      // Written, looked at, folded.
      p.eyes = 'up';
      mail.y = top() - 3 * s;
      props.add(mail);
      p.armL = p.armR = 'up';
      await wait(620, g);
      await send();
      await oh(560);
      // After it, three times.
      for (const [k, off] of [RUN, -RUN, 0].entries()) {
        const x1 = clear(x0 + dir * off * s), from = me.x, way = Math.sign(x1 - from) || dir, y = me.y - (me.shapes.normal.bh + me.shapes.normal.leg + 5) * s;
        setShape(me, 'side', 'side', way);
        Object.assign(p, { eyes: 'up', legs: 'walk', stride: 0, armR: 'reach' });
        await glide(x1 + way * 2 * s, y, 560 - 60 * k, 3, t => {
          const x = lerp(from, x1, clamp(t * 1.15 - 0.15, 0, 1));
          p.stride += Math.abs(x - me.x) / (2.2 * s);
          own.by(x - x0);
        });
        own.by(x1 - x0);
        // A jump, and the plane goes up just as far.
        Object.assign(p, { legs: 'spread', armL: 'up', armR: 'up' });
        await glide(mail.x + way * 3 * s, y - 9 * s, 380, -1, t => { me.jump = 4 * 6 * s * t * (1 - t); });
        me.jump = 0;
        Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side' });
        pulse(me, 'sideSquash');
        await wait(110, g);
      }
      own.by(0);
      // It can't any more. The plane has all the time in the world.
      setShape(me, 'squash', 'front');
      Object.assign(p, { eyes: 'closed', armL: 'down', armR: 'down' });
      await glide(x0 - dir * 9 * s, top() - 11 * s, 700, 2);
      await glide(x0 + dir * 3 * s, top() - 6 * s, 620, 3);
      await glide(x0, top() - s, 420, 0);
      mail.y = top() - s;
      pulse(me, 'squash');
      p.eyes = 'up';
      await wait(520, g);
      // It reads it again, line by line.
      setShape(me, 'normal', 'front');
      await wait(200, g);
      mail.look = 'open'; mail.y = top() - 3 * s;
      p.armL = p.armR = 'up';
      for (const eyes of ['left', 'up', 'right', 'left', 'up', 'right']) { p.eyes = eyes; await wait(170, g); }
      p.eyes = 'closed';
      fx.heart(x0, top() - 7 * s, s);
      await wait(700, g);
      await send();
      const x = mail.x, y = mail.y;
      p.eyes = 'center';
      await animate(620, g, t => { mail.x = x + dir * 20 * s * t; mail.y = y - 12 * s * t * t; mail.alpha = 1 - easeOut(t); });
      props.delete(mail);
      await oh(900);
    } finally {
      props.delete(mail);
      if (isCurrent(mine)) {
        own.by(0);
        me.jump = 0;
        Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', stride: 0, eyes: 'center' });
        setShape(me, 'normal', 'front');
      }
    }
  },
};
