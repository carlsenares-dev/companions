// The weather frog: its little ladder pops up under it, it climbs up rung by rung, and tells you what
// the weather's going to be. "Sunny!" And now and then it even is: out comes a little sun, and on go
// its sunglasses. Just as often a cloud turns up over it and it rains (which it likes better anyway).
// Now and then it's both at once, and there's a rainbow.
//
// In the snow it's right for once, whenever it is asked: "Snow!", a flake lands on its nose, "Told you!", and with a leap down into it.
//
// forecast() is the show itself, with what it says and what comes ('sun', 'rain', 'both'), for the gallery.

import { clockNow } from '../clock.js';
import { wait, animate, rand, pick, chance, clamp, easeOut } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { standHere, lookAround } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { cloud } from './cloud.js';
import { rainbowProp } from './rainbowarch.js';
import { plainLook } from './ownlook.js';
import { fitted } from './anybody.js';
import { cellPoint } from './heads.js';
import { flakeFalls, isSnowy, onHead, pinned, snowOn, snowUnder } from './insnow.js';
import { settleDown, shake, snowBurst } from './snowdive.js';

const AGAIN = 60000;                 // a forecast at most once in this long (ms)
const RUNGS = 3, RUNG = 4;           // its ladder: how many rungs, and how far apart (its pixels)
const HIGH = RUNGS * RUNG;           // how high it sits on top
const WOOD = { W: '#C98B4E', w: '#9A6433', L: '#E3AC6D' };
const NOSE = [6, 4];                 // where a flake lands on its face, a square of its drawing
const FLAKE = [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]].map(([c, r]) => [c, r, '#FFFFFF']);
const RAIN_CLOUD = ['#F4F7FB', '#DCE3EE', '#C3CDDD', '#A9B5C9'];
const DROPS = ['#BFE2FA', '#E3F3FF', '#FFFFFF'];
const LADDER = sprite([...Array(RUNGS)].flatMap(() => ['LWWWWWw', 'L.....w', 'L.....w', 'L.....w']).join('\n'), WOOD, -3, -HIGH);

// The ladder under it, `out` (0..1) of it up out of the ground.
function ladderProp(me) {
  const ladder = { kind: 'ladder', owner: me, x: me.x, y: me.y, s: me.s, out: 0 };
  ladder.draw = now => {
    const down = Math.round(HIGH * (1 - ladder.out));
    blit(LADDER.map(([c, r, t]) => [c, r + down, t]).filter(([, r]) => r < 0), Math.round(ladder.x - ladder.s / 2), ladder.y, ladder.s, now, null);
  };
  props.add(ladder);
  return ladder;
}

// A little sun at (x, y): a round face of light in a ring of rays that turn step by step. out: 0..1.
function sunProp(me, x, y) {
  const sun = { kind: 'sun', owner: me, x, y, out: 0, alpha: 1 };
  sun.draw = now => {
    const s = me.s, r = 4.4 * sun.out, step = Math.floor(now / 260) % 2, px = [];
    if (r < 0.6) return;
    for (let c = -5; c <= 4; c++) for (let k = -5; k <= 4; k++) {
      const d = Math.hypot(c + 0.5, k + 0.5);
      if (d <= r) px.push([c, k, d > r - 1.2 ? '#FFB92E' : c + k < -3 ? '#FFF3B0' : '#FFD83F']);
    }
    if (sun.out > 0.9) {
      for (let i = 0; i < 8; i++) {
        const a = (i + step / 2) * Math.PI / 4;
        for (const far of [6.4, 7.4]) px.push([Math.round(Math.cos(a) * far - 0.5), Math.round(Math.sin(a) * far - 0.5), far < 7 ? '#FFB92E' : '#FFD83F']);
      }
    }
    blit(px, Math.round(sun.x), Math.round(sun.y), s, now, null);
  };
  props.add(sun);
  return sun;
}

// Rain pattering on its head.
function patter(me) {
  if (!me.bbox || Math.random() > 0.35) return;
  const s = me.s;
  fx.emit({ kind: 'square', x: me.x + rand(-1, 1) * fitted(5.3, me.shape.bw, 13, 14) * s, y: me.bbox.t + rand(0, 2) * s, vx: rand(-7, 7) * s, vy: -rand(5, 10) * s, g: 70 * s, life: 280, size: rand(0.35, 0.55), color: pick(DROPS), fade: 1 });
}

