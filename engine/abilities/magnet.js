// Being pulled over by a magnet (Clippy). A big red horseshoe magnet comes down over where it's going. Clippy feels it:
// it leans over, it slides along the ground, it holds out, and then it's off its feet and through the air, clack, and
// hangs from it upside down. A few small paperclips have come along. The magnet lets it down and goes, and the small ones
// drop off it; the last one has to think about it first, and comes down on its head.

import { clockNow } from '../clock.js';
import { wait, animate, clamp, easeInOut, easeOut, lerp } from '../core.js';
import { spotPoint, spotScale, pulse, setShape, snapShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, sprite, mirror } from '../pixels.js';
import * as fx from '../particles.js';
import { raiseBrows } from './brows.js';
import { tip } from './straighten.js';
import { onSpot, placeOn, settingOff } from './footing.js';

// The magnet, the ends it pulls with at the bottom: (0, 0) is between them, on their lower edge.
const MAGNET = sprite(`
...rRRRRRRr...
..rhRRRRRRRr..
.rhRRRRRRRRRr.
rhRRRRRRRRRRRr
rhRRRRrrRRRRRr
rhRRRr..rRRRRr
rRRRR....RRRRr
rRRRR....RRRRr
rRRRR....RRRRr
rRRRR....RRRRr
wWWWW....WWWWw
wWWWW....WWWWw
wwwww....wwwww
`, { R: '#E5383B', r: '#B3262A', h: '#FF8A84', W: '#E6EBF2', w: '#AAB4C2' }, -7, -13);
const SMALL = sprite(`
.aa.
a..b
a.ab
a.ab
aaab
..b.
`, { a: '#B9C2CE', b: '#8794A4' }, -2, -3);
const PULL = ['#FF8A84', '#E5383B'];
// The small ones: where each sticks to the magnet (its pixels, from between its ends), where it comes from, when it
// drops off, and whether that's onto Clippy's head.
const CLIPS = [{ c: -6, r: 2, from: [-34, 10], off: 120 }, { c: 7, r: 3, from: [30, 14], off: 0 }, { c: -8, r: -5, from: [-30, -16], off: 200 }, { c: 0, r: -3, from: [36, -10], off: 1050, head: true }];

