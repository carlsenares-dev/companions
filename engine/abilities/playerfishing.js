// Fishing (the player skins): the quietest thing they do. Near the end of an edge it sits down there, its legs over it, and lets its line
// hang down beside it, where there is no water at all. The float doesn't mind and lies still on nothing. Anywhere else it hops up, puts one
// of its cushions under itself, and there is a puddle beside it, just wide enough.
//
// Then nothing happens, for a good while. That is what it came for. Once the float goes down, and up comes what there is to be caught on a
// screen: a red badge with a 1 on it. It looks at it. It's a 2. It's a 3. So it shuts its eyes and lets it down again, where it was. The
// float dips once more; it has seen that, and goes on resting.
//
// The rod and the hook are those of its fights (playerrod.js), held still for once. All of it is drawn from where it sits, in every frame,
// so it goes along with its window. When there's no room for it any more (the window gets narrower, something comes to lie where the line
// hangs, somebody is put there) it's over at once. Whoever only comes past doesn't matter, and nobody picks that place for their own.

import { clockNow } from '../clock.js';
import { env, animate, wait, lerp, clamp, easeInOut, easeOut, stoppable, isCurrent, Cancelled } from '../core.js';
import { handPoint, heightOf, setShape } from '../companion.js';
import { leftFree } from '../apart.js';
import { standHere, lookAround } from '../acts.js';
import { baseOf, stopHere, travelTo } from '../travel.js';
import { FLOOR, busyIn, ceiling, occludersIn, openAir, restsOnFloor, visibleOn, zOfLedge } from '../world.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { glyph } from '../pixelfont.js';
import * as fx from '../particles.js';
import { RED } from './cornerbadge.js';
import { endsOf, nowhereToPut, roomierSide } from './endsof.js';
import { HIGH, drawBlock } from './playerblocks.js';
import { drawHook, drawRod } from './playerrod.js';
import { STEEL, hanging, thread, threadOf } from './playersewing.js';
import { LOOKS } from './pond.js';
import { pool } from './water.js';

// All in its pixels, from the middle of its feet, outward and up.
const STICK = 17;                // from its hand to the rod's tip, as it is drawn
const SEAT = HIGH - 1;           // how high it sits on a cushion, which gives a little
const PUDDLE = { float: 17, level: 1.5, tilt: 0.56, arm: 1.05 }, AIR = { float: 22, level: -6.5, tilt: 0.96, arm: 1.2 };   // where the float lies, and how it holds the rod there
const WIDE = 5;                  // half of the puddle
const END = 9, FAR = 26;         // it sits so far from the end of an edge, and walks so far to get there at most
const OVER = 2;                  // a window goes on a little beyond the end of its edge
const RING = 7;                  // so far to either side go the rings on no water at all
const TALL = 28, DEEP = 9;       // from its feet, as high as the rod goes, and as low as the line
const LIFTED = 0.34;             // the rod's tilt with the catch in front of its face
const HOOK = 0.6, LEANS = 0.35;  // how big the hook is, and turned so far what hangs on it is right under the line
const WATER = LOOKS.pond.water;

// ---------- what is drawn ----------
const FLOAT = sprite(['.d.', 'OOo', 'OOo', 'WWw', '.w.'].join('\n'), { d: '#5B3A22', O: '#F26B2B', o: '#C94E17', W: '#FFFFFF', w: '#B9C2CD' }, -1, -3);   // (its third row is the last one over the water)
const BADGE = ['.RRRRR.', 'RRRRRRR', 'RRRRRRR', 'RRRRRRR', 'RRRRRRR', 'RRRRRRR', '.rrrrr.'];
const numbered = n => [...sprite(BADGE.join('\n'), { R: RED.fill, r: '#B3262B' }, -3, 0), ...sprite(glyph(n).join('\n').replaceAll('#', 'W'), { W: RED.ink }, -Math.floor(glyph(n)[0].length / 2), 1)];
const BADGES = ['1', '2', '3'].map(numbered);

