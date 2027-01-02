// Asleep in the middle of his web (Anansi): between two twigs he spins a round web, turn after turn, in the colors of
// his cloth (the weavers of kente are said to have learned it from him), pulls himself up into its middle and folds his
// legs in one by one, until he is a ball in a round web. One leg keeps hold of a thread. Now and then that thread
// stirs: an eye opens, he gives it a tug, there is nothing in it, the web sways and he sleeps on. Waking, he winds it
// all up into a ball of thread and puts that away.
// Where there is no room for the web he only folds his legs in, and sleeps as a ball where he is.

import { env, wait, animate, lerp, clamp, rand, easeInOut, easeOut } from '../core.js';
import { setShape, snapShape, pulse, handPoint } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { busyIn } from '../world.js';
import { props } from '../stage.js';
import { blit, linePx } from '../pixels.js';

// The web, in his pixels from its middle: how far out the twigs stand, how high they and the middle are.
const HALF = 15, TALL = 27, MID = 14, TOP = MID - TALL;
// Where its spokes end, all the way round: on the twigs, on the ground, and on the thread between the twigs' tips.
const ENDS = [[HALF, -8], [HALF, 0], [HALF, 8], [6, MID - 1], [-6, MID - 1], [-HALF, 7], [-HALF, -1], [-HALF, -9], [-6, TOP + 1], [6, TOP + 1]];
const SPOKES = ENDS.length, TURNS = 3, INNER = 3, OUTER = 14, SAG = 0.92;   // its thread: how often round, from where to where, and how it sags
const SILK = '#CFC9DC', KENTE = ['@R', '@Y', '@G'];             // the threads from the middle out, and the one that goes round
const TWIG = { b: '#6B4A2B', B: '#8A6238', g: '#4F9A4B', G: '#3B7A3A' };
// Half of a twig's squares from the ground up: [column, its color]; its leaves are beside it.
const STEM = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0];
const LEAVES = [[2, 11, 'B'], [3, 12, 'B'], [4, 13, 'g'], [4, 14, 'g'], [5, 14, 'G'], [1, 26, 'g'], [1, 27, 'g'], [2, 27, 'G'], [0, 27, 'B']];
// The leg that holds on: to which spoke, how far out on it, and how far from hanging down that leg is (radians).
const HELD = 1, GRIP = 10.5, HOLDS = 2.1, TUG = 0.62;
const LIES = MID - 6;                          // how high over the ground he lies in it
const STIR = { first: [4500, 6000], again: [11000, 19000], ms: 5200 };     // when the thread stirs, and how long that takes him
const YARN = [['Y'], ['.Y.', 'YGY', '.R.'], ['.YYG.', 'YYGYY', 'YGYYR', 'GYYRY', '.YRY.']];

// The squares of the web: `out` how much of its spokes there is, `spun` how much of the thread, `bendX` and `bendY` how
// far the held spoke is drawn to the side where he holds it, `turn` how far the middle has turned and `drop` how far it has sunk.
function webPx({ out, spun, bendX, bendY, turn, drop }) {
  const px = [];
  const on = (i, r) => {                       // the place on spoke i that is r from the middle
    const [x, y] = ENDS[i % SPOKES], long = Math.hypot(x, y), k = Math.min(1, r / long), a = Math.atan2(y, x) + turn * (1 - k);
    const give = i % SPOKES === HELD ? Math.max(0, 1 - Math.abs(r - GRIP) / (r < GRIP ? GRIP : long - GRIP)) : 0;
    return [Math.round(Math.cos(a) * k * long + bendX * give), Math.round(Math.sin(a) * k * long + drop * (1 - k) + bendY * give)];
  };
  const steps = SPOKES * TURNS, last = spun * steps, radius = i => lerp(INNER, OUTER, i / steps);
  for (let i = 0; i < last; i++) {             // (from spoke to spoke it sags toward the middle)
    const a = on(i, radius(i)), b = on(i + 1, radius(i + 1)), mid = [0, 1].map(j => Math.round((a[j] + b[j]) / 2 * SAG)), k = Math.min(1, last - i);
    const to = (from, end, part) => [0, 1].map(j => Math.round(lerp(from[j], end[j], clamp(part, 0, 1)))), color = KENTE[Math.floor(i / SPOKES)];
    px.push(...linePx(...a, ...to(a, mid, k * 2), color));
    if (k > 0.5) px.push(...linePx(...mid, ...to(mid, b, k * 2 - 1), color));
  }
  for (let i = 0; i < SPOKES; i++) {
    const long = Math.hypot(...ENDS[i]) * clamp(out * SPOKES - i, 0, 1), bends = Math.min(long, GRIP);
    if (long) px.push(...linePx(...on(i, 0), ...on(i, bends), SILK), ...linePx(...on(i, bends), ...on(i, long), SILK));
  }
  return px;
}

