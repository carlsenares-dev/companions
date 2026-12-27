// Apollo whistles the sun down. The rim turns around a face that stays perfectly still.
import { env, animate, clamp, easeOut, easeInOut, lerp, hash } from '../core.js';
import { cast, setShape, spotPoint, handPoint, drawCompanion } from '../companion.js';
import { floorY } from '../world.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import { keeps } from '../lost.js';
import { blendHex } from '../color.js';
import { sunOf } from './sunlight.js';

const PI = Math.PI, HIT = 6350, END = 9730;
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const arc = k => Math.sin(PI * k);
const smooth = (t, a, b) => easeInOut(part(t, a, b));
const unit = () => Math.min(env.W * 0.7, floorY());
const box = (c, color, x, y, w, h) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h); };
function star(c, x, y, s, color) {
  box(c, color, x - 1.5 * s, y - s / 2, 3 * s, s);
  box(c, color, x - s / 2, y - 2.5 * s, s, 5 * s);
}

// At full gallop the mane flies out almost as far as the tail. The legs move separately.
const COAT = [
  '.........................w..y',
  '...................rroo..wwyy',
  '...............rr..orryyywwwyy',
  '................rooyyywwwwwwwwy',
  '.............rrroyywwwyywwbbwywy',
  '...............oywyywwwwywbbwwwyy',
  '.............royyyoowwwwoywwwwwoyy',
  '...........rooyyooywwwwwoyyyyoyyoby',
  '.............oorywwwwwwyyoor..oyyy',
  '...........oorywwwwwwwwyyo',
  '......wwwwwwwwwwwwwwwwryyo',
  '....wwwyyyywwwwwwwwwwrwwyo',
  '...wwwywwwwwwwwwwwwwrwwyyo',
  '...wwywwwwwwwwwwwwrrgyyyo',
  '...wywwwwwwwwwwyyygwgyyo',
  '...yywwwwyyyyyyyyygggooo',
  '....yyyyyoooooooooyyyo',
  '.....oyyo........oyyo',
];
const TAIL = [
  'rrr.....rrr',
  '..orrrrrooor',
  '...ooyyyyyyoo',
  '....rywwwwyyyo',
  '...ryyyyrooyyy',
  '.rooyyr....oyo',
  'rr..or',
];

function palette(me) {
  const [w, y, g, bronze, r] = sunOf(me);
  return { w, y, g, r, bronze, o: blendHex(r, g, 0.44), b: blendHex(r, '#430929', 0.72),
    peach: blendHex(y, r, 0.33), hot: blendHex(y, w, 0.58) };
}

// Keep three tiny pictures for the whole ride. Each source pixel is one square.
function pictures(p) {
  const held = new Map(), clear = () => held.clear(), forget = keeps(clear);
  function paint(name, w, h, color) {
    if (held.has(name)) return held.get(name);
    const pic = document.createElement('canvas');
    pic.width = w; pic.height = h;
    const c = pic.getContext('2d');
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w;) {
        const col = color(x, y);
        let end = x + 1;
        while (end < w && color(end, y) === col) end++;
        if (col) box(c, col, x, y, end - x, 1);
        x = end;
      }
    }
    held.set(name, pic);
    return pic;
  }
  function face(x, y) {
    x -= 30; y -= 30;
    const d = Math.hypot(x, y), a = Math.abs(x);
    if (d > 30.5) return;
    if (d > 29) return p.r;
    if (d > 27) return p.g;
    if (d > 26) return p.w;
    if (d > 24) return p.o;
    if (d > 23) return p.y;
    if (a >= 5 && a <= 15 && y === -7 - Math.round(2 * Math.sin((a - 5) * PI / 10))) return p.o;
    const lid = Math.round(2.5 * Math.cos((a - 10) * PI / 10)) - 1;
    if (a >= 5 && a <= 15 && (y === lid || y === lid - 1) || a === 16 && y === -3) return p.b;
    if (a <= 5 && y === 10 - Math.round(a * a / 10)) return p.b;
    if (a <= 3 && y === 12) return p.o;
    if (Math.hypot((a - 14) * 0.6, y - 5) <= 2.6) return p.peach;
    if (x === 1 && y >= 0 && y <= 4 || a <= 1 && y === 5) return p.g;
    const lit = Math.hypot(x + 3, y + 6);
    return lit < 18 ? p.hot : lit < 26 ? p.y : p.g;
  }
  return {
    disc: () => paint('disc', 61, 61, face),
    body: () => paint('body', 35, 18, (x, y) => p[COAT[y][x]]),
    tail: () => paint('tail', 14, 7, (x, y) => p[TAIL[y][x]]),
    release() { forget(); clear(); },
  };
}

