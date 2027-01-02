// How the Scarecrow sleeps: on his pole, as he always has. It comes up out of the ground behind him, takes him by the collar and lifts him
// off his feet, and there he hangs. His small eye falls shut. The larger one stays open: the farmer never painted it a lid. It is
// meant for the birds. One comes at once and sleeps on his arm.

import { animate, clamp, clockNow, easeInOut, easeOut, env, lerp, wait } from '../core.js';
import { pulse, setShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { birdVisit, birdPx, KINDS } from './birds.js';
import { blit } from '../pixels.js';
import { inOrder, sheds } from './strawparts.js';

const HIGH = 4;                                  // how far off the ground he hangs (his pixels)
const WOOD = ['#B5814E', '#8F5F35', '#69431F'];
const ARM = [9, -6];                             // where the bird sits (his pixels from his feet): on his sleeve, out at the end

// The pole behind him, `up` of it out of the ground (0 to 1), and the bar his sleeves lie along.
function poleProp(me) {
  const o = { kind: 'pole', redraw: 'still', owner: me, up: 0, layer: -1, draw() {
    if (o.up <= 0) return;
    const s = me.s, { ctx } = env, X = Math.round(me.x), Y = Math.round(me.y), top = Math.round(19 * o.up), bar = Math.round(HIGH + 5 - 19 * (1 - o.up));
    const box = (c, r, w, h, color) => { const from = Math.max(r, 0); if (r + h > from) { ctx.fillStyle = color; ctx.fillRect(X + c * s, Y - (r + h) * s, w * s, (r + h - from) * s); } };
    box(-1, 0, 1, top, WOOD[0]); box(0, 0, 1, top, WOOD[1]);
    box(-11, bar - 1, 23, 1, WOOD[0]); box(-11, bar - 2, 23, 1, WOOD[2]);
  } };
  props.add(o);
  return o;
}
// The bird once it sleeps there, quite still.
function sleeper(me) {
  const s0 = birdPx('sit', -1, { ...KINDS.sparrow, E: KINDS.sparrow.h });
  const o = { kind: 'sleepingbird', redraw: 'still', owner: me, drawFront(now) { blit(s0, me.x + ARM[0] * me.s, me.y - me.jump + ARM[1] * me.s, me.s, now, null); } };
  props.add(o);
  return o;
}
const limp = (me, t, k) => { me.pose.legTurns = [0.45 * k * Math.sin(t * 9), 0.45 * k * Math.sin(t * 9 - 0.8)]; };

// The pole away, and he is as he was.
function down(me) {
  const o = me.napGear;
  me.napGear = null;
  props.delete(o?.pole); props.delete(o?.bird); props.delete(o?.visit);
  Object.assign(me.pose, { variant: null, legTurns: null, nod: 0 });
  me.jump = 0;
}

export default {
  label: 'Hangs on his pole',
  sleep: {
    zeds: me => ({ x: me.x - 6 * me.s, y: me.y - (HIGH + 17) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      standHere(me);
      setShape(me, 'normal', 'front');
      const o = me.napGear = { pole: poleProp(me), bird: null, visit: null };
      p.eyes = 'center';
      fx.puff(me.x, me.y, s, '#D8C6A4');
      await animate(420, g, t => { o.pole.up = 0.78 * easeOut(t); });
      // It has him.
      p.eyes = 'wide';
      pulse(me, 'stretch');
      await animate(460, g, t => { o.pole.up = lerp(0.78, 1, easeInOut(t)); me.jump = Math.round(HIGH * easeInOut(t)) * s; limp(me, t, Math.sin(Math.PI * t / 2)); });
      me.jump = HIGH * s;
      await animate(1100, g, t => limp(me, t * 1.1 + 0.46, 1 - t));
      p.legTurns = null;
      // Tired.
      p.eyes = 'down';
      await wait(260, g);
      p.variant = 'asleep'; p.eyes = 'closed';
      await animate(620, g, t => { p.nod = -easeInOut(t); });
      const at = () => ({ x: me.x + ARM[0] * me.s, y: me.y - me.jump + ARM[1] * me.s });
      o.visit = birdVisit(me, at, { stay: 60000, kind: 'sparrow', from: 1 });
      await wait(1150, g);
      props.delete(o.visit); o.visit = null;
      o.bird = sleeper(me);
      await wait(500, g);
    },
    // (As high up as he is large by now.)
    sleeping(me) { if (me.napGear) me.jump = HIGH * me.s; },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, o = me.napGear;
      if (!o) return;
      p.variant = null; p.eyes = 'right';
      await animate(300, g, t => { p.nod = -1 + easeInOut(t); });
      p.nod = 0;
      // The bird is up first, and off.
      if (o.bird) {
        props.delete(o.bird); o.bird = null;
        const start = clockNow(), a = { x: me.x + ARM[0] * s, y: me.y - me.jump + ARM[1] * s }, off = o.visit = { kind: 'bird', owner: me, drawFront(now) {
          const t = clamp((now - start) / 800, 0, 1);
          env.ctx.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
          if (t < 1) blit(birdPx(Math.floor(now / 90) % 2 ? 'up' : 'down', 1, KINDS.sparrow), a.x + 36 * s * t * t, a.y - 30 * s * t, s, now, null);
          env.ctx.globalAlpha = 1;
        } };
        props.add(off);
        await wait(420, g);
      }
      // He slips off it, and it goes back into the ground.
      p.eyes = 'wide';
      await animate(190, g, t => { me.jump = HIGH * s * (1 - t * t); });
      me.jump = 0;
      pulse(me, 'squash');
      sheds(me, me.x, me.y - 3 * s, 5, 14);
      await animate(380, g, t => { o.pole.up = 1 - easeInOut(t); });
      down(me);
      inOrder(g);
    },
    cutShort: down,
  },
};
