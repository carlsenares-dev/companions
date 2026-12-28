// Apollo whistles the sun down. The rim turns around a face that stays perfectly still.
// Whoever it is for may get away while it is almost there (miss.js): then it rolls over the bare ground and out, and evening falls at once.
import { env, animate, clamp, easeOut, easeInOut, lerp, hash } from '../core.js';
import { setShape, spotPoint, handPoint, drawCompanion, putAt, rigOf, hoverBob, sunkBy } from '../companion.js';
import { floorY } from '../world.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import { keeps } from '../lost.js';
import { blendHex } from '../color.js';
import { sunOf } from './sunlight.js';
import { emptyPlace, animateUntil, lastSeen } from './miss.js';

const PI = Math.PI, HIT = 6350, SET = 8400, END = 9730;
const ROLLS = 5080, MISSED = 1160, OUT = 0.62;    // ms: from when on it rolls at them; how long the rest takes once its foe has got away, and the sun's part of that
const UP = 360;                                   // ms: so long it takes to get up there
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
  '...........rrr.....rroo..wwyy',
  '.............rrorrrroyyyywwwyy',
  '........r.....royygyggwwwwwwwwy',
  '.........roooooroyyygwyywwbbwywy',
  '...........royyyogyywwwwywbbwwwyy',
  '.........rrrrogggroowwwwoywwwwwoyy',
  '......rrooooyyorooywwwwwoyyyyoyyoby',
  '..........orryrrywwwwwwyyoor..oyyy',
  '........rrroorywwwwwwwwyyo',
  '......wwwwwwwwwwwwwwwwryyo',
  '....wwwyyyywwwwwwwwwwrwwyo',
  '...wwwywwwwwwwwwwwwwrwwyyo',
  '...wwywwwwwwwwwwwwrrgyyyo',
  '...wywwwwwwwwwwyyygwgyyo',
  '...yywwwwggggggggggggorr',
  '....yggggoooooooorgggo',
  '.....oggo........oggo',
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
    const lit = Math.hypot(x + 3, y + 6) + (x + y & 1);
    return lit < 17 ? p.hot : lit < 26 ? p.y : p.g;
  }
  return {
    disc: () => paint('disc', 61, 61, face),
    body: () => paint('body', 35, 18, (x, y) => p[COAT[y][x]]),
    tail: () => paint('tail', 14, 7, (x, y) => p[TAIL[y][x]]),
    release() { forget(); clear(); },
  };
}

