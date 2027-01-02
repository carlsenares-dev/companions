// The stretchy net of the player skins (an attack). It comes out of the same sewing box as their weapons (playersewing.js): a net of
// elastic cord in its own colors with a big button at the end of each cord, folded up in a hoop on a stick. One swing of the hoop and
// off flies the net, opens on its way and is at its biggest as it slaps round the other one. The buttons come down on the ground all
// round it and stay there, and there it is, in full view, with a net round its middle.
//
// It runs, slower and slower, the cords get longer and longer, and back it flies, right into the hoop. So it goes on: off one way as far as the
// cords go and back again, and the skin is over it meanwhile and waits for it on the other side. The third time it goes straight up,
// with the cords behind it from the ground to the sky, and comes down with all they have. Most of the buttons jump off, and it tears
// itself out of the rest. The last button hits the skin on the head.
//
// A pest is caught, runs, is hit once and comes down: gone. In a duel the net is the blow; where it lands on nobody it lies there flat.
// However far the cords reach, whoever is in it stays over what it stands on, and both of them in the picture. Cut short at any moment, the net
// comes apart and is gone at once.

import { clockNow } from '../clock.js';
import { env, animate, wait, clamp, lerp, rand, easeOut, isCurrent } from '../core.js';
import { setShape, snapShape, pulse, rigOf, middleRow, liftOf, hoverBob } from '../companion.js';
import { baseOf } from '../travel.js';
import { duelOn } from '../duel.js';
import { standHere, miteTo, killMite } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { ownColor } from './playerblocks.js';
import { grab, has, put } from './caught.js';
import { ledgeOf, pinned } from './weapons.js';
import { STEEL, WOOD, AIR, DUST, LIT, SHADE, TAU, inHand, hold, comesOut, putAway, paint, press, pound, gust, rush, high, tall, easeIn, smooth, part } from './playersewing.js';

// Each button, from the right to the left: how far beside whoever is in it it lies on the ground (its pixels), and where its cord holds on round
// that one's middle (1: its right side). Nothing lies in front of it, so it is in full view.
const PLACES = [[16.5, 1], [10.5, 0.6], [4.5, 0.2], [-4.5, -0.2], [-10.5, -0.6], [-16.5, -1]], N = PLACES.length;
const WIDE = 20;                 // and so wide is the net beside it
const WAIST = 0.52;              // how high up that is, of all of it
const STICK = 5, HOOP = 11;      // from its hand to the hoop, and how big that is, its pixels
const RUN = 6, OFF = 13, UP = 46; // how far over the net's edge it gets when it runs and when it is hit, and how far up (screen-size pixels)
const PEST = { w: 7, h: 6 };

// ---------- how much room there is ----------
// How far somebody is drawn to the left and right of where its feet are and above that, turned by rot, screen pixels: the box round all of it, upright
// and turned, whichever is further.
function drawn(F, rot = 0, around = F.rotAround) {
  const now = clockNow(), rig = rigOf(F, now), { s } = F, mid = around === 'center' ? middleRow(rig) : 0, cos = Math.cos(rot), sin = Math.sin(rot);
  let c0 = -1, c1 = 1, r0 = -1, r1 = 0, l = 0, r = 0, t = 0;
  for (const [c, row] of rig.px) { c0 = Math.min(c0, c); c1 = Math.max(c1, c + 1); r0 = Math.min(r0, row); r1 = Math.max(r1, row + 1); }
  for (const x of [c0, c1]) for (const y of [r0, r1]) {
    const tx = x * cos - (y - mid) * sin, ty = mid + x * sin + (y - mid) * cos;
    l = Math.max(l, -x, -tx); r = Math.max(r, x, tx); t = Math.max(t, -y, -ty);
  }
  return { l: l * s, r: r * s, up: t * s + liftOf(F) - (F.bob ?? 0) - hoverBob(F, now) };
}
// How high above y its feet can get with all of it in the picture: turned by rot, or (spins) whichever way it is turned.
const headroom = (F, y, rot = 0) => Math.max(0, y - drawn(F, rot).up - F.s);
const spinroom = (F, y) => { let up = 0; for (let k = 0; k < 16; k++) up = Math.max(up, drawn(F, k * TAU / 16, 'center').up); return y - up - F.s; };

