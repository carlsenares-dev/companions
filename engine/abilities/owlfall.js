// Athena's Night Watch. The two moons are the owl's eyes. Its feet are the fixed
// point of the flight, so the load stays in its claws even when it banks.
import { env, animate, clamp, easeInOut, easeOut, hash, lerp, Cancelled } from '../core.js';
import { clockNow } from '../clock.js';
import { props } from '../stage.js';
import { cast, setShape, rigOf, spotPoint } from '../companion.js';
import { floorY } from '../world.js';
import { duelOn } from '../duel.js';
import { fallDown } from '../travel.js';
import { keeps } from '../lost.js';
import { holding } from './footing.js';
import { holdAt, gripAngle, fist, along, EMPTY } from './weapons.js';
import { starlightOf } from './starlight.js';
import { owlProp } from './owl.js';
import { before, flies, clash } from './godsclash.js';

const { PI, sin, cos, round, abs } = Math, sides = [-1, 1];
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const sweep = (t, a, b) => easeInOut(part(t, a, b));
const ink = '#16152f', night = '#292443', plum = '#56405c', bronze = '#ae6340', rust = '#e89142';
const cream = '#fff4cf', snow = '#fffff4', gold = '#ffca38', lemon = '#fff580';
function box(c, color, x, y, w = 1, h = 1) {
  c.fillStyle = color;
  c.fillRect(round(x), round(y), round(w), round(h));
}
function oval(c, color, x, y, w, h = w) {
  for (let r = -h; r < h; r++) {
    const d = round(w * Math.sqrt(1 - ((r + 0.5) / h) ** 2));
    box(c, color, x - d, y + r, d * 2);
  }
}
function turn(c, x, y, angle, draw) {
  c.save();
  c.translate(x, y); c.rotate(angle);
  draw();
  c.restore();
}

