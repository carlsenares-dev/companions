// A jump one step at a time (Codi). Three red dots hang in the air on its way. Off it goes in a somersault, and at the
// first dot it stops dead, in the middle of the air, just as it is; only its eyes move. A small green arrow, and on it
// goes, to the next: upside down. The last one hangs a hand's breadth above where it's going. It waits there, too. Then
// it lands, and stands there as if that was how everybody does it.

import { env, wait, animate, clamp, lerp } from '../core.js';
import { spotPoint, spotScale, pulse, setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { arcHeight } from './bounce.js';
import * as fx from '../particles.js';
import { onSpot, placeOn, settingOff } from './footing.js';

export const DOT = sprite(`
.rrr.
rorrr
rrrrr
rrrrR
.rRR.
`, { r: '#E51400', o: '#FF8A7A', R: '#B31000' }, -2, -2);
export const RING = sprite(`
..rrr..
.r...r.
r.....r
r.....r
r.....r
.r...r.
..rrr..
`, { r: '#FF8A7A' }, -3, -3);
export const GO = sprite(`
g...
ggg.
gggg
ggg.
g...
`, { g: '#3FB950' }, 0, -2);

// Where on the way each dot hangs (0..1), how far round it is there (radians), and what its limbs do.
const STOPS = [
  { at: 0.2, turn: 0.75, pose: { armL: 'up', armR: 'up', legs: 'walkB' }, eyes: ['wide', 'left', 'right'], hold: [220, 280, 280] },
  { at: 0.52, turn: Math.PI, pose: { armL: 'side', armR: 'up', legs: 'spread' }, eyes: ['wide', 'down', 'left', 'center'], hold: [220, 360, 260, 200] },
  { at: 0.93, turn: 2 * Math.PI, pose: { armL: 'hold', armR: 'hold', legs: 'walkA' }, eyes: ['center', 'down', 'right', 'down'], hold: [240, 380, 320, 220] },
];

export default {
  label: 'Step by step',
  size: 'big',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s;
    const goal = spotPoint(me, spot);
    if (!goal) return;
    let end = goal;
    const x0 = me.x, y0 = me.y, stood = placeOn(start, x0, y0), toScale = spotScale(me, spot), dir = Math.sign(end.x - x0) || 1;
    const tall = (me.shape.bh + me.shape.leg) * s0, dist = Math.hypot(end.x - x0, end.y - y0);
    // Over the higher end, but with its head on the screen.
    const over = clamp(Math.min(clamp(dist * 0.25, 9 * s0, 17 * s0), Math.min(y0, end.y) - tall - 9 * s0), 2 * s0, 17 * s0);
    const height = arcHeight(end.y - y0, over);
    // Its feet on the way, t of it (0..1), without the jump, and its middle.
    const feet = t => { const q = stood(); return { x: lerp(q.x, end.x, t), y: lerp(q.y, end.y, t) }; };
    const middle = t => { const { x, y } = feet(t); return { x, y: y - 4 * height * t * (1 - t) - tall / 2 }; };
    const go = (from, to, turn0, turn1, ms) => animate(ms, g, k => {
      end = spotPoint(me, spot) || end;
      const t = lerp(from, to, k);
      Object.assign(me, feet(t));
      me.jump = 4 * height * t * (1 - t);
      me.rot = dir * lerp(turn0, turn1, k);
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    });
    const u = Math.max(1, Math.round(env.S * 0.8));
    const dots = { kind: 'reddots', owner: me, shown: 0, next: 0, ring: 0, arrow: 0, draw(now) {
      STOPS.forEach(({ at }, i) => {
        if (i >= dots.shown || i < dots.next || (i === dots.next && (dots.ring || dots.arrow))) return;
        const q = middle(at);
        blit(DOT, q.x, q.y, u, now, null);
      });
    }, drawFront(now) {
      // Stopped at one: it's over its head, lit, and then there's an arrow instead.
      if (!dots.ring && !dots.arrow) return;
      const q = middle(STOPS[dots.next].at), y = q.y - tall / 2 - 5 * me.s;
      if (dots.arrow) blit(dir > 0 ? GO : GO.map(([c, r, ...more]) => [1 - c, r, ...more]), q.x - u, y, u, now, null);
      else for (const art of dots.ring < 1 ? [DOT, RING] : [DOT]) blit(art, q.x, y, u, now, null);
    } };
    props.add(dots);
    try {
      await settingOff(g, start, stood, async g => {
        // The dots, one after another, all the way over there.
        p.eyes = dir > 0 ? 'right' : 'left';
        for (let i = 0; i < STOPS.length; i++) { dots.shown = i + 1; await wait(130, g); }
        await wait(160, g);
        pulse(me, 'squash');
        await wait(110, g);
      });
      me.rotAround = 'center';
      let from = 0, turn = 0;
      for (const [i, stop] of STOPS.entries()) {
        Object.assign(p, stop.pose);
        p.eyes = 'center';
        setShape(me, 'normal'); snapShape(me);
        await go(from, stop.at, turn, stop.turn, 300);
        // Stopped, just as it is.
        dots.ring = 0.5;
        for (const [k, eyes] of stop.eyes.entries()) { p.eyes = eyes; await wait(stop.hold[k], g); dots.ring = 1; }
        dots.ring = 0; dots.arrow = 1;
        await wait(230, g);
        dots.arrow = 0; dots.next = i + 1;
        from = stop.at; turn = stop.turn;
      }
      await go(from, 1, turn, turn, 90);
      Object.assign(me, { jump: 0, rot: 0 });
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
      pulse(me, 'squash');
      fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 6, 5, 0, 300);
      await wait(420, onSpot(g, spot));
    } finally {
      props.delete(dots);
      Object.assign(me, { rot: 0, rotAround: 'feet' });
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    }
  },
};
