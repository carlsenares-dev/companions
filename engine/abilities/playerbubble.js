// Down in a soap bubble, by mistake (the player skins). It treats itself to a drink through a straw,
// from a jar of what turns out to be soap water. Hic: a tiny bubble comes out. It looks at that. Hic: a
// bigger one. It looks at the jar. The third one is so big that it's sitting in it, and off it goes
// over the edge, down, and with every hiccup the bubble jumps. Just above the ground it holds both
// hands over its mouth, so close... Hic. Pop. It sits there. A last tiny bubble.
//
// It comes now and then instead of building its way out and hopping off (playersave.js, which it also
// leaves everything to where there's no room for a bubble, or when it's dropped).

import { clockNow } from '../clock.js';
import { env, animate, clamp, lerp, rand, pick, easeOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse, handPoint } from '../companion.js';
import { baseOf } from '../travel.js';
import { visibleOn } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import save from './playersave.js';
import { lookUp } from './playerfirework.js';

const DROP = [34, 150];          // how far down it goes, at least and at most (its pixels)
const OUT = 46, FAR = 90;        // to the lane it comes down in, and from there to the spot, at most
const R = 11.5;                  // the bubble's radius, and its room beside the edge:
const BESIDE = R + 1.5;
const SKY = 27;                  // the sky it needs above where it starts
const HAND = 7;                  // it pops this high above the ground
const MIDDLE = 8, MOUTH = 9.5;   // how high its middle and its mouth are above its feet
const HICCUPS = [0.27, 0.52];    // on the way down, as parts of it; from HOLDS on it holds its mouth
const HOLDS = 0.72, SHUT = 3.95; // (radians: an arm across in front of its mouth)
const GLASS = '#7FA9B5', SOAP = ['#FFFFFF', '#E3F7FF', '#BDE9F7'], SHEEN = ['#FF9AD5', '#FFD66B', '#7FE3BE', '#86C5FF', '#C39BFF'];

const smooth = t => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

// Where the bubble comes down: { lane: beside its own surface (screen), dir: the side of it that's on },
// or null where there's no room for one.
export function bubbleSpot(me, spot, from) {
  const s = me.s, own = from?.geom?.(), target = baseOf(spot), end = target?.geom?.() && spotPoint(me, spot);
  if (!own || !end || Math.abs(own.y - me.y) > 3 * s || me.y < SKY * s) return null;
  const drop = (end.y - me.y) / s;
  if (drop < DROP[0] || drop > DROP[1] || !visibleOn(target, end.x, end.y, s)) return null;
  const lanes = [-1, 1].map(dir => ({ dir, lane: (dir < 0 ? own.x1 : own.x2) + dir * BESIDE * s }))
    .filter(({ lane }) => lane > R * s && lane < env.W - R * s && Math.abs(lane - me.x) < OUT * s && Math.abs(end.x - lane) < FAR * s);
  const way = q => Math.abs(q.lane - me.x) + Math.abs(end.x - q.lane);
  return lanes.sort((a, b) => way(a) - way(b))[0] || null;
}

