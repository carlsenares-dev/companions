// The hand from below, the last resort of the lord of the dead (fights.js calls ultra). It takes no storm: he taps the ground once with his
// bident. It gets quiet, and a little dark from below. A soul runs off along the floor and draws a line of light behind it, to his foe, and
// there the ground opens. Out of it comes, slowly, finger by finger, a hand of shadow as high as the screen, light only in the cracks between
// its fingers. It stands behind his foe, who is the last one to notice. It comes down and closes, light shoots up to the top of the screen and
// the ground cracks, and it pulls its catch under. The ground shuts. For a second there is nothing at all. He looks at his nails. Then the
// ground burps, and his foe is spat out, head over heels and pale all over, a small soul sitting on its head. He whistles it back, and his foe's
// color returns from its feet up.
//
// Each extra target gets a finger. They come back one at a time. The blow is the grab; whoever it got goes down only once it is back up.
// If it gets nobody (the other god has got away, or somebody saves his foe), it opens again and sinks. shadowhand.js paints it in the colors of
// his fire.

import { doing } from '../records.js';
import { clockNow, later } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { baseOf, rigOf, spotPoint, setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blendHex, hexToRgb } from '../color.js';
import { layOver, takeOff } from '../look-over.js';
import { holding } from './footing.js';
import { duelOn } from '../duel.js';
import * as fx from '../particles.js';
import { fireOf, flame } from './fire.js';
import { slam } from './warleap.js';
import { drawSoul, soulPx } from './souls.js';
import { handPictures } from './shadowhand.js';
import { emptyPlace, lastSeen, room } from './miss.js';

const RUNS = 640, OPENS = 460, RISES = 2350, LOOMS = 900, CLOSES = 190, HOLDS = 430, PULLS = 540, SHUTS = 240, NOTHING = 1000, RUMBLES = 260, FLIES = 640;   // ms
const UP = 41, DOWN = -9;              // where its wrist is, up there and closed around somebody (parts of its size over the ground)
const FAR = 120;                       // from the end of its arm to its longest finger's tip (parts)
const LONE = 66, ARCH = 14;            // how long a finger alone is, and half of how far it reaches to the side, closed (parts)
const GAP = 19, NARROW = 21;           // how far the ground opens to either side, for the hand and for a finger (parts)
const DARK = '#04060A', DARKEST = 0.32;
const heightOf = o => (o.shape.bh + o.shape.leg) * o.s;
const part = (t, from, to) => clamp((t - from) / (to - from), 0, 1);
// The ground somebody stands on, how far it goes to either side, or where its feet are.
const groundUnder = (o, anchor = o.anchor) => { const g = anchor && baseOf(anchor)?.geom?.(); return g ? { y: g.y, x1: g.x1, x2: g.x2 } : { y: o.y, x1: -Infinity, x2: Infinity }; };

// ---------- pale ----------
// Whoever comes back from down there has lost its color, and it returns from its feet up, `ms` long from then on (back()).
const faded = color => {
  if (color[0] !== '#') return color;
  const [r, g, b] = hexToRgb(color), light = Math.round(0.3 * r + 0.59 * g + 0.11 * b), hex = v => v.toString(16).padStart(2, '0');
  return blendHex(`#${hex(light)}${hex(light)}${hex(light)}`, '#DDEBEA', 0.62) + color.slice(7);
};
function paled(o, shape, ms) {
  const top = Math.min(-2, o.rig?.top ?? -(shape.bh + shape.leg)), t0 = { at: Infinity };
  const pale = new Map();
  const layer = { make(own) {
    const look = Object.create(own);
    look.color = (tag, c, r, now, ink) => {
      const color = own.color(tag, c, r, now, ink), up = r < 0 ? r / top : 0;                // (0 at its feet, 1 at the top of its head)
      if (up + 0.12 * hash(c, 3, 7) < 1.15 * (clockNow() - t0.at) / ms) return color;
      if (!pale.has(color)) pale.set(color, faded(color));
      return pale.get(color);
    };
    Object.defineProperty(look, 'moves', { get: () => clockNow() < t0.at + ms || own.moves });
    return look;
  } };
  layOver(o, layer);
  doing(o)?.event?.layers.push([o, layer]);
  return { off: () => takeOff(o, layer), back() { t0.at = clockNow(); later(() => takeOff(o, layer), ms + 60); } };
}

