// The moon as her bow, the last resort of the goddess of the hunt (fights.js calls ultra). She calls the moon with one finger. Night falls softly,
// and it comes down out of the sky, a crescent lying on its back, as high as the screen. She leaps up into it, it turns onto its side and is a
// bow, and a string of light jumps from one of its horns to the other. She lays on an arrow of moonlight half as long as the screen, draws, and
// the moon bends with it. Then nothing moves and nothing sounds, for one breath. She lets go, and in that moment the arrow is through her foe, and
// stands in the ground behind it, trembling. Out of the trail of light it has left in the air leaps a whole hunt, stags and hounds of silver, and
// runs after it on a path of stars, over the one that is struck and past it, and away. Small white flowers of the moon grow out of the arrow. One
// fawn is late. It looks round, and runs after the others.
//
// ultra(g, targets, strike): there is one arrow and one path, past all of them, and strike(target) is called as the arrow goes through each. She takes the
// side of the screen with more room; whoever is still behind the arrow there gets a hound that turns round, a moment later. Against another god (godsclash.js) the
// arrow is held right before that one, and where it is struck through the string tears, the moon swings back onto its feet and rolls off, and the stags sit
// down; her answer is the arrow alone. Everything is worked out as if she shot to the right, and shown the other way round when she doesn't
// (`along`). The pictures are in silverpack.js, in her outfit's moonlight.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, lerp, clamp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse, handPoint, spotPoint } from '../companion.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import { baseOf, fallDown } from '../travel.js';
import { floorY, surfaceBelow } from '../world.js';
import * as fx from '../particles.js';
import { slam } from './warleap.js';
import { fist } from './weapons.js';
import { UP, putAway, arrowTip } from './archery.js';
import { glint, motes, flare } from './moonlight.js';
import { leaves } from './leapshot.js';
import { before, flies, middleOf, clash } from './godsclash.js';
import { silverOf, show, moonShape, moonPicture, arrowPictures, herdPictures, flowerPictures, FEET } from './silverpack.js';

const CALLS = 620, FALLS = 1250, LEAPS = 760, TURNS = 480, STRINGS = 300, DRAWS = 1150, BREATH = 900, HUNTS = 760, BLOOMS = 900, RISES = 1050, RESTS = 900;   // ms
const STEPS = 7;                       // so many drawings the moon has, from unbent to bent
const PULL = 0.17, STANCE = 0.119;     // how far the string is drawn beyond the horns, and how far behind the moon's middle its inner edge is (of its size)
const HORN = 0.475;                    // from its middle to the end of a horn (of its size)
const NIGHT = '#0A0E2A', DARKEST = 0.3;
const ON_ITS_BACK = Math.PI / 2;       // how the moon is turned when its horns point up
// How many squares one part of an animal is: fewer on a small picture, where a square can't be smaller.
const partOf = c => clamp(1.35 * env.H / 270 / c, 0.8, 1.35);
const part = (t, from, to) => clamp((t - from) / (to - from), 0, 1), smooth = t => t * t * (3 - 2 * t);
const groundUnder = o => { const g = o.anchor && baseOf(o.anchor)?.geom?.(); return g ? { y: g.y, x1: g.x1, x2: g.x2 } : { y: o.y, x1: 0, x2: env.W }; };
const bodyOf = o => (o.before ? { x: o.x, y: o.y } : middleOf(o));

// Fill each run's canvases in the quiet opening, one picture or batch of moon rows per frame.
async function prepare(g, pictures) {
  while (true) {
    await tick(g);
    if (pictures.next().done) return;
  }
}

// ---------- the path ----------
// A way from left to right through all these points ({ a, y, m }: how steep it is there), straight before the first and after the last.
function pathOf(points) {
  const at = a => {
    const i = points.findIndex(p => p.a > a), p = points[i < 0 ? points.length - 1 : Math.max(0, i - 1)], q = points[i];
    if (i <= 0) { const e = i ? points.at(-1) : points[0]; return { y: e.y + (a - e.a) * e.m, m: e.m }; }
    const w = q.a - p.a, t = (a - p.a) / w, t2 = t * t, t3 = t2 * t;
    return { y: (2 * t3 - 3 * t2 + 1) * p.y + (t3 - 2 * t2 + t) * w * p.m + (3 * t2 - 2 * t3) * q.y + (t3 - t2) * w * q.m, m: ((6 * t2 - 6 * t) * (p.y - q.y)) / w + (3 * t2 - 4 * t + 1) * p.m + (3 * t2 - 2 * t) * q.m };
  };
  return { points, y: a => at(a).y, end: points.at(-1) };
}

// ---------- the scene ----------
// Who runs in the hunt: how it passes the foe (-1 over it, 1 along the ground), how long after the shot it leaps out of the arrow's trail (ms), and
// where (0 at the moon, 1 close to the foe). One above, one below in turns, evenly apart: none hides another.
const PACK = [['stag', -1, 150, 0.9], ['hound', 1, 200, 0.79], ['hound', -1, 250, 0.64], ['stag', 1, 310, 0.52], ['stag', -1, 370, 0.42], ['hound', 1, 430, 0.3], ['stag', -1, 490, 0.2], ['stag', 1, 550, 0.08]];
const LEAP = 430, FAST = 0.65;         // ms one of their leaps takes, and how much of the screen's width they run in a second
const TURNED = 480, BACK = 420;        // ms after the shot the hounds that turn round begin to be there, and how long each is on its way