// Near the top of the screen it climbs fewer rungs, so the weather still fits in over its head; a small one, too.
const rungsFor = (me, { bh } = me.shapes.normal) => clamp(Math.floor((me.y / me.s - bh - 15) / RUNG), 1, Math.max(1, Math.round(fitted(RUNGS, bh, 11, 100))));

// Up the ladder, rung by rung, as it comes up out of the ground.
async function climbs(g, ladder, rungs) {
  const { me } = g;
  me.pose.eyes = 'up';
  for (let k = 1; k <= rungs; k++) {
    pulse(me, 'squash');
    await wait(90, g);
    await animate(190, g, t => {
      ladder.out = (k - 1 + easeOut(t)) / RUNGS;
      me.jump = ((k - 1 + t) * RUNG + 2 * Math.sin(Math.PI * t)) * me.s;
    });
    me.jump = k * RUNG * me.s;
  }
  pulse(me, 'squash');
  me.pose.eyes = 'center';
  await wait(350, g);
}
// And down it hops, and the ladder goes.
async function hopsDown(g, ladder, rungs) {
  const { me } = g;
  pulse(me, 'squash');
  await wait(110, g);
  await animate(420, g, t => { me.jump = (rungs * RUNG * (1 - t) + 20 * t * (1 - t)) * me.s; ladder.out = rungs / RUNGS * (1 - t); });
  me.jump = 0;
}

export async function forecast(g, said, comes) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor) return;
  plainLook(me);
  const ladder = ladderProp(me), ground = me.y, { bw, bh } = me.shapes.normal;
  const rungs = rungsFor(me), up = rungs * RUNG;
  const top = ground - (up + bh) * s, high = Math.max(top - 7 * s, 8 * s);
  let sun = null, rain = null, bow = null;
  try {
    await climbs(g, ladder, rungs);
    // The forecast.
    p.variant = 'beam';
    if (said === 'sun') await say(g, 'Sunny!', 1100); else await say(g, 'Rain!', 1100);
    p.variant = null;
    p.eyes = 'up';
    await wait(300, g);
    // And what really comes.
    if (comes !== 'rain') {
      sun = sunProp(me, me.x + Math.max(10, bw / 2 + 3.5) * s, high - (comes === 'both' ? 3 : 0) * s);
      animate(600, g, t => { sun.out = easeOut(t); }).catch(() => {});
    }
    if (comes !== 'sun') {
      rain = cloud(me, { x: me.x - (comes === 'both' ? 5 : 0) * s, y: high, w: Math.round(fitted(18, bw, 13, 14)), h: 7, colors: RAIN_CLOUD, grow: 0, ground: () => ground });
      animate(600, g, t => { rain.grow = easeOut(t); }).then(() => animate(300, g, t => { rain.rain = t; })).catch(() => {});
    }
    await wait(900, g);
    const wet = async ms => animate(ms, g, () => patter(me));
    if (comes === 'both') {
      p.eyes = 'wide';
      await wet(500);
      const y = ground - up * s, half = Math.round(Math.max(17, bw / 2 + 9)) * s;
      bow = rainbowProp(me, { x: me.x - half, y: ground }, { x: me.x + half, y: ground }, Math.min(y - (bh + 4) * s, high + 1 * s), s);
      Object.assign(p, { variant: 'beam', eyes: 'closed' });
      await animate(1000, g, t => { bow.shown = t; patter(me); });
      for (let k = 0; k < 3; k++) { fx.heart(me.x + (k - 1) * 5 * s, top - 3 * s, s); await wet(420); }
      await wet(500);
    } else if (comes === said) {
      // It was right!
      Object.assign(p, { variant: 'beam', eyes: 'closed' });
      if (sun) p.glasses = true;
      fx.star(me.x + 7 * s, top, 500);
      await say(g, 'Told you!', 1000);
      await (rain ? wet(1300) : wait(1300, g));
    } else {
      // Or not.
      p.variant = 'hum';
      await (rain ? wet(900) : wait(900, g));
      p.eyes = 'center';
      await say(g, 'Oops.', 900);
      Object.assign(p, { variant: 'beam', eyes: 'closed' });
      if (sun) p.glasses = true;
      for (let k = 0; k < 2; k++) {
        await animate(300, g, t => { me.jump = (up + 2.5 * Math.sin(Math.PI * t)) * s; if (rain) patter(me); });
        pulse(me, 'squash');
        await wait(80, g);
      }
      await (rain ? wet(700) : wait(700, g));
    }
    // That's the weather. It all clears up, and down it hops.
    Object.assign(p, { variant: null, glasses: false, eyes: 'center' });
    await animate(500, g, t => {
      if (sun) sun.out = 1 - t;
      if (rain) { rain.rain = 0; rain.grow = 1 - t; }
      if (bow) bow.gone = t;
    });
    for (const o of [sun, rain, bow]) props.delete(o);
    await hopsDown(g, ladder, rungs);
    pulse(me, 'squash');
    await wait(250, g);
  } finally {
    for (const o of [ladder, sun, rain, bow]) props.delete(o);
    Object.assign(p, { variant: null, glasses: false, eyes: 'center' });
    me.jump = 0;
  }
}

