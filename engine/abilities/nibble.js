// A little nibble: in a puff of smoke it's the vampire (if it was a bat: shapeshift.js). It turns to
// the pest, creeps a step closer and pounces with a tiny bite, nom: the pest goes pale as a sheet,
// wobbles and keels over, and it licks its lips. Never a drop of anything: it's a cute vampire.
//
// The design's "vbite" look (side-on, mouth open, fangs out).

import { clockNow } from '../clock.js';
import { env, wait } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { shift } from './shapeshift.js';
import { shove } from './weapons.js';

const PALE = '#F4F0FA';
const NOM = ['#FFFFFF', '#FDE7EF'];

// The pest goes pale: a companion (in a duel) for a moment, drained of its color and coming back;
// a pest until it's gone.
function pale(mite) {
  if (mite.foe) {
    const t0 = clockNow(), foe = mite.foe;
    foe.tint = c => {
      const k = 0.65 * Math.min(1, Math.max(0, 1.8 - (clockNow() - t0) / 1000));
      return c[0] === '#' && k > 0 ? blendHex(c.slice(0, 7), PALE, k) : c;
    };
    return;
  }
  const draw = mite.draw;
  mite.draw = now => { const ctx = env.ctx, f = ctx.filter; ctx.filter = 'saturate(0.15) brightness(1.75)'; draw(now); ctx.filter = f; };
}

export default {
  label: 'A little nibble',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s;
    await shift(g, 'vampire');
    const dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 13 * s, 600);
    // A step closer, crouched...
    pulse(me, 'sideSquash');
    await shove(g, me.x + dir * 2 * s, 260, t => t * t);
    await wait(180, g);
    // ...and the pounce: nom.
    p.variant = 'vbite';
    await shove(g, me.x + dir * 3 * s, 110);
    mite.hit = 1;
    const mouth = pointOf(me, [12, 7]);
    fx.burst(mouth.x + dir * s, mouth.y, s, NOM, 6, 6, 0, 260);
    fx.star(mouth.x + dir * 2 * s, mouth.y - 2 * s, 320);
    pale(mite);
    await wait(260, g);
    mite.hit = 0;
    p.variant = null;
    await shove(g, me.x - dir * 4 * s, 220);
    // Pale as a sheet, it wobbles and keels over.
    await wait(420, g);
    killMite(mite);
    // A lick of its lips.
    pulse(me, 'sideSquash');
    await wait(300, g);
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    await wait(150, g);
  },
};