export default {
  label: 'Is pulled over by a magnet',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, stood = placeOn(start, x0, y0), S = spotScale(me, spot), dir = Math.sign(end.x - x0) || 1;
    const tall = (me.shapes.normal.bh + me.shapes.normal.leg) * S, tall0 = (me.shapes.normal.bh + me.shapes.normal.leg) * s0;
    const gap = clamp(end.y - tall - 9 * S, 2 * S, 9 * S);              // how far over the ground it hangs, with some of the magnet still on the screen
    const small = CLIPS.map(clip => ({ ...clip }));
    const magnet = { kind: 'magnet', owner: me, up: 1, clips: 0, shake: 0, off: null, tock: false, alpha: 1, drawFront(now) {
      end = spotPoint(me, spot) || end;
      const q = baseOf(spot).geom(), x = end.x, y = end.y - gap - tall - magnet.up * magnet.up * (end.y - gap - tall + 16 * S) + S, k = magnet.shake;
      blit(MAGNET, x + (Math.floor(now / 40) % 2 ? k : -k) * S, y, S, now, null);
      small.forEach((clip, i) => {
        const at = clamp(magnet.clips * 1.5 - i * 0.16, 0, 1), px = clip.c < 0 ? SMALL : mirror(SMALL);
        if (at <= 0) return;
        const gone = magnet.off === null ? -1 : now - magnet.off - clip.off, k3 = at * at * at;
        // On its way there, stuck to it, or falling to the ground.
        if (gone < 0) blit(px, x + lerp(clip.from[0], clip.c, k3) * S, y + lerp(clip.from[1], clip.r, k3) * S, Math.max(1, Math.round(S * 0.8)), now, null);
        else {
          const cx = q ? clamp(x + clip.c * S, q.x1 + 2 * S, q.x2 - 2 * S) : x;          // (inside the ends of what it lands on)
          clip.y0 ??= y + clip.r * S;
          const fall = clip.y0 + 60 * S * (gone / 1000) ** 2, ground = end.y - (clip.head ? tall + S : 2 * S);
          if (fall < ground) { blit(px, cx, fall, Math.max(1, Math.round(S * 0.8)), now, null); clip.low = true; }
          else if (clip.low) { clip.low = false; fx.burst(cx, ground + S, S, ['#B9C2CE', '#FFFFFF'], 4, 5, 0, 260); if (clip.head) magnet.tock = true; }
        }
      });
    } };
    props.add(magnet);
    // Its middle at (x, y) on screen, turned by `rot`.
    const middle = (x, y, rot) => {
      const t = (me.shapes.normal.bh + me.shapes.normal.leg) * me.s;
      Object.assign(me, { x, rot, rotAround: 'center', jump: me.y - t / 2 - y });
    };
    const lines = () => { if (Math.random() < 0.35) fx.emit({ kind: 'square', x: me.x + dir * 7 * s0, y: me.y - me.jump - tall0 * Math.random(), vx: dir * 26 * s0, vy: 0, life: 240, size: 0.5, color: PULL[Math.random() < 0.5 ? 0 : 1], shrink: true, fade: 0.7 }); };
    try {
      await settingOff(g, start, stood, async g => {
        setShape(me, 'normal', 'front'); snapShape(me);
        p.eyes = dir > 0 ? 'right' : 'left';
        await animate(420, g, t => { magnet.up = 1 - easeOut(t); });
        magnet.up = 0;
        await raiseBrows(g, 200);
        // It leans, it slides, it holds out.
        p.eyes = 'wide';
        const slide = Math.min(4 * s0, Math.abs(end.x - x0) / 3), slid = t => { me.x = stood().x + dir * slide * t * t; };
        await animate(400, g, t => { tip(me, dir * 0.3 * easeOut(t)); slid(t); lines(); if (t > 0.4 && Math.random() < 0.4) fx.burst(me.x, me.y, s0, ['#EDE7DF', '#D8CFC2'], 1, 5, 0, 260); });
        p.eyes = 'closed';
        await animate(380, g, t => { tip(me, dir * (0.3 - 0.42 * Math.sin(t * Math.PI))); slid(1); lines(); });
        p.eyes = 'wide';
      });
      // Off its feet.
      const y1 = me.y, from = { x: me.x, y: y1 - me.jump - tall0 / 2, rot: me.rot }, dist = Math.hypot(end.x - x0, end.y - y0);
      const hangs = () => ({ x: end.x, y: end.y - gap - tall / 2 });
      await animate(clamp(dist * 1.1, 300, 620), g, t => {
        const k = t * t, to = hangs();
        me.s = Math.round(lerp(s0, S, k)); me.y = lerp(y1, end.y, k);
        middle(lerp(from.x, to.x, k), lerp(from.y, to.y, k), lerp(from.rot, dir * Math.PI, k));
        magnet.clips = t * 0.6;
      });
      // Clack.
      const hang = (dy = 0, rot = 0) => { const to = hangs(); me.y = end.y; middle(to.x, to.y + dy, dir * Math.PI + rot); };
      fx.star(end.x, end.y - gap - tall, 420, { unit: Math.max(1, S) });
      fx.burst(end.x, end.y - gap - tall, S, ['#FFFFFF', '#E6EBF2'], 9, 11, 0, 260);
      magnet.shake = 0.6;
      await animate(180, g, () => hang());
      magnet.shake = 0;
      const swing = ms => animate(ms, g, t => { magnet.clips = Math.min(1.1, magnet.clips + 0.03); hang(); });
      p.eyes = 'left'; await swing(220);
      p.eyes = 'right'; await swing(220);
      p.eyes = 'center'; p.variant = me.design.body.variants?.brows ? 'brows' : null;
      await swing(420);
      p.variant = null; p.eyes = 'wide';
      // It lets go: half a turn, and it stands there.
      await animate(330, g, t => { const to = hangs(), k = easeInOut(t); me.y = end.y; middle(to.x, lerp(to.y, end.y - tall / 2, t * t), dir * Math.PI * (1 + k)); });
      Object.assign(me, { x: end.x, y: end.y, rot: 0, rotAround: 'feet', jump: 0 });
      pulse(me, 'squash');
      fx.burst(me.x, me.y, S, ['#EDE7DF', '#D8CFC2'], 6, 5, 0, 280);
      const there = onSpot(g, spot);
      p.eyes = 'up';
      await wait(200, there);
      magnet.off = clockNow();
      await wait(420, there);
      p.eyes = 'center';
      await wait(420, there);
      p.eyes = 'up';
      for (let k = 0; k < 25 && !magnet.tock; k++) await wait(40, there);
      p.eyes = 'closed';
      pulse(me, 'squash');
      await animate(420, there, t => { magnet.up = t; if (t > 0.6) p.eyes = 'up'; });
    } finally {
      props.delete(magnet);
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