// ---------- drawing ----------
const BUTTON = ['..LLL..', '.LMMMM.', 'LMHMHMD', 'LMMMMMD', 'MMHMHMD', '.MMMMD.', '..DDD..'], HALF = BUTTON.length / 2, TONES = { L: 'rgba(255,255,255,0.45)', D: 'rgba(0,0,0,0.3)', H: 'rgba(0,0,0,0.62)' };
function drawButton(me, x, y, u, angle, n) {
  const main = ownColor(me, 'main'), own = ownColor(me, n % 2 ? 'second' : 'bright');
  paint(x, y, angle, u, box => BUTTON.forEach((row, r) => {
    const from = row.search(/[^.]/), wide = row.replaceAll('.', '').length;
    for (const color of [main, own]) box(from - HALF, r - HALF, wide, 1, color);      // (one that has just one color: a lighter shade over it)
    [...row].forEach((k, c) => { if (TONES[k]) box(c - HALF, r - HALF, 1, 1, TONES[k]); });
  }));
}
// A cord from a to b in whole squares of u, its two colors twisted into each other.
function drawCord(me, a, b, u, { sag = 0, wave = 0, turns = 2 } = {}) {
  const { ctx } = env, far = Math.hypot(b.x - a.x, b.y - a.y) || 1, n = Math.min(260, Math.ceil((far + Math.abs(sag)) / (0.8 * u))), at = clockNow() / 24;
  const nx = -(b.y - a.y) / far, ny = (b.x - a.x) / far;
  for (const [color, dashed] of [[ownColor(me, 'main'), false], [ownColor(me, 'bright'), true]]) {
    ctx.fillStyle = color;
    for (let i = 0; i <= n; i++) {
      if (dashed && i % 6 > 2) continue;
      const t = i / n, w = wave ? wave * Math.sin(Math.PI * t) * Math.sin(TAU * turns * t + at) : 0;
      ctx.fillRect(Math.round(lerp(a.x, b.x, t) + nx * w - u / 2), Math.round(lerp(a.y, b.y, t) + ny * w + 4 * sag * t * (1 - t) - u / 2), u, u);
    }
  }
}
// The hoop, its stick in the hand at (x, y): cloth of its own in a wooden ring, with a cross stitched on it.
const ROWS = [5, 7, 9, 11, 11, 11, 11, 11, 9, 7, 5];
function drawHoop(me, x, y, angle, u) {
  const main = ownColor(me, 'main'), bright = ownColor(me, 'bright');
  paint(x, y, angle, u, box => {
    box(-1, -STICK, 2, STICK + 2, WOOD[0]); box(0, -STICK, 1, STICK + 2, WOOD[1]);
    const top = -STICK - HOOP;
    ROWS.forEach((w, r) => box(-w / 2, top + r, w, 1.04, WOOD[0]));
    ROWS.forEach((w, r) => { if (r > 1 && r < HOOP - 2) box(-w / 2 + 1.5, top + r, w - 3, 1.04, main); else if (r === 1 || r === HOOP - 2) box(-1.5, top + r, 3, 1.04, main); });
    for (let i = -2; i <= 2; i++) { box(i * 1.2 - 0.6, top + 5.5 + i * 1.2 - 0.6, 1.2, 1.2, bright); box(i * 1.2 - 0.6, top + 5.5 - i * 1.2 - 0.6, 1.2, 1.2, bright); }
    ROWS.forEach((w, r) => box(w / 2 - 1, top + r, 1, 1.04, WOOD[1]));
    box(-1.5, top - 1.4, 3, 1.6, STEEL[1]); box(0, top - 1.4, 1.5, 1.6, STEEL[2]);
  });
}
// The way the hoop went, from one angle to another (from straight up, toward the other one): a broad sweep, thin at its end.
function sweep(me, from, to, ms = 190) {
  const born = clockNow(), s = me.s, dir = me.face, x = me.x, y = me.y - me.jump - high(me) * 0.55, bright = ownColor(me, 'bright');
  const prop = { kind: 'sweep', owner: null, me, drawFront(now) {
    const age = (now - born) / ms, { ctx } = env;
    if (age >= 1) { props.delete(prop); return; }
    const head = lerp(from, to, Math.min(1, age * 3)), tail = lerp(from, to, clamp(age * 1.5 - 0.5, 0, 1)), n = Math.ceil(Math.abs(head - tail) * 24), cells = new Map();
    // (Each square of it once, or the ones that overlap would show through it as dots.)
    for (let i = 0; i <= n; i++) {
      const t = i / (n || 1), a = lerp(tail, head, t), thick = Math.round(1 + 7 * t);
      for (let j = 0; j < thick; j++) {
        const r = 20 - j;
        const col = Math.round(dir * Math.sin(a) * r), row = Math.round(-Math.cos(a) * r);
        cells.set(col * 100 + row, [col, row, j < 2 ? bright : AIR[j < 4 ? 0 : j < 6 ? 1 : 2]]);
      }
    }
    ctx.globalAlpha = 0.9 * (1 - age * age);
    for (const [col, row, color] of cells.values()) { ctx.fillStyle = color; ctx.fillRect(Math.round(x) + col * s, Math.round(y) + row * s, s, s); }
    ctx.globalAlpha = 1;
  } };
  props.add(prop, me);
  return prop;
}
// What somebody raises who comes down hard: dust to both sides of them, and none in front.
function raises(x, y, s, half) {
  for (const way of [-1, 1]) for (let i = 0; i < 30; i++) {
    const low = i % 2, size = low ? rand(2, 3.6) : rand(1, 2.4), at = half + (size / 2 + rand(0, low ? 9 : 3)) * s;
    fx.emit({ kind: 'square', x: x + way * at, y: y - rand(0.5, low ? 4 : 2) * s, vx: way * (low ? rand(4, 16) : rand(16, 70)) * s, vy: -(low ? rand(0.5, 3) : rand(2, 24)) * s, g: low ? 0 : 46 * s,
      life: low ? rand(600, 1100) : rand(320, 800), size, color: DUST[i % 3], shrink: true, fade: low ? 0.8 : 1 });
  }
}
// Where a blow lands: rays that shoot out all round it, behind the two, so nothing hides what it does. They start outside of w and h (from the
// middle, its pixels), so nobody of the same color gets lost in them. up: only over the ground there.
function smack(x, y, s, size, { up = false, w: wide = 2, h: tall = 2 } = {}) {
  const born = clockNow(), ms = 150 + 50 * size, turn = rand(0, 1), n = up ? 9 : 11;
  const prop = { kind: 'smack', owner: null, x, y, draw(now) {
    const t = (now - born) / ms, { ctx } = env;
    if (t >= 1) { props.delete(prop); return; }
    const e = easeOut(Math.min(1, t * 1.8));
    for (let i = 0; i < n; i++) {
      const a = up ? -Math.PI * (i + 0.5) / n : (i + turn) * TAU / n, clear = Math.min(wide / Math.abs(Math.cos(a) || 1e-6), tall / Math.abs(Math.sin(a) || 1e-6)), long = (i % 2 ? 9 : 14) * size + clear;
      const r1 = lerp(clear, long, e), r0 = lerp(clear, r1, Math.max(0, 1.8 * t - 0.8) ** 0.7);
      for (let r = r0; r < r1; r += 0.9) {
        const k = (r - clear) / (long - clear), w = Math.max(1, Math.round((1 - k) * 3 * Math.sqrt(size))) * s;
        ctx.fillStyle = k > 0.55 ? '#FF8A2B' : k > 0.2 ? '#FFB52E' : '#FFD84A';
        ctx.fillRect(Math.round(x + Math.cos(a) * r * s - w / 2), Math.round(y + Math.sin(a) * r * s - w / 2), w, w);
      }
    }
  } };
  props.add(prop);
  fx.burst(x, y, s, ['#FFFFFF', '#FFF3A0', '#FFD84A'], Math.round(8 * size), 12 * size, 10, 380);
  return prop;
}

