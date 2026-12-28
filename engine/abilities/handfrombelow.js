// The hand from below, the last resort of the lord of the dead (fights.js calls ultra). It takes no storm: he taps the ground once with his
// bident. It gets quiet, and a little dark from below. A soul runs off along the floor and draws a line of light behind it, to his foe, and
// there the ground opens. Out of it comes, slowly, finger by finger, a hand of shadow as high as the screen, light only in the cracks between
// its fingers. It stands behind his foe, who is the last one to notice. It comes down, closes, and pulls it under. The ground shuts. For a
// second there is nothing at all: he looks at his nails. Then the ground burps, and his foe is spat out, pale all over, a small soul sitting
// on its head. He whistles it back, and his foe's color returns from its feet up.
//
// ultra(g, targets, strike): the hand is for the first of the targets, each of the others gets a finger of its own. strike(target) is called when it
// is spat out and comes down: from then on whoever called this does with it what it wants (it falls over, it pops), so it can't be under the
// ground any more by then. Against another god (godsclash.js) the hand bends over that one, and where it is struck through it lets go and its fingers sink
// back into the gap, the last one waving; his answer is a fist of shadow. The hand is drawn in shadowhand.js; it, the light and the souls have his outfit's fire (souls.js, fire.js).

import { clockNow, later } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, hash, easeOut, easeInOut, isCurrent, Cancelled } from '../core.js';
import { cast, baseOf, rigOf, setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blendHex, hexToRgb } from '../color.js';
import { layOver, takeOff } from '../look-over.js';
import { fallDown } from '../travel.js';
import { duelOn } from '../duel.js';
import * as fx from '../particles.js';
import { fireOf, flame } from './fire.js';
import { slam } from './warleap.js';
import { weaponOf, itemPx, reachOf, gripAngle, carryAngle, holdAt, fist, along } from './weapons.js';
import { before, flies, middleOf, clash } from './godsclash.js';
import { drawSoul, soulPx, soulBurst, smoke } from './souls.js';
import { handPictures, tipOf } from './shadowhand.js';

const RUNS = 640, OPENS = 460, RISES = 2350, LOOMS = 900, CLOSES = 190, HOLDS = 430, PULLS = 540, SHUTS = 240, NOTHING = 1000, RUMBLES = 260, FLIES = 640;   // ms
const UP = 41, DOWN = -9;              // where its wrist is, up there and closed around somebody (parts of its size over the ground)
const FAR = 120;                       // from the end of its arm to its longest finger's tip (parts)
const LONE = 66, ARCH = 14;            // how long a finger alone is, and half of how far it reaches to the side, closed (parts)
const GAP = 19, NARROW = 21;           // how far the ground opens to either side, for the hand and for a finger (parts)
const DARK = '#04060A', DARKEST = 0.32;
const heightOf = o => (o.shape.bh + o.shape.leg) * o.s;
const part = (t, from, to) => clamp((t - from) / (to - from), 0, 1);
// The ground somebody stands on, how far it goes to either side, or where its feet are.
const groundUnder = o => { const g = o.anchor && baseOf(o.anchor)?.geom?.(); return g ? { y: g.y, x1: g.x1, x2: g.x2 } : { y: o.y, x1: -Infinity, x2: Infinity }; };

// ---------- pale ----------
// Whoever comes back from down there has lost its color, and it returns from its feet up, `ms` long from then on (back()).
const faded = color => {
  if (color[0] !== '#') return color;
  const [r, g, b] = hexToRgb(color), light = Math.round(0.3 * r + 0.59 * g + 0.11 * b), hex = v => v.toString(16).padStart(2, '0');
  return blendHex(`#${hex(light)}${hex(light)}${hex(light)}`, '#DDEBEA', 0.62) + color.slice(7);
};
function paled(o, ms) {
  const top = Math.min(-2, o.rig?.top ?? -(o.shape.bh + o.shape.leg)), t0 = { at: Infinity };
  const layer = { make(own) {
    const look = Object.create(own);
    look.color = (tag, c, r, now, ink) => {
      const color = own.color(tag, c, r, now, ink), up = r < 0 ? r / top : 0;                // (0 at its feet, 1 at the top of its head)
      return up + 0.12 * hash(c, 3, 7) < 1.15 * (clockNow() - t0.at) / ms ? color : faded(color);
    };
    Object.defineProperty(look, 'moves', { get: () => clockNow() < t0.at + ms || own.moves });
    return look;
  } };
  layOver(o, layer);
  return { off: () => takeOff(o, layer), back() { t0.at = clockNow(); later(() => takeOff(o, layer), ms + 60); } };
}

