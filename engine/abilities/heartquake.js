// A kiss with weight. Each beat comes from a different shoulder of the heart hitting the floor.
// Whoever it is for may get away before the kiss has reached it (miss.js): then the heart is large at once, comes down on the bare ground and breaks,
// and one petal finds its way back into her hand.
import { env, clockNow, animate, clamp, easeOut, easeInOut, lerp, hash } from '../core.js';
import { cast, setShape, handPoint, drawCompanion, spanOf } from '../companion.js';
import { props } from '../stage.js';
import { FLOOR, floorY } from '../world.js';
import { duelOn } from '../duel.js';
import { clickable, clickBoxes } from '../clickable.js';
import { keeps } from '../lost.js';
import { blit, sprite } from '../pixels.js';
import { blendHex } from '../color.js';
import { loveOf, petalsOf, heartPx } from './hearts.js';
import { holdAt, gripAngle, along, fist, EMPTY } from './weapons.js';
import { eyeSquares } from './anybody.js';
import { emptyPlace, lastSeen, room, animateUntil } from './miss.js';

const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const wave = (t, a, b) => Math.sin(Math.PI * part(t, a, b));
const WHITE = '#FFFFFF', GOLD = '#FFBF32', LEMON = '#FFF1A4';
const KISS = 1340, LAND = 2870, HIT = 6230, PEEL = 7630, END = 9680;
const ROUND = 4510, TOPPLE = 5930;               // ms: it has gone round once and stands as it landed; it comes down over its last shoulder, point first
const BEATS = [LAND, 3530, 3840, 5060, 5500];    // ms: a shoulder or the point thumps down on the floor
const LAST = 1500, FLIES = 840, MISSED = 1080;   // ms: when whoever it is for may still get away, until the heart is down then, and until all is gone

// Half widths below the two round shoulders. The tip curves inward at the very end.
const widths = [32,32,32,32,32,31,31,31,30,30,29,29,28,28,27,26,26,25,24,23,22,22,21,20,19,18,17,16,15,14,13,12,11,10,9,8,7,6,5,4,3,2,1];
const edges = Array.from({ length: 60 }, (_, r) => {
  const d = Math.round(Math.sqrt(Math.max(0, 17 ** 2 - (r - 16.5) ** 2)));
  return r < 17 ? [Math.max(0, 15 - d), 15 + d] : [0, widths[r - 17]];
});

// Lowest corner of the actual pixels, including the flat between two successive contacts.
function foot(angle) {
  const sin = Math.sin(angle), cos = Math.cos(angle);
  let y = -Infinity, x = 0;
  for (let r = 0; r < 60; r++) {
    const c = sin < 0 ? -edges[r][1] : edges[r][1], v = r - 30 + (cos > 0 ? 1 : 0);
    const down = c * sin + v * cos;
    if (down > y) { y = down; x = c * cos - v * sin; }
  }
  return { x, y };
}

function star(x, y, u, color = WHITE) {
  const { ctx } = env;
  if (u < 0.4) return;
  const s = Math.max(1, Math.round(u));
  ctx.fillStyle = color;
  for (const [w, h] of [[1, 9], [3, 3], [7, 1]]) ctx.fillRect(Math.round(x - w * s / 2), Math.round(y - h * s / 2), w * s, h * s);
}

// Rose glass. Light caught in the rim, a curved white window in the high shoulder,
// and a little pool of reflected gold near the tip. Keep the glass for the whole turn.
function glass(me) {
  const [light, pale, pink, red] = loveOf(me);
  const ruby = blendHex(red, '#690431', 0.57), dark = blendHex(red, '#43042F', 0.77);
  const soft = blendHex(pale, pink, 0.52), hot = blendHex(red, pink, 0.46);
  const canvas = document.createElement('canvas'), ink = canvas.getContext('2d');
  let ready = false;
  function color(x, y, edge) {
    const dx = Math.abs(x) - 15, dy = y + 13, r = Math.hypot(dx, dy);
    const depth = y < -12 ? 17 - r : Math.min(edge * 0.8, Math.hypot(x, y + 21));
    const top = y + x * 0.25, bottom = y + Math.abs(x + 2) * 0.85;
    if (x < -14 && dy < 1 && r > 7 && r < 13.7 && dx - dy > 9) return light;
    if ((x + 25) ** 2 + (y + 9) ** 2 < 5 || (x + 11) ** 2 + (y + 24) ** 2 < 4) return light;
    if (x > 9 && dy < -7 && r > 9 && r < 13) return x < 17 ? light : pale;
    if (depth < 1.4) return top < -14 ? LEMON : top < 1 ? soft : hot;
    if (depth < 3 && top < -14) return pale;
    if (bottom > 22 && x > 0 && depth > 2 && depth < 4) return bottom > 25 ? GOLD : soft;
    if (bottom > 21 && x < -5 && depth > 2 && depth < 4) return pink;
    if (depth < 3.8 && top > -6) return dark;
    if (depth < 6.3 && top > -9 || bottom > 20) return ruby;
    if (depth < 4 && x > 0 || bottom > 16 || top > 12) return red;
    if (top < -16 && r < 15) return soft;
    // Two bands of reflected sky bow across the domed face.
    const gleam = y - 0.009 * (x + 3) ** 2 + 0.24 * x;
    if (gleam < -12 && depth > 4) return pink;
    if (gleam < -9 && depth > 6) return soft;
    if (gleam < -6 && depth > 5) return pink;
    if (top > 8 + Math.abs(x) * 0.22 && depth > 8) return hot;
    return top > 3 || depth < 7 ? red : hot;
  }
  function prepare() {
    canvas.width = 64; canvas.height = 60;
    const px = [];
    edges.forEach(([inside, outside], r) => {
      for (let c = -outside; c < outside; c++) {
        const x = c + 0.5;
        if (Math.abs(x) >= inside) px.push([c + 32, r, color(x, r - 29.5, outside - Math.abs(x))]);
      }
    });
    blit(px, 0, 0, 1, 0, null, null, ink);
    ready = true;
  }
  const forget = keeps(() => { ready = false; });
  return {
    release() { forget(); canvas.width = canvas.height = 0; },
    show({ x, y, u, angle }, t) {
      if (!ready) prepare();
      const { ctx } = env;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(angle);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(canvas, -32 * u, -30 * u, 64 * u, 60 * u);
      ctx.restore();
      for (const [a, b, delay] of [[-24, -23, 0], [22, -24, 420], [12, 12, 710], [-25, 3, 820]]) {
        const k = wave((t + delay) % 1060, 0, 590);
        star(x + (a * Math.cos(angle) - b * Math.sin(angle)) * u, y + (b * Math.cos(angle) + a * Math.sin(angle)) * u, u * (delay > 710 ? 0.77 : 1.65) * k, delay === 710 ? LEMON : WHITE);
      }
    },
  };
}

