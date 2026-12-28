// Byte can light all eight places. Only Bit can add one more.
// The eight ones turn over into a single enormous rolling zero.
import { animate, clamp, easeInOut, easeOut, env, hash, isCurrent, lerp, still } from '../core.js';
import { cast, middleRow } from '../companion.js';
import { blendHex, lightness, mixHex } from '../color.js';
import { props } from '../stage.js';
import { glyph } from '../pixelfont.js';
import { squish, turn } from './bounce.js';
import { cellOrigin, showBits } from './bitcells.js';

const TAU = Math.PI * 2, ADD = 2600, ROLL = 3200, HIT = 4080, DROP = 5440, END = 6800;
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const hop = t => 4 * t * (1 - t);
const mask = n => (1 << n) - 1;
const value = t => mask(Math.floor(part(t, 440, 1880) * 8));
const eye = dx => dx < 0 ? 'left' : 'right';
// After the landing each cell peels away at the same point on the rim,
// facing Byte. Relight the corresponding patch on Byte as it arrives.
const GAP = 72, HOME = 405;
const order = (i, sign) => (10 - sign*i) % 8;
function returned(t, sign) {
  let bits = 0;
  for (let i = 0; i < 8; i++) if (t >= DROP + order(i, sign)*GAP + HOME) bits |= 1 << i;
  return bits;
}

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
  const dark = mixHex(b('m'), .48), dusk = blendHex(dark, paint[1], .45);
  return { dark, light: b('W'), pink: own('p'), rim: own('L'), ice: own('main'),
    sky: Array.from({ length: 20 }, (_, i) => blendHex(dark, dusk, (i / 19) ** 2)),
    cells: Array.from({ length: 8 }, (_, i) => {
      // Borrow the spectrum from Byte's paint box. A dressed cell keeps its own pigment.
      const ink = b(i);
      const face = ink === byte.design.body.palette[i] ? paint[7 - i] : ink;
      const edge = mixHex(face, .46);
      return { face, edge, shade: mixHex(face, .29), shine: blendHex(face, b('W'), .55),
        digit: lightness(face) > .84 ? mixHex(face, .25) : b('W') };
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
  const { face, edge, shine, shade, digit: ink } = p.cells[i], u = size / 16;
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(Math.max(.08, Math.abs(1 - 2*flip)), 1);
  const box = (a, b, w, h, color) => rect(c, a*u, b*u, w*u, h*u, color);
  // Two steps of shade under the key, even over a white window.
  box(-5,6,12,3,shade); box(-4,7,10,3,shade);
  box(-6,-8,12,16,edge); box(-8,-6,16,12,edge); box(-7,-7,14,14,edge);
  box(-6,-8,12,13,shine); box(-8,-6,14,10,shine); box(-7,-7,14,12,shine);
  box(-6,-6,12,11,face); box(-7,-4,14,7,face); box(-5,5,10,1,face);
  box(-5,-7,4,1,p.light); box(-7,-5,2,2,p.light); box(4,4,2,1,shine);
  const k = Math.max(1, Math.round(u*1.6)), digit = flip < .5 ? 1 : 0;
  number(c, digit, 0, u, k, ink === p.light ? shade : shine);
  number(c, digit, 0, -u, k, ink);
  c.restore();
}

function hub(byte, dx) {
  const r = Math.min(env.W * .19, env.H * .285, byte.y * .28);
  return { x: clamp(byte.x + dx / 2, 1.55*r, env.W - 1.55*r),
    y: byte.y - 1.9*r, r };
}

// The bottom cell hits the top of the opponent. Both turn through the
// crest of the same arc, a little faster going in and coming out.
function wheel(h, foe, sign, t, ground) {
  const fly = part(t, ROLL, HIT) ** 2, arc = part(t, HIT, DROP);
  const spin = arc + .075*Math.sin(TAU*arc);
  const lift = hop(arc) * Math.max(0, ground * .52 - middle(foe));
  const open = easeOut(part(t, HIT, HIT + 370));
  const r = h.r * (1 + .14 * hop(part(t, ADD, ROLL)) - .32 * fly + .32 * open);
  // Keep the bottom row in sight as the opponent comes through it.
  const inside = Math.max(r*1.36, middle(foe) + lift);
  const height = open === 1 || !fly ? inside : lerp(high(foe) + r * 1.34, inside, open);
  const y = lerp(h.y, ground - height, fly) - h.r*.3*hop(fly);
  return { x: lerp(h.x, foe.x, fly), y, r, lift, spin, angle: sign * TAU * (fly + spin) };
}

function sky(c, p, t, s) {
  const glow = part(t, 250, 1120) * (1 - part(t, DROP+160, 6370));
  if (!glow) return;
  const band = env.H / p.sky.length;
  for (const [i, color] of p.sky.entries()) {
    c.globalAlpha = glow * (.32 - .08 * (i / p.sky.length) ** 3);
    rect(c, 0, i*band, env.W, Math.round((i+1)*band) - Math.round(i*band), color);
  }
  for (let i = 0; i < 48; i++) {
    const x = hash(i,1,2)*env.W, y = (hash(i,2,1)*env.H + t*.014) % env.H;
    c.globalAlpha = glow * (.45 + .35*Math.sin(t/240+i*7));
    if (i%4) {
      const k = s * (.5 + hash(i,4,0));
      glint(c, x, y+k, k, p.cells[i%8].edge);
      glint(c, x, y, k, p.light);
    } else number(c, i%3 ? 1 : 0, x, y, Math.ceil(s), p.ice);
  }
  c.globalAlpha = 1;
}

// The 255 gives its place to Bit's +1. As Bit bounces out, the answer
// travels in the hub until the instant the wheel hits.
function counter(c, p, t, h, w) {
  if (t >= 440 && t < 2320) {
    const k = Math.max(1, Math.round(h.r / 13)), n = value(t);
    const y = h.y - easeOut(part(t, 1990, 2320)) * h.r * .14;
    number(c, n, h.x, y+k*.62, k, p.dark);
    number(c, n, h.x, y, k, n === 255 ? p.cells[2].shine : p.light);
  } else if (t >= 2320 && t < 2920) {
    const k = Math.max(1, Math.round(w.r / 16)), y = h.y - w.r*.45;
    number(c, '+1', h.x, y+k*.65, k, p.dark);
    number(c, '+1', h.x, y, k, p.rim);
  } else if (t >= ROLL && t < HIT) {
    const k = Math.max(1, Math.round(w.r / 6));
    number(c, 0, w.x, w.y+k*.45, k, p.ice);
    number(c, 0, w.x, w.y, k, p.light);
  }
}

// The carry runs from cell to cell. Two tracks of lights lock the eight
// loose pixels together. Each contact throws a spark out past the rim.
function circuit(c, p, w, t) {
  if (t < ADD || t >= DROP) return;
  const n = Math.min(96, Math.floor((t - ADD) / 4)), u = w.r / 44;
  const pulse = hop(part(t, HIT + 150, 5100));
  for (let i = 0; i < n; i++) {
    const a = i * TAU / 96 + Math.PI/2 + w.angle;
    const dx = Math.cos(a), dy = Math.sin(a), cell = p.cells[Math.floor(i/12)];
    const point = (r, d, color) => rect(c, w.x + dx*r - d/2, w.y + dy*r - d/2, d, d, color);
    point(w.r, u*4, cell.face);
    point(w.r, u*1.7, p.light);
    if (i%2 === 0) point(w.r * (1.39 + pulse*.08), u*1.45, cell.shine);
    if (i%12 === 6) {
      const r = w.r * (1.3 + pulse*.42);
      glint(c, w.x + dx*r, w.y + dy*r, u * (1.2 + pulse), cell.shine);
    }
  }
  // A fan of square-ended rays at full extension. Leave the hub clear.
  if (pulse > 0) for (let i = 0; i < 32; i++) {
    const length = pulse * (i%2 ? 11 : 28);
    c.save();
    c.translate(w.x, w.y);
    c.rotate(i * TAU / 32 + w.angle);
    const start = w.r*(1.44 + pulse*.12);
    const cell = p.cells[Math.floor(i/4)];
    c.globalAlpha = pulse*.8;
    rect(c, start, -1.6*u, length*u, 3.2*u, cell.face);
    c.globalAlpha = pulse;
    rect(c, start, -.5*u, length*u, u, cell.shine);
    rect(c, start + (length+3)*u, -u, 2*u, 2*u, p.light);
    c.restore();
  }
  c.globalAlpha = 1;
}

function keys(c, p, byte, h, w, sign, t, s) {
  for (let i = 0; i < 8; i++) {
    const send = easeOut(part(t, 620 + i*180, 945 + i*180));
    const slot = order(i, sign), leave = DROP + slot*GAP;
    const back = part(t, leave, leave + HOME);
    if (!send || back === 1) continue;
    const turning = clamp((t - DROP) / GAP, 0, slot);
    const a = (i + sign*turning) * TAU/8 + Math.PI/2 + w.angle;
    const from = cellOrigin(byte, i), f = send * (1-back);
    const x = lerp(from.x + byte.s*2, w.x + Math.cos(a)*w.r, f);
    const y = lerp(from.y + byte.s*2 - byte.jump, w.y + Math.sin(a)*w.r, f) - hop(f)*h.r*(back ? 1.06 : .55);
    const shrink = .34 * easeOut(part(t, DROP, DROP+210));
    const size = lerp(byte.s*4, (.55 + .12*part(t, ADD, ROLL) - shrink)*w.r, f);
    const flip = part(t, ADD + i*42, ADD + i*42 + 155);
    keycap(c, p, i, x, y, size, flip);
    glint(c, x-size*.32, y-size*.38, s*(1+Math.sin(i*3+t/130))*f, p.light);
  }
}

function spill(c, p, h, w, foe, watchers, t, s, ground) {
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
    const origin = ground - (start === HIT ? high(foe)*(1-u) : 0);
    for (let i = 0; i < 30; i++) {
      const a = Math.PI*(.08+.84*hash(i,start,4)), d = (1+hash(i,5,6))*h.r;
      const x = foe.x + Math.cos(a)*d*u*1.65;
      const y = origin - Math.sin(a)*d*hop(u);
      c.globalAlpha = 1-u*u;
      const k = Math.ceil(s*(1+hash(i,5,1)));
      if (i%3) number(c, i%2, x, y, k, p.cells[i%8].face);
      else glint(c, x, y, k*hop(u), p.light);
    }
    // At the second landing a row of pixels runs away along the floor.
    if (start === DROP) for (const side of [-1, 1]) for (let i = 0; i < 24; i++) {
      const f = part(u, i*.02, i*.02+.48), size = Math.ceil(5*s*hop(f));
      const x = foe.x + side*(i+1)*h.r/8;
      rect(c, x - size/2, ground - size*(1+hop(f)), size, size, p.cells[i%8].shine);
    }
  }
  c.globalAlpha = 1;
}

// The very last pixel jumps back out. This time Byte sends it to Bit.
function returnPixel(c, p, bit, byte, t) {
  const u = part(t, 6070, 6440), s = byte.s;
  const x = lerp(byte.x, (bit.x + byte.x)/2, u);
  if (hop(u)) {
    const y = byte.y - (9 + u*13 + 13*hop(u))*s;
    rect(c, x-2*s, y-2*s, 4*s, 4*s, p.pink);
    rect(c, x-s, y-2*s, s, s, p.light);
  }
  const end = part(t, 6420, END);
  if (hop(end)) {
    const k = Math.max(1, Math.round(s*hop(end)*1.5));
    const y = byte.y - (23+end*10)*s;
    for (const [j,width] of [2,3,7,7,5,3,1].entries()) {
      if (j < 2) for (const d of [-1,1]) rect(c, x+(d*2-width/2)*k, y+j*k, width*k, k, p.pink);
      else rect(c, x-width*k/2, y+j*k, width*k, k, p.pink);
    }
  }
}

// The stars start on the landing. The duel keeps them going as the pair cheers.
function stars(c, p, foe, t) {
  const r = 7*foe.s, y = foe.y - high(foe) - 3*foe.s;
  for (let i = 0; i < 3; i++) {
    const a = (t-DROP)/155 + i*TAU/3;
    const x = foe.x + r*Math.cos(a), top = y + r*.28*Math.sin(a);
    glint(c, x, top + foe.s, foe.s*.7, p.cells[2].edge);
    glint(c, x, top, foe.s*.7, p.cells[2].face);
  }
}

function draw(c, bit, byte, foe, sign, t, p, h, watchers) {
  const w = wheel(h, foe, sign, t, byte.y), s = h.r / 48;
  sky(c, p, t, s);
  circuit(c, p, w, t);
  keys(c, p, byte, h, w, sign, t, s);
  counter(c, p, t, h, w);
  spill(c, p, h, w, foe, watchers, t, s, byte.y);
  returnPixel(c, p, bit, byte, t);
}

async function play(g, friend, targets, strike) {
  const bit = g.me, byte = friend.me, foe = targets[0], sign = Math.sign(foe.x-byte.x) || 1;
  const gen = foe.gen, present = () => foe.gen === gen && !foe.held && cast.includes(foe);
  const dx = bit.x-byte.x, dy = bit.y-byte.y, swap = byte.pose.swap;
  const watchers = targets.slice(1).map(o => ({ o, gen: o.gen }));
  let t = 0, struck = false, caught = false, across, landing, palette, bitLook, byteLook, lights;
  const home = bit.anchor;
  // Where one of the three is evil the beaten one pops, whichever it is.
  const pops = [foe, bit, byte].some(o => o.evil);
  const prop = { kind: 'overflow', owner: bit, aboveFloor: true, draw(now) {
    if (!present() || (struck && !caught) || !isCurrent(g) || !isCurrent(friend)) return;
    if (bitLook !== bit.look || byteLook !== byte.look || bitLook.fx || byteLook.fx) {
      bitLook = bit.look;
      byteLook = byte.look;
      palette = inks(bit, byte, now);
    }
    draw(env.ctx, bit, byte, foe, sign, t, palette, hub(byte, dx), watchers);
    if (caught && t >= DROP) stars(env.ctx, palette, foe, t);
  } };
  turn(byte, 0); turn(bit, 0);
  props.add(prop);
  try {
    await animate(END, g, progress => {
      still(friend);
      t = progress * END;
      const h = hub(byte, dx);
      const leap = hop(part(t, 2140, 3370));
      const beat = t < 440 ? 0 : hop(part((t-440)%180, 0, 180));
      showBits(byte, t < ADD ? value(t) : returned(t, sign), { white: t >= ADD && t < ADD+140 ? 255 : 0 });
      lights = byte.pose.swap;
      // Bit springs at the catch, Byte a beat later. Both duck as the floor shakes.
      const duck = t >= DROP && t < DROP + 125;
      const follow = duck ? 'closed' : t > 4390 && t < 5090 ? 'up' : eye(sign);
      squish(byte, t < 1880 ? -Math.round(beat) : t >= ADD && t < ADD+160 ? 3 : duck || t >= 2980 && t < ROLL ? 2 : 0);
      byte.jump = byte.s * (6*hop(part(t, ROLL, 3550)) + 3*hop(part(t, 4240, 4550)) + 3*hop(part(t, 6050, 6410)));
      byte.rot = sign*.21*hop(part(t, ROLL, 3550));
      byte.pose.eyes = t < 440 || t > 6080 ? eye(dx) : t < ROLL ? 'up' : follow;
      bit.pose.eyes = t < 440 || t > 6080 ? eye(-dx) : t < 2160 ? 'up' : t < 2900 ? 'wide' : follow;
      squish(bit, duck || t >= 1930 && t < 2140 ? 3 : t >= 3370 && t < 3510 ? 4 : leap > 0 && leap < .72 ? -2 : 0);
      // Byte stays on the ledge. Even in mid-somersault the landing moves with it.
      if (leap || bit.moving) {
        bit.moving = leap > 0;
        bit.anchor = leap ? null : home;
        bit.x = lerp(byte.x+dx, h.x, leap);
        const base = byte.y + dy;
        bit.y = base - Math.max(0, base - h.y - middle(bit)) * leap;
      }
      bit.jump = bit.s * (4*hop(part(t, 520, 920)) + 2*hop(part(t, 1250, 1560)) +
          5*hop(part(t, HIT, 4460)) + 6*hop(part(t, 6320, 6740)));
      bit.rotAround = 'center';
      bit.rot = t < 3370 ? -sign*TAU*easeInOut(part(t, 2810, 3370)) : 0;
      if (t >= HIT && !struck) {
        struck = true;
        if (present()) strike.claim?.(foe);
        caught = strike(foe);
        if (caught) {
          across = foe.x - byte.x;
          landing = foe.anchor;
        }
        // A spectator's own watch run plays its defeat as soon as it is struck.
        for (const { o } of watchers) strike(o);
      }
      if (caught && present()) {
        // All three share the ledge. Follow Byte as it moves, even at the
        // crest, so a new run can fall from the actual position of the feet.
        const w = wheel(h, foe, sign, t, byte.y);
        const bounce = hop(part(t, DROP, DROP+220));
        foe.moving = t < DROP + 220;
        // A click level with another window settles there immediately.
        // No floor anchor can pull the new run through that window.
        foe.anchor = foe.moving ? null : landing;
        foe.x = byte.x + across;
        foe.y = byte.y - w.lift - 3*foe.s*bounce;
        foe.rotAround = 'center';
        foe.rot = t < DROP ? sign*TAU*w.spin : bounce ? sign*.22*bounce : 0;
        if (t >= DROP) {
          // One that pops reels here. Its own defeat supplies the sit and pop.
          Object.assign(foe.pose, { eyes: 'closed', sit: !pops, legs: 'none', armL: 'side', armR: 'side' });
          if (pops) foe.rot += .16 * Math.sin((t-DROP)/100);
          squish(foe, bounce ? 1 : 3);
        }
      }
    });
  } finally {
    props.delete(prop);
    // resetPose leaves swaps alone. Remove only our own map, even if Byte
    // went off screen. A move which has set its own lights keeps them.
    if (lights && byte.pose.swap === lights) byte.pose.swap = swap;
  }
}

export default { label: 'One bit too many', together: { stand: 'beside', play, thrown: true } };
