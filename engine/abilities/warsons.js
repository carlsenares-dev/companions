// Phobos and Deimos, Ares's two sons: Fear and Dread, two spirits of smoke that live in his helmet's crest and in his
// shield. They carry him down (descend.js) and come out of his war cry (warcry.js). Not an ability itself.
//
// Phobos burns: a long face with hollow eyes and a mouth that screams, his hair up in flames. He trembles and gasps, and looks
// here and there. Deimos is what is left when the fire is out: broad, dark and horned, without a mouth, two slanting eyes that
// glow. He hardly moves, and stares at whoever is nearest. Both trail smoke from where they just were, so it bends with the way
// they go, and both have the colors of their father's fire (fire.js), or of his crest if he has none of his own.

import { env, clamp, hash } from '../core.js';
import { mixHex, blendHex } from '../color.js';
import { cast, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { fireOf, letterColor } from './fire.js';

// Their colors: { light, body, deep, hole, eye } of each. Phobos is bright with dark eyes, Deimos dark with bright ones.
export function sonColors(me) {
  const fire = fireOf(me), own = letterColor(me, 'C') ? null : ['P', 'R', 'r'].map(k => letterColor(me, k));
  const [light, body, deep] = own?.every(Boolean) ? own : [fire[2], fire[3], fire[4]];
  const night = mixHex(deep, 0.3);
  return [
    { light, body, deep, hole: mixHex(deep, 0.22), eye: fire[0] },
    { light: blendHex(deep, body, 0.5), body: night, deep: mixHex(deep, 0.7), hole: fire[2], eye: fire[1] },
  ];
}

// ---------- their faces ----------
// The head, L its light side, B the body and D its deep edge, and what is in it, as [col, row, letter]: O a hole (Phobos's eyes and
// mouth) or a glow (Deimos's eyes), I its hottest part. What is in it moves a pixel to where it looks; the head stays. The middle
// of the face is at `at`. One that is just on its way out of him or back is only a wisp with eyes.
const px = (letter, ...rows) => rows.flatMap(([r, ...cols]) => cols.map(c => [c, r, letter]));
const FACES = [
  { at: [3, 4], head: ['..LLL..', '.LLLLB.', 'LLLLLLB', 'LLLLLLB', 'LLLLLBB', '.LLLLB.', '.LLLBB.', '.LLLBB.', '..BBB..'],
    open: px('O', [2, 2, 4], [3, 1, 2, 4, 5], [4, 1, 5], [5, 3], [6, 2, 3, 4], [7, 2, 3, 4], [8, 3]), gasp: px('O', [2, 2, 4], [3, 1, 2, 4, 5], [4, 1, 5], [6, 2, 3, 4]) },
  { at: [4, 5], head: ['I.......I', 'L.......L', 'LL.....LL', '.LLDDDLL.', '.DBBBBBD.', '.BBBBBBB.', '.BBBBBBB.', '.DBBBBBD.', '..DBBBD..', '...BBB...'],
    open: [...px('O', [5, 1, 2, 6, 7], [6, 2, 6]), ...px('I', [6, 3, 5])] },
];
const WISPS = [{ at: [1, 1], head: ['.L.', 'LLB', 'LLB', '.D.'], open: px('O', [1, 0, 2]) }, { at: [1, 1], head: ['L.L', 'BBB', 'BBB', '.D.'], open: px('O', [1, 0, 2]) }];
const LETTER = { L: 'light', B: 'body', D: 'deep', O: 'hole', I: 'eye' };
const drawn = new Map();
// A face as pixels around its middle, looking (dx, dy): -1, 0 or 1 each.
function facePx(i, how, [dx, dy], colors) {
  const key = [i, how, dx, dy, ...Object.values(colors)].join();
  if (!drawn.has(key)) {
    if (drawn.size > 80) drawn.clear();
    const { at: [c0, r0], head, ...faces } = how === 'wisp' ? WISPS[i] : FACES[i], inside = (c, r) => (head[r]?.[c] ?? '.') !== '.';
    const all = head.flatMap((row, r) => [...row].map((letter, c) => [c, r, letter])).filter(([, , letter]) => letter !== '.');
    const face = (faces[how] ?? faces.open).map(([c, r, letter]) => [c + dx, r + dy, letter]).filter(([c, r]) => inside(c, r));
    drawn.set(key, [...face, ...all].map(([c, r, letter]) => [c - c0, r - r0, colors[LETTER[letter]]]));
  }
  return drawn.get(key);
}

// The one of the others that is nearest to (x, y), as the way to look: [-1..1, -1..1]; null when nobody is near.
function towards(me, x, y) {
  let best = null, far = 70 * me.s;
  for (const o of cast) {
    if (o === me || o.alpha < 0.5) continue;
    const dx = o.x - x, dy = (o.bbox ? (o.bbox.t + o.bbox.b) / 2 : o.y - 6 * o.s) - y, d = Math.hypot(dx, dy);
    if (d < far) { far = d; best = [dx / (d || 1), dy / (d || 1)]; }
  }
  return best;
}

// ---------- the two of them ----------
// As one prop. where(i, now) says what each does now (0: Phobos, 1: Deimos), or null while it isn't there: { x, y: the middle of
// its face, side: -1 or 1, on which side of him it is, form: 0..1, a wisp up to half and itself from there on, alpha, hold: the
// point under his arm where it holds him (then its body is behind him and its arm in front; else all of it is in front),
// look: [dx, dy] where it looks, or none for whoever is near, big: how many times
// its size it is, in whole numbers (then without smoke), bare: only its head, fray: 0..1, how much of it has come apart, ground: nothing of it goes below }.
const LIFE = 420;                     // how long their smoke lasts, in ms
export function sonsProp(me, where) {
  const colors = sonColors(me), pasts = [[], []];
  const each = (now, paint) => {
    for (const i of [0, 1]) { const q = where(i, now); if (q && (q.alpha ?? 1) > 0) paint(i, q, pasts[i], colors[i]); }
  };
  const smoke = (...of) => drawSmoke(me, ...of), son = (...of) => drawSon(me, ...of);
  const prop = { kind: 'sons', owner: me, alpha: 1,
    draw(now) { for (const paint of [smoke, son]) each(now, (i, q, past, color) => { if (q.hold) paint(i, q, past, color, now); }); },
    drawFront(now) {
      for (const paint of [smoke, son]) each(now, (i, q, past, color) => { if (!q.hold) paint(i, q, past, color, now); });
      each(now, (i, q, past, color) => {
        if (q.hold) drawArm(me, i, q, color, now);
        if (!past.length || now - past[past.length - 1].at >= 30) past.push({ x: q.x, y: q.y, at: now });
      });
      for (const past of pasts) while (past.length && now - past[0].at > LIFE) past.shift();
    } };
  props.add(prop);
  return prop;
}

const sizeOf = (me, q) => me.s * (q.big ?? 1);
// Where its squares begin: Phobos trembles, a pixel this way or that.
const cornerOf = (i, q, s, now) => [Math.round(q.x) + (i || q.form < 0.5 ? 0 : Math.round((hash(Math.floor(now / 55), 3, 1) - 0.5) * 2.2)) * s, Math.round(q.y)];

// Some of it as squares on its own grid. Where two take the same square the first one has it.
function paint(q, px, x, y, s, now, alpha = 1) {
  const ctx = env.ctx, a = ctx.globalAlpha, taken = new Set(), { ground = Infinity, fray = 0 } = q;
  ctx.globalAlpha = a * (q.alpha ?? 1) * alpha;
  blit(px.filter(([c, r]) => {
    const k = c * 1000 + r;
    return !taken.has(k) && taken.add(k) && y + (r + 0.5) * s <= ground && !(fray && hash(c, r, 7) < fray);
  }), x - s / 2, y - s / 2, s, now, null);
  ctx.globalAlpha = a;
}

function drawSon(me, i, q, past, colors, now) {
  const s = sizeOf(me, q), [x, y] = cornerOf(i, q, s, now);
  if ((q.form ?? 1) < 0.5) return paint(q, facePx(i, 'wisp', [0, 0], colors), x, y, s, now);
  // It looks at whoever is near. With nobody there Phobos looks about, and Deimos straight out of the screen.
  const look = q.look ?? towards(me, q.x, q.y) ?? (i ? [0, 0] : [[-1, 0], [1, 0], [0, 1], [1, 0]][Math.floor(now / 340) % 4]);
  // Its body hangs under it while it's slow; fast, it's drawn out to the smoke behind it.
  const [then] = past.slice(-3), fast = then && !q.hold ? Math.hypot(q.x - then.x, q.y - then.y) / me.s / Math.max(1, now - then.at) * 1000 : 0;
  const low = 14 - fast / 5, body = q.bare || low < 8 ? [] : bodyPx(i, q.side ?? 1, colors, now).filter(([, r]) => r < low);
  paint(q, [...facePx(i, !i && !q.big && Math.floor(now / 140) % 6 === 0 ? 'gasp' : 'open', [Math.round(look[0] * 0.8), Math.round(look[1] * 0.7)], colors),
    ...body, ...(i ? [] : hairPx(colors, now))], x, y, s, now);
}

function drawSmoke(me, i, q, past, colors, now) {
  if (q.big) return;
  const s = me.s, [x, y] = cornerOf(i, q, s, now);
  paint(q, smokePx(i, q, past, x, y, s, colors, now, (q.form ?? 1) >= 0.5), x, y, s, now, 0.8);
}

// Its body under its chin: shoulders, and then it thins out to one side, away from him, in tatters.
function bodyPx(i, out, { body, deep }, now) {
  const px = [], rows = i ? [4, 4, 3, 2, 2, 1, 1, 0] : [2, 2, 1, 1, 1, 0, 0], top = i ? 5 : 4;
  rows.forEach((w, k) => {
    const c0 = out * (k >> 1) + (k > 2 ? Math.round(Math.sin(now / 130 - k * 0.8 + i * 2)) : 0);
    for (let c = -w; c <= w; c++) if (k < 3 || hash(c, k, Math.floor(now / 90) + i) > 0.22) px.push([c0 + c, top + k, Math.abs(c) === w || k > 4 ? deep : body]);
  });
  return px;
}

// The arm it holds him with: from its shoulder down and in under his arm, and its claws on his chest.
function drawArm(me, i, q, { light, body, deep }, now) {
  const s = me.s, [x, y] = cornerOf(i, q, s, now), out = q.side ?? 1, px = [];
  const hc = Math.round((q.hold.x - x) / s), hr = Math.round((q.hold.y - y) / s), elbow = hc + out;
  for (let r = i ? 5 : 4; r <= hr + 1; r++) px.push([elbow, r, body], [elbow + out, r, deep]);
  for (let c = 0; c < 3; c++) px.push([hc - out * c, hr, body], [hc - out * c, hr + 1, deep]);
  for (const r of i ? [-1, 0, 1, 2] : [-1, 0, 2]) px.push([hc - out * 3, hr + r, light]);
  env.ctx.globalAlpha *= q.alpha ?? 1;
  blit(px, x - s / 2, y - s / 2, s, now, null);
}

// Phobos's hair: tongues of flame, each as high as it likes.
function hairPx({ light, body }, now) {
  const px = [];
  for (let c = -3; c <= 3; c++) {
    const h = Math.round(0.6 + 3 * hash(c, Math.floor(now / 80), 5) - Math.abs(c) * 0.3), foot = -5 + Math.max(0, Math.abs(c) - 1);
    for (let r = 0; r < h; r++) px.push([c, foot - r, r > 1 ? body : light]);
  }
  return px;
}

// The smoke behind it: where it just was, rising and thinning out.
function smokePx(i, q, past, x, y, s, { body, deep }, now, whole) {
  const px = [], out = q.hold ? q.side ?? 1 : 0, thick = whole ? 3 : 1;
  for (let k = past.length - 1; k >= 0; k--) {
    const p = past[k], t = (now - p.at) / LIFE, w = thick * (1 - t) + 0.2;
    const c0 = (p.x - x) / s + out * t * (i ? 7 : 3) + Math.sin(now / 110 + t * 7 + i * 2) * t * 1.6, r0 = (p.y - y) / s - t * 5;
    for (let c = Math.ceil(c0 - w); c <= c0 + w; c++) for (let r = Math.ceil(r0 - w); r <= r0 + w; r++) {
      if (i && whole && r < 0 && Math.abs(c) < 4) continue;                                           // (nothing between its horns)
      if (hash(c, r, Math.floor(now / 90)) >= t * 0.6) px.push([c, r, t < 0.45 ? body : deep]);       // (it frays)
    }
  }
  return px;
}

// A puff of its smoke at (x, y): it goes into something or comes out of it.
export function sonPuff(me, i, x, y, n = 8, speed = 8) {
  const { light, body, deep } = sonColors(me)[i];
  fx.burst(x, y, me.s, [light, body, deep], n, speed, -6, 420);
}

// Where they live, seen from the front: Phobos in the crest on his helmet, Deimos in the shield on his left hand.
export function sonHome(me, i) {
  const { art } = me.design.body, h = me.rig?.hand.L;
  if (!i) return pointOf(me, [art[0].length / 2 - 0.5, 1]);
  return h ? { x: me.x + (h[0] + 0.5) * me.s, y: me.y - me.jump + (h[1] - 0.5) * me.s } : pointOf(me, [0, art.length - 3]);
}

// The point under his shoulder on one side (-1: the left one on screen), which turns with him.
export function underArm(me, side) {
  const { body } = me.design, row = (body.arms?.row ?? body.art.length * 0.7) + 1, last = body.art[0].length - 1;
  const p = pointOf(me, [side < 0 ? 0 : last, clamp(row, 0, body.art.length - 1)]), X = p.x + side * me.s - me.x, Y = p.y - me.y;
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot);
  return { x: me.x + X * cos - Y * sin, y: me.y + X * sin + Y * cos };
}