function admirerInk(me) {
  const [q, r, d] = petalsOf(me), [, , pink, red] = loveOf(me);
  const colors = { q, r, d, g: '#218054', l: '#7DCC6C' };
  return {
    rose: sprite('.rrrd.\nrqrdrr\nrrdqqd\n.drrd.\n..gg..\n...gll\n.llgg.\n..gg..\n...g..', colors, -3, -9),
    eyes: heartPx(0, [WHITE, red, red]), little: heartPx(2, [WHITE, pink, red]),
    smile: sprite('w...w\n.www.', { w: '#FF99AE' }, -2, 0),
    paper: sprite('.qwwqq..qqwwqq..\nqppppppppppppppq\n..dddddddddddd..\n......dddd......', { w: WHITE, p: pink, d: red, q }, -16, -4),
    petal: [r, GOLD, WHITE, d].map(c => sprite('.aa\nbac\ncc.', { a: c, b: WHITE, c: blendHex(c, d, 0.33) }, -1, -1)),
  };
}

function pose(me, dir, t) {
  const p = me.pose, mirror = t < 975 || t > 7810;
  const filing = t > 3370 && t < 7430;
  const lift = easeOut(part(t, 90, 490)) - part(t, 790, 975) + easeOut(part(t, 7810, 8210));
  const blow = wave(t, 1120, 1600);
  setShape(me, filing ? 'normal' : 'side', filing ? 'front' : 'side', mirror && t < 975 ? -dir : dir);
  p.grip = mirror ? 'mirror' : EMPTY;
  p.eyes = t > 650 && t < 1490 || t > 8960 ? 'closed' : filing ? 'down' : 'center';
  me.rot = dir * (0.09 * wave(t, 330, 840) - 0.13 * wave(t, 1010, 1330) + 0.17 * blow + 0.07 * wave(t, 8170, 9000));
  if (filing) p.armR = 'crossed';
  else holdAt(me, mirror ? 1.95 * lift : (2.45 - 0.95 * part(t, KISS, 1520)) * (1 - part(t, 1760, 2240)), 0.85);
  p.armL = filing ? 'crossed' : 'side';
  p.armsFront = filing;
}

function manicure(me, t, ms) {
  const { ctx } = env, s = me.s;
  if (me.pose.grip === 'mirror') {
    const q = along(me, fist(me), gripAngle(me), 4);
    star(q.x, q.y, s * (wave(t, 320, 940) + wave(t, 8230, 8930)));
  } else if (me.pose.armsFront) {
    const slide = Math.sin(ms / 87), q = fist(me);
    ctx.save(); ctx.translate(Math.round(q.x + s * slide), Math.round(q.y)); ctx.rotate(-0.49);
    ctx.fillStyle = '#CDD5F1'; ctx.fillRect(-6 * s, -s, 8 * s, 2 * s);
    ctx.fillStyle = WHITE; ctx.fillRect(-6 * s, -s, 8 * s, s);
    ctx.fillStyle = GOLD; ctx.fillRect(s, -s, 3 * s, 2 * s); ctx.restore();
    star(q.x - 4 * s, q.y + s, Math.max(0, slide) * s * 0.64);
  }
}

