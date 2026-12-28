// Athena's Night Watch. The moons open into an owl that swoops down,
// takes its catch to her shield and drops each passenger in turn. When the talons
// close on empty ground the owl climbs straight back into the night.
import { env, clamp, easeInOut, easeOut, hash, lerp, Cancelled } from '../core.js';
import { clockNow } from '../clock.js';
import { props } from '../stage.js';
import { setShape, rigOf, spotPoint } from '../companion.js';
import { floorY } from '../world.js';
import { duelOn } from '../duel.js';
import { fallDown } from '../travel.js';
import { keeps } from '../lost.js';
import { holding } from './footing.js';
import { holdAt, gripAngle, fist, along, EMPTY } from './weapons.js';
import { starlightOf } from './starlight.js';
import { animateUntil, emptyPlace, lastSeen, room } from './miss.js';
import { owlProp } from './owl.js';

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
  function stamp(name, x, y, w, h, paint, scale = 1) {
    return c => {
      if (!sheets.has(name)) {
        const a = document.createElement('canvas');
        a.width = w * scale; a.height = h * scale;
        const pen = a.getContext('2d');
        pen.imageSmoothingEnabled = false;
        pen.scale(scale, scale); pen.translate(-x, -y); paint(pen);
        sheets.set(name, a);
      }
      c.drawImage(sheets.get(name), x, y, w, h);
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
  // Only the tips fan out. The shorter feathers and the gold band
  // turn together, so both wings can use the same picture.
  const inner = stamp('inner', -16, -24, 100, 68, c => {
    oval(c, night, 29, 2, 35, 18);
    for (let i = 0; i < 8; i++) turn(c, 44 - i * 6, -6 + i, 0.45 + i * 0.16, () => secondary(c));
    for (let i = 0; i < 10; i++) turn(c, 51 - i * 6, -15 + i, 0.46 + i * 0.12, () => covert(c));
    oval(c, night, 26, -6, 32, 10);
    oval(c, light[3], 31, -10, 26, 6);
    for (let j = 0; j < 7; j++) {
      box(c, light[2], 11 + 6 * j, -13 - (j >> 1), 6, 2);
      box(c, gold, 12 + 6 * j, -7 - (j >> 1), 3, 2);
    }
  }, 3);
  function wing(c, beat, spread) {
    turn(c, 15, 6, beat, () => {
      for (let i = 0; i < 8; i++) turn(c, 52 - i * 3, -9 + i * 2, -0.33 + i * 0.126 * spread, () => primary(c));
      inner(c);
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
// A sill leaves two low ways out. Line up before either can be taken.
// On an empty dive the breast (24 squares either side) leaves almost
// half the escape distance free while the other one is still leaping.
const SILL_DIVE = 210;
function overSill(b, t, start, empty) {
  const lined = sweep(t, 2600, CATCH - 500), down = sweep(t, CATCH - SILL_DIVE, CATCH);
  // It never hangs still there. One beat of the wings holds it up while it
  // sinks on, and with the wings high again it drops.
  const above = lerp(15, 10.5, (t - CATCH + 500) / (500 - SILL_DIVE)) * (1 - down);
  const stroke = 0.5 * sin(PI * sweep(t, CATCH - 720, CATCH - 160));
  b.x = lerp(b.x, start.x, lined);
  b.y = lerp(b.y, start.y - above * b.u, lined);
  if (empty) b.u = lerp(b.u, Math.min(b.u, room() / 44), sweep(t, CATCH - 500, CATCH - SILL_DIVE));
  b.bank = lerp(b.bank, empty ? 0 : down * bankAt(start, b.u), lined);
  b.beat = lerp(b.beat, stroke - 0.62, lined);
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
// The claws scrape the ground, open again and come away empty.
const AWAY = CATCH + 1060;
function flyPast(b, t, start, dir) {
  const up = part(t, CATCH, AWAY);
  b.x = start.x + dir * 0.18 * env.W * up ** 2;
  b.y = start.y - (start.y + 0.6 * env.H) * up ** 1.6;
  // Keep the wings above the one that slipped out until the owl is clear.
  const flap = part(up, 0.24, 1);
  b.bank = b.bank * (1 - up) + dir * 0.24 * sin(PI * flap);
  b.beat = -0.62 * cos(PI * flap * 3);
  b.grip = 1 - sweep(up, 0.05, 0.32);
  b.open = 1 - sweep(up, 0.12, 0.2) + sweep(up, 0.23, 0.34);
  b.u *= 1 - 0.58 * up;
}

function dusk(c, t, missed) {
  const k = sweep(t, 300, 1030) * (1 - (missed ? sweep(t, CATCH, AWAY) : sweep(t, HIT, HIT + 1240)));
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
function shield(c, at, u, light, t, last, rang, me, dir, art) {
  const out = sweep(t, 4520, 5030), back = sweep(t, last + 470, last + 1040);
  const size = out - back;
  if (!size) return;
  const age = Math.max(0, t - (rang ?? t)), shake = sin(age / 21) * (1 - part(age, 0, 590));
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
  // Raise the spear to the eyes, point it along the dive, then draw it
  // back as the talons close and the shield comes forward.
  const call = sweep(t, 1160, 2200) - sweep(t, 2210, 3240);
  const point = sweep(t, 2210, 3240) - sweep(t, 3400, 4440);
  holdAt(me, 1.65 * out + 2.48 * call + 1.62 * point + 1.5 * tick + 1.4 * offer,
    1.22 * out + 0.38 * call + 1.46 * point);
  me.rot = dir * (0.16 * sin(PI * sweep(t, 540, 860)) - 0.16 * call + 0.18 * point + 0.12 * sin(PI * sweep(t, 8430, 8870)));
  me.pose.eyes = t > 7820 ? 'down' : t > 540 && t < 840 ? 'closed' : call > 0.25 ? 'up' : 'center';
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
  let held, saved, gone = false, asked = false;
  const seen = lastSeen(foe), start = seen();
  const here = () => {
    const spot = seen();
    return !gone && spot.here && spot.alpha >= 0.5 && spot;
  };
  const p = { x: start.x, y: start.y, hit, tall: 0, rot: 0, struck: false, falling: false,
    follow() {
      const spot = here();
      if (!spot) { gone = true; return; }
      p.x = spot.x; p.y = spot.y - spot.jump;
      p.tall = -rigOf(foe, clockNow()).hatTop * spot.s;
    },
    lift(strike) {
      const spot = here();
      if (!spot) return;
      strike.claim?.(foe);
      const { moving, anchor, dest, rot, rotAround, carrier } = foe, { jump, x, y } = spot;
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
      if (!p.start && !asked) p.lift(strike);
      if (held && (!here() || !held())) { p.release(); gone = true; held = null; }
      if (held) {
        const to = part(t, CATCH, DROP), down = part(t, DROP, hit) ** 2;
        const x = at.x + p.offset * unitOf();
        const high = 0.36 * env.H + p.tall;
        if (t < DROP) {
          // Those on the floor sweep below the claws. Those already
          // high up arc over the catch instead of crossing its path.
          const gather = easeInOut(to), rise = p.start.y < 0.7 * env.H ? 0.2 : 0.045;
          p.x = i ? lerp(p.start.x, x, gather) : bird.x;
          p.y = i ? lerp(p.start.y, high, gather) - rise * env.H * sin(PI * gather) : bird.y + p.tall;
          p.rot = i ? 2 * PI * gather : -0.32 * sin(to * 10) * sin(PI * to);
        } else {
          p.x = x; p.y = lerp(high, at.y, down); p.rot = 2 * PI * down;
        }
        if (t >= hit) {
          p.rot = 0;
          if (!duel && p.contact) {
            const back = sweep(t, hit + 460, hit + 1160);
            const home = saved.anchor && spotPoint(foe, saved.anchor) || saved;
            p.x = lerp(x, home.x, back); p.y = lerp(at.y, home.y, back) - 0.12 * env.H * sin(PI * back);
            p.rot = 0.42 * sin(Math.max(0, t - hit - 40) / 48) * (1 - back);
          }
        }
        p.place();
      }
      if (!asked && t >= hit) {
        asked = true;
        const contact = seen(), accepted = strike(foe);
        p.struck = !!accepted;
        // The peal spreads from the point of impact, even if the passenger
        // is picked up or starts home before the last ray fades.
        if (accepted && held && seen().here) p.contact = { x: contact.x, y: contact.y, time: t };
        // Let the duel take over on the very frame of the blow, before
        // either a fall or a knockout can compete with the claws.
        if (duel || !p.contact) p.release(!accepted);
      }
      if (!duel && t > hit + 1160) p.release();
    },
    release(refused = false) {
      if (!held || !held() || gone || !seen().here) return;
      held = null;
      if (!duel) {
        const home = saved.anchor && spotPoint(foe, saved.anchor);
        Object.assign(foe, saved, home);
        return;
      }
      Object.assign(foe, { moving: false, carrier: saved.carrier, rot: 0, rotAround: 'feet', jump: 0 });
      // A rescue leaves no hit for the duel to land. Cuts and successful
      // blows have their own recovery in the duel.
      if (refused) {
        p.falling = true;
        fallDown({ me: foe, n: gen }, { dropped: true }).catch(e => { if (!(e instanceof Cancelled)) console.error(e); }).finally(() => { p.falling = false; });
      }
    },
  };
  return p;
}

// Preserve the left-to-right order under the two wings. The owl keeps
// the middle of the shield for its catch, regardless of the striking order.
function lineUp([first, ...others]) {
  first.offset = 0;
  if (!others.length) return;
  const half = Math.ceil(others.length / 2), gap = Math.min(21, 27 / half);
  const left = others.filter(p => p.x < first.x).length >= half ? half : others.length - half;
  others.sort((a, b) => a.x - b.x).forEach((p, i) => { p.offset = gap * (i - left + (i < left ? 0 : 1)); });
}

const unitOf = () => Math.min(env.W / 262, env.H / 141);
function clear(me, foe) {
  const side = Math.sign(foe.x - me.x) || 1;
  return [{ side, low: true }, { side: -side, low: true }];
}

async function ultra(g, targets, strike, slips = () => null) {
  if (!targets.length) return;
  const me = g.me, all = targets.map((o, i) => passenger(me, o, i, targets.length)), first = all[0];
  const dir = (me.x < env.W * 0.28 ? 1 : me.x > env.W * 0.72 ? -1 : Math.sign(first.x - me.x) || 1);
  const light = starlightOf(me), art = pictures(light), u = unitOf(), trail = [];
  const saved = { ...me.pose }, { target, rot, view, face, shape } = me;
  let t = 0, b, start, at, little, empty, rang, caught = false, spared = false;
  const scene = { kind: 'nightWatch', owner: me, alpha: 1, draw() {
    const { ctx: c } = env;
    if (!b) return;
    for (const p of all) p.place();
    if (t <= 300 || t > all.at(-1).hit + 1250) return;
    c.save(); c.beginPath(); c.rect(0, 0, env.W, floorY()); c.clip();
    dusk(c, t, empty);
    if (t > 2800 && t < 4470) {
      const k = sweep(t, 2800, CATCH) - sweep(t, CATCH, 4470);
      c.save(); c.globalAlpha *= k * 0.39;
      oval(c, ink, start.x, (empty ? empty.y : start.y + first.tall) - 2 * u, 55 * u * k, round(5 * u)); c.restore();
    }
    if (t > 710 && t < HIT) owl(c, art, b);
    for (const p of all) if (p.contact) peal(c, p.contact.x, p.contact.y, t - p.hit, light, p === first && art);
    if (!empty) shield(c, at, u, light, t, all.at(-1).hit, rang, me, dir, art);
    c.restore();
  }, drawFront() { notes(env.ctx, me, t, dir, trail); } };
  props.add(scene);
  try {
    setShape(me, 'side', 'side', dir);
    await animateUntil(END, g, k => {
      t = k * END;
      // With nobody struck she only takes the shield back, while it shrinks into her hand.
      const last = all.at(-1).hit, home = part(t, last + 470, last + 1040);
      plan(me, empty ? Math.min(t, 4440) : spared ? lerp(6650, 7550, home) : t, dir, trail);
      at = { x: clamp(me.x + dir * 43 * u, 36 * u, env.W - 36 * u), y: floorY() - 12 * u };
      if (empty === undefined && targets.length === 1 && t >= CATCH - 500) {
        empty = emptyPlace(slips, targets[0], CATCH - t);
        if (empty) start = { x: empty.x, y: empty.y - first.tall };
      }
      if (!empty && !caught) {
        for (const p of all) p.follow();
        start = { x: first.x, y: first.y - first.tall };
        caught = t >= CATCH;
        if (caught) lineUp(all);
      }
      const sill = first.y < floorY() - 1;
      if (empty) start.y = empty.y - lerp(first.tall, 2 * u, sweep(t, CATCH - (sill ? SILL_DIVE : 500), CATCH));
      b = hunt(t, start, u);
      if (sill) overSill(b, t, start, empty);
      // Beside the edge the only way out leads past its head, so an empty dive ends upright.
      else if (empty) b.bank *= 1 - sweep(t, CATCH - 500, CATCH - SILL_DIVE);
      if (empty) {
        if (t >= CATCH) {
          flyPast(b, t, start, dir);
          me.pose.eyes = 'wide';
        }
        return t >= AWAY;
      }
      if (t >= CATCH) carry(b, t, start, at, dir, u);
      for (const p of all) {
        p.move(t, b, at, strike);
        if (p.contact) rang = p.contact.time;
      }
      // With nobody struck there is nothing to tick off. It is over once all of it
      // has faded and whoever was let go is back on the ground.
      spared = t >= last && !all.some(p => p.struck);
      if (spared) return t > last + 1250 && !all.some(p => p.falling);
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

export default { label: 'Night Watch', ultra, clear };
