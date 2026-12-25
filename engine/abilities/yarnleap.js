// The big leap of a jumping spider, who never weaves a web to get about: it turns to where it's going,
// crouches flat, wiggles its behind, and springs, legs spread wide, a strand of wool in all its socks'
// colors unrolling behind it like a rainbow. It lands on eight soft socks without a sound, and the strand
// drifts down and is gone.
//
// leapTo() is for its other moves too (sockstomp.js).

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, easeOut } from '../core.js';
import { setShape, spotPoint, spotScale, pointOf } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { drawStrand, allColors } from './wool.js';

const FLUFF = ['#FFF6E6', '#F1E4D2'];

// Down flat, its behind wiggling.
export async function wiggle(g, dir, ms = 520) {
  const me = g.me, side = me.shapes.side;
  setShape(me, 'side', 'side', dir);
  await wait(200, g);
  me.target = { ...side, bh: side.bh - 1, leg: 0, view: 'side', face: dir };
  await wait(120, g);
  me.rotAround = 'feet';
  await animate(ms, g, t => { me.rot = 0.05 * Math.sin(t * 6 * Math.PI) * (1 - t * 0.4); });
  me.rot = 0;
}

// Through the air to target() (read live), its legs spread, `over` of its pixels above the higher end.
export async function leapTo(g, target, { over = 14, ms = null, toScale = g.me.s, onStep = () => {} } = {}) {
  const me = g.me, p = me.pose, x0 = me.x, y0 = me.y, s0 = me.s;
  let end = target();
  if (!end) return false;
  const dir = Math.sign(end.x - x0) || me.face, height = arcHeight(end.y - y0, over * s0), dist = Math.hypot(end.x - x0, end.y - y0);
  me.target = { ...me.shapes.side, view: 'side', face: dir };
  p.legs = 'spread';
  me.rotAround = 'center';
  try {
    await animate(ms ?? clamp(dist / (75 * s0), 0.45, 1.5) * 1000, g, t => {
      end = target() || end;
      me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
      me.jump = 4 * height * t * (1 - t);
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
      me.rot = -dir * 0.3 * (1 - 2 * t);
      onStep(t);
    });
  } finally { Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 }); p.legs = 'stand'; }
  return true;
}

export default {
  label: 'Leaps over on a strand of wool',
  async travel(spot, g) {
    const me = g.me, s = me.s, end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face, dist = Math.hypot(end.x - me.x, end.y - me.y);
    await wiggle(g, dir);
    // The strand: where it has been in the air, sagging and fading once it's down.
    const strand = { kind: 'strand', owner: me, points: [pointOf(me, [1, 4])], down: null, draw(now) {
      const k = strand.down === null ? 0 : (now - strand.down) / 900;
      if (k >= 1) { props.delete(strand); return; }
      drawStrand(me, strand.points.map((q, i) => ({ x: q.x, y: q.y + k * k * 10 * s * Math.sin(Math.PI * i / Math.max(1, strand.points.length - 1)) })), 1 - k);
    } };
    props.add(strand);
    fx.burst(me.x, me.y, s, FLUFF, 7, 6, 0, 320);
    await leapTo(g, () => spotPoint(me, spot), { over: clamp(dist / s * 0.2, 8, 24), toScale: spotScale(me, spot), onStep() {
      const back = pointOf(me, [1, 4]), last = strand.points.at(-1);
      if (Math.hypot(back.x - last.x, back.y - last.y) > 2 * s) strand.points.push({ x: back.x, y: back.y });
    } });
    strand.down = clockNow();
    // Down on soft socks.
    me.shape = { ...me.shapes.sideSquash };
    fx.burst(me.x, me.y, me.s, [...FLUFF, ...allColors(me).slice(0, 4)], 8, 5, 0, 340);
    await animate(200, g, t => { me.bob = Math.round((1 - easeOut(t)) * me.s); });
    me.bob = 0;
    setShape(me, 'normal', 'front');
    await wait(500, g);
  },
};
