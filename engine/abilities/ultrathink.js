// Ultrathink, Clawd's other last resort in a fight (ultracode.js is the one where many do the work): here many give all they have to one. It
// closes its eyes and thinks. It rises and drifts away to its own side of the screen, and its little ones come from everywhere, ring after
// ring round it, and each of them sends a ray into it. Think. Think hard. Think harder. With every ray it is larger and hotter, orange, gold,
// white, and the wheel of rays turns quicker and quicker. Ultrathink: they are all drawn into it, it opens its eyes, and all of it goes out
// of it in one beam of every color, across the screen and through whoever it is for, with the little ones in it. Then there is nothing left
// in it: it is as small as one of them, and sinks down like a leaf. The last one comes running and gives it back the ray that it had left.
//
// ultra(g, targets, strike, slips): targets are the companions it's for. The beam is on the first of them at once, and with several it swings on
// through all the others; strike(target) is called as it is there. While all this gathers they run away from it and get nowhere.
// One who gets away at the last moment leaves only a place to aim at. The beam runs out there and Clawd sinks, spent.
//
// When everything happens is known as soon as it begins to rise (plan), and where everybody is follows from the time alone (placed). The
// pictures of the little ones and of the burst are in ultraparts.js, the word over its head is the one it thinks with (noodling.js).

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, lerp, clamp, rand, readable, hash, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { floorY } from '../world.js';
import { layOver, takeOff } from '../look-over.js';
import { props } from '../stage.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { sized } from './crabparts.js';
import { wordOver } from './noodling.js';
import { footing } from './footing.js';
import { emptyPlace, lastSeen } from './miss.js';
import { impact, scatter, RAINBOW, LIGHT, GOLD, hueOf, crewSheet, DRESSED, PLAIN, sparkOf, OPEN, GOING, SPARKS } from './ultraparts.js';

const WORDS = ['Think', 'Think hard', 'Think harder', 'Ultrathink'], AFTER = '/compact';      // (the same in every language: it's what one types)
const RISE = 760, FLY = 440, LIGHTS = 130;     // ms it takes to go up, a little one to its place, and its ray to be there
// The rings: how many are in each, when the first of them is in its place (ms after it is up), and how long until the last one is.
const RINGS = [{ n: 8, at: 0, ms: 620 }, { n: 14, at: 820, ms: 600 }, { n: 20, at: 1560, ms: 540 }, { n: 26, at: 2220, ms: 480 }];
const TOP = 340, LAG = 150, PULL = 360, BREATH = 110;         // ms the wheel turns at its quickest, they are drawn in (one after the other), and it only looks
const TRAVEL = 110, STAYS = 640, LEAVES = 280;                // ms the beam takes to whoever it is for, stays, and takes to run off
const APART = 110, SWEEP = 480;                               // ms from one to the next of several, and at most from the first to the last
const SINKS = 950, SMALL = 0.62;                             // ms it takes to come down, and how large it is then
const HEAT = ['#FF9A3D', '#FFC93A', '#FFE27A', '#FFF1C8'], ASH = '#C9BEB6';
const part = (now, from, ms) => clamp((now - from) / ms, 0, 1);
const heightOf = c => (c.shape.bh + c.shape.leg) * c.s;
const near = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

