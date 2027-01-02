// Hopping across the network, a data packet's way to somewhere far (Packet): its header lights up
// (sent!) and it hops there the way a packet crosses a network, node to node: onto the windows on
// the way, landing on each a moment, and where there's nothing between, onto little glowing router
// nodes that light up in the air, each blinking as it lands. A dotted route stays behind it a moment.
// Now and then it gets lost on the way: mid-hop it flickers and fades out where a little red cross
// marks the spot (packet loss), and a moment later it's sent again from where it started, all the way,
// a little quicker. Either way it arrives with a little check over it: ACK.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, clamp, lerp, chance } from '../core.js';
import { spotPoint, spotScale, fits } from '../companion.js';
import { discoverLedges, visibleOn } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawIcon } from './badge.js';
import { squish, turn, arcHeight } from './bounce.js';
import { ack, lightUp } from './packetparts.js';

const LOSS = 0.22;               // how often it gets lost on the way
const SPEED = 110;               // how fast it hops, its pixels per second (about)
const TRAIL = 900;               // ms a hop's dotted route stays behind it
const PAD = ['#E9FBFF', '#9ADCF0'];   // a router node in the air: its top and its edge

// The nodes on its way from a to b ({ x, y } where its feet go), not counting either end: on a
// window's top that's on the way, or in the air.
function nodesBetween(me, a, b) {
  const s = me.s, dist = Math.hypot(b.x - a.x, b.y - a.y), n = dist > 110 * s ? 2 : dist > 36 * s ? 1 : 0;
  const lift = clamp(dist * 0.14, 8 * s, 40 * s), top = Math.min(a.y, b.y) - 40 * s, bottom = Math.max(a.y, b.y) + 10 * s;
  const ledges = discoverLedges(), nodes = [];
  for (let i = 1; i <= n; i++) {
    const f = i / (n + 1), x = lerp(a.x, b.x, f), y = lerp(a.y, b.y, f) - lift;
    let best = null;
    for (const l of ledges) {
      const q = l.geom();
      if (!q || q.at || x < q.x1 + 7 * s || x > q.x2 - 7 * s || q.y < top || q.y > bottom || !fits(me, l) || !visibleOn(l, x, q.y, s)) continue;
      if (!best || Math.abs(q.y - y) < Math.abs(best.q.y - y)) best = { l, q };
    }
    nodes.push(best ? { at: () => { const q = best.l.geom(); return q && { x: q.x1 + (x - best.q.x1), y: q.y }; } }
      : { air: true, at: () => ({ x, y }) });
  }
  return nodes;
}

// Its route drawn behind it: each hop's dotted arc for a while after it, and the router nodes in the
// air, glowing while it's on its way and blinking as it lands on one.
function routeProp(me, nodes) {
  const prop = { kind: 'route', owner: me, hops: [], blinks: new Map(), lost: null, draw(now) {
    const ctx = env.ctx, s = me.s, q = Math.max(1, Math.round(s * 0.6)), base = ctx.globalAlpha, ink = me.look.color('@O', 0, 0, now);
    for (const h of prop.hops) {
      const age = now - h.t1;
      if (age > TRAIL) continue;
      ctx.globalAlpha = base * (age < 0 ? 1 : 1 - age / TRAIL) * 0.8;
      ctx.fillStyle = ink;
      const upto = age < 0 ? clamp((now - h.t0) / (h.t1 - h.t0), 0, 1) : h.upto ?? 1;
      for (let v = 0; v <= upto; v += (2.5 * s) / Math.max(1, h.len)) {
        const p = h.at(v);
        ctx.fillRect(Math.round(p.x - q / 2), Math.round(p.y - 3 * s - q / 2), q, q);
      }
    }
    ctx.globalAlpha = base;
    for (const n of nodes) {
      if (!n.air || !prop.on) continue;
      const { x, y } = n.at(), blink = Math.max(0, 1 - (now - (prop.blinks.get(n) ?? -Infinity)) / 300);
      ctx.fillStyle = blink > 0 ? '#FFFFFF' : PAD[0];
      ctx.fillRect(Math.round(x - 4 * s), Math.round(y), 8 * s, s);
      ctx.fillStyle = PAD[1];
      ctx.fillRect(Math.round(x - 3 * s), Math.round(y + s), 6 * s, s);
      ctx.fillStyle = blink > 0.5 ? '#FFFFFF' : ink;
      ctx.fillRect(Math.round(x - s / 2), Math.round(y + s), s, s);
    }
    if (prop.lost) drawIcon(ctx, 'cross', prop.lost.x - 2.5 * s, prop.lost.y - 2.5 * s, s, '#E5484D');
  } };
  props.add(prop);
  return prop;
}

// A ring going out from where it lands.
function ripple(me, x, y) {
  const s = me.s, ink = me.look.color('@O', 0, 0, clockNow());
  for (let i = 0; i < 10; i++) {
    const a = Math.PI + (i / 9) * Math.PI;
    fx.emit({ kind: 'square', x: x + Math.cos(a) * 3 * s, y: y + Math.sin(a) * s, vx: Math.cos(a) * 12 * s, vy: Math.sin(a) * 4 * s,
      life: 280, size: 0.45, color: i % 2 ? ink : '#FFFFFF', shrink: true, fade: 0.9 });
  }
}