// The rod in its hand, the line, and what hangs on it. Where the float is: `up` over the water, and `hung` to 1: no longer over where it lay but
// under the rod's tip. deep: so far the water has pulled it under. catches: the badge's number on the hook, 0 for none.
function tackle(me, dir, way) {
  const k = { kind: 'fishing', owner: me, size: 0, tilt: 0.1, arm: 0, bent: 0, spin: 0, up: 0, hung: 1, swing: 0, deep: 0, catches: 0, nod: 0, still: 0, rings: [] };
  k.level = () => me.y - way.level * me.s;
  k.tip = () => {
    const hand = handPoint(me, dir > 0 ? 'R' : 'L'), u = me.s * k.size, sin = Math.sin(k.tilt), cos = Math.cos(k.tilt);
    return { hand, x: hand.x + dir * (sin * STICK + cos * k.bent) * u, y: hand.y - (cos * STICK - sin * k.bent) * u };
  };
  k.ring = () => { k.rings.push(clockNow()); };
  // Where the float is now: the middle of its row at the water, in whole pixels of its own from its feet.
  k.at = tip => {
    const s = me.s, x = lerp(me.x + dir * way.float * s, tip.x + dir * k.swing * s, k.hung), y = lerp(k.level() - (k.up - k.deep) * s, tip.y + 4 * s, k.hung);
    return { x: me.x + Math.round((x - me.x) / s) * s, y: me.y + Math.round((y - me.y) / s) * s };
  };
  k.draw = now => {
    const { ctx } = env, s = me.s, water = k.level(), line = me.y + Math.round((water - me.y) / s) * s;
    surface(k, me, me.x + dir * way.float * s, way === AIR ? line : line - s, way, now);
    if (!(k.size > 0)) return;
    const tip = k.tip(), at = k.at(tip), u = s * k.size;
    ctx.save();
    try {
      // (What is under the water isn't seen.)
      ctx.beginPath(); ctx.rect(at.x - 20 * s, line - 60 * s, 40 * s, 60 * s); ctx.clip();
      thread(hanging(tip, { x: at.x + s / 2, y: at.y - 2 * s }, 0), 0.8 * s, [threadOf(me)[0], STEEL[2]]);
      const ring = { x: at.x + s / 2, y: at.y + 3.2 * s };
      ctx.globalAlpha *= clamp(4 * k.size - 3, 0, 1);          // (with the rod it comes, and goes)
      ctx.save(); ctx.translate(ring.x, ring.y); ctx.scale(dir, 1);
      try { drawHook(0, 0, LEANS, HOOK * s); } finally { ctx.restore(); }
      if (k.catches) blit(BADGES[k.catches - 1], at.x, at.y + Math.round(6.2 + k.nod) * s, s, now, null);
      blit(FLOAT, at.x, at.y, s, now, null);
    } finally { ctx.restore(); }
    ctx.save(); ctx.translate(tip.hand.x, tip.hand.y); ctx.scale(dir, 1);
    try { drawRod(me, 0, 0, k.tilt, u, k.bent, k.spin); } finally { ctx.restore(); }
  };
  // The place it takes: nobody else goes to stand there.
  const room = () => roomOf(me, me.x, me.y, dir, way);
  k.keeps = o => (o === me ? null : room());
  k.takes = room;
  props.add(k);
  return k;
}
// The water where there is none: only what moves on it, a glint under the float and the rings round it. On the puddle just the rings.
const FADES = 1100;
function surface(k, me, x, y, way, now) {
  const { ctx } = env, s = me.s, most = way === AIR ? RING : WIDE - 1, a = ctx.globalAlpha;
  if (way === AIR && k.still > 0) {
    ctx.globalAlpha = a * k.still;
    for (let c = -2; c <= 2; c++) { ctx.fillStyle = WATER[2 + (Math.sin(now / 420 + c * 1.3) > 0 ? 1 : 0)]; ctx.fillRect(Math.round(x) + c * s, y, s, s); }
  }
  while (k.rings.length && now - k.rings[0] >= FADES) k.rings.shift();
  for (const born of k.rings) {
    const t = (now - born) / FADES, far = Math.round(lerp(2, most, easeOut(t))), wide = t < 0.5 ? 2 : 1;
    ctx.globalAlpha = a * Math.min(1, 2 * (1 - t));
    ctx.fillStyle = way === AIR ? WATER[2] : WATER[0];
    for (const side of [-1, 1]) ctx.fillRect(Math.round(x) + (side > 0 ? far : -far - wide + 1) * s, y, wide * s, s);
  }
  ctx.globalAlpha = a;
}