// ---------- the net ----------
// home(): the point on the ground it is fixed round; body(): whoever is in it ({ x, y: its feet, w, h: its pixels, s, rot }). First it is a wheel that
// flies (at, r, spin; its buttons are its rim; no r: not out yet), then it wraps round that one (on, from 0 to 1). base: what it lies on; with that
// gone, or with another net by the same one, all of it is gone at once.
const nets = new WeakMap();
function netOf(me, base, home, body) {
  nets.get(me)?.clears();
  const s = me.s, u = Math.max(1, Math.round(s)), loose = [], things = new Set();
  let until = Infinity;
  const net = { kind: 'stretchynet', owner: null, me, base, at: { x: me.x, y: me.y - 1.6 * high(me) }, r: 0, spin: 0, on: 0, wave: 0, shown: true, buttons: PLACES.map(([out, hold], i) => ({ out, hold, n: i, off: null })) };
  nets.set(me, net);
  const lost = () => !!net.base && !net.base.geom();
  // What belongs to it beside the net itself (the swing of the hoop, the rays of a blow).
  net.takes = thing => { if (thing) things.add(thing); };
  net.clears = () => { for (const thing of things) props.delete(thing); net.shown = false; loose.length = 0; props.delete(net); };
  // Cut short: it comes apart, and a moment later there is nothing of it.
  net.fades = (ms = 240) => { net.bursts(0.5); until = Math.min(until, clockNow() + ms); };
  // Where each button is, where its cord holds on, and halfway. (Where what it lies on ends soon, they are closer together.)
  const points = now => {
    const o = home(), b = body(), low = o.y - 3 * u, W = (b.w / 2) * b.s, H = b.h * b.s, cy = b.y - H / 2, cos = Math.cos(b.rot), sin = Math.sin(b.rot), q0 = net.base?.geom();
    const spread = way => (q0 ? clamp((way > 0 ? Math.min(q0.x2, env.W) - o.x : o.x - Math.max(q0.x1, 0)) - W - HALF * u, 0, PLACES[0][0] * s) / (PLACES[0][0] * s) : 1), wide = { 1: spread(1), [-1]: spread(-1) };
    return net.buttons.map((q, i) => {
      const a = -Math.PI / 2 + (i + 0.5) * TAU / N + net.spin, { at, r } = net, rim = { x: at.x + Math.cos(a) * r * s, y: at.y + Math.sin(a) * r * s }, hub = { x: lerp(at.x, rim.x, 0.3), y: lerp(at.y, rim.y, 0.3) };
      const lx = q.hold * W * 0.96, ly = H / 2 - WAIST * H + (1 - q.hold * q.hold) * 1.5 * s, on = { x: b.x + lx * cos - ly * sin, y: cy + lx * sin + ly * cos };
      let pin = { x: o.x + Math.sign(q.out) * W + q.out * wide[Math.sign(q.out)] * s, y: low - (i % 3 === 1 ? u : 0) };      // (the one in the middle lies a bit further back)
      // (A button that has come off: what is left of its cord whips back and hangs down.)
      if (q.off !== null) { const t = clamp((now - q.off) / 170, 0, 1); pin = { x: lerp(pin.x, on.x + Math.sign(q.out) * 3 * s, easeOut(t)), y: Math.min(low, lerp(pin.y, on.y + 4 * s, easeOut(t))) }; }
      const B = { x: lerp(rim.x, pin.x, net.on), y: lerp(rim.y, pin.y, net.on) }, Q = { x: lerp(hub.x, on.x, net.on), y: lerp(hub.y, on.y, net.on) };
      const rest = Math.hypot(Math.abs(q.out) * s + (1 - Math.abs(q.hold)) * W, WAIST * H) * 1.02, far = Math.hypot(B.x - Q.x, B.y - Q.y), sag = net.on === 1 ? clamp(rest - far, 0, 6 * s) * 0.3 : 0;
      return { q, B, Q, sag, M: { x: lerp(Q.x, B.x, 0.52), y: lerp(Q.y, B.y, 0.52) + sag } };
    });
  };
  const links = (list, pairs, more) => { for (const [i, j] of pairs) for (const k of ['Q', 'M']) drawCord(me, list[i][k], list[j][k], u, more); };
  const buttons = (list, now) => { for (const { B, q } of list) if (q.off === null) drawButton(me, B.x, B.y, u, net.spin * 1.5 * (1 - net.on) + net.on * net.wave * 0.08 * Math.sin(now / 21 + q.n), q.n); };
  // (On the ground the buttons are behind everybody, and so is what goes round behind it.)
  net.draw = now => {
    if (lost() || now >= until) { net.clears(); return; }
    if (!net.shown || net.on < 0.5) return;
    const list = points(now);
    links(list, [[N - 1, 0]], { sag: -0.8 * s });
    buttons(list, now);
  };
  // In the air: a rim from button to button, and square meshes in it. It is flatter the further it is down.
  const meshes = list => {
    const c = { x: 0, y: 0 }, r = net.r * 0.88 * s;
    list.forEach(({ B }, i) => { c.x += B.x / N; c.y += B.y / N; drawCord(me, B, list[(i + 1) % N].B, u); });
    for (const a of [net.spin, net.spin + TAU / 4]) for (const k of [-0.5, 0, 0.5]) {
      const long = Math.sqrt(1 - k * k), end = way => ({ x: c.x + (way * long * Math.cos(a) - k * Math.sin(a)) * r, y: c.y + (way * long * Math.sin(a) + k * Math.cos(a)) * r * (1 - net.on) });
      drawCord(me, end(-1), end(1), u);
    }
  };
  net.drawFront = now => {
    if (!props.has(net)) return;
    if (net.shown && net.r) {
      const list = points(now), wave = net.wave * s;
      if (net.on < 0.5) { meshes(list); buttons(list, now); }
      else {
        links(list, PLACES.slice(1).map((_, i) => [i, i + 1]), { sag: 0.5 * s });
        for (const { B, Q, sag, q } of list) drawCord(me, Q, B, u, { sag, wave: wave * (1 + 0.3 * Math.sin(q.n * 2)), turns: 2 });
      }
    }
    flies(now);
  };
  // What has come off it: buttons that jump away and bounce, bits of cord that turn in the air.
  let last = clockNow();
  function flies(now) {
    const dt = Math.min(0.05, (now - last) / 1000), ground = home().y, q = net.base?.geom();
    last = now;
    for (const b of [...loose]) {
      const age = (now - b.born) / b.life, half = b.button ? HALF * u : u;
      if (age >= 1) { loose.splice(loose.indexOf(b), 1); continue; }
      if (b.from) { const to = b.to(); Object.assign(b, { x: lerp(b.from.x, to.x, age), y: lerp(b.from.y, to.y, age) - 4 * b.over * age * (1 - age) }); }
      else {
        b.vy += 150 * s * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y > ground - half && b.y < ground + half && b.vy > 0 && !(q && (b.x < q.x1 || b.x > q.x2))) { b.y = ground - half; b.vy *= -0.45; b.vx *= 0.7; b.turn *= -0.6; }
      }
      b.rot += b.turn * dt;
      env.ctx.globalAlpha = Math.min(clamp((1 - age) * 4, 0, 1), clamp((until - now) / 200, 0, 1));
      if (b.button) drawButton(me, b.x, b.y, u, b.rot, b.n);
      else { const cx = Math.cos(b.rot) * b.long * s, cy = Math.sin(b.rot) * b.long * s; drawCord(me, { x: b.x - cx, y: b.y - cy }, { x: b.x + cx, y: b.y + cy }, u, { sag: 0.8 * s }); }
      env.ctx.globalAlpha = 1;
    }
    if (!net.shown && !loose.length && ![...things].some(thing => props.has(thing))) props.delete(net);
  }
  const jumps = (q, { B }, hard) => {
    loose.push({ button: true, n: q.n, born: clockNow(), life: rand(750, 1000), x: B.x, y: B.y, rot: 0, turn: rand(5, 11) * Math.sign(q.out), vx: (Math.sign(q.out) * rand(10, 26) + q.hold * 14) * hard * s, vy: -rand(38, 62) * hard * s });
    fx.burst(B.x, B.y, s, [STEEL[0], '#FFE38A'], 4, 7, 20, 240);
  };
  // So many of its buttons come off, the outer ones first.
  net.pops = (count, hard = 1) => {
    const list = points(clockNow());
    for (const { q, ...at } of [...list].sort((a, b) => Math.abs(b.q.out) - Math.abs(a.q.out))) if (q.off === null && count-- > 0) { jumps(q, at, hard); q.off = clockNow(); }
  };
  // All of it comes apart. keep: one button, which flies to the point keep() on screen in ms.
  net.bursts = (hard = 1, { keep = null, ms = 200 } = {}) => {
    if (!net.shown) return;
    net.shown = false;
    const list = points(clockNow());
    for (const { q, B, Q, M } of list) {
      if (q.off === null) jumps(q, { B }, hard);
      for (const [a, b] of [[Q, M], [M, B]]) loose.push({ born: clockNow(), life: rand(420, 720), long: rand(1.6, 3), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, rot: rand(0, TAU), turn: rand(-14, 14), vx: (rand(-22, 22) + 12 * Math.sign(q.out)) * hard * s, vy: -rand(20, 58) * hard * s });
    }
    if (!keep) return;
    const near = list.reduce((a, b) => (Math.abs(b.B.x - keep().x) < Math.abs(a.B.x - keep().x) ? b : a)), from = { ...near.Q };
    loose.push({ button: true, n: 1, born: clockNow(), life: ms, from, to: keep, over: 7 * s, x: from.x, y: from.y, rot: 0, turn: 16 });
  };
  props.add(net, me);
  return net;
}