// One hop from where it is to `to()` (read live), in an arc; `lose`: it fades out halfway instead
// (false then). `toScale` its size at the end.
async function hop(g, route, to, { quick = 1, lose = false, toScale = g.me.s } = {}) {
  const me = g.me, s0 = me.s, a = { x: me.x, y: me.y };
  let b = to();
  if (!b) return false;
  const dist = Math.hypot(b.x - a.x, b.y - a.y), h = arcHeight(b.y - a.y, clamp(dist * 0.22, 5 * s0, 16 * s0));
  const ms = clamp(dist / (SPEED * s0) * 1000, 300, 760) / quick;
  turn(me, Math.sign(b.x - a.x) || me.face || 1);
  squish(me, 1);
  await wait(60 / quick, g);
  const at = v => ({ x: lerp(a.x, b.x, v), y: lerp(a.y, b.y, v) - 4 * h * v * (1 - v) });
  const t0 = clockNow(), trace = { t0, t1: t0 + ms, len: dist, at };
  route.hops.push(trace);
  for (;;) {
    await tick(g);
    const t = Math.min(1, (clockNow() - t0) / ms);
    b = to() || b;
    const p = at(t);
    me.x = p.x; me.y = lerp(a.y, b.y, t); me.jump = me.y - p.y;
    squish(me, t < 0.7 ? -1 : 0);
    me.s = Math.round(lerp(s0, toScale, clamp((t - 0.4) / 0.3, 0, 1)));
    if (lose && t > 0.35) {
      // Lost: it flickers and fades out, and its route breaks off there.
      const k = (t - 0.35) / 0.3;
      me.alpha = Math.max(0, 1 - k) * (Math.floor(clockNow() / 60) % 2 ? 0.35 : 1);
      if (k >= 1) {
        trace.t1 = clockNow(); trace.upto = t;
        route.lost = { x: p.x, y: p.y - 5 * s0 };
        fx.burst(p.x, p.y - 4 * s0, s0, ['#FFFFFF', me.look.color('@O', 0, 0, clockNow())], 6, 5, 0, 260);
        me.jump = 0;
        return false;
      }
    }
    if (t >= 1) break;
  }
  me.jump = 0;
  me.x = b.x; me.y = b.y;
  squish(me, 1);
  ripple(me, b.x, b.y);
  await wait(70 / quick, g);
  squish(me, 0);
  return true;
}

// Its trip, node to node; `lost`: it gets lost on the way and is sent again. (The gallery shows
// one of each.)
export async function hopAcross(spot, g, from, { lost = chance(LOSS) } = {}) {
  const me = g.me, p = me.pose;
  let end = spotPoint(me, spot);
  if (!end) return;
  // Where it started, to be sent again from (on what it stood on, wherever that is by then).
  const q0 = from?.geom?.(), dx0 = q0 ? me.x - q0.x1 : 0, x0 = me.x, y0 = me.y, s0 = me.s;
  const start = () => { const q = from?.geom?.(); return q ? { x: q.x1 + dx0, y: q.y } : { x: x0, y: y0 }; };
  const nodes = nodesBetween(me, start(), end), s1 = spotScale(me, spot);
  const route = routeProp(me, nodes);
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const quick = attempt ? 1.3 : 1, lose = lost && !attempt ? Math.floor(Math.random() * (nodes.length + 1)) : -1;
      // Sent: its header lights up, and off it goes.
      route.on = true;
      lightUp(me, 180);
      squish(me, 1);
      await wait(160, g);
      let arrived = true;
      for (let i = 0; i <= nodes.length; i++) {
        const last = i === nodes.length, to = last ? () => spotPoint(me, spot) : nodes[i].at;
        if (!await hop(g, route, to, { quick, lose: i === lose, toScale: last ? s1 : s0 })) { arrived = false; break; }
        if (!last) { route.blinks.set(nodes[i], clockNow()); await wait(110 / quick, g); }
      }
      if (arrived) break;
      // Lost. A moment, and it's sent again from where it started.
      await wait(650, g);
      route.lost = null;
      const back = start();
      Object.assign(me, { x: back.x, y: back.y, s: s0 });
      turn(me, 0);
      p.eyes = 'wide';
      await animate(320, g, t => { me.alpha = t * (Math.floor(clockNow() / 60) % 2 ? 0.5 : 1); });
      me.alpha = 1;
      p.eyes = 'center';
    }
    end = spotPoint(me, spot) || end;
    Object.assign(me, { x: end.x, y: end.y, s: s1, alpha: 1 });
    route.on = false;
    turn(me, 0);
    ack(me);
    await wait(260, g);
  } finally {
    // (The route fades on by itself: a moment more, then it goes.)
    route.on = false;
    const t1 = clockNow();
    route.hops = route.hops.filter(h => h.t1 > t1 - TRAIL);
    fadeOut(route);
    me.alpha = 1; me.jump = 0;
    squish(me, 0);
  }
}

// The route goes once its dotted arcs have faded (or with its owner's next run).
function fadeOut(route) {
  const draw = route.draw, until = clockNow() + TRAIL;
  route.draw = now => { if (now > until) { props.delete(route); return; } draw(now); };
}

export default {
  label: 'Network hops',
  size: 'big',
  travel: (spot, g, from) => hopAcross(spot, g, from),
};