// ---------- the scene ----------
// (Bent over before another god, its wrist is so far on this side of its finger's tip, less where the two stand close.)
const beside = (me, spot, unit) => clamp((Math.abs(spot.x - me.x) - 8 * me.s) / 2, 5 * unit, 27 * unit);
// All there is to see of it but the souls: how dark it is (dark), and for each of his foes a hole in the ground and what comes out of it. What the
// move changes of each: runs (how far the light has got to it), faint (0 to 1, how much of the line has gone out again), open and light (of the gap),
// limb (what the hand is like now, or the finger), flare (when it hit). `hold`: the other god it comes at, whom it won't get to.
function sceneOf(me, foes, { hold = null } = {}) {
  const { W, H } = env, s = me.s, u = Math.max(2, s, Math.ceil(H / 135)), fire = fireOf(me), pictures = handPictures(fire, u);
  const holes = foes.map((foe, i) => {
    const ground = groundUnder(hold ?? foe), tall = clamp(ground.y - 2 * u, 0.62 * H, H), k = tall / u / FAR;
    // (Not right on him, if his foe stands beside him, and not over the edge of the screen.)
    const away = Math.sign(foe.x - me.x) || 1, reach = ARCH * k * u;
    // (A finger stands beside its foe, where there's room for it, and closes over it.)
    const side = foe.x - away * 2 * reach < Math.max(ground.x1, 8 * k * u) || foe.x - away * 2 * reach > Math.min(ground.x2, W - 8 * k * u) ? -away : away;
    const aside = hold ? -Math.sign(hold.x - me.x) * beside(me, foe, k * u) : i ? -side * reach : clamp(24 * k * u - Math.abs(foe.x - me.x), 0, 9 * k * u) * away;
    return { foe, hand: !i, k, away: hold ? Math.sign(hold.x - me.x) || 1 : away, side, aside, runs: 0, faint: 0, open: 0, light: 0, lit: 1, limb: null, flare: -Infinity, x: foe.x, y: ground.y, x1: ground.x1, x2: ground.x2, stays: null };
  });
  const where = hole => {
    if (hole.stays) { const g = hole.stays.ledge?.geom?.(); if (g) Object.assign(hole, { x: g.x1 + hole.stays.dx, y: g.y, x1: g.x1, x2: g.x2 }); return; }
    const foe = hold ?? hole.foe, ground = groundUnder(foe), wide = hole.hand ? 15 * hole.k * u : 0;
    Object.assign(hole, { ...ground, x: hole.again ? foe.x : clamp(hole.foe.x + hole.aside, Math.min(wide, W / 2), Math.max(W - wide, W / 2)) });
  };
  // It stays where it is from now on, on what is under it.
  const stay = hole => { const foe = hold ?? hole.foe, ledge = foe.anchor && baseOf(foe.anchor), g = ledge?.geom?.(); hole.stays = g ? { ledge, dx: hole.x - g.x1 } : {}; };
  const edges = hole => { const w = (hole.hand ? GAP : NARROW) * hole.k * u * hole.open; return [Math.max(hole.x - w, hole.x1), Math.min(hole.x + w, hole.x2)]; };

  // Where the ground opens a second time: right under whoever was pulled down there, at the edge of the screen, too (it is a small gap, and no hand comes out of it).
  const again = hole => { hole.again = true; hole.stays = null; where(hole); stay(hole); };

  // The dark, in steps: the most of it at the bottom, nothing up there.
  function darkness(ctx, a) {
    const n = 16, high = 0.92 * H / n;
    ctx.fillStyle = DARK;
    for (let i = 0; i < n; i++) { ctx.globalAlpha = a * DARKEST * scene.dark * (1 - (i + 0.3) / n) ** 1.15; ctx.fillRect(0, Math.round(H - (i + 1) * high), W, Math.round(H - i * high) - Math.round(H - (i + 1) * high)); }
    ctx.globalAlpha = a;
  }
  // The way of the light: along what he stands on, and, if his foe is on something else, from there on along that.
  function legs(hole) {
    const mine = groundUnder(me), from = me.x + 4 * s * hole.away, turn = clamp(hole.x, mine.x1, mine.x2), same = Math.abs(mine.y - hole.y) < 2;
    if (same) return [[from, hole.x, mine.y]];
    const on = clamp(turn, hole.x1, hole.x2), begin = Math.abs(on - hole.x) > 12 * s ? on : clamp(hole.x - hole.away * 30 * s, hole.x1, hole.x2);
    return [[from, turn, mine.y], [begin, hole.x, hole.y]];
  }
  function line(hole, ctx, now, a) {
    if (hole.runs <= 0 || hole.faint >= 1) return;
    const all = legs(hole), long = all.map(([from, to]) => Math.abs(to - from)), sum = long[0] + (long[1] ?? 0) || 1, step = 3 * s, beat = Math.floor(now / 70);
    let before = 0;
    ctx.globalAlpha = a * (1 - hole.faint ** 2);
    all.forEach(([from, to, y], i) => {
      const dir = Math.sign(to - from) || 1, end = clamp(hole.runs * sum - before, 0, long[i]), begin = clamp(hole.faint * sum - before, 0, long[i]);
      for (let d = begin; d < end; d += step) {
        const n = Math.floor(d / step), w = Math.min(step, end - d), x = Math.round(from + dir * d - (dir < 0 ? w : 0)), h = hash(n, beat, 3);
        ctx.fillStyle = fire[end - d < 8 * step ? 0 : h < 0.35 ? 2 : 1];
        ctx.fillRect(x, Math.round(y - s * (h < 0.3 ? 2 : 1)), Math.ceil(w), s * (h < 0.3 ? 2 : 1));
      }
      before += long[i];
    });
    ctx.globalAlpha = a;
    if (hole.runs < 1) {
      // The soul that draws it: from one surface to the other it goes through the air.
      const at = hole.runs * sum, [from, to, y] = at <= long[0] || !all[1] ? all[0] : all[1], d = at <= long[0] || !all[1] ? at : at - long[0];
      const goal = { x: from + (Math.sign(to - from) || 1) * d, y: y - 5 * s };
      hole.soul ??= { ...goal, trail: [], face: hole.away, ph: 1 };
      const soul = hole.soul;
      soul.trail = [...soul.trail, { x: soul.x, y: soul.y }].slice(-7);
      soul.x = lerp(soul.x, goal.x, 0.5); soul.y = lerp(soul.y, goal.y, 0.35);
      drawSoul(soul, soulPx(me) * 1.5 | 0 || 1, fire, now);
    }
  }
  // The light out of the gap, wider and fainter the higher up, and the gap itself: its far edge.
  function shaft(hole, ctx, now, a) {
    if (hole.open <= 0.02) return;
    const [l, r] = edges(hole), n = 9, high = (hole.hand ? 58 : 30) * hole.k * u / n;
    ctx.fillStyle = fire[2];
    for (let i = 0; i < n && hole.light > 0; i++) {
      const more = i * 1.5 * u * (hole.hand ? 1 : 0.6), y = hole.y - i * high;
      ctx.globalAlpha = a * 0.34 * hole.light * (1 - i / n) ** 1.6 * (0.9 + 0.1 * Math.sin(now / 90 + i));
      ctx.fillRect(Math.round(l - more), Math.round(y - high), Math.round(r - l + 2 * more), Math.round(y) - Math.round(y - high));
    }
    ctx.globalAlpha = a;
    rows(hole, ctx, now, -2, 0);
  }
  // Its rows: dark in the middle, its rim glowing. (The last one is in front of whatever comes out of it.)
  function rows(hole, ctx, now, from, to) {
    const [l, r] = edges(hole), v = Math.max(s, Math.round(u / 2)), beat = Math.floor(now / 80);
    if (r - l < 2 * v) return;
    for (let i = from; i <= to; i++) {
      const inset = Math.min((r - l) / 3, Math.abs(i) * 3 * v), x = Math.round(l + inset), w = Math.round(r - l - 2 * inset), y = Math.round(hole.y + (i - 0.5) * v);
      ctx.fillStyle = i === from && from < 0 ? fire[2] : '#07060B'; ctx.fillRect(x, y, w, v);
      ctx.fillStyle = fire[hash(i, beat, 1) < 0.5 ? 0 : 1]; ctx.fillRect(x, y, 2 * v, v); ctx.fillRect(x + w - 2 * v, y, 2 * v, v);
    }
    if (to === 0 && from === 0) for (let x = Math.round(l), n = 0; x < r; x += 2 * v, n++) { ctx.fillStyle = flame(fire, n, 0, now, 1.4); ctx.fillRect(x, Math.round(hole.y), Math.min(2 * v, r - x), v); }
  }
  // As it hits: light shoots up out of the gap, to the top of the screen.
  function flare(hole, ctx, now, a) {
    const t = (now - hole.flare) / 560;
    if (t < 0 || t >= 1) return;
    const n = hole.hand ? 7 : 3, wide = (hole.hand ? 25 : 12) * hole.k * u, up = easeOut(Math.min(1, t * 3.2));
    for (let i = 0; i < n; i++) {
      const v = n > 1 ? i / (n - 1) * 2 - 1 : 0, w = Math.max(u, Math.round((hole.hand ? 3.4 : 2) * (1 - t) * (1.2 - 0.6 * Math.abs(v))) * u), top = hole.y * up * (1 - 0.45 * Math.abs(v) * hash(i, 2, 9));
      const x = Math.round((hole.x + v * wide) / u) * u - w / 2;
      for (const [more, k, color] of [[2 * u, 0.42, fire[3]], [0, 0.8, fire[i % 2]]]) { ctx.globalAlpha = a * k * (1 - t) ** 1.2; ctx.fillStyle = color; ctx.fillRect(Math.round(x - more), Math.round(hole.y - top), Math.round(w + 2 * more), Math.round(top)); }
    }
    ctx.globalAlpha = a;
  }
  let painted = -Infinity;
  const scene = { kind: 'handfrombelow', owner: me, alpha: 1, u, fire, holes, dark: 0, victims: [], where, stay, again,
    seen: pictures.seen, cols: pictures.cols, size: hole => hole.k * u,                                                  // (one part of the hand's size, in screen pixels)
    draw(now) {
      const { ctx } = env, a = ctx.globalAlpha;
      for (const v of scene.victims) v.show(now);
      if (scene.dark > 0.01) darkness(ctx, a);
      for (const hole of holes) { if (!hole.still) where(hole); shaft(hole, ctx, now, a); }
      if (now - painted >= 30) {
        painted = now;
        pictures.begin();
        for (const hole of holes) if (hole.limb) hole.tips = [pictures[hole.hand ? 'hand' : 'finger']({ ...hole.limb, k: hole.k * (hole.limb.size ?? 1), ground: hole.y, lit: hole.lit }, now)].flat();
        pictures.done();
      }
      for (const hole of holes) flare(hole, ctx, now, a);
      pictures.behind();
    },
    drawFront(now) {
      const { ctx } = env, a = ctx.globalAlpha;
      for (const hole of holes) line(hole, ctx, now, a);
      pictures.ahead();
      for (const hole of holes) if (hole.open > 0.02) rows(hole, ctx, now, 0, 0);
    },
  };
  return scene;
}

