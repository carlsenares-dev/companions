// The data packet's things its moves share (Packet): the little check it gets when it has arrived
// (an ACK, the way a packet is acknowledged), little packets of its own kind (itself at a smaller
// size: the queue it waits in, a ping, the others in the network), and its header lighting up
// (something loaded into it). Not an ability itself.

import { clockNow } from '../clock.js';
import { env } from '../core.js';
import { blendHex } from '../color.js';
import { buildCompanion } from '../rig.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { drawIcon, drawPill, popIn, unitOf } from './badge.js';

const ACK = '#2FBF71';           // the check's pill, green as an all-clear

// Just over anyone's head (`up` of its pixels over the top of its drawing as last drawn), whatever
// it looks like.
export const overHead = (o, up = 1) => ({ x: o.x, y: (o.bbox ? o.bbox.t : o.y - 11 * o.s) - up * o.s });

// Its ACK: a check on a green pill pops up over its head, stays `hold` ms and pops away. It goes on
// by itself (or with its run, if that's cut short).
export function ack(me, { hold = 900, fade = 0 } = {}) {
  const t0 = clockNow(), prop = { kind: 'ack', owner: me, drawFront(now) {
    const t = now - t0;
    if (fade) {
      if (t >= 2 * fade + hold) { props.delete(prop); return; }
      const ctx = env.ctx, at = overHead(me, 1), s = me.s;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, t / fade, (2 * fade + hold - t) / fade);
      drawIcon(ctx, 'check', at.x - 2 * s, at.y - 5 * s, s, '#16834E');
      ctx.restore();
      return;
    }
    const k = t < 200 ? popIn(t / 200) : t < 200 + hold ? 1 : 1 - (t - 200 - hold) / 180;
    if (k <= 0) { props.delete(prop); return; }
    const at = overHead(me, 2);
    drawPill(env.ctx, { x: at.x, y: at.y, u: unitOf(me.s), color: ACK, icon: 'check', k });
  } };
  props.add(prop);
  return prop;
}

// A little one of its kind with its feet at (x, y), `little` screen pixels to its pixel, in its look
// (no hat or clothes), facing front with these eyes ('closed' asleep), squashed k steps (+1: a pixel
// wider and lower; -1 stretched).
export function drawMini(me, x, y, little, now, { eyes = 'center', k = 0 } = {}) {
  const base = me.shapes.normal;
  const rig = buildCompanion(me.look.design || me.design, { sit: false, legs: 'stand', armL: 'side', armR: 'side', eyes, outfit: { body: 'none', head: 'none' },
    view: 'front', face: 1, bw: base.bw + k, bh: base.bh - k, leg: base.leg, extra: me.look.extra, eyeColors: me.look.eyes }, now);
  blit(rig.px, x, y, little, now, me.look);
}

// Its header lit up white for `ms` (something loaded into it, a packet sent): pose.swap, put back
// when it's done unless something else changed it meanwhile.
const HEADER = { h: 'w', H: 'w', O: 'w', o: 'H', k: 'w', K: 'w' };
export const isHeaderInk = tag => tag[0] === '@' && Object.hasOwn(HEADER, tag.slice(1));
export function lightUp(me, ms = 160, level = null) {
  if (level) {
    const tint = me.tint;
    return { restore() { me.tint = tint; }, paint(now) {
      const pairs = new Map(Object.entries(HEADER).map(([a, b]) => [me.look.color('@' + a, 0, 0, now), me.look.color('@' + b, 0, 0, now)]));
      me.tint = c => {
        const to = pairs.get(c), from = tint ? tint(c) : c;
        return to ? blendHex(from, tint ? tint(to) : to, level()) : from;
      };
    } };
  }
  const until = clockNow() + ms, swap = () => (clockNow() < until ? HEADER : null);
  me.pose.swap = swap;
  return () => { if (me.pose.swap === swap) me.pose.swap = null; };
}
