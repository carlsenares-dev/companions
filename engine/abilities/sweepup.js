// Tidying up, a little robot's chore (Beep): a few stray pixels lie about on what it's on, in the
// colors a screen mixes; it looks at them, takes out a little broom and rolls along sweeping them
// up, pushing them ahead of the bristles into a little heap. The heap pops into sparkles, all
// tidy, and it beams.

import { tick, wait, rand } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, linePx } from '../pixels.js';
import * as fx from '../particles.js';

const STRAY = ['#FF5B5B', '#4CD964', '#4DA3FF', '#FFD23F', '#B79CFF', '#FFFFFF'];
const STICK = '#9C6B3E', STRAW = ['#E8C25A', '#C99A2E'];
const HEAP = [[0, 0], [1, 0], [-1, 0], [0, -1], [1, -1], [0, -2]];   // where each swept-up pixel ends up, from the heap's middle
const ROOM = 34;                 // it needs this much room on one side (its pixels)

export default {
  label: 'Sweeps up',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, base = me.anchor?.rest === 'stand' ? baseOf(me.anchor) : null, q = base?.geom();
    if (!q) return;
    const dir = q.x2 - me.x > ROOM * s ? 1 : me.x - q.x1 > ROOM * s ? -1 : 0;
    if (!dir) return;
    setShape(me, 'normal', 'front');
    // The stray pixels, lying about ahead of it.
    const pixels = Array.from({ length: 5 }, (_, i) => ({ x: me.x + dir * (10 + i * 4 + rand(0, 2)) * s, color: STRAY[i % STRAY.length], heap: -1 }));
    let swept = 0;
    const W = me.shapes.normal.bw, bristles = () => me.x + dir * (W / 2 + 2) * s;
    const scene = { kind: 'sweepUp', owner: me, broom: false, heap: null, drawFront(now) {
      const y = (base.geom() || q).y;
      for (const px of pixels) {
        if (px.heap >= 0 && scene.heap === null) continue;
        const [dx, dy] = px.heap >= 0 ? HEAP[px.heap] : [0, 0], x = px.heap >= 0 ? scene.heap + dx * s : px.x;
        blit([[0, 0, px.color]], x - s / 2, y - s + dy * s, s, now, null);
      }
      if (!scene.broom) return;
      // The broom: its bristles on the ground ahead, brushing to and fro, its stick up to its hand.
      const bx = Math.round(bristles() / s) + (Math.floor(now / 110) % 2 ? 1 : 0), h = handPoint(me, dir > 0 ? 'R' : 'L');
      const top = [Math.round(h.x / s), Math.round(h.y / s)], foot = [bx, Math.round(y / s) - 3];
      blit(linePx(foot[0], foot[1], top[0], top[1], STICK), 0, 0, s, now, null);
      blit([[bx - 1, foot[1] + 1, STRAW[0]], [bx, foot[1] + 1, STRAW[0]], [bx + 1, foot[1] + 1, STRAW[0]],
        [bx - 1, foot[1] + 2, STRAW[1]], [bx, foot[1] + 2, STRAW[1]], [bx + 1, foot[1] + 2, STRAW[1]]], 0, 0, s, now, null);
    } };
    props.add(scene);
    try {
      // There they are: a look, and out comes the broom.
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(500, g);
      p.variant = 'ouch';
      await wait(500, g);
      p.variant = null;
      scene.broom = true;
      fx.star(bristles(), me.y - 6 * s, 300);
      await wait(300, g);
      // Along it rolls, sweeping them ahead into a heap.
      const far = pixels[pixels.length - 1].x - dir * (W / 2 - 1) * s;      // (its bristles just past the last one)
      let done = false;
      const going = travelTo({ ledge: base, dx: far - q.x1, rest: 'stand' }, g, 'walk').catch(() => {}).finally(() => { done = true; });
      while (!done) {
        await tick(g);
        const front = bristles() + dir * 2 * s;
        for (const px of pixels) {
          if (px.heap >= 0 || dir * (front - px.x) < 0) continue;
          px.heap = swept++;
          if (Math.random() < 0.5) fx.emit({ kind: 'square', x: px.x, y: me.y - s, vx: dir * rand(2, 5) * s, vy: -rand(3, 6) * s, life: 260, size: 0.4, color: '#D8CFC2', fade: 1 });
        }
        scene.heap = front;
      }
      await going;
      // All in a heap: it pops into sparkles, all tidy.
      await wait(300, g);
      const hx = scene.heap;
      scene.broom = false;
      scene.heap = null;
      for (const px of pixels) px.heap = 0;
      fx.burst(hx, me.y - 2 * s, s, [...STRAY, '#FFFFFF'], 14, 9, -10, 480);
      fx.star(hx, me.y - 5 * s, 420);
      p.variant = 'happy';
      p.eyes = 'center';
      await wait(800, g);
    } finally {
      props.delete(scene);
      p.variant = null;
    }
  },
};

