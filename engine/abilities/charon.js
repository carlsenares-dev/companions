// Charon, the ferryman of the dead, and the River Styx (Hades's summons). A rift tears open in the
// sky beyond the pest and the Styx pours out of it in a long arc down to the ground, dark water
// full of glints and mist. Charon's boat comes gliding down it, its lantern burning, the hooded
// ferryman poling it along, and scoops the pest up as it reaches the bottom. A coin for the
// ferryman (a gold obol spins up into his bony hand), and back up the river the boat goes, into
// the rift; the river drains away after it and the rift closes. In a duel he takes the coin, and on the way
// up his passenger, who isn't dead, goes over board.
//
// The river, the boat and the rift are for other moves too (Hades's ride on the Styx: styx.js).
// They glow with the companion's fire (fire.js); the Styx itself is always the Styx.

import { env, wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { groundOf, pinned } from './weapons.js';
import { fireOf, flame } from './fire.js';
import { grab, has, homeOf, put, sizeOf, throwOut } from './caught.js';

// The Styx: deep, dark, light, glint and foam, and the mist off it.
export const STYX = ['#0B1A1F', '#12303A', '#1D4B57', '#5FA7A6', '#C6EDE8'];
const MIST = ['#C6D6D8', '#9FB4B8', '#E4EEEE'];

// ---------- the river ----------
// A point of a cubic Bezier curve [a, b, c, d] at t, and its direction there (a unit vector).
export function curveAt([a, b, c, d], t) {
  const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  const x = k[0] * a.x + k[1] * b.x + k[2] * c.x + k[3] * d.x, y = k[0] * a.y + k[1] * b.y + k[2] * c.y + k[3] * d.y;
  const dx = 3 * u * u * (b.x - a.x) + 6 * u * t * (c.x - b.x) + 3 * t * t * (d.x - c.x);
  const dy = 3 * u * u * (b.y - a.y) + 6 * u * t * (c.y - b.y) + 3 * t * t * (d.y - c.y), len = Math.hypot(dx, dy) || 1;
  return { x, y, dx: dx / len, dy: dy / len };
}

// The river as a prop along curve() (read live: its ends can move), drawn behind everyone: water
// `wide` of its pixels thick, from `from` to `to` (0..1 along the curve: set them to make it pour
// out or drain away), flowing toward its end, with glints running along it and mist rising off it.
export function riverProp(owner, s, curve, { wide = 4 } = {}) {
  const river = { kind: 'styx', owner, alpha: 1, from: 0, to: 0, curve };
  river.draw = now => {
    if (river.to - river.from <= 0.001) return;
    const cv = river.curve(), steps = Math.max(8, Math.round(curveLength(cv) / (s * 0.5)));
    const ox = cv[0].x, oy = cv[0].y, cells = new Map();
    for (let i = Math.floor(river.from * steps); i <= Math.ceil(river.to * steps); i++) {
      const t = clamp(i / steps, river.from, river.to), q = curveAt(cv, t), nx = -q.dy, ny = q.dx;
      for (let j = 0; j < wide; j++) {
        const off = j - wide / 2 + 0.5, x = q.x + nx * off * s, y = q.y + ny * off * s;
        const key = `${Math.round((x - ox) / s)},${Math.round((y - oy) / s)}`;
        // Its top is lighter, its bottom deep; glints run along it.
        const flow = (i * 0.9 - now / 45 + j * 3) % 17;
        let col = STYX[j === 0 ? 2 : j === wide - 1 ? 0 : 1];
        if (j <= 1 && Math.abs(flow) < 1) col = STYX[3 + (j === 0 ? 1 : 0)];
        cells.set(key, col);
      }
    }
    const ctx = env.ctx;
    for (const [key, col] of cells) {
      const [c, r] = key.split(',').map(Number);
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(ox + c * s - s / 2), Math.round(oy + r * s - s / 2), s, s);
    }
    if (Math.random() < 0.5) {                                   // mist off it
      const q = curveAt(cv, rand(river.from, river.to));
      fx.emit({ kind: 'square', x: q.x + rand(-2, 2) * s, y: q.y - 2 * s, vx: rand(-2, 2) * s, vy: -rand(2, 6) * s, life: rand(500, 900), size: rand(0.5, 1),
        color: pick(MIST), shrink: true, fade: 0.45 });
    }
  };
  props.add(river);
  return river;
}
export const curveLength = cv => { let len = 0, last = curveAt(cv, 0); for (let i = 1; i <= 16; i++) { const q = curveAt(cv, i / 16); len += Math.hypot(q.x - last.x, q.y - last.y); last = q; } return len; };

