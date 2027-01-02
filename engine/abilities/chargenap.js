// Charging, a little robot's sleep (Beep): it rolls to the nearer end of what it's on (on the floor,
// the edge of the screen; cornerOf in cornernap.js, where it is when that's taken or far), turns
// its back to it, and a cord comes out of its back and plugs into a little socket there with a
// spark. Its eyes shut and its battery bar fills up segment by segment (robotparts.js), the one
// it's filling blinking, and little sparks crackle at the plug instead of z's. Waking, it unplugs,
// the cord zips back in, and it beams.

import { wait, animate, lerp, rand, pick } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { cornerOf } from './cornernap.js';
import { plugIn, showCharge } from './robotparts.js';

const SOCKET = ['EEEE', 'EkkE', 'EkkE', 'eeee'].flatMap((row, r) => [...row].map((ch, c) => [c, r, { E: '#EEF1F4', k: '#3A4049', e: '#C9CED6' }[ch]]));
const CORD = '#3A4049', PLUG = '#5B6670';
const SPARK = ['#FFFFFF', '#FFF3B0', '#FFD25A', '#7DF3FF'];
const naps = new WeakMap();

// Where its cord comes out (the back of its side view, low down) and where the socket is: on the
// surface just behind it.
const port = me => pointOf(me, [0, 9]);
const socketAt = (me, back) => ({ x: me.x + back * (me.shapes.side.bw / 2 + 2.5) * me.s, y: me.y });

// The socket and the cord, drawn behind it: the cord sags from its back to the socket, `reach` of
// the way out (0..1), with the plug on its end.
function cordProp(me, back) {
  const prop = { kind: 'chargeCord', redraw: 'still', owner: me, reach: 0, at: socketAt(me, back), draw(now) {
    const s = me.s, a = port(me), b = { x: prop.at.x, y: prop.at.y - 2.5 * s };
    blit(SOCKET, prop.at.x - 2 * s, prop.at.y - 4 * s, s, now, null);
    if (prop.reach <= 0) return;
    // A sagging curve (its middle a little lower), drawn in whole pixels up to how far it's out.
    const mid = { x: (a.x + b.x) / 2, y: Math.min(Math.max(a.y, b.y) + 2 * s, me.y - s / 2) }, n = 16, px = [];
    let end = a;
    for (let i = 0; i <= n * prop.reach; i++) {
      const t = i / n, x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mid.x + t * t * b.x, y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * mid.y + t * t * b.y;
      px.push([Math.round((x - a.x) / s), Math.round((y - a.y) / s), CORD]);
      end = { x, y };
    }
    blit(px, a.x - s / 2, a.y - s / 2, s, now, null);
    blit([[0, 0, PLUG], [1, 0, PLUG], [0, 1, PLUG], [1, 1, PLUG]], end.x - s, end.y - s, s, now, null);
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Charging nap',
  sleep: {
    cutShort(me) {
      plugIn(me, null);
      naps.delete(me);
      me.nextSpark = 0;
      showCharge(me);
    },
    async fallAsleep(g) {
      const me = g.me;
      standHere(me);
      const corner = cornerOf(me);
      if (corner) await travelTo(corner, g);
      // Its back to the nearer end of what it's on.
      const q = me.anchor && baseOf(me.anchor).geom(), back = q && me.x - q.x1 > q.x2 - me.x ? 1 : -1;
      setShape(me, 'side', 'side', -back);
      me.pose.eyes = 'center';
      await wait(300, g);
      // Out comes the cord, into the socket: a spark, and it's charging.
      const cord = cordProp(me, back);
      naps.set(me, cord);
      fx.puff(cord.at.x, cord.at.y - 2 * me.s, me.s);
      await animate(500, g, t => { cord.reach = t; });
      fx.star(cord.at.x, cord.at.y - 4 * me.s, 380);
      plugIn(me, cord);
      showCharge(me);
      await wait(250, g);
      me.pose.eyes = 'closed';
    },
    // Its bar fills up, and now and then a little spark crackles at the plug.
    sleeping(me, now) {
      showCharge(me, now);
      const cord = naps.get(me);
      if (!cord || now < (me.nextSpark || 0)) return;
      me.nextSpark = now + rand(900, 1600);
      const s = me.s, x = cord.at.x, y = cord.at.y - 3 * s;
      for (let k = 0; k < 4; k++) fx.emit({ kind: 'square', x, y, vx: rand(-6, 6) * s, vy: -rand(4, 10) * s, g: 30 * s, life: rand(220, 380), size: rand(0.35, 0.6), color: pick(SPARK), shrink: true, fade: 1 });
      if (Math.random() < 0.5) fx.star(x + rand(-2, 2) * s, y - rand(2, 4) * s, 360);
    },
    zeds: () => false,                                   // sparks instead
    async wakeUp(g) {
      const me = g.me, cord = naps.get(me);
      naps.delete(me);
      me.nextSpark = 0;
      if (cord) {
        // Unplugged, the cord zips back in, and the socket's gone.
        plugIn(me, null);
        me.pose.eyes = 'wide';
        await animate(300, g, t => { cord.reach = lerp(1, 0, t); });
        props.delete(cord);
        fx.puff(cord.at.x, cord.at.y - 2 * me.s, me.s);
      }
      showCharge(me);
      // Charged up: it beams.
      setShape(me, 'normal', 'front');
      me.pose.variant = 'happy';
      fx.star(me.x + 3 * me.s, (me.bbox ? me.bbox.t : me.y - 14 * me.s), 420);
      await wait(700, g);
      me.pose.variant = null;
    },
  },
};