// All there is to see of it. What the move changes: dusk (0 to 1), still (nothing moves by itself), moon ({ a, y, rot, k, alpha }: its middle, how it is
// turned and bent), string (0 to 1: how far it has got), hum (how much it trembles), arrow, loosed (when she let go), and so on.
function sceneOf(me, dir, currentTargets) {
  const { W, H } = env, s = me.s, size = Math.min(H, 0.66 * W), u = Math.max(2, Math.round(size / 200)), c = Math.max(2, Math.round(H / 270)), silver = silverOf(me), parts = partOf(c);
  const r = Math.floor(HORN * size / u), along = x => (dir > 0 ? x : W - x), moons = [], herd = {}, pictures = {}, flowers = [];
  const horn = k => { const h = moonShape(r, k).horn(1); return { x: h.x * u, y: h.y * u }; }, moonAt = k => moons[Math.round(k * (STEPS - 1))];
  function* art() {
    for (let i = 0; i < STEPS; i++) { moons.push(yield* moonPicture(r, i / (STEPS - 1), silver)); yield; }
    yield* arrowPictures(pictures, Math.max(60, Math.round(0.5 * W / c)), silver);
    yield* herdPictures(herd, parts, silver);
    if (!currentTargets()[0]?.before) yield* flowerPictures(flowers, silver);
  }
  const stars = Array.from({ length: 52 }, (_, i) => ({ a: (hash(i, 1, 5) * 0.9 + (i % 9) / 9 + 0.05) % 1 * W, y: hash(i, 2, 5) ** 1.3 * 0.78 * H, big: hash(i, 3, 5) < 0.3, beat: 500 + 900 * hash(i, 4, 5) }));
  const path = Array.from({ length: 54 }, (_, i) => ({ far: (i + hash(i, 1, 8)) / 54, lane: i % 2 ? 1 : -1, off: (hash(i, 2, 8) - 0.5) * 0.05 * H, big: hash(i, 3, 8) < 0.45, beat: 180 + 240 * hash(i, 4, 8) }));
  let last = null;
  const scene = { kind: 'moonbow', owner: me, aboveFloor: true, alpha: 1, size, u, c, dir, silver, herd, along, horn, at: (a, y) => ({ x: along(a), y }), clock: 0, dusk: 0, still: false, moon: { a: 0, y: -size, rot: ON_ITS_BACK, k: 0, alpha: 1 }, string: 0, hum: 0,
    arrow: null, loosed: Infinity, trail: 1, wake: null, rings: [], splinters: [], fawn: null, waits: false, ahead: [], behind: [], hounds: [], long: 0,
    // Where everything goes, for where its foes are now. Its middle (O), the way she aims (radians, down), the path, and the end of it in the ground.
    art, moonAt, flowers,
    aims() {
      const foes = currentTargets();
      scene.main = foes[0];
      const main = foes[0] ? { ...bodyOf(foes[0]), ground: groundUnder(foes[0]) } : { x: along(0.8 * W), y: me.y, ground: { y: floorY(), x1: 0, x2: W } }, a = 0.6 * size, m = along(main.x);
      const y = clamp(main.y + 0.02 * H, 0.25 * H, 0.6 * H), dx = Math.max(6 * s, m - a), steep = (main.y - y) / dx, lands = clamp(1.3 * steep, 0.08, 1.1), starts = clamp(2 * steep - lands, -0.55, 0.6), angle = Math.atan(starts);
      const nock = horn(1).x - PULL * size, long = clamp((m - a) / Math.cos(angle) - nock - Math.max(0.06 * W, 10 * s), 0.3 * size, 0.5 * W), reach = nock + long;
      Object.assign(scene, { O: { a, y }, angle, long, nock });
      const tip = { a: a + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach, m: starts };
      const others = foes.map(o => { const { x, y } = bodyOf(o); return { o, a: along(x), y }; }).sort((p, q) => p.a - q.a), points = [tip];
      scene.ahead = [];
      scene.behind = [];
      for (const q of others) {
        // Keep a clear course through the opponent. A hound takes anyone behind the tip or too close to another point on the curve.
        if (q.o !== scene.main && (q.a <= points.at(-1).a + 9 * s || Math.abs(q.a - m) <= 9 * s)) {
          scene.behind.push(q.o);
        } else {
          scene.ahead.push(q);
          points.push({ a: q.a, y: q.y, m: 0 });
        }
      }
      if (!foes.length) points.push({ a: m, y: main.y, m: 0 });
      points.forEach((p, i) => { if (i && points[i + 1]) p.m = clamp((points[i + 1].y - points[i - 1].y) / (points[i + 1].a - points[i - 1].a), -0.8, 0.8); });
      // (Down into the ground behind the last of them, on what that one stands on.)
      const end = scene.last = points.at(-1), ground = scene.ground = scene.ahead.length ? groundUnder(scene.ahead.at(-1).o) : main.ground;
      const edge = Math.min(W, Math.max(along(ground.x1), along(ground.x2))) - 2 * c, room = edge - end.a;
      end.m = Math.max(end.m || lands, 0.12);
      // At the lip there is room to pin the arrow in the foe, with its shaft on-screen.
      if (room >= 3 * s) {
        const low = Math.min(ground.y, floorY()), down = Math.max(low - end.y, 2 * s), far = clamp(down / Math.max(0.42, end.m), 9 * s, 0.2 * W);
        points.push({ a: end.a + Math.min(far, room), y: low, m: Math.max(0.5, end.m) });
      }
      scene.path = pathOf(points);
    },
    // Where the hunt runs: along the path in two rows, `apart` from it (0 to 1). The lower one has the ground under its feet, `feet` below its middle.
    lane(a, lane, apart = smooth(part(a, scene.O.a, scene.path.points[1].a - 0.05 * W)), feet = 0) {
      const size = lane < 0 ? 1 - 0.25 * apart : 1 + 0.2 * apart, y = a > scene.last.a ? scene.last.y : scene.path.y(a);
      return { y: lane < 0 ? Math.max(y - 0.24 * apart * H, Math.min(y, 0.1 * H)) : Math.min(y + 0.15 * apart * H, lerp(y, floorY() - feet * parts * c * size, apart)), size };
    },
    draw(now) {
      if (last !== null && !scene.still) scene.clock += now - last;
      last = now;
      mirrored(ctx => { night(ctx); trail(ctx, now); wake(ctx, now); moon(ctx); if (scene.arrow && !scene.arrow.ahead) arrow(ctx, now); hunt(ctx, now); });
    },
    drawFront(now) { mirrored(ctx => { if (scene.arrow?.ahead) arrow(ctx, now); hounds(ctx, now); fawn(ctx, now); rings(ctx, now); }); },
  };
  function mirrored(draw) {
    const { ctx } = env;
    ctx.save();
    if (dir < 0) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    draw(ctx);
    ctx.restore();
  }
  const put = (ctx, picture, a, y, rot, unit, turn = 1) => { ctx.save(); ctx.translate(Math.round(a), Math.round(y)); if (rot) ctx.rotate(rot); if (turn < 0) ctx.scale(-1, 1); show(ctx, picture, unit); ctx.restore(); };
  const star = (ctx, a, y, arm) => { const x = Math.round(a), v = Math.round(y); ctx.fillStyle = silver[0]; ctx.fillRect(x, v, c, c); if (arm) { ctx.fillStyle = silver[2]; ctx.fillRect(x - arm * c, v, arm * c, c); ctx.fillRect(x + c, v, arm * c, c); ctx.fillRect(x, v - arm * c, c, arm * c); ctx.fillRect(x, v + c, c, arm * c); } };
  function night(ctx) {
    if (scene.dusk <= 0.01) return;
    const n = 14, k = scene.dusk;
    ctx.fillStyle = NIGHT;
    for (let i = 0; i < n; i++) { const top = Math.round(i * H / n); ctx.globalAlpha = DARKEST * k * (1 - 0.55 * i / n); ctx.fillRect(0, top, W, Math.round((i + 1) * H / n) - top); }
    stars.forEach((q, i) => {
      const k1 = clamp(k * 1.8 - 0.8 * hash(i, 5, 5), 0, 1), glow = 0.55 + 0.45 * Math.sin(scene.clock / q.beat + i);
      if (k1 > 0) { ctx.globalAlpha = k1 * (scene.still ? 0.4 : 0.35 + 0.6 * glow); star(ctx, q.a, q.y, q.big ? (glow > 0.6 && !scene.still ? 2 : 1) : 0); }
    });
    ctx.globalAlpha = 1;
  }
  // The moon, and its string: two straight lines from its horns to where it is drawn to.
  function moon(ctx) {
    const { a, y, rot, k, alpha } = scene.moon;
    const picture = moonAt(k);
    if (alpha <= 0 || !picture) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(Math.round(a), Math.round(y)); ctx.rotate(rot);
    if (scene.string > 0) {
      const h = horn(Math.round(k * (STEPS - 1)) / (STEPS - 1)), back = scene.string < 1 ? 0 : -PULL * size * k + scene.hum * Math.sin(scene.clock / 11);
      const line = (x0, y0, x1, y1) => { const far = Math.hypot(x1 - x0, y1 - y0); ctx.save(); ctx.translate(x0, y0); ctx.rotate(Math.atan2(y1 - y0, x1 - x0)); for (const [wide, color, strong] of [[4 * c, silver[5], 0.3], [1.5 * c, silver[0], 1]]) { ctx.globalAlpha = alpha * strong; ctx.fillStyle = color; ctx.fillRect(0, -wide / 2, far, wide); } ctx.restore(); };
      if (scene.string < 1) { const to = lerp(-h.y, h.y, scene.string); line(h.x, -h.y, h.x, to); ctx.globalAlpha = alpha; star(ctx, h.x - c / 2, to, 4); } else { line(h.x, -h.y, h.x + back, 0); line(h.x + back, 0, h.x, h.y); }
      ctx.globalAlpha = alpha;
    }
    show(ctx, picture, u);
    ctx.restore();
  }
  // The arrow ({ a, y: its tip, angle, long: how much of it there is, k: how much one sees }).
  function arrow(ctx) {
    const { a, y, angle, long, k } = scene.arrow, { head, shaft } = pictures, n = Math.min(shaft.w, Math.round(long / c) - 15);
    if (k <= 0 || n < 1) return;
    ctx.save(); ctx.globalAlpha = k; ctx.translate(a, y); ctx.rotate(angle); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(shaft.canvas, 0, 0, n, shaft.h, -(n + 15) * c, shaft.y * c, n * c, shaft.h * c);
    show(ctx, head, c);
    ctx.restore();
  }
  // One of them where it is just now, or null: where, how large, which quarter of its leap, how it is turned. It leaps out of the trail onto its row.
  scene.runner = (i, now) => {
    const [kind, lane, late, from] = PACK[i], t = now - scene.loosed - late, first = scene.path.points[1].a;
    if (t < 0) return null;
    const born = lerp(scene.O.a, first - 0.07 * W, from), free = born + FAST * W * t / 1000, stop = first + lerp(0.17, -0.13, i / (PACK.length - 1)) * W, a = scene.waits ? Math.min(free, stop) : free;
    if (a > 1.2 * W) return null;
    const apart = smooth(part(t, 0, 300)), q = scene.lane(a, lane, apart, FEET[kind]), leap = (t / LEAP) % 1, ahead = scene.lane(a + 0.02 * W, lane, apart, FEET[kind]), steep = Math.atan2(ahead.y - q.y, 0.02 * W);
    return { kind, lane, a, t, born, y: q.y - 0.18 * H * leap * (1 - leap), size: q.size * lerp(0.4, 1, easeOut(part(t, 0, 220))), frame: leap < 0.16 ? 0 : leap < 0.6 ? 1 : leap < 0.84 ? 2 : 3, rot: (a < free ? 0 : steep * 0.7) + lerp(-0.24, 0.24, leap), k: Math.min(1, t / 110) };
  };
  // (All of them behind whoever is struck: that one is seen the whole time.)
  function hunt(ctx, now) {
    if (scene.loosed === Infinity) return;
    PACK.forEach((_, i) => {
      const q = scene.runner(i, now);
      if (!q) return;
      // (A star flares up on the trail where it leaps out.)
      if (q.t < 220) { ctx.globalAlpha = 1 - q.t / 220; star(ctx, q.born, scene.path.y(q.born), Math.round(lerp(9, 4, q.t / 220))); }
      ctx.globalAlpha = q.k; put(ctx, herd[q.kind][q.frame], q.a, q.y, q.rot, c * q.size);
    });
    ctx.globalAlpha = 1;
  }
  // The hounds that turn round, for whoever is behind the arrow ({ at: when it is there, x, y: where that one is, or was last }). Each runs on a little.
  function hounds(ctx, now) {
    scene.hounds.forEach(({ at, x, y: height }, i) => {
      const t = (now - at) / BACK + 1, from = scene.O, to = along(x), way = to < from.a ? -1 : 1, k = Math.min(t, 1);
      if (t <= 0 || t > 1.5) return;
      const a = lerp(from.a, to, k) + way * part(t, 1, 1.5) * 0.12 * W, y = lerp(from.y, height, k * k) - 0.5 * H * k * (1 - k) - 0.03 * H * Math.sin(Math.PI * part(t, 1, 1.5));
      ctx.globalAlpha = Math.min(1, t * 6, (1.5 - t) * 3); put(ctx, herd.hound[(Math.floor(t * 5) + i) % 4], a, y, way * lerp(-0.3, 0.5, k), c, way);
    });
    ctx.globalAlpha = 1;
  }
  // The stars of the path: up to the foe the arrow lights them, and from there on the first of the hunt.
  function trail(ctx, now) {
    if (scene.loosed === Infinity || scene.trail <= 0) return;
    const start = scene.O.a, first = scene.path.points[1].a;
    for (const q of path) {
      const a = lerp(start, 1.02 * W, q.far), t = now - scene.loosed - (a < first ? 120 * (a - start) / (first - start) : 300 + (a - first) / (FAST * W) * 1000);
      if (t < 0) continue;
      const glow = Math.sin(now / q.beat + q.off);
      ctx.globalAlpha = Math.min(1, t / 90) * scene.trail * (0.6 + 0.4 * glow); star(ctx, a, scene.lane(a, q.lane).y + q.off, q.big ? (t < 260 ? 3 : glow > 0.3 ? 2 : 1) : 0);
    }
    ctx.globalAlpha = 1;
  }
  // What the arrow leaves in the air where it flew: a band of light along it and far behind it, soft at its edges (one in the other), that gets thinner.
  function wake(ctx, now) {
    if (!scene.wake) return;
    const { a, y, angle, long, at } = scene.wake, t = part(now - at, 0, 800);
    if (t >= 1) return;
    ctx.save(); ctx.translate(a, y); ctx.rotate(angle);
    for (let i = 0; i < 9; i++) { const wide = 3 + 31 * (1 - i / 8) ** 1.4, high = wide * c * (1 - t) ** 1.6, short = 4.5 * wide * c; ctx.globalAlpha = (i < 7 ? 0.1 + 0.03 * i : 0.8) * (1 - t); ctx.fillStyle = silver[i < 5 ? 5 : i < 7 ? 1 : 0]; if (long > 2 * short) ctx.fillRect(short - long, -high / 2, long - 1.5 * short, high); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // Where it struck: a glint of moonlight like all of hers, a star with four points, but this one is as high as the screen. And rings of light run out from it.
  function glints(ctx, now) {
    for (const { a, y, at, wide, main } of scene.rings) {
      const t = (now - at) / 620;
      if (!main || t <= 0 || t >= 1) continue;
      const grown = easeOut(Math.min(1, t * 4)) * (1 - 0.35 * t), fades = 1 - t ** 2;
      for (const [color, thick, strong] of [[silver[5], 19, 0.34], [silver[1], 10, 0.75], [silver[0], 5, 1]]) {
        ctx.fillStyle = color; ctx.globalAlpha = strong * fades;
        for (const [x1, y1, far] of [[0, -1, Math.max(0.62 * H, y - 0.06 * H)], [0, 1, 0.5 * H], [-1, 0, 0.9 * wide], [1, 0, 0.9 * wide]]) for (let i = 0; i < 8; i++) {
          // (Thinner step by step, down to one square at its point.)
          const from = far * grown * i / 8, long = Math.ceil(far * grown / 8), half = Math.max(0.5, thick * (1 - i / 8) ** 1.6 * (1 - 0.6 * t) / 2) * c;
          ctx.fillRect(Math.round(a + (x1 ? (x1 > 0 ? from : -from - long) : -half)), Math.round(y + (y1 ? (y1 > 0 ? from : -from - long) : -half)), Math.round(x1 ? long : 2 * half), Math.round(y1 ? long : 2 * half));
        }
      }
    }
    ctx.globalAlpha = 1;
  }
  function rings(ctx, now) {
    glints(ctx, now);
    for (const { from, to, at } of scene.splinters) {
      const t = part(now, at, at + 240);
      if (t >= 1) continue;
      ctx.globalAlpha = 1 - t;
      const length = Math.hypot(to.a - from.a, to.y - from.y), dots = Math.max(2, Math.ceil(length / (3 * c)));
      for (let i = 0; i <= dots; i++) star(ctx, lerp(from.a, to.a, i / dots), lerp(from.y, to.y, i / dots), i === dots ? 2 : 0);
    }
    for (const { a, y, at, wide, main } of scene.rings) for (const [late, k, color] of [[0, 1, silver[0]], [60, 0.88, silver[5]]]) {
      const t = (now - at - late) / 520;
      if (t <= 0 || t >= 1) continue;
      const n = main ? 72 : 28, far = wide * k * easeOut(t), dot = Math.max(c, Math.round((wide > 0.3 * H ? 6 : 3) * (1 - t)) * c);
      ctx.globalAlpha = (1 - t) ** 1.3; ctx.fillStyle = color;
      for (let i = 0; i < n; i++) { const w = i / n * 2 * Math.PI; ctx.fillRect(Math.round(a + Math.cos(w) * far - dot / 2), Math.round(y + Math.sin(w) * far - dot / 2), dot, dot); }
    }
    ctx.globalAlpha = 1;
  }
  // The one that is late: it comes hopping along the ground, stops, looks round, and off it goes.
  function fawn(ctx, now) {
    if (!scene.fawn) return;
    const { at, from, stop, y } = scene.fawn, t = now - at, feet = FEET.fawn * parts * c;
    let a = stop, up = 0, picture = herd.stands, rot = 0;
    const hops = (t0, ms, a0, a1, n) => { const q = part(t, t0, t0 + ms), hop = (q * n) % 1; a = lerp(a0, a1, q); up = 4 * 0.035 * H * hop * (1 - hop); picture = herd.fawn[hop < 0.2 ? 0 : hop < 0.6 ? 1 : hop < 0.85 ? 2 : 3]; rot = lerp(-0.2, 0.2, hop); };
    if (t < 760) hops(0, 760, from, stop, 4);
    else if (t >= 1420) hops(1420, 760, stop, 1.12 * W, 5); else picture = t < 900 || t > 1240 ? herd.stands : herd.looks;
    if (t < 2200) put(ctx, picture, a, y - feet - up, rot, c);
  }
  props.add(scene);
  return scene;
}

// ---------- the flowers ----------
const OPENS = 520, FADES = 520;
// Flowers of the moon at these spots ({ x, y, late, most: how far it opens }): each opens, stands there and is gone by `ms` after this.
function bloom(me, spots, pictures, c, ms) {
  const t0 = clockNow();
  const prop = { kind: 'moonflowers', owner: me, aboveFloor: true, alpha: 1, drawFront(now) {
    const { ctx } = env, t = now - t0;
    if (t >= ms) { props.delete(prop); return; }
    for (const { x, y, late, most } of spots) {
      const open = part(t, late, late + OPENS);
      if (open <= 0) continue;
      ctx.save(); ctx.globalAlpha = part(ms - t, 0, FADES); ctx.translate(Math.round(x), Math.round(y)); show(ctx, pictures[Math.min(most, Math.floor(open * 5))], c); ctx.restore();
    }
  } };
  props.add(prop);
  return prop;
}

// ---------- the move ----------
// Her glints go by themselves a moment later, but not when she is cut short: then nothing of hers stays.
const noGlints = me => { for (const prop of [...props]) if (prop.owner === me && prop.kind === 'glint') props.delete(prop); };
// `hold`: the first one of these foes is another god, whose own big attack goes through this one before it lands (godsclash.js).
async function moonbow(g, targets, strike, hold = null) {
  const me = g.me, s = me.s, p = me.pose, { W, H } = env, foes = targets.filter(Boolean), home = me.anchor;
  const duel = duelOn(), watches = duel?.ultra?.targets === targets ? duel.watchers : null;
  const runs = new Map(foes.map(o => [o, o.gen]));
  // The duel starts the opponent's awe run during the charge. Spectators must stay in their original run.
  const present = o => cast.includes(o) && !o.held && (o === foes[0] || (o.gen === runs.get(o) && (!watches || watches.has(o))));
  const currentTargets = () => hold ? foes : foes.filter(present);
  const dir = foes[0] ? (foes[0].x > W / 2 ? 1 : -1) : me.x < W / 2 ? 1 : -1, scene = sceneOf(me, dir, currentTargets), { moon, size, c, silver, along } = scene;
  let flowers = null, sways = 0;
  // Where she floats: with her bow hand on the line of the arrow, `back` behind the moon's middle.
  const stand = back => { const { O, angle } = scene, hand = fist(me); return { x: along(O.a - Math.cos(angle) * back) - (hand.x - me.x), y: O.y - Math.sin(angle) * back - (hand.y - me.y) }; };
  const inner = STANCE * size + 6 * s, hover = () => { sways = Math.sin(scene.clock / 420) * 0.8 * s; };
  const floats = (at, k = 1) => { me.x = lerp(me.x, at.x, k); me.y = lerp(me.y - sways, at.y, k); hover(); me.y += sways; };
  const points = () => { p.armR = Math.PI / 2 - scene.angle; };
  setShape(me, 'normal', 'front');
  try {
    const prepared = prepare(g, scene.art());
    prepared.catch(() => {});
    // One finger, and the night comes.
    await wait(120, g);
    Object.assign(p, { armR: 'up', eyes: 'up' });
    await wait(130, g);
    const finger = handPoint(me, 'R'), called = clockNow();
    glint(me, finger.x, finger.y - s, { arm: 3, life: 560, aboveFloor: true });
    scene.aims();
    // Down it comes behind her, on its back.
    const falls = () => { const t = part(clockNow() - called - 220, 0, FALLS); Object.assign(moon, { a: scene.O.a, y: lerp(-0.4 * size, scene.O.y, easeOut(t)), rot: ON_ITS_BACK + 0.16 * Math.sin(t * 7) * (1 - t) }); scene.dusk = smooth(part(clockNow() - called, 0, 1500)); };
    await animate(CALLS - 130, g, falls);
    // Up she leaps, into it.
    const from = { x: me.x, y: me.y }, boat = () => ({ x: along(scene.O.a), y: scene.O.y - STANCE * size });
    setShape(me, 'side', 'side', Math.sign(boat().x - me.x) || dir);
    p.armR = 'side';
    pulse(me, 'stretch'); leaves(me, me.x, me.y, 4, true);
    Object.assign(me, { dest: home, anchor: null, moving: true, rotAround: 'center' });
    Object.assign(p, { legs: 'walk', stride: 1.4 });
    await animate(LEAPS, g, t => {
      falls();
      const to = boat(), k = easeInOut(t), rise = 0.1 * H * 4 * t * (1 - t);
      me.x = lerp(from.x, to.x, k); me.y = Math.max(lerp(from.y, to.y, k) - rise, 16 * s); me.rot = me.face * lerp(-0.2, 0.12, t);
      if (Math.random() < 0.7) motes(me, me.x, me.y - 5 * s, silver, { n: 1, spread: 2, rise: 2, aboveFloor: true, life: 520 });
    });
    Object.assign(p, { legs: 'stand', stride: 0 });
    Object.assign(me, { rot: 0, rotAround: 'feet' });
    setShape(me, 'side', 'side', dir);
    pulse(me, 'sideSquash');
    await animate(190, g, t => { falls(); const dip = Math.sin(Math.PI * t) * 0.014 * H; moon.y += dip; Object.assign(me, { x: boat().x, y: boat().y + dip }); });
    // It turns onto its side: a bow. Hers is in her hand, too.
    Object.assign(p, { variant: 'nobow', grip: UP, wrist: 0, eyes: dir > 0 ? 'right' : 'left' });
    const stood = { x: me.x, y: me.y };
    await animate(TURNS, g, t => {
      scene.aims(); scene.dusk = 1;
      const k = easeInOut(t), to = stand(inner);
      moon.a = scene.O.a; moon.y = scene.O.y; moon.rot = lerp(ON_ITS_BACK, scene.angle, k + 0.1 * Math.sin(Math.PI * t) * t);
      points(); me.x = lerp(stood.x, to.x, k); me.y = lerp(stood.y, to.y, k);
    });
    // A string of light jumps from one horn to the other.
    const steady = () => { scene.aims(); Object.assign(moon, { a: scene.O.a, y: scene.O.y, rot: scene.angle }); points(); };
    await animate(STRINGS, g, t => { steady(); floats(stand(inner), 0.4); scene.string = t * t; });
    scene.hum = 1.6 * c;
    const horn = side => { const h = scene.horn(0), x = h.x, y = side * h.y, { a, y: Y, rot } = moon; return scene.at(a + x * Math.cos(rot) - y * Math.sin(rot), Y + x * Math.sin(rot) + y * Math.cos(rot)); };
    for (const side of [-1, 1]) glint(me, horn(side).x, clamp(horn(side).y, 4 * s, H - 4 * s), { arm: 4, life: 520, aboveFloor: true });
    // The arrow: out of the string it grows, and she draws, and the moon bends.
    await prepared;
    p.grip = 'bowPulled';
    const laid = () => { const { O, angle } = scene, nock = scene.horn(Math.round(moon.k * (STEPS - 1)) / (STEPS - 1)).x - PULL * size * moon.k, tip = nock + scene.arrow.long; Object.assign(scene.arrow, { a: O.a + Math.cos(angle) * tip, y: O.y + Math.sin(angle) * tip, angle }); };
    scene.arrow = { a: 0, y: 0, angle: 0, long: 0, k: 1, ahead: false };
    await animate(DRAWS, g, t => {
      steady();
      scene.hum = 1.6 * c * Math.max(0, 1 - 4 * t);
      moon.k = easeInOut(part(t, 0.3, 0.97));
      scene.arrow.long = scene.long * easeOut(part(t, 0, 0.5)); laid();
      floats(stand(inner + 0.14 * size * moon.k), 0.4);
      if (Math.random() < 0.9 * (1 - t)) { const far = rand(0, scene.arrow.long), q = scene.at(scene.arrow.a - Math.cos(scene.angle) * far, scene.arrow.y - Math.sin(scene.angle) * far), off = rand(-24, 24) * s; fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: q.x + rand(-6, 6) * s, y: q.y + off, vy: -off / 0.42, life: 420, size: rand(0.6, 1.1), color: pick(silver.slice(0, 3)), fade: 1 }); }
    });
    // One breath. Nothing.
    scene.still = true;
    p.eyes = 'closed';
    const breath = hold ? 620 : BREATH;
    await animate(breath, g, t => { steady(); laid(); if (t > 0.7) p.eyes = dir > 0 ? 'right' : 'left'; });
    scene.still = false;
    // She lets go, and the arrow is on its way: through all of them, into the ground.
    scene.aims();
    scene.loosed = clockNow();
    p.grip = UP;
    pulse(me, 'sideSquash');
    const back = inner + 0.14 * size, springs = () => { const t = clockNow() - scene.loosed, q = Math.exp(-t / 150); moon.k = clamp(0.16 * q * (1 + Math.cos(t / 38)) + Math.max(0, 1 - t / 50), 0, 1); scene.hum = 0.03 * size * Math.exp(-t / 260); moon.a = scene.O.a + 0.012 * size * Math.sin(t / 45) * q; };
    if (hold) scene.waits = true;
    // (What falls off the hunt as it runs.)
    const sparks = () => { for (let i = 0; i < PACK.length; i++) { const q = scene.runner(i, clockNow()); if (q && q.a < W && Math.random() < (q.t < 60 ? 1 : 0.3)) for (let n = q.t < 60 ? 2 : 1; n > 0; n--) { const at = scene.at(q.a - rand(0, 16) * c, q.y + rand(-4, 12) * c); fx.emit({ kind: 'square', owner: me, aboveFloor: true, ...at, vx: dir * rand(2, 12) * s, vy: rand(-3, 5) * s, life: rand(300, 560), size: rand(0.5, 1), color: pick(silver.slice(0, 4)), shrink: true, fade: 0.9 }); } } };
    const { path } = scene, start = path.points[0].a, spot = hold && along(foes[0].x), goal = hold ? spot : path.end.a;
    scene.arrow = { a: start, y: path.y(start), angle: scene.angle, long: scene.long, k: 1, ahead: true };
    scene.wake = { a: start, y: 0, angle: 0, long: 0, at: clockNow() };
    scene.hounds = scene.behind.map((o, i, all) => ({ o, at: scene.loosed + TURNED + 200 * i / all.length, ...bodyOf(o), there: false }));
    const flight = a => {
      const long = scene.long; let tail = a - long * 0.9;
      for (let i = 0; i < 3; i++) tail = a - long * Math.cos(Math.atan2(path.y(a) - path.y(tail), a - tail));
      Object.assign(scene.arrow, { a, y: path.y(a), angle: Math.atan2(path.y(a) - path.y(tail), a - tail) });
      const { y, angle } = scene.arrow;
      Object.assign(scene.wake, { a, y, angle, long: (a - scene.O.a) / Math.cos(angle) + 0.1 * W });
    };
    flight(start);
    const left = [...scene.ahead], strikes = (o, contact) => {
      if (!present(o)) return;
      const { x, y } = bodyOf(o), main = o === scene.main;
      if (!strike(o)) return;
      const a = along(x), at = clockNow();
      // The course is fixed once she has let go. A splinter bridges the gap if someone moves away from it in flight.
      if (contact && Math.hypot(a - contact.a, y - contact.y) > 2 * o.s) scene.splinters.push({ from: contact, to: { a, y }, at });
      scene.rings.push({ a, y, at, wide: (main ? 0.44 : 0.16) * H, main });
      flare(me, x, y, silver, { n: main ? 26 : 10, speed: main ? 60 : 26, arm: main ? 6 : 3, aboveFloor: true });
      if (main) slam(me, o.x, o.y, 1.4, false, true);
    };
    const flying = clamp(110 + 210 * (goal - start) / W, 130, 330) + (foes.length > 2 ? 90 : 0);
    await animate(flying, g, t => {
      springs(); floats(stand(back), 0.2); sparks();
      flight(lerp(start, goal, t));
      scene.wake.at = clockNow();
      if (hold) return;
      while (left.length && left[0].a <= scene.arrow.a) { const contact = left.shift(); strikes(contact.o, contact); }
    });
    if (hold) { await breaks(g, scene, foes[0], hold, () => { springs(); floats(stand(back), 0.2); }); return; }
    // There it stands, and trembles. (Never flat on the ground: its end comes up.)
    const pinned = path.end === scene.last, at = { ...scene.arrow, y: pinned ? path.end.y : Math.min(path.end.y + 2 * c, floorY()) }, stands = clamp(at.angle, 0.3, 0.95), hit = clockNow();
    const trembles = () => { const t = clockNow() - hit; scene.arrow.angle = lerp(at.angle, stands, easeOut(part(t, 0, 160))) + 0.045 * Math.sin(t / 17) * Math.exp(-t / 210); Object.assign(scene.wake, { a: scene.arrow.a, y: scene.arrow.y, angle: scene.arrow.angle }); };
    Object.assign(scene.arrow, { a: at.a, y: at.y, ahead: false });
    if (!pinned) slam(me, along(at.a), path.end.y, 0.9, false, true);
    p.eyes = 'wide';
    // And after it, out of the light it left behind, comes the hunt. A hound for each it didn't go through.
    await animate(HUNTS, g, () => {
      trembles(); springs(); floats(stand(back), 0.2); sparks();
      for (const hound of scene.hounds) {
        if (hound.there) continue;
        if (present(hound.o)) Object.assign(hound, bodyOf(hound.o));
        if (clockNow() >= hound.at) { hound.there = true; strikes(hound.o); }
      }
    });
    // Small white flowers grow out of it, and around it. And there comes one more.
    const { x1, x2, y: groundY } = scene.ground, spots = [];
    for (let i = 0; i < 15; i++) { const far = (0.05 + 0.9 * (i + rand(0, 0.7)) / 15) * scene.long; spots.push({ x: along(at.a - Math.cos(stands) * far), y: at.y - Math.sin(stands) * far - c, late: 60 + i * 45 + rand(0, 60), most: pick([2, 3, 4, 4]) }); }
    for (let i = 0; i < 9; i++) { const x = along(at.a) + (i - 4 + rand(-0.4, 0.4)) * 0.018 * W; if (x > x1 && x < x2) spots.push({ x, y: groundY, late: 40 * Math.abs(i - 4) + rand(0, 80), most: pick([2, 3, 4, 4]) }); }
    flowers = bloom(me, spots, scene.flowers, c, BLOOMS + RISES + RESTS - 120);
    const main = scene.ahead.find(q => q.o === scene.main)?.a ?? 0.7 * W, low = scene.main ? groundUnder(scene.main) : { y: floorY(), x1: 0, x2: W }, edge = Math.min(along(low.x1), along(low.x2));
    scene.fawn = { at: clockNow() + 160, from: Math.max(-0.08 * W, edge - 0.02 * W, main - 0.55 * W), stop: Math.max(edge + 0.02 * W, main - Math.max(0.1 * W, 22 * s)), y: low.y };
    if (scene.fawn.from < edge) scene.fawn.from = edge;
    putAway(me);
    p.eyes = dir > 0 ? 'right' : 'left';
    await animate(BLOOMS, g, t => { trembles(); springs(); floats(stand(back), 0.1); sparks(); scene.arrow.k = 1 - smooth(part(t, 0.35, 1)); });
    scene.arrow = null;
    // The moon goes up again, and she comes down.
    const up = { ...moon }, away = { x: me.x, y: me.y };
    Object.assign(p, { legs: 'spread', armL: 'down', armR: 'down', eyes: 'down' });
    setShape(me, 'normal', 'front');
    scene.string = 0; moon.k = 0;
    await animate(RISES, g, t => {
      const to = home && spotPoint(me, home), k = easeInOut(t);
      moon.rot = lerp(up.rot, ON_ITS_BACK, easeOut(Math.min(1, t * 1.6))); moon.y = lerp(up.y, -0.62 * size, t * t);
      scene.dusk = 1 - 0.6 * t;
      if (to) { me.x = lerp(away.x, to.x, k); me.y = lerp(away.y, to.y, t * t) - 0.05 * H * Math.sin(Math.PI * t); }
      me.rot = 0.05 * Math.sin(t * 9) * (1 - t);
      if (Math.random() < 0.4) motes(me, me.x, me.y, silver, { n: 1, spread: 4, rise: 6, aboveFloor: true });
    });
    me.rot = 0;
    if (home && spotPoint(me, home)) { Object.assign(me, { anchor: home, dest: null, moving: false, ...(({ x, y }) => ({ x, y }))(spotPoint(me, home)) }); } else { Object.assign(me, { dest: null, moving: false }); await fallDown(g); }
    Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: dir > 0 ? 'right' : 'left' });
    pulse(me, 'squash'); leaves(me, me.x, me.y, 4, true); moon.alpha = 0;
    await animate(RESTS, g, t => { scene.dusk = 0.4 * (1 - t); scene.trail = 1 - easeOut(part(t, 0.3, 1)); });
  } finally {
    for (const prop of [scene, flowers]) props.delete(prop);
    noGlints(me);
    putAway(me);
    Object.assign(p, { legs: 'stand', stride: 0, armL: 'side', armR: 'side', eyes: 'center' });
    Object.assign(me, { rot: 0, rotAround: 'feet', dest: null, moving: false });
  }
}
// She is up in the air over what is under her there: whoever goes on from here brings her down (jump).
function over(me) {
  const { ledge, g } = surfaceBelow(me.x, me.y);
  Object.assign(me, { anchor: { ledge, dx: me.x - g.x1, rest: 'stand' }, jump: Math.max(0, g.y - me.y), y: g.y });
}

