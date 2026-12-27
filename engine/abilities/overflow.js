// Byte can light all eight places. Only Bit can add one more.
// The eight ones turn over into a single enormous rolling zero.
import { animate, clamp, easeInOut, easeOut, env, hash, lerp, still } from '../core.js';
import { cast, middleRow } from '../companion.js';
import { blendHex, mixHex } from '../color.js';
import { props } from '../stage.js';
import { glyph } from '../pixelfont.js';
import { squish, turn } from './bounce.js';
import { cellOrigin, showBits } from './bitcells.js';

const TAU = Math.PI * 2, ADD = 2600, HIT = 4080, DROP = 5440, END = 6800;
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const hop = t => 4 * t * (1 - t);
const mask = n => (1 << n) - 1;
const value = t => mask(Math.floor(part(t, 440, 1880) * 8));
const eye = dx => dx < 0 ? 'left' : 'right';
function high(o) {
  let top = Infinity;
  for (const [, y] of o.rig?.px ?? []) top = Math.min(top, y);
  return (Number.isFinite(top) ? -top : o.shape.bh + o.shape.leg) * o.s;
}
const middle = o => o.rig ? -middleRow(o.rig) * o.s : high(o) / 2;

function inks(bit, byte, now) {
  const b = letter => byte.look.color('@' + letter, 0, 0, now);
  const own = letter => bit.look.color('@' + letter, 0, 0, now);
  const paint = byte.design.skins.paintbox.colors;
  return { dark: mixHex(b('m'), .48), light: b('W'), pink: own('p'), rim: own('L'), ice: own('main'),
    cells: Array.from({ length: 8 }, (_, i) => {
      const face = blendHex(b(i), paint[7 - i], .62);
      return { face, edge: mixHex(face, .56), shine: blendHex(face, b('W'), .65) };
    }) };
}