// The kiss that has missed, from where it is just now (h) to the empty place: up, larger and larger, once around, and down on its point. Then it breaks.
async function shatters(g, dir, h, place, art, ink) {
  const me = g.me, raised = place.y < floorY() - 1;
  const u = Math.min((raised ? 0.56 : 0.9) * room() / 32, Math.max(place.y / 62, 24 / 60 * me.s));
  const down = { x: place.x, y: place.y - 30 * u }, top = Math.max(26 * u, down.y - 0.36 * floorY());
  const at = { ...h }, kiss = { owner: me, kind: 'kiss', draw(now) { const { ctx } = env; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip(); art.show(at, now); ctx.restore(); } };
  let pieces = null;
  props.add(kiss);
  try {
    await animate(FLIES, g, k => {
      const up = easeOut(part(k, 0, 0.62)), falls = part(k, 0.62, 1) ** 2;
      // On a window even the spinning shoulder can reach the runner. Keep the whole
      // diagonal on the approach side until the runner has started away from it.
      const beside = down.x - dir * (44 * u + 12 * place.s);
      const x = raised ? lerp(lerp(h.x, beside, easeInOut(part(k, 0, 0.6))), down.x, easeInOut(part(k, 0.6, 0.94)))
        : lerp(h.x, down.x, easeInOut(part(k, 0, 0.74)));
      Object.assign(at, { x, y: lerp(lerp(h.y, top, up), down.y, falls), u: lerp(h.u, u, easeInOut(part(k, 0, 0.7))), angle: lerp(h.angle, dir * 2 * Math.PI, easeInOut(part(k, 0, 0.9))) });
      pose(me, dir, LAST + k * FLIES);
    });
    props.delete(kiss);
    pieces = broken(me, art, ink, at);
    setShape(me, 'side', 'side', dir);
    await animate(MISSED, g, k => {
      const ms = k * MISSED, sulks = ms > 520;
      // She sees it, catches the petal, and turns away from the whole thing.
      Object.assign(me.pose, { grip: EMPTY, eyes: ms < 300 ? 'wide' : sulks ? 'closed' : 'center', armR: sulks ? 'crossed' : 'reach', armL: sulks ? 'crossed' : 'side', armsFront: sulks });
      if (sulks) setShape(me, 'normal', 'front');
    });
  } finally { for (const prop of [kiss, pieces]) props.delete(prop); }
}

// The two shards split on contact, then tile by tile turn into petals.
// One makes its way back to her outstretched hand.
function broken(me, art, ink, h) {
  const since = clockNow(), { x, y, angle, u } = h;
  const pieces = { kind: 'petals', owner: me, draw(now) {
    const t = now - since, split = part(t, 0, 320);
    if (split === 1) return;
    const { ctx } = env;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
    ctx.globalAlpha = (1 - split) * 0.94;
    const crack = [[0,-31], [0,-15], [-5,-4], [3,0], [-4,11], [2,15], [0,30]];
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(angle);
      ctx.translate(side * (1.4 + split * 9) * u, split * 8 * u);
      ctx.rotate(side * split * 0.3);
      ctx.beginPath(); ctx.moveTo(side * 33 * u, -31 * u);
      for (const [a, b] of crack) ctx.lineTo(a * u, b * u);
      ctx.lineTo(side * 33 * u, 30 * u); ctx.clip();
      art.show({ x: 0, y: 0, angle: 0, u }, 0);
      ctx.restore();
    }
    ctx.restore();
  }, drawFront(now) {
    const t = now - since, k = part(t, 150, 1060), { ctx } = env;
    if (k === 1) { props.delete(pieces); return; }
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
    thump(ink, x, y + 30 * u, t, 10 * u, false);
    for (let i = 0; i < 36 && k > 0; i++) {
      const col = i % 6 - 2.5, row = Math.floor(i / 6) - 2.5;
      const a = col * (8 - row) * u, b = row * 9 * u;
      const px = x + a * Math.cos(angle) - b * Math.sin(angle) + col * k * u * 10 + Math.sin(i + k * 13) * 3 * u;
      const py = y + a * Math.sin(angle) + b * Math.cos(angle) + u * k * (77 * k - 28 * hash(i, 2, 1));
      const size = Math.round(u * (1 - k) * (1.1 + 1.5 * hash(i, 1, 2)));
      if (size > 0) blit(ink.petal[i % 4], px, py, size, now, null);
    }
    const catchIt = easeOut(part(t, 40, 315)), hand = fist(me);
    const px = lerp(x, hand.x, catchIt), py = lerp(y, hand.y - 2 * me.s, catchIt) - 8 * u * Math.sin(catchIt * Math.PI);
    ctx.globalAlpha = 1 - part(t, 430, 680);
    blit(ink.petal[0], px, py, 2 * me.s, now, null);
    star(px, py, me.s * wave(t, 285, 545), LEMON);
    ctx.restore();
  } };
  props.add(pieces);
  return pieces;
}