// ---------- soap ----------
// A bubble round (x, y) on screen, rx and ry of its pixels wide and high: a thin skin the colors run
// round in, with light on it at the upper left and a little at the lower right.
function film(x, y, rx, ry, s, now) {
  const ctx = env.ctx, a0 = ctx.globalAlpha, nx = Math.ceil(rx) + 1, ny = Math.ceil(ry) + 1, small = rx < 4;
  for (let r = -ny; r < ny; r++) for (let c = -nx; c < nx; c++) {
    const u = c + 0.5, v = r + 0.5, a = Math.atan2(v / ry, u / rx), d = Math.hypot(u / rx, v / ry) * (rx + ry) / 2, edge = (rx + ry) / 2 + (small ? 0 : 0.3 * Math.sin(3 * a + now / 150));
    if (d > edge + 0.4) continue;
    const rim = d > edge - 0.75, inner = !rim && !small && d > edge - 1.9, light = (a < -1.75 && a > -2.75) || (!small && a > 0.6 && a < 0.95);
    const hue = Math.round(190 + 130 * Math.sin(a * 1.5 + now / 420) + v * 3);
    ctx.globalAlpha = a0 * (rim ? (light ? 1 : 0.85) : inner ? (light ? 0.75 : 0.22) : 0.1);
    ctx.fillStyle = inner && light ? '#FFFFFF' : light && rim ? '#CFEAF8' : rim ? `hsl(${hue} 75% 70%)` : inner ? `hsl(${hue} 85% 82%)` : '#F2FBFF';
    ctx.fillRect(Math.round(x + c * s), Math.round(y + r * s), s, s);
  }
  ctx.globalAlpha = a0;
}
function burst(x, y, s, r, n) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, v = rand(9, 17) * s;
    fx.emit({ kind: 'square', x: x + Math.cos(a) * r * s, y: y + Math.sin(a) * r * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 42 * s, life: rand(260, 480), size: rand(0.6, 1.1), color: k % 3 ? pick(SOAP) : pick(SHEEN), fade: 0.9 });
  }
}
// A small one that comes out of its mouth to one side, rises, and pops by itself.
function littleBubble(me, r, side, life = 900) {
  const s = me.s, t0 = clockNow(), x = me.x + side * 2 * s, y = me.y - me.jump - MOUTH * s;
  const little = { kind: 'soapbubble', owner: null, drawFront(now) {
    const t = (now - t0) / life, k = easeOut(clamp(t * 1.6, 0, 1)), px = x + side * (7 + r) * k * s + Math.sin(now / 170) * s * t, py = y - (3 * k + 13 * t * t) * s;
    if (t >= 1) { burst(px, py, s, r * 0.7, 4 + Math.round(r)); props.delete(little); return; }
    const size = r * clamp(t * 6, 0.4, 1);
    film(px, py, size, size, s, now);
  } };
  props.add(little, me);
}

// The jar: wide and straight, open at the top, with foam standing on the water, a bubble painted on
// it and a striped straw up to its mouth. left: how much is in it.
function jarProp(me, side) {
  const jar = { kind: 'soapjar', owner: me, size: 1, left: 1, drawFront(now) {
    const h = handPoint(me, side > 0 ? 'R' : 'L'), s = me.s, u = s * jar.size, ctx = env.ctx;
    const box = (c, r, w, k, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(h.x + (side > 0 ? c : -c - w) * u), Math.round(h.y + r * u), Math.ceil(w * u), Math.ceil(k * u)); };
    const deep = Math.round(5 * jar.left), foam = Math.floor(now / 220) % 2;
    box(-3, -1, 7, 5, 'rgba(214,240,246,0.55)');
    if (deep > 0) box(-3, 4 - deep, 7, deep, '#7CCBE2');
    for (let k = 0; k < 7; k++) box(0, 2 - k, 1, 1, k % 2 ? '#F4F0E6' : '#EF6F6C');
    box(-1, -5, 2, 1, '#EF6F6C');
    box(-3, 3 - deep, 7, 1, '#FFFFFF'); box(-2 + foam, 2 - deep, 2, 1, '#FFFFFF'); box(2 - foam, 2 - deep, 2, 1, '#E3F7FF');
    box(-4, -1, 1, 5, GLASS); box(4, -1, 1, 5, GLASS); box(-4, 4, 9, 1, GLASS); box(-5, -2, 2, 1, GLASS); box(4, -2, 2, 1, GLASS);
    box(-3, 0, 1, 3, 'rgba(255,255,255,0.75)');
    for (const [c, r, color] of [[1, 0, '#F3A6D3'], [2, 0, '#FFF1B8'], [0, 1, '#C9B3F5'], [3, 1, '#A6EBCF'], [1, 2, '#FFFFFF'], [2, 2, '#F3A6D3']]) box(c, r, 1, 1, color);   // (a ring of soap painted on it)
  } };
  props.add(jar);
  return jar;
}

