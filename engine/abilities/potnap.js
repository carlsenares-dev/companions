// Napping in his pot of gold, or under a toadstool. Mostly the pot: up he hops, it pops up under him,
// he lands in it with a splash of coins and wriggles down until only his hat and his sleepy eyes show
// over the gold, rising and falling with his breath. Every third nap, and where the pot won't fit, a
// big red toadstool springs up beside him instead, its cap over his head, and he dozes leaning on its
// stem. Waking, he pops up out of the pot (it goes in a twinkle while he's in the air), or the
// toadstool sinks back into the ground.

import { env, wait, animate, chance, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { changesBy, setTo } from '../changes.js';
import * as fx from '../particles.js';
import { potProp, popIn, popOut, splash, glitter, POT_W } from './potofgold.js';

const SUNK = 0.1;                // how deep he lies in his gold (of his height): his hat and eyes show
const naps = new WeakMap();      // what he's napping in: { pot } or { stool }

// Up in a little jump and back down (h: its pixels), fn(t) alongside.
const jumpUp = (g, h, ms, fn = () => {}) => animate(ms, g, t => { g.me.jump = 4 * h * g.me.s * t * (1 - t); fn(t); }).then(() => { g.me.jump = 0; });

// ---------- the toadstool ----------
const CAP = { red: '#E2453C', dark: '#B32E2A', spot: '#FFF8EC', gills: '#E9D9BC' };
const STEM = { light: '#F6EEDB', shade: '#DDD0B2', skirt: '#EFE4CB' };
const SPOTS = [[-6, -3], [-2, -4], [3, -3], [7, -2], [0, -2], [-4, -1], [4, -5]];
const STOOL_H = 18, CAP_W = 10, CAP_H = 6;   // its stem's height, the cap's half width and height (its pixels)
const LEAN = 0.09;               // how far he leans back against its stem

// A toadstool standing on `ledge` at x, `grow` of its full size (0..1): a cream stem with a little
// skirt, under a red cap with white spots. Drawn behind whoever stands under it.
function stoolProp(owner, ledge, x, s) {
  const q = ledge.geom();
  const st = { kind: 'toadstool', owner, ledge, dx: x - q.x1, x, y: q.y, s, grow: 0, alpha: 1 };
  st.draw = () => {
    const ctx = env.ctx, k = st.grow, X = Math.round(st.x), Y = Math.round(st.y);
    if (k <= 0) return;
    const put = (c, r, color) => { ctx.fillStyle = color; ctx.fillRect(X + c * s, Y + r * s, s, s); };
    const h = Math.max(1, Math.round(STOOL_H * k)), w = Math.max(1, Math.round(CAP_W * Math.min(1, k * 1.3))), ch = Math.max(1, Math.round(CAP_H * k));
    for (let r = 1; r <= h; r++) {
      const half = r <= 2 ? 3 : 2;                             // a little wider at its foot
      for (let c = -half; c < half; c++) put(c, -r, c === half - 1 || c === -half ? STEM.shade : STEM.light);
    }
    if (h > 8) for (let c = -3; c <= 2; c++) put(c, -h + 4, STEM.skirt);
    // The cap: a dome, darker along its rim, with its gills under it and white spots on it.
    for (let r = 0; r < ch; r++) {
      const half = Math.round(w * Math.sqrt(1 - (r / ch) ** 2));
      for (let c = -half; c < half; c++) put(c, -h - r, r === 0 || Math.abs(c + 0.5) > half - 1 ? CAP.dark : CAP.red);
    }
    for (let c = -w + 2; c < w - 2; c++) put(c, -h + 1, CAP.gills);
    if (k > 0.8) for (const [c, r] of SPOTS) if (-r < ch && Math.abs(c) < w - 1) put(c, -h + r, CAP.spot);
  };
  props.add(st);
  return st;
}

// ---------- falling asleep and waking ----------
async function intoPot(g, base) {
  const me = g.me, s = me.s, p = me.pose;
  setShape(me, 'normal', 'front');
  Object.assign(p, { sit: false, armL: 'up', armR: 'up' });
  await wait(160, g);
  // Up he hops, the pot pops up under him, and in he lands.
  let pot = null;
  await jumpUp(g, 9, 520, t => {
    if (pot || t < 0.35) return;
    pot = potProp(me, { ledge: base, x: me.x, s });
    naps.set(me, { pot });
    const glints = pot.picture, deep = now => Math.round(me.y + sunk(now) * (me.shape.bh + me.shape.leg) * me.s);
    changesBy(pot, now => `${glints(now)}|${setTo(deep, now)}`);
    popIn(pot);
  });
  splash(pot, 10);
  pulse(me, 'squash');
  Object.assign(p, { armL: 'side', armR: 'side' });
  await animate(300, g, t => { me.sink = 0.04 * easeOut(t); });
  // A wriggle down into the gold, until only his hat and eyes show.
  for (const k of [-1, 1, -1]) {
    me.rotAround = 'feet';
    await animate(160, g, t => { me.rot = k * 0.06 * Math.sin(Math.PI * t); });
    glitter(pot, 2);
  }
  me.rot = 0;
  p.eyes = 'closed';
  await animate(700, g, t => { me.sink = 0.04 + (SUNK - 0.04) * easeInOut(t); });
}

async function underStool(g, base) {
  const me = g.me, s = me.s, p = me.pose, side = chance(0.5) ? 1 : -1, stool = stoolProp(me, base, me.x + side * 5 * s, s);
  naps.set(me, { stool, side });
  setShape(me, 'normal', 'front');
  p.eyes = 'up';
  fx.burst(me.x, me.y, s, ['#8C7B6B', '#A89584', '#6E5F51'], 8, 7, 20, 340);
  await animate(700, g, t => { stool.grow = easeOut(t); });
  fx.star(me.x + 6 * s, me.y - (STOOL_H + 4) * s, 460);
  await wait(300, g);
  // He leans back against its stem and shuts his eyes.
  p.eyes = 'closed';
  me.rotAround = 'feet';
  await animate(500, g, t => { me.rot = side * LEAN * easeInOut(t); });
}

// How deep he lies in it at a time, as he breathes.
const sunk = now => SUNK + 0.025 * Math.sin(now / 900);

export default {
  label: 'Naps in his pot of gold',
  sleep: {
    zeds: me => ({ x: me.x + 4 * me.s, y: (me.bbox ? me.bbox.t : me.y - 15 * me.s) + 2 * me.s }),
    async fallAsleep(g) {
      const me = g.me, base = me.anchor && baseOf(me.anchor), q = base?.geom();
      naps.delete(me);
      if (!q) return;                                         // nowhere to put them: he dozes as he is
      // The pot, and every third nap (or where it won't fit) the toadstool.
      me.potNaps = (me.potNaps || 0) + 1;
      if (q.x2 - q.x1 > (POT_W + 6) * me.s && me.potNaps % 3) await intoPot(g, base); else await underStool(g, base);
    },
    // Snug in his gold: he rises and falls a little with his breath.
    sleeping(me, now) {
      const nap = naps.get(me);
      if (nap?.pot && props.has(nap.pot)) me.sink = sunk(now);
      if (nap?.stool) { me.rotAround = 'feet'; me.rot = nap.side * (LEAN + 0.02 * Math.sin(now / 1300)); }
    },
    async wakeUp(g) {
      const me = g.me, nap = naps.get(me), s = me.s;
      naps.delete(me);
      if (nap?.pot) {
        // Up out of the gold, and the pot goes while he's in the air.
        const sunk = me.sink;
        me.pose.eyes = 'wide';
        await jumpUp(g, 10, 560, t => {
          me.sink = sunk * (1 - easeOut(Math.min(1, t * 2)));
          if (t > 0.45 && props.has(nap.pot)) { splash(nap.pot, 6); popOut(nap.pot); }
        });
        me.sink = 0;
        props.delete(nap.pot);
        pulse(me, 'squash');
      } else if (nap?.stool) {
        // He straightens up off its stem, and it sinks back into the ground.
        me.pose.eyes = 'up';
        const r0 = me.rot;
        await animate(300, g, t => { me.rot = r0 * (1 - t); });
        me.rot = 0;
        await animate(500, g, t => { nap.stool.grow = 1 - easeInOut(t); });
        props.delete(nap.stool);
        fx.puff(me.x, me.y - 2 * s, s);
      }
      setShape(me, 'normal', 'front');
    },
  },
};