// Angle in turns. Pitch forward onto the first shoulder, roll over the notch onto the second,
// pause on the long climb up the point. The second turn takes longer as it gets heavier.
const roll = [
  [LAND, 0, 0.15], [3110, -0.035, 0.16], [3420, 0.051, 0.18],
  [3530, 0.134, 0.21], [3600, 0.147, 0.21], [3840, 0.501, 0.24], [3910, 0.511, 0.24],
  [4180, 0.81, 0.28], [4510, 1, 0.33], [4830, 1.035, 0.37],
  [5060, 1.134, 0.44], [5150, 1.148, 0.44], [5500, 1.501, 0.51], [5600, 1.512, 0.51],
  [5930, 1.76, 0.63], [6090, 1.831, 0.71], [HIT, 1.93, 0.87], [6320, 1.936, 0.88], [6690, 2, 0.94],
  [6870, 2.015, 0.93], [7230, 2.18, 0.9], [7970, 2.71, 0.84],
];
// once: it goes round only once (on a short way), from as small as it landed.
function rolled(t, once) {
  const short = once && t > LAND && t < HIT, at = short ? lerp(ROUND, HIT, part(t, LAND, HIT)) : t;
  const small = short ? lerp(0.15 / 0.33, 1, easeOut(part(t, LAND, 4400))) : 1;
  const j = roll.findIndex(([ms], i) => i && ms >= at), [a, turn, size] = roll[j - 1], [b, next, tall] = roll[j], k = part(at, a, b);
  return { turn: lerp(turn, next, k), size: lerp(size, tall, k) * small };
}
const across = (dir, f) => (dir > 0 ? f : 1 - f) * env.W;
// tips: where the blow lands on each of them, from the first to the last. A single one runs ahead of it (chase).
function heart(me, dir, t, tips, contact, chase) {
  const h = floorY();
  const kiss = part(t, KISS, LAND);
  const { turn, size } = rolled(t, chase?.once), flight = Math.sin(kiss * Math.PI);
  const angle = dir * (turn * Math.PI * 2 + 0.32 * Math.sin(kiss * 10) * flight);
  const u = lerp(0.045, size, kiss ** 3) * h / 60;
  const low = foot(angle), last = tips.at(-1);
  const first = tips[0] - dir * Math.sin(0.14 * Math.PI) * h * 0.435;
  const launch = me.x + dir * 6 * me.s;
  const land = chase ? chase.behind(LAND) : clamp(me.x + dir * Math.min(h * 0.15, dir * (first - me.x) - h * 0.12), h * 0.08, env.W - h * 0.08);
  const run = part(t, LAND, HIT);
  let x = lerp(launch, land, easeOut(kiss)) + dir * h * 0.04 * Math.sin(7 * kiss) * flight;
  // Save a stretch for the last lunge. The rest of the travel follows the turns,
  // slowing almost to a stop as the glass balances on its point.
  const along = Math.max(0, Math.abs(angle) / (Math.PI * 2) - 0.02) / 1.91;
  if (t >= LAND) x = chase ? lerp(chase.behind(t), first, easeInOut(part(t, chase.topple, HIT)))
    : lerp(land, first, 0.68 * along + 0.18 * run + 0.14 * part(t, 6090, HIT));
  if (t >= HIT) {
    // The runners needn't be evenly spaced. Pivot on each in turn, at its own beat.
    // The first frame past a beat shows that contact even when the clock stepped past it.
    const beat = contact ?? part(t, HIT, 6690) * (tips.length - 1), i = Math.floor(beat);
    x = lerp(tips[i], tips[i + 1] ?? last, beat - i) + Math.sin(angle) * 30 * u;
  }
  if (t >= 6870) x = lerp(last + dir * h * 0.044, across(dir, 1 + h / env.W * 0.65), part(t, 6870, 7970));
  const y = lerp(me.y - 8 * me.s, h - low.y * u, kiss ** 3) - flight * h * (0.31 + 0.044 * Math.sin(13 * kiss));
  return { x, y: Math.max(low.y * u * 0.6, y), angle, u, contact: x + low.x * u };
}

// Gold and white petals, the dust that runs along the floor and a fan of light on the last beat.
function thump(ink, x, y, t, size, big) {
  if (t < 0 || t >= 840) return;
  const { ctx } = env, k = t / 840, spread = easeOut(k);
  ctx.save();
  ctx.globalAlpha = 1 - k * k;
  for (let i = 0; i < (big ? 32 : 12); i++) {
    const dir = i % 2 ? 1 : -1, f = hash(i, 2, 8), v = hash(i, 4, 7);
    const dx = size * dir * (0.35 + 0.93 * f), dy = size * (0.31 + 0.74 * v);
    const px = x + dx * spread, py = y - dy * Math.sin(k * Math.PI) * (i % 3 ? 0.84 : 0.13);
    const s = Math.max(1, Math.round(size / (big ? 36 : 24) * (1.3 - k) * (0.5 + f)));
    if (i % 3 === 0) {
      ctx.fillStyle = i % 2 ? '#F9B08B' : '#FFD584';
      ctx.fillRect(Math.round(px - 3 * s), Math.round(py - 2 * s), 6 * s, 2 * s);
      ctx.fillStyle = '#FFF8ED';
      ctx.fillRect(Math.round(px - 2 * s), Math.round(py - 3 * s), 3 * s, s);
    } else if (i % 3 === 1) blit(ink.petal[i % 4], px, py - s, s, t, null);
    else star(px, py, s * 0.55, i % 2 ? LEMON : GOLD);
    if (big && i < 13 && k < 0.53) {
      ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate((i - 6) * 0.24);
      const length = Math.round(size * (0.64 + f) * (1 - k / 0.53)), width = Math.ceil(size / 52);
      const start = -length - Math.round(spread * size * 0.68);
      ctx.fillStyle = i % 2 ? GOLD : LEMON; ctx.fillRect(-width, start, 2 * width, length);
      ctx.fillStyle = WHITE; ctx.fillRect(0, start, width, length);
      if (i % 2) star(0, start, width, GOLD);
      ctx.restore();
    }
  }
  ctx.restore();
}