// A splash of the Styx at (x, y).
export function splash(s, x, y, n = 12) {
  fx.burst(x, y, s, [STYX[3], STYX[4], STYX[2], '#FFFFFF'], n, 12, 40, 480);
}

// ---------- the rift ----------
// A tear in the air at (x, y): a dark slit with its fire at the ragged edges, `open` 0..1.
export function riftProp(me, x, y) {
  const fire = fireOf(me), s = me.s;
  const rift = { kind: 'rift', owner: me, alpha: 1, x, y, open: 0 };
  rift.draw = now => {
    const k = rift.open;
    if (k <= 0.02) return;
    const h = Math.round(7 * Math.min(1, k * 1.5)), px = [];
    for (let r = -h; r <= h; r++) {
      const w = Math.round(3 * k * Math.sqrt(1 - (r / (h + 1)) ** 2) + Math.sin(r * 2.1 + now / 90) * 0.4);
      for (let c = -w; c <= w; c++) px.push([c, r, Math.abs(c) >= w ? flame(fire, c, r, now, 1.3) : Math.abs(c) === w - 1 ? '#2A1F3A' : '#07050C']);
    }
    blit(px, rift.x - s / 2, rift.y - s / 2, s, now, null);
    if (Math.random() < 0.4 * k) fx.emit({ kind: 'square', x: rift.x + rand(-3, 3) * s, y: rift.y + rand(-h, h) * s, vx: rand(-4, 4) * s, vy: rand(-4, 4) * s,
      life: rand(250, 450), size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), shrink: true, fade: 0.9 });
  };
  props.add(rift);
  return rift;
}

// ---------- Charon and his boat ----------
// Facing right, (0, 0) the middle of its keel: the boat (W, w, d: its wood; p: pegs), its lantern
// on a post at the prow (K, k: iron; the flame burns with the fire), and Charon at the stern: a
// tall hooded figure (H, h) with a skull for a face (S, s) and burning eyes (E).
const BOAT = [
  'Wd......................dW',
  'wWd....................dWw',
  '.wW....................Ww.',
  '..WWWWWWWWWWWWWWWWWWWWWW..',
  '..wwpwwwwpwwwwpwwwwpwwww..',
  '...wwwwwwwwwwwwwwwwwwww...',
  '.....dddddddddddddddd.....',
];
const POST = ['kK', '.K', '.K', '.K', '.K', '.k'];
const LANTERN = ['KK', 'EE', 'KK'];
const CHARON = [
  '..HHH..',
  '.HHHHH.',
  'HHhSSH.',
  'HhSSES.',
  'HhSsSs.',
  '.HhSs..',
  '.HHHH..',
  'HHHHHSS',
  'HHHHHs.',
  '.HHHH..',
  '.HHhH..',
  '.HhHH..',
  '.HHHH..',
];
const WOOD = { W: '#5C4430', w: '#3A2A20', d: '#22170F', p: '#7A6048', K: '#18151C', k: '#3E3A44', H: '#2B2730', h: '#45404C', S: '#E4E0D2', s: '#A8A496' };
const BOAT_TOP = -7, BOAT_LEFT = -13;      // the boat's top-left from the middle of its keel
const STERN = [3, -13];                    // Charon's top-left, in the boat's pixels from its top-left
export const HOLD = [15, 3];               // where a passenger rides (its feet), in the boat's pixels from its top-left

// The boat's pixels around the middle of its keel, Charon poling (pole: his pole's angle, its
// pixels from straight down, forward), as [c, r, color].
function boatPx(fire, now, pole = 0.6) {
  const px = [], add = (art, c0, r0, colorOf) => art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') px.push([c0 + c, r0 + r, colorOf(ch, c, r)]); }));
  const L = BOAT_LEFT, T = BOAT_TOP;
  // His pole, from his hands down past the stern into the water.
  const hand = [L + STERN[0] + 6, T + STERN[1] + 7];
  for (let k = 0; k < 16; k++) px.push([Math.round(hand[0] - Math.sin(pole) * k), Math.round(hand[1] + Math.cos(pole) * k), k % 5 === 4 ? '#3A2A20' : '#6E5A44']);
  add(CHARON, L + STERN[0], T + STERN[1], ch => (ch === 'E' ? fire[Math.floor(now / 150) % 2] : WOOD[ch]));
  add(POST, L + 23, T - 5, ch => WOOD[ch]);
  add(LANTERN, L + 24, T - 4, (ch, c, r) => (ch === 'E' ? flame(fire, c, r, now, 0.6) : WOOD[ch]));
  add(BOAT, L, T, ch => WOOD[ch]);
  return px;
}

