// A kiss with weight. Each beat comes from a different shoulder of the heart hitting the floor.
import { env, clockNow, animate, clamp, easeOut, easeInOut, lerp, hash } from '../core.js';
import { cast, setShape, handPoint, drawCompanion } from '../companion.js';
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
import { before, flies, clash } from './godsclash.js';

const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const wave = (t, a, b) => Math.sin(Math.PI * part(t, a, b));
const WHITE = '#FFFFFF', GOLD = '#FFBF32', LEMON = '#FFF1A4';
const KISS = 1340, LAND = 2870, HIT = 6230, END = 9680;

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
    if (x < -14 && dy < 2 && r > 8 && r < 13.7 && dx - dy > 10) return light;
    if ((x + 25) ** 2 + (y + 10) ** 2 < 5 || (x + 12) ** 2 + (y + 24) ** 2 < 4) return light;
    if (x > 12 && dy < -6 && r > 11 && r < 13) return pale;
    if (depth < 1.4) return top < -14 ? LEMON : top < 1 ? soft : hot;
    if (depth < 3 && top < -14) return pale;
    if (bottom > 22 && x > 0 && depth > 2 && depth < 4) return bottom > 25 ? GOLD : soft;
    if (bottom > 21 && x < -5 && depth > 2 && depth < 4) return pink;
    if (depth < 3.8 && top > -6) return dark;
    if (depth < 6.3 && top > -9 || bottom > 20) return ruby;
    if (depth < 4 && x > 0 || bottom > 16 || top > 12) return red;
    if (top < -16 && r < 15) return soft;
    if (y < -8 + 0.009 * (x + 3) ** 2 && depth > 3) return pink;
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
      for (const [a, b, delay] of [[-23, -22, 0], [22, -24, 420], [12, 12, 710]]) {
        const k = wave((t + delay) % 1060, 0, 520);
        star(x + (a * Math.cos(angle) - b * Math.sin(angle)) * u, y + (b * Math.cos(angle) + a * Math.sin(angle)) * u, u * 1.65 * k, delay === 710 ? LEMON : WHITE);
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

function manicure(me, t) {
  const { ctx } = env, s = me.s;
  if (me.pose.grip === 'mirror') {
    const q = along(me, fist(me), gripAngle(me), 4);
    star(q.x, q.y, s * (wave(t, 320, 940) + wave(t, 8230, 8930)));
  } else if (me.pose.armsFront) {
    const slide = Math.sin(t / 87), q = fist(me);
    ctx.save(); ctx.translate(Math.round(q.x + s * slide), Math.round(q.y)); ctx.rotate(-0.49);
    ctx.fillStyle = '#CDD5F1'; ctx.fillRect(-6 * s, -s, 8 * s, 2 * s);
    ctx.fillStyle = WHITE; ctx.fillRect(-6 * s, -s, 8 * s, s);
    ctx.fillStyle = GOLD; ctx.fillRect(s, -s, 3 * s, 2 * s); ctx.restore();
    star(q.x - 4 * s, q.y + s, Math.max(0, slide) * s * 0.64);
  }
}

// A duel between gods. At floor level the point dips down to meet the other god.
// High on a window the heart turns further so it still fits under the ceiling.
function pointed(at, dir, size) {
  const angle = -dir * (0.54 + 1.44 * part(at.y, floorY() * 0.83, floorY() * 0.31));
  const u = size / 60;
  return { angle, u, x: at.x + 30 * u * Math.sin(angle), y: at.y - 30 * u * Math.cos(angle) };
}

// The two shards hang for a beat, then tile by tile turn into petals.
// One makes its way back to her outstretched hand.
function broken(me, art, ink, h) {
  const since = clockNow(), { x, y, angle, u } = h;
  const pieces = { kind: 'petals', owner: me, draw(now) {
    const t = now - since, split = part(t, 130, 305);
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
    for (let i = 0; i < 36 && k > 0; i++) {
      const col = i % 6 - 2.5, row = Math.floor(i / 6) - 2.5;
      const a = col * (8 - row) * u, b = row * 9 * u;
      const px = x + a * Math.cos(angle) - b * Math.sin(angle) + col * k * u * 10 + Math.sin(i + k * 13) * 3 * u;
      const py = y + a * Math.sin(angle) + b * Math.cos(angle) + u * k * (77 * k - 28 * hash(i, 2, 1));
      const size = Math.round(u * (1 - k) * (1.1 + 1.5 * hash(i, 1, 2)));
      if (size > 0) blit(ink.petal[i % 4], px, py, size, now, null);
    }
    const catchIt = easeOut(part(t, 40, 350)), hand = fist(me);
    const px = lerp(x, hand.x, catchIt), py = lerp(y, hand.y - 2 * me.s, catchIt) - 8 * u * Math.sin(catchIt * Math.PI);
    ctx.globalAlpha = 1 - part(t, 430, 680);
    blit(ink.petal[0], px, py, me.s * 1.5, now, null);
    star(px, py, me.s * wave(t, 285, 545), LEMON);
    ctx.restore();
  } };
  return pieces;
}

const HELD = 5120;
async function comes(g, foe, hold) {
  const me = g.me, restore = remember(me), dir = Math.sign(foe.x - me.x) || 1, at = before(foe, me);
  const art = glass(me), ink = admirerInk(me);
  const aim = () => pointed(at, dir, Math.min(0.82 * floorY(), Math.max(0.35 * floorY(), 1.36 * Math.abs(at.x - me.x))));
  const scene = { owner: me, kind: 'heartquake', t: 0,
    draw(now) {
      const t = scene.t, { ctx } = env;
      if (t < KISS) return;
      const k = easeInOut(part(t, 3980, HELD)), h = heart(me, dir, t, 1), to = aim();
      const arc = wave(t, 3980, HELD) * floorY() * 0.12;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
      art.show({ x: lerp(h.x, to.x, k), y: lerp(h.y, to.y, k) - arc,
        angle: lerp(h.angle, dir * 2 * Math.PI + to.angle, k), u: lerp(h.u, to.u, k) }, now);
      for (const beat of [LAND, 3530, 3840]) if (t >= beat && t < beat + 840) {
        const at = heart(me, dir, beat, 1);
        thump(ink, at.contact, floorY(), t - beat, at.u * 31, false);
      }
      ctx.restore();
    },
    drawFront() { manicure(me, scene.t); },
  };
  props.add(scene);
  try {
    await animate(HELD, g, k => { scene.t = k * HELD; pose(me, dir, scene.t); });
    await hold.until(g, () => ({ x: at.x, y: at.y }), () => {
      props.delete(scene);
      hold.leaves(broken(me, art, ink, aim()));
    });
    setShape(me, 'side', 'side', dir);
    Object.assign(me.pose, { armR: 'reach', armL: 'side', armsFront: false, eyes: 'wide' });
    const caught = clockNow();
    await hold.struck(g, () => {
      const k = part(clockNow() - caught, 240, 380);
      me.rot = -dir * 0.23 * k;
      if (k > 0.5) { me.pose.eyes = 'down'; me.pose.armL = 'crossed'; }
    });
  } finally { props.delete(scene); art.release(); restore(); }
}

async function through(g, from, foe, hit) {
  const me = g.me, restore = remember(me), dir = Math.sign(foe.x - me.x) || 1;
  const art = glass(me), ink = admirerInk(me);
  const kiss = { owner: me, kind: 'heartTip', head: null, charge: 0, fade: 0, draw(now) {
    const at = kiss.head, { ctx } = env;
    if (!at) {
      const q = fist(me);
      star(q.x, q.y, me.s * kiss.charge * 1.4, GOLD);
      blit(ink.little, q.x, q.y, Math.round(me.s * kiss.charge), now, null);
      return;
    }
    const size = lerp(8 * me.s, 0.84 * floorY(), easeOut(part(at.t, 1, 2)));
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
    ctx.globalAlpha = 1 - part(kiss.fade, 0.13, 0.65);
    art.show(pointed(at, dir, size), now);
    ctx.restore();
  }, drawFront() {
    if (kiss.fade) thump(ink, kiss.head.x, kiss.head.y, kiss.fade * 840, floorY() * 0.33, true);
  } };
  props.add(kiss);
  try {
    setShape(me, 'side', 'side', dir);
    Object.assign(me.pose, { grip: EMPTY, eyes: 'closed' });
    await animate(420, g, k => {
      me.rot = -dir * 0.13 * k;
      me.pose.armR = 2.45 * easeOut(k);
      kiss.charge = part(k, 0.35, 1);
    });
    await from.comes(g);
    await animate(115, g, k => { me.rot = dir * lerp(-0.13, 0.19, k); me.pose.armR = 2.45 - k; });
    await flies(g, fist(me), from, foe, at => { kiss.head = at; }, hit);
    me.pose.eyes = 'center';
    await animate(560, g, k => {
      kiss.fade = k;
      me.rot = dir * 0.19 * (1 - k);
      me.pose.armR = 1.45 * (1 - k);
    });
  } finally { props.delete(kiss); art.release(); restore(); }
}

// Angle in turns. Pitch forward onto the first shoulder, roll over the notch onto the second,
// pause on the long climb up the point. The second turn takes longer as it gets heavier.
const roll = [
  [LAND, 0, 0.15], [3110, -0.035, 0.16], [3530, 0.134, 0.21], [3840, 0.5, 0.24],
  [4180, 0.81, 0.28], [4510, 1, 0.33], [4730, 1.04, 0.37], [5060, 1.134, 0.44],
  [5500, 1.5, 0.51], [5930, 1.76, 0.63], [HIT, 1.9, 0.83], [6690, 2, 0.94],
  [6870, 2.015, 0.93], [7230, 2.18, 0.9], [7970, 2.71, 0.84],
];
const across = (dir, f) => (dir > 0 ? f : 1 - f) * env.W;
const impact = (n, k) => n === 1 ? 0.68 : lerp(0.54, 0.9, k);
function heart(me, dir, t, n) {
  const h = floorY(), start = clamp(across(dir, me.x / env.W) + 0.085, 0.09, 0.31);
  const kiss = part(t, KISS, LAND);
  const j = roll.findIndex(([ms], i) => i && ms >= t);
  const [a, turn, size] = roll[j - 1], [b, next, tall] = roll[j];
  const k = part(t, a, b), flight = Math.sin(kiss * Math.PI);
  const angle = dir * (lerp(turn, next, k) * Math.PI * 2 + 0.32 * Math.sin(kiss * 10) * flight);
  const u = lerp(0.045, lerp(size, tall, k), kiss ** 3) * h / 60;
  const low = foot(angle), acrossTip = impact(n, part(t, HIT, 6690));
  const first = across(dir, impact(n, 0)) - dir * Math.sin(0.2 * Math.PI) * h * 0.415;
  const launch = me.x + dir * 6 * me.s, land = across(dir, start);
  const run = part(t, LAND, HIT);
  let x = lerp(launch, land, easeOut(kiss)) + dir * h * 0.04 * Math.sin(7 * kiss) * flight;
  if (t >= LAND) x = lerp(land, first, 0.38 * run + 0.62 * run ** 2);
  if (t >= HIT) x = across(dir, acrossTip) + Math.sin(angle) * 30 * u;
  if (t >= 6870) x = lerp(across(dir, impact(n, 1)) + dir * h * 0.044, across(dir, 1 + h / env.W * 0.65), part(t, 6870, 7970));
  const y = lerp(me.y - 8 * me.s, h - low.y * u, kiss ** 3) - flight * h * (0.25 + 0.036 * Math.sin(13 * kiss));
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
    const dx = size * dir * (0.16 + 0.88 * f), dy = size * (0.23 + 0.68 * v);
    const px = x + dx * spread, py = y - dy * Math.sin(k * Math.PI) * (i % 3 ? 0.71 : 0.13);
    const s = Math.max(1, Math.round(size / 48 * (1.3 - k) * (0.5 + f)));
    if (i % 3 === 0) {
      ctx.fillStyle = i % 2 ? '#FFE4CD' : '#FFF8ED';
      ctx.fillRect(Math.round(px - 3 * s), Math.round(py - 2 * s), 6 * s, 2 * s);
      ctx.fillRect(Math.round(px - 2 * s), Math.round(py - 3 * s), 3 * s, s);
    } else if (i % 3 === 1) blit(ink.petal[i % 4], px, py - s, s, t, null);
    else star(px, py, s * 0.55, i % 2 ? LEMON : GOLD);
    if (big && i < 13 && k < 0.53) {
      ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate((i - 6) * 0.24);
      const length = Math.round(size * (0.46 + f) * (1 - k / 0.53)), width = Math.ceil(size / 65);
      ctx.fillStyle = i % 2 ? GOLD : LEMON; ctx.fillRect(-width, -length - spread * size, 2 * width, length);
      ctx.fillStyle = WHITE; ctx.fillRect(0, -length - spread * size, width, length);
      ctx.restore();
    }
  }
  ctx.restore();
}

