// A charm in a duel, for the player skins: a tiny golden figure of itself on a cord round its neck, from the start on. The blow that would
// beat it breaks the charm instead, once: the little figure flies up, stands behind it as large as life, all of gold, and bursts into its
// squares, and it is on its feet again with a single hit left. The other one leaps back and can't believe it. A big attack is over first.
//
// It helps only where nobody else does: a friend on the way, a last stand and what a god has settled come before it (engine/fights.js asks
// `saves` after them). Not an ability itself.

import { clockNow } from '../clock.js';
import { env, animate, clamp, lerp, rand, pick, easeOut, hash } from '../core.js';
import { putAt, resetPose, setShape, snapShape } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { colorOf } from '../pixels.js';
import { props } from '../stage.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { ownColor } from './playerblocks.js';
import { GOLD, SPARKS, gilded, glints } from './gilded.js';
import { lastSeen } from './miss.js';
import { TAU, gust, high, part, pound, press, smooth, tall as tallOf } from './playersewing.js';

const SMALL = 0.31;                              // the charm: so large, of its own size
const OFF = 1e6;                                 // (longer than any of this can take, ms)
const RISES = 260, STANDS = 330, BURSTS = 900;   // ms: the figure of gold comes up, stands there, and flies apart
const AMAZED = 620;

// ---------- the figure ----------
// It as it stands there facing you, square by square in gold: [column, row, color], its first row and its middle.
const figures = new WeakMap();
function figureOf(me) {
  const look = me.look, was = figures.get(me);
  if (was?.look === look) return was;
  const design = look.design || me.design, sh = me.shapes.normal, squares = new Map();
  for (const [c, r, tag, ink] of buildCompanion(design, { legs: 'stand', armL: 0.35, armR: 0.35, eyes: 'center', ...sh, outfit: { body: 'none', head: 'none' }, eyeColors: look.eyes, extra: look.extra, view: 'front', face: 1 }, 0).px) {
    const color = colorOf(tag, c, r, 0, look, ink);
    if (color[0] === '#') squares.set(c + ',' + r, [c, r, gilded(color)]);
  }
  const px = [...squares.values()], cols = px.map(([c]) => c), made = { look, px, top: Math.min(...px.map(([, r]) => r)), mid: (Math.min(...cols) + Math.max(...cols) + 1) / 2 };
  figures.set(me, made);
  return made;
}
// All of it at (x, y), where its feet are, with squares of u.
function drawFigure({ px }, x, y, u, light = 0) {
  const { ctx } = env;
  for (const [c, r, color] of px) { ctx.fillStyle = color; ctx.fillRect(x + c * u, y + r * u, u + 0.4, u + 0.4); }
  if (light) { const a = ctx.globalAlpha; ctx.globalAlpha = a * light; ctx.fillStyle = '#FFFBE6'; for (const [c, r] of px) ctx.fillRect(x + c * u, y + r * u, u + 0.4, u + 0.4); ctx.globalAlpha = a; }
}

// ---------- at its neck ----------
function necklace(me) {
  let last = null, swing = 0, speed = 0, glint = clockNow() + 600;
  const cord = { kind: 'charm', owner: null, me, x: me.x, y: me.y, drawFront(now) {
    if (me.alpha < 0.5 || !me.rig) { last = null; return; }
    // (It swings with how it moves.)
    const s = me.s, dt = last ? clamp((now - last.t) / 1000, 0.001, 0.05) : 0.016, vx = last ? clamp((me.x - last.x) / dt / s, -90, 90) : 0;
    speed += (-swing * 130 - speed * 7 - vx * 0.9) * dt; swing = clamp(swing + speed * dt, -1.1, 1.1);
    last = { t: now, x: me.x };
    const Y = me.y - me.jump + me.bob, { pivot } = putAt(me, me.rig, me.x, Y), { ctx } = env, side = me.view === 'side', { bw, bh, leg } = me.shape;
    const neck = -(leg + bh * 0.38), x0 = side ? me.face * bw * 0.34 : 0, half = side ? bw * 0.3 : bw * 0.3, low = neck + bh * 0.1;
    const fig = figureOf(me), u = SMALL * s;
    ctx.save();
    ctx.translate(me.x, pivot); ctx.rotate(me.rot); ctx.translate(0, Y - pivot);
    // The cord: from both sides of its neck down to the loop, in its own colors.
    const line = (ax, ay, bx, by, n) => { for (let i = 0; i <= n; i++) { ctx.fillStyle = i % 2 ? '#FFF1A0' : ownColor(me, 'main'); ctx.fillRect(lerp(ax, bx, i / n) * s - s * 0.3, lerp(ay, by, i / n) * s - s * 0.3, s * 0.6, s * 0.6); } };
    if (side) line(x0 - me.face * half, neck, x0, low, 5); else { line(-half, neck, 0, low, 6); line(half, neck, 0, low, 6); }
    ctx.translate(x0 * s, low * s); ctx.rotate(swing * 0.8 - me.rot * 0.6);
    ctx.fillStyle = GOLD[3]; ctx.fillRect(-0.45 * s, -0.4 * s, 0.9 * s, 0.9 * s);
    drawFigure(fig, -fig.mid * u, 0.3 * s - fig.top * u, u);
    ctx.restore();
    cord.x = me.x + x0 * s; cord.y = Y + low * s;
    if (now > glint) { glint = now + rand(900, 1700); fx.star(cord.x + rand(-1, 1) * s, cord.y + rand(0, 4) * s, 380, { color: SPARKS[1] }); }
  } };
  props.add(cord, me);
  return cord;
}