function canvasOf(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

// ---------- its rays and its beam ----------
// A ray in each color, five squares thick, and what runs along it: put(x, y, to, i, k, now) draws the i-th from (x, y) toward the point `to`,
// `k` of the way. Drawn once, and moved along itself.
const LONG = 480, BEAT = 26, THICK = 5;
function raysOf(u) {
  const { canvas, ctx } = canvasOf(LONG + BEAT, THICK * RAINBOW.length), box = (c, r, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(c, r, w, h); };
  RAINBOW.forEach((color, i) => {
    const top = THICK * i;
    box(0, top, LONG + BEAT, THICK, color); box(0, top + 1, LONG + BEAT, 3, blendHex(color, LIGHT, 0.4)); box(0, top + 2, LONG + BEAT, 1, LIGHT);
    for (let c = 0; c < LONG + BEAT; c += BEAT) { box(c, top + 1, 8, 3, LIGHT); box(c + 2, top, 4, THICK, LIGHT); }
  });
  return (x, y, to, i, k, now) => {
    const far = Math.hypot(to.x - x, to.y - y) * k, n = Math.min(LONG, Math.ceil(far / u)), { ctx: on } = env;
    if (n < 1) return;
    on.save();
    on.translate(Math.round(x), Math.round(y)); on.rotate(Math.atan2(to.y - y, to.x - x));
    on.drawImage(canvas, BEAT - 1 - (Math.floor(now / 16) + 7 * i) % BEAT, THICK * hueOf(i), n, THICK, 0, -THICK / 2 * u, n * u, THICK * u);
    on.restore();
  };
}

// The beam, `thick` screen pixels: all colors from its upper edge to its lower one, white-hot in the middle, and what rushes along in it are
// lines of code. A piece of it is drawn once (REPEATS squares long) and laid out as often as it takes, in slices where it opens or ends.
const ROWS = 45, REPEATS = 120;
function beamOf(thick) {
  const { canvas, ctx } = canvasOf(REPEATS, ROWS), q = thick / ROWS, middle = (ROWS - 1) / 2;
  for (let r = 0; r < ROWS; r++) {
    const off = Math.abs(r - middle) / middle, hue = RAINBOW[Math.floor(r / ROWS * RAINBOW.length)], torn = off > 0.93;
    const base = off < 0.2 ? LIGHT : off < 0.36 ? blendHex(hue, LIGHT, 0.72) : off < 0.48 ? blendHex(hue, LIGHT, 0.38) : hue;
    if (!torn) { ctx.fillStyle = base; ctx.fillRect(0, r, REPEATS, 1); }
    for (let c = 0, k = 0; c < REPEATS; k++) {
      const w = 2 + Math.floor(hash(r, k, 41) * 12), kind = hash(r, k, 42);
      ctx.fillStyle = off < 0.2 ? (kind < 0.5 ? GOLD : '#FFFBEA') : torn ? hue : blendHex(hue, kind < 0.42 ? LIGHT : '#3B2370', kind < 0.42 ? 0.6 : 0.22);
      if (kind < (torn ? 0.45 : 0.62)) ctx.fillRect(c, r, Math.min(w, REPEATS - c), 1);
      c += w + 1 + Math.floor(hash(r, k, 43) * 6);
    }
  }
  // From `from` to `to` on its way (screen pixels), where the canvas has its first point and is turned: narrow (`mouth` of its thickness) where
  // it comes out, pointed where it ends, thinning out where it has let go.
  return (from, to, mouth, k, now) => {
    const { ctx: on } = env, opens = 0.75 * thick, ends = 0.9 * thick, thin = 1.1 * thick, step = 2 * q;
    const wide = x => k * (from > 0 ? Math.sqrt(clamp((x - from) / thin, 0, 1)) : lerp(mouth, 1, easeOut(clamp(x / opens, 0, 1)))) * clamp((to - x) / ends, 0, 1) ** 0.75;
    for (let x = from; x < to;) {
      const c = (((x - 2.6 * thick / 370 * now) / q) % REPEATS + REPEATS) % REPEATS, whole = x > from + Math.max(opens, from > 0 ? thin : 0) && x < to - ends;
      const w = Math.min(whole ? to - ends - x : step, (REPEATS - c) * q, to - x) || step, h = wide(x + w / 2) * thick;
      if (h > 1) on.drawImage(canvas, c, 0, w / q, ROWS, x, -h / 2, w + 1, h);
      x += Math.max(w, 0.5);
    }
  };
}

// ---------- how it is colored ----------
// Over whatever it wears: hotter and hotter (heat 0 to 1) with all colors running over it, or burnt out (ash 0 to 1). Its eyes stay as they are.
const glowing = S => ({ make(under) {
  const look = Object.create(under);
  look.moves = true;
  look.color = (tag, c, r, now, ink) => {
    const own = under.color(tag, c, r, now, ink), { heat, ash } = S;
    if (tag === 'E' || tag === 'C' || own[0] !== '#' || own.length > 7 || heat + ash <= 0) return own;
    const at = heat * HEAT.length, i = Math.min(HEAT.length - 1, Math.floor(at)), hot = blendHex(blendHex(i ? HEAT[i - 1] : own, HEAT[i], at - i), ASH, 0.8 * ash);
    const wave = (((c + 0.7 * r) / 24 - now / 640) % 1 + 1) % 1, share = heat < 0.1 ? 0 : lerp(0.2, 0.5, heat);
    return wave < share ? blendHex(hot, RAINBOW[Math.floor(wave / share * RAINBOW.length)], 0.8) : hot;
  };
  return look;
} });

// ---------- all of it together ----------
function thinking(me, foes, canMiss) {
  const { W, H } = env, s = me.s, now0 = clockNow(), first = foes[0], dir = Math.sign(first.x - me.x) || 1, base = floorY();
  // Where it goes: up (from a window near the top of the screen as far as there is room for it and its word), and so far to its own side that
  // the beam has half a screen to go, if there is that much, and never right over the one it is for unless the edge of the screen leaves it no other place.
  const big = Math.max(s + 2, Math.round(Math.min(0.2 * W / 12, 0.3 * H / 5))), edge = 0.27 * W, u = Math.max(1, Math.round(0.75 * s)), thick = 0.34 * H * (foes.length > 3 ? 0.8 : 1);
  const wants = clamp(dir > 0 ? Math.min(me.x, first.x - 0.46 * W) : Math.max(me.x, first.x + 0.46 * W), edge, W - edge), off = dir * (first.x - wants);
  // With room above a possible escape, come from overhead so either side is safe.
  const overhead = canMiss && first.y >= base;
  const beside = off < 0.16 * W ? clamp(first.x - dir * 0.16 * W, 0.11 * W, 0.89 * W) : wants;
  const cx = !canMiss ? beside : overhead ? first.x : first.x - dir * Math.max(0, dir * (first.x - beside));
  const cy = clamp(me.y - 4 * heightOf(me), Math.min(2.5 * big + 0.09 * H, 0.42 * H), 0.42 * H);
  const put = crewSheet(me, now0), ray = raysOf(Math.max(1, Math.round(H / 420))), beam = beamOf(thick), burst = sparkOf(0.36 * H * Math.max(0.5, foes.length ** -0.4), true);
  const crew = RINGS.flatMap(({ n }, ring) => {
    const many = Math.round(n * (W * H < 5e5 ? 0.75 : 1));               // (fewer on a small screen)
    return Array.from({ length: many }, (_, i) => ({ ring, at: Infinity, share: i / many, a: 2 * Math.PI * (i / many + 0.37 * ring), wait: hash(i, ring, 51) * LAG }));
  });
  crew.forEach((k, n) => { k.n = n; k.row = n % 4 === 3 ? PLAIN : n % DRESSED; });
  const S = { kind: 'ultrathink', owner: me, aboveFloor: true, alpha: 1, dir, cx, cy, big, u, crew, put, dark: 0, heat: 0, ash: 0, spin: 0, size: s, shotAt: Infinity, leavesAt: Infinity, pullAt: Infinity, bursts: [], late: null, gift: 0, angle: 0,
    hold: foes.map(foe => ({ foe, seen: lastSeen(foe), gen: foe.gen, on: null, at: null, struck: false })) };
  const heart = () => ({ x: me.x, y: me.y - me.jump + me.bob - heightOf(me) / 2 });

  // When everything happens, once it is up at t0.
  S.plan = t0 => {
    for (const k of crew) { const { at, ms } = RINGS[k.ring]; k.at = t0 + at + ms * k.share; }
    S.t0 = t0; S.pullAt = Math.max(...crew.map(({ at }) => at)) + LIGHTS + TOP; S.shotAt = S.pullAt + LAG + PULL + BREATH;
  };
  // Where one of them is now, how it stands and how large: null while it isn't there. They come in along a spiral, and go in along one.
  S.placed = (k, now) => {
    const inAt = S.pullAt + k.wait, comes = part(now, k.at - FLY, FLY), goes = part(now, inAt, PULL);
    if (comes <= 0 || goes >= 1) return null;
    const e = easeOut(comes), out = 1 + 2.4 * (1 - e), into = 1 - goes * goes, a = k.a + S.dir * (S.spin * (1 - 0.1 * k.ring) - 1.1 * (1 - e) + 1.6 * goes);
    const share = [0.12, 0.38, 0.64, 0.9][k.ring], rx = lerp(9 * me.s + 6 * u, 0.31 * W, share), ry = lerp(3.5 * me.s + 6 * u, 0.4 * H, share);
    const high = Math.sin(a) < 0 ? Math.min(1, (S.cy - 5 * u) / (0.36 * H)) : 1;         // (flatter over it where it is near the top)
    const x = S.cx + Math.cos(a) * rx * out * into, y = Math.min(base, S.cy + Math.sin(a) * ry * high * out * into + 2 * u);
    return { x, y, u: Math.max(1, Math.round(lerp(u, 0.5 * u, goes))), pose: comes < 1 ? 'fly' : goes ? 'laugh' : Math.floor(now / 150 + k.n) % 3 ? 'ram' : 'cheer' };
  };

  // Whoever it is for, seen from where the beam comes out: one after the other the way the beam turns, over the widest gap between them last.
  S.aims = () => {
    const from = heart(), list = S.hold.map(one => ({ one, a: Math.atan2(one.at.y - from.y, one.at.x - from.x) })).sort((p, q) => p.a - q.a), n = list.length;
    const gaps = list.map(({ a }, i) => (i ? a - list[i - 1].a : a + 2 * Math.PI - list[n - 1].a)), cut = gaps.indexOf(Math.max(...gaps));
    const order = [...list.slice(cut), ...list.slice(0, cut).map(q => ({ ...q, a: q.a + 2 * Math.PI }))];
    return order.findIndex(({ one }) => one.foe === first) > (n - 1) / 2 ? order.reverse() : order;
  };
  S.shoots = now => {
    const from = heart(), aims = S.aims(), n = aims.length;
    S.far = Math.hypot(W, H); S.speed = Math.max(S.far / 420, Math.max(...aims.map(({ one }) => Math.hypot(one.at.x - from.x, one.at.y - from.y))) / TRAVEL);
    S.swing = n > 1 ? Math.min(SWEEP, APART * (n - 1)) : 0;
    aims.forEach(({ one, a }, i) => { one.a = a; one.hitAt = now + TRAVEL + (n > 1 ? S.swing * i / (n - 1) : 0); });
    S.shotAt = now; S.leavesAt = now + TRAVEL + (S.miss ? 190 : Math.max(STAYS, S.swing + 260)); S.order = aims.map(({ one }) => one); S.flip = Math.cos((aims[0].a + aims[n - 1].a) / 2) < 0;
    S.turns(now);
  };
  // Which way the beam goes: it stays on each of them until it is struck.
  S.turns = now => {
    const from = heart(), { order } = S, n = order.length;
    const next = order.find(one => !one.asked && now >= one.hitAt);
    if (next && !S.miss && mine(next)) { setsDown(next); next.at = center(next.foe); }
    for (const one of order) if (!one.asked || S.miss) one.a += near(Math.atan2(one.at.y - from.y, one.at.x - from.x) - one.a);
    const v = n > 1 ? part(now, S.shotAt + TRAVEL, S.swing) * (n - 1) : 0, i = Math.min(n - 1, Math.floor(v));
    // A frame can run past a turn. Finish that contact before sweeping on.
    S.angle = next ? next.a : lerp(order[i].a, order[Math.min(n - 1, i + 1)].a, v - i);
    if (next || S.miss) {
      const { x, y } = (next ?? order[0]).at;
      const reach = Math.hypot(x - from.x, y - from.y) + 2 * s;
      S.speed = Math.max(S.speed, reach / TRAVEL);
      if (S.miss) S.far = reach;
    }
    return next;
  };
  // Along it, with its first point where it comes out of Clawd. (Mirrored to the left, so that red is always up.)
  const along = draw => {
    const { ctx } = env, { x, y } = heart(), a = S.angle;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, base); ctx.clip();                // (nothing of it below the floor)
    ctx.translate(Math.round(x), Math.round(y));
    if (S.flip) ctx.scale(-1, 1);
    ctx.rotate(S.flip ? Math.atan2(Math.sin(a), -Math.cos(a)) : a);
    draw(ctx);
    ctx.restore();
  };
  // A burst, t ms after it began: it opens, stays open for so long, and is gone in frames of so many ms.
  const shines = (x, y, t, stays, going) => {
    const f = t < 105 ? Math.floor(t / 35) : t < 105 + stays ? OPEN + Math.floor(t / 80) % 2 : GOING + Math.floor((t - 105 - stays) / going);
    if (f < SPARKS) burst(x, y, f);
  };
  const isOut = now => now >= S.shotAt && now < S.leavesAt + LEAVES;

  const behind = now => {
    const ctx = env.ctx, a = ctx.globalAlpha, c = heart();
    if (S.dark > 0) { ctx.globalAlpha = a * 0.32 * S.dark; ctx.fillStyle = '#17122B'; ctx.fillRect(0, 0, W, H); }
    ctx.globalAlpha = a;
    if (now < S.shotAt) {
      for (const k of crew) k.seen = S.placed(k, now);
      ctx.globalAlpha = a * 0.88;
      for (const k of crew) if (k.seen && now > k.at) ray(k.seen.x, k.seen.y - 2.5 * k.seen.u, c, k.ring + Math.floor(k.a / (2 * Math.PI) * RAINBOW.length), part(now, k.at, LIGHTS), now);
      ctx.globalAlpha = a;
      for (const k of crew) if (k.seen) put(k.seen.pose, k.row, k.seen.x, k.seen.y, k.seen.u);
    }
    if (isOut(now)) along(() => {
      const t = now - S.shotAt, gone = part(now, S.leavesAt, LEAVES), to = Math.min(S.far, S.speed * t), from = S.far * gone * gone, k = lerp(0.5, 1, easeOut(part(t, 0.5 * TRAVEL, 130))) * (1 + 0.03 * Math.sin(now / 33));
      if (from < to) beam(from, to, Math.min(1, 0.85 * heightOf(me) / thick), k, now);
      // Those who are in it.
      const v = 1.5 * W / 700, su = Math.max(u, Math.round(thick / 62));
      for (let i = 0; i < 22; i++) {
        const x = v * (t - 25 - i * 30), y = (hash(i, 1, 52) - 0.5) * 0.7 * thick;
        if (x > 0.2 * thick && x < to && x > from) put(['laugh', 'cheer', 'fly', 'ram'][(i + Math.floor(now / 110)) % 4], i % 3 ? i % DRESSED : PLAIN, x, y + 4 * su, su);
      }
    });
    // Rays of gold behind Clawd for the moment in which it goes off.
    if (isOut(now)) shines(c.x, c.y, now - S.shotAt, 75, 40);
  };
  const before = now => {
    const ctx = env.ctx, a = ctx.globalAlpha;
    if (isOut(now)) along(on => {
      // What flies along beside it, and over it.
      const t = now - S.shotAt, q = Math.max(1, Math.round(thick / ROWS)), v = 2.6 * W / 700;
      for (let i = 0; i < 26; i++) {
        const x = (v * t * (0.8 + 0.5 * hash(i, 1, 53)) + hash(i, 2, 53) * W) % (1.2 * W), side = i % 2 ? 1 : -1, y = side * thick * (i % 5 ? 0.5 + 0.2 * hash(i, 3, 53) : 0.3 * hash(i, 3, 53));
        if (x < 0.5 * thick || x > Math.min(S.far, S.speed * t) || now > S.leavesAt + 60) continue;
        on.fillStyle = i % 3 ? RAINBOW[hueOf(i * 5)] : LIGHT;
        on.fillRect(x, Math.round(y / q) * q, (4 + Math.floor(9 * hash(i, 4, 53))) * q, q);
      }
    });
    for (const { x, y, at } of S.bursts) shines(x, y, now - at, 225, 60);
    if (S.late) {
      const { pose, x, y } = S.late;
      if (S.gift > 0 && !S.late.behind) ray(x, y - 2.5 * u, heart(), 2, S.gift, now);
      if (!S.late.behind) put(pose, PLAIN, x, y, u);
    }
    ctx.globalAlpha = a;
  };
  const sharp = fn => now => { const ctx = env.ctx, smooth = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false; fn(now); ctx.imageSmoothingEnabled = smooth; };
  const ahead = Array.from({ length: SPARKS }, () => burst.ahead);
  return Object.assign(S, { heart, ahead: () => ahead.shift()?.(), draw: sharp(now => { for (const one of S.hold) if (one.on && mine(one)) strains(one, now); behind(now); if (S.late?.behind) put(S.late.pose, PLAIN, S.late.x, S.late.y, u); }), drawFront: sharp(before) });
}