// ---------- the trip ----------
// plan: bubbleSpot()'s, for whoever has asked already.
export async function floatDown(spot, g, from, plan = bubbleSpot(g.me, spot, from)) {
  if (!plan) return save.travel(spot, g, from);
  const me = g.me, p = me.pose, s = me.s, { dir } = plan, arm = dir > 0 ? 'armR' : 'armL', toward = dir > 0 ? 'right' : 'left';
  const dx = me.x - from.geom().x1, aside = dir > 0 ? plan.lane - from.geom().x2 : plan.lane - from.geom().x1;
  let end = spotPoint(me, spot), lane = plan.lane, jar = null, big = null;
  // It stays with its window as long as that's there. (Gone? Then the big one comes at once.)
  const stand = () => { const q = from.geom(); if (q) { me.x = q.x1 + dx; me.y = q.y; lane = (dir > 0 ? q.x2 : q.x1) + aside; } return !!q; };
  const play = (ms, fn = () => {}) => animate(ms, g, t => { if (stand()) fn(t); });
  // Hic: it's thrown up a little, arms and all.
  const hic = async (r, high, ms) => {
    littleBubble(me, r, dir, 760 + r * 60);
    pulse(me, 'stretch');
    const rest = p[arm], other = arm === 'armR' ? 'armL' : 'armR';
    p.eyes = 'wide';
    await play(ms, t => { me.jump = 4 * high * s * t * (1 - t); p[other] = 0.1 + 1.5 * Math.sin(Math.PI * t); p[arm] = rest + 0.35 * Math.sin(Math.PI * t); });
    me.jump = 0; p[other] = 'side'; p.eyes = toward;
  };
  try {
    setShape(me, 'normal', 'front');
    const parts = [
      // A drink. Ahh.
      () => { jar = jarProp(me, dir); jar.size = 0.4; p.armsFront = true; p.eyes = toward; return play(230, t => { jar.size = 0.4 + 0.6 * easeOut(t); p[arm] = lerp(0.9, -1, easeOut(t)); }); },
      () => { p.eyes = 'closed'; return play(620, t => { jar.left = 1 - 0.7 * t; me.bob = Math.sin(t * Math.PI * 6) * 0.3 * s; }); },
      () => { me.bob = 0; p.eyes = 'center'; return play(280, t => { p[arm] = lerp(-1, 0.75, smooth(t)); }); },
      // Hic. What was that? Hic. It looks at the jar.
      () => hic(1.7, 2.5, 210), () => play(330),
      () => hic(3.4, 4.5, 260), () => play(300, t => { p[arm] = lerp(0.75, 1.25, smooth(t * 2)); }),
      // Oh no. The next one takes a run-up.
      () => { setShape(me, 'squash'); p.eyes = 'closed'; return play(300, t => { me.x += Math.sin(t * 50) * 0.5 * s; p.armL = p.armR = lerp(0.75, 0.25, t); }); },
    ];
    for (const part of parts) { await part(); if (!from.geom()) break; }
    const start = { x: from.geom() ? from.geom().x1 + dx : me.x, y: me.y };
    if (jar) props.delete(jar);
    setShape(me, 'normal'); pulse(me, 'stretch');
    Object.assign(p, { armsFront: false, legs: 'spread', eyes: 'wide' });
    Object.assign(me, { rotAround: 'center', jump: 0, bob: 0 });

    // HIC. It's in it. Up a little, over the edge, and down, with a jump at every hiccup.
    big = { kind: 'soapbubble', owner: me, x: 0, y: 0, r: 2, flat: 0, drawFront(now) { film(big.x, big.y, big.r * (1 + big.flat), big.r * (1 - big.flat), me.s, now); } };
    const scale = spotScale(me, spot), live = () => (end = spotPoint(me, spot) || end);
    const length = Math.abs(lane - start.x) + Math.abs(end.x - lane) * 0.5 + (end.y - start.y), ms = clamp(1500 + length / s * 9, 1900, 2800);
    const t0 = clockNow(), jolts = [{ at: 0, x: 0, y: 3.5 }, ...HICCUPS.map((k, n) => ({ at: k * ms, x: n % 2 ? 4 : -4, y: 9 }))];
    let heard = 1;
    const inside = (cx, cy, t) => {                          // it drifts about in there, always a bit behind
      const el = clockNow() - t0; let jx = 0, jy = 0, flat = 0.035 * Math.sin(el / 210), knock = 0;
      jolts.forEach((j, n) => {
        const q = (el - j.at) / 520;
        if (q < 0) return;
        if (n >= heard) { heard = n + 1; littleBubble(me, 1.6, n % 2 ? 1 : -1, 700); p.eyes = 'wide'; }
        const k = Math.exp(-2.6 * q);
        jy += j.y * Math.sin(Math.min(1, q) * Math.PI); jx += j.x * Math.sin(Math.min(1, q) * Math.PI); flat += 0.2 * k * Math.sin(q * 13); knock = Math.max(knock, q < 1 ? Math.sin(q * Math.PI) : 0);
      });
      const u = me.s;
      Object.assign(big, { x: cx + jx * u, y: cy - jy * u, flat, r: R * Math.min(1, easeOut(clamp(el / 260, 0.2, 1)) + 0.09 * Math.sin(clamp(el / 420, 0, 1) * Math.PI)) });
      me.x = big.x + Math.sin(el / 340) * 0.8 * u; me.y = big.y + (MIDDLE + Math.sin(el / 270) * 0.7 - 1.6 * knock * (t < 1)) * u;
      me.rot = (0.16 * Math.sin(el / 380) + 0.1 * jx) * (1 - smooth((t - HOLDS) / 0.12));
      return knock;
    };
    props.add(big);
    await animate(ms, g, t => {
      const e = live(), high = MIDDLE * s, y1 = e.y - (HAND + MIDDLE) * scale;
      me.s = Math.round(lerp(s, scale, clamp((t - 0.5) / 0.3, 0, 1)));
      const x = lerp(start.x, lane, smooth(t / 0.42)) + (e.x - lane) * smooth((t - 0.4) / 0.56);
      const y = lerp(start.y - high, y1, smooth((t - 0.14) / 0.86)) - 4 * s * Math.sin(Math.PI * clamp(t / 0.5, 0, 1));
      const knock = inside(x, y, t), k = smooth((t - HOLDS) / 0.09), el = clockNow() - t0;
      if (t < HOLDS) {
        p.armL = 1.35 + 0.3 * Math.sin(el / 190) + 1.1 * knock; p.armR = 1.35 - 0.3 * Math.sin(el / 190) + 1.1 * knock;
        if (knock < 0.2 && el > 500) p.eyes = 'down';
      } else {
        // So close. It holds its mouth shut.
        p.armsFront = true; p.eyes = 'closed'; p.legs = 'stand';
        p.armL = p.armR = lerp(1.5, SHUT, k);
        me.x += Math.sin(el / 13) * 0.35 * me.s * k;
      }
    });
    lookUp(me, 500);
    // Hic.
    props.delete(big);
    burst(big.x, big.y, me.s, R, 22);
    fx.star(big.x - R * 0.7 * me.s, big.y - R * 0.7 * me.s, 380);
    Object.assign(me, { rot: 0, rotAround: 'feet' });
    Object.assign(p, { armsFront: false, armL: 2.2, armR: 2.2, eyes: 'wide', legs: 'spread' });
    const x1 = me.x, y1 = me.y;
    await animate(170, g, t => { const e = live(); me.x = lerp(x1, e.x, t); me.y = lerp(y1, e.y, t * t); });
    // It sits there. And then, quite small:
    setShape(me, 'squash');
    Object.assign(p, { armL: 0.6, armR: 0.6, eyes: 'center' });
    fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 6, 6, 0, 300);
    const sit = (time, fn = () => {}) => animate(time, g, t => { const e = live(); me.x = e.x; me.y = e.y; fn(t); });
    await sit(430);
    littleBubble(me, 1.6, dir, 900);
    p.eyes = toward;
    await sit(190, t => { me.jump = 4 * 2 * me.s * t * (1 - t); });
    me.jump = 0;
    await sit(330);
  } finally {
    if (jar) props.delete(jar);
    if (big) props.delete(big);
    Object.assign(me, { rot: 0, bob: 0, jump: 0, rotAround: 'feet' });
    Object.assign(p, { armL: 'side', armR: 'side', armsFront: false, legs: 'stand', eyes: 'center' });
    setShape(me, 'normal', 'front');
  }
}

export default {
  label: 'Soap bubble',
  size: 'medium',
  down: true,
  needs: { down: DROP[0] + 2, sky: SKY },
  often: 2.5,
  travel: (spot, g, from) => floatDown(spot, g, from),
};