// Souls (souls.js) in a size one can see from far away: their squares are `k` screen pixels big.
function soulsOf(me, n, k, back) {
  const fire = fireOf(me), souls = Array.from({ length: n }, (_, i) => ({ x: me.x, y: me.y, alpha: 0, face: 1, ph: i * 1.9, trail: [] }));
  const draw = now => { for (const soul of souls) {
    const last = soul.trail.at(-1);
    if (!last || Math.hypot(soul.x - last.x, soul.y - last.y) > k) soul.trail = [...soul.trail, { x: soul.x, y: soul.y }].slice(-5); else if (Math.random() < 0.3) soul.trail = soul.trail.slice(1);
    drawSoul(soul, k, fire, now);
  } };
  const prop = { kind: 'souls', owner: me, alpha: 1, souls, [back ? 'draw' : 'drawFront']: draw };
  props.add(prop);
  return prop;
}

// ---------- whoever it takes ----------
// Whether it is still its own to be held: not once it does something else, is in somebody's hand, or has gone.
const there = o => !o.held && o.alpha >= 0.5 && cast.includes(o);
// What the move does with one of them. It is shown so right before it is drawn: the one it fights trembles all the while (awe in fights.js).
//   feels, turns: it notices that it has got dark; and turns round.   shade: how much of the hand's shadow lies on it.
//   sink: how far under the ground it is, 1 all of it (under). jump, rot: on its way back out.
// What it has put on it is in `on`, and that is what is taken off again: the numbers up here can be further on than what was drawn last, when it is cut off.
// (Only what is still as it was put on. Anything else is somebody else's by now.)
function victim(me, foe) {
  const gen = foe.gen, tinted = foe.tint, on = {}, put = (key, value) => { foe[key] = on[key] = value; }, off = (key, value) => { if (key in on && foe[key] === on[key]) foe[key] = value; delete on[key]; }, dark = k => c => (c[0] === '#' ? blendHex(c.slice(0, 7), DARK, k) + c.slice(7) : c);
  const v = { foe, feels: false, turns: false, shade: 0, sink: 0, jump: 0, rot: 0, pale: null, done: false, lost: false,
    get mine() { return !v.done && !v.lost && foe.gen === gen && there(foe); },
    // It has left the screen, or does something else: nothing of this is its business any more.
    get gone() { return foe.gen !== gen || foe.held || !cast.includes(foe); },
    show() {
      if (v.done || v.lost) return;
      if (!v.mine) { v.lose(); return; }
      if (v.shade) put('tint', dark(v.shade)); else off('tint', tinted);
      if (v.sink || (v.feels && foe.sink)) put('sink', v.sink < 1 ? v.sink * tallness(foe) : under(foe)); else off('sink', 0);
      if (v.feels) {
        Object.assign(foe.pose, v.jump || v.sink ? { eyes: 'closed', armL: 'up', armR: 'up' } : v.turns ? { eyes: 'up', armL: 'up', armR: 'up' } : { eyes: foe.x < me.x ? 'left' : 'right', armL: 'side', armR: 'side' });
        put('rot', v.rot); foe.rotAround = v.rot ? 'center' : 'feet';
      }
      if (v.jump || (v.feels && foe.jump)) put('jump', v.jump); else off('jump', 0);
    },
    // Not its own any more, or it's over: as if nothing had been.
    lose(fighters = []) {
      v.pale?.off();
      if (v.done || v.lost) return;
      const own = foe.gen === gen, up = on.jump && foe.jump === on.jump ? foe.jump : 0;
      v.lost = true;
      if ('rot' in on && foe.rot === on.rot) foe.rotAround = 'feet';
      off('sink', 0); off('tint', tinted); off('rot', 0); off('jump', 0);
      if (!own) return;
      if (v.feels) Object.assign(foe.pose, { eyes: 'center', armL: 'side', armR: 'side' });
      // (Up in the air on its way back: it falls from there. A fighter does by itself, fights.js: ending.)
      if (!up || !there(foe) || fighters.includes(foe)) return;
      Object.assign(foe, { anchor: null, y: foe.y - up });
      fallDown({ me: foe, n: foe.gen }, { dropped: true }).catch(e => { if (!(e instanceof Cancelled)) console.error(e); });
    } };
  return v;
}