// The boat as a prop (in front of everyone) at (x, y), the middle of its keel, facing `dir`,
// tilted `angle`; Charon poles it (`poling`: his pole swings), and its lantern throws sparks.
export function boatProp(me, x, y, dir) {
  const fire = fireOf(me), s = me.s;
  const boat = { kind: 'charon', owner: me, alpha: 0, x, y, dir, angle: 0, poling: true };
  boat.drawFront = now => {
    const pole = boat.poling ? 0.55 + Math.sin(now / 260) * 0.35 : 0.4;
    const px = boatPx(fire, now, pole).map(([c, r, col]) => [dir < 0 ? -c - 1 : c, r, col]);
    const ctx = env.ctx;
    ctx.save();
    ctx.translate(Math.round(boat.x), Math.round(boat.y)); ctx.rotate(boat.angle);
    blit(px, -s / 2, -s, s, now, null);
    ctx.restore();
    if (Math.random() < 0.3) {
      const q = boat.at(BOAT_LEFT + 24.5, BOAT_TOP - 3);
      fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(-2, 2) * s, vy: -rand(4, 9) * s, life: rand(250, 400), size: rand(0.3, 0.5), color: pick(fire.slice(0, 2)), shrink: true, fade: 0.9 });
    }
  };
  // Where one of its pixels (from the middle of its keel, as if it faced right) is on screen.
  boat.at = (c, r) => {
    const X = (dir < 0 ? -c : c) * s, Y = r * s, cos = Math.cos(boat.angle), sin = Math.sin(boat.angle);
    return { x: boat.x + X * cos - Y * sin, y: boat.y + X * sin + Y * cos };
  };
  // Where a passenger rides.
  boat.seat = () => boat.at(BOAT_LEFT + HOLD[0], BOAT_TOP + HOLD[1]);
  props.add(boat);
  return boat;
}

// The boat on the river at t along it: its keel just under the water's top, tilted with the river
// (nose down where it runs down the way it faces).
export function onRiver(boat, cv, t, s) {
  const q = curveAt(cv, t);
  boat.x = q.x; boat.y = q.y - s;
  // (where it runs steeper the boat rides it level, as if lifted or lowered by it)
  const a = Math.atan2(q.dy, Math.abs(q.dx)), level = clamp(1 - (Math.abs(a) - 0.6) / 0.4, 0, 1);
  boat.angle = clamp(boat.dir * a, -0.45, 0.45) * level;
}

// ---------- the summons ----------
const GOLD = ['#FFF6C0', '#FFD54A', '#C98A12'];