function sun(c, art, p, { x, y, r, angle }, heat = 0) {
  if (r <= 0 || x < -2 * r || x > env.W + 2 * r) return;
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(r / 30, r / 30);
  c.imageSmoothingEnabled = false;
  c.save();
  c.rotate(angle);
  for (let i = 0; i < 24; i++) {
    c.rotate(PI / 12);
    const h = (i % 2 ? 8 : 15) + Math.round(heat * (i % 2 ? 4 : 9));
    box(c, p.r, -3, -34, 6, 6);
    box(c, p.o, -2, -30 - h * 0.7, 4, Math.ceil(h * 0.7));
    box(c, p.g, -1, -30 - h, 2, h);
    box(c, p.y, 0, -28 - h, 1, h);
    if (!(i % 2)) star(c, 0, -33 - h, 1, p.g);
  }
  c.restore();
  c.drawImage(art.disc(), -30.5, -30.5);
  c.rotate(angle);
  for (let i = 0; i < 12; i++) {
    c.rotate(PI / 6);
    box(c, p.r, -2, -29, 4, 4);
    star(c, 0, -27, 1, p.w);
  }
  c.restore();
}

function horse(c, art, p, { x, y, s, dir, lean, beat }) {
  if (!s || x < -30 * s || x > env.W + 30 * s) return;
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(dir * s, s);
  c.rotate(lean);
  c.imageSmoothingEnabled = false;
  for (const near of [false, true]) {
    if (near) {
      c.save(); c.translate(-9, -1); c.rotate(0.25 * Math.sin(beat)); c.drawImage(art.tail(), -13, -4); c.restore();
      c.drawImage(art.body(), -16, -13);
    }
    for (const front of [false, true]) {
      const phase = beat + (near ? 1.35 : 0) + (front ? 0 : PI + 0.7);
      c.save();
      c.translate(front ? 4 : -9, 1);
      c.rotate(0.86 * Math.cos(phase) + (front ? -0.5 : 0.55));
      box(c, near ? p.y : p.o, -1.5, 0, 3, 5);
      c.translate(0, 4);
      c.rotate((front ? 1 : -1) * (0.55 + 0.65 * Math.sin(phase)));
      box(c, near ? p.g : p.r, -1, 0, 2, 5);
      box(c, p.r, -1, 4, 3, 2);
      box(c, p.g, 0, 5, 2, 1);
      c.restore();
    }
  }
  c.restore();
}

const across = (q, dir) => env.W * (dir > 0 ? q : 1 - q);
// Each horse takes the bend a little later. The leading pair peel away overhead.
function team(t, dir) {
  const h = unit(), pack = [];
  if (t < 600 || t >= 6190) return pack;
  for (let i = 0; i < 4; i++) {
    const time = t + (3 - i) * 405, beat = t / 62 + i * 2;
    const turn = part(time, 3100, 3820), run = part(time, 3820, 6100);
    const q = time < 3100 ? lerp(1.24, 0.21, part(time, 1700, 3100)) :
      0.21 - 0.115 * arc(turn) + run * 0.87;
    const split = smooth(t, 4640 + i * 170, 5610 + i * 190);
    const way = i % 2 ? -1 : 1, facing = split > 0.08 ? way : turn < 0.5 ? -1 : 1;
    const x = across(lerp(q, way > 0 ? 1.24 : -0.24, split), dir);
    const y = h * (0.25 + 0.32 * (1 - Math.cos(turn * PI)) / 2 + i * 0.035 + run * 0.08 - arc(split) * (0.27 + i * 0.05));
    const s = h / 121 * (1 + turn * 0.24 + split * 0.35);
    pack.push({ x, y: y + s * 1.4 * Math.sin(beat), s, beat, dir: dir * facing,
      lean: -0.52 * arc(turn) - 0.57 * Math.sin(2 * PI * split) + 0.07 * Math.cos(beat) });
  }
  return pack;
}

function reins(c, p, a, b, s) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / s);
  for (let i = 0; i < n; i++) {
    const k = i / n;
    box(c, i % 6 ? p.bronze : p.w, lerp(a.x, b.x, k), lerp(a.y, b.y, k) + 6 * s * arc(k), s, s);
  }
}

function sky(c, p, t, dir) {
  const { W, H } = env, s = Math.max(1, Math.round(unit() / 170));
  const day = smooth(t, 100, 1770), dusk = smooth(t, 6670, 8110), a = day * (1 - smooth(t, 8650, END));
  const high = blendHex('#90326A', '#24164F', dusk), low = blendHex(p.o, '#DC4B65', dusk);
  for (let j = 0; j < 20; j++) {
    c.globalAlpha = a * (0.29 - j * 0.006);
    box(c, blendHex(high, low, j / 19), 0, j * H / 20, W, Math.ceil(H / 20));
  }
  c.globalAlpha = a;
  for (let i = 0; i < 55; i++) {
    const x = across(hash(i, 2, 1), dir), y = H * ((hash(i, 2, 2) + 1 - t / 14000) % 1);
    if (i % 5) box(c, p.y, x, y, s, s);
    else star(c, x, y, Math.round(s * (1 + 0.6 * Math.sin(i + t / 200))), p.w);
  }
  c.globalAlpha = 1;
}