// The web between its twigs: `up` how far those have come up.
function webProp(me, at) {
  const o = { kind: 'orbweb', redraw: () => me.sleeping && 'still', owner: me, up: 0, out: 0, spun: 0, bendX: 0, bendY: 0, turn: 0, drop: 0 };
  let drawn = '', px = [];
  o.draw = now => {
    const p = at(), { s } = me, is = [o.up, o.out, o.spun, o.bendX, o.bendY, o.turn, o.drop].join();
    if (!p) return;
    if (is !== drawn) {
      const down = Math.round(TALL * (1 - o.up));
      drawn = is; px = [];
      const twig = [...STEM.map((c, r) => [c, r, r % 5 === 3 ? 'B' : 'b']), ...LEAVES].map(([c, r, k]) => [c, r - down, TWIG[k]]).filter(([, r]) => r >= 0);
      for (const side of [-1, 1]) for (const [c, r, k] of twig) px.push([side * (HALF + c), MID - 1 - r, k]);
      if (o.out) px.push(...linePx(-HALF, TOP + 1, Math.round(lerp(-HALF, HALF, Math.min(1, o.out * 4))), TOP + 1, SILK));
      px.push(...webPx(o));
    }
    blit(px, p.x - s / 2, p.y - MID * s, s, now, me.look);
  };
  props.add(o);
  return o;
}

// The ball of thread he winds it up to, round the place `at()`.
function yarnProp(me, at) {
  const o = { kind: 'yarn', owner: me, size: 0 };
  o.drawFront = now => {
    const art = YARN[Math.min(YARN.length - 1, Math.floor(o.size * YARN.length))], half = art.length >> 1, q = at();
    blit(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - half, r - half, '@' + ch]]))), q.x - me.s / 2, q.y - me.s / 2, me.s, now, me.look);
  };
  props.add(o);
  return o;
}

// Whether the web has room where he is: between the ends of what he is on, on the screen, and over nothing that is to stay free.
function roomHere(me, base, q) {
  const { s } = me, half = (HALF + 2) * s, tall = (TALL + 2) * s;
  return !q.at && base.kind !== 'text' && me.x - half >= Math.max(0, q.x1) && me.x + half <= Math.min(env.W, q.x2) && Math.min(q.y, q.room ?? Infinity) >= tall
    && !busyIn({ l: me.x - half, r: me.x + half, t: q.y - tall, b: q.y }, base);
}

// His legs, each folded in under him by its own part of `k` (0 to 1), the inner ones first.
const folds = k => rig => rig.layers.map(layer => {
  const limb = layer.limb ?? layer.of;
  if (limb?.kind !== 'leg') return layer;
  const legs = rig.layers.map(l => l.limb ?? l.of).filter(l => l?.kind === 'leg'), i = legs.indexOf(limb), half = legs.length / 2;
  const [side, nth] = i < half ? [1, half - 1 - i] : [-1, i - half], t = easeInOut(clamp(k * 3 - nth, 0, 1));
  return { limb: { ...limb, angle: lerp(limb.angle, -side * 1.5, t) } };
});

async function fold(g, from, to, ms) {
  const { me } = g;
  try { await animate(ms, g, t => { me.veil = folds(lerp(from, to, t)); }); } finally { me.veil = null; }
}

// Folded up or on his legs again.
function ball(me, on) {
  Object.assign(me.pose, { variant: on ? 'ball' : null, legs: on ? 'none' : 'stand', armL: on ? 'none' : 'side', armR: !on ? 'side' : me.napGear ? HOLDS : 'none' });
  setShape(me, 'normal', 'front');
  if (on) me.target.leg = 1;
  snapShape(me);
}

