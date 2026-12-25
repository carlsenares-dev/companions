// A rainbow beam (the Unicorn): side-on, it lifts its head, its horn glows brighter and brighter in a
// swirl of sparkles, and out shoots a beam of rainbow light from the tip, its colors running along
// it. Where it strikes there's a burst of sparkles, and the pest is turned into a butterfly that
// flutters up and away (or now and then a flower that springs up and lets its petals go on the
// breeze). In a duel the beam strikes the other in a burst of rainbow sparkles.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand, pick, chance, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf, ledgeOf } from './weapons.js';
import { meadow, canBloom, petals } from './blossoms.js';
import { hornTip, hornSparkle, maneOf, flowerOf } from './hornmagic.js';

const GLINT = ['#FFFFFF', '#FFF6C8', '#FFE58A'];
// The butterfly, wings open and folded up (a its wings, A their edges, k its body), its middle at (0, 0).
const OPEN = ['A.k.A', 'aAkAa', '.a.a.'];
const SHUT = ['.aka.', '.AkA.', '..k..'];

// The beam from the horn tip to at() (read every frame): `len` (0..1) of the way out, its colors
// running along it, a white glint here and there. Drawn in front of everyone.
function beamProp(me, at, colors) {
  const prop = { kind: 'beam', owner: me, alpha: 1, len: 0 };
  prop.drawFront = now => {
    const ctx = env.ctx, s = me.s, a = hornTip(me), b = at(), d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(d * prop.len / s));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(lerp(a.x, b.x, (i / n) * prop.len) - s), y = Math.round(lerp(a.y, b.y, (i / n) * prop.len) - s);
      ctx.fillStyle = colors[(i + Math.floor(now / 70)) % colors.length];
      ctx.fillRect(x, y, 2 * s, 2 * s);
      if ((i + Math.floor(now / 90)) % 4 === 0) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x + Math.round(s / 2), y + Math.round(s / 2), s, s); }
    }
  };
  props.add(prop);
  return prop;
}

// A butterfly at (x, y) in two of its colors, fluttering up and away and fading. Goes by itself.
function butterfly(me, x, y, [wing, edge]) {
  const looks = [OPEN, SHUT].map(rows => sprite(rows.join('\n'), { a: wing, A: edge, k: '#4A3A5C' }, -2, -1));
  const t0 = clockNow(), side = chance(0.5) ? 1 : -1, b = { kind: 'butterfly', owner: null, alpha: 1 };
  b.drawFront = now => {
    const t = (now - t0) / 2600, s = Math.max(1, Math.round(me.s * 0.8));
    if (t >= 1) { props.delete(b); return; }
    const bx = x + side * t * 30 * me.s + Math.sin(t * Math.PI * 5) * 5 * me.s, by = y - t * 44 * me.s - Math.abs(Math.sin(t * Math.PI * 9)) * 2 * me.s;
    b.alpha = t > 0.75 ? (1 - t) / 0.25 : 1;
    const px = looks[Math.floor(now / 110) % 2], ctx = env.ctx;
    for (const [c, r, col] of px) { ctx.fillStyle = col; ctx.fillRect(Math.round(bx + c * s), Math.round(by + r * s), s, s); }
  };
  props.add(b);
  return b;
}

export default {
  label: 'A rainbow beam',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, colors = maneOf(me);
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y) - 2 * s });
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(200, g);
    let beam = null;
    try {
      // Head up a little, and its horn glows brighter and brighter.
      await animate(520, g, t => {
        p.nod = -0.25 * easeOut(t);
        if (Math.random() < 0.3 + 0.6 * t) {
          const tip = hornTip(me), a = rand(0, Math.PI * 2), r = rand(4, 7) * s * (1 - t);
          fx.emit({ kind: 'square', x: tip.x + Math.cos(a) * r, y: tip.y + Math.sin(a) * r, vx: -Math.cos(a) * 8 * s, vy: -Math.sin(a) * 8 * s,
            life: 260, size: rand(0.35, 0.6), color: pick([...GLINT, ...colors]), shrink: true, fade: 0.9 });
        }
      });
      fx.star(hornTip(me).x, hornTip(me).y, 420);
      // The beam shoots out to it.
      beam = beamProp(me, target, colors);
      await animate(200, g, t => { beam.len = t; });
      const at = target();
      mite.hit = 1;
      fx.burst(at.x, at.y, s, [...GLINT, ...colors], 14, 12, 0, 460);
      fx.star(at.x, at.y - 2 * s, 420);
      await animate(380, g, () => { if (Math.random() < 0.4) hornSparkle(me, 1, 3); });
      mite.hit = 0;
      await animate(160, g, t => { beam.alpha = 1 - t; });
      props.delete(beam); beam = null;
      if (mite.foe) killMite(mite);
      else if (mite.alive) {
        // Turned into a butterfly that flutters away, or a flower that lets its petals go.
        mite.alive = false;
        props.delete(mite);
        fx.burst(at.x, at.y, s, GLINT, 8, 7, 0, 360);
        const ledge = ledgeOf(mite);
        if (chance(0.3) && canBloom(ledge)) {
          const flower = flowerOf(me);
          meadow(me, { front: true }).plant(at.x, ground(), { ledge, kind: pick(['star', 'cup']), grow: 300, life: 900, wilt: 700, colors: flower });
          await wait(1100, g);
          petals(me, at.x, ground() - 3 * s, { n: 8, vx: dir * 10, vy: -8, colors: [flower.O, flower.A, flower.I] });
        } else butterfly(me, at.x, at.y, [pick(colors), pick(colors)]);
      }
      await animate(260, g, t => { p.nod = -0.25 * (1 - t); });
      await wait(300, g);
    } finally {
      if (beam) props.delete(beam);
      Object.assign(p, { nod: 0, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