// ---------- where ----------
const boxOf = (me, x, y, from, to, up, down, dir) => { const s = me.s, a = x + dir * from * s, b = x + dir * to * s; return { l: Math.min(a, b), r: Math.max(a, b), t: y - up * s, b: y + down * s }; };
const roomOf = (me, x, y, dir, way) => boxOf(me, x, y, -6, way.float + (way === AIR ? RING : WIDE + 1), TALL, way === AIR ? DEEP : 0, dir);
// Nobody else is there or is going to be. (own: what it has built there itself, for which whoever only comes past doesn't count.)
function nobody(me, { way, dir }, x = me.x, own = null) {
  const q = baseOf(me.anchor).geom(), { l, r, t, b } = roomOf(me, x, q.y, dir, way);
  return leftFree(me, x, x, q.y, { l: l - x, r: r - x, t, b }, { own, passing: !own }).length > 0;
}
// Nothing lies in front of that part of the screen for somebody on `base`, and nothing there is to be kept free.
const clear = (box, base) => !occludersIn(box).some(w => w.z > zOfLedge(base)) && !busyIn(box, base);
const highEnough = (me, q, up) => { const high = Math.max(up * me.s, heightOf(me)); return q.y - high >= (ceiling() ?? 0) && (q.room == null || q.room >= high); };
// Whether its line can hang down beside the end `dir` (1 right, -1 left) of the edge it is on, when it sits at x: that isn't too far in, and there
// is nothing at all out there, no window and no text.
function overTheEnd(me, dir, x = me.x, base = me.anchor && baseOf(me.anchor)) {
  const q = base?.geom();
  if (!q || base.kind !== 'edge' || q.at || q.sit === false) return false;
  const s = me.s, end = dir > 0 ? q.x2 : q.x1, far = dir * (end - x) / s;
  return far >= 4 && far <= AIR.float - OVER - 5 && highEnough(me, q, TALL) && visibleOn(base, x, q.y, s) && !busyIn(boxOf(me, x, q.y, -4, 4, 0, 3, 1), base)
    && clear(boxOf(me, x, q.y, 5, far + OVER, TALL, 0, dir), base)
    && openAir(boxOf(me, end, q.y, OVER, AIR.float - far + RING + 1, TALL, DEEP, dir));
}
// Whether there is room for a puddle beside it, and for the rod on the way there, with nothing in front of them.
function byPuddle(me, dir) {
  if (nowhereToPut(me)) return false;
  const { base, y, x1, x2 } = endsOf(me), s = me.s, x = me.x + dir * PUDDLE.float * s, half = (WIDE + 1) * s;
  return x - half >= x1 && x + half <= x2 && highEnough(me, base.geom(), Math.max(TALL, SEAT + heightOf(me) / s)) && visibleOn(base, x, y, s)
    && (base !== FLOOR || restsOnFloor(x - half, x + half)) && clear(boxOf(me, me.x, y, 5, PUDDLE.float + WIDE + 1, TALL, 0, dir), base);
}
const fits = (me, { way, dir }) => (way === AIR ? overTheEnd : byPuddle)(me, dir);
// Where it can fish, from where it stands: { way, dir, x: where it sits }, or null.
export function placeFor(me) {
  const q = me.anchor && baseOf(me.anchor)?.geom(), s = me.s;
  if (!q) return null;
  const near = me.x - q.x1 < q.x2 - me.x ? -1 : 1, roomy = roomierSide(me);
  for (const dir of [near, -near]) {
    const end = dir > 0 ? q.x2 : q.x1, x = [me.x, end - dir * END * s].find(at => overTheEnd(me, dir, at));
    if (x !== undefined && Math.abs(x - me.x) <= FAR * s && nobody(me, { way: AIR, dir }, x)) return { way: AIR, dir, x };
  }
  const dir = [roomy, -roomy].find(side => byPuddle(me, side) && nobody(me, { way: PUDDLE, dir: side }));
  return dir ? { way: PUDDLE, dir, x: me.x } : null;
}

