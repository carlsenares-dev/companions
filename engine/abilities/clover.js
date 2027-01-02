// Finding a four-leaf clover: a patch of clover springs up in front of him; he plants his shillelagh
// in the ground and bends down over it, looking. He picks one and holds it up: three leaves. A
// shrug, and away it goes. He looks again, picks another... four leaves! Up he holds it, it sparkles
// and glints gold, he grins from ear to ear and tucks it away for luck. The patch fades, and he takes
// up his stick again.

import { wait, animate, rand, hash, easeOut } from '../core.js';
import { setShape, handPoint, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { plantSpear, pullSpear } from './weapons.js';
import { turnTo } from './jump.js';
import { painted } from './anybody.js';

const L = '#5CCB6A', G = '#2E9E4A', D = '#1F7A36';
// A clover, held up by its stem (the stem's foot at (0, 0)): three leaves, or four.
const sprite = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 2, r - rows.length + 1, { L, G, D }[ch]]])));
const THREE = sprite(['.LL..', 'LLGL.', '.LDLL', '..D..', '..D..']);
const FOUR = sprite(['LL.LL', 'LGDGL', '..D..', 'LGDGL', 'LL.LL', '..D..', '...D.']);
// The patch on the ground: little clovers, each a leaf or three on a stem, w of its pixels wide.
function patchPx(w, seed) {
  const px = [];
  for (let c = -w; c <= w; c++) {
    const k = hash(c, seed, 11);
    if (k < 0.35) continue;
    px.push([c, -1, k < 0.6 ? G : D]);
    if (k > 0.55) px.push([c, -2, k > 0.85 ? L : G]);
    if (k > 0.8) px.push([c - 1, -3, L], [c + 1, -3, L], [c, -3, G]);
  }
  return px;
}

export default {
  label: 'Lucky clover',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.random() < 0.5 ? 1 : -1;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    standHere(me);
    const { bw, bh, leg } = me.shapes.normal, at = { x: me.x + dir * Math.max(8, bw / 2 + 1) * s, y: me.y }, seed = Math.floor(rand(1, 999));
    const patch = { kind: 'clover', owner: me, alpha: 0, grow: 0, held: null, drawFront(now) {
      const px = patchPx(Math.round(5 * patch.grow), seed);
      blit(px, at.x - s / 2, at.y, s, now, null);
      if (patch.held) { const h = handPoint(me, 'R'); blit(patch.held, h.x - s / 2, h.y - s, s, now, null); }
    } };
    props.add(patch);
    let stuck = null;
    try {
      p.eyes = dir > 0 ? 'right' : 'left';
      await animate(500, g, t => { patch.alpha = t; patch.grow = easeOut(t); });
      const stick = !painted(me);                            // (his own, and he needs his hand)
      if (stick) stuck = await plantSpear(g, -dir * 8);
      turnTo(me, dir);
      p.eyes = 'down';
      // He bends down over it and looks.
      me.rotAround = 'feet';
      const low = 0.28 * Math.min(1, 18 / bw);                // (a wide one's nose is down there sooner)
      const bend = on => animate(260, g, t => { me.rot = dir * low * (on ? t : 1 - t); });
      for (const leaves of [THREE, FOUR]) {
        await bend(true);
        for (const e of ['down', dir > 0 ? 'right' : 'left', 'down']) { p.eyes = e; await wait(rand(250, 400), g); }
        // He picks one and holds it up.
        p.armR = 'reach';
        await wait(150, g);
        patch.held = leaves;
        await bend(false);
        turnTo(me, 0);
        Object.assign(p, { armR: 'up', eyes: 'up' });
        await wait(600, g);
        if (leaves === THREE) {
          // Three leaves: a shrug, and away it goes.
          await animate(240, g, t => { me.jump = 4 * 1.5 * s * t * (1 - t); });
          me.jump = 0;
          const h = handPoint(me, 'R');
          patch.held = null;
          fx.emit({ kind: 'sprite', art: THREE, x: h.x, y: h.y - s, vx: -dir * 9 * s, vy: -6 * s, g: 20 * s, life: 700, scale: s });
          p.armR = 'side';
          await wait(400, g);
          turnTo(me, dir);
          p.eyes = 'down';
          continue;
        }
        // Four! It sparkles, and he grins from ear to ear.
        p.variant = 'cheer';
        pulse(me, 'stretch');
        for (let k = 0; k < 5; k++) {
          const h = handPoint(me, 'R');
          fx.star(h.x + rand(-4, 4) * s, h.y - rand(2, 7) * s, 480);
          fx.burst(h.x, h.y - 3 * s, s, ['#FFE98A', '#FFFFFF', L], 4, 7, 0, 360);
          await wait(200, g);
        }
        fx.heart(me.x, me.y - (bh + leg + 2) * s, s);
        await wait(400, g);
        // Tucked away for luck.
        p.armR = 'side';
        patch.held = null;
        fx.star(me.x + 3 * s, me.y - 6 * s, 380);
        p.variant = null;
        await wait(300, g);
      }
      await animate(500, g, t => { patch.alpha = 1 - t; });
      props.delete(patch);
      if (stick) await pullSpear(g, stuck);
      stuck = null;
    } finally {
      props.delete(patch);
      if (stuck) props.delete(stuck);
      Object.assign(p, { armR: 'side', variant: null, eyes: 'center' });
      Object.assign(me, { rot: 0, jump: 0 });
    }
    setShape(me, 'normal', 'front');
  },
};