function rect(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function glint(c, x, y, s, color) {
  if (s < .55) return;
  rect(c, x - 2.5*s, y - .5*s, 5*s, s, color);
  rect(c, x - .5*s, y - 3.5*s, s, 7*s, color);
  rect(c, x - 1.5*s, y - 1.5*s, 3*s, 3*s, color);
}

// Draw a run of adjacent pixels together, including on the largest screens.
const rows = new Map();
function strokes(ch) {
  if (!rows.has(ch)) {
    const runs = [];
    for (const [j, row] of glyph(ch).entries()) {
      for (const match of row.matchAll(/#+/g)) runs.push([match.index, j - 2.5, match[0].length]);
    }
    rows.set(ch, runs);
  }
  return rows.get(ch);
}

function number(c, n, x, y, s, color) {
  const chars = String(n);
  let left = x - (chars.length * 4 - 1) * s / 2;
  for (const ch of chars) {
    for (const [i, j, length] of strokes(ch)) rect(c, left + i*s, y + j*s, length*s, s, color);
    left += 4*s;
  }
}

// A stepped glass key. The face turns edge-on for one beat as the carry reaches it.
function keycap(c, p, i, x, y, size, flip) {
  const { face, edge, shine } = p.cells[i], u = size / 16;
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(Math.max(.08, Math.abs(1 - 2*flip)), 1);
  const box = (a,b,w,h,color) => rect(c, a*u, b*u, w*u, h*u, color);
  box(-6,-8,12,16,edge); box(-8,-6,16,12,edge); box(-7,-7,14,14,edge);
  box(-6,-8,12,13,shine); box(-8,-6,14,10,shine); box(-7,-7,14,12,shine);
  box(-6,-6,12,11,face); box(-7,-4,14,7,face); box(-5,5,10,1,face);
  box(-5,-7,4,1,p.light); box(-7,-5,2,2,p.light); box(4,4,2,1,shine);
  const k = Math.max(1, Math.round(u*1.6)), digit = flip < .5 ? 1 : 0;
  number(c, digit, 0, u, k, edge);
  number(c, digit, 0, -u, k, p.light);
  c.restore();
}

function hub(byte, dx) {
  const r = Math.min(env.W * .19, env.H * .285, byte.y * .28);
  return { x: clamp(byte.x + dx / 2, 1.55*r, env.W - 1.55*r),
    y: byte.y - 1.9*r, r };
}

// The bottom cell hits the top of the opponent. Then the opening swallows it,
// with a pause upside down before the second half of the turn.
function wheel(h, foe, sign, t) {
  const fly = easeInOut(part(t, 3110, HIT)), up = easeOut(part(t, HIT, 4660)), down = part(t, 4940, DROP) ** 2;
  const spin = (easeInOut(part(t, HIT, 4660)) + easeInOut(part(t, 4940, DROP))) / 2;
  const lift = (up - down) * Math.max(0, foe.y * .52 - middle(foe));
  const open = easeOut(part(t, HIT, HIT + 370));
  const r = h.r * (1 + .14 * hop(part(t, ADD, 3110)) - .32 * fly + .32 * open);
  const y = lerp(h.y, foe.y - lerp(high(foe) + r * 1.34, Math.max(r*1.36, middle(foe) + lift), open), fly);
  return { x: lerp(h.x, foe.x, fly), y, r, lift, spin, angle: sign * TAU * (fly + spin) };
}

function draw(c, bit, byte, foe, sign, t, p, h, watchers) {
  const w = wheel(h, foe, sign, t), s = h.r / 48;
  const glow = part(t, 350, 1350) * (1 - part(t, DROP, 6100));
  c.globalAlpha = .46 * glow;
  rect(c, 0, 0, env.W, env.H, p.dark);
  // A sky of binary stars.
  for (let i = 0; i < 56; i++) {
    const x = hash(i,1,2)*env.W, y = (hash(i,2,1)*env.H + t*.014) % env.H;
    c.globalAlpha = glow * (.32 + .3*Math.sin(t/240+i*7));
    if (i%4) glint(c, x, y, s * (.5 + hash(i,4,0)), p.light);
    else number(c, i%3 ? 1 : 0, x, y, Math.ceil(s), p.rim);
  }
  c.globalAlpha = 1;
  if (t >= 440 && t < ADD) {
    const k = Math.max(1, Math.round(h.r / 10)), n = value(t);
    const y = h.y - easeOut(part(t, 1990, 2370)) * h.r * .39;
    number(c, n, h.x, y+k*.65, k, p.dark);
    number(c, n, h.x, y, k, p.light);
  }
  // The missing one rides up with Bit, in the same color as its corner.
  if (t > 2040 && t < ADD) {
    const k = Math.max(1, Math.round(h.r / 22));
    const x = bit.x + Math.sign(byte.x-bit.x || 1) * (bit.s*8 + 4*k);
    const y = bit.y - bit.jump - middle(bit);
    number(c, '+1', x, y+k, k, p.dark);
    number(c, '+1', x, y, k, p.rim);
  }
  for (let i = 0; i < 8; i++) {
    const send = easeOut(part(t, 620 + i*180, 945 + i*180)), back = part(t, DROP+i*68, DROP+460+i*68);
    if (!send || back === 1) continue;
    const a = i * TAU/8 + Math.PI/2 + w.angle, dx = Math.cos(a), dy = Math.sin(a);
    const from = cellOrigin(byte, i), f = send * (1-back);
    const x = lerp(from.x + byte.s*2, w.x + dx*w.r, f);
    const y = lerp(from.y + byte.s*2, w.y + dy*w.r, f) - hop(f)*h.r*.55;
    const size = lerp(byte.s*4, .67*w.r, f);
    const flip = part(t, ADD + i*42, ADD + i*42 + 155);
    if (t > ADD && t < DROP) {
      for (let j = 1; j <= 4; j++) {
        const trail = a - sign*j*.15;
        c.globalAlpha = .16*j;
        rect(c, w.x + w.r*Math.cos(trail) - size*.12, w.y + w.r*Math.sin(trail) - size*.12, size*.24, size*.24, p.cells[i].face);
      }
      c.globalAlpha = 1;
    }
    keycap(c, p, i, x, y, size, flip);
    glint(c, x-size*.32, y-size*.38, s*(1+Math.sin(i*3+t/130))*f, p.light);
  }
  // The last turn throws off a zero for each watcher caught in the attack.
  if (t > 3540 && t < HIT) for (const { o, gen } of watchers) {
    if (o.gen !== gen || o.held || !cast.includes(o)) continue;
    const u = part(t, 3540, HIT), end = o.y - o.jump - middle(o);
    for (let j = 3; j >= 0; j--) {
      const f = Math.max(0, u - j*.06), k = Math.ceil(s*(3-j*.5));
      const x = lerp(w.x, o.x, f), y = lerp(w.y, end, f) - hop(f)*h.r;
      c.globalAlpha = 1 - .25*j;
      number(c, 0, x, y, k, j ? p.ice : p.light);
    }
  }
  // Bits flung off the impact, and again where the captive lands.
  for (const start of [HIT, DROP]) {
    const u = part(t, start, start + 720);
    if (!hop(u)) continue;
    for (let i = 0; i < 36; i++) {
      const a = Math.PI*(.08+.84*hash(i,start,4)), d = (1+hash(i,5,6))*h.r;
      const x = foe.x + Math.cos(a)*d*u*1.65, y = foe.y - Math.sin(a)*d*hop(u);
      c.globalAlpha = 1-u*u;
      const k = Math.ceil(s*(1+hash(i,5,1)));
      if (i%3) number(c, i%2, x, y, k, p.cells[i%8].face);
      else glint(c, x, y, k*hop(u), p.light);
    }
  }
  c.globalAlpha = 1;
  const end = part(t, 6150, END);
  if (hop(end)) {
    const k = Math.max(1, Math.round(byte.s*hop(end)));
    const x = (bit.x + byte.x)/2, y = byte.y - (19+end*10)*byte.s;
    for (const [j,width] of [2,3,7,7,5,3,1].entries()) {
      if (j < 2) for (const d of [-1,1]) rect(c, x+(d*2-width/2)*k, y+j*k, width*k, k, p.pink);
      else rect(c, x-width*k/2, y+j*k, width*k, k, p.pink);
    }
  }
}

async function play(g, friend, targets, strike) {
  const bit = g.me, byte = friend.me, foe = targets[0], sign = Math.sign(foe.x-byte.x) || 1;
  const gen = foe.gen, present = () => foe.gen === gen && !foe.held && cast.includes(foe);
  const dx = bit.x-byte.x, swap = byte.pose.swap, before = friend.n;
  const watchers = targets.slice(1).map(o => ({ o, gen: o.gen }));
  let t = 0, struck = false, caught = false;
  const prop = { kind: 'overflow', owner: bit, aboveFloor: true, draw(now) {
    if (present()) draw(env.ctx, bit, byte, foe, sign, t, inks(bit, byte, now), hub(byte, dx), watchers);
  } };
  turn(byte, 0); turn(bit, 0);
  props.add(prop);
  try {
    await animate(END, g, progress => {
      still(friend);
      t = progress * END;
      const h = hub(byte, dx);
      const leap = easeOut(part(t, 2140, ADD)) - part(t, 2910, 3540)**2;
      const beat = t < 440 ? 0 : hop(part((t-440)%180, 0, 180));
      const received = Math.floor(8*part(t, DROP+390, DROP+935));
      showBits(byte, t < ADD ? value(t) : mask(received), { white: t >= ADD && t < ADD+140 ? 255 : 0 });
      squish(byte, t < 1880 ? -Math.round(beat) : t >= ADD && t < ADD+160 ? 3 : t >= 2980 && t < 3110 ? 2 : 0);
      byte.jump = byte.s * (6*hop(part(t, 3110, 3550)) + 3*hop(part(t, 6200, 6570)));
      byte.rot = sign*.21*hop(part(t, 3110, 3550));
      byte.pose.eyes = t < 440 || t > 6080 ? eye(dx) : t < 3200 ? 'up' : eye(sign);
      bit.pose.eyes = t < 440 || t > 6080 ? eye(-dx) : t < 2160 ? 'up' : t < 2900 ? 'wide' : eye(sign);
      squish(bit, t >= 1930 && t < 2140 ? 3 : t >= 3540 && t < 3680 ? 4 : leap > 0 && leap < .72 ? -2 : 0);
      bit.jump = Math.max(0, bit.y - h.y - middle(bit)) * leap + 4*bit.s*hop(part(t, 520, 920)) + 6*bit.s*hop(part(t, 6320, 6740));
      if (leap || bit.moving) {
        bit.moving = leap > 0;
        bit.x = lerp(byte.x+dx, h.x, leap);
      }
      bit.rotAround = 'center';
      bit.rot = -sign*TAU*easeInOut(part(t, 2890, 3540));
      if (t >= 3540) bit.rot = 0;
      if (t >= HIT && !struck) {
        struck = true;
        caught = strike(foe);
        // A spectator's own watch run plays its defeat as soon as it is struck.
        for (const { o } of watchers) strike(o);
      }
      if (caught && present()) {
        const w = wheel(h, foe, sign, t);
        foe.jump = w.lift;
        foe.rotAround = 'center';
        foe.rot = t < DROP ? sign*TAU*w.spin : 0;
      }
    });
  } finally {
    props.delete(prop);
    if (byte.gen === before) byte.pose.swap = swap;
  }
}

export default { together: { stand: 'beside', play } };