// Where they run, in one row on each side of her: each one's mark (just before the blow) and where the blow finds it (at). Everybody has room for its
// own width, as near to where it is meant to be as that allows. Whoever has none on its side of her goes to the other one, the nearest to her first.
// Where there isn't room for all, they are as far apart as it goes.
function placesFor(me, foes, dir) {
  const n = foes.length, reach = q => Math.max(...spanOf(q).map(Math.abs)) * q.s, wide = foes.map(reach), hers = reach(me), gap = 3 * me.s;
  // Keep the place each has when the kiss begins, even if it leaves in the meantime.
  const aims = foes.map(o => o.x), blow = i => aims[i], order = [...foes.keys()].sort((a, b) => dir * (a - b));      // (from left to right)
  // The room that is left over, with so many of them on her left (on the side that has less of it).
  const spare = left => Math.min(...[[order.slice(0, left), me.x], [order.slice(left), env.W - me.x]].map(([list, room]) =>
    (list.length ? room - hers - list.reduce((sum, i) => sum + 2 * wide[i] + gap, 0) : Infinity)));
  const wished = order.filter(i => (blow(i) - me.x || dir) < 0).length, splits = [...order.keys(), n];
  const left = splits.filter(k => spare(k) >= 0).sort((a, b) => Math.abs(a - wished) - Math.abs(b - wished))[0]
    ?? splits.sort((a, b) => spare(b) - spare(a))[0];
  function row(list, from, to, out, wish, places) {
    if (!list.length) return;
    let lo = from + wide[list[0]], hi = to - wide[list.at(-1)], x = list.map(wish);
    const next = k => wide[list[k]] + wide[list[k + 1]] + gap;
    x.forEach((at, k) => { x[k] = Math.max(at, k ? x[k - 1] + next(k - 1) : lo); });
    for (let k = x.length - 1; k >= 0; k--) x[k] = Math.min(x[k], k < x.length - 1 ? x[k + 1] - next(k) : hi);
    if (x[0] < lo) {
      if (hi < lo) lo = hi = out > 0 ? hi : lo;                    // (rather on her than off the screen)
      const far = x.map((_, k) => x.slice(0, k).reduce((sum, _, j) => sum + next(j), 0));
      x = far.map(d => lerp(lo, hi, d / (far.at(-1) || 1)));
    }
    list.forEach((i, k) => { places[i] = x[k]; });
  }
  const lay = wish => {
    const places = [];
    row(order.slice(0, left), 0, me.x - hers - gap, -1, wish, places);
    row(order.slice(left), me.x + hers + gap, env.W, 1, wish, places);
    return places;
  };
  let laid = null;
  const now = () => (laid?.W === env.W && laid.x === me.x ? laid : laid = { W: env.W, x: me.x, at: lay(blow), mark: lay(i => blow(i) - dir * 0.115 * env.W) });
  return { side: i => (order.indexOf(i) < left ? -1 : 1), room: i => hers + wide[i] + gap, at: i => now().at[i], mark: i => now().mark[i] };
}

// A single one runs for it, from the thump until the blow: away from her and ahead of the glass, as far as there is room, and is caught where it is
// then. With less room the glass comes sooner. Whoever has its back to the edge turns round and looks up at it.
const PACE = 40, STARTLE = 300, SPRINT = 250;    // squares a second; ms: until it runs, and until it is at full speed
const ROLL = HIT - LAND, SHORT = 1100;           // ms: how long the glass rolls, and how long where there is no room at all
function chaseOf(me, foe, dir, places) {
  const reach = o => Math.max(...spanOf(o).map(Math.abs)) * o.s, wide = reach(foe), from = places.at(0), fast = PACE * foe.s / 1000, h = floorY();
  const others = cast.filter(o => o !== me && o !== foe && o.alpha >= 0.5 && o.y >= h - 1).map(o => ({ x: o.x, near: reach(o) + wide }));
  // Not all the way to the edge where it needn't: the glass is wide. And never into somebody who stands there, unless there is no other place.
  const edge = Math.max(0, dir > 0 ? env.W - wide - from : from - wide);
  const room = Math.min(fast * (ROLL - STARTLE - SPRINT / 2), Math.max(edge - 0.16 * h, Math.min(edge, 0.3 * h)));
  let far = room;
  while (far > 0 && others.some(o => Math.abs(from + dir * far - o.x) < o.near)) far -= foe.s;
  if (far <= 0) far = room;
  const takes = far ? far / fast + SPRINT / 2 : 0, lasts = clamp(STARTLE + takes, SHORT, ROLL);
  const once = lasts < 2540, when = at => (once ? lerp(LAND, HIT, part(at, ROUND, HIT)) : at), topple = when(TOPPLE);
  // The time that has passed when the glass is at t, and the other way round.
  const ms = t => (t < LAND ? t : t < HIT ? lerp(LAND, LAND + lasts, part(t, LAND, HIT)) : t - ROLL + lasts);
  const story = ms => (ms < LAND ? ms : ms < LAND + lasts ? lerp(LAND, HIT, part(ms, LAND, LAND + lasts)) : ms - lasts + ROLL);
  // How much of its way it has behind it.
  const gone = t => {
    const a = ms(t) - LAND - STARTLE, k = part(a, 0, SPRINT);
    return far ? Math.min(1, fast * (k * k * SPRINT / 2 + Math.max(0, a - SPRINT)) / far) : part(a, -STARTLE, 0);
  };
  // Where the middle of the glass is: always forward, and never so far on that it could touch the one that runs.
  const spots = [];
  for (let i = 40, last = Infinity; i >= 0; i--) {
    const t = lerp(LAND, topple, i / 40);
    spots[i] = last = Math.min(last, dir * from + far * gone(t) - wide - 3 * foe.s - 0.58 * rolled(t, once).size * h);
  }
  const behind = t => { const at = part(t, LAND, topple) * 40, i = Math.min(39, Math.floor(at)); return dir * lerp(spots[i], spots[i + 1], at - i); };
  return { far, get to() { return clamp(from + dir * far, wide, env.W - wide); }, lasts, ms, story, gone, still: t => ms(t) - LAND - STARTLE - takes,
    once, topple, behind, beats: once ? [LAND, ...BEATS.filter(at => at > ROUND).map(when)] : BEATS };
}