// One dot per square. Both wings share the same barred flight feathers.
function pictures(light) {
  const sheets = new Map(), forget = keeps(() => sheets.clear());
  function stamp(name, x, y, w, h, paint) {
    return c => {
      if (!sheets.has(name)) {
        const a = document.createElement('canvas');
        a.width = w; a.height = h;
        const pen = a.getContext('2d');
        pen.translate(-x, -y); paint(pen);
        sheets.set(name, a);
      }
      c.drawImage(sheets.get(name), x, y);
    };
  }
  const feather = (long, wide, pale) => stamp(long, -4, -wide, long + 4, wide * 2, c => {
    for (let i = -4; i < long; i++) {
      const t = (i + 4) / (long + 4), b = round(wide * Math.sqrt(1 - (2 * t - 1) ** 2));
      const bar = t > 0.84 ? 3 : t > 0.78 ? 2 : t > 0.69 || (t > 0.45 && t < 0.56) ? 0 : 1;
      box(c, [ink, plum, gold, night][bar], i, -b, 1, 2 * b);
      box(c, [night, pale ? light[2] : bronze, cream, pale ? light[3] : plum][bar], i, -b, 1, b);
    }
    box(c, pale ? light[1] : rust, 0, 0, long * 0.72);
  });
  const primary = feather(68, 7, false), secondary = feather(37, 6, true), covert = feather(23, 5, false);
  const moon = stamp('moon', -11, -11, 22, 22, c => {
    oval(c, bronze, 0, 0, 11);
    oval(c, rust, 0, 0, 10);
    oval(c, gold, 0, 1, 10, 9);
    oval(c, lemon, 0, 2, 9, 8);
    for (const d of sides) {
      box(c, cream, d * 6 - 1, 4, 2, 2);
      box(c, gold, d * 4 - 1, -8, 2, 3);
    }
    box(c, cream, -4, 7, 8, 2);
  });
  const pupil = stamp('pupil', -6, -6, 12, 12, c => {
    oval(c, ink, 0, 0, 6);
    box(c, snow, -4, -4, 3, 3); box(c, snow, 2, 1, 2, 2);
    box(c, light[2], -3, 4, 3);
  });
  const breast = stamp('breast', -25, -10, 50, 56, c => {
    oval(c, ink, 0, 14, 24, 24);
    oval(c, plum, 0, 16, 21, 21);
    oval(c, bronze, 0, 16, 17, 20);
    oval(c, cream, 0, 15, 14, 20);
    for (const d of sides) {
      c.save(); c.scale(d, 1);
      for (let r = 0; r < 3; r++) for (let j = 0; j < 3 - r; j++) {
        const x = r * 2 + 5 * j, y = 21 + r * 5 - j;
        box(c, bronze, x, y, 4); box(c, rust, x + 1, y + 1, 2);
      }
      oval(c, plum, 7, 34, 6, 6);
      oval(c, gold, 7, 37, 5, 3);
      c.restore();
    }
  });
  const mask = stamp('mask', -34, -26, 68, 50, c => {
    oval(c, night, 0, 0, 32, 22);
    oval(c, plum, 0, -3, 30, 18);
    for (const d of sides) {
      c.save(); c.scale(d, 1);
      for (let i = 0; i < 13; i++) {
        box(c, night, 12 + i, -12 - i, 6, 13);
        box(c, light[3], 12 + i, -12 - i, 4, 4);
        box(c, light[2], 12 + i, -12 - i, 2);
      }
      oval(c, bronze, 13, 1, 17, 18);
      oval(c, rust, 13, 2, 16, 17);
      oval(c, cream, 13, 2, 15, 16);
      oval(c, snow, 13, 0, 14, 14);
      oval(c, night, 13, 0, 12, 12);
      for (let i = 0; i < 6; i++) {
        box(c, cream, 2 + i * 4, -9 - i, 6, 2);
        box(c, ink, 3 + i * 4, -7 - i, 5, 2);
        box(c, bronze, 5 + i * 4, 12 + (i % 2), 2);
      }
      for (let j = 0; j < 3; j++) box(c, gold, 2 + j * 4, -14 - j * 2, 2, 2);
      for (let i = 0; i < 7; i++) {
        box(c, night, i * 4, -9 - i, 5, 3);
        box(c, snow, i * 4, -11 - i, 5, 2);
      }
      c.restore();
    }
    for (let i = 0; i < 10; i++) {
      const r = 5 - (i >> 1);
      box(c, night, -r - 1, 6 + i, r * 2 + 2, 2);
      box(c, i < 3 ? lemon : gold, -r, 6 + i, r);
      box(c, i < 3 ? gold : bronze, 0, 6 + i, r);
    }
  });
  function wing(c, beat, spread) {
    turn(c, 15, 6, beat, () => {
      for (let i = 0; i < 8; i++) turn(c, 52 - i * 3, -9 + i * 2, -0.33 + i * 0.126 * spread, () => primary(c));
      oval(c, night, 29, 2, 35, 18);
      for (let i = 0; i < 8; i++) turn(c, 44 - i * 6, -6 + i, 0.45 + i * 0.16, () => secondary(c));
      for (let i = 0; i < 10; i++) turn(c, 51 - i * 6, -15 + i, 0.46 + i * 0.12, () => covert(c));
      oval(c, night, 26, -6, 32, 10);
      oval(c, light[3], 31, -10, 26, 6);
      for (let j = 0; j < 7; j++) {
        box(c, light[2], 11 + 6 * j, -13 - (j >> 1), 6, 2);
        box(c, gold, 12 + 6 * j, -7 - (j >> 1), 3, 2);
      }
    });
  }
  const leaf = color => stamp(color, -3, -15, 6, 16, c => {
    oval(c, color, 0, -7, 3, 8);
    box(c, lemon, -1, -13, 2, 10);
  });
  const rings = stamp('rings', -130, -130, 260, 131, c => {
    for (const [r, color, w] of [[129, gold, 5], [129, cream, 2], [109, light[3], 2]]) {
      for (let j = -r; j <= 0; j++) {
        const a = round(Math.sqrt(r * r - j * j)), b = round(Math.sqrt(Math.max(0, (r - w) ** 2 - j * j)));
        box(c, color, -a, j, a - b); box(c, color, b, j, a - b);
      }
    }
  });
  // There are two long holds on the shield, either side of the turn.
  const upright = stamp('upright', -33, -33, 66, 69, c => gorgon(c, 33, light));
  const flat = stamp('flat', -33, -8, 66, 19, c => gorgon(c, 8, light));
  return { mask, breast, wing, moon, pupil, rings, upright, flat, bright: leaf(gold), dark: leaf(rust), close: forget };
}