// How much taller than its body it is with all it has on (a hat, ears, a crest), so that all of that goes under with it.
function tallness(foe) { const { shape: { bh, leg } } = foe; return Math.max(1, (2 - rigOf(foe, clockNow()).hatTop) / (bh + leg)); }
// All of it under the ground: so far down that it is below the screen, and with it whatever flies off it (flames, sparks), which nothing would cut off at the ground.
function under(foe) { return tallness(foe) + Math.max(0, env.H - foe.y + 2 * heightOf(foe)) / heightOf(foe); }

// ---------- the move ----------
// The hand, `t` of the way up (0 to 1): the tips of its fingers first, one after the other, then all of it.
const FIRST = [0.34, 0.12, 0, 0.2, 0.46];                                       // when each finger comes, of the first half
function rising(hole, t, now) {
  const { hand } = hole, first = part(t, 0, 0.56), rest = easeInOut(part(t, 0.42, 1));
  hole.limb = hand ? { wrist: lerp(-56, UP, rest) , drops: FIRST.map(at => 34 * (1 - easeOut(part(first, at, at + 0.44)))), closed: FIRST.map((at, i) => 0.2 + 0.07 * Math.sin(now / 260 - i * 0.9) + 0.3 * (1 - part(first, at + 0.2, at + 0.54))), wider: lerp(0.5, 1.15, rest) }
    : { up: LONE * easeInOut(part(t, 0.1, 0.9)), closed: 0.14 + 0.08 * Math.sin(now / 240 + hole.x) + 0.25 * (1 - part(t, 0.3, 0.8)) };
}
// It stands there, over everybody, and drums with its fingers.
function looming(hole, now, t) {
  if (hole.hand) Object.assign(hole.limb, { wrist: UP + Math.sin(now / 420), drops: [0, 0, 0, 0, 0], closed: FIRST.map((_, i) => lerp(0.27 + 0.2 * Math.max(0, Math.sin(now / 105 - i * 0.95)), 0.06, t)), wider: lerp(1.15, 1.3, t) });
  else Object.assign(hole.limb, { up: LONE, closed: lerp(0.3 + 0.08 * Math.sin(now / 160 + hole.x), 0.08, t) });
}
// Down and closed, `t` of the way; it comes nearer to whoever looks, and is a little larger.
function closing(hole, t, from) {
  if (hole.hand) Object.assign(hole.limb, { ahead: t > 0.35, wrist: lerp(from.wrist, DOWN, t * t), closed: from.closed.map((c, i) => lerp(c, i === 4 ? 0.95 : 1, clamp(t * 1.25 - 0.05 * i, 0, 1) ** 1.6)), size: lerp(1, 1.45, t) });
  else Object.assign(hole.limb, { ahead: t > 0.35, closed: lerp(from.closed, 1, t * t), up: lerp(LONE, LONE - 8, t) });
}
// Where that is on the screen.
function placed(scene, hole, lean = 0) {
  const { limb } = hole, unit = scene.size(hole) * (limb.size ?? 1);
  if (hole.hand) Object.assign(limb, { x: hole.x, y: hole.y - limb.wrist * unit, side: hole.away, way: lean });
  else Object.assign(limb, { x: hole.x - hole.side * ARCH * unit, y: hole.y + (LONE - limb.up) * unit, long: LONE, side: hole.side });
}