// In a duel they run for real so they can be picked up along the way. A cut leaves them
// where they were last seen for the duel to land. In a strip they go back to their marks.
// Keep their looks at the blow until the paper peels.
function runner(me, foe, i, n, dir, places, claim, chase) {
  const fight = duelOn(), duel = fight?.ultra?.targets.includes(foe);
  const fighter = duel && fight.f.get(foe);
  const watching = duel && fight.watchRuns?.get(foe);
  const seen = lastSeen(foe), f = i / Math.max(1, n - 1), at = HIT + f * 460;
  const side = places.side(i), room = places.room(i);
  const o = { foe, at, i, get here() { return !o.gone && seen().here; },
    get x() { return o.spot ?? chase?.to ?? places.at(i); },
    hit(strike) {
      o.struck = true;
      const { here, alpha, x, y } = seen(), ready = here && alpha >= 0.5;
      const tint = ready && foe.tint;
      if (ready && duel && chase) o.spot = x;                      // (where it has got to; in a strip it is only drawn there)
      if (ready) Object.assign(foe, { x: o.x, y: floorY() });
      let accepted = false;
      try { accepted = strike(foe); }
      finally {
        if (ready && o.here && (!duel || !accepted)) Object.assign(foe, { x, y });
      }
      if (!accepted || !ready || !o.here) { o.gone = true; return; }
      o.lit = true;                                                // (the light stays where the blow was, whoever is taken away from there)
      if (fighter) {
        fighter.heldBy = o.grip = { still: true, done: false, from: fight.ultra.by };
      } else if (watching && fight.watchHits?.has(watching)) {
        // The blow counts now. Deliver it to this watch run only when its admirer is back on its feet.
        o.waiting = fight.watchHits.get(watching);
        fight.watchHits.delete(watching);
        foe.tint = tint;   // the paper replaces the whole body, including its flash
      } else if (duel) {
        // A helper goes straight into its own dazed pose. Let go at contact.
        Object.assign(foe, { jump: 0, moving: false, anchor: { ledge: FLOOR, dx: o.x - FLOOR.geom().x1, rest: 'stand' } });
        o.gone = true;
        return;
      }
      if (duel) Object.assign(foe, { moving: true, anchor: null, jump: 0 });
      o.copy = { ...foe, alpha: 1, pose: { ...foe.pose, sit: false, grip: EMPTY, eyes: 'closed', armL: 'reach', armR: 'reach', legs: 'stand' },
        view: 'front', shape: { ...foe.shapes.normal }, jump: 0, sink: 0, rot: 0, rotAround: 'feet', bob: 0, steady: true, hit: null, tint: null };
    },
    restore() {
      if (o.saved && o.here) Object.assign(foe, o.saved);
      o.saved = null;
    },
    release() {
      o.restore();
      if (o.waiting && o.here && fight.watchRuns.get(foe) === watching) {
        fight.watchHits.set(watching, o.waiting);
        o.waiting = o.copy = null;
        o.gone = true;
      }
      if (!o.grip) return;
      o.grip.done = true;
      if (fighter.heldBy === o.grip) fighter.heldBy = null;
    },
    // Keep the feet under the admirer before the windows take their clicks.
    follow(t) {
      if (!o.copy) return;
      const { x, y, here } = seen();
      if (!here) return;
      const c = o.copy, a = t - PEEL - i * 53, s = c.s, dir = Math.sign(me.x - o.x) || -1;
      const jump = wave(a, 405, 810), bounce = wave(a, 810, 1050);
      const elbow = n > 1 ? wave(a, 610, 1600) * Math.sin(a / 83) : 0;
      const home = duel ? 0 : easeInOut(part(t, 8940, 9590));
      const step = Math.min(s * (5 * jump + 2 * bounce + 3 * elbow), Math.max(0, Math.abs(me.x - o.x) - room));
      c.x = lerp(o.x + dir * step, x, home);
      c.y = lerp(floorY(), y, home) - Math.min(s * (11 * jump + 4 * bounce), Math.max(0, floorY() - 22 * s));
      c.face = dir;
      c.rot = dir * (0.21 * jump + 0.13 * elbow + 0.08 * wave(a, 810, 1900));
      if (duel) Object.assign(foe, { x: c.x, y: c.y });
      // Once a spectator lands from the second bounce, its own fall and return can begin.
      if (o.waiting && a >= 1050) o.release();
    },
    before(t) {
      o.restore();
      if (!o.here || t < 1560) return;
      if (!o.claimed) { claim?.(foe); o.claimed = true; }
      if (o.struck) {
        o.saved = { alpha: foe.alpha };
        foe.alpha = 0;
        return;
      }
      if (foe.alpha < 0.5) return;
      if (chase && t > 2650) return o.flees(t);
      const run = t > 4360, walk = t > 2650, turn = easeInOut(part(t, 4230, 4490));
      const stride = (Math.min(t, 4360) + i * 27) / 145 + Math.max(0, t - 4360) / 57;
      if (walk && duel && !o.from) {
        o.from = { x: foe.x, y: foe.y - foe.jump, t };
        Object.assign(foe, { anchor: null, dest: null, moving: true, jump: 0 });
      }
      const start = o.from ?? foe;
      const leave = o.from?.t ?? 2650, down = part(t, leave, leave + 660);
      const back = easeInOut(part(t, leave, Math.max(4460, leave + 730))), flee = easeInOut(part(t, 4360, at));
      const mark = places.mark(i), way = lerp(start.x, mark, back), x = lerp(way, o.x, flee);
      // One that has to get past her leaps over her head: up there before they would touch, and down again on its mark, over all the way it has left.
      const off = v => (v - me.x) * side / room, up = o.from && off(o.from.x) < 0 ? 1 - part(off(way), -clamp(-off(o.from.x), 1, 2.4), -0.85) : 1;
      const over = (1 - up ** 2) * (1 - part(off(way), 0.85, clamp(off(mark), 1, 2.2)) ** 2)
        * ((me.shape.bh + me.shape.leg) * 1.3 + 5) * me.s * part(t, leave, leave + 300);
      const y = lerp(start.y, floorY(), down * down) - over;
      if (o.from) Object.assign(foe, { x, y, jump: 0 });
      const arms = walk ? 'up' : 'side';
      const pose = { ...foe.pose, sit: false, eyes: walk ? 'wide' : 'closed', armL: arms, armR: arms, stride, legs: walk ? 'walk' : 'stand' };
      const picture = { x, y, pose, jump: (walk ? Math.abs(Math.sin(stride)) * foe.s * (1 + turn) : wave(t, 1670, 2370) * 2 * foe.s),
        rot: dir * (walk ? lerp(-0.16, 0.21, turn) : -0.08), view: run ? 'side' : 'front', face: dir, shape: run ? foe.shapes.side : foe.shapes.normal };
      o.saved = Object.fromEntries(Object.keys(picture).map(k => [k, foe[k]]));
      Object.assign(foe, picture);
    },
    // The one that runs for it. The thump makes it jump, it turns and is off. With its back to the edge it turns to the glass and looks up.
    flees(t) {
      if (duel && !o.from) {
        o.from = { x: foe.x, y: foe.y - foe.jump, t };
        Object.assign(foe, { anchor: null, dest: null, moving: true, jump: 0 });
      }
      const start = o.from ?? foe, ms = chase.ms(t), a = ms - LAND, leave = o.from?.t ?? 2650, down = part(ms, leave, leave + 660);
      const x = lerp(start.x, chase.to, chase.gone(t)), y = lerp(start.y, floorY(), down * down);
      if (o.from) Object.assign(foe, { x, y, jump: 0 });
      const still = chase.still(t), stuck = still > 0, away = a > STARTLE - 100 && !stuck && chase.far > 0;
      const stride = ms / 57, turn = easeInOut(part(a, STARTLE - 130, STARTLE + 130)), back = easeOut(part(still, 0, 200));
      const pose = { ...foe.pose, sit: false, eyes: stuck ? 'up' : 'wide', armL: 'up', armR: 'up', stride, legs: away ? 'walk' : 'stand' };
      const picture = { x, y, pose, jump: away ? Math.abs(Math.sin(stride)) * foe.s * (1 + turn) : (2 * wave(t, 2650, LAND) + 4 * wave(a, 0, STARTLE - 60)) * foe.s,
        rot: dir * (!chase.far ? lerp(-0.08, 0.13, back) : lerp(-0.08, 0.21, turn) - 0.08 * back) + (stuck ? 0.025 * Math.sin(ms / 31) : 0),
        view: away || stuck ? 'side' : 'front', face: stuck ? -dir : dir, shape: away || stuck ? foe.shapes.side : foe.shapes.normal };
      o.saved = Object.fromEntries(Object.keys(picture).map(k => [k, foe[k]]));
      Object.assign(foe, picture);
    },
  };
  return o;
}

