// A soft-shoe number (a skeleton, a born dancer): on goes a top hat, out comes a cane, and off it goes, a
// step and a kick this way, a step and a kick that way, a turn on its heel, taps clicking, and a big finish:
// down on the cane, hat off to you. "Ta-da!"
//
// The hat is an outfit it wears for the dance (restoreHead gives its own back if it's cut short).

import { env, wait, animate, lerp, rand, easeOut, easeInOut } from '../core.js';
import { setShape, handPoint, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { note } from './bonepieces.js';

const BEAT = 300;                // ms
const SIDE = 5;                  // how far a step takes it (its pixels)
// The cane, its handle at the top; (0, 0) is its handle's middle.
const CANE = sprite(`
www
kkk
.k.
.k.
.k.
.k.
.k.
.k.
.w.
`, { k: '#2B2130', w: '#FFF9E8' }, -1, 0);
// The hat in its hand.
const HAT = sprite('.kkkk.\n.kkkk.\n.kkkk.\n.rrrr.\nkkkkkk', { k: '#1D1D22', r: '#D8344A' }, -3, -4);

// (Shorter for a short one, so it doesn't go into the ground: `long` of its pixels.)
const longFor = tall => Math.max(3, Math.min(9, Math.round(tall * 0.65)));
function caneProp(me, long) {
  const px = CANE.filter(([, r]) => r < long - 1 || r === 8).map(([c, r, t]) => [c, r === 8 ? long - 1 : r, t]);
  const cane = { kind: 'cane', owner: me, rot: 0, at: null, drawFront(now) {
    const q = cane.at || handPoint(me, 'R'), ctx = env.ctx;
    ctx.save();
    ctx.translate(Math.round(q.x), Math.round(q.y - me.s));
    ctx.rotate(cane.rot);
    blit(px, -me.s / 2, 0, me.s, now, null);
    ctx.restore();
  } };
  props.add(cane);
  return cane;
}

function tap(me, dx) {
  const s = me.s;
  for (const side of [-1, 1]) fx.emit({ kind: 'square', x: me.x + (dx + side) * s, y: me.y - 0.5 * s, vx: side * rand(4, 7) * s, vy: -rand(1, 3) * s, life: 200, size: 0.5, color: '#C9B68F', fade: 1 });
}

export default {
  label: 'Dances a soft-shoe',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const base = baseOf(me.anchor), keep = me.outfit.head, x0 = me.x, q = base.geom(), { bw, bh, leg } = me.shapes.normal, tall = bh + leg, half = bw / 2, long = longFor(tall);
    // Room for a step either way; without it it dances on the spot.
    const wide = q && x0 - (SIDE + half + 3) * s > q.x1 && x0 + (SIDE + half + 3) * s < q.x2 ? SIDE * s : 0;
    let cane = null;
    me.moving = true; me.rotAround = 'feet';
    try {
      // Hat and cane.
      me.restoreHead = keep;
      p.armL = 'up'; p.eyes = 'up';
      await wait(200, g);
      me.outfit = { ...me.outfit, head: 'tophat' };
      fx.star(me.x + 3 * s, me.y - (tall + 1) * s, 380);
      cane = caneProp(me, long);
      Object.assign(p, { armL: 'side', armR: 0.55, eyes: 'center' });
      pulse(me, 'squash');
      await wait(320, g);
      let k = 0;
      for (const way of [1, -1, 1, -1]) {
        const from = me.x, to = way > 0 === (k % 2 === 0) ? x0 + way * wide : x0;
        p.eyes = way > 0 ? 'right' : 'left';
        // Step, together, step...
        for (let i = 0; i < 2; i++) {
          p.legs = i ? 'walkB' : 'walkA';
          tap(me, way * 2);
          await animate(BEAT * 0.5, g, t => {
            me.x = lerp(from, to, (i + easeInOut(t)) / 2); me.jump = Math.sin(t * Math.PI) * 1.2 * s;
            me.rot = way * 0.05; p.armL = 0.3 + 0.5 * Math.sin(t * Math.PI); cane.rot = -way * 0.25 * Math.sin(t * Math.PI);
          });
        }
        // ...and kick, leaning back.
        p.legs = 'spread';
        note(me, k, me.x + way * (half + 1) * s, me.y - Math.round(tall * 0.41) * s, { vx: way * 3 });
        await animate(BEAT, g, t => { me.rot = -way * 0.12 * Math.sin(t * Math.PI); me.jump = Math.sin(t * Math.PI) * 2.4 * s; p.armL = 0.4 + 1.3 * Math.sin(t * Math.PI); cane.rot = way * 0.5 * Math.sin(t * Math.PI); });
        p.legs = 'stand'; me.jump = 0;
        k++;
      }
      // Round on its heel, twice.
      me.rot = 0; p.eyes = 'closed';
      for (const [view, face] of [['side', 1], ['front', 1], ['side', -1], ['front', 1], ['side', 1], ['front', 1], ['side', -1], ['front', 1]]) {
        setShape(me, view === 'side' ? 'side' : 'normal', view, face);
        me.shape = { ...me.shapes[view === 'side' ? 'side' : 'normal'] }; me.view = view; me.face = face;
        tap(me, 0);
        await animate(85, g, t => { me.jump = Math.sin(t * Math.PI) * 0.8 * s; });
      }
      me.jump = 0;
      // The big finish: hat off, a lean on the cane.
      p.eyes = 'center'; p.variant = 'sing';
      p.legs = 'spread';
      const floor = me.y;
      cane.at = { x: me.x + (half + 3) * s, y: floor - (long - 1) * s };
      p.armR = 1.05;
      me.outfit = { ...me.outfit, head: 'none' };
      const hat = { kind: 'hat', owner: me, drawFront(now) { const h = handPoint(me, 'L'); blit(HAT, h.x - s / 2, h.y, s, now, null); } };
      props.add(hat);
      await animate(220, g, t => { p.armL = lerp(0.4, 2.1, easeOut(t)); me.rot = 0.1 * easeOut(t); });
      for (let i = 0; i < 4; i++) note(me, i, me.x + (i - 1.5) * 5 * s, me.y - (tall - 2) * s);
      await say(g, 'Ta-da!', 1000);
      props.delete(hat);
      me.outfit = { ...me.outfit, head: 'tophat' };
      await animate(180, g, t => { me.rot = 0.1 * (1 - t); p.armL = lerp(2.1, 0, t); });
      await wait(200, g);
      fx.puff(me.x, me.y - (tall - 1) * s, s * 0.6);
    } finally {
      if (cane) props.delete(cane);
      me.outfit = { ...me.outfit, head: keep }; delete me.restoreHead;
      Object.assign(me, { rot: 0, jump: 0, moving: false });
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', variant: null, eyes: 'center' });
      const now = base.geom();
      if (now && me.anchor) me.anchor = { ...me.anchor, dx: me.x - now.x1 };
      setShape(me, 'normal', 'front');
    }
  },
};