// ---------- against another god ----------
// The arrow hangs in the air right before that one, and the hunt, to both sides of it, runs on the spot.
async function breaks(g, scene, spot, hold, floats) {
  const { me } = g, p = me.pose, tip = scene.arrow, dir = scene.dir;
  await hold.until(g, () => ({ x: spot.x, y: spot.y }), () => {
    const { a, y, angle } = tip;
    for (let i = 0; i < 40; i++) { const far = scene.long * i / 40, q = scene.at(a - Math.cos(angle) * far, y - Math.sin(angle) * far); fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: q.x, y: q.y, vx: rand(-10, 10) * me.s, vy: -rand(-4, 22) * me.s, g: 46 * me.s, life: rand(380, 760), size: rand(0.8, 1.8), color: pick(scene.silver.slice(0, 4)), shrink: true, fade: 1 }); }
    props.delete(scene);
    hold.leaves(rollsOff(me, scene, spot));
  }, () => { floats(); Object.assign(tip, { a: scene.along(spot.x), y: spot.y + 0.5 * me.s * Math.sin(clockNow() / 16) }); });
  over(me);                              // (so that what the blow does to the ground is done to the ground)
  const t0 = clockNow();
  p.eyes = 'wide'; p.grip = UP;
  await hold.struck(g, () => { const t = Math.min(1, (clockNow() - t0) / 220); me.rot = -dir * 0.12 * t; });
}
// What is left of it: the string has torn, the moon swings back onto its feet, rolls off along the ground and up into the sky again, and the stags sit down.
const ROLLS = 660, SITS = 1700, ROLL_SCALE = 0.28;
function rollsOff(me, scene, foe) {
  const { silver, u, c, dir, size, herd, moon } = scene, { W, H } = env, t0 = clockNow(), r = Math.floor(HORN * size / u), picture = scene.moonAt(0), own = moonShape(r, 0).radius * u, radius = own + 0.12 * r * u, ends = scene.horn(0), taken = [];
  const low = floorY(), from = { a: moon.a - Math.cos(moon.rot) * own * ROLL_SCALE, y: moon.y - Math.sin(moon.rot) * own * ROLL_SCALE }, sits = PACK.map((q, i) => (q[0] === 'stag' ? scene.runner(i, t0) : null)).filter(q => q && q.a < 0.97 * W).slice(0, 3)
    // (Beside the other god and beside each other, never on top of anybody.)
    .map((q, i) => { const { x: runs } = scene.at(q.a, 0), room = 30 * partOf(c) * c, free = x => x > 0 && x < W && [foe.x, ...taken].every(other => Math.abs(other - x) >= room), x = [0, 1, -1, 2, -2, 3, -3, 4, -4].map(n => runs + n * room / 2).find(free) ?? runs, g = (taken.push(x),  surfaceBelow(x, q.y).g); return { x, from: q.y, y: g.y - FEET.sits * partOf(c) * c, face: i % 2 ? -dir : dir }; });
  const prop = { kind: 'moonrolls', owner: me, moonSize: size * ROLL_SCALE, aboveFloor: true, alpha: 1, draw(now) {
    const { ctx } = env, t = now - t0;
    if (t >= Math.max(ROLLS, SITS)) { props.delete(prop); return; }
    if (t < ROLLS) {
      // (It rolls like the whole moon would, whose middle this is.)
      const drops = easeInOut(part(t, 0, 190)), rolls = part(t, 190, ROLLS) ** 1.5, rises = part(t, 370, ROLLS) ** 2, a = lerp(from.a, moon.a, drops) - 1.5 * own * rolls, y = lerp(from.y, low - radius * ROLL_SCALE, drops) - rises * (H + 1.4 * own * ROLL_SCALE);
      const rot = lerp(moon.rot, ON_ITS_BACK, drops) + 0.2 * Math.sin(part(t, 190, 420) * 2 * Math.PI) - 1.5 * rolls;
      ctx.save();
      if (dir < 0) { ctx.translate(W, 0); ctx.scale(-1, 1); }
      ctx.translate(Math.round(a), Math.round(y)); ctx.rotate(rot); ctx.scale(ROLL_SCALE, ROLL_SCALE); ctx.translate(own, 0);
      // The two ends of the string.
      for (const side of [-1, 1]) if (t < 310) { ctx.save(); ctx.globalAlpha = 1 - t / 310; ctx.translate(ends.x, side * ends.y); ctx.rotate(-side * (Math.PI / 2 + 0.9 * Math.sin(t / 60) * Math.exp(-t / 260) + 0.7 * easeOut(part(t, 0, 200)))); ctx.fillStyle = silver[0]; ctx.fillRect(0, -c, ends.y * (1 - 0.5 * part(t, 0, 300)), 2 * c); ctx.restore(); }
      show(ctx, picture, u);
      ctx.restore();
    }
    for (const q of sits) { const k = part(t, 0, 260); ctx.save(); ctx.globalAlpha = part(SITS - t, 0, 420); ctx.translate(Math.round(q.x), Math.round(lerp(q.from, q.y, k * k))); if (q.face < 0) ctx.scale(-1, 1); show(ctx, k < 1 ? herd.stag[2] : herd.sits, c); ctx.restore(); }
  } };
  return prop;
}