// ---------- the scene ----------
// All there is to see of it but the souls: how dark it is (dark), and for each of his foes a hole in the ground and what comes out of it. What the
// move changes of each: runs (how far the light has got to it), faint (0 to 1, how much of the line has gone out again), open and light (of the gap),
// limb (what the hand is like now, or the finger), flare (when it hit), anchor (where its foe stood when it was taken).
function sceneOf(me, foes) {
  const { W, H } = env, s = me.s, u = Math.max(2, s, Math.ceil(H / 135)), fire = fireOf(me), pictures = handPictures(fire, u);
  const holes = foes.map((foe, i) => {
    const ground = groundUnder(foe), tall = clamp(ground.y - 2 * u, 0.62 * H, H);
    // Keep the great hand as tall as the screen. In a crowd give the other
    // gaps a share of the width each, with room for their fingers to curl.
    const unit = i ? Math.min(tall / FAR, Math.max(s, W / foes.length / (2 * NARROW))) : tall / FAR;
    const k = unit / u;
    // (The hand closes right where its foe stands, even at the edge.)
    const away = Math.sign(foe.x - me.x) || 1, reach = ARCH * k * u;
    // (A finger stands beside its foe, where there's room for it, and closes over it.)
    const side = foe.x - away * 2 * reach < Math.max(ground.x1, 8 * k * u) || foe.x - away * 2 * reach > Math.min(ground.x2, W - 8 * k * u) ? -away : away;
    const aside = i ? -side * reach : 0;
    return { foe, hand: !i, k, away, side, aside, runs: 0, faint: 0, open: 0, light: 0, limb: null, flare: -Infinity, x: foe.x, y: ground.y, x1: ground.x1, x2: ground.x2, stays: null };
  });
  const where = hole => {
    if (hole.stays) { const g = hole.stays.ledge?.geom?.(); if (g) Object.assign(hole, { x: g.x1 + hole.stays.dx, y: g.y, x1: g.x1, x2: g.x2 }); return; }
    const foe = hole.foe, ground = groundUnder(foe, hole.anchor);
    Object.assign(hole, { ...ground, x: hole.again ? foe.x : foe.x + hole.aside });
  };
  // It stays where it is from now on, on what is under it.
  const stay = hole => { const anchor = hole.anchor ?? hole.foe.anchor, ledge = anchor && baseOf(anchor), g = ledge?.geom?.(); hole.stays = g ? { ledge, dx: hole.x - g.x1 } : {}; };
  const edges = hole => { const w = (hole.hand ? GAP : NARROW) * hole.k * u * hole.open; return [Math.max(hole.x - w, hole.x1), Math.min(hole.x + w, hole.x2)]; };

  // Where the ground opens a second time: right under whoever was pulled down there, at the edge of the screen, too (it is a small gap, and no hand comes out of it).
  const again = hole => { hole.again = true; hole.stays = null; where(hole); stay(hole); };

  // The dark, in steps: the most of it at the bottom, nothing at the very top. (So whoever stands on a high window is in it, too.)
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
  const scene = { kind: 'handfrombelow', owner: me, aboveFloor: true, alpha: 1, u, fire, holes, dark: 0, victims: [], where, stay, again,
    seen: pictures.seen, cols: pictures.cols, size: hole => hole.k * u,                                                  // (one part of the hand's size, in screen pixels)
    draw(now) {
      const { ctx } = env, a = ctx.globalAlpha;
      for (const v of scene.victims) v.show(now);
      if (scene.dark > 0.01) darkness(ctx, a);
      for (const hole of holes) { where(hole); shaft(hole, ctx, now, a); }
      if (now - painted >= 30) {
        painted = now;
        pictures.begin();
        for (const hole of holes) if (hole.limb) pictures[hole.hand ? 'hand' : 'finger']({ ...hole.limb, k: hole.k * (hole.limb.size ?? 1), ground: hole.y }, now);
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
  const prop = { kind: 'souls', owner: me, aboveFloor: true, alpha: 1, souls, [back ? 'draw' : 'drawFront']: draw };
  props.add(prop);
  return prop;
}

// ---------- whoever it takes ----------
// The blow is the grab, and nobody goes down in there: the duel waits with that until the ground has given it back. A fighter has a grip on it,
// one that only watched its hit noted for its run, and a friend that came to help goes on in awe until it is among the struck. What this gives lets go of it.
function hold(duel, foe) {
  const fighter = duel.f.get(foe), attack = duel.ultra;
  if (fighter) {
    const grip = fighter.heldBy = { still: true, done: false, from: attack.by };
    return () => { grip.done = true; if (fighter.heldBy === grip) fighter.heldBy = null; };
  }
  const run = attack.runs.get(foe);
  if (duel.watchHits?.get(run) === attack) {
    duel.watchHits.delete(run);
    // (Is the duel over by then, it only gets back on its feet: recover in fight-help.js.)
    return () => { if (duel.live() && duel.watchRuns.get(foe) === run) duel.watchHits.set(run, attack); else attack.struck.delete(foe); };
  }
  if (duel.help?.me === foe) { attack.struck.delete(foe); return () => { if (duel.live()) attack.struck.add(foe); }; }
}
// A blow on the ground of `power` at (x, y). Everybody near him starts at it (slam), but not whoever the hand was after and didn't get: that one
// has a pose of its own by now. (Whoever is in somebody's hand is passed over, so for this moment they are.)
function shake(me, victims, x, y, power) {
  const spared = victims.filter(v => v.lost).map(({ foe }) => ({ foe, held: foe.held }));
  for (const { foe } of spared) foe.held = true;
  slam(me, x, y, power, false, true);
  for (const { foe, held } of spared) foe.held = held;
}
// What the move does with one of them. It is shown so right before it is drawn.
//   feels, turns: it notices that it has got dark; and turns round.   shade: how much of the hand's shadow lies on it.
//   sink: how far under the ground it is, 1 all of it (under).   fly, turn: on its way back out, how high up (0 to 1) and how far round.
// It is held from an accepted blow on (grabbed) until it is back on its feet (lands). Only what is still as it was put on is taken off again:
// the scene can go away between moving and painting, and anything else is somebody else's by now.
function victim(me, foe, strike, hole, soul, scene) {
  const at = lastSeen(foe), on = duelOn(), duel = on?.ultra?.targets.includes(foe) ? on : null;
  // The painter asks for every square. Mix each color once while the shade stays the same.
  const colors = new Map();
  const tinted = foe.tint;
  let tint, sunk, spun, home, shade, free;
  function dark(c) {
    if (c[0] !== '#') return c;
    if (!colors.has(c)) colors.set(c, blendHex(c, DARK, shade) + c.slice(7));
    return colors.get(c);
  }
  function uncover() {
    if (tint && foe.tint === tint) foe.tint = tinted;
    if (sunk && foe.sink === sunk) {
      foe.sink = 0;
      // The old box may be far below a window which covers the returning body.
      if (foe.bbox?.t > env.H) foe.bbox = null;
    }
    if (spun && foe.rot === spun) Object.assign(foe, { rot: 0, rotAround: 'feet' });
    tint = sunk = spun = null;
  }
  // The place where it was taken, wherever its window has got to by now. Null once that has gone.
  const mark = () => (home.anchor ? spotPoint(foe, home.anchor) : home);
  const v = { foe, at, feels: false, turns: false, shade: 0, sink: 0, fly: 0, turn: 0, out: false,
    get mine() { return !v.done && !v.lost && !v.gone && foe.alpha >= 0.5; },
    get gone() { return !at().here; },
    show() {
      if (v.lost) return;
      if (v.gone) { v.lose(); return; }
      if (v.done || !v.feels) return;
      if (!v.mine) { v.lose(); return; }
      if (!v.claimed) { strike.claim?.(foe); v.claimed = true; }
      if (home) {
        const spot = mark();
        if (!spot) { v.lose(); return; }                                   // (nothing left to come out of)
        Object.assign(foe, { x: spot.x, y: spot.y - v.fly * clamp(spot.y - heightOf(foe) - 8 * me.s, 0, 30 * me.s) });
      }
      if (v.shade) {
        if (v.shade !== shade) { shade = v.shade; colors.clear(); }
        foe.tint = tint = dark;
      }
      if (v.sink) foe.sink = sunk = v.sink < 1 ? v.sink * tallness(foe) : under(foe);
      if (v.out) Object.assign(foe, { rot: spun = v.turn, rotAround: 'center' });
      Object.assign(foe.pose, v.out || v.sink ? { eyes: 'closed', armL: 'up', armR: 'up' } : v.turns ? { eyes: 'up', armL: 'up', armR: 'up' } : { eyes: foe.x < me.x ? 'left' : 'right', armL: 'side', armR: 'side' });
    },
    // The fist is shut. Whoever it doesn't get (somebody saves it, or it isn't its own any more) has its own color back in this very frame, and
    // nothing of the blow is drawn on it.
    grabbed() {
      uncover();
      if (!strike(foe) || !v.mine) { v.lose(); return false; }
      home = { x: foe.x, y: foe.y, anchor: foe.anchor, moving: foe.moving };
      hole.anchor = foe.anchor;
      free = duel && hold(duel, foe);
      Object.assign(foe, { moving: true, anchor: null });
      return true;
    },
    // The ground burps, and out it comes, without its color and head over heels, `k` of the way.
    spat(k) {
      if (!v.out) {
        v.out = true;
        v.sink = v.shade = 0;
        uncover();
        holding(foe, me);
        v.pale = paled(foe, foe.shape, 1900);
        burps(me, foe.x, hole.y, fireOf(me), hole.hand);
      }
      Object.assign(v, { fly: 4 * k * (1 - k), turn: -hole.away * 2 * Math.PI * k });
      Object.assign(soul, overHead(foe, me.s), { alpha: part(k, 0.3, 0.6), face: -hole.away });
    },
    // A cut leaves its actual feet for the duel to land. Outside a duel the strip puts it back on its mark.
    release() {
      uncover();
      if (!v.gone) {
        if (v.claimed) Object.assign(foe.pose, { eyes: 'center', armL: 'side', armR: 'side' });
        const spot = home && mark();
        if (spot && (!duel || !v.fly)) Object.assign(foe, { x: spot.x, y: spot.y, anchor: home.anchor, moving: home.moving });
        else if (home && !duel) Object.assign(foe, { anchor: null, moving: home.moving });   // (its window has gone: nothing left to stand on)
      }
      free?.();
    },
    lose() {
      if (v.lost) return;
      v.lost = true;
      soul.alpha = 0;
      v.pale?.off();
      if (v.done) return;
      if (!hole.stays) hole.stays = {};
      if (hole.again) hole.open = hole.light = 0;
      v.release();
    },
    lands() {
      if (v.done || v.lost) return;
      if (!v.mine) { v.lose(); return; }
      v.fly = 0;
      v.release();
      v.done = true;
      shake(me, scene.victims, foe.x, foe.y, 0.5);
      v.pale.back();
    },
  };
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
function closing(hole, t, from, size) {
  if (hole.hand) Object.assign(hole.limb, { ahead: t > 0.35, wrist: lerp(from.wrist, DOWN, t * t), closed: from.closed.map((c, i) => lerp(c, i === 4 ? 0.95 : 1, clamp(t * 1.25 - 0.05 * i, 0, 1) ** 1.6)), size: lerp(1, size, size < 1 ? easeOut(part(t, 0, 0.35)) : t) });
  else Object.assign(hole.limb, { ahead: t > 0.35, closed: lerp(from.closed, 1, t * t), up: lerp(LONE, LONE - 8, t) });
}
// It has got nobody: it opens again and sinks, `t` of the way (from: how it was, closed), and the gap shuts over it.
const LETS_GO = 810;                   // ms
function lettingGo(scene, hole, t, from) {
  const { limb } = hole, opens = easeOut(part(t, 0.04, 0.52)), falls = part(t, 0.24, 1);
  if (hole.hand) Object.assign(limb, { closed: from.closed.map(c => lerp(c, 0.16, opens)), wrist: DOWN + 5 * Math.sin(t * Math.PI) - 85 * falls ** 2, size: lerp(from.size, from.size * 0.55, opens) });
  else Object.assign(limb, { closed: lerp(from.closed, 0.16, opens), up: lerp(from.up, -8, falls ** 2) });
  placed(scene, hole, -0.12 * hole.away * Math.sin(t * Math.PI));
  hole.light = 1 - falls;
  hole.open = 1 - part(t, 0.7, 1);
}
// Where that is on the screen.
function placed(scene, hole, lean = 0) {
  const { limb } = hole, unit = scene.size(hole) * (limb.size ?? 1);
  if (hole.hand) Object.assign(limb, { x: hole.x, y: hole.y - limb.wrist * unit, side: hole.away, way: lean });
  else Object.assign(limb, { x: hole.x - hole.side * ARCH * unit, y: hole.y + (LONE - limb.up) * unit, long: LONE, side: hole.side });
}

const STAYS = () => null;              // (nobody gets away)
async function handFromBelow(g, targets, strike, slips = STAYS) {
  const me = g.me, s = me.s, p = me.pose, foes = targets.filter(Boolean), fire = fireOf(me);
  const toward = () => (!foes[0] || holes[0].x > me.x ? 'right' : 'left');
  setShape(me, 'normal', 'front');
  const scene = sceneOf(me, foes), { holes } = scene;
  const wisps = soulsOf(me, holes.length ? Math.min(9, 4 + holes.length) : 0, Math.max(soulPx(me), Math.round(scene.u * 0.6)), true), sitters = soulsOf(me, foes.length, s, false);
  const victims = scene.victims = foes.map((foe, i) => victim(me, foe, strike, holes[i], sitters.souls[i], scene));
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
    scatter(me, butt.x, me.y, ['#2A2436', '#3E3550', ...fire.slice(0, 3)], 14, 12, 10, 380);
    // It gets quiet, and dark from below, and off goes the light.
    await animate(RUNS, g, t => { scene.dark = easeOut(t) * 0.75; for (const hole of holes) hole.runs = t * (0.45 + 0.55 * t); });
    for (const hole of holes) { hole.runs = 1; scatter(me, hole.x, hole.y, fire.slice(0, 3), 12, 12, 20, 380); }
    await animate(OPENS, g, t => { scene.dark = lerp(0.75, 1, t); for (const hole of holes) Object.assign(hole, { open: easeOut(t), light: t, faint: t }); whisper(clockNow(), t); });
    // Slowly, finger by finger. He has seen it before.
    await animate(RISES, g, t => {
      const now = clockNow();
      for (const hole of holes) { rising(hole, t, now); placed(scene, hole, 0.05 * Math.sin(now / 700) * t); if (Math.random() < 0.35) puffs(me, hole.x + rand(-14, 14) * scene.size(hole), hole.y - s); }
      whisper(now, 1);
      p.eyes = t < 0.45 ? toward() : t < 0.62 ? 'up' : 'closed';
    });
    // There it stands, and drums with its fingers. Everybody has seen it but the one it's for: it gets dark round that one, and then it looks up. (One
    // that may get away isn't touched before that is settled, `last` ms from here.)
    const may = slips && slips !== STAYS && foes.length === 1, last = LOOMS + CLOSES - 460;
    let asked = false, missed = false;
    await animate(LOOMS, g, t => {
      const now = clockNow();
      const ms = t * LOOMS;
      if (may && !asked && ms >= last) {
        asked = true;
        const place = emptyPlace(slips, foes[0], LOOMS + CLOSES - ms);
        if (place) {
          missed = true;
          victims.length = 0;
          foes[0] = place;
          Object.assign(holes[0], { foe: place, x: place.x, y: place.y, stays: {} });
        }
      }
      for (const hole of holes) { looming(hole, now, part(t, 0.75, 1)); placed(scene, hole, 0.05 * Math.sin(now / 700) * (1 - t)); }
      whisper(now, 1);
      for (const v of victims) Object.assign(v, may ? { feels: ms >= last, shade: 0.5 * part(ms, last, last + 150), turns: ms > last + 100 } : { feels: t > 0.08, shade: 0.5 * part(t, 0, 0.3), turns: t > 0.62 });
      p.eyes = t < 0.5 ? 'closed' : toward();
    });
    // Down it comes, and closes.
    const from = holes.map(({ limb }) => ({ ...limb }));
    // The fingers come to the front while the leap is still under way.
    // Allow for the spread thumb and the distance still to go on either side.
    // In a crowd the fist has to fit between the other fingers as it comes forward.
    const space = holes.length ? env.W / holes.length / (2 * ARCH * scene.size(holes[0])) : 1;
    const size = missed ? Math.min(1.45, room() / (40 * scene.size(holes[0]))) : clamp(space, 1, 1.45);
    await animate(CLOSES, g, t => { holes.forEach((hole, i) => { closing(hole, t, from[i], size); placed(scene, hole); }); });
    // The fist is shut. That is the blow, and everybody is asked for before any of it is drawn.
    for (const hole of holes) if (!hole.stays) scene.stay(hole);
    const shut = holes.map(({ limb }) => ({ ...limb })), took = holes.filter((_, i) => victims[i]?.grabbed()), empty = holes.filter(hole => !took.includes(hole));
    if (empty.length && !took.length) {
      p.eyes = 'wide';
      pulse(me, 'squash');
      await animate(LETS_GO, g, t => {
        holes.forEach((hole, i) => lettingGo(scene, hole, t, shut[i]));
        whisper(clockNow(), 1 - easeOut(part(t, 0.04, 0.52)));
        scene.dark = 1 - part(t, 0.24, 1);
        p.eyes = t < 0.6 ? 'wide' : 'down';
      });
      return;
    }
    // (A fist or a finger that got nobody goes its own way meanwhile.)
    const others = ms => { for (const hole of empty) lettingGo(scene, hole, part(ms, 0, LETS_GO), shut[holes.indexOf(hole)]); };
    for (const hole of took) {
      hole.flare = clockNow();
      shake(me, victims, hole.x, hole.y, hole.hand ? 2 : 1);
      for (let i = 0; i < (hole.hand ? 26 : 8); i++) fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: hole.x + rand(-18, 18) * scene.size(hole) * (hole.hand ? 1 : 0.4), y: hole.y - rand(0, 20) * scene.size(hole), vx: rand(-24, 24) * s, vy: -rand(20, 90) * s, g: 50 * s, life: rand(500, 900), size: rand(0.8, 1.8), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
    }
    const fled = wisps.souls.map(({ x, y }) => ({ x, y, way: rand(-1, 1) }));
    await animate(HOLDS, g, t => {
      for (const hole of took) { if (hole.hand) hole.limb.wrist = DOWN + 0.8 * Math.sin(clockNow() / 24) * (1 - t); placed(scene, hole, 0.02 * Math.sin(clockNow() / 31) * (1 - t)); }
      others(t * HOLDS);
      wisps.souls.forEach((soul, i) => Object.assign(soul, { x: fled[i].x + fled[i].way * t * 60 * s, y: fled[i].y - easeOut(t) * 0.7 * env.H, alpha: 1 - t }));
      for (const v of victims) Object.assign(v, { feels: true, turns: true, sink: 0.001 });
    });
    // And under it goes.
    await animate(PULLS, g, t => {
      const k = t * t * (1.4 - 0.4 * t);
      for (const hole of took) { if (hole.hand) hole.limb.wrist = lerp(DOWN, -48, k); else hole.limb.up = lerp(LONE - 8, 18, k); placed(scene, hole); hole.light = 1 - 0.6 * k; }
      others(HOLDS + t * PULLS);
      for (const v of victims) { v.sink = Math.max(0.001, easeInOut(part(t, 0.1, 0.7))); v.shade = 0.5; }
    });
    for (const hole of holes) hole.limb = null;
    for (const v of victims) v.sink = 1;
    await animate(SHUTS, g, t => { scene.dark = 1 - easeOut(t); for (const hole of took) Object.assign(hole, { open: 1 - t * t, light: 0.4 * (1 - t) }); });
    for (const hole of holes) hole.open = 0;
    for (const hole of took) scatter(me, hole.x, hole.y, ['#D8CFC2', '#C4B9AA'], 8, 9, 20, 300);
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
    const each = Math.min(120, 520 / Math.max(1, foes.length)), all = FLIES + each * Math.max(0, foes.length - 1);
    await animate(all, g, t => {
      victims.forEach((v, i) => {
        const hole = holes[i], k = part(t * all, i * each, i * each + FLIES);
        if (v.done || v.lost) return;
        if (!v.mine) { v.lose(); return; }
        if (k <= 0) return;
        v.spat(k);
        Object.assign(hole, { open: 0.34 * (1 - part(k, 0.15, 0.5)), light: 1 - part(k, 0.1, 0.5) });
        if (k >= 1) v.lands();
      });
    });
    for (const v of victims) v.lands();
    if (!victims.some(v => v.done && !v.lost)) return;
    // On each head sits a small soul. He whistles.
    const sits = () => victims.forEach((v, i) => {
      const place = v.at();
      if (!place.here || v.lost) { v.lose(); return; }
      const soul = sitters.souls[i], q = overHead(place, s);
      soul.x = lerp(soul.x, q.x, 0.3); soul.y = lerp(soul.y, q.y, 0.3); soul.alpha = place.alpha >= 0.5 ? 1 : soul.alpha * 0.9;
    });
    await animate(620, g, sits);
    p.armL = 'head'; p.eyes = 'closed';
    let next = 0;
    await animate(360, g, t => {
      sits();
      if (t < next) return;
      next += 0.3;
      const way = toward() === 'right' ? 1 : -1;
      fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: me.x + way * 5 * s, y: me.y - 0.55 * heightOf(me), vx: way * rand(12, 18) * s, vy: -rand(5, 10) * s, life: 460, size: 0.7, color: fire[0], fade: 0.9 });
    });
    p.armL = 'side'; p.eyes = toward();
    const seats = sitters.souls.map(({ x, y }) => ({ x, y })), crown = () => ({ x: me.x, y: me.y - heightOf(me) - 2 * s });
    await animate(720, g, t => sitters.souls.forEach((soul, i) => {
      if (victims[i].gone || victims[i].lost) { victims[i].lose(); soul.alpha = 0; return; }
      const k = easeInOut(clamp(t * 1.15 - 0.15 * (i / Math.max(1, seats.length)), 0, 1)), to = crown();
      Object.assign(soul, { x: lerp(seats[i].x, to.x, k), y: lerp(seats[i].y, to.y, k) - Math.sin(Math.PI * k) * 14 * s, face: Math.sign(to.x - seats[i].x) || 1, alpha: Math.min(soul.alpha, k > 0.95 ? 0 : 1) });
    }));
    if (victims.some(v => !v.lost && !v.gone)) scatter(me, crown().x, crown().y, fire.slice(0, 3), 9, 8, -6, 380);
    pulse(me, 'stretch');
    p.eyes = 'closed';
    await wait(240, g);
  } finally {
    for (const prop of [scene, wisps, sitters]) props.delete(prop);
    for (const v of victims) v.lose();
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    Object.assign(me, { bob: 0, rot: 0 });
  }
}
// A little over somebody's head, bobbing.
const overHead = (o, s) => ({ x: o.bbox ? (o.bbox.l + o.bbox.r) / 2 : o.x, y: (o.bbox?.t ?? o.y - heightOf(o)) - 3.5 * s + Math.sin(clockNow() / 190) * 0.5 * s });
function scatter(me, x, y, colors, n, speed, gravity, life) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), v = rand(0.4, 1) * speed * me.s;
    fx.emit({ kind: 'square', owner: me, aboveFloor: true, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      g: gravity * me.s, life: rand(0.7, 1.1) * life, size: rand(0.5, 0.9), color: colors[i % colors.length], shrink: true, fade: 1 });
  }
}
// A wisp of shadow off something, drifting up.
function puffs(me, x, y) {
  const { s } = me;
  fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: x + rand(-3, 3) * s, y: y + rand(-3, 3) * s * 0.6, vx: rand(-3, 3) * s, vy: -rand(3, 9) * s,
    life: rand(450, 800), size: rand(0.6, 1.1), color: pick(['#07060B', '#120F1C', '#1E1A2C']), shrink: true, fade: 0.75 });
}
// Out it comes: a ring of smoke, a cloud of it, and green sparks.
function burps(me, x, y, fire, large) {
  const { s } = me, n = large ? 22 : 12;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (i + 0.5) / n;
    fx.emit({ kind: 'square', owner: me, aboveFloor: true, x, y: y - s, vx: Math.cos(a) * 34 * s, vy: -Math.sin(a) * 16 * s, life: 520, size: 1.5, color: i % 3 ? '#4A4263' : fire[2], shrink: true, fade: 0.8 });
    if (i % 2) fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: x + rand(-3, 3) * s, y: y - s, vx: rand(-9, 9) * s, vy: -rand(26, 64) * s, g: 60 * s, life: rand(420, 760), size: rand(0.7, 1.4), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
  }
}
// The ways out of it: away from him, else toward him. Near the top of the screen one goes low over the ground, or its leap would take it out over the
// top. (Not where he stands on the same level and it can only come down behind him: it would go right through him.)
function clear(me, foe) {
  const away = foe.x < me.x ? -1 : 1, low = foe.y < 50 * env.S;
  const past = Math.abs(foe.y - me.y) < heightOf(me) + 4 * env.S && Math.abs(foe.x - me.x) < room() + 36 * env.S;
  return [{ side: away, low }, { side: -away, low: low && !past }];
}

export default {
  label: 'Hand from below',
  ultra: handFromBelow,
  clear,
};