function eyes(c, art, open, x, y, glow) {
  for (const d of sides) {
    c.save(); c.translate(13 * d, 0);
    if (glow) {
      c.save(); c.globalAlpha *= 0.09 * glow * open;
      for (const r of [17, 14, 12]) oval(c, gold, 0, 0, r);
      c.restore();
    }
    const h = Math.max(1, round(11 * open));
    c.beginPath(); c.rect(-11, -h, 22, h * 2); c.clip();
    art.moon(c);
    c.translate(x, y); art.pupil(c);
    c.restore();
  }
}

function owl(c, art, bird) {
  const { x, y, u, bank, beat, spread, reveal, open, dx, dy, tilt, grip } = bird;
  turn(c, x, y, bank, () => {
    c.imageSmoothingEnabled = false;
    c.scale(u, u); c.translate(0, -40);
    c.save(); c.globalAlpha *= sweep(reveal, 0.3, 1);
    if (reveal) {
      for (const d of sides) {
        c.save(); c.scale(d, 1);
        art.wing(c, beat + d * bank * 0.5, spread);
        c.restore();
      }
      art.breast(c);
      for (const d of sides) for (let j = 0; j < 3; j++) {
        const a = d * (4 + 3 * j + 4 * (1 - grip));
        box(c, rust, a - 1, 37, 2, 4);
        box(c, lemon, a - 1, 37, 2, 2);
        box(c, ink, a - d - 1, 41, 2, 2);
      }
    }
    c.restore();
    turn(c, 0, 0, tilt - bank * 0.7, () => {
      c.save(); c.globalAlpha *= reveal;
      if (reveal) art.mask(c);
      c.restore();
      eyes(c, art, open, dx, dy, 1 - reveal);
    });
  });
}

const CATCH = 3840, DROP = 5440, HIT = 5990, END = 9660;

// The eyes look twice, then lock on. The wing tips lag behind the shoulders.
function hunt(t, target, unit) {
  const { W, H } = env, wake = sweep(t, 2130, 2710), dive = sweep(t, 3030, CATCH);
  const u = unit * (1.94 - 0.94 * wake + 0.13 * dive);
  const bank = -0.21 * sin(PI * dive) * Math.sign(target.x - W / 2) + bankAt(target, u) * dive;
  return {
    x: lerp(W / 2, target.x, dive), y: lerp(H * (0.41 - 0.13 * wake) + 40 * u, target.y, dive),
    u, bank, beat: 0.85 * (1 - wake) - 0.04 * wake + 0.31 * sin(PI * dive) - 0.58 * dive,
    spread: wake - 0.44 * sin(PI * dive), reveal: sweep(t, 2100, 2540),
    open: sweep(t, 710, 1090) - sweep(t, 1920, 2000) + sweep(t, 2120, 2260),
    dx: -3 * sweep(t, 1150, 1270) + 6 * sweep(t, 1440, 1550) + (clamp(7 * (target.x / W - 0.5), -2, 2) - 3) * sweep(t, 1710, 1850),
    dy: 3 * sweep(t, 1710, 1850), tilt: 0.2 * sin(PI * sweep(t, 2400, 3040)), grip: sweep(t, 3680, CATCH),
  };
}
// Coming at a high sill it turns on its side. At the edge the talons reach
// right to the edge, with the head a little way back inside the picture.
function bankAt(target, u) {
  const inward = target.x < env.W / 2 ? 1 : -1;
  const room = Math.min(target.x, env.W - target.x);
  return inward * Math.max(0.64 * (1 - sweep(room / u, 0, 33)), 1.48 * (1 - sweep(target.y / u, 4, 68)));
}
function carry(b, t, start, end, dir, unit) {
  const { W, H } = env, turn = sweep(t, CATCH, DROP), up = easeOut(part(t, CATCH, DROP)), out = part(t, DROP, HIT);
  const across = clamp(start.x + dir * 0.16 * W, 0.13 * W, 0.87 * W);
  b.x = lerp(lerp(start.x, across, up), end.x, turn) - dir * W * 0.23 * out ** 2;
  b.y = lerp(start.y, 0.36 * H, up) - 0.07 * H * sin(PI * up) - 0.95 * H * out ** 2;
  b.u = unit * (1.13 - 0.52 * up);
  b.beat = -0.62 * cos(PI * part(t, CATCH, 4340)) - 0.73 * sweep(t, 4360, 4840) - 0.44 * sin(PI * turn) + 0.4 * sin(PI * out * 2);
  b.bank = bankAt(start, unit * 1.13) * (1 - up) + dir * (0.35 * sin(PI * turn) - 0.24 * out);
  b.grip = 1 - sweep(t, DROP - 100, DROP + 30);
  b.dx = -dir * 2 * sin(PI * up);
}
function dusk(c, t) {
  const k = sweep(t, 300, 1030) * (1 - sweep(t, HIT, HIT + 1240));
  c.save();
  for (let i = 0; i < 20; i++) {
    c.globalAlpha = 0.33 * k * (1 - i / 23);
    const y = round(i * env.H / 20);
    box(c, '#0b0b37', 0, y, env.W, round((i + 1) * env.H / 20) - y);
  }
  // The stars vanish as the wings open. Nothing glitters on the way down.
  if (t < 2420) for (let i = 0; i < 58; i++) {
    const u = Math.max(1, round(env.H / 170)), x = hash(i, 2, 1) * env.W, y = hash(i, 4, 3) * env.H * 0.7;
    if (abs(x - env.W / 2) < env.H * 0.35 && y > env.H * 0.22) continue;
    c.globalAlpha = k * (0.67 + 0.27 * sin(i + t / 300)) * (1 - sweep(t, 1970, 2420));
    box(c, snow, x, y, u, u);
    if (!(i % 7)) { box(c, cream, x - u, y, u * 3, u); box(c, cream, x, y - u, u, u * 3); }
  }
  c.restore();
}