function smitten(o, t, now, ink) {
  const c = o.copy, y = floorY(), x = o.x, s = c.s, a = t - PEEL - o.i * 53;
  const peel = easeOut(part(a, 0, 405));
  if (peel < 1) {
    const lift = Math.round(s * 5 * peel);
    const { ctx } = env;
    const pivot = Math.round(x + s * 8), rot = peel * 0.83;
    ctx.save(); ctx.translate(pivot, y); ctx.rotate(rot);
    blit(ink.paper, 0, 0, s, now, null);
    ctx.restore();
    const hit = clickable(ink.paper, c.look, now, { x: pivot, y, pivot: y, s, rot, lift: 0, floor: y, reach: Infinity }, o.paperHit);
    o.foe.hit = o.paperHit = hit;
    const boxes = clickBoxes(hit);
    o.foe.bbox = { l: Math.min(...boxes.map(b => b.x)), r: Math.max(...boxes.map(b => b.x + b.width)),
      t: Math.min(...boxes.map(b => b.y)), b: y };
    if (lift) star(x - 6 * s, y - 2 * lift, lift / 5, GOLD);
    return;
  }
  const jump = wave(a, 405, 810), bounce = wave(a, 810, 1050);
  const dir = c.face;
  drawCompanion(c, now);
  Object.assign(o.foe, { hit: c.hit, bbox: c.bbox });
  const eyes = o.eyes ??= eyeSquares(c);
  const { ctx } = env;
  ctx.globalAlpha = c.alpha;
  ctx.save(); ctx.translate(Math.round(c.x), Math.round(c.y)); ctx.rotate(c.rot);
  const half = Math.floor(eyes.length / 2);
  for (const side of [-1, 1]) {
    const first = eyes[side < 0 ? 0 : half], last = eyes[side < 0 ? half - 1 : eyes.length - 1];
    const dx = half && last ? (first[0] + last[0]) / 2 : side * 2;
    const dy = half && last ? (first[1] + last[1]) / 2 : -c.shape.bh * 0.55;
    blit(ink.eyes, dx * s, dy * s, s, now, null);
  }
  ctx.restore();
  const hand = handPoint(c, dir > 0 ? 'R' : 'L');
  blit(ink.rose, hand.x + dir * 2 * s, hand.y + s, s, now, null);
  const top = c.bbox.t - 4 * s;
  blit(ink.little, c.x, top - s * (4 * bounce + Math.sin(a / 130)), s, now, null);
  for (const side of [-1, 1]) star(c.x + side * s * (8 + 4 * jump), top + 6 * s, s * jump, side > 0 ? GOLD : WHITE);
  ctx.globalAlpha = 1;
}