export default {
  label: 'Charon\'s boat',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, fire = fireOf(me), duel = !!mite.foe;
    const ground = () => groundOf(mite);
    // The rift: up beyond the pest; the river from it in a long, easy curve down to where the pest
    // is (pinned to its surface: once it's in the boat, the river stays where it was).
    const spot = pinned(mite, mite.x);
    const riftAt = () => { const q = spot(); return { x: q.x + dir * 48 * s, y: Math.max(10 * s, q.y - 30 * s) }; };
    const end = () => { const q = spot(); return { x: q.x + dir * 5 * s, y: q.y - 1.5 * s }; };
    const curve = () => { const a = riftAt(), d = end(); return [a, { x: a.x - dir * 16 * s, y: a.y + 2 * s }, { x: d.x + dir * 22 * s, y: d.y - 3 * s }, d]; };
    const rift = riftProp(me, riftAt().x, riftAt().y), river = riverProp(me, s, curve);
    let boat = null, home = null, falls = null;
    // Whoever it is rides along. (In a duel its legs are in the boat, however tall it is, and a low one looks out over the side.)
    const ride = () => { const q = boat.seat(); if (has(mite)) put(mite, { x: q.x, y: q.y + (sizeOf(mite.foe).h < 10 ? -2 : 1) * s }); else { mite.x = q.x; mite.y = q.y; } };
    try {
      // The sky tears open...
      await animate(duel ? 180 : 520, g, t => { rift.open = easeOut(t); Object.assign(rift, riftAt()); });
      // ...and the Styx pours out of it, down to the pest, with a splash. (In a duel the boat is on it right behind its first water.)
      const pours = animate(duel ? 420 : 700, g, t => { river.to = easeInOut(t); Object.assign(rift, riftAt()); }).then(() => splash(s, end().x, spot().y));
      pours.catch(() => {});
      await (duel ? wait(170, g) : pours);
      // Down comes Charon's boat, poling along, and scoops it up.
      boat = boatProp(me, riftAt().x, riftAt().y, -dir);
      let caught = false;
      await animate(duel ? 820 : 1400, g, t => {
        const k = easeInOut(t), cv = curve();
        onRiver(boat, cv, lerp(0.02, 0.97, k), s);
        boat.alpha = Math.min(1, t * 5);
        if (!caught && t > 0.86) { caught = true; if (duel) { home = homeOf(mite); grab(mite); } else mite.hit = 1; splash(s, mite.x, spot().y, 8); }
        if (caught) { if (!duel) mite.ledge = null; ride(); }
      });
      boat.poling = false;
      // A coin for the ferryman. (In a duel only from somebody who is on board.)
      if (!duel || has(mite)) {
        const from = { x: mite.x, y: mite.y - 2 * s }, hand = () => boat.at(BOAT_LEFT + STERN[0] + 7, BOAT_TOP + STERN[1] + 7);
        const coin = { kind: 'obol', owner: me, alpha: 1, x: from.x, y: from.y, drawFront(now) {
          const k = Math.max(1, Math.round(s * 0.7)), w = Math.abs(Math.cos(now / 70));
          blit(w > 0.5 ? [[0, 0, GOLD[1]], [1, 0, GOLD[0]], [0, 1, GOLD[2]], [1, 1, GOLD[1]]] : [[0, 0, GOLD[0]], [0, 1, GOLD[2]]], coin.x - k, coin.y - k, k, now, null);
        } };
        props.add(coin);
        try {
          await animate(duel ? 300 : 520, g, t => { const h = hand(); coin.x = lerp(from.x, h.x, t); coin.y = lerp(from.y, h.y, t) - Math.sin(Math.PI * t) * 10 * s; ride(); });
          fx.burst(coin.x, coin.y, s, GOLD.concat(['#FFFFFF']), 8, 6, 0, 360);
          fx.star(coin.x, coin.y - s, 420);
        } finally { props.delete(coin); }
      }
      if (!duel) await wait(300, g);
      // Back up the river into the rift, its passenger with it.
      boat.poling = true;
      await animate(duel ? 640 : 1300, g, t => {
        const k = easeInOut(t), cv = curve();
        onRiver(boat, cv, lerp(0.97, 0.02, k), s);
        if (duel) river.to = Math.min(1, lerp(1.25, 0.1, k));   // (the river drains away right behind it)
        if (duel && t > 0.42 && !falls && has(mite)) {          // (over board)
          splash(s, mite.x, mite.y, 14);
          falls = throwOut(g, mite, home, { ms: 460, high: 8 });
          falls.catch(() => {});
          mite.down();                                         // (it's done: Hades cheers already)
        }
        if (falls) boat.angle += -boat.dir * 0.4 * Math.sin(Math.PI * clamp((t - 0.42) / 0.35, 0, 1));
        else ride();
        if (t > 0.75) { boat.alpha = (1 - t) / 0.25; if (!falls) mite.alpha = boat.alpha; }
      });
      if (!falls) { mite.alive = false; props.delete(mite); }
      props.delete(boat); boat = null;
      // The river drains away after it, and the rift closes.
      if (duel) { await animate(180, g, t => { river.to = 0.1 * (1 - t); rift.open = 1 - t; }); await falls; }
      else {
        await animate(600, g, t => { river.to = 1 - easeInOut(t); });
        await animate(320, g, t => { rift.open = 1 - t; });
      }
    } finally {
      for (const prop of [rift, river, boat]) if (prop) props.delete(prop);
    }
  },
};