function burst(c, p, x, y, k, h) {
  const s = Math.max(1, Math.round(h / 100));
  c.save();
  c.translate(x, y);
  c.globalAlpha = 1 - k * k;
  for (let i = 0; i < 31; i++) {
    c.rotate(-PI / 32);
    const d = h * easeOut(k) * (0.32 + hash(i, 0, 1) * 0.55);
    if (i % 2) {
      box(c, p.o, d * k, -s, d * (1 - k), 2 * s);
      box(c, p.y, d * k, -s, d * (1 - k), s);
    }
    star(c, d + s * 4, 0, s, i % 3 ? p.g : p.w);
  }
  c.restore();
}

function music(c, me, p, t, dir) {
  const s = me.s;
  for (const [i, start] of [380, 8540, 8850].entries()) {
    const k = part(t, start, start + 830);
    if (!k || k === 1) continue;
    const x = me.x + dir * (6 + k * 9 + Math.sin(k * 6 + i)) * s, y = me.y - (12 + k * 17) * s;
    c.globalAlpha = 1 - k ** 3;
    for (const [u, v] of NOTES[i % NOTES.length]) box(c, i === 1 ? p.r : p.bronze, x + u * s, y + v * s, s, s);
    star(c, x + s * 5, y, s, p.g);
    c.globalAlpha = 1;
  }
}

// The wheel touches the ground where each foe stands, even up on a window.
function route(t, dir, list) {
  const h = unit(), turn = part(t, 4120, 5080), dive = part(t, 5080, list[0].at);
  const x = across(t < 4120 ? lerp(1.26, 0.28, part(t, 2290, 4120)) : 0.28 - 0.12 * arc(turn), dir);
  const y = h * (0.34 + 0.24 * smooth(turn, 0, 1));
  let prev = { x, y, r: h * (0.164 + 0.054 * turn), at: 5080 };
  if (!dive) return prev;
  for (const o of list) {
    const k = part(t, prev.at, o.at), r = h * 0.305;
    const end = { x: o.x, y: Math.max(0.28 * h, o.y - r * 0.92), r, at: o.at };
    if (k < 1) return { x: lerp(prev.x, end.x, k), y: lerp(prev.y, end.y, easeOut(k)) - 0.025 * h * arc(k), r: lerp(prev.r, r, k) };
    prev = end;
  }
  const away = part(t, prev.at, 8200);
  return { x: lerp(prev.x, across(1.13, dir), easeOut(away)), y: lerp(prev.y, floorY() + h * 0.2, away ** 2), r: h * lerp(0.305, 0.14, away) };
}

function ride(me, scene, home) {
  const { t, dir, wheel } = scene, s = me.s, p = me.pose;
  const up = smooth(t, 2840, 3860), down = smooth(t, 6640, 8120), aboard = up - down;
  const side = t > 1160 && t < 8110;
  setShape(me, side ? 'side' : 'normal', side ? 'side' : 'front', t < 4540 ? -dir : dir);
  p.grip = t < 8400 ? 'none' : null;
  p.armR = t < 910 ? 2.7 : t < 2580 ? 'side' : t < 3730 ? 'up' : t < 6500 ? 1.7 : t < 8100 ? 'up' : 1.3 + 0.6 * Math.sin(t / 51);
  p.armL = t > 3250 && t < 4600 || down > 0 && down < 1 ? 'up' : 'side';
  p.eyes = t < 970 || t > 8440 || t > 3740 && t < 4170 ? 'closed' : aboard < 1 ? 'up' : 'center';
  me.rot = dir * (0.4 * arc(up) - 0.3 * arc(down) - 0.15 * arc(aboard) + 0.18 * arc(part(t, 5000, HIT)));
  if (t < 2840 || t > 8150) return;
  const base = (me.anchor && spotPoint(me, me.anchor)) || home;
  me.moving = aboard > 0;
  const seat = scene.seat ?? wheel;
  me.x = lerp(base.x, seat.x, aboard);
  me.y = base.y;
  me.jump = (base.y - Math.max(17 * s, seat.y - seat.r * 0.95)) * aboard + arc(down) * 9 * s;
  if (t >= 6640) scene.seat = seat;
}