// ---------- whoever is in it ----------
// The same for a pest and for the other one of a duel: where it is from home (across and up, screen pixels), and how it looks there. It never leaves
// what it stands on (base) nor the picture, with nothing of it. free(): how far its middle can go besides, { lo, hi }.
function caughtBy(mite, home, base, free = () => null) {
  const foe = mite.foe, F = foe ?? mite, sh = foe?.shapes.normal, size = foe ? { w: sh.bw, h: sh.bh + sh.leg } : PEST;
  let x = 0, up = 0, rot = 0, steps = 0, ran = 0;
  const body = () => ({ x: F.x, y: F.y - (foe?.jump ?? 0), ...size, s: F.s, rot: foe ? foe.rot : 0 });
  const inside = (at, turned) => {
    const q = base?.geom(), d = foe ? drawn(foe, turned, 'center') : { l: size.w / 2 * F.s, r: size.w / 2 * F.s }, more = free(), rim = 2 * F.s;
    const l = Math.max(Math.max(q?.x1 ?? 0, 0) + d.l + rim, more?.lo ?? -Infinity), r = Math.min(Math.min(q?.x2 ?? env.W, env.W) - d.r - rim, more?.hi ?? Infinity);
    return l <= r ? clamp(at, l, r) : (l + r) / 2;
  };
  const its = { ...size, s: F.s, tall: size.h * F.s, half: (size.w / 2) * F.s, body, get x() { return x; }, get up() { return up; },
    // How far it can go to that side.
    room: way => Math.max(0, way * (inside(home().x + way * 1e5, way * 0.3) - home().x)),
    // How high it can get: as it is, and turning over on the way.
    sky: () => (foe ? headroom(foe, home().y) : home().y - size.h * F.s), spins: () => (foe ? spinroom(foe, home().y) : home().y - size.h * F.s),
    to(nx, nup = 0, nrot = 0, pose = {}) {
      const o = home();
      if (foe && !has(mite)) return;
      if (foe) Object.assign(foe.pose, { armL: 'up', armR: 'up', legs: 'kick', eyes: 'wide', ...pose });
      rot = nrot; x = inside(o.x + nx, rot) - o.x; up = Math.min(nup, foe ? Math.max(0, o.y - drawn(foe, rot, 'center').up - F.s) : nup);
      if (foe) put(mite, { x: o.x + x, y: o.y - up, rot }); else Object.assign(mite, { x: o.x + x, y: o.y - up });
    },
    // It runs for that place, and where it gets no further its legs go on.
    runs(nx, nrot) {
      steps += Math.abs(nx - ran) / F.s; ran = nx;
      if (foe) foe.pose.stride = steps / 2.2;
      its.to(nx, 0, nrot, { armL: 'side', armR: 'side', legs: foe?.view === 'side' ? 'walk' : Math.floor(steps / 3) % 2 ? 'walkA' : 'walkB' });
    },
    // So flat just now.
    flat() {
      if (!foe) return;
      foe.shape = foe.design.shapes ? { ...foe.shapes.squash } : { bw: sh.bw + 3, bh: Math.max(3, Math.round(sh.bh * 0.5)), leg: Math.min(1, sh.leg) };
      foe.nextMorph = clockNow() + 60;
    },
    turns(way) { if (foe?.design.body.side?.art) { setShape(foe, 'side', 'side', way); snapShape(foe); } else if (!foe) mite.face = way; },
  };
  return its;
}