// The shield turns flat. The shock travels out along the rim, then up into the sky.
function shield(c, at, u, light, t, last, me, dir, art) {
  const out = sweep(t, 4520, 5030), back = sweep(t, last + 470, last + 1040);
  const size = out - back;
  if (!size) return;
  const age = Math.max(0, t - HIT), shake = sin(age / 21) * (1 - part(age, 0, 590));
  const flat = sweep(t, 5060, 5580) * (1 - back), h = round(33 - flat * 25);
  const x = lerp(me.x + dir * 6 * me.s, at.x, size);
  const y = lerp(me.y - 7 * me.s, at.y - (h - 8) * u, size) - sin(PI * size) * 10 * u;
  turn(c, x, y + shake * u, shake * 0.05 + dir * 0.45 * sin(PI * flat), () => {
    c.scale(u * size, u * size);
    c.imageSmoothingEnabled = false;
    if (h === 33) art.upright(c);
    else if (h === 8) art.flat(c);
    else gorgon(c, h, light);
  });
}
function gorgon(c, h, light) {
  for (const [r, paint, low] of [[33, bronze, 3], [33, gold, 1], [33, cream, 0], [31, gold, 0],
    [29, night, 0], [24, light[3], 0], [22, light[2], 0], [19, gold, 0], [17, bronze, 0], [16, lemon, -1]]) {
    oval(c, paint, 0, low, r, round(r * h / 33));
  }
  for (let i = 0; i < 24; i++) {
    const a = i * PI / 12;
    box(c, i % 2 ? gold : cream, 26 * cos(a) - 1, 0.79 * h * sin(a) - 1, 3, 2);
  }
  // The Gorgon's face between the coils.
  for (const d of sides) {
    c.save(); c.scale(d, 1);
    for (let i = 0; i < 5; i++) {
      const a = i * 0.61;
      oval(c, '#47856c', 12 * sin(a), -1 - 0.35 * h * cos(a), 4, round(h / 9));
      box(c, '#92d486', 12 * sin(a) - 2, -2 - 0.35 * h * cos(a), 3);
    }
    box(c, ink, 3, -1 - round(h / 9), 4, round(h / 7));
    box(c, snow, 3, -1 - round(h / 9), 2);
    c.restore();
  }
  box(c, bronze, -2, round(h * 0.13), 4, round(h / 12));
}
function peal(c, x, y, age, light, art) {
  const big = !!art;
  const t = part(age, 0, big ? 1130 : 510);
  if (!t || t === 1) return;
  const u = env.H / 132, reach = easeOut(Math.min(1, t * 1.65));
  c.save(); c.translate(x, y); c.scale(u, u);
  c.globalAlpha *= 1 - sweep(t, 0.36, 1);
  if (!big) {
    for (let i = 0; i < 38; i++) {
      const a = PI * i / 37, r = (i % 2 ? 37 : 34) * reach;
      box(c, i % 2 ? gold : snow, r * cos(a), -r * sin(a), 2, 2);
    }
    c.restore(); return;
  }
  for (let i = -8; i <= 8; i++) {
    const a = i * 0.182, r = (i % 2 ? 80 : 132) * reach;
    turn(c, 0, 0, a, () => {
      const len = r * (1 - t);
      box(c, i % 2 ? light[2] : rust, -3, -r, 6, len);
      box(c, i % 2 ? light[1] : gold, -2, -r, 4, len);
      box(c, cream, -1, -r, 2, len);
      box(c, lemon, -1, -r - 5, 2, 10); box(c, snow, -4, -r - 1, 8, 2);
    });
  }
  // A pair of golden olive sprays grows out of the rim as the sound rises.
  c.imageSmoothingEnabled = false;
  for (const d of sides) for (let i = 0; i < 15; i++) {
    const a = i * 0.094, grow = sweep(t, i * 0.016, 0.18 + i * 0.016);
    if (!grow) continue;
    turn(c, d * (7 + 70 * sin(a)), -62 * (1 - cos(a)), d * (PI / 2 - a), () => {
      box(c, bronze, -1, -8, 2, 9);
      for (const j of sides) turn(c, 0, 0, j * 0.64, () => {
        c.scale(grow, grow);
        if (j === d) art.bright(c); else art.dark(c);
      });
    });
  }
  const scale = (9 + 120 * reach) / 129;
  c.save(); c.scale(scale, scale); art.rings(c); c.restore();
  for (let i = 0; i < 68; i++) {
    const a = hash(i, 3, 5) * PI, r = (60 + hash(i, 7, 3) * 112) * easeOut(t);
    const px = r * cos(a), py = -r * sin(a) + 57 * t * t;
    box(c, i % 2 ? gold : light[0], px, py, 2, 2);
    if (i % 4 === 0) { box(c, snow, px - 2, py, 6, 2); box(c, snow, px, py - 3, 2, 8); }
  }
  c.restore();
}

