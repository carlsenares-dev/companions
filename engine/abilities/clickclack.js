// Click, clack (Clack): it can't leave its shutter alone. Click, clack. Click, clack. Clickclackclickclack, and
// boing, off it flies, and there Clack stands with its disk showing. It fetches the shutter, puts it on, on its
// head to begin with, thinks, and shakes it down to where it belongs. Clack. It won't do that again. Click.

import { clockNow } from '../clock.js';
import { may, wait, animate, lerp, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { evilLook } from '../skins.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { designOf, drawTurned } from './weapons.js';
import { shutter } from './diskparts.js';
import { inkAt } from '../ink.js';

const W = 6, H = 3;                        // its shutter, in its pixels
const HOME = [0, -1.5];                    // the middle of it where it belongs, from its feet

// Its shutter on its own: x, y (its middle, on screen), rot.
export function loose(me) {
  const prop = { kind: 'diskshutter', owner: me, x: me.x + HOME[0] * me.s, y: me.y + HOME[1] * me.s, rot: 0, done: () => props.delete(prop), drawFront(now) {
    const look = me.evil ? evilLook(me.design, me.look) : me.look, { body } = designOf(me), art = body.variants.shutter.art;
    const px = art.flatMap((row, r) => [...row].map((ch, c) => [c - (W - 1) / 2, r - (H - 1) / 2, '@' + ch, inkAt(body, 'front.shutter', c, r)]));
    drawTurned(px, prop.x, prop.y, me.s, prop.rot, look, now);
  } };
  props.add(prop);
  return prop;
}
const home = me => ({ x: me.x + HOME[0] * me.s, y: me.y - me.jump + HOME[1] * me.s });

// Its shutter opens and shuts twice, one column at a time.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const eyes = p.eyes, variant = p.variant;
  if (!me.anchor) return;
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'down';
    await wait(700, g);
    for (let i = 0; i < 2; i++) {
      for (const n of [1, 2, 3]) { shutter(me, n); await wait(n === 3 ? 2050 : 650, g); }
      p.eyes = 'closed';
      for (const n of [2, 1, 0]) { shutter(me, n); await wait(650, g); }
    }
  } finally {
    Object.assign(p, { eyes, variant });
  }
}

export default {
  label: "Click, clack",
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const click = async (open, shut) => { shutter(me, 1); await wait(open * 0.3, g); shutter(me, 3); await wait(open * 0.7, g); shutter(me, 1); await wait(30, g); shutter(me, 0); await wait(shut, g); };
    let off = null;
    try {
      // Slowly at first, and with its mind on something else.
      p.eyes = 'up';
      for (const [open, shut] of [[260, 420], [240, 380], [180, 240]]) await click(open, shut);
      p.eyes = 'center';
      for (const [open, shut] of [[150, 170], [120, 120], [100, 90]]) await click(open, shut);
      p.eyes = 'closed';
      const t0 = clockNow();
      while (clockNow() - t0 < 900) { me.rot = 0.03 * (Math.floor(clockNow() / 70) % 2 ? 1 : -1); await click(60, 30); }
      me.rot = 0;
      // Boing.
      off = loose(me);
      p.variant = null; p.form = 'bare'; p.eyes = 'wide';
      const room = roomBeside(me, 9, { gap: 7 }), side = room?.side ?? 0, from = home(me), low = me.y - H / 2 * s;
      const far = room ? room.x : me.x;
      for (const [x0, x1, y0, y1, high, ms, turns] of room ? [[from.x, lerp(from.x, far, 0.72), from.y, low, 13, 620, 2.5], [lerp(from.x, far, 0.72), far, low, low, 4, 260, 0.5]] : [[from.x, from.x, from.y, from.y, 19, 900, 3]]) {
        await animate(ms, g, t => { off.x = lerp(x0, x1, t); off.y = lerp(y0, y1, t) - 4 * high * s * t * (1 - t); off.rot = (side || 1) * turns * Math.PI * 2 * t; });
        fx.puff(off.x, off.y + 2 * s, s);
      }
      off.rot = 0;
      if (room) {
        // It looks at the shutter, looks down at itself. Oh dear.
        p.eyes = side > 0 ? 'right' : 'left'; await wait(520, g);
        p.eyes = 'down'; await wait(620, g);
        p.eyes = 'wide'; await wait(350, g);
        await travelTo({ ledge: room.ledge, dx: room.dx - side * 9 * s, rest: 'stand' }, g, 'hop');
        if (!me.anchor) return;
        setShape(me, 'normal', 'front');
        p.eyes = side > 0 ? 'right' : 'left';
        await wait(250, g);
      }
      // On with it. On its head?
      const x = off.x, y = off.y, top = () => ({ x: me.x + HOME[0] * s, y: (me.bbox?.t ?? me.y - 11 * s) - (H / 2 - 1) * s });
      p.eyes = 'up';
      await animate(420, g, t => { const q = top(); off.x = lerp(x, q.x, t); off.y = lerp(y, q.y, t) - 4 * 7 * s * t * (1 - t); });
      const on = top(); Object.assign(off, on);
      p.eyes = 'center'; await wait(620, g);
      for (const eyes of ['left', 'right', 'up']) { p.eyes = eyes; await wait(300, g); }
      // No. It shakes it down.
      p.eyes = 'closed';
      await animate(620, g, t => { const q = home(me); me.rot = 0.09 * Math.sin(t * Math.PI * 8); off.x = lerp(on.x, q.x, t); off.y = lerp(on.y, q.y, t); off.rot = me.rot * 1.5; });
      me.rot = 0;
      off.done(); off = null;
      p.form = null;
      const at = home(me);
      fx.star(at.x, at.y, 300);
      await animate(160, g, t => { me.jump = 4 * 1.5 * s * t * (1 - t); });
      me.jump = 0;
      p.eyes = 'center'; await wait(900, g);
      // ...
      p.eyes = 'left'; await wait(350, g);
      p.eyes = 'right'; await wait(350, g);
      await click(200, 300);
      p.eyes = 'closed'; await wait(450, g);
    } finally {
      off?.done();
      me.rot = 0; me.jump = 0; p.form = null;
      if (isCurrent(g)) { shutter(me, 0); p.eyes = 'center'; }
    }
  },
};