// ---------- the skin ----------
// It stands on that surface, x across, so high over it, its place on it kept: cut short anywhere, that is where it is. All of it is in the picture.
function stands(me, base, x, jump = 0, rot = 0) {
  const q = base?.geom(), d = drawn(me, rot), y = q?.y ?? me.y;
  x = clamp(x, Math.min(d.l, env.W / 2), Math.max(env.W - d.r, env.W / 2));
  Object.assign(me, { x, jump: Math.min(jump, Math.max(0, y - d.up - me.s)), rot, moving: true });
  if (q) { me.y = q.y; me.anchor = { ledge: base, dx: x - q.x1, rest: 'stand' }; }
}
const faces = (me, way) => { setShape(me, 'side', 'side', way); snapShape(me); me.pose.eyes = way > 0 ? 'right' : 'left'; };
// How it holds the hoop: its arm, and where the hoop points.
const OVER = [[2.9, -0.95], [1.4, 1.45]], UNDER = [[0.7, 1.7], [2.75, 0]], BEHIND = [-1.5, -1.4];
const between = (me, held, [a, b], t) => hold(me, held, lerp(a[0], b[0], t), lerp(a[1], b[1], t));

// How far somebody's middle can go from there without getting into a cover of blocks that stands on it (the covers round two beds: playerground.js).
const coversOf = (F, base, x) => duelOn()?.ground?.free(F, base, x) ?? { lo: -Infinity, hi: Infinity };