function plan(me, t, dir, trail) {
  const out = sweep(t, 70, 480) - sweep(t, 800, 1160), tick = sweep(t, 7930, 8130) - sweep(t, 9200, 9440);
  const offer = sweep(t, 4450, 4870) - sweep(t, 6650, 7460);
  holdAt(me, 1.65 * out + 1.5 * tick + 1.4 * offer, 1.22 * out);
  me.rot = dir * (0.16 * sin(PI * sweep(t, 540, 860)) + 0.12 * sin(PI * sweep(t, 8430, 8870)));
  me.pose.eyes = t > 7820 ? 'down' : t > 540 && t < 840 ? 'closed' : 'center';
  me.pose.grip = t > 4500 ? EMPTY : 'spear';
  me.pose.variant = t > 4510 && t < 7550 ? 'noshield' : null;
  if (t < 520) trail.push(along(me, fist(me), gripAngle(me), 10));
}
function notes(c, me, t, dir, trail) {
  const s = me.s;
  c.save();
  if (t < 980) {
    c.globalAlpha = 1 - sweep(t, 510, 980);
    for (const p of trail) box(c, gold, p.x, p.y, s, s);
  }
  const k = sweep(t, 7800, 8100) - sweep(t, 9110, 9420);
  if (k) {
    c.translate(me.x + dir * 12 * s, me.y - 7 * s); c.scale(s, s);
    box(c, cream, -5, -6 * k, 10, 12 * k);
    for (const d of sides) {
      box(c, bronze, -6, d * 6 * k - 1, 12, 2);
      box(c, gold, -5, d * 6 * k - 1, 10);
    }
    if (k === 1) {
      box(c, bronze, -3, -4, 6);
      for (let i = 0; i < 7 * sweep(t, 8290, 8640); i++) box(c, '#178761', i - 4, 2 - abs(i - 2), 2, 2);
    }
  }
  c.restore();
}