// ---------- whoever it is for ----------
// They run away from it, and get nowhere: first a bit of the way, then all that is drawn into Clawd takes them back with it, however they run.
// They stay on the ground they stand on all the time.
const there = foe => !foe.held && foe.alpha >= 0.5 && cast.includes(foe);
const mine = one => !one.gone && one.gen === one.foe.gen && there(one.foe);
const center = foe => ({ x: foe.x, y: foe.y - (foe.jump || 0) - (foe.shape.bh / 2 + foe.shape.leg) * foe.s });
function run(one, S, now, strike) {
  const { foe } = one;
  if (one.asked || S.miss) return;
  const seen = one.seen();
  if (!one.at || (seen.here && mine(one))) one.at = center(seen);
  if (!seen.here || !mine(one)) { one.gone = true; return; }
  if (S.waiting) return;
  if (!one.on) {
    const base = now > S.t0 + 420 && foe.anchor?.rest === 'stand' && !foe.moving && baseOf(foe.anchor), g = base && base.geom();
    if (!g) return;
    strike.claim?.(foe);                                     // (from here on it goes where this puts it: fights.js)
    Object.assign(one, { on: base, dx: foe.x - g.x1, from: now, way: Math.sign(foe.x - S.cx) || 1, last: now });
    Object.assign(foe, { anchor: null, along: base, dest: null, moving: true });
  }
  const g = one.on.geom();
  if (!g || foe.anchor || !foe.moving) { setsDown(one); one.gone = true; return; }
  // How far it gets, in its own squares: away, back again, and with a stumble on as soon as it is let go.
  const { way, last } = one, t = now - one.from, wide = foe.shape.bw * foe.s / 2, held = part(now, S.t0 + RINGS[2].at, S.pullAt - S.t0 - RINGS[2].at), v = now < S.pullAt ? lerp(26, -13, easeInOut(Math.min(1, t / 700)) * Math.min(1, 0.55 + held)) : 20;
  one.dx = clamp(one.dx + way * v * env.S * Math.min(50, now - last) / 1000, Math.max(0, wide - g.x1), Math.max(0, wide - g.x1, Math.min(g.x2, env.W) - g.x1 - wide));
  one.last = now;
  Object.assign(foe, { x: g.x1 + one.dx, y: g.y, jump: foe.design.body.legs?.style === 'none' ? Math.abs(Math.sin(now / 80)) * 1.6 * foe.s : 0, rotAround: 'feet' });
  one.at = center(foe);
  if (Math.random() < 0.35) fx.emit({ kind: 'square', owner: S.owner, aboveFloor: true, x: foe.x + way * wide * 0.6, y: g.y - rand(0, 1.5) * foe.s, vx: -way * rand(14, 34) * foe.s, vy: -rand(2, 8) * foe.s, life: rand(260, 420), size: rand(0.5, 0.9), color: '#D8CFC2', shrink: true, fade: 0.8 });
}
// How it looks doing it: said as it is drawn, since in a duel it is in awe meanwhile, with its arms up (fights.js).
function strains({ foe, on, struck, way, from }, now) {
  if (!on || struck || foe.anchor || !foe.moving) return;
  const beat = Math.floor(now / 65) % 2;
  foe.rot = way * 0.13 + (beat ? 0.02 : -0.02);
  Object.assign(foe.pose, { legs: beat ? 'walkA' : 'walkB', armL: beat ? 'up' : 'reach', armR: beat ? 'reach' : 'up', eyes: Math.floor((now - from) / 700) % 3 === 1 ? 'wide' : way > 0 ? 'left' : 'right' });
}
// Where it is by then, as somebody who stands there.
function setsDown(one) {
  const { foe, on } = one;
  if (!on || !mine(one)) return;
  one.on = null;
  // The host follows along and starts a fall from the visible feet when the window closes.
  if (!on.geom() || foe.anchor || foe.along !== on) return;
  foe.along = null;
  Object.assign(foe, { anchor: { ledge: on, dx: one.dx, rest: 'stand' }, dest: null, moving: false, jump: 0, rot: 0 });
  Object.assign(foe.pose, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
}
// The beam is there.
function hits(one, S, me, strike) {
  const { foe, at } = one, s = env.S, many = Math.max(0.5, S.hold.length ** -0.4), here = mine(one);
  one.struck = strike(foe) !== false && here && mine(one);
  if (one.struck) {
    S.bursts.push({ x: at.x, y: at.y, at: clockNow() });
    const large = me.s, seen = one.seen();
    me.s = S.size;
    try { impact(me, seen.x, seen.y - seen.jump, 1.9 * many); } finally { me.s = large; }
    for (let k = 0; k < Math.round(9 * many); k++) fx.star(at.x + rand(-34, 34) * s, Math.min(floorY() - 3 * s, at.y - rand(0, 44) * s), rand(450, 900), { owner: me, color: k % 3 ? GOLD : LIGHT });
    for (let k = 0; k < Math.round(44 * many); k++) fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: at.x + rand(-5, 5) * s, y: at.y, vx: (Math.cos(S.angle) * 40 + rand(-46, 46)) * s, vy: -rand(20, 90) * s, g: 84 * s, life: rand(700, 1400), size: rand(0.8, 1.6), color: RAINBOW[k % RAINBOW.length], fade: 1 });
  }
}