// `hold`: the first one of these foes is another god (`god`), whose own big attack goes through this one before it lands (godsclash.js).
async function handFromBelow(g, targets, strike, hold = null, god = null) {
  const me = g.me, s = me.s, p = me.pose, foes = targets.filter(Boolean), fighters = duelOn()?.fighters ?? [], fire = fireOf(me);
  const toward = () => (!foes[0] || foes[0].x > me.x ? 'right' : 'left');
  setShape(me, 'normal', 'front');
  const scene = sceneOf(me, foes, { hold: god }), { holes } = scene, victims = scene.victims = hold ? [] : foes.map(foe => victim(me, foe));
  const wisps = soulsOf(me, holes.length ? Math.min(9, 4 + holes.length) : 0, Math.max(soulPx(me), Math.round(scene.u * 0.6)), true), sitters = soulsOf(me, victims.length, s, false);
  // Whispering souls that rise out of the gaps, round whatever comes out of them.
  const whisper = (now, k) => wisps.souls.forEach((soul, i) => {
    const hole = holes[i < 5 ? 0 : i - 4], unit = scene.size(hole), t = (now / 2300 + i * 0.37) % 1, wide = hole.hand ? 21 : 9;
    Object.assign(soul, { x: hole.x + Math.sin(now / 520 + i * 2.1) * wide * unit * (0.6 + 0.5 * t), y: hole.y - (4 + 84 * t) * unit, alpha: k * Math.sin(Math.PI * t), face: Math.cos(now / 520 + i * 2.1) > 0 ? 1 : -1 });
  });
  props.add(scene);
  try {
    // One tap.
    p.eyes = 'closed';
    await wait(220, g);
    p.armR = 'up'; p.eyes = toward();
    await wait(330, g);
    p.armR = 'side';
    pulse(me, 'squash');
    const butt = handPoint(me, 'R');
    fx.burst(butt.x, me.y, s, ['#2A2436', '#3E3550', ...fire.slice(0, 3)], 14, 12, 10, 380);
    // It gets quiet, and dark from below, and off goes the light.
    await animate(RUNS, g, t => { scene.dark = easeOut(t) * 0.75; for (const hole of holes) hole.runs = t * (0.45 + 0.55 * t); });
    for (const hole of holes) { hole.runs = 1; fx.burst(hole.x, hole.y, s, fire.slice(0, 3), 12, 12, 20, 380); }
    await animate(OPENS, g, t => { scene.dark = lerp(0.75, 1, t); for (const hole of holes) Object.assign(hole, { open: easeOut(t), light: t, faint: t }); whisper(clockNow(), t); });
    // Slowly, finger by finger. He has seen it before.
    await animate(RISES, g, t => {
      const now = clockNow();
      for (const hole of holes) { rising(hole, t, now); placed(scene, hole, 0.05 * Math.sin(now / 700) * t); if (Math.random() < 0.35) smoke(me, hole.x + rand(-14, 14) * scene.size(hole), hole.y - s, 1, 3); }
      whisper(now, 1);
      p.eyes = t < 0.45 ? toward() : t < 0.62 ? 'up' : 'closed';
    });
    if (hold) { await bendsOver(g, scene, hold, () => { for (const prop of [scene, wisps]) props.delete(prop); }, k => whisper(clockNow(), k)); return; }
    // There it stands. Everybody has seen it but the one it's for.
    await animate(LOOMS, g, t => {
      const now = clockNow();
      for (const hole of holes) { looming(hole, now, part(t, 0.75, 1)); placed(scene, hole, 0.05 * Math.sin(now / 700) * (1 - t)); }
      whisper(now, 1);
      for (const v of victims) { v.feels = t > 0.08; v.shade = 0.5 * part(t, 0, 0.3); v.turns = t > 0.62; v.rot = 0; }
      p.eyes = t < 0.5 ? 'closed' : toward();
    });
    // Down it comes, and closes.
    const from = holes.map(({ limb }) => ({ ...limb }));
    await animate(CLOSES, g, t => { holes.forEach((hole, i) => { closing(hole, t, from[i]); placed(scene, hole); }); });
    for (const hole of holes) {
      scene.stay(hole);
      hole.flare = clockNow();
      slam(me, hole.x, hole.y, hole.hand ? 2 : 1);
      for (let i = 0; i < (hole.hand ? 26 : 8); i++) fx.emit({ kind: 'square', x: hole.x + rand(-18, 18) * scene.size(hole) * (hole.hand ? 1 : 0.4), y: hole.y - rand(0, 20) * scene.size(hole), vx: rand(-24, 24) * s, vy: -rand(20, 90) * s, g: 50 * s, life: rand(500, 900), size: rand(0.8, 1.8), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
    }
    const fled = wisps.souls.map(({ x, y }) => ({ x, y, way: rand(-1, 1) }));
    await animate(HOLDS, g, t => {
      holes.forEach(hole => { hole.limb.wrist = DOWN + 0.8 * Math.sin(clockNow() / 24) * (1 - t); placed(scene, hole, 0.02 * Math.sin(clockNow() / 31) * (1 - t)); });
      wisps.souls.forEach((soul, i) => Object.assign(soul, { x: fled[i].x + fled[i].way * t * 60 * s, y: fled[i].y - easeOut(t) * 0.7 * env.H, alpha: 1 - t }));
      for (const v of victims) Object.assign(v, { feels: true, turns: true, sink: 0.001 });
    });
    // And under it goes.
    await animate(PULLS, g, t => {
      const k = t * t * (1.4 - 0.4 * t);
      for (const hole of holes) { if (hole.hand) hole.limb.wrist = lerp(DOWN, -48, k); else hole.limb.up = lerp(LONE - 8, 18, k); placed(scene, hole); hole.light = 1 - 0.6 * k; }
      for (const v of victims) { v.sink = Math.max(0.001, easeInOut(part(t, 0.1, 0.7))); v.shade = 0.5; }
    });
    for (const hole of holes) hole.limb = null;
    for (const v of victims) v.sink = 1;
    await animate(SHUTS, g, t => { scene.dark = 1 - easeOut(t); for (const hole of holes) Object.assign(hole, { open: 1 - t * t, light: 0.4 * (1 - t) }); });
    for (const hole of holes) { hole.open = 0; fx.burst(hole.x, hole.y, s, ['#D8CFC2', '#C4B9AA'], 8, 9, 20, 300); }
    pulse(me, 'squash');
    // Nothing. He looks at his nails.
    p.armL = 'reach'; p.eyes = 'left';
    await wait(NOTHING * 0.5, g);
    p.armL = 'crossed'; p.eyes = 'down';                                   // (rubs them on his robe)
    await animate(NOTHING * 0.22, g, t => { me.bob = Math.sin(t * Math.PI * 4) > 0 ? -Math.round(s / 2) : 0; });
    me.bob = 0; p.armL = 'reach'; p.eyes = 'left';
    await wait(NOTHING * 0.28, g);
    // The ground burps.
    p.eyes = toward(); p.armL = 'side';
    // (Not for one that has gone meanwhile, or does something else: there is nobody down there.)
    victims.forEach((v, i) => { if (v.mine) scene.again(holes[i]); });
    await animate(RUMBLES, g, t => victims.forEach((v, i) => Object.assign(holes[i], v.mine ? { open: (0.24 + 0.1 * Math.sin(t * 40)) * t, light: t } : { open: 0, light: 0 })));
    const each = Math.min(120, 520 / Math.max(1, foes.length)), high = foe => clamp(foe.y - heightOf(foe) - 8 * s, 0, 30 * s), all = FLIES + each * Math.max(0, foes.length - 1);
    const out = victims.map(() => false);
    await animate(all, g, t => {
      victims.forEach((v, i) => {
        const { foe } = v, hole = holes[i], k = part(t * all, i * each, i * each + FLIES);
        if (v.done) return;
        if (!v.mine) { v.lose(); Object.assign(hole, { open: 0, light: 0 }); sitters.souls[i].alpha = 0; if (k >= 1) lands(me, v, strike); return; }
        if (k <= 0) return;
        if (!out[i]) {
          out[i] = true;
          v.pale = paled(foe, 1900);
          burps(me, foe.x, hole.y, fire, hole.hand);
        }
        hole.open = 0.34 * (1 - part(k, 0.15, 0.5)); hole.light = 1 - part(k, 0.1, 0.5);
        Object.assign(v, { shade: 0, sink: 0, jump: 4 * high(foe) * k * (1 - k) + 0.001, rot: -hole.away * 2 * Math.PI * k });
        Object.assign(sitters.souls[i], { ...overHead(foe, s, k), alpha: part(k, 0.3, 0.6), face: -hole.away });
        if (k >= 1) lands(me, v, strike);
      });
    });
    victims.forEach(v => lands(me, v, strike));
    // On each head sits a small soul. He whistles.
    const sits = () => victims.forEach((v, i) => {
      const { foe } = v, soul = sitters.souls[i], q = overHead(foe, s, 1);
      if (v.gone || v.lost) { v.lose(); soul.alpha = 0; return; }
      soul.x = lerp(soul.x, q.x, 0.3); soul.y = lerp(soul.y, q.y, 0.3); soul.alpha = there(foe) ? 1 : soul.alpha * 0.9;
    });
    await animate(620, g, sits);
    p.armL = 'head'; p.eyes = 'closed';
    let next = 0;
    await animate(360, g, t => {
      sits();
      if (t < next) return;
      next += 0.3;
      const way = toward() === 'right' ? 1 : -1;
      fx.emit({ kind: 'square', x: me.x + way * 5 * s, y: me.y - 0.55 * heightOf(me), vx: way * rand(12, 18) * s, vy: -rand(5, 10) * s, life: 460, size: 0.7, color: fire[0], fade: 0.9 });
    });
    p.armL = 'side'; p.eyes = toward();
    const seats = sitters.souls.map(({ x, y }) => ({ x, y })), crown = () => ({ x: me.x, y: me.y - heightOf(me) - 2 * s });
    await animate(720, g, t => sitters.souls.forEach((soul, i) => {
      if (victims[i].gone || victims[i].lost) { victims[i].lose(); soul.alpha = 0; return; }
      const k = easeInOut(clamp(t * 1.15 - 0.15 * (i / Math.max(1, seats.length)), 0, 1)), to = crown();
      Object.assign(soul, { x: lerp(seats[i].x, to.x, k), y: lerp(seats[i].y, to.y, k) - Math.sin(Math.PI * k) * 14 * s, face: Math.sign(to.x - seats[i].x) || 1, alpha: Math.min(soul.alpha, k > 0.95 ? 0 : 1) });
    }));
    if (foes.length) soulBurst(me, crown().x, crown().y, 9);
    pulse(me, 'stretch');
    p.eyes = 'closed';
    await wait(240, g);
  } finally {
    for (const prop of [scene, wisps, sitters]) props.delete(prop);
    for (const v of victims) v.lose(fighters);
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    Object.assign(me, { bob: 0, rot: 0 });
  }
}
// ---------- against another god ----------
// It bends over, down at the other one, and is held there, the tip of its longest finger right before that one's body.
const LONGEST = 2;
async function bendsOver(g, scene, hold, gone, whisper) {
  const { me } = g, s = me.s, p = me.pose, [hole] = scene.holes, { foe: spot, away } = hole, unit = scene.size(hole), first = { ...hole.limb };
  const claws = now => first.closed.map((_, i) => (i === LONGEST ? 0.2 : 0.32 + 0.1 * Math.sin(now / 95 - i)));
  // (Its wrist straight over the gap, and it points down as far as it has to for its tip to be where it is wanted.)
  const bent = now => { const like = { side: away, closed: claws(now), wider: 1 }, reach = -tipOf(LONGEST, { ...like }, unit).y, way = away * (Math.PI - Math.asin(clamp(Math.abs(spot.x - hole.x) / reach, 0, 0.9))), tip = tipOf(LONGEST, { ...like, way }, unit); return { ...like, way, x: spot.x - tip.x, y: spot.y - tip.y }; };
  const over = (k, now) => {
    const to = bent(now), like = { closed: to.closed.map((c, i) => lerp(first.closed[i], c, k)), way: lerp(first.way, to.way, k) };
    Object.assign(hole.limb, like, { side: away, wider: 1, x: lerp(first.x, to.x, k), y: lerp(first.y, to.y, k), bend: 0, arm: 150, ahead: k > 0.4 });
  };
  await animate(620, g, t => { looming(hole, clockNow(), 0); placed(scene, hole, 0.05 * Math.sin(clockNow() / 700)); whisper(1); p.eyes = t < 0.5 ? 'closed' : away > 0 ? 'right' : 'left'; });
  Object.assign(first, hole.limb);
  await animate(330, g, t => { over(easeInOut(t), clockNow()); whisper(1); });
  over(1, clockNow());
  await hold.until(g, () => ({ x: spot.x, y: spot.y }), way => {
    const tips = hole.tips ?? [], { x, y } = hole.limb;
    for (let i = 0; i < 64; i++) { const to = tips[i % 5] ?? { x, y }, k = Math.random(); fx.emit({ kind: 'square', x: lerp(x, to.x, k) + rand(-5, 5) * unit, y: lerp(y, to.y, k) + rand(-5, 5) * unit, vx: (rand(-14, 14) + 26 * way[0]) * s, vy: -rand(-6, 30) * s, g: 50 * s, life: rand(420, 800), size: rand(1, 2.4), color: i % 4 ? pick(['#0A0812', '#1C172B', '#40375F']) : scene.fire[1], shrink: true, fade: 0.9 }); }
    gone();
    hold.leaves(letsGo(me, hole, scene));
  }, () => { over(1, clockNow()); whisper(1); });
  const t0 = clockNow();
  p.eyes = 'wide';
  await hold.struck(g, () => { const t = Math.min(1, (clockNow() - t0) / 220); me.rot = -away * 0.1 * t; });
}
// What is left of it: its fingers, sinking back into the gap one after the other. The last one waves. Then the gap closes on it.
const SINKS = 200, WAVES = 900;
function letsGo(me, { x, y, x1, x2, k, away }, { u, fire }) {
  const pictures = handPictures(fire, u), t0 = clockNow(), unit = k * u, last = 2 * GAP / 5, end = 4 * SINKS + WAVES + 260;
  const prop = { kind: 'sinking', owner: me, alpha: 1, draw(now) {
    const t = now - t0;
    if (t >= end + 260) { props.delete(prop); return; }
    pictures.begin();
    for (let i = 0; i < 5; i++) {
      const own = t - 260 - (i === 4 ? 4 * SINKS + WAVES - 260 : i * SINKS), down = easeInOut(clamp(own / 240, 0, 1)), waves = i === 4 && t > 4 * SINKS ? 0.32 * Math.sin((t - 4 * SINKS) / 62) : 0;
      if (down < 1) pictures.finger({ x: x - away * (i - 2) * last * unit, y: y + (22 + 5 * Math.abs(i - 2) + 34 * down) * unit, k, side: waves < 0 ? -1 : 1, long: 52, r: 4.8, closed: i === 4 ? Math.abs(waves) : 0.12, ground: y }, now);
    }
    pictures.done(); pictures.behind();
  }, drawFront(now) {
    const { ctx } = env, open = 1 - clamp((now - t0 - end) / 240, 0, 1), l = Math.max(x - GAP * unit * open, x1), w = Math.min(x + GAP * unit * open, x2) - l, v = Math.max(me.s, Math.round(u / 2));
    if (w <= 0) return;
    ctx.fillStyle = '#07060B'; ctx.fillRect(Math.round(l), Math.round(y - v), Math.round(w), v);
    for (let n = 0; n * 2 * v < w; n++) { ctx.fillStyle = flame(fire, n, 0, now, 1.4); ctx.fillRect(Math.round(l + n * 2 * v), Math.round(y), Math.min(2 * v, Math.round(w - n * 2 * v)), v); }
  } };
  return prop;
}

// His own through another god's: his bident raised, shadow gathering at its prongs, a flick of it, and a fist of shadow flies out of it.
const KNUCKLES = 39;                                       // from its wrist to the front of it (parts)
async function strikesThrough(g, from, foe, hit) {
  const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), weapon = weaponOf(me), a0 = carryAngle(me), reach = reachOf(itemPx(me, weapon)), dir = Math.sign(foe.x - me.x) || me.face || 1;
  const u = Math.max(2, s, Math.ceil(env.H / 135)), pictures = handPictures(fire, u), full = env.H / u / FAR, large = full * clamp(Math.abs(foe.x - me.x) / (62 * full * u), 0.42, 0.95);
  const tip = () => along(me, fist(me), gripAngle(me), reach), closed = [1, 1, 1, 1, 0.95];
  const it = { kind: 'fist', owner: me, alpha: 1, head: null, limb: null, k: 0, draw(now) {
    if (it.limb) { pictures.begin(); pictures.hand(it.limb, now); pictures.done(); pictures.behind(); }
  }, drawFront() { if (it.limb) pictures.ahead(); } };
  setShape(me, 'side', 'side', dir);
  try {
    Object.assign(p, { grip: weapon, eyes: 'wide' });
    const ready = k => {
      holdAt(me, lerp(0, 2.25, k), lerp(a0, 0.35, k));
      me.rot = -dir * 0.12 * k; p.tail = 0.6 * k;
      me.tint = c => (c[0] === '#' ? blendHex(c.slice(0, 7), fire[2], 0.26 * k) + c.slice(7) : c);
      const q = tip();
      for (let i = 0; i < 2; i++) { const a = rand(0, 2 * Math.PI), d = rand(8, 15) * s; fx.emit({ kind: 'square', x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d, vx: -Math.cos(a) * d * 3.2, vy: -Math.sin(a) * d * 3.2, life: 300, size: rand(0.7, 1.5), color: i ? '#1C172B' : pick(fire.slice(0, 3)), fade: 1 }); }
    };
    await animate(420, g, t => ready(easeOut(t)));
    await from.comes(g, () => ready(1));
    await animate(100, g, t => { holdAt(me, lerp(2.25, 1.35, t * t), lerp(0.35, Math.PI / 2, t)); me.rot = dir * lerp(-0.12, 0.12, t); });
    me.tint = null;
    props.add(it);
    await flies(g, tip(), from, foe, at => {
      // (Up to where the two meet it points away from him, whichever way its prongs have to go for that; and it hangs on them by an arm that gets longer. It never begins
      // behind the prongs, or it would hide him while the two attacks stand against each other: there it is closed around the point where they meet.)
      const own = middleOf(me), out = Math.atan2(Math.max((at.x - own.x) * dir, 3 * s) * dir, own.y - at.y), flown = Math.atan2(at.way[0], -at.way[1]);
      const way = lerp(out, flown, clamp((at.t - 1) * 5, 0, 1)), k = large * (at.t < 1 ? lerp(0.2, 0.5, at.t) : lerp(0.5, 1, easeOut(Math.min(1, (at.t - 1) * 1.6)))), x = Math.sin(way), y = -Math.cos(way), unit = k * u;
      const q = tip(), back = Math.min(KNUCKLES * unit, (at.x - q.x) * x + (at.y - q.y) * y), wrist = { x: at.x - x * back, y: at.y - y * back };
      it.head = at;
      it.limb = { ...wrist, k, way, side: dir, closed, bend: Math.atan2(wrist.x - q.x, q.y - wrist.y), arm: Math.hypot(wrist.x - q.x, wrist.y - q.y) / unit, thick: 2.5, ahead: true };
      for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: it.limb.x + rand(-13, 13) * unit, y: it.limb.y + rand(-13, 13) * unit, vx: -x * rand(2, 12) * s, vy: -y * rand(2, 12) * s - rand(0, 6) * s, life: rand(260, 460), size: rand(1, 2), color: i ? pick(['#0A0812', '#1C172B']) : fire[2], shrink: true, fade: 0.8 });
    }, (at, way) => {
      hit(at, way);
      const { x, y, k } = it.limb;
      props.delete(it);
      for (let i = 0; i < 46; i++) fx.emit({ kind: 'square', x: lerp(x, at.x, Math.random()) + rand(-15, 15) * k * u, y: lerp(y, at.y, Math.random()) + rand(-15, 15) * k * u, vx: (rand(-20, 20) + 24 * way[0]) * s, vy: -rand(-10, 34) * s, g: 40 * s, life: rand(380, 720), size: rand(1, 2.2), color: i % 3 ? pick(['#0A0812', '#1C172B', '#40375F']) : pick(fire.slice(0, 3)), shrink: true, fade: 0.9 });
      slam(me, foe.x, foe.y, 1);
    });
    await animate(420, g, t => { me.rot = dir * 0.12 * (1 - t); holdAt(me, 1.35 * (1 - easeInOut(t)), lerp(Math.PI / 2, a0, easeInOut(t))); p.tail = 0.6 * (1 - t); });
  } finally {
    props.delete(it);
    Object.assign(p, { grip: null, wrist: 0, armR: 'side', tail: 0, eyes: 'center' });
    Object.assign(me, { tint: null, rot: 0 });
  }
}

