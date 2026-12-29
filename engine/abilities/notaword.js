// It pulls out its label, all of it, so that everybody can read what it is not. And then a word comes off.
//
// The sentence that's left is not one it wants to be seen with. The word lies on the ground, and the box has no hands.

import { may, during, wait, animate, lerp, clamp, easeInOut, easeOut, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { checkItself } from './notaask.js';
import { aerial, duck, label, outTo, putAway, raise, rollUp, roomFor, unroll, yes } from './notaparts.js';

// Stamps on the ground with all it has; at the bottom of it land() is called.
async function stamp(g, high, land) {
  const me = g.me, s = me.s;
  await animate(260, g, t => { me.jump = high * s * easeInOut(t); });
  await wait(70, g);
  await animate(90, g, t => { me.jump = high * s * (1 - t * t); });
  me.jump = 0;
  for (const d of [-1, 1]) fx.emit({ kind: 'square', x: me.x + d * 7 * s, y: me.y - s / 2, vx: d * 8 * s, vy: -3 * s, g: 20 * s, life: 300, size: 0.8, color: '#D8CFC2', fade: 0.7 });
  land?.();
}

export default {
  label: 'Loses word',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    if (!may(g, 'big') || !await roomFor(g, 9, outTo(me), true)) { await during(g, 'notaask', () => checkItself(g)); return; }
    let o = null, a = null;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'right'; await wait(220, g);
      o = label(me);
      await unroll(g, o);
      p.eyes = 'center'; await wait(500, g);
      p.eyes = 'closed'; await wait(700, g);
      // One end of it comes loose, it hangs there for a moment, and down it goes.
      const off = o.off, low = (me.y - o.middle()) / s - 1.6;
      await animate(160, g, t => { off.rot = 0.34 * t; off.y = 0.7 * t; });
      await animate(620, g, t => { off.rot = 0.34 + 0.1 * Math.sin(t * 16) * (1 - t); });
      p.eyes = 'center';
      await animate(260, g, t => { off.y = lerp(0.7, low, t * t); off.rot = lerp(0.34, 0.1, t); });
      await animate(150, g, t => { off.y = low - 1.2 * 4 * t * (1 - t); off.rot = 0.1 - 0.16 * t; });
      off.y = low;
      await wait(420, g);
      // What was that? It rolls away along the ground, and the others move up.
      p.eyes = 'right';
      const { full, away } = o;
      await animate(720, g, t => { off.x = away * easeOut(t); off.rot = -0.06 + 2 * Math.PI * easeOut(t); off.y = low - 1.4 * Math.abs(Math.sin(easeOut(t) * Math.PI * 2)); });
      off.rot = -0.06; off.y = low;
      await wait(300, g);
      await animate(360, g, t => { o.gap = 1 - easeInOut(t); o.long = full - o.lost * easeInOut(t); o.step = 1 + t * 5; });
      o.step = 0;
      await wait(520, g);
      p.eyes = 'wide'; p.variant = 'empty';
      await wait(260, g);
      a = aerial(me);
      await raise(g, a, 220);
      // Did anybody see that?
      for (const eyes of ['left', 'right', 'center']) { p.eyes = eyes; await wait(420, g); }
      p.eyes = 'up'; await wait(360, g);
      await duck(g, a); a = null;
      p.eyes = 'closed'; await wait(180, g);
      p.eyes = 'right';
      // Hands it has none. It makes room, and stamps: once, and it falls down again.
      await animate(240, g, t => { o.gap = easeInOut(t); o.long = full - o.lost * (1 - easeInOut(t)); });
      let up = null;
      await stamp(g, 5, () => { up = animate(520, g, t => { off.y = low - 5 * 4 * t * (1 - t); off.rot = -0.06 + 2 * Math.PI * t; }); up.catch(() => {}); });
      await up; off.rot = -0.06;
      await wait(260, g);
      // Twice, and it's in, the wrong way up.
      await stamp(g, 8, () => { up = animate(640, g, t => { const k = clamp(t * 1.15, 0, 1); off.x = away * (1 - easeInOut(k)); off.y = low * (1 - k) - 9 * 4 * k * (1 - k); off.rot = -0.06 + 3.06 * Math.PI * t; }); up.catch(() => {}); });
      await up; off.x = off.y = 0; off.rot = Math.PI;
      p.eyes = 'center'; await wait(380, g);
      p.eyes = 'right'; await wait(560, g);
      await animate(240, g, t => { off.rot = Math.PI * (1 + easeInOut(t)); });
      off.rot = 0;
      p.eyes = 'center';
      await yes(g);
      await wait(900, g);
      p.eyes = 'left'; await wait(300, g); p.eyes = 'right';
      await rollUp(g, o); o = null;
      p.eyes = 'center'; await wait(300, g);
    } finally {
      putAway(me, o);
      if (a) props.delete(a);
      me.jump = 0;
      if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