// The whole fight with whoever is in the net. Where there is no room for it on the far side it stays on this one.
async function bats(g, mite, net, held, home, base, dir, { bend, turns }) {
  const me = g.me, s = me.s, U = env.S, p = me.pose, foe = mite.foe, it = net.holds, last = mite.final === true;
  // How far somebody can go beside the net: to the ends of what it stands on, and not into a cover that stands there (D.ground, playerground.js).
  const ends = () => { const q = base?.geom() ?? { x1: 0, x2: env.W }, { lo, hi } = coversOf(me, base, home().x), l = Math.max(q.x1 + 6 * s, 6 * s, lo), r = Math.min(q.x2 - 6 * s, env.W - 6 * s, hi); return l < r ? [l, r] : [me.x, me.x]; };
  // Its place beside the other one, and whether there is room for it.
  const beside = (me.shapes.side.bw / 2) * s + it.half + 13 * s, place = side => clamp(home().x + side * beside, ...ends()), fits = side => Math.abs(place(side) - home().x) > beside * 0.75;
  // Over it in a somersault, or where there is no room for that up there, low under it. With no room to stand on the other side it stays on this one.
  const near = fits(-dir) || !fits(dir) ? -dir : dir, far = fits(-near) ? -near : near, airy = spinroom(me, home().y), over = Math.min(it.tall + 7 * s, airy), leaps = over > it.tall + s;
  // How far the cords let it go: as far as what it stands on goes. What it doesn't get that way, it gets upwards (so much higher).
  const edge = it.half / U + WIDE * s / U, out = (way, most) => way * Math.min(most * U, it.room(way)), higher = (at, most) => Math.min(14 * U, 0.5 * Math.max(0, most * U - Math.abs(at)));
  const strikes = async (moves, side, x, up, hard) => {
    // The hoop comes round and meets it.
    between(me, held, moves, 0);
    net.takes(sweep(me, moves[0][1], moves[1][1]));
    await animate(70, g, t => { between(me, held, moves, easeIn(t)); me.rot = -side * lerp(-0.18, 0.2, t); it.to(lerp(it.x, x, t), lerp(it.up, up, t), side * 0.3 * (1 - t)); });
    const at = { x: home().x + x + side * it.half * 0.8, y: home().y - up - it.tall * 0.5 };
    if (foe) mite.at = at;
    mite.hit = 1;
    net.takes(smack(at.x, at.y, s, hard));
    net.wave = 1.5;
    if (foe) pulse(foe, 'squash');
    await wait(50, g);
    mite.hit = 0;
  };
  const way = dir, run = way * (edge + RUN) * U;

  // It runs for it. The cords get longer, its steps get slower, and there it goes nowhere. The skin comes after it with the hoop.
  const x0 = me.x, h0 = me.jump + (base?.geom()?.y ?? me.y) - me.y, x1 = place(near), long = Math.hypot(x1 - x0, h0) / s, hop = long > 26 || Math.abs(h0) > 2 * s ? 7 * s : 0;
  turns(Math.sign(x1 - x0) || -near);
  await animate(430, g, t => {
    if (t > 0.12) it.turns(way);
    it.runs(run * (1 - (1 - t) ** 2.4), way * 0.3 * smooth(part(t, 0.1, 0.5)));
    const e = smooth(part(t, 0.05, 0.8));
    stands(me, base, lerp(x0, x1, e), h0 * (1 - e) + 4 * hop * e * (1 - e));
    p.legs = e < 1 ? 'walk' : 'stand'; p.stride = long * e / 2.2;
    if (e === 1 && me.face !== -near) turns(-near);
    hold(me, held, lerp(1.2, OVER[0][0], part(t, 0.3, 1)), lerp(1.6, OVER[0][1], part(t, 0.3, 1)));
  });
  turns(-near);
  let dusts = 0;
  await animate(150, g, t => {
    it.runs(run + way * (8 * t + 0.6 * Math.sin(t * 40)) * s, way * (0.3 + 0.05 * Math.sin(t * 50)));
    if (t > dusts) { dusts += 0.3; fx.emit({ kind: 'square', x: home().x + it.x, y: home().y - s, vx: -way * rand(8, 16) * s, vy: -rand(2, 7) * s, g: 30 * s, life: 300, size: 1.1, color: '#D8CFC2', shrink: true }); }
    net.wave = 0.5; me.rot = near * 0.16 * t; bend(Math.round(2 * t));
  });
  // Back it flies.
  const back = (from, to, ms) => animate(ms, g, t => {
    const e = easeIn(t), x = lerp(from, to, e), w = Math.sign(to - from);
    net.wave = 1.2 * t;
    it.to(x, 3 * s * Math.sin(Math.PI * t), w * 0.45 * Math.sin(Math.PI * part(t, 0, 1)), { legs: 'kick' });
    rush(home().x + x - w * it.half, home().y - it.up - it.tall * 0.5, s, 0, it.h * 0.4, w, 0);
  });
  bend(0);

  if (foe) {
    await back(it.x, near * 2 * s, 130);
    // The first: off it goes, as far as the cords let it, and back; and the skin goes over it.
    await strikes(OVER, near, near * s, 0, 1.25);
    const off = out(-near, edge + OFF), arc = 6 * s + higher(off, edge + OFF);
    await animate(210, g, t => {
      const e = easeOut(t);
      it.to(lerp(near * s, off, e), 4 * arc * t * (1 - t), -near * 0.9 * Math.sin(Math.PI * t));
      net.wave = 1.4 * (1 - t); me.rot = -near * 0.2 * (1 - t); hold(me, held, lerp(OVER[1][0], 2.2, t), lerp(OVER[1][1], 0.4, t));
      bend(Math.round(3 * part(t, 0.5, 1)));
    });
    bend(-1);
    const from = me.x, to = place(far), turn = out(near, edge * 0.5), w = Math.sign(to - from) || -near, low = far !== near && !leaps, flips = low ? 0 : far !== near ? over : airy > 6 * s ? Math.min(8 * s, airy) : 0;
    if (flips) me.rotAround = 'center';
    await animate(340, g, t => {
      const e = smooth(t), bow = Math.sin(Math.PI * t);
      if (flips) stands(me, base, lerp(from, to, e), 4 * flips * t * (1 - t), w * TAU * smooth(part(t, 0.1, 0.9)));
      else { bend(Math.round(6 * bow)); stands(me, base, lerp(from, to, e), 0, w * 0.45 * bow); rush(me.x - w * 5 * s, me.y - 4 * s, s, 0, 3, w, 0); }
      p.legs = 'walk'; p.stride = Math.abs(to - from) / s * e / 2.2; hold(me, held, flips ? 2.9 : -1.2, flips ? -0.6 : -1.5);
      const k = easeIn(part(t, 0, 0.62)), b = part(t, 0.62, 1);
      // (The skin is under it: as high as it gets.)
      it.to(b ? lerp(turn * 0.35, turn, easeOut(b)) : lerp(off, turn * 0.35, k), (low ? tall(me) : 2 * s) * bow, Math.sign(turn) * 0.4 * bow);
      net.wave = 1;
    });
    Object.assign(me, { rotAround: 'feet', rot: 0, jump: 0 });
    turns(-far); p.legs = 'stand';
    bend(2);
    pound(me.x, me.y, s, 0.4);
    // The second, from over here.
    await back(turn, far * 2 * s, 120);
    bend(0);
    await strikes(OVER, far, far * s, 0, 1.5);
    const off2 = out(-far, edge + OFF * 1.2), arc2 = 7 * s + higher(off2, edge + OFF * 1.2);
    await animate(220, g, t => {
      it.to(lerp(far * s, off2, easeOut(t)), 4 * arc2 * t * (1 - t), -far * 1.1 * Math.sin(Math.PI * t));
      net.wave = 1.4 * (1 - t); me.rot = lerp(-far * 0.2, far * 0.12, t);
      hold(me, held, lerp(OVER[1][0], BEHIND[0], t), lerp(OVER[1][1], BEHIND[1], t)); bend(Math.round(4 * t));
    });
    await back(off2, far * s, 170);
  } else {
    hold(me, held, ...BEHIND); bend(3);
    await back(it.x, near * s, 150);
  }

  // The last: from below, and up it goes, the cords behind it. (Close under the top of the screen: off to the side, as far as there is room.)
  const side = foe ? far : near, spins = it.spins(), top = spins > 12 * U ? Math.min(UP * U, spins) : 0, aside = top ? 0 : out(-side, edge + OFF * 1.5), rises = top || Math.min(9 * s, it.sky());
  bend(-2);
  await strikes(UNDER, side, side * s, 0, 1.6);
  rush(home().x, home().y - it.tall, s, it.half / s, it.half / s + 3, 0, -1);
  const from = me.x, aback = clamp(from + side * 6 * s, ...ends());
  let puffs = 0;
  await animate(290, g, t => {
    const e = easeOut(t);
    it.to(lerp(side * s, aside, e), rises * e, side * (top ? -TAU * smooth(t) : -0.5 * Math.sin(Math.PI * t)));
    net.wave = 1.2 * (1 - t) ** 2 + 0.25;
    stands(me, base, lerp(from, aback, smooth(part(t, 0.35, 1))), 4 * 5 * s * t * (1 - t), side * 0.12 * Math.sin(Math.PI * t));
    p.eyes = 'up'; bend(t < 0.3 ? -2 : 0);
    if (t > puffs && t < 0.7) { puffs += 0.16; rush(home().x, home().y - it.up + 2 * s, s, 0, it.half / s, 0, -1); }
  });
  // ... and down it comes, with all the cords have.
  net.wave = 0.6;
  await animate(50, g, t => it.to(aside, rises + U * Math.sin(Math.PI * t), 0));
  await animate(150, g, t => {
    const e = t ** 2.4;
    it.to(lerp(aside, 0, e), rises * (1 - e), 0, { eyes: 'closed' });
    net.wave = 1;
    if (top) { rush(home().x, home().y - it.up - it.tall, s, 0, it.half / s + 1); rush(home().x, home().y - it.up - it.tall, s, it.half / s, it.half / s + 3); }
  });
  const o = home();
  it.to(0);
  if (foe) mite.at = { x: o.x, y: o.y - it.tall * 0.4 };
  if (foe && !last) mite.hit = 1; else { if (!foe) Object.assign(mite, { x: o.x, y: o.y }); killMite(mite); }
  net.takes(smack(o.x, o.y, s, 2.5, { up: true, w: it.half / s + 1, h: it.tall * 0.55 / s }));
  raises(o.x, o.y, s, it.half);
  net.takes(gust(me, o.x, o.y, 1.3));
  if (!foe || last) net.bursts(1.3); else net.pops(4, 1.25);
  net.wave = 2;
  let shaken = 0;
  await animate(foe ? 330 : 260, g, t => {
    if (foe) { it.to(0, 0, 0, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'closed' }); it.flat(); }
    shaken = 4 * 4 * s * part(t, 0, 0.6) * (1 - part(t, 0, 0.6));
    stands(me, base, me.x, shaken, 0);
    hold(me, held, lerp(2.75, 1.1, smooth(t)), lerp(0, 0.5, smooth(t))); p.eyes = side > 0 ? 'left' : 'right'; net.wave = 2 * (1 - t);
  });
  if (!foe || last) return;

  // With a jolt it is out of what is left of it, and a button flies.
  const head = () => ({ x: me.x, y: me.y - me.jump - high(me) - s });
  net.bursts(1.1, { keep: head, ms: 230 });
  fx.burst(o.x, o.y - it.tall * 0.5, s, AIR, 14, 16, 0, 320);
  if (it.sky() > 8 * s) { foe.shape = { ...foe.shapes.stretch }; foe.nextMorph = clockNow() + 120; }
  await animate(230, g, t => it.to(0, 4 * 8 * s * t * (1 - t), 0, { legs: 'spread' }));
  pound(o.x, o.y, s, 0.5);
  // On the head.
  const hit = head();
  net.takes(smack(hit.x, hit.y, s, 0.8));
  await animate(260, g, t => {
    it.to(0, 0, 0, { armL: 'side', armR: 'side', legs: 'stand', eyes: near > 0 ? 'right' : 'left' });
    bend(Math.round(4 * (1 - t))); p.eyes = t < 0.6 ? 'closed' : 'wide'; me.rot = side * 0.3 * Math.sin(Math.PI * t);
  });
}

