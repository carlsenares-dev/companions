// The grin gets it (the Cheshire Cat): there's a pest, and the cat goes, all but its grin. The pest has nobody to be
// afraid of any more. The grin has come down to it, and opens, and shuts. It chews for a while, and the cat comes
// back round it. In a duel it has somebody by the middle, and shakes them.

import { wait, animate, clamp, lerp, isCurrent, easeInOut, rand } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { restingX } from './anybody.js';
import { footing } from './footing.js';
import { grab, homeOf, put, sizeOf, throwOut } from './caught.js';
import { inPieces, vanish, chatter, GRIN } from './vanishing.js';

// In a duel: only the grin goes over there, and shuts round its middle. To and fro with it, three times, and up it flies.
async function biteOther(g, mite, dir, cat, it) {
  const me = g.me, s = me.s, F = mite.foe, grin = it.off.grin, { h } = sizeOf(F);
  // Where its grin has to be (from its own place) to be round the middle of the other one.
  // (Where that stood, when it has got away.)
  const over = () => { const q = mite.foe; return { x: (q.x - me.x) / s - GRIN.x, y: (q.y - (h * 0.4) * q.s - me.y) / s - GRIN.y }; };
  mite.reach = 24;                                           // (it's the grin that has to be there, not the cat)
  await vanish(g, it, 420);
  await animate(240, g, t => { const k = easeInOut(t), q = over(); grin.x = q.x * k; grin.y = lerp(0, q.y, k) - 6 * Math.sin(Math.PI * k * 0.6); it.jaw = Math.round(6 * k); });
  const y0 = grin.y;
  await animate(80, g, t => { const q = over(); grin.x = q.x; grin.y = lerp(y0, q.y, t * t); });
  if (grab(mite)) {
    const home = homeOf(mite);
    it.jaw = 2;
    fx.burst(F.x, F.y - (h * 0.4) * F.s, s, mite.colors, 8, 9, 20, 380);
    // (It lets go for a blink at each turn, and snaps again.)
    await animate(600, g, t => {
      const a = Math.sin(t * 6 * Math.PI), q = home();
      put(mite, { x: q.x + a * 5 * s, y: q.y - 3 * s * Math.min(1, 6 * t), rot: 0.3 * a });
      Object.assign(grin, over());
      it.jaw = Math.abs(a) > 0.85 ? 3 : 2;
    });
    it.jaw = 4;
    await Promise.all([
      throwOut(g, mite, home, { ms: 400, high: 7 }),
      animate(400, g, t => { const k = easeInOut(t); grin.x = lerp(over().x, 0, k); grin.y = lerp(grin.y, 0, k); it.jaw = t < 1 ? chatter(t * 400, 130, 1) : 0; }),
    ]);
    mite.down();
  } else {
    it.jaw = 0;
    await wait(200, g);
    const { x, y } = grin;
    await animate(260, g, t => { grin.x = lerp(x, 0, t); grin.y = lerp(y, 0, t); });
  }
  it.jaw = 0;
  await animate(200, g, t => { for (const k of ['eyes', 'ears', 'head', 'body', 'tail']) it.show[k] = clamp(t * 1.4 - (k === 'eyes' ? 0 : 0.4), 0, 1); });
}

export default {
  label: 'Grin bite',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor && baseOf(me.anchor), geo = () => base?.geom();
    if (!geo()) return;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    const cat = inPieces(me), [it] = cat.list, grin = it.off.grin;
    try {
      if (mite.foe) { await biteOther(g, mite, dir, cat, it); return; }
      await Promise.all([vanish(g, it, 1100), miteTo(g, mite, me.x + dir * 15 * s, 1000)]);
      await wait(500, g);
      // Over it, wide open.
      // (The spot it stands on moves along the surface, so its window takes it along at any time.)
      const stand = footing(me), from = me.anchor.dx, goTo = x => stand.by(x - from), to = () => { const q = geo(); return q ? clamp(mite.x, q.x1 + 3 * s, q.x2 - 3 * s) - GRIN.x * s - q.x1 : from; };
      await animate(620, g, t => {
        const k = easeInOut(t);
        goTo(lerp(from, to(), k));
        grin.y = -7 * Math.sin(Math.PI * k * 0.6);
        it.jaw = Math.round(5 * k);
      });
      await wait(260, g);
      const y0 = grin.y;
      await animate(110, g, t => { grin.y = lerp(y0, 1, t * t); });
      mite.ledge = null;
      mite.alive = false;
      props.delete(mite);
      await animate(80, g, t => { it.jaw = Math.round(5 * (1 - t)); grin.y = lerp(1, 3, t); });
      it.jaw = 0;
      fx.burst(me.x + GRIN.x * s, me.y - 3 * s, s, mite.colors, 8, 9, 20, 380);
      await wait(120, g);
      // It chews.
      const ms = 1150;
      await animate(ms, g, t => { it.jaw = t < 1 ? chatter(t * ms, 145, 1) : 0; grin.y = lerp(3, 0, t); });
      await wait(220, g);
      it.jaw = 2; for (let k = 0; k < 4; k++) fx.emit({ kind: 'square', x: me.x + GRIN.x * s, y: me.y - 7 * s, vx: rand(-4, 4) * s, vy: -rand(4, 9) * s, life: 520, size: 0.6, color: mite.colors[k % mite.colors.length], shrink: true });
      await wait(170, g);
      it.jaw = 0; await wait(200, g);
      const x1 = me.anchor?.dx ?? from, end = restingX(me, base, me.x) - (geo()?.x1 ?? 0);
      await animate(800, g, t => { goTo(lerp(x1, end, t)); it.show.eyes = Math.min(1, t * 3); for (const k of ['ears', 'head', 'body', 'tail']) it.show[k] = clamp(t * 1.4 - 0.4, 0, 1); });
    } finally {
      cat.done();
      if (isCurrent(g)) p.eyes = 'center';
    }
    pulse(me, 'stretch');
    await wait(120, g);
  },
};