export default {
  label: 'Tells weather',
  snowSize: 'big',
  size: 'big',
  async idle(g) {
    const me = g.me;
    if (me.idle && (isSnowy(me) || clockNow() - (me.forecastAt ?? -Infinity) < AGAIN)) return lookAround(g);
    me.forecastAt = clockNow();
    const said = chance(0.5) ? 'sun' : 'rain', other = said === 'sun' ? 'rain' : 'sun';
    await forecast(g, said, chance(0.2) ? 'both' : chance(0.5) ? said : other);
  },
  async snow(g) {
    const { me } = g, { s, pose: p } = me, snow = snowUnder(g);
    if (!snow) return false;
    plainLook(me);
    const ladder = pinned(ladderProp(me), snow.at(me.x)), heap = snow.heap(me.x), rungs = rungsFor(me), nose = () => cellPoint(me, NOSE);
    let on = null;
    try {
      await climbs(g, ladder, rungs);
      p.variant = 'beam';
      await say(g, 'Snow!', 900);
      p.variant = null;
      p.eyes = 'up';
      await flakeFalls(g, nose, { ms: 1300, high: 20 });
      on = snowOn(me, () => { const { x, y } = nose(); return [[FLAKE, x - s / 2, y - s / 2]]; });
      p.eyes = 'wide';
      await wait(450, g);
      Object.assign(p, { variant: 'beam', eyes: 'closed' });
      fx.star(me.x + 7 * s, me.bbox?.t ?? me.y - 20 * s, 500);
      if (heap) animate(700, g, t => { heap.w = 21 * easeOut(t); }).catch(() => {});
      await say(g, 'Told you!', 1000);
      // And down into it. Poff!
      props.delete(on);
      Object.assign(p, { variant: 'gape', eyes: 'wide' });
      await hopsDown(g, ladder, rungs);
      const half = me.shape.bw / 2 * s, units = snow.dig(me.x - half, me.x + half, { to: 1.2, most: 3 });
      snow.fling(units, me.x, { n: 16, far: [7, 16], high: [5, 13] });
      if (heap) { snowBurst(me.x, me.y - 3 * s, s, 14, 1); animate(300, g, t => { heap.w = 21 - 6 * t; }).catch(() => {}); }
      on = snowOn(me, () => [onHead(me, 6, 3)]);
      pulse(me, 'squash');
      Object.assign(p, { variant: 'beam', eyes: 'center' });
      await wait(850, g);
      p.variant = null;
      props.delete(on);
      snowBurst(me.x, me.bbox?.t ?? me.y - 11 * s, s, 9, 0.8);
      if (heap) animate(380, g, t => { heap.w = 15 * (1 - t); }).catch(() => {});
      await shake(g, 400);
    } finally {
      for (const o of [ladder, heap, on]) if (o) props.delete(o);
      Object.assign(p, { variant: null, eyes: 'center' });
      settleDown(me);
    }
    setShape(me, 'normal', 'front');
  },
};
