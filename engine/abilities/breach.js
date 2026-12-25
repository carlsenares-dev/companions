// Diving in and breaching over there, a whale's way of going far (Moby Dock). Down it goes, head first and flukes last,
// through whatever it's on, as if that were the sea. Its containers didn't see that coming: they stay up in the air for
// a moment, drop into the water and bob about, and then go after it, blub, blub, one by one. Over there it bubbles, and
// out it shoots, all of it, hangs in the air with the water running off it, and comes down flat. Its containers pop up
// out of the water and land on its back, each in its own place.
//
// Its look "bare" is its drawing without the containers.

import { clockNow } from '../clock.js';
import { wait, animate, tick, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { goalOrShow, baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { bubble } from './swim.js';
import { splash } from './water.js';
import { CARGO, DUST, SEA, boxesProp, placeOf, seaProp, spray } from './whaleparts.js';
import { keptAt, placeOn, settingOff } from './footing.js';

const DEEP = 20;                 // how far down it is when nothing of it shows, its squares
const HIGH = 13;                 // how high it leaps, as far as there's room
const HALF = 11;                 // how far the water reaches to either side of it
const FLOATS = [0, 3, 1, 4, 2, 5];   // the containers side by side in the water, as they come up by chance
const ABOVE = 0.0001;            // (me.sink above 0: it's cut off where the surface is)

export default {
  label: 'Dives in, and breaches over there',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s, x0 = me.x, from = placeOn(start, x0, me.y);
    let end = spotPoint(me, spot);
    if (!end) return;
    const s1 = spotScale(me, spot), dir = Math.sign(end.x - x0) || me.face || 1;
    const goal = () => (end = spotPoint(me, spot) || end);
    // The sea here, on what it's leaving, and the one over there.
    const here = () => { const q = start?.geom(); return q ? { ...from(), lo: q.x1, hi: q.x2 } : start ? null : { ...from(), lo: -1e5, hi: 1e5 }; };
    const there = () => { const q = baseOf(spot).geom(), e = goal(); return q ? { ...e, lo: q.x1, hi: q.x2 } : null; };
    const boxes = CARGO.map(box => ({ ...box, hidden: true }));
    let sea = null, cargo = null;
    // Where the i-th container floats: side by side, as far as the surface goes.
    const float = (q, i, s) => { const lo = Math.max(q.lo + 2 * s, q.x - 10 * s), hi = Math.min(q.hi - 2 * s, q.x + 10 * s); return lerp(lo, Math.max(lo, hi), FLOATS[i] / (FLOATS.length - 1)); };
    try {
      const fall = (i, q, now) => ({ x: float(q, i, s0), y: q.y + (0.6 + 0.5 * Math.sin(now / 240 + i * 1.7)) * s0 });
      await settingOff(g, start, from, async g => {
        if (dir !== me.face) { setShape(me, 'normal', 'front', dir); await wait(320, g); }
        // A breath, up on its flukes, and down.
        sea = seaProp(me, here);
        cargo = boxesProp(me, boxes, { front: true, clip: () => (here() || {}).y ?? null });
        p.eyes = 'closed';
        me.rotAround = 'center';
        await animate(420, g, t => { const k = easeOut(t); sea.w = HALF * k; me.jump = 5 * s0 * k; me.rot = -dir * 0.22 * k; });
        p.eyes = 'center';
        const air = boxes.map(box => { const q = placeOf(me, box); return { x: q.x - me.x, y: q.y - me.y }; });
        boxes.forEach((b, i) => Object.assign(b, { x: me.x + air[i].x, y: me.y + air[i].y, hidden: false }));
        p.variant = 'bare';
        me.sink = ABOVE;
        let slapped = false;
        await animate(1150, g, t => {
          const k = clamp(t / 0.62, 0, 1), q = from(), sea0 = here(), now = clockNow();
          me.x = q.x + dir * 5 * s0 * k;
          me.jump = lerp(5, -DEEP, k * k) * s0;
          me.rot = dir * lerp(-0.22, 1.1, easeOut(Math.min(1, k * 1.6)));
          if (k > 0.35 && k < 1 && Math.random() < 0.6) spray(me, me.x, q.y, 2, 18);
          if (!slapped && k > 0.9) { slapped = true; splash(me, me.x, q.y, SEA, 1.6); spray(me, me.x, q.y, 14, 24); }
          // The containers: nothing, and then they fall.
          if (sea0) boxes.forEach((b, i) => {
            const d = clamp((t - 0.3 - (i % 3) * 0.05) / 0.42, 0, 1), f = fall(i, sea0, now);
            b.x = lerp(q.x + air[i].x, f.x, d); b.y = lerp(q.y + air[i].y, f.y, d * d); b.turn = d < 1 ? 0 : 0.09 * Math.sin(now / 260 + i);
            if (d > 0.97 && !b.wet) { b.wet = true; spray(me, b.x, q.y, 3, 14); }
          });
        });
      });
      me.alpha = 0;
      // They look about for it, as far as containers can, and go after it.
      const t0 = clockNow(), each = 75, gone = 420 + each * boxes.length + 260;
      for (let t = 0; t < gone; t = clockNow() - t0) {
        await tick(g);
        if (!goalOrShow(me, spot)) continue;
        const q = here(), now = clockNow();
        if (!q) for (const b of boxes) b.hidden = true;                          // (the water they were in is gone)
        else boxes.forEach((b, i) => {
          const f = fall(i, q, now), d = clamp((now - t0 - 420 - each * i) / 260, 0, 1);
          b.x = f.x; b.y = f.y + d * d * 4 * s0; b.turn = 0.09 * Math.sin(now / 260 + i) * (1 - d);
          if (d > 0.5 && !b.hidden) { b.hidden = true; bubble(b.x, q.y - s0, s0, i % 3 === 0); }
        });
        sea.w = HALF * clamp((gone - t) / 300, 0, 1);
      }
      props.delete(sea); props.delete(cargo);
      // Over there.
      me.s = s1;
      sea = seaProp(me, there);
      cargo = boxesProp(me, boxes, { front: true });
      const up = clamp(goal().y / s1 - 18, 3, HIGH);
      me.x = end.x; me.y = end.y;
      for (const t1 = clockNow(); clockNow() - t1 < 620;) {
        await tick(g);
        if (!goalOrShow(me, spot)) continue;
        me.x = goal().x; me.y = end.y;
        sea.w = HALF * easeOut(clamp((clockNow() - t1) / 500, 0, 1));
        if (Math.random() < 0.3) bubble(end.x + rand(-5, 5) * s1, end.y - s1, s1, Math.random() < 0.4);
      }
      // Out it comes, all of it.
      Object.assign(me, { alpha: 1, jump: -DEEP * s1, rot: -dir * 1.15 });
      p.eyes = 'closed';
      splash(me, end.x - dir * 3 * s1, end.y, SEA, 2.4); spray(me, end.x - dir * 3 * s1, end.y, 18, 36, 0.7);
      let down = false;
      await animate(1500, g, t => {
        goal();
        const a = clamp(t / 0.34, 0, 1), b = clamp((t - 0.24) / 0.36, 0, 1), c = clamp((t - 0.58) / 0.27, 0, 1), d = clamp((t - 0.85) / 0.15, 0, 1);
        me.x = end.x - dir * lerp(6, 0, easeInOut(clamp(t / 0.85, 0, 1))) * s1; me.y = end.y;
        me.jump = (c < 1 ? lerp(lerp(-DEEP, up, easeOut(a)), -4, c * c) : -4 * (1 - d) * Math.cos(d * Math.PI * 1.5)) * s1;
        me.rot = -dir * (1.15 * (1 - easeInOut(b)) - 0.1 * Math.sin(Math.PI * c));
        if (t > 0.3) p.eyes = c < 1 ? 'wide' : 'closed';
        if (t < 0.7 && Math.random() < 0.7) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s1, y: end.y - me.jump - rand(2, 11) * s1, vy: 4 * s1, g: 70 * s1, life: 520, size: rand(0.4, 0.8), color: SEA[Math.floor(rand(0, 4))], fade: 0.9 });
        if (c >= 1 && !down) {
          down = true;
          for (const side of [-1, 1]) { splash(me, end.x + side * 6 * s1, end.y, SEA, 2.2); spray(me, end.x + side * 7 * s1, end.y, 16, 34, 0.8); }
          sea.swell = 2.4;
        }
        sea.swell = down ? lerp(2.4, 0.8, d) : 0.6;
      });
      Object.assign(me, { rot: 0, jump: 0, sink: 0 });
      p.eyes = 'up';
      // And the containers, each onto its own place.
      const t2 = clockNow(), way = 430, gap = 95, over = way + gap * (boxes.length - 1);
      for (let t = 0; t < over; t = clockNow() - t2) {
        await tick(g);
        const q = there(), now = clockNow();
        me.x = goal().x; me.y = end.y;
        me.jump = 0;
        if (q) boxes.forEach((b, i) => {
          const d = clamp((now - t2 - gap * i) / way, 0, 1), home = placeOf(me, b), out = float(q, i, s1);
          if (d <= 0) return;
          if (b.hidden) { b.hidden = false; b.turn = 0; spray(me, out, q.y, 4, 20); }
          b.x = lerp(out, home.x, d); b.y = lerp(q.y, home.y, d) - 4 * 11 * s1 * d * (1 - d);
          b.turn = (i % 2 ? 1 : -1) * Math.PI * (1 - d);
          if (d >= 1 && !b.home) { b.home = true; fx.burst(home.x, home.y, s1, DUST, 3, 5, 10, 240); }
        });
        sea.swell = 0.8;
      }
      props.delete(cargo);
      p.variant = null;
      p.eyes = 'closed';
      await animate(320, keptAt(g, goal), t => { me.jump = -Math.sin(t * Math.PI) * s1; sea.w = HALF * (1 - easeInOut(t)); });
      p.eyes = 'center';
    } finally {
      if (sea) props.delete(sea);
      if (cargo) props.delete(cargo);
      Object.assign(me, { alpha: 1, sink: 0, jump: 0, rot: 0, rotAround: 'feet' });
      p.variant = null; p.eyes = 'center';
    }
  },
};