function passenger(me, foe, i, count) {
  const gen = foe.gen, duel = duelOn(), hit = HIT + i * Math.min(163, 690 / count);
  let held, saved, gone = false, struck = false;
  const same = () => !gone && foe.gen === gen && !foe.held && cast.includes(foe);
  const here = () => same() && foe.alpha >= 0.5;
  const p = { x: foe.x, y: foe.y, hit, tall: 0, rot: 0,
    follow() {
      if (!here()) { gone = true; return; }
      p.x = foe.x; p.y = foe.y - foe.jump;
      p.tall = -rigOf(foe, clockNow()).hatTop * foe.s;
    },
    lift() {
      if (!here()) return;
      const { moving, anchor, dest, jump, rot, rotAround, carrier, x, y } = foe;
      saved = { moving, anchor, dest, jump, rot, rotAround, carrier, x, y };
      Object.assign(foe, { moving: true, anchor: null, dest: null });
      held = holding(foe, me);
      p.start = { x: p.x, y: p.y };
    },
    place() {
      if (!held || !here() || !held()) return;
      Object.assign(foe, { x: p.x, y: p.y, jump: 0, rot: p.rot, rotAround: 'center' });
    },
    move(t, bird, at, strike) {
      if (t < CATCH) return;
      if (!p.start) p.lift();
      if (held && (!here() || !held())) { p.release(); gone = true; held = null; }
      if (held) {
        const to = part(t, CATCH, DROP), down = part(t, DROP, hit) ** 2;
        const gap = Math.min(18, 27 / Math.ceil((count - 1) / 2)) * unitOf();
        const x = at.x + (i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * gap : 0);
        const high = 0.36 * env.H + p.tall;
        if (t < DROP) {
          const gather = sweep(to, 0.04 * i, 1);
          p.x = i ? lerp(p.start.x, x, gather) : bird.x;
          p.y = i ? lerp(p.start.y, high, gather) - 0.19 * env.H * sin(PI * gather) : bird.y + p.tall;
          p.rot = i ? 2 * PI * gather : -0.32 * sin(to * 10) * sin(PI * to);
        } else {
          p.x = x; p.y = lerp(high, at.y, down); p.rot = 2 * PI * down;
        }
        if (t >= hit) {
          p.rot = 0;
          // A friendly fighter has a beat before it falls. The shield tips it
          // toward the far lip, then the duel takes over its tumble and bounce.
          if (duel && struck) {
            const lean = part(t, p.landed, p.landed + 126), d = Math.sign(x - me.x) || 1;
            p.x += d * 17 * unitOf() * lean ** 2;
            p.rot = d * 0.45 * sin(lean * PI * 2);
            if (lean === 1) { p.place(); p.release(true); return; }
          }
          if (!duel) {
            const back = sweep(t, hit + 460, hit + 1160);
            const home = saved.anchor && spotPoint(foe, saved.anchor) || saved;
            p.x = lerp(x, home.x, back); p.y = lerp(at.y, home.y, back) - 0.12 * env.H * sin(PI * back);
            p.rot = 0.42 * sin(Math.max(0, t - hit - 40) / 48) * (1 - back);
          }
        }
        p.place();
      }
      if (!struck && t >= hit) {
        struck = true; p.rang = !!held;
        p.landed = t;
        if (duel && !(duel.friendly && duel.fighters.includes(foe))) p.release(true);
        strike(foe);
      }
      if (!duel && t > hit + 1160) p.release();
    },
    release(landed = false) {
      if (!held || !held() || !same()) return;
      held = null;
      if (!duel) {
        const home = saved.anchor && spotPoint(foe, saved.anchor);
        Object.assign(foe, saved, home);
        return;
      }
      Object.assign(foe, { moving: false, carrier: saved.carrier, rot: 0, rotAround: 'feet', jump: 0 });
      // Struck companions and both fighters have their own landing in fights.js.
      if (!landed && !duel.fighters.includes(foe)) {
        fallDown({ me: foe, n: gen }, { dropped: true }).catch(e => { if (!(e instanceof Cancelled)) console.error(e); });
      }
    },
  };
  return p;
}