// In a duel they run for real so they can be picked up along the way. A cut leaves them
// where they were last seen for the duel to land. In a strip they go back to their marks.
// Keep their looks at the blow as spectators can pop before the paper peels.
function runner(foe, i, n, dir) {
  const duel = duelOn()?.ultra?.targets.includes(foe);
  const gen = foe.gen, f = i / Math.max(1, n - 1), at = HIT + (n === 1 ? 0 : f * 460);
  const o = { foe, at, i, get here() { return !o.gone && foe.gen === gen && !foe.held && cast.includes(foe); },
    get x() { return across(dir, impact(n, f)); },
    hit(strike) {
      o.struck = true;
      if (o.here && foe.alpha >= 0.5) {
        o.copy = { ...foe, alpha: 1, pose: { ...foe.pose, grip: EMPTY, eyes: 'closed', armL: 'reach', armR: 'reach', legs: 'stand' },
          view: 'front', shape: { ...foe.shapes.normal }, jump: 0, sink: 0, rot: 0, bob: 0, steady: true, hit: null, tint: null };
      }
      const saved = { x: foe.x, y: foe.y };
      if (o.copy) Object.assign(foe, { x: o.x, y: floorY() });
      try { o.gone = !strike(foe) || !o.copy; }
      finally {
        if (o.copy && foe.gen === gen && !foe.held) {
          if (duel) Object.assign(foe, { moving: false, anchor: { ledge: FLOOR, dx: o.x - FLOOR.geom().x1, rest: 'stand' } });
          else Object.assign(foe, saved);
        }
      }
    },
    restore() {
      if (o.saved && foe.gen === gen) Object.assign(foe, o.saved);
      o.saved = null;
    },
    before(t) {
      o.restore();
      if (!o.here || t < 1560) return;
      if (o.struck) {
        o.saved = { alpha: foe.alpha };
        foe.alpha = 0;
        return;
      }
      if (foe.alpha < 0.5) return;
      const run = t > 4360, walk = t > 2650, stride = (t + i * 27) / (run ? 57 : 145);
      const down = part(t, 2800 + i * 60, 3640 + i * 60);
      const back = easeInOut(part(t, 2650, 4460)), flee = easeInOut(part(t, 4360, at));
      if (walk && duel && !o.from) {
        o.from = { x: foe.x, y: foe.y - foe.jump };
        Object.assign(foe, { anchor: null, dest: null, moving: true, jump: 0 });
      }
      const start = o.from ?? foe;
      const x = lerp(lerp(start.x, o.x - dir * 0.12 * env.W, back), o.x, flee);
      const y = lerp(start.y, floorY(), down * down);
      if (o.from) Object.assign(foe, { x, y });
      const arms = walk ? 'up' : 'side';
      const pose = { ...foe.pose, eyes: walk ? 'wide' : 'closed', armL: arms, armR: arms, stride, legs: walk ? 'walk' : 'stand' };
      const picture = { x, y, pose, jump: walk ? Math.abs(Math.sin(stride)) * foe.s * (run ? 2 : 1) : 0,
        rot: dir * (run ? 0.21 : walk ? -0.16 : 0.06), view: run ? 'side' : 'front', face: dir, shape: run ? foe.shapes.side : foe.shapes.normal };
      o.saved = Object.fromEntries(Object.keys(picture).map(k => [k, foe[k]]));
      Object.assign(foe, picture);
    },
  };
  return o;
}