// ---------- the throw ----------
export default {
  label: 'Stretchy net',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, foe = mite.foe, dir = Math.sign(mite.x - me.x) || 1;
    standHere(me);
    // Down a bit, so many of its pixels: and always as far as it takes to have its arms over its head and still be in the picture.
    const duck = clamp(Math.ceil((tall(me) + 3 * s - me.y) / s), 0, 6), bend = k => press(me, duck ? Math.max(k, 0) + duck : k), turns = way => { faces(me, way); if (duck) bend(0); };
    turns(dir);
    let base = ledgeOf(mite) ?? (me.anchor && baseOf(me.anchor)), net = null, held = null, home = null, ledge = null, done = false, over = false;
    const who = () => mite.foe ?? mite, feet = () => who().y - (who().jump ?? 0), size = () => { const F = who(); return foe ? { w: F.shape.bw, h: F.shape.bh + F.shape.leg } : PEST; }, middle = () => { const F = who(); return { x: F.x, y: feet() - size().h * F.s / 2 }; };
    try {
      const big = Math.max(size().w, size().h) * who().s / s, widest = big / 2 + 9;
      let fixed = null;
      const nobody = { ...middle(), w: 2, h: 2, s, rot: 0 };
      net = netOf(me, base, () => fixed?.() ?? { x: me.x, y: me.y }, () => net.holds?.body() ?? nobody);
      // (In front of the net: folded up, that looks out all round it.)
      held = inHand(g, (hand, angle, u) => drawHoop(me, hand.x, hand.y, angle, u));
      comesOut(g, held, 120).catch(() => {});
      // The hoop goes round over its head, the net in it. (A pest comes along meanwhile.)
      const hoop = () => { const a = held.tilt, r = (STICK + HOOP / 2) * s, h = handAt(me); return { x: h.x + me.face * Math.sin(a) * r, y: h.y - Math.cos(a) * r }; };
      const comes = foe ? null : miteTo(g, mite, roomFor(mite, me.x + dir * 27 * s, (WIDE + 4) * s), 520);
      comes?.catch(() => {});
      let went = 0;
      await animate(foe ? 330 : 620, g, t => {
        const a = TAU * (foe ? 1 : 2) * smooth(t);
        hold(me, held, lerp(1.4, 3.1, easeOut(part(t, 0, 0.4))), 0.9 * Math.sin(a) - 0.9 * part(t, 0.6, 1));
        me.rot = -dir * 0.16 * smooth(part(t, 0.4, 1)); bend(Math.round(2 * part(t, 0.5, 1)));
        net.at = hoop(); net.r = t < 0.1 ? 0 : lerp(1, 7, part(t, 0, 0.3)) + 0.6 * Math.sin(a * 2); net.spin = went += 0.12;
      });
      await comes;
      if (!foe && !mite.alive) return;
      // One swing, and it is off, opening all the way.
      bend(-1);
      net.takes(sweep(me, -0.9, 1.6));
      const from = hoop(), far = Math.hypot(middle().x - from.x, middle().y - from.y) / env.S, spin = net.spin;
      await animate(clamp(far * 5.5, 170, 300), g, t => {
        const to = middle(), e = t * (0.6 + 0.4 * t);
        to.y = Math.min(to.y, feet() - widest * 0.8 * s);        // (over a low one it opens above it, and comes down on it)
        between(me, held, [[3.1, -0.9], [1.3, 1.6]], easeOut(Math.min(1, 2.2 * t))); me.rot = dir * lerp(-0.16, 0.2, Math.min(1, 2 * t));
        net.at = { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - 4 * 3 * s * t * (1 - t) };
        net.r = lerp(7, widest, easeOut(t)); net.spin = lerp(spin, dir * TAU * 2, easeOut(t));
      });
      net.spin = 0; net.r = widest;
      const at = middle();
      // (Where it decides the duel, the last blow is the one that counts: until then it only shakes the other one.)
      if (foe) Object.assign(mite, { at }, mite.final && { flinch: async () => false });
      const caught = foe ? grab(mite) : mite.alive;
      ledge = mite.ledge; base = net.base = ledgeOf(mite) ?? base;
      home = fixed = pinned(mite, who().x);
      net.takes(smack(at.x, at.y, s, caught ? 1.3 : 0.5, { w: size().w * who().s / s / 2 + 1, h: size().h * who().s / s / 2 + 1 }));
      if (!caught) {
        // Flat on the ground, and nobody in it.
        const o = home();
        Object.assign(nobody, { x: o.x, y: o.y });
        p.eyes = 'wide';
        await animate(150, g, t => { net.on = easeIn(t); });
        net.on = 1;
        pound(o.x, o.y, s, 0.6);
        await wait(170, g);
        net.bursts(0.45);
        await putAway(g, held);
        done = over = true;
        return;
      }
      if (foe) mite.still = true; else { mite.hit = 1; mite.ledge = null; }
      const it = net.holds = caughtBy(mite, home, base, () => coversOf(who(), base, home().x));
      // Round it, and the buttons come down on the ground.
      it.to(0);
      if (foe) pulse(foe, 'squash');
      const leans = dir * 0.16;
      await animate(150, g, t => { net.on = easeIn(t); it.to(dir * 2 * s * Math.sin(Math.PI * t), 0, leans * Math.sin(Math.PI * t), { armL: 'side', armR: 'side', legs: 'stand' }); me.rot = dir * 0.2 * (1 - t); });
      net.on = 1; net.wave = 1;
      mite.hit = 0;
      for (const [out] of PLACES) fx.emit({ kind: 'square', x: home().x + Math.sign(out) * it.half + out * s, y: home().y, vx: out * s, vy: -rand(5, 12) * s, g: 40 * s, life: 320, size: 1.3, color: '#D8CFC2', shrink: true });
      pound(home().x, home().y, s, 0.7);
      await bats(g, mite, net, held, home, base, dir, { bend, turns });
      done = true;
      await putAway(g, held);
      me.rot = 0;
      if (!foe) await wait(260, g);
      over = true;
    } finally {
      if (!over) net?.fades();
      if (held) props.delete(held);
      if (!foe && mite.alive && ledge && !done) Object.assign(mite, { ledge, hit: 0, dx: mite.x - (ledge.geom()?.x1 ?? 0) });
      if (isCurrent(g)) {
        Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
        setShape(me, 'normal', 'front'); snapShape(me);
      }
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, moving: false });
    }
  },
};
// Where its hand is as it holds its arm now (the drawing of this frame comes later).
const handAt = me => ({ x: me.x + me.face * Math.sin(me.pose.armR) * 5 * me.s, y: me.y - me.jump - high(me) * 0.55 + Math.cos(me.pose.armR) * 5 * me.s });
// A place for a pest to be caught in, with room for the net round it.
const roomFor = (mite, x, half) => { const q = mite.ledge?.geom(); return q && q.x2 - q.x1 > 2 * half ? clamp(x, q.x1 + half, q.x2 - half) : x; };
