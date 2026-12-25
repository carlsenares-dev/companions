// Asleep under its own tail: it turns round once, curls up and pulls its tail over itself like a
// blanket, right down to the nose. The tail rises and falls as it breathes. It talks in its sleep,
// and what it dreams of saying isn't nice: among the z's there's a small rude symbol now and then.
//
// Two looks, front, drawn at their own size: "curl", and "curl2" with the tail lifted by a breath.

import { clockNow } from '../clock.js';
import { env, wait } from '../core.js';
import { applyRest, setShape, snapShape, pulse } from '../companion.js';
import { FLOOR } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { flick } from './scurry.js';
import { drawSymbol, SYMBOL_COUNT } from './grawlix.js';

const BREATH = 1300;                 // ms in, and as long out
const EVERY = 3;                     // every third z is a rude one
const RISE = 1900;                   // ms it drifts up for

const noseOf = me => ({ x: me.x - 4.5 * me.s, y: me.y - 8 * me.s });

// A small rude symbol drifting up from its nose.
function mutter(me) {
  const t0 = clockNow(), at = noseOf(me), k = me.mutters = ((me.mutters ?? -1) + 1) % SYMBOL_COUNT;
  const prop = { kind: 'mutter', owner: me, drawFront(now) {
    const t = (now - t0) / RISE;
    if (t >= 1 || !me.sleeping) { props.delete(prop); return; }
    env.ctx.globalAlpha = me.alpha * (t > 0.6 ? (1 - t) / 0.4 : 1);
    drawSymbol(k, at.x - 3 * me.s * t + Math.sin(t * 9) * me.s, at.y - 9 * me.s * t, Math.max(1, Math.round(me.s * 0.5)), now);
    env.ctx.globalAlpha = 1;
  } };
  props.add(prop);
}

export default {
  label: 'Sleeps under its tail',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose, curl = me.design.body.variants?.curl;
      if (me.anchor?.rest === 'stand' && me.anchor.ledge !== FLOOR) { me.anchor.rest = 'sit'; applyRest(me, me.anchor); }
      if (!curl) return;
      if (!p.sit) for (const dir of [1, -1]) { turnTo(me, dir); await wait(260, g); }   // round once, to make its bed
      await flick(g);
      Object.assign(p, { variant: 'curl', legs: 'none', armL: 'none', armR: 'none', eyes: 'closed' });
      me.target = { bw: curl.art[0].length, bh: curl.art.length, leg: 0, view: 'front', face: me.face };
      snapShape(me);
      fx.puff(me.x, me.y - 2 * me.s, me.s);
      await wait(350, g);
    },
    sleeping(me, now) {
      me.pose.breath = false;
      if (me.design.body.variants?.curl2) me.pose.variant = Math.floor(now / BREATH) % 2 ? 'curl2' : 'curl';
    },
    zeds(me) {
      me.dreams = (me.dreams || 0) + 1;
      if (me.dreams % EVERY === 0) { mutter(me); return false; }
      return noseOf(me);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side' });
      setShape(me, 'normal', 'front');
      snapShape(me);
      pulse(me, 'stretch');
      await wait(250, g);
    },
  },
};