function sun(c, art, p, { x, y, r, angle }, heat = 0, rider = false, bottom = false) {
  if (r <= 0 || x < -2 * r || x > env.W + 2 * r) return;
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(r / 30, r / 30);
  c.imageSmoothingEnabled = false;
  c.save();
  c.rotate(angle);
  for (let i = 1; i <= 16; i++) {
    c.rotate(PI / 8);
    // The rays fold down as they pass under his sandals.
    const up = Math.cos(angle + i * PI / 8);
    if (bottom && up > 0) continue;
    const open = rider ? part(up, 0.99, 0.87) : 1;
    const h = Math.round(((i % 2 ? 8 : 15) + heat * (i % 2 ? 6 : 12)) * open);
    if (h < 2) continue;
    box(c, p.r, -5, -33, 10, 5);
    for (let j = 0; j < 4; j++) {
      const n = Math.round((j + 1) * h / 4);
      box(c, j < 2 ? p.o : p.g, j - 4, -30 - n, 8 - j * 2, n);
      box(c, j < 2 ? p.g : p.y, j - 4, -30 - n, 4 - j, n);
    }
    if (!(i % 2)) star(c, 0, -33 - h, 1, p.g);
  }
  c.restore();
  c.drawImage(art.disc(), -30.5, -30.5);
  c.rotate(angle);
  for (let i = 0; i < 12; i++) {
    c.rotate(PI / 6);
    if (bottom && Math.cos(angle + (i + 1) * PI / 6) > 0) continue;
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
    const split = smooth(t, 4350 + i * 170, 5540 + i * 190);
    const way = i % 2 ? -1 : 1, facing = split > 0.08 ? way : turn < 0.5 ? -1 : 1;
    const x = across(lerp(q, way > 0 ? 1.24 : -0.24, split), dir);
    const vault = i === 0 ? 0.115 * arc(smooth(t, 2520, 3510)) : 0;
    const y = h * (0.22 + 0.36 * (1 - Math.cos(turn * PI)) / 2 + i * 0.033 - vault +
      turn * (i % 2 ? -0.13 : 0.115) - arc(split) * (0.26 + i * 0.045 + (i % 2 ? 0.067 : 0)));
    const s = h / 121 * (1 + turn * 0.13 + split * 0.44);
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
  const high = blendHex('#53236F', '#191751', dusk), low = blendHex(p.o, '#E34460', dusk);
  for (let j = 0; j < 32; j++) {
    const y = Math.round(j * H / 32);
    c.globalAlpha = a * (0.32 - j * 0.004);
    box(c, blendHex(high, low, j / 31), 0, y, W, Math.round((j + 1) * H / 32) - y);
  }
  // First light travels in from the edge the team will enter by.
  const dawn = arc(part(t, 0, 2650));
  let edge = 0;
  for (let i = 1; i <= 9 && dawn > 0; i++) {
    const w = Math.round(W * dawn * i / 20);
    c.globalAlpha = 0.022 * dawn * (10 - i);
    box(c, p.g, dir > 0 ? W - w : edge, 0, w - edge, H);
    edge = w;
  }
  c.globalAlpha = a;
  for (let i = 0; i < 55; i++) {
    const x = across(hash(i, 2, 1), dir), y = H * ((hash(i, 2, 2) + 1 - t / 14000) % 1);
    if (i % 5) box(c, p.y, x, y, s, s);
    else star(c, x, y, Math.round(s * (1 + 0.6 * Math.sin(i + t / 200))), p.w);
  }
  c.globalAlpha = 1;
}

function burst(c, p, x, y, k, h, rays = 32) {
  const s = Math.max(1, Math.round(h / 100));
  c.save();
  c.translate(x, y);
  c.globalAlpha = 1 - k * k;
  for (let i = 0; i < rays - 1; i++) {
    c.rotate(-PI / rays);
    const d = h * easeOut(k) * (0.56 + hash(i, 0, 1) * 0.62);
    if (i % 2) {
      box(c, p.o, d * k, -s, d * (1 - k), 2 * s);
      box(c, p.y, d * k, -s, d * (1 - k), s);
    }
    star(c, d + s * 4, 0, i % 4 ? s : 2 * s, i % 3 ? p.g : p.w);
  }
  c.restore();
}

function music(c, me, p, t, dir, nobody) {
  const s = me.s;
  for (const [i, start] of [380, 8540, 8850].entries()) {
    const k = part(t, start, start + 830);
    if (!k || k === 1 || i && nobody) continue;
    const x = me.x + dir * (6 + k * 9 + Math.sin(k * 6 + i)) * s, y = me.y - (12 + k * 17) * s;
    c.globalAlpha = 1 - k ** 3;
    for (const [u, v] of NOTES[i % NOTES.length]) box(c, i === 1 ? p.r : p.bronze, x + u * s, y + v * s, s, s);
    star(c, x + s * 5, y, s, p.g);
    c.globalAlpha = 1;
  }
}

// The wheel touches the ground where each foe stands, even up on a window.
function route(t, dir, list) {
  const h = unit(), turn = part(t, 4120, 5080);
  const x = across(t < 4120 ? lerp(1.26, 0.28, part(t, 2290, 4120)) : 0.28 - 0.12 * arc(turn), dir);
  const y = h * (0.34 + 0.24 * smooth(turn, 0, 1));
  let prev = { x, y, r: h * (0.164 + 0.054 * turn), at: ROLLS };
  if (t <= prev.at) return prev;
  for (const o of list) {
    const k = part(t, prev.at, o.at), r = h * 0.305;
    const end = { x: o.x, y: Math.max(r, o.y - r * 0.92), r, at: o.at };
    if (k < 1) return { x: lerp(prev.x, end.x, k), y: lerp(prev.y, end.y, easeOut(k)) - 0.025 * h * arc(k), r: lerp(prev.r, r, k) };
    prev = end;
  }
  const away = part(t, prev.at, SET), set = smooth(away, 0.44, 1);
  const r = h * lerp(0.305, 0.155, easeOut(away));
  return { x: lerp(prev.x, across(1.015, dir), easeOut(away)),
    y: lerp(prev.y, floorY() - r, easeOut(away)) + set * r * 2.8, r };
}

function ride(me, scene, home) {
  const { t, dir, wheel } = scene, s = me.s, p = me.pose;
  // Spring clear on first contact if the wheel has to bound between ledges.
  const off = scene.leap ? scene.list[0].at : 6640;
  const up = smooth(t, 2840, 3860), down = smooth(t, off, 8120), aboard = up - down;
  const side = t > 1160 && t < 8110;
  setShape(me, side ? 'side' : 'normal', side ? 'side' : 'front', t < 4540 ? -dir : dir);
  p.grip = t < 8400 ? 'none' : null;
  const brush = part(t, 8070, 8470);
  p.armR = t < 910 ? 2.7 : t < 2580 ? 'side' : t < 3730 ? 'up' : t < 6500 ? 1.7 :
    t < 8070 ? 'up' : brush < 1 ? 2.7 - brush * 1.4 : 1.3 + 0.6 * Math.sin(t / 51);
  p.armL = t > 3250 && t < 4600 || down > 0 && down < 1 ? 'up' : 'side';
  p.eyes = t < 970 || t > 8440 || t > 3740 && t < 4170 ? 'closed' : aboard < 1 ? 'up' : 'center';
  me.rot = dir * (0.4 * arc(up) - 0.3 * arc(down) - 0.15 * arc(aboard) + 0.18 * arc(part(t, 5000, HIT)));
  if (t < 2840 || t > 8150) return;
  const base = (me.anchor && spotPoint(me, me.anchor)) || home;
  me.moving = aboard > 0;
  const seat = scene.seat ?? wheel;
  me.x = lerp(base.x, seat.x, aboard);
  me.y = base.y;
  const rise = Math.min(20 * s, seat.r * 0.83) * arc(up);
  const lift = scene.leap ? unit() * 0.21 : 9 * s;
  me.jump = Math.min(Math.max(0, base.y - 17 * s), (base.y - Math.max(17 * s, seat.y - seat.r)) * aboard + arc(down) * lift + rise);
  if (t >= off) scene.seat = seat;
}

function shades(c, o, now, t) {
  const { foe, picture, at } = o, k = part(t, at + 350, at + 2150);
  if (!picture || !k || k === 1) return;
  const seen = o.seen();
  if (!seen.here) return;
  const who = seen.alpha < 0.5 ? picture : foe, fade = 1 - smooth(k, 0.79, 1);
  c.save();
  if (who === picture) {
    picture.alpha = fade;
    drawCompanion(picture, now);
  }
  // Turn about the same point as the head, even in the middle of a somersault.
  const body = who === picture ? picture : seen;
  const feet = body.y - body.jump + who.bob + hoverBob(who, now) + sunkBy(who);
  const { x, y: base, pivot } = putAt(who, who.rig ?? rigOf(who, now), body.x, feet);
  if (Math.abs(who.rot) >= 0.001) {
    c.translate(x, pivot); c.rotate(who.rot); c.translate(-x, -pivot);
  }
  c.globalAlpha = fade;
  const s = body.s, y = base - s * (body.shape.leg + body.shape.bh * 0.6 + 8 * (1 - easeOut(part(k, 0, 0.25))));
  box(c, '#F6A42F', x - 6 * s, y - 2 * s, s * 12, s);
  box(c, '#171334', x - 6 * s, y - s, s * 12, s);
  for (const i of [-1, 1]) {
    const l = x + s * (i * 3 - 2);
    box(c, '#171334', l, y, 4 * s, 2 * s);
    box(c, '#171334', l + s, y + 2 * s, 2 * s, s);
    box(c, '#A6F4FF', l + s, y, s, s);
    box(c, '#5C6CC8', l + 2 * s, y + s, s, s);
  }
  if (k > 0.5 && k < 0.8) star(c, x + 5 * s, y, s, '#FFFFFF');
  c.restore();
}

function mantle(c, me, p, t, dir) {
  const s = me.s, x = me.x, y = me.y - me.jump;
  const length = Math.round(19 * smooth(t, 3070, 3810) * (1 - smooth(t, 6920, 7860)));
  const wind = 2 * smooth(t, 4260, 4790) - 1;
  for (let i = 0; i < length; i++) {
    const wave = Math.sin(i / 3 - t / 90) * i * 0.1;
    const left = x - dir * Math.round(i * wind) * s, top = y - Math.round(7 + wave - i * 0.11) * s;
    const n = 5 - Math.floor(i / 5);
    box(c, p.r, left, top, s, n * s);
    box(c, p.g, left, top, s, s);
  }
}

function parade(me, dir, list) {
  const p = palette(me), art = pictures(p);
  const rays = list.length > 3 ? 16 : 32;
  const scene = { owner: me, kind: 'sunwheel', dir, t: 0, art, p, list,
    draw() {
      const { t, wheel } = scene, { ctx: c, W } = env;
      if (!wheel) return;
      c.save(); c.beginPath(); c.rect(0, 0, W, floorY()); c.clip();
      sky(c, p, t, dir);
      const pack = team(t, dir);
      const hand = handPoint(me, 'R'), catchUp = smooth(t, 2220, 2900);
      const q = { x: lerp(wheel.x, hand.x, catchUp), y: lerp(wheel.y, hand.y, catchUp) };
      const s = Math.max(1, Math.round(unit() / 175));
      if (t > 2220 && t < 3120) {
        const glint = Math.ceil(2 * s * arc(part(t, 2220, 3120)));
        star(c, q.x, q.y, glint, p.g);
        star(c, q.x, q.y, Math.ceil(glint / 2), p.w);
      }
      for (const [i, h] of pack.entries()) {
        if (t > 2150 && t < 4450 + i * 165) reins(c, p, i < 3 ? pack[i + 1] : q, h, s);
        for (let j = 0; j < 11; j++) {
          const k = (j / 11 + t / 580) % 1;
          box(c, j % 3 ? p.g : p.r, h.x - h.dir * (8 + 30 * k) * h.s, h.y + (7 + 4 * Math.sin(j * 9 + k * 5)) * h.s, s, s);
        }
      }
      for (const h of pack) horse(c, art, p, h);
      for (const o of list) {
        const k = part(t, o.at, o.at + 810);
        if (o.picture && k > 0 && k < 1) burst(c, p, o.x, o.y, k, unit() * (list.length === 1 ? 1.55 : 0.96), rays);
      }
      scene.heat = list.reduce((heat, o) => Math.max(heat, arc(part(t, o.at - 90, o.at + 510))), 0);
      scene.crossing = list.length && t >= list[0].at - 115 && t < list.at(-1).at + 360;
      if (scene.crossing) {
        c.save(); c.beginPath(); c.rect(0, 0, W, Math.round(wheel.y + 0.6 * wheel.r)); c.clip();
      }
      sun(c, art, p, wheel, scene.heat, list.length && t > 3520 && t < 6830);
      if (scene.crossing) c.restore();
      if (list.length) mantle(c, me, p, t, dir);
      c.restore();
    },
    drawFront(now) {
      const { t, wheel } = scene, { ctx: c, W } = env;
      c.save(); c.beginPath(); c.rect(0, 0, W, floorY()); c.clip();
      for (const o of list) shades(c, o, now, t);
      // Only the bottom of the rim rolls in front. Keep the driver's silhouette clear.
      if (scene.crossing) {
        c.save(); c.beginPath(); c.rect(0, Math.round(wheel.y + 0.6 * wheel.r), W, floorY()); c.clip();
        sun(c, art, p, wheel, scene.heat, false, true);
        c.restore();
      }
      for (const o of list) {
        const k = part(t, o.at, o.at + 740);
        if (o.picture && k > 0 && k < 1) burst(c, p, o.x, o.y, k, unit() * 0.39, rays);
      }
      const k = part(t, 8170, 8750);
      if (k > 0 && k < 1) star(c, me.x + dir * (4 + 8 * k) * me.s, me.y - (8 + 6 * arc(k)) * me.s, Math.ceil(me.s * (1 - k)), p.o);
      music(c, me, p, t, dir, !list.some(o => o.picture));
      c.restore();
    } };
  return scene;
}

function saved(me) {
  const { jump, moving, rot, view, face, target, nextMorph, anchor } = me;
  const shape = { ...me.shape }, pose = { ...me.pose };
  return (inFlight = false) => {
    // (On another place by now, that one is his: the host has put him there.)
    const same = anchor && anchor === me.anchor, home = same && spotPoint(me, anchor);
    Object.assign(me, { rot, view, face, target, nextMorph, shape });
    Object.assign(me.pose, pose);
    if (!inFlight) Object.assign(me, { jump, moving }, home);
    // On removal the group can already have released him. Leave the fall to the duel or the new run.
    else if (same && !me.fall && !me.held) {
      Object.assign(me, { y: me.y - me.jump, jump: 0, anchor: null });
    }
  };
}

// Which way it rolls at the end, 1 to the right: toward the nearer edge.
const rolls = foe => (foe?.x ?? env.W) >= env.W / 2 ? 1 : -1;
// How long before it is right over whoever is alone there (ms) it's so near that one has to leap off, to be up there before its rim is under one's feet.
function nears(foe) {
  const gap = Math.abs(foe.x - across(0.28, rolls(foe)));
  // In awe it can back nine pixels towards the wheel. Rise during the turn if
  // the rim is already that close, or comes that close while one rises. On a ledge allow for the growing disc at head height.
  const radius = (foe.y < floorY() ? 0.305 : 0.285) * unit();
  if (gap <= radius + 9 * env.S + foe.shape.bw * foe.s / 2) return HIT - ROLLS + UP;
  return clamp((1.6 * 0.305 * unit() + 14 * env.S) / gap * (HIT - ROLLS), UP, HIT - ROLLS);
}

async function ultra(g, targets, strike, slips = () => null) {
  const me = g.me, home = { x: me.x, y: me.y }, restore = saved(me);
  const dir = rolls(targets[0]);
  const list = targets.map(foe => ({ foe, x: foe.x, y: foe.y, seen: lastSeen(foe) })).sort((a, b) => dir * (a.x - b.x));
  if (!list.length) return;
  list.forEach((o, i) => { o.at = HIT + (i / Math.max(1, list.length - 1) - (list.length > 1 ? 0.36 : 0)) * 1370; });
  const scene = parade(me, dir, list);
  scene.leap = list.some(o => Math.abs(o.y - list[0].y) > me.s * 6);
  props.add(scene);
  try {
    const [only] = list;
    let asked = list.length > 1;                    // (it asks where it is for one alone)
    const last = nears(only.foe) + 130;
    // It got away, or somebody saved it: then he has nothing to be glad about, and it is over soon.
    const nobody = () => list.length === 1 && only.done && !only.picture;
    const step = t => {
      scene.t = t;
      for (const o of list) if (!o.done && !o.empty) {
        const { x, y, jump } = o.seen();
        o.x = x; o.y = y - jump;
      }
      // Even at a slow frame rate show the contact before rolling on to the next ledge.
      const contact = list.find(o => !o.done && t >= o.at);
      const last = scene.wheel, wheel = scene.wheel = route(contact?.at ?? t, dir, list);
      // Leave headroom for the rider in a shallow view, right up to the dive.
      if (t < 5080) wheel.y = lerp(Math.max(wheel.y, 17 * me.s + wheel.r), wheel.y, smooth(t, 4200, 5080));
      wheel.angle = last ? last.angle + (wheel.x - last.x) / wheel.r : 0;
      ride(me, scene, home);
      for (const o of list) if (!o.done && t >= o.at) {
        const { foe } = o;
        o.done = true;
        if (o.empty) continue;
        if (strike(foe) && o.seen().here) {
          o.picture = { ...foe, pose: { ...foe.pose, eyes: 'closed' }, hit: null, shape: { ...foe.shape }, rot: 0, jump: 0, tint: () => '#994230' };
        }
      }
    };
    await animateUntil(END, g, k => {
      const t = k * END;
      if (!asked && t >= HIT - last) {
        asked = true;
        const place = emptyPlace(slips, only.foe, last);
        if (place) Object.assign(only, { x: place.x, y: place.y, empty: true });
      }
      step(t);
      return nobody();
    });
    if (nobody()) await animate(MISSED, g, k => {
      step(k < OUT ? lerp(HIT, SET, k / OUT) : lerp(SET, END, (k - OUT) / (1 - OUT)));
      if (scene.t > 8070) Object.assign(me.pose, { armR: 'side', eyes: 'wide' });
    });
  } finally {
    props.delete(scene);
    scene.art.release();
    restore(g.duel && scene.t > 2840 && scene.t < 8120);
  }
}

// It fills the whole height there, he rides on top of it, and it rolls on to the side it has been rolling to. So the way out is over both of them.
// (Straight up one stays there until it has rolled away from under one.)
function clear(me, foe) {
  // (On a tall screen it rides so high that it comes down from above, on the floor too.)
  const h = unit(), ledge = foe.y < floorY() || h < 0.9 * floorY();
  // From a ledge go straight up, clear of the wheel both as it turns and as it arrives.
  // A leap towards it could meet it on the way up. It leaves on the other side.
  const rim = Math.min(foe.y, 1.92 * 0.305 * h);
  const over = (ledge ? Math.max(rim, foe.y - 0.30 * h) : rim) + (me.shape.bh + me.shape.leg + 8) * me.s;
  const early = nears(foe) - UP;
  const up = { side: 0, over, early, after: 300 };
  return ledge ? [up] : [{ side: -rolls(foe), over, early }, up];
}

export default { label: 'Sun wheel', ultra, clear };