// A little over somebody's head, bobbing.
const overHead = (o, s) => ({ x: o.bbox ? (o.bbox.l + o.bbox.r) / 2 : o.x, y: (o.bbox?.t ?? o.y - heightOf(o)) - 3.5 * s + Math.sin(clockNow() / 190) * 0.5 * s });
// Out it comes: a ring of smoke, a cloud of it, and green sparks.
function burps(me, x, y, fire, large) {
  const { s } = me, n = large ? 22 : 12;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (i + 0.5) / n;
    fx.emit({ kind: 'square', x, y: y - s, vx: Math.cos(a) * 34 * s, vy: -Math.sin(a) * 16 * s, life: 520, size: 1.5, color: i % 3 ? '#4A4263' : fire[2], shrink: true, fade: 0.8 });
    if (i % 2) fx.emit({ kind: 'square', x: x + rand(-3, 3) * s, y: y - s, vx: rand(-9, 9) * s, vy: -rand(26, 64) * s, g: 60 * s, life: rand(420, 760), size: rand(0.7, 1.4), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
  }
}
// It comes down, and is let go of.
function lands(me, v, strike) {
  if (v.done) return;
  const { foe, mine } = v;
  if (mine) {
    Object.assign(v, { jump: 0, rot: 0, shade: 0, sink: 0 });
    v.show();
    Object.assign(foe, { jump: 0, sink: 0 });
    Object.assign(foe.pose, { eyes: 'center', armL: 'side', armR: 'side' });
    slam(me, foe.x, foe.y, 0.5);
    v.pale?.back();
  } else v.lose();
  v.done = true;
  strike(foe);
}

export default {
  label: 'Hand from below',
  meets: { lands: 4950, clash },
  ultra: (g, targets, strike) => handFromBelow(g, targets, strike),
  comes: (g, foe, hold) => handFromBelow(g, [before(foe, g.me)], null, hold, foe),
  through: strikesThrough,
};