function smitten(o, me, t, now, ink) {
  const c = o.copy, y = floorY(), x = o.x, s = c.s, a = t - 7780 - o.i * 53;
  const peel = easeOut(part(a, 0, 405));
  if (peel < 1) {
    const lift = Math.round(s * 5 * peel);
    const { ctx } = env;
    const pivot = Math.round(x + s * 8), rot = peel * 0.83;
    ctx.save(); ctx.translate(pivot, y); ctx.rotate(rot);
    blit(ink.paper, 0, 0, s, now, null);
    ctx.restore();
    if (o.foe.alpha >= 0.5) {
      const hit = clickable(ink.paper, c.look, now, { x: pivot, y, pivot: y, s, rot, lift: 0, floor: y, reach: Infinity }, o.paperHit);
      o.foe.hit = o.paperHit = hit;
      const boxes = clickBoxes(hit);
      o.foe.bbox = { l: Math.min(...boxes.map(b => b.x)), r: Math.max(...boxes.map(b => b.x + b.width)),
        t: Math.min(...boxes.map(b => b.y)), b: y };
    }
    if (lift) star(x - 6 * s, y - 2 * lift, lift / 5, GOLD);
    return;
  }
  const jump = wave(a, 405, 810), bounce = wave(a, 810, 1050);
  const home = easeInOut(part(t, 8660, 9490)), dir = Math.sign(me.x - x) || -1;
  c.x = lerp(x + dir * s * (5 * jump + 2 * bounce), o.foe.x, home);
  c.y = lerp(y, o.foe.y, home);
  c.jump = Math.min(13 * s * jump + 4 * s * bounce, Math.max(0, c.y - 22 * s));
  c.alpha = o.foe.alpha < 0.5 ? 1 - part(t, 9320, END) : 1;
  c.rot = dir * 0.21 * jump;
  drawCompanion(c, now);
  if (o.foe.alpha >= 0.5) Object.assign(o.foe, { hit: c.hit, bbox: c.bbox });
  const eyes = eyeSquares(c);
  const { ctx } = env;
  ctx.globalAlpha = c.alpha;
  for (const side of [-1, 1]) {
    const eye = side < 0 ? eyes[0] : eyes.at(-1);
    const dx = eye ? side * Math.max(2, Math.abs(eye[0] + 0.5)) : side * 2;
    const dy = eye ? eye[1] : -c.shape.bh * 0.55;
    blit(ink.eyes, c.x + (dx - 0.5) * s, c.y - c.jump + dy * s, s, now, null);
  }
  const hand = handPoint(c, dir > 0 ? 'R' : 'L');
  blit(ink.rose, hand.x + dir * 2 * s, hand.y + s, s, now, null);
  const top = c.bbox.t - 4 * s;
  blit(ink.little, c.x, top - 4 * s * bounce, s, now, null);
  ctx.globalAlpha = 1;
}