// ---------- it breaks ----------
// Behind it: the figure of gold comes up out of the charm, as large as life and more, in turning rays, stands there and bursts. In front:
// rings of gold, and the squares of it, that rain down and go on glittering. It stays where it happened, and belongs to nobody.
function breaks(me, from) {
  const s = me.s, fig = figureOf(me), born = clockNow(), top = tallOf(me), tall = -fig.top, u0 = SMALL * s, u1 = s * 1.75;
  const burst = RISES + STANDS, alive = now => now - born < burst + BURSTS, sizeNow = t => lerp(u0, u1, easeOut(part(t, 0, RISES))) * (1 + 0.05 * Math.sin(t / 45) * part(t, RISES, RISES + 60));
  // (Behind it wherever that goes in the duel, until it bursts: that stays where it was, and so does all of it once somebody has taken it from there.)
  let x = me.x, ground = me.y;
  const seen = lastSeen(me), goes = now => { const q = seen(); if (q.here && now - born < burst && q.alpha >= 0.5) { x += (q.x - x) * 0.3; if (!q.jump || me.anchor) ground = q.y; } };
  const feet = t => lerp(from.y + tall * u0 * 0.5, ground + 1.5 * s, smooth(part(t, 0, RISES)));
  const rays = { kind: 'charmrays', owner: null, me, x, y: ground, draw(now) {
    if (!alive(now)) { props.delete(rays); return; }
    goes(now);
    const t = now - born, { ctx } = env, a = ctx.globalAlpha, up = part(t, 40, RISES + 80), gone = part(t, burst, burst + 420), cy = ground - top * 0.6, far = 38 * s * easeOut(up) * (1 + 0.5 * gone);
    for (let i = 0; i < 12; i++) {
      const angle = TAU * i / 12 + t / 1500, long = far * (i % 2 ? 1 : 0.72);
      for (let d = 7 * s; d < long; d += 2.1 * s) {
        const w = (0.7 + 2.6 * d / (38 * s)) * s;
        ctx.globalAlpha = a * (1 - gone) * 0.7 * (1 - 0.75 * d / long);
        ctx.fillStyle = GOLD[i % 2 ? 3 : 4];
        ctx.fillRect(Math.round(x + Math.cos(angle) * d - w / 2), Math.round(cy + Math.sin(angle) * d - w / 2), Math.ceil(w), Math.ceil(w));
      }
    }
    ctx.globalAlpha = a;
    if (t < burst) drawFigure(fig, x, feet(t), sizeNow(t), t < RISES ? 0.5 : 0.9 * part(t, burst - 110, burst));
  } };
  const shards = { kind: 'charmburst', owner: null, me, x, y: ground, drawFront(now) {
    if (!alive(now)) { props.delete(shards); return; }
    const t = now - born, { ctx } = env, a = ctx.globalAlpha, cy = ground - top * 0.55;
    // Rings of gold, one after the other.
    for (const [at, color, wide] of [[0, SPARKS[0], 26], [90, SPARKS[2], 34], [burst, SPARKS[1], 46], [burst + 90, GOLD[3], 60]]) {
      const k = (t - at) / 420;
      if (k <= 0 || k >= 1) continue;
      const r = wide * s * easeOut(k), n = 44;
      ctx.globalAlpha = a * (1 - k) * 0.95; ctx.fillStyle = color;
      for (let i = 0; i < n; i++) { const q = s * (1.5 - 0.7 * k), angle = TAU * i / n; ctx.fillRect(x + Math.cos(angle) * r - q / 2, cy + Math.sin(angle) * r * 0.92 - q / 2, q, q); }
    }
    // The squares it was made of, each on a way of its own.
    const b = (t - burst) / 1000;
    if (b > 0) for (let i = 0; i < fig.px.length; i++) {
      const [c, r, color] = fig.px[i], h = hash(i, 3, 7), life = 0.5 + 0.38 * hash(i, 5, 7), k = b / life;
      if (k >= 1) continue;
      const px = x + (c + 0.5) * u1 + (c + 0.5) * (9 + 16 * h) * s * easeOut(k) * 0.42, py = Math.min(ground - s * 0.4, ground + (r + 0.5) * u1 - (24 + 40 * h) * s * b + 0.5 * 190 * s * b * b), q = u1 * (1 - 0.65 * k);
      ctx.globalAlpha = a * (k > 0.7 ? (1 - k) / 0.3 : 1);
      ctx.fillStyle = Math.floor(now / 60 + i) % 6 ? color : '#FFFFFF';
      ctx.fillRect(px - q / 2, py - q / 2, q, q);
    }
    ctx.globalAlpha = a;
    // (And glitter all over the place, as long as it lasts.)
    if (now > shards.next) { shards.next = now + 45; const w = lerp(8, 26, part(t, 0, 900)); fx.star(x + rand(-w, w) * s, cy + rand(-w, w * 0.7) * s, rand(300, 520), { color: pick(SPARKS), core: '#FFFFFF' }); }
  }, next: born };
  props.add(rays, me); props.add(shards, me);
  fx.burst(from.x, from.y, s, SPARKS, 34, 26, 30, 760);
  return shards;
}