const unitOf = () => Math.min(env.W / 262, env.H / 141);
async function ultra(g, targets, strike) {
  if (!targets.length) return;
  const me = g.me, all = targets.map((o, i) => passenger(me, o, i, targets.length)), first = all[0];
  const dir = (me.x < env.W * 0.28 ? 1 : me.x > env.W * 0.72 ? -1 : Math.sign(first.x - me.x) || 1);
  const light = starlightOf(me), art = pictures(light), u = unitOf(), trail = [];
  const saved = { ...me.pose }, { target, rot, view, face, shape } = me;
  let t = 0, b, start, at, little, caught = false;
  const scene = { kind: 'nightWatch', owner: me, alpha: 1, draw() {
    const { ctx: c } = env;
    if (!b) return;
    for (const p of all) p.place();
    if (t <= 300 || t > all.at(-1).hit + 1250) return;
    c.save(); c.beginPath(); c.rect(0, 0, env.W, floorY()); c.clip();
    dusk(c, t);
    if (t > 2800 && t < 4470) {
      const k = sweep(t, 2800, CATCH) - sweep(t, CATCH, 4470);
      c.save(); c.globalAlpha *= k * 0.39;
      oval(c, ink, start.x, start.y + first.tall - 2 * u, 55 * u * k, round(5 * u)); c.restore();
    }
    if (t > 710 && t < HIT) owl(c, art, b);
    for (const p of all) if (p.rang) peal(c, p.contact, at.y, t - p.hit, light, p === first && art);
    shield(c, at, u, light, t, all.at(-1).hit, me, dir, art);
    c.restore();
  }, drawFront() { notes(env.ctx, me, t, dir, trail); } };
  props.add(scene);
  try {
    setShape(me, 'side', 'side', dir);
    await animate(END, g, k => {
      t = k * END;
      plan(me, t, dir, trail);
      at = { x: clamp(me.x + dir * 43 * u, 36 * u, env.W - 36 * u), y: floorY() - 12 * u };
      if (!caught) {
        for (const p of all) p.follow();
        start = { x: first.x, y: first.y - first.tall };
        caught = t >= CATCH;
      }
      b = hunt(t, start, u);
      if (t >= CATCH) carry(b, t, start, at, dir, u);
      for (const p of all) {
        p.move(t, b, at, strike);
        if (p.rang) p.contact ??= p.x;
      }
      // The giant is gone. The little owl comes back to check her arithmetic.
      if (t > 7340) {
        little ??= owlProp(me);
        const inFlight = 1 - sweep(t, 7340, 8140), away = sweep(t, 9030, 9640), fly = inFlight + away;
        Object.assign(little, {
          x: me.x + dir * (12 * me.s + inFlight * 0.28 * env.W - away * 0.22 * env.W),
          y: me.y - 13 * me.s - fly * 0.45 * env.H, dir: -dir, scale: 1.3, flap: fly > 0,
          alpha: 1 - fly ** 3, look: t > 8570 && t < 8720 ? 'blink' : 'perch',
        });
      }
    });
  } finally {
    props.delete(scene); art.close();
    if (little) props.delete(little);
    Object.assign(me.pose, saved);
    Object.assign(me, { target, rot, view, face, shape });
    for (const p of all) p.release();
  }
}

// In a clash the night ends at the instant of contact. The feathers and
// the decidedly earthbound little owl belong to the meeting from then on.
function scatter(me, hold, point, way, u) {
  const began = clockNow(), ground = floorY(), s = me.s, d = point.x < env.W / 2 ? 1 : -1;
  const land = clamp(point.x + d * 17 * s, 9 * s, env.W - 9 * s);
  const little = hold.leaves(owlProp(me, { scale: 1.65 })), perch = little.drawFront;
  little.drawFront = now => {
    const t = now - began, down = part(t, 0, 460), walk = part(t, 940, 1850), hop = abs(sin(5 * PI * walk));
    little.x = lerp(point.x, land, down) + d * 23 * s * walk;
    little.y = lerp(point.y, ground, down ** 2) - s * (12 * sin(PI * down) + 2 * hop);
    little.look = t < 480 ? 'ruffle' : t < 610 || t > 860 && t < 960 ? 'blink' : 'perch';
    const c = env.ctx;
    c.save(); c.globalAlpha *= 1 - sweep(t, 1630, 1850);
    turn(c, little.x, little.y, 0.17 * sin(5 * PI * walk), () => {
      c.translate(-little.x, -little.y);
      perch(now);
    });
    c.restore();
  };
  hold.leaves({ kind: 'moult', owner: me, alpha: 1, draw(now) {
    const c = env.ctx, ms = now - began;
    if (ms > 2020) return;
    for (let i = 0; i < 29; i++) {
      const t = part(ms, 0, 1250 + 760 * hash(i, 2, 4)), phase = i * 4 + t * 11;
      const out = easeOut(part(t, 0, 0.29)), fall = part(t, 0.19, 1);
      const x = point.x + u * ((hash(i, 4, 3) * 142 - 71 + 12 * way[0]) * out + 5 * sin(phase));
      const y = lerp(point.y - (9 + 49 * hash(i, 0, 2) * out) * u, ground - 3 * u, fall);
      turn(c, x, y, 0.95 * cos(phase), () => {
        c.globalAlpha *= 1 - sweep(t, 0.65, 1); c.scale(u, u);
        oval(c, i % 2 ? bronze : ink, 0, 0, 7, 2);
        box(c, i % 3 ? cream : gold, -4, -2, 2, 4);
        box(c, rust, -4, 0, 13);
      });
    }
  } });
}