function remember(me) {
  const { target, view, face, rot, nextMorph } = me, shape = { ...me.shape }, pose = { ...me.pose };
  return () => { Object.assign(me, { target, view, face, rot, nextMorph, shape }); Object.assign(me.pose, pose); };
}

async function ultra(g, targets, strike) {
  const me = g.me, restore = remember(me), dir = Math.sign(targets[0]?.x - me.x) || 1;
  const art = glass(me), ink = admirerInk(me);
  const list = [...targets].sort((a, b) => dir * (a.x - b.x)).map((foe, i) => runner(foe, i, targets.length, dir));
  const path = t => heart(me, dir, t, list.length);
  const scene = { owner: me, kind: 'heartquake', t: 0,
    draw() { for (const o of list) o.before(scene.t); },
    drawFront(now) {
      const t = scene.t, { ctx } = env;
      for (const o of list) o.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
      for (const o of list) {
        if (!o.here) continue;
        if (o.struck) smitten(o, me, t, now, ink);
        else if (t > 1730 && t < 2630) blit(ink.little, o.foe.x, (o.foe.bbox?.t ?? o.foe.y) - me.s * (3 + 6 * wave(t, 1730, 2630)), me.s, now, null);
      }
      if (t >= KISS && t < 7970) art.show(path(t), t);
      for (const beat of [LAND, 3530, 3840, 5060, 5500]) if (t >= beat && t < beat + 840) {
        const h = path(beat);
        thump(ink, h.contact, floorY(), t - beat, h.u * 31, false);
      }
      for (const o of list) if (o.here && o.struck) thump(ink, o.x, floorY(), t - o.at, floorY() * (o.i ? 0.25 : 0.49), !o.i);
      manicure(me, t);
      ctx.restore();
    },
  };
  props.add(scene);
  try {
    await animate(END, g, k => {
      scene.t = k * END;
      pose(me, dir, scene.t);
      for (const o of list) if (!o.struck && scene.t >= o.at) o.hit(strike);
    });
  } finally {
    props.delete(scene);
    for (const o of list) o.restore();
    art.release();
    restore();
  }
}

export default { label: 'Crushing kiss', ultra, meets: { lands: HELD, clash }, comes, through };