export function charm({ D, me, f, foe, o, tell }) {
  if (D.gods || D.favor?.god || (D.favor && D.favor.winner !== me)) return null;      // (settled before it began that it loses, or by a god: it couldn't help)
  let state = 'worn', cord = necklace(me), stare = 0, size = me.s, shine = null, thrown = null, recoils = null, holds = null, off = false;
  // The time of the duel waits for all of this: when it is up, it is up once it stands there again. (Put off by so much and back by as much, each
  // for itself: the other one's charm can break at the same moment.)
  const waits = () => { off = true; D.endAt += OFF; }, goesOn = () => { if (off) D.endAt = Math.max(D.endAt - OFF, clockNow()); off = false; };
  // The shine on its own body as it gets up: gold, and back to its own colors.
  const golden = ms => { const t0 = clockNow(); return c => { const k = (clockNow() - t0) / ms; return k >= 1 || c[0] !== '#' ? c : Math.floor(k * 14) % 3 === 0 && k > 0.35 ? c : gilded(c); }; };
  function bursts() {
    const at = { x: cord.x, y: cord.y };
    props.delete(cord);
    breaks(me, at);
    state = 'broken'; stare = clockNow() + 1500;
    tell.used = true;
    D.calm = Math.max(D.calm, clockNow() + 1900);
    // (Its last resort, if this is the moment for it, waits until it has seen this.)
    if (o.ultra && !D.ultra) { holds = { ultra: o.ultra, until: clockNow() + 1000 }; o.ultra = null; }
  }
  const lets = () => { if (holds) o.ultra = holds.ultra; holds = null; };
  // The big attack that has struck it is over: it is where that left it, all there again, and once everybody has been let go of, the charm
  // breaks. There is one big attack in a duel, and it was that.
  function letGo(now = false) {
    const U = D.ultra;
    if (state === 'struck' && !U?.on) {
      state = 'left';
      Object.assign(me, { alpha: 1, sink: 0, chute: 0, rot: 0, rotAround: 'feet', bob: 0, s: size, x: clamp(me.x, 8 * size, env.W - 8 * size) });
      resetPose(me);
      setShape(me, 'normal', 'front'); snapShape(me);
    }
    if (state !== 'left' || (!now && ((D.support && U && !U.released) || !me.anchor))) return;
    if (U && !U.on) D.ultra = null;
    f.ultra = o.ultra = null;
    Object.assign(cord, { x: me.x, y: me.y - me.jump - high(me) * 0.5 });
    bursts();
  }
  // Thrown back by the blow, all in gold, down on its feet with a deep knee bend, and as the figure bursts it springs up again, arms wide.
  async function standsAgain(g) {
    const s = me.s, p = me.pose, by = thrown?.from ?? foe, away = Math.sign(me.x - by.x) || 1, far = (thrown ? 17 : 0) * env.S, { step, face } = D.support ?? {};
    state = 'up'; thrown = null;
    resetPose(me);
    setShape(me, 'normal', 'front'); snapShape(me);
    me.rotAround = 'center';
    me.tint = shine = golden(RISES + STANDS + 700);
    try {
      p.eyes = 'closed'; p.armL = p.armR = 2.1; p.legs = 'spread';
      const j0 = me.jump, high = far ? 9 : 4;
      let done = 0;
      await animate(RISES + 60, g, t => {
        const x = away * far * easeOut(t);
        step?.(D, me, x - done); done = x;
        p.legs = 'spread';
        me.jump = j0 * (1 - t) + 4 * high * s * t * (1 - t); me.rot = away * 0.5 * Math.sin(Math.PI * t);
      });
      Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' });
      press(me, 6); pound(me.x, me.y, s, 0.6); p.legs = 'stand'; p.armL = p.armR = 0.35;
      await animate(STANDS - 60, g, t => { press(me, 6 - Math.round(2 * Math.sin(Math.PI * t))); me.rot = 0.02 * Math.sin(t * 60); });
      me.rot = 0;
      press(me, -2); p.eyes = 'wide';
      gust(me, me.x, me.y, 1.1);
      await animate(400, g, t => { me.jump = 4 * 11 * s * t * (1 - t); p.armL = p.armR = lerp(0.35, 2.6, easeOut(Math.min(1, 2 * t))); p.legs = 'spread'; });
      me.jump = 0; p.legs = 'stand';
      press(me, 2); pound(me.x, me.y, s, 0.6);
      await animate(100, g, () => {});
      setShape(me, 'normal', 'front');
      glints(me.x, me.y - high * s, s, 9, 9);
      face?.(me, foe);
      await animate(140, g, t => { p.armL = p.armR = lerp(2.6, 0.2, t); });
    } finally { Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' }); goesOn(); }
    resetPose(me);
    // (It is up, but not steady yet. The other one sees that, and comes first.)
    const now = clockNow();
    f.next = Math.max(f.next, now + 1300); f.open = now + 900;
    o.next = Math.min(o.next, now + 250); D.calm = Math.min(D.calm, now + 200);
  }
  // The other one: back in one leap, and it stares.
  async function amazed(g) {
    const it = g.me, p = it.pose, s = it.s, { step, face, mark } = D.support, away = Math.sign(it.x - me.x) || 1;
    stare = 0;
    face(it, me);
    p.eyes = 'wide';
    mark(it, BANG);
    let done = 0;
    it.rotAround = 'feet';
    try {
      await animate(330, g, t => {
        const x = away * 17 * env.S * easeOut(t);
        step(D, it, x - done); done = x;
        Object.assign(p, { armL: 'up', armR: 'up', legs: it.view === 'side' ? 'walk' : 'spread', eyes: 'wide' });
        it.jump = 4 * 7 * s * t * (1 - t); it.rot = away * 0.16 * Math.sin(Math.PI * t);
      });
      it.jump = 0; it.rot = 0; p.legs = 'stand';
      await animate(AMAZED, g, t => { it.rot = away * 0.08 * (1 - t) + 0.02 * Math.sin(t * 50) * (1 - t); p.armL = p.armR = lerp(1.9, 0.3, smooth(part(t, 0.5, 1))); p.eyes = t > 0.72 && t < 0.8 ? 'closed' : 'wide'; });
    } finally { it.jump = 0; it.rot = 0; Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' }); }
  }
  return {
    frame() {
      if (!D.ultra) size = me.s;
      if (clockNow() > holds?.until) lets();
      letGo();
      // (The blow goes through, and right after that the other one is off: nothing more comes of that attack.)
      if (clockNow() > recoils?.at) { if (o.act === recoils.act && !D.ultra) recoils.act.cut = true; recoils = null; }
      // (What the blow does to it is part of how it gets up again.)
      if (state === 'broken' && f.hurt) { thrown = f.hurt; f.hurt = null; }
    },
    // The blow that would have decided it. Without S it is a big attack: that runs to its end first.
    saves(S) {
      if (state !== 'worn') return false;
      waits();
      if (!S) {
        state = 'struck';
        Object.assign(f, { max: f.max - f.hp + 2, hp: 1 });
        glints(cord.x, cord.y, me.s, 10, 4);
        return true;
      }
      // (It costs as much as it does, and one is left. What is still to come of that attack goes past where it stood.)
      const power = S.power ?? 1;
      Object.assign(f, { max: f.max - f.hp + 2, hp: power + 1 });
      S.freeze(); S.die();
      if (o.act) recoils = { act: o.act, at: clockNow() + 120 };
      bursts();
      return true;
    },
    must() {
      letGo();
      return state === 'broken' && me.anchor ? ['stands again', standsAgain, true] : null;
    },
    asks() {
      letGo();
      return stare > clockNow() && D.support && foe.anchor && foe.alpha >= 0.5 ? ['is amazed', amazed, true] : null;
    },
    undo(attack) {
      lets();
      if (attack || state === 'over') return;
      if (D.live()) letGo(true);
      goesOn();
      if (props.delete(cord) && state === 'worn' && me.alpha >= 0.5) fx.star(cord.x, cord.y, 300);
      if (shine && me.tint === shine) me.tint = null;
      state = 'over';
    },
  };
}
