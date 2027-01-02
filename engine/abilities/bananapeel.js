// A banana peel to slip on (the raccoon's): it pulls a peel out from somewhere, gives it a little toss
// so it lands flat in front of the other, and waits, looking innocent. The pest scuttles onto it,
// its feet shoot out from under it, up it goes spinning and down on its back. In a duel the peel is
// tossed under the other's feet from afar and it slips the same way.
//
// The peel's drawings are for other moves too: peelOn() wears one on the head for a while (fresh out
// of a bin), lying() is one lying on the ground.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, easeOut } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { whileHere } from './recipient.js';
import { turnTo } from './jump.js';
import { headTop } from './ontop.js';
import { groundOf, ledgeOf } from './weapons.js';

const PEEL = { Y: '#F4D24B', y: '#D9A928', w: '#FFF2C2', n: '#6B4A2B' };
// Draped over a head, its middle top at (0, 0): the stem on top, three flaps hanging down.
const ON_HEAD = sprite(['...nn..', '..YwYY.', '.YYwYyY', 'Y.Yy..Y', 'y..Y..y', '...y...'].join('\n'), PEEL, -3, -2);
// Lying flat on the ground, its middle bottom at (0, 0): flaps spread out.
const FLAT = sprite(['..nYY..', 'yYwYwYy', 'y.YYY.y'].join('\n'), PEEL, -3, -3);
// Held up by its stem, flaps hanging (in a paw, the stem at (0, 0)).
const HELD = sprite(['.n.', 'YwY', 'YwY', 'Y.y'].join('\n'), PEEL, -1, 0);
const DUST = ['#EDE7DF', '#D8CFC2'];

// A peel worn on its head for ms (it stays put as it moves, and slips off at the end).
export function peelOn(me, ms = 6000) {
  const here = whileHere(me), t0 = clockNow(), peel = { kind: 'peel', owner: me };
  peel.drawFront = now => {
    const t = now - t0;
    if (t > ms + 600 || !here()) { props.delete(peel); return; }
    if (me.alpha <= 0) return;
    const top = headTop(me), slip = t > ms ? (t - ms) / 600 : 0, ctx = env.ctx, keep = ctx.globalAlpha;
    ctx.globalAlpha = keep * (1 - slip);
    blit(ON_HEAD, top.x + slip * 4 * me.s, top.y + slip * 8 * me.s, me.s, now, null);
    ctx.globalAlpha = keep;
  };
  props.add(peel);
  return peel;
}

// A peel lying on the ground at (x, y) (on `ledge`, so it stays with a window that moves).
export function lying(me, ledge, x, y) {
  const q = ledge?.geom(), p = { kind: 'peel', owner: me, ledge: q ? ledge : null, dx: q ? x - q.x1 : 0, x, y, alpha: 1 };
  p.draw = now => {
    const ctx = env.ctx, keep = ctx.globalAlpha;
    ctx.globalAlpha = keep * p.alpha;
    blit(FLAT, p.x, p.y, me.s, now, null);
    ctx.globalAlpha = keep;
  };
  props.add(p);
  return p;
}

export default {
  label: 'Banana peel',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, duel = !!mite.foe, dir = Math.sign(mite.x - me.x) || me.face || 1;
    turnTo(me, dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    let held = null, peel = null;
    try {
      // A peel out from behind its back, held up by the stem...
      p.armR = 2.2;
      await wait(200, g);
      held = { kind: 'peel', owner: me };
      held.drawFront = now => { const h = handPoint(me, 'R'); blit(HELD, h.x, h.y - s, s, now, null); };
      props.add(held);
      fx.star(handPoint(me, 'R').x, handPoint(me, 'R').y - 3 * s, 360);
      await wait(350, g);
      // ...and a little toss, so it lands flat right in the other's way.
      const ground = groundOf(mite), ledge = ledgeOf(mite);
      const from = handPoint(me, 'R'), land = duel ? mite.x : mite.x - dir * 5 * s;
      props.delete(held); held = null;
      p.armR = 1.2;
      const fly = { kind: 'peel', owner: me, x: from.x, y: from.y, spin: 0 };
      fly.drawFront = now => blit(Math.floor(fly.spin) % 2 ? HELD : FLAT, fly.x, fly.y, s, now, null);
      props.add(fly);
      const dist = Math.abs(land - from.x), ms = Math.max(300, Math.min(650, dist / s * 10));
      await animate(ms, g, t => {
        fly.x = lerp(from.x, land, t); fly.y = lerp(from.y, ground, t) - Math.min(16, dist / s * 0.3) * s * Math.sin(Math.PI * t);
        fly.spin = t * 5;
      });
      props.delete(fly);
      peel = lying(me, ledge, land, ground);
      p.armR = 'side';
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';                             // whistling innocently
      await wait(duel ? 120 : 400, g);
      // The pest comes on and slips: feet out, up it goes, spinning, and down on its back.
      if (!duel) await miteTo(g, mite, land, 600);
      if (!mite.alive) return;
      p.eyes = dir > 0 ? 'right' : 'left';
      const x0 = mite.x, y0 = mite.y;
      mite.ledge = null;
      fx.burst(x0, ground - s, s, DUST, 4, 6, 10, 260);
      await animate(duel ? 420 : 560, g, t => {
        mite.x = x0 + dir * 4 * s * t;
        mite.y = lerp(y0, ground, t) - (duel ? 7 : 12) * s * Math.sin(Math.PI * t);
      });
      fx.star(mite.x, mite.y - 4 * s, 420);
      killMite(mite);
      await wait(350, g);
      await animate(300, g, t => { peel.alpha = 1 - t; });
    } finally {
      if (held) props.delete(held);
      if (peel) props.delete(peel);
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
  },
};