async function comes(g, foe, hold) {
  const me = g.me, dir = Math.sign(foe.x - me.x) || 1, point = before(foe, me), trail = [];
  const art = pictures(starlightOf(me)), saved = { ...me.pose }, { target, rot } = me;
  const u = unitOf();
  let t = 0, bird;
  const watch = { kind: 'nightWatch', owner: me, alpha: 1, draw() {
    dusk(env.ctx, t);
    if (bird && t > 710) owl(env.ctx, art, bird);
  }, drawFront() { notes(env.ctx, me, t, dir, trail); } };
  props.add(watch);
  try {
    setShape(me, 'side', 'side', dir);
    await animate(CATCH, g, k => {
      t = k * CATCH; plan(me, t, dir, trail);
      bird = hunt(t, point, u);
    });
    const head = () => ({ x: bird.x, y: bird.y });
    await hold.until(g, head, way => {
      props.delete(watch);
      scatter(me, hold, head(), way, u);
    }, () => {
      bird.x = point.x; bird.y = point.y;
      bird.beat = -0.62 + 0.065 * sin(clockNow() / 120);
    });
    me.pose.eyes = 'wide';
    await hold.struck(g);
  } finally {
    props.delete(watch); art.close();
    Object.assign(me.pose, saved); Object.assign(me, { target, rot });
  }
}

// Her answer launches talons first, from her own fist. Keep its face upright
// above the path and the point between its claws on the path through the blow.
async function through(g, from, foe, hit) {
  const me = g.me, dir = Math.sign(foe.x - me.x) || 1, light = starlightOf(me), art = pictures(light);
  const saved = { ...me.pose }, { target, rot } = me, u = unitOf();
  let bird, contact, since, ready = 0;
  const rush = { kind: 'owlStrike', owner: me, alpha: 1, head: null, draw() {
    const c = env.ctx;
    c.save(); c.beginPath(); c.rect(0, 0, env.W, floorY()); c.clip();
    if (bird) owl(c, art, bird);
    else {
      const f = fist(me);
      turn(c, f.x, f.y, 0, () => {
        c.scale(me.s * ready, me.s * ready);
        c.globalAlpha *= 0.7;
        oval(c, gold, 0, 0, 5); oval(c, cream, 0, 0, 3);
      });
    }
    if (contact) peal(c, contact.x, contact.y, clockNow() - since, light, false);
    c.restore();
  } };
  props.add(rush);
  try {
    setShape(me, 'side', 'side', dir);
    await animate(370, g, t => {
      ready = easeOut(t);
      holdAt(me, 1.74 * ready, 0.3 + ready);
      me.rot = -dir * 0.14 * ready;
    });
    await from.comes(g);
    me.rot = dir * 0.1;
    await flies(g, fist(me), from, foe, ({ x, y, t }) => {
      rush.head = { x, y };
      bird = { x, y, u: u * (0.12 + 0.83 * easeOut(Math.min(1, t))), bank: -dir * 0.47,
        beat: -0.8 + 0.43 * sin(PI * t), spread: 0.72, reveal: 1, open: 1, grip: 0.6, tilt: 0, dx: dir * 2, dy: 2 };
    }, (at, way) => {
      contact = at; since = clockNow(); hit(at, way);
    });
    await animate(530, g, t => {
      bird.y = contact.y - env.H * t * t;
      bird.x = contact.x + dir * 0.21 * env.W * t;
      bird.beat = -0.8 + 1.3 * sin(PI * t);
      me.rot = dir * 0.1 * (1 - t);
    });
  } finally {
    props.delete(rush); art.close();
    Object.assign(me.pose, saved); Object.assign(me, { target, rot });
  }
}

export default { label: 'Night Watch', ultra, meets: { lands: CATCH, clash }, comes, through };
