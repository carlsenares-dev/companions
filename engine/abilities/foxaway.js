// The fox is out (Foxi). A spark flies off its tail, and a fox is a fox: it's up and after it, to and fro and right over
// the top. The world stands there without it. It gets a bit fresh. It goes pale, it snows on it, and there's an icicle.
// The fox has caught its spark by then, and looks round, very pleased with itself. Oh. Back it runs, and lies round the
// world again, and there's a lot of steam.
//
// It's long, so it has a time of its own (nowandthen.js). With little room beside it the fox stays nearer, and leaps
// over the world more. foxOut is all of it.

import { clockNow } from '../clock.js';
import { env, wait, animate, tick, lerp, clamp, rand, pick, easeInOut } from '../core.js';
import { pulse, onScreen } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { FIRE, middleOf } from './fireroll.js';
import { apart, breath, embers, foxLeaps, foxProp, frostProp, inABlaze, steam } from './foxparts.js';
import { itsTurn } from './nowandthen.js';
import { asLongAs, unmoved } from './footing.js';

const FAR = 34;                  // how far from the world the fox runs, its squares

// The spark: a bright ember that bobs about, at x, y.
function sparkProp(me, x, y) {
  const spark = { kind: 'spark', owner: me, x, y, drawFront(now) {
    const ctx = env.ctx, s = me.s, bright = Math.floor(now / 90) % 2, X = Math.round(spark.x), Y = Math.round(spark.y + Math.sin(now / 130) * s);
    ctx.fillStyle = FIRE[bright]; ctx.fillRect(X - s, Y - s, 2 * s, 2 * s);
    ctx.fillStyle = FIRE[2 - bright]; for (const [dx, dy] of [[-2, -1], [1, 0], [-1, -2], [0, 1]]) ctx.fillRect(X + dx * s, Y + dy * s, s, s);
  } };
  props.add(spark);
  return spark;
}