async function ultrathink(g, targets, strike, slips = () => null) {
  const me = g.me, s = me.s, p = me.pose, foes = targets.filter(Boolean);
  if (!foes.length) return;
  const home = footing(me).at, base = baseOf(me.anchor);
  setShape(me, 'normal', 'front');
  // Only an attempt that can miss gets a getaway callback. Until then leave the other in awe, on its own feet.
  const canMiss = foes.length === 1 && !!arguments[3];
  const S = thinking(me, foes, canMiss), { dir, big } = S, ink = Math.max(2, Math.round(readable() * 0.55)), toward = dir > 0 ? 'right' : 'left';
  S.waiting = canMiss;
  const layer = glowing(S), word = wordOver(me, '');
  props.delete(word);                                        // (not before it thinks of something)
  let up = 0, last = clockNow(), kick = 0, sway = 0, shake = 0, size = null;
  // Where it is, from the ground (up: 0) to its place in the air (1), its middle always there however large it is.
  const hover = () => {
    const now = clockNow(), q = home(), charged = S.crew.reduce((sum, k) => sum + part(now, k.at, LIGHTS), 0) / S.crew.length, into = part(now, S.pullAt, LAG + PULL);
    if (size === null) {
      S.heat = Math.max(0.94 * charged, into);
      me.s = Math.round(lerp(s, big, 0.86 * charged + 0.14 * into));
      S.spin += (now - last) / 1000 * lerp(0.25, 3.6, charged ** 3);
    } else me.s = Math.max(1, Math.round(size));
    last = now;
    me.x = lerp(q.x, S.cx, up) + sway + shake - Math.cos(S.angle) * kick; me.y = q.y;
    me.jump = up ? q.y - lerp(q.y, S.cy + heightOf(me) / 2, up) + Math.sin(S.angle) * kick + Math.sin(now / 280) * s * up : 0;
  };
  const until = async (time, fn = () => {}) => { while (clockNow() < time) { await tick(g); hover(); for (const one of S.hold) run(one, S, clockNow(), strike); fn(clockNow()); } };
  const says = (text, unit, bigOne = false) => { word.unit = unit; word.big = bigOne; word.say(text); };
  props.add(S);
  layOver(me, layer);
  try {
    // It looks at it. It closes its eyes, and thinks.
    p.eyes = toward;
    await wait(170, g);
    p.eyes = 'closed';
    props.add(word);
    says(WORDS[0], ink);
    pulse(me, 'squash');
    await wait(90, g);
    me.moving = true;
    me.rotAround = 'center';
    S.plan(clockNow() + RISE);
    p.legs = 'none'; p.armL = p.armR = 'up';
    sized(me, 12, 4, 0);
    // Up. And they come, ring after ring.
    let ring = 0;
    await until(S.pullAt, now => {
      up = easeInOut(part(now, S.t0 - RISE, RISE)); S.dark = part(now, S.t0 - RISE, 700);
      if (ring < 3 && now > S.t0 + RINGS[ring + 1].at - 120) {
        ring++;
        says(WORDS[ring], ink + (ring > 1 ? 1 : 0), ring === 3);
        pulse(me, 'stretch');
        scatter(me, S.heart().x, S.heart().y, me.s, ring === 3 ? RAINBOW : HEAT, 18, 16, 520);
      }
      p.armL = Math.floor(now / 190) % 2 ? 'up' : 'reach'; p.armR = Math.floor(now / 190) % 2 ? 'reach' : 'up';
      shake = S.heat > 0.55 ? Math.round(rand(-1, 1) * s * 0.7 * S.heat) : 0;
      // (Bits of light from everywhere, all of them on their way into it.)
      for (let i = Math.random() < 0.4 + S.heat ? 1 + Math.round(S.heat) : 0; i > 0; i--) {
        const a = rand(0, 2 * Math.PI), far = rand(0.35, 0.6) * env.W, life = rand(420, 640), c = S.heart(), v = -1000 / life * 0.8;
        fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: c.x + Math.cos(a) * far, y: c.y + Math.sin(a) * far, vx: Math.cos(a) * far * v, vy: Math.sin(a) * far * v, life, size: rand(0.5, 1), color: RAINBOW[hueOf(rand(0, RAINBOW.length))], fade: 0.9 });
      }
      S.ahead();
    });
    // All of them go into it. It opens its eyes.
    word.stopped = true;
    p.armL = p.armR = 'hold';
    await until(S.shotAt - BREATH, now => {
      if (S.waiting && S.shotAt - now <= 440) {
        S.waiting = false;
        const one = S.hold[0], place = emptyPlace(slips, one.foe, S.shotAt + TRAVEL - now);
        if (place) { S.miss = true; one.at = center(place); }
      }
      shake = Math.round(rand(-1, 1) * s);
    });
    props.delete(word); shake = 0;
    p.eyes = 'wide'; p.armL = p.armR = 'reach';
    pulse(me, 'squash');
    await until(S.shotAt - 16);
    // And out of it again, all at once.
    p.eyes = toward; p.armL = p.armR = 'hold';
    size = big; S.heat = 1;
    S.shoots(clockNow());
    pulse(me, 'stretch');
    const { shotAt, leavesAt } = S, lean = foes.length > 1 ? 0 : clamp(near(S.angle - (Math.cos(S.angle) < 0 ? Math.PI : 0)), -1, 1);
    await until(leavesAt + LEAVES, now => {
      const contact = S.turns(now);
      if (contact) {
        contact.asked = true;
        if (!S.miss) hits(contact, S, me, strike);
      }
      kick = 9 * s * Math.sin(Math.PI * 0.5 * part(now, shotAt, 90)) * (1 - 0.6 * part(now, shotAt + 90, 500));
      me.rot = lean * 0.45 * part(now, shotAt - 20, 90) * (1 - part(now, leavesAt, LEAVES));
      shake = now < leavesAt ? Math.round(rand(-1, 1) * s * 0.8) : 0;
      // The longer it goes on, the less of it there is.
      const spent = easeInOut(part(now, shotAt + 200, leavesAt + LEAVES - shotAt - 200));
      size = lerp(big, 1.5 * s, spent); S.heat = 1 - spent; S.dark = 1 - part(now, leavesAt, 600);
      if (now < leavesAt) for (const one of S.order) if (one.struck && one.seen().here && Math.random() < 0.7) fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: one.at.x + rand(-26, 26) * env.S, y: Math.min(floorY(), one.at.y + 8 * env.S), vx: Math.cos(S.angle) * rand(10, 60) * env.S, vy: -rand(20, 70) * env.S, g: 90 * env.S, life: rand(500, 900), size: rand(0.7, 1.4), color: RAINBOW[hueOf(rand(0, RAINBOW.length))], fade: 1 });
    });
    // Nothing is left in it. It gets small, and comes down like a leaf.
    kick = shake = 0; me.rot = 0; S.dark = 0;
    props.add(word);
    word.stopped = false;
    says(AFTER, ink);
    p.eyes = 'closed'; p.armL = p.armR = 'down';
    sized(me, 8, 3, 1);
    const t0 = clockNow(), sinks = S.miss ? 610 : SINKS;
    await until(t0 + sinks, now => {
      const t = part(now, t0, sinks);
      size = lerp(1.5 * s, SMALL * s, Math.min(1, 2.2 * t)); S.ash = Math.min(1, 2.5 * t);
      up = 1 - t * t * (3 - 2 * t); sway = Math.sin(t * 3 * Math.PI) * 11 * s * (1 - t); me.rot = Math.cos(t * 3 * Math.PI) * 0.3 * (1 - t) * Math.min(1, 6 * t);
    });
    sway = 0; me.rot = 0; up = 0; hover();
    p.legs = 'stand'; p.armL = p.armR = 'side';
    scatter(me, me.x, me.y, s, ['#EDE7DF'], 9, 8, 360);
    if (S.miss) { setShape(me, 'normal', 'front'); return; }
    // The last one. It comes running, and has one ray left.
    const q = base.geom(), room = side => (q ? (side > 0 ? Math.min(q.x2, env.W) - me.x : me.x - Math.max(q.x1, 0)) : 0), fits = side => room(side) > 13 * s, side = fits(dir) || !fits(-dir) ? dir : -dir, x = me.x + side * 9 * s, starts = me.x + side * Math.min(46 * s, Math.max(room(side) - 4 * s, 10 * s));
    await until(clockNow() + 90);
    const comes = clockNow();
    await until(comes + 430, now => { const t = part(now, comes, 430), hop = Math.floor(now / 70) % 2; S.late = { pose: !fits(side) ? 'fly' : hop ? 'runA' : 'runB', x: lerp(starts, x, t), y: me.y - hop * s / 2 }; p.eyes = side > 0 ? 'right' : 'left'; });
    S.late.pose = 'ram'; S.late.y = me.y;
    const gives = clockNow();
    await until(gives + 260, now => { S.gift = part(now, gives, 110); S.ash = 1 - part(now, gives + 100, 160); });
    S.gift = 0; S.ash = 0; size = s;
    sized(me, 12, 4, 1);
    pulse(me, 'stretch');
    props.delete(word);
    hover();
    for (let i = 0; i < 4; i++) fx.star(me.x + rand(-7, 7) * s, me.y - rand(2, 8) * s, 480, { owner: me, color: GOLD });
    scatter(me, me.x, me.y - 3 * s, s, RAINBOW, 24, 18, 480);
    // Both of them are glad, and in it goes.
    S.late.pose = 'cheer'; p.eyes = 'center'; p.armL = p.armR = 'up';
    const glad = clockNow();
    await until(glad + 320, now => { S.late.y = me.y - Math.abs(Math.sin((now - glad) / 60)) * 1.5 * s; });
    p.armL = p.armR = 'side';
    const { x: lx } = S.late, jumps = clockNow();
    S.late.pose = 'fly';
    await until(jumps + 200, now => { const t = part(now, jumps, 200); Object.assign(S.late, { x: lerp(lx, me.x, t), y: me.y - 9 * s * Math.sin(Math.PI * Math.min(1, 0.8 * t)), behind: t > 0.6 }); });
    S.late = null;
    pulse(me, 'squash');
    p.eyes = 'closed';
    await wait(130, g);
  } finally {
    props.delete(S);
    props.delete(word);
    takeOff(me, layer);
    for (const one of S.hold) setsDown(one);
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    Object.assign(me, { s, rot: 0, rotAround: 'feet', jump: 0, bob: 0, moving: false });       // (x is where it was up there: a fighter falls from there)
  }
  setShape(me, 'normal', 'front');
}

export default {
  label: 'Ultrathink', ultra: ultrathink,
  clear(me, foe) {
    const side = Math.sign(foe.x - me.x) || 1;
    return foe.y >= floorY() ? [{ side }, { side: -side }] : [{ side }];
  },
};