function remember(me) {
  const { target, view, face, rot, nextMorph } = me, shape = { ...me.shape }, pose = { ...me.pose };
  return () => { Object.assign(me, { target, view, face, rot, nextMorph, shape }); Object.assign(me.pose, pose); };
}

async function ultra(g, targets, strike, slips = () => null) {
  const me = g.me, restore = remember(me), dir = Math.sign(targets[0]?.x - me.x) || 1;
  const art = glass(me), ink = admirerInk(me);
  const foes = [...targets].sort((a, b) => dir * (a.x - b.x)), places = placesFor(me, foes, dir);
  const chase = foes.length === 1 && places.side(0) === dir ? chaseOf(me, foes[0], dir, places) : null;
  const list = foes.map((foe, i) => runner(me, foe, i, foes.length, dir, places, strike.claim, chase));
  const path = (t, contact) => heart(me, dir, t, list.map(o => o.x), contact, chase);
  const lasts = END - ROLL + (chase?.lasts ?? ROLL), real = chase?.ms ?? (t => t);
  const scene = { owner: me, kind: 'heartquake', t: 0,
    draw() {
      const t = scene.t, { ctx } = env;
      // Only a runner that took the blow goes under. The glass stays behind everybody else.
      if (t >= KISS && t < 7970) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
        if (t < LAND) for (let i = 1; i <= 5 && t > KISS + i * 75; i++) {
          const a = path(t - i * 75);
          star(a.x, a.y, me.s * (1 - i / 6) * (1 - part(t, 2400, LAND)), i % 2 ? GOLD : WHITE);
        }
        art.show(path(t, scene.contact), t);
        for (const beat of chase?.beats ?? BEATS) if (t >= beat && real(t) < real(beat) + 840) {
          const h = path(beat);
          thump(ink, h.contact, floorY(), real(t) - real(beat), h.u * 45, false);
        }
        for (const o of list) if (o.lit) thump(ink, o.x, floorY(), t - o.at, floorY() * (o.i ? 0.25 : 0.49), !o.i);
        ctx.restore();
      }
      for (const o of list) o.before(t);
    },
    drawFront(now) {
      const t = scene.t, { ctx } = env;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
      for (const o of list) {
        const c = o.foe;
        if (t > 1730 && t < 2630 && o.here && c.bbox) {
          blit(ink.little, c.x, c.bbox.t - c.s * (3 + 6 * wave(t, 1730, 2630)), c.s, now, null);
          if (c.shape.bh >= 6 && !c.design.body.beak) blit(ink.smile, c.x, c.y - c.jump - (c.shape.leg + 2) * c.s, c.s, now, null);
        }
        o.restore();
        if (o.copy && o.here) smitten(o, t, now, ink);
      }
      manicure(me, t, real(t));
      ctx.restore();
    },
  };
  props.add(scene);
  try {
    let place = null, asked = targets.length !== 1;     // (it asks where it is for one alone)
    await animateUntil(lasts, g, k => {
      scene.t = chase ? chase.story(k * lasts) : k * END;
      pose(me, dir, scene.t);
      if (!asked && scene.t >= LAST) {
        asked = true;
        place = emptyPlace(slips, targets[0], FLIES);
        if (place) return true;
      }
      scene.contact = null;
      for (const o of list) {
        if (!o.struck && scene.t >= o.at) {
          scene.contact = o.i;
          o.hit(strike);
        }
        o.follow(scene.t);
      }
    });
    if (place) {
      props.delete(scene);
      await shatters(g, dir, path(scene.t), place, art, ink);
    }
  } finally {
    props.delete(scene);
    for (const o of list) o.release();
    art.release();
    restore();
  }
}

function clear(me, foe) {
  const side = foe.x < me.x ? -1 : 1;
  return foe.y < floorY() - 1 ? [{ side, low: true }] : [{ side }, { side: -side }];
}

export default { label: 'Crushing kiss', ultra, clear };