export default {
  label: 'Naps in a web',
  sleep: {
    zeds: me => (me.pose.variant === 'peek' ? false : { x: me.x + 3 * me.s, y: me.y - (me.napGear ? TALL + 2 : 13) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, { leg } = me.shapes.normal;
      standHere(me);
      setShape(me, 'normal', 'front');
      const base = me.anchor && baseOf(me.anchor), q = base?.geom();
      if (q && roomHere(me, base, q)) {
        const web = webProp(me, () => { const now = base.geom(); return now && { x: now.x1 + (me.anchor?.dx ?? me.x - now.x1), y: now.y }; });
        me.napGear = { web, next: 0, since: -Infinity };
        // Two twigs, the spokes one by one, and then round and round; he looks after the thread.
        p.armL = p.armR = 'up'; p.eyes = 'up';
        await animate(360, g, t => { web.up = easeOut(t); });
        await animate(800, g, t => { web.out = t; });
        await animate(1900, g, t => {
          const a = (web.spun = easeInOut(t)) * TURNS * 2 * Math.PI - 0.5;
          p.eyes = Math.abs(Math.cos(a)) > 0.7 ? (Math.cos(a) > 0 ? 'right' : 'left') : Math.sin(a) > 0 ? 'down' : 'up';
        });
        // Up into the middle. It gives under him and swings back.
        const high = LIES + 1 - leg;
        p.eyes = 'up';
        pulse(me, 'squash');
        await wait(160, g);
        await animate(430, g, t => { me.jump = (high * easeOut(t) + 4 * Math.sin(Math.PI * t)) * me.s; });
        p.eyes = 'center';
        await animate(900, g, t => { web.drop = 2.6 * Math.sin(t * 9.5) * (1 - t) ** 2; me.jump = (high - web.drop) * me.s; });
        web.drop = 0;
        me.jump = high * me.s;
        p.armL = 'side'; p.armR = HOLDS;
      }
      p.eyes = 'closed';
      await fold(g, 0, 1, 900);
      ball(me, true);
      me.jump = me.napGear ? LIES * me.s : 0;
      me.rotAround = 'center';
      await wait(300, g);
    },
    sleeping(me, now) {
      const gear = me.napGear, p = me.pose;
      if (!gear) return;
      const { web } = gear;
      gear.next ||= now + rand(...STIR.first);
      if (now > gear.next) { gear.since = now; gear.next = now + rand(...STIR.again); }
      // The thread stirs (to 1.4 s), he looks (from 1 s on), tugs (1.9 to 3.1 s), and the web sways after it.
      const ms = now - gear.since, stirs = ms < STIR.ms, looks = ms > 1000 && ms < 3900;
      const shakes = stirs && ms < 1400 ? Math.sin(ms / 1400 * 2 * Math.PI) : 0, pulls = ms > 1900 && ms < 3100 ? Math.sin((ms - 1900) / 1200 * Math.PI) ** 2 : 0;
      const after = stirs && ms > 2500 ? Math.sin((ms - 2500) / 430) * (1 - (ms - 2500) / (STIR.ms - 2500)) ** 2 : 0;
      Object.assign(web, { bendX: -2.4 * pulls, bendY: 1.3 * shakes - 2.2 * pulls, turn: 0.16 * after });
      p.armR = HOLDS - 0.16 * shakes + TUG * pulls;
      if (looks !== (p.variant === 'peek')) Object.assign(p, looks ? { variant: 'peek', eyes: 'right' } : { variant: 'ball', eyes: 'sleep' });
      me.jump = LIES * me.s;
      me.rot = 0.045 * Math.sin(now / 1300) + 0.09 * after;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, gear = me.napGear, { leg } = me.shapes.normal;
      me.rot = 0; me.rotAround = 'feet';
      ball(me, false);
      p.eyes = 'closed';
      if (gear) me.jump = (LIES + 1 - leg) * me.s;
      await fold(g, 1, 0, 420);
      p.eyes = 'center';
      if (!gear) return;
      const { web } = gear, from = me.jump;
      Object.assign(web, { bendX: 0, bendY: 0, turn: 0 });
      await animate(340, g, t => { me.jump = Math.sin(Math.PI * t) * 5 * me.s + from * (1 - t); web.drop = -2 * Math.sin(t * 9) * (1 - t); });
      me.jump = web.drop = 0;
      pulse(me, 'squash');
      // All of it wound up into a ball, the thread first, and the ball goes into his cloth.
      let k = 0;
      const yarn = yarnProp(me, () => { const h = handPoint(me, 'R'); return { x: lerp(h.x, me.x + 2 * me.s, k), y: lerp(h.y - 2 * me.s, me.y - 6 * me.s, k) - 3 * me.s * Math.sin(Math.PI * k) }; });
      try {
        p.armR = 'up'; p.eyes = 'up';
        await animate(950, g, t => { web.spun = 1 - easeInOut(t); yarn.size = t * 0.9; });
        await animate(420, g, t => { web.out = 1 - t; yarn.size = 0.9 + 0.1 * t; });
        await animate(300, g, t => { web.up = 1 - t * t; });
        props.delete(web);
        p.eyes = 'down';
        await animate(380, g, t => { k = easeInOut(t); yarn.size = 1 - 0.7 * t; });
      } finally { props.delete(yarn); }
      Object.assign(p, { armR: 'side', eyes: 'center' });
    },
    cutShort(me) {
      if (me.napGear) props.delete(me.napGear.web);
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, veil: null });
      if (['ball', 'peek'].includes(me.pose.variant)) me.pose.variant = null;
    },
  },
};