export async function foxOut(g) {
  const me = g.me, p = me.pose, s = me.s, base = baseOf(me.anchor), geom = base.geom();
  if (!geom) return;
  [g] = asLongAs([g], unmoved(base));                                 // (the fox runs about on it: over when it's moved)
  // How far the fox can run: on this surface, on the screen, with all four paws.
  const [a, b] = onScreen(me, s, geom.x1 + 8 * s, geom.x2 - 8 * s), lo = Math.max(a, me.x - FAR * s), hi = Math.min(b, me.x + FAR * s);
  const side = hi - me.x > me.x - lo ? 1 : -1, end = d => (d > 0 ? Math.max(hi, me.x) : Math.min(lo, me.x)), y = me.y;
  let spark = null, fox = null, frost = null, back = false;
  const flit = (x, up, ms) => { const from = { x: spark.x, y: spark.y }; return animate(ms, g, t => { const k = easeInOut(t); spark.x = lerp(from.x, x, k); spark.y = lerp(from.y, y - up * s, k) - 14 * s * t * (1 - t); }); };
  // The fox on its paws, to x.
  const run = async x => {
    const x0 = fox.x, ms = Math.abs(x - x0) / s / 58 * 1000;
    if (ms < 60) return;
    fox.frame = 'run'; fox.dir = Math.sign(x - x0) || fox.dir;
    await animate(ms, g, t => { fox.x = lerp(x0, x, t); if (Math.random() < 0.35) embers(me, fox.x - fox.dir * 9 * s, y - 6 * s); });
    fox.frame = 'stand';
  };
  // The world without it.
  const cold = async () => {
    const t0 = clockNow();
    for (let next = t0 + 1500, flake = t0 + 1900; !back;) {
      await tick(g);
      const now = clockNow(), t = now - t0;
      frost.cold = clamp((t - 900) / 4200, 0, 1);
      if (t > 900) me.rot = Math.sin(now / 24) * 0.035 * Math.min(1, frost.cold * 3);
      p.eyes = t < 900 ? (fox.x < me.x ? 'left' : 'right') : frost.cold > 0.75 ? 'closed' : 'wide';
      if (now > next) { next = now + 950; breath(me, Math.sign(fox.x - me.x) || 1); }
      if (now > flake) { flake = now + 110; fx.emit({ kind: 'square', x: me.x + rand(-9, 9) * s, y: y - rand(22, 28) * s, vx: rand(-1, 1) * s, vy: rand(8, 12) * s, life: 1500, size: rand(0.5, 0.9), color: pick(['#FFFFFF', '#D5E6F5']), fade: 1, wobble: true }); }
    }
    me.rot = 0;
  };
  try {
    // A spark flies off its tail.
    const m = middleOf(me);
    p.eyes = side > 0 ? 'right' : 'left';
    spark = sparkProp(me, m.x, m.y - 9 * s);
    await flit(me.x + side * 13 * s, 12, 520);
    await wait(350, g);
    // That's a fox, that is.
    await inABlaze(g, () => {
      apart(me, true);
      frost = frostProp(me);                                          // (first, so the fox is in front of it)
      fox = foxProp(me, me.x, y - 4 * s);
      fox.dir = side; fox.frame = 'run1';
    }, 420);
    const hunt = async () => {
      const near = clamp(me.x + side * 18 * s, lo, hi);
      await Promise.all([flit(end(side) - side * 4 * s, 9, 420), foxLeaps(g, fox, () => ({ x: near, y }), 420, 9)]);
      await run(end(side) - side * 6 * s);
      // Snap. Nearly. And over the top.
      for (const d of [-side, side]) {
        const over = me.x + d * 15 * s, to = clamp(over, lo, hi);
        await Promise.all([foxLeaps(g, fox, () => ({ x: clamp(fox.x, lo, hi), y }), 330, 5, 'run2'), wait(140, g).then(() => flit(end(d) - d * 5 * s, 11, 700))]);
        await run(clamp(me.x - d * 15 * s, lo, hi));
        await foxLeaps(g, fox, () => ({ x: to, y }), 560, 24);
        await run(end(d) - d * 8 * s);
      }
      // Got it.
      const at = { x: clamp(fox.x + side * 3 * s, lo, hi), y };
      await foxLeaps(g, fox, () => at, 420, 8, 'run2');
      props.delete(spark);
      fx.burst(fox.x + side * 8 * s, y - 9 * s, s, FIRE, 8, 9, 0, 380);
      fox.frame = 'sit';
      await wait(900, g);
      // And how is everybody?
      fox.dir = Math.sign(me.x - fox.x) || -side;
      await wait(520, g);
      fox.frame = 'stand';
      fx.emit({ kind: 'sprite', art: BANG, x: fox.x + fox.dir * 4 * s, y: y - 19 * s, vy: -4 * s, life: 700, scale: s });
      await wait(560, g);
      await run(clamp(me.x - fox.dir * 14 * s, lo, hi));
      await foxLeaps(g, fox, () => ({ x: me.x, y: y - 3 * s }), 300, 9);
      back = true;
    };
    await Promise.all([hunt(), cold()]);
    // Round it again, and it's warm.
    p.eyes = 'closed';
    await inABlaze(g, () => { props.delete(fox); props.delete(frost); apart(me, false); steam(me); }, 560);
    steam(me);
    pulse(me, 'squash');
    await wait(650, g);
    fx.heart(me.x, y - (me.shape.bh + me.shape.leg + 3) * s, s);
    await animate(700, g, t => { me.rot = 0.05 * Math.sin(t * 2 * Math.PI) * (1 - t * 0.4); });
    await wait(250, g);
  } finally {
    back = true;
    for (const prop of [spark, fox, frost]) if (prop) props.delete(prop);
    apart(me, false);
    p.eyes = 'center';
    me.rot = 0;
  }
}

export default {
  label: 'Fox runs off',
  size: 'big',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor || !me.design.body.variants?.world || !itsTurn(me, 'foxaway', 4, 8)) return;
    await foxOut(g);
  },
};