// ---------- what happens ----------
async function fishes(g0, place) {
  const { me } = g0, { way, dir } = place, p = me.pose, size = me.s, arm = dir > 0 ? 'armR' : 'armL', there = dir > 0 ? 'right' : 'left', { leg } = me.shapes.normal;
  const g = stoppable(g0, () => me.s !== size || !fits(me, place) || (k && !nobody(me, place, me.x, k)));
  const sits = up => { me.jump = Math.round(up) * me.s; };
  const holds = (out, tilt) => { p[arm] = k.arm = out; k.tilt = tilt; };
  // So far the float is over the water when it hangs right under the rod's tip.
  const high = () => (k.level() - k.tip().y) / me.s - 4;
  const dips = async (deep, ms) => { const from = k.deep; await animate(ms, g, t => { k.deep = lerp(from, deep, easeInOut(t)); }); };
  let cushion = null, water = null, k = null;
  try {
    setShape(me, 'normal', 'front');
    Object.assign(p, { sit: true, legs: 'stand' });
    sits(leg);                                                 // (it looks the same: its legs hang down to where they stood)
    if (way === PUDDLE) {
      // A hop, and there is a cushion under it.
      cushion = { kind: 'block', owner: me, size: 0, flat: 0, draw() { drawBlock(me, me.x, me.y, { size: cushion.size, flat: cushion.flat }); } };
      props.add(cushion);
      p.eyes = 'down';
      await animate(480, g, t => { hopped(t); });
      water = pool(me, me.x, me.y, WATER.slice(1), { look: 'still' });
      const { draw } = water;
      water.draw = now => { water.x = me.x + (dir * way.float + 0.5) * me.s; water.y = me.y - way.level * me.s; draw(now); };
    } else await animate(480, g, t => { sits(leg * (1 - easeInOut(t))); });
    p.eyes = there;
    // Out comes the rod, and the puddle with it.
    k = tackle(me, dir, way);
    await animate(600, g, t => { k.size = 0.3 + 0.7 * easeOut(t); holds(lerp(0.2, 0.8, easeOut(t)), 0.1); if (water) water.r = WIDE * easeOut(t); });
    // The float goes out over the water, and down.
    await animate(460, g, t => { const e = easeInOut(t); holds(lerp(0.8, way.arm, e), lerp(0.1, way.tilt, e)); k.up = high(); k.hung = 1 - e; });
    const top = k.up;
    await animate(520, g, t => { k.up = top * (1 - t * t); k.spin += 0.25; k.still = t; });
    k.ring();
    // And nothing happens.
    await animate(3000, g, t => {
      p.eyes = t < 0.2 ? there : t < 0.42 ? 'center' : t < 0.8 ? 'closed' : there;
      me.rot = -dir * 0.05 * easeInOut(clamp(3 * Math.sin(Math.PI * t) - 1, 0, 1));      // (it leans back a little)
    });
    // Was that something?
    await dips(1, 170); k.ring(); await dips(0, 200);
    await wait(220, g);
    p.eyes = 'wide';
    await animate(260, g, t => { k.deep = 4 * easeInOut(t); k.bent = 3 * t; });
    k.ring();
    // Up it comes.
    k.catches = 1;
    const up = high(), drips = [0.45, 0.6, 0.72, 0.86, 2];
    let next = 0;
    await animate(950, g, t => {
      const e = easeInOut(t);
      k.deep = 4 * (1 - e); k.up = up * e; k.hung = easeInOut(clamp(4 * t - 3, 0, 1)); k.bent = 3 - 2 * e; k.spin += 0.3; me.rot = -dir * 0.06 * e;
      if (t > drips[next]) { next++; drip(k, me); }
    });
    k.ring();
    p.eyes = there;
    await animate(420, g, t => { const e = easeInOut(t); holds(lerp(way.arm, 1, e), lerp(way.tilt, LIFTED, e)); k.swing = 1.4 * Math.sin(t * Math.PI); });
    // A 1. It looks at it. A 2. A 3.
    await wait(520, g);
    for (const ms of [620, 380]) { k.catches++; k.nod = 1; await wait(120, g); k.nod = 0; await wait(ms, g); }
    p.eyes = 'center';
    await wait(450, g);
    // No. Down again with it, where it was.
    p.eyes = 'closed';
    await animate(380, g, t => { const e = easeInOut(t); holds(lerp(1, way.arm, e), lerp(LIFTED, way.tilt, e)); me.rot = -dir * 0.06 * (1 - e); });
    const from = high();
    await animate(720, g, t => { const e = easeInOut(t); k.up = from * (1 - e); k.hung = 1 - easeInOut(clamp(4 * t, 0, 1)); k.deep = 3 * e; k.bent = 1 - t; });
    k.catches = 0; k.ring();
    await dips(0, 260);
    await wait(360, g);
    // There it is again. It has seen it.
    await dips(1, 170); k.ring();
    p.eyes = there;
    await dips(0, 200); await dips(1, 170); k.ring(); await dips(0, 200);
    p.eyes = 'closed';
    await wait(480, g);
    // All of it back into its pocket.
    const last = high();
    await animate(400, g, t => { k.up = last * easeInOut(t); k.hung = easeInOut(clamp(3 * t - 2, 0, 1)); k.still = 1 - t; k.spin += 0.3; });
    p.eyes = 'center';
    await animate(340, g, t => { k.size = 1 - 0.8 * easeInOut(t); holds(lerp(way.arm, 0.2, t), lerp(way.tilt, 0.1, t)); if (water) water.r = WIDE * (1 - easeInOut(t)); });
    props.delete(k);
    p[arm] = 'side';
    await animate(400, g, t => { if (cushion) hopped(1 - t); else sits(leg * easeInOut(t)); });
  } catch (e) {
    if (!(e instanceof Cancelled) || !isCurrent(g0)) throw e;    // (no room any more: that's it)
  } finally {
    for (const prop of [cushion, water, k]) if (prop) props.delete(prop);
    if (isCurrent(g0)) {
      Object.assign(me, { jump: 0, rot: 0 });
      Object.assign(p, { sit: false, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  }
  // Up with a hop from where it stands (0), and down on the cushion, which has come under it meanwhile (1).
  function hopped(t) {
    sits(lerp(leg, SEAT, t) + 20 * t * (1 - t));
    cushion.size = clamp((t - 0.35) / 0.3, 0, 1); cushion.flat = t > 0.9 ? HIGH - SEAT : 0;
  }
}
function drip(k, me) {
  const at = k.at(k.tip()), s = me.s, y = at.y + 13 * s, far = (k.level() - y) / s;
  if (far > 2) fx.emit({ kind: 'square', x: at.x + s / 2, y, vx: 0, vy: 0, g: 45 * s, life: 1000 * Math.sqrt(2 * far / 45), size: 0.8, color: WATER[3] });
}

export default {
  label: 'Quiet fishing',
  size: 'small',
  room: me => !!placeFor(me),
  async idle(g) {
    const { me } = g;
    standHere(me);
    const place = placeFor(me);
    if (!place) return lookAround(g);
    if (Math.abs(place.x - me.x) > me.s) {
      const ledge = baseOf(me.anchor), dx = place.x - ledge.geom().x1;
      const goes = stoppable(g, () => { const q = ledge.geom(); return !!q && !overTheEnd(me, place.dir, q.x1 + dx, ledge); });
      try { await travelTo({ ledge, dx, rest: 'stand' }, goes, 'walk'); } catch (e) {
        if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
        return void await stopHere(g, [ledge]);                // (no room there any more: it stays where it has got to. It walks for an end only, never for a puddle.)
      }
      if (!me.anchor || !fits(me, place)) return;
    }
    await fishes(g, place);
  },
};