function shades(c, o, now, t) {
  const { foe, picture, at } = o, k = part(t, at + 350, at + 2150);
  if (!picture || !o.here() || !k || k === 1) return;
  const who = foe.alpha < 0.5 ? picture : foe;
  c.save();
  if (who === picture) {
    picture.alpha = 1 - smooth(k, 0.79, 1);
    drawCompanion(picture, now);
  }
  const s = who.s, x = who.x, y = who.y - who.jump - s * (who.shape.leg + who.shape.bh * 0.6 + 8 * (1 - easeOut(part(k, 0, 0.25))));
  box(c, '#271630', x - 6 * s, y - s, s * 12, s);
  for (const i of [-1, 1]) {
    const l = x + s * (i * 3 - 2);
    box(c, '#271630', l, y, 4 * s, 2 * s);
    box(c, '#271630', l + s, y + 2 * s, 2 * s, s);
    box(c, '#FFECC0', l + s, y, s, s);
  }
  if (k > 0.5 && k < 0.8) star(c, x + 5 * s, y, s, '#FFFFFF');
  c.restore();
}

function parade(me, dir, list) {
  const p = palette(me), art = pictures(p);
  const scene = { owner: me, kind: 'sunwheel', dir, t: 0, art, p, list,
    draw() {
      const { t, wheel } = scene, { ctx: c, W } = env;
      if (!wheel) return;
      c.save(); c.beginPath(); c.rect(0, 0, W, floorY()); c.clip();
      sky(c, p, t, dir);
      const pack = team(t, dir);
      const q = t < 2840 ? wheel : handPoint(me, 'R');
      const s = Math.max(1, Math.round(unit() / 175));
      for (const [i, h] of pack.entries()) {
        if (t > 2150 && t < 4580 + i * 165) reins(c, p, q, h, s);
        for (let j = 0; j < 11; j++) {
          const k = (j / 11 + t / 580) % 1;
          box(c, j % 3 ? p.g : p.r, h.x - h.dir * (8 + 30 * k) * h.s, h.y + (7 + 4 * Math.sin(j * 9 + k * 5)) * h.s, s, s);
        }
      }
      for (const h of pack) horse(c, art, p, h);
      if (t < 5950) sun(c, art, p, wheel);
      c.restore();
    },
    drawFront(now) {
      const { t, wheel } = scene, { ctx: c, W } = env;
      c.save(); c.beginPath(); c.rect(0, 0, W, floorY()); c.clip();
      for (const o of list) shades(c, o, now, t);
      if (t >= 5950) sun(c, art, p, wheel, arc(part(t, HIT - 100, HIT + 550)));
      for (const o of list) {
        const k = part(t, o.at, o.at + 740);
        if (o.picture && o.here() && k > 0 && k < 1) burst(c, p, o.x, o.y, k, unit() * (list.length === 1 ? 1 : 0.56));
      }
      music(c, me, p, t, dir);
      c.restore();
    } };
  return scene;
}

function saved(me) {
  const { x, y, jump, moving, rot, view, face, target, nextMorph } = me;
  const shape = { ...me.shape }, pose = { ...me.pose };
  return () => {
    Object.assign(me, { x, y, jump, moving, rot, view, face, target, nextMorph, shape });
    Object.assign(me.pose, pose);
  };
}

async function ultra(g, targets, strike) {
  const me = g.me, home = { x: me.x, y: me.y }, restore = saved(me);
  const dir = (targets[0]?.x ?? env.W) >= env.W / 2 ? 1 : -1;
  const list = targets.map(foe => {
    const { gen, x, y } = foe;
    return { foe, x, y, here: () => cast.includes(foe) && foe.gen === gen && !foe.held };
  }).sort((a, b) => dir * (a.x - b.x));
  if (!list.length) return;
  list.forEach((o, i) => { o.at = HIT + (i / Math.max(1, list.length - 1) - (list.length > 1 ? 0.36 : 0)) * 1370; });
  const scene = parade(me, dir, list);
  props.add(scene);
  try {
    await animate(END, g, k => {
      const t = scene.t = k * END;
      for (const o of list) if (!o.done && o.here()) {
        o.x = o.foe.x; o.y = o.foe.y - o.foe.jump;
      }
      const last = scene.wheel, wheel = scene.wheel = route(t, dir, list);
      wheel.angle = last ? last.angle + (wheel.x - last.x) / wheel.r : 0;
      ride(me, scene, home);
      for (const o of list) if (!o.done && t >= o.at) {
        const { foe } = o;
        o.done = true;
        const picture = { ...foe, pose: { ...foe.pose, eyes: 'closed' }, hit: null, shape: { ...foe.shape }, rot: 0, jump: 0, tint: () => '#522337' };
        if (strike(foe) && o.here()) o.picture = picture;
      }
    });
  } finally {
    props.delete(scene);
    scene.art.release();
    restore();
  }
}

export default { label: 'Sun wheel', ultra };