// Her own through another god's: her bow drawn, a small moon around it, and the arrow of moonlight, as large as from the moon.
async function shootsThrough(g, from, foe, hit) {
  const me = g.me, s = me.s, p = me.pose, { W, H } = env, dir = Math.sign(foe.x - me.x) || me.face || 1, silver = silverOf(me), c = Math.max(2, Math.round(H / 270)), long = Math.max(16, Math.round(0.42 * W / c)), pictures = {}, herd = {}, flowers = [];
  let small;
  function* art() {
    small = yield* moonPicture(12, 0.4, silver); yield;
    yield* arrowPictures(pictures, long, silver);
    yield* herdPictures(herd, partOf(c), silver, true);
    yield* flowerPictures(flowers, silver);
  }
  const aim = () => { const hand = fist(me), at = from.there ? from : middleOf(foe); return clamp(Math.atan2(at.y - hand.y, Math.abs(at.x - hand.x)), -0.7, 0.7); };
  const glow = { kind: 'smallmoon', owner: me, aboveFloor: true, alpha: 0, draw() { if (!small) return; const { ctx } = env, q = fist(me); ctx.save(); ctx.translate(Math.round(q.x + dir * 3 * s), Math.round(q.y)); if (dir < 0) ctx.scale(-1, 1); ctx.rotate(Math.PI / 2 - p.armR); show(ctx, small, s); ctx.restore(); } };
  const it = { kind: 'silverarrow', owner: me, aboveFloor: true, alpha: 1, head: null, at: null, drawFront(now) {
    if (!it.at) return;
    const { head, shaft } = pictures, { ctx } = env, { x, y, way, far } = it.at, n = clamp(Math.round(far / c) - 15, 0, shaft.w), angle = Math.atan2(way[1], way[0]);
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); if (dir < 0) ctx.scale(1, -1); ctx.imageSmoothingEnabled = false;
    if (n) ctx.drawImage(shaft.canvas, 0, 0, n, shaft.h, -(n + 15) * c, shaft.y * c, n * c, shaft.h * c);
    show(ctx, head, c);
    // (A stag on either side of it.)
    for (const side of [-1, 1]) if (far > 90 * c * (side < 0 ? 0.7 : 1)) { ctx.save(); ctx.translate(-(side < 0 ? 44 : 70) * c, side * 19 * c); ctx.rotate(0.2 * Math.sin(now / 60 + side)); show(ctx, herd.stag[Math.floor(now / 85 + side) % 4], c * 0.62); ctx.restore(); }
    ctx.restore();
  } };
  setShape(me, 'side', 'side', dir);
  try {
    Object.assign(p, { variant: 'nobow', grip: UP, wrist: 0, eyes: 'wide', armR: 0.35 });
    props.add(glow);
    const ready = k => {
      p.armR = lerp(0.35, Math.PI / 2 - aim(), k); p.grip = k > 0.35 ? 'bowPulled' : UP; glow.alpha = 0.9 * k; me.rot = -dir * 0.08 * k;
      const q = fist(me), w = rand(0, 2 * Math.PI), d = rand(9, 16) * s;
      fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: q.x + Math.cos(w) * d, y: q.y + Math.sin(w) * d, vx: -Math.cos(w) * d * 3, vy: -Math.sin(w) * d * 3, life: 320, size: rand(0.6, 1.2), color: pick(silver.slice(0, 3)), fade: 1 });
    };
    await Promise.all([prepare(g, art()), animate(420, g, t => ready(easeOut(t)))]);
    await from.comes(g, () => ready(1));
    p.grip = UP; pulse(me, 'sideSquash');
    props.add(it);
    await flies(g, arrowTip(me), from, foe, at => { it.at = at; it.head = { x: at.x, y: at.y }; glow.alpha = Math.max(0, glow.alpha - 0.08); }, (at, way) => {
      hit(at, way);
      flare(me, at.x, at.y, silver, { n: 26, speed: 46, arm: 5, aboveFloor: true });
      slam(me, foe.x, foe.y, 1, false, true);
      props.delete(it);
      const low = groundUnder(foe), spots = foe.jump < foe.s ? Array.from({ length: 9 }, (_, i) => ({ x: foe.x + (i - 4) * 5 * s + rand(-s, s), y: low.y, late: 60 * Math.abs(i - 4), most: pick([2, 3, 4]) })).filter(q => q.x > low.x1 && q.x < low.x2) : [];
      from.leaves(bloom(me, spots, flowers, c, 1700));
      for (let i = 0; i < 40; i++) { const far = Math.min(it.at.far, long * c) * i / 40; fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: at.x - way[0] * far, y: at.y - way[1] * far, vx: way[0] * rand(4, 26) * s, vy: rand(-8, 8) * s, life: rand(300, 620), size: rand(0.8, 1.7), color: pick(silver.slice(0, 4)), shrink: true, fade: 1 }); }
    });
    await animate(420, g, t => { me.rot = -dir * 0.08 * (1 - t); p.armR = lerp(Math.PI / 2, 0.35, easeInOut(t)); });
  } finally {
    for (const prop of [it, glow]) props.delete(prop);
    noGlints(me);
    putAway(me);
    p.eyes = 'center'; me.rot = 0;
  }
}

export default {
  label: 'Moon bow',
  meets: { lands: 4460, clash },
  ultra: (g, targets, strike) => moonbow(g, targets, strike),
  comes: (g, foe, hold) => moonbow(g, [before(foe, g.me)], null, hold),
  through: shootsThrough,
};
