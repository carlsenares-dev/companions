// Hermes takes the long way round. The forty straight runs of his sandal lace hang in the sky
// until he pulls the knot. The last delivery rides down on the very wings he traced.
import { env, animate, clamp, clockNow, easeOut, easeInOut, lerp, hash } from '../core.js';
import { cast, setShape, spotPoint } from '../companion.js';
import { floorY } from '../world.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import { keeps } from '../lost.js';
import { sprite, blit, mirror } from '../pixels.js';
import { starlightOf } from './starlight.js';
import { before, clash, flies, middleOf } from './godsclash.js';
import { fist, holdAt, carryAngle } from './weapons.js';

const KNOT = 4850, HIT = 6410, END = 9200;
const part = (ms, start, span) => clamp((ms - start) / span, 0, 1);
const round = Math.round, wave = t => Math.sin(Math.PI * t);
const ink = { W: '#FFFFFF', w: '#FFF8DD', v: '#C4E4F0', b: '#87B6D7', B: '#547DAA',
  T: '@C', P: '@P', p: '@p', d: '@d', Y: '@Q', G: '@A', g: '#DA851B', l: '#A65221',
  S: '#FF9370', R: '#EE4138', r: '#BA203C', D: '#771F3B' };
const parcel = sprite(`
......YYYY......YYYY......
.....YWGGGY....YGGGGY.....
.....YG..gGY..YGg..gG.....
.....gGY..GGGGGG..YGg.....
......gGGGYSSRRRGGGg......
.YYYYYYYYYYRRRRYYYYYYYYYY.
YWWGGGGGGGGRRRRGGGGGGGGGGg
YGTTTTTTTTTSRRRTTTTTTTTTGg
YGPPPPPPPPPSRRRPPPPPPPPPGg
YGGGGGGGGGGSRRRGGGGGGGGGGg
.gdddddddddrrrrdddddddddg.
.gTPPPPPPPPrRRrPPPPPPpppg.
.gTPPPPPPgGGGGGGgPPPPpppg.
.gTPPPPPgGYSSSRRGgPPPpppg.
.gSRRRRRGYSSYRRRRGSRRRRrr.
.gRRRRRRGRRYYYRRRGRRRRRrr.
.grrrrrrGRRRYRRRrGrrrrrrr.
.gPPPPPPgGRRRRRrGgPPPpppg.
.gPPPPPPpgGGGGGGgPPPPpppg.
.gpppppppppSRRrpppppppppg.
.GGppppppppSRRrppppppppGG.
.GYGGGGGGGGSRRrGGGGGGGGGg.
.llggggggggrrrDggggggggll.
`, ink, -13, -23);
const wing = sprite(`
.......................YW
....................YYWWw
.................YYWWWWv.
.............YYYWWWWWWv..
.........YYYYWWWWWWWvb...
......YYYWWWWWWWWvvb.....
....YYWWWWWWWWvvb....YW..
...YWWWWWWWvbb..YYWWWWv..
..YWWWWWWv..YYWWWWWWvb...
.YWWWvwWvWWWWWWWWWvb.....
.YWWvWWWwwWWWWWvbb..Y....
YWWvwWWwwwwvvb..YWWWv....
YWWvWWwvvbb.YWWWWWvb.....
YWWvWvbWWWWWWWWWvb.......
YWWvWvwwwwwwwvbb.YW......
.YWvWvvvbbbb.YWWWv.......
.YWWvvvWWWWWWwwvb........
..YWwwwwwwvvbbb..........
...gbvvvvbbb.............
.....bbbb................
`, ink, 10, -31);
const wings = [mirror(wing), wing];
const slip = sprite(`
.WWWWWWWWWW.
WwwwwwwwRSRW
WwppppwwRRRW
WwwwwwwwwwwW
WwppppppppwW
WwwwwwwwwwwW
WwRwRwwwwwwW
WwwRwwwwwwwW
WwRwRpppppwW
WwwwwwwwwwwW
.vvvvvvvvvv.
`, ink, -6, -6);
const shoe = sprite(`
W..........
wW.........
.vWW..GG...
..vwWgYYg..
.WWvwGGGGG.
..bbgGGYYGg
....lllllll
`, ink, -3, -7);
const shoes = [mirror(shoe), shoe];
const unit = () => Math.max(1, round(Math.min(floorY() / 57, env.W / 84)));
const feather = sprite(`
......Y
.....YW
....YWw
...YWv.
..YWwv.
.YWWv..
.Ywv...
Y......
`, ink, -3, -4);

// Thin bars turn as a whole. A colored penumbra keeps the thread visible on white windows.
function bar(x, y, X, Y, w, color, glow) {
  const { ctx } = env, length = round(Math.hypot(X - x, Y - y)), a = ctx.globalAlpha;
  ctx.save();
  ctx.translate(round(x), round(y)); ctx.rotate(Math.atan2(Y - y, X - x));
  if (glow) {
    ctx.fillStyle = glow; ctx.globalAlpha = a * 0.26;
    ctx.fillRect(0, -round(w * 1.5), length, 3 * w); ctx.globalAlpha = a;
  }
  ctx.fillStyle = color; ctx.fillRect(0, -round(w / 2), length, w);
  ctx.restore();
}

function star(x, y, s, color) {
  const { ctx } = env, u = Math.max(1, round(s)), X = round(x - u / 2), Y = round(y - u / 2);
  ctx.fillStyle = color;
  ctx.fillRect(X - 2 * u, Y, 5 * u, u); ctx.fillRect(X, Y - 3 * u, u, 7 * u);
  ctx.fillRect(X - u, Y - u, 3 * u, 3 * u);
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(X, Y - u, u, 3 * u);
}

// A single set of three small pictures serves even a full round of eight deliveries.
// One dot per square, enlarged without interpolation. Only whole wings pivot.
function postbag(me) {
  let pictures;
  const forget = keeps(() => { pictures = null; });
  const load = now => {
    if (pictures) return pictures;
    pictures = [...wings, parcel].map((px, i) => {
      const canvas = document.createElement('canvas'), x = [-35, 10, -13][i], y = i === 2 ? -23 : -31;
      canvas.width = i === 2 ? 26 : 25; canvas.height = i === 2 ? 23 : 20;
      blit(px, -x, -y, 1, now, me.look, null, canvas.getContext('2d'));
      return { canvas, x, y };
    });
    return pictures;
  };
  return { load, forget };
}

function delivery(bag, x, y, size, flap, now) {
  const { ctx } = env;
  const pictures = bag.load(now);
  const paint = ({ canvas, x, y }) => ctx.drawImage(canvas, x * size, y * size, canvas.width * size, canvas.height * size);
  ctx.save(); ctx.translate(round(x), round(y));
  ctx.imageSmoothingEnabled = false;
  for (const [i, side] of [-1, 1].entries()) {
    ctx.save(); ctx.translate(side * 10 * size, -14 * size); ctx.rotate(side * flap);
    ctx.translate(-side * 10 * size, 14 * size); paint(pictures[i]); ctx.restore();
  }
  paint(pictures[2]);
  ctx.restore();
}

function lace(me, ms, side) {
  const { ctx } = env, s = me.s, x = me.x + side * 6 * s, y = me.y;
  const pull = easeOut(part(ms, KNOT - 125, 125)), loose = 1 - part(ms, KNOT, 200);
  blit(shoes[side > 0 ? 1 : 0], x, y, s, ms, me.look);
  for (const d of [-1, 1]) {
    const reach = 2 + loose * (1 + 6 * pull + Math.sin(ms / 96 + d));
    const end = y - (4 + loose * (d === side ? 2 : 0)) * s;
    bar(x, y - 3 * s, x + d * reach * s, end, s, '#F54532', '#FFAB31');
    ctx.fillStyle = '#FFF3B5'; ctx.fillRect(round(x + d * reach * s), round(end), s, s);
  }
  if (pull) star(x, y - 3 * s, s * (1 + loose), '#FFC934');
}

// Out and back along each primary feather. Eight more darts pass through the recipients.
function routes(me, letters) {
  const W = env.W, H = floorY(), lines = [];
  const point = (side, x, y) => ({ x: (0.5 + side * x) * W, y: y * H });
  const add = (a, b, faint = false) => lines.push({ a, b, faint });
  for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
    const root = point(side, 0.018, 0.32 + i * 0.078);
    const tip = point(side, 0.493 - i * i * 0.008, 0.043 + i * 0.108);
    add(root, tip); add(tip, point(side, 0.135 - 0.019 * i, 0.34 + i * 0.089));
  }
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1, letter = letters[i % letters.length];
    const start = i ? point(side, 0.5, 0.1 + 0.109 * i) : middleOf(me);
    let last = point(-side, 0.25, 0.8);
    const aim = () => {
      if (letter?.here() && !letter.home) last = middleOf(letter.foe);
      return last;
    };
    add(start, aim, true); add(aim, point(-side, 0.5, 0.82 - 0.104 * i), true);
  }
  return lines;
}

// The caduceus appears in the negative space between the two fans. Each turn of the
// snakes grows in time with a pair of feathers, then unwinds into the final rush.
function herald(ms, colors) {
  const { ctx, W } = env, H = floorY(), u = Math.max(1, round(H / 112)), x = round(W / 2);
  const k = part(ms, 1400, 1100), off = part(ms, KNOT, 310);
  if (!k || off === 1) return;
  const top = round(0.19 * H), h = round(0.61 * H * easeOut(k));
  ctx.globalAlpha = 1 - off;
  bar(x, top, x, top + h, 3 * u, colors[2], '#FF981A');
  bar(x, top, x, top + h, u, colors[0]);
  for (const side of [-1, 1]) {
    for (let r = 0; r < 47 * k; r++) {
      const a = r * 0.23 + 0.42, d = side * round(7 * Math.sin(a)), y = top + round((0.105 + r / 95) * H);
      ctx.fillStyle = side * Math.cos(a) > 0 ? colors[1] : colors[3];
      ctx.fillRect(x + (d - 1) * u, y, 3 * u, 2 * u);
      if (r === 0) star(x + d * u, y, u, colors[3]);
    }
  }
  star(x, top, u * (2.3 + 0.3 * Math.sin(ms / 180)), colors[2]);
  star(x, top + h, u * 1.4, colors[1]);
  ctx.globalAlpha = 1;
}

function traces(lines, ms, colors) {
  const { ctx } = env, u = Math.max(1, round(floorY() / 175)), progress = (ms - 1400) / 42;
  lines.forEach(({ a, b, faint }, i) => {
    const k = clamp(progress - i, 0, 1), fire = part(ms, KNOT + i * 8, 70);
    if (!k || ms > KNOT + i * 8 + 370) return;
    const A = typeof a === 'function' ? a() : a, B = typeof b === 'function' ? b() : b;
    const x = lerp(A.x, B.x, k), y = lerp(A.y, B.y, k), hot = 1 - clamp(progress - i - 1, 0, 2) / 2;
    const tail = part(ms, KNOT + i * 8 + 100, 270);
    ctx.globalAlpha = (1 - tail) * (faint && !fire && !hot ? 0.35 : 1);
    bar(lerp(A.x, x, tail), lerp(A.y, y, tail), x, y, round(u * (1 + hot + fire)),
      colors[fire || hot ? 0 : i % 2 ? 2 : 1], i % 2 ? '#E47917' : colors[2]);
    if (hot || fire || !faint) star(x, y, u * (1 + hot * 2 + fire), colors[1]);
    if (!faint && k === 1 && !tail) {
      const glint = ((ms - 1400 - i * 42) / 1350) % 1;
      ctx.globalAlpha = wave(glint);
      star(lerp(A.x, x, glint), lerp(A.y, y, glint), u * 0.8, colors[i % 3]);
    }
  });
  ctx.globalAlpha = 1;
  herald(ms, colors);
}

// On a high sill there may be no sky above the recipient. Bank in from the open
// side instead, keeping the bottom of the box at the point of contact.
function bank(x, y, u) {
  return (x < env.W / 2 ? 1 : -1) * 1.74 * (1 - part(y, 4 * u, 24 * u));
}

function boxAt(bag, x, y, u, flap, now, tilt) {
  const { ctx } = env;
  ctx.save(); ctx.translate(round(x), round(y)); ctx.rotate(tilt);
  delivery(bag, 0, 0, u, flap, now); ctx.restore();
}

// The box punches a fan of gold out of the ground, bounces and leaves the delivery slip.
function land(me, letter, ms, now, colors) {
  const { ctx } = env, t = ms - HIT, u = letter.size, x = letter.x, y = letter.top;
  if (t < 680) {
    const k = easeOut(part(t + 50, 0, 730));
    ctx.globalAlpha = 1 - k * k;
    for (let i = 0; i < 23; i++) {
      const a = i * Math.PI / 22, r = (42 + 62 * hash(i, 2, 3)) * u, d = Math.cos(a) * r, h = Math.sin(a) * r * (y < 20 * u ? -1 : 1);
      bar(x + d * k * k, y - h * k * k, x + d * k, y - h * k, u, colors[i % 3], '#FD9E30');
      star(x + d * k, y - h * k, u * 0.7, colors[(i + 1) % 4]);
    }
  }
  const tilt = bank(x, y, u);
  if (t < 1080) {
    const b = part(t, 0, 510), up = part(t, 540, 540);
    const away = (wave(b) * 5 + up * up * 80) * u;
    ctx.globalAlpha = 1 - up * up;
    boxAt(letter.bag, x + Math.sin(tilt) * away, y - Math.cos(tilt) * away, u, 0.32 * (1 - b) + 0.32 * Math.sin(t / 73), now, tilt);
  }
  ctx.globalAlpha = 1;
  // Loose feathers have a much longer, slower fall than the parcel.
  if (t < 2050) for (let i = 0; i < (letter.first ? 17 : 3); i++) {
    const k = part(t, i * 7, 1260 + 620 * hash(i, 4, 2)), d = i % 2 ? -1 : 1;
    const X = x + d * u * ((10 + 35 * hash(i, 3, 5)) * easeOut(k) + 2 * wave(k * 5));
    const Y = y - u * (12 + 30 * hash(i, 7, 1)) * wave(Math.sqrt(k)) + 18 * u * k * k;
    ctx.save(); ctx.globalAlpha = wave(k);
    ctx.translate(round(X), round(Y)); ctx.rotate(d * (3 * k + wave(k * 4)));
    blit(feather, 0, 0, Math.max(1, round(0.52 * u)), now, me.look); ctx.restore();
  }
  if (t < 450) return;
  const k = easeOut(part(t, 450, 670)), end = part(t, 2110, 530), s = Math.max(2, round(u * 0.75));
  const X = clamp(x + letter.side * u * (17 * k + 2 * Math.sin(t / 190)), 7 * s, env.W - 7 * s);
  const Y = Math.max(7 * s, lerp(y - 10 * u, letter.y - 6 * s, k * k) - wave(k) * 16 * u);
  ctx.save(); ctx.globalAlpha = 1 - end; ctx.translate(round(X), round(Y)); ctx.rotate(0.35 * Math.sin(t / 180) * (1 - k));
  blit(slip, 0, 0, s, now, me.look);
  if (t > 1300) {
    const sign = part(t, 1300, 480), path = [[-1, 1], [0, 0], [1, 2], [2, 1], [3, 2], [5, 0]];
    for (let i = 0; i < path.length * sign; i++) {
      ctx.fillStyle = '#27386D'; ctx.fillRect(path[i][0] * s, path[i][1] * s, s, s);
    }
    if (sign < 1) {
      blit(feather, (sign * 6 + 2) * s, -4 * s, s, now, me.look);
      star(sign * 6 * s, 0, s, colors[2]);
    }
  }
  ctx.restore();
}

// The box stops at the tallest pixel, including anything worn over the head.
export function parcelTop(foe) {
  let row = -(foe.shape.bh + foe.shape.leg);
  if (foe.rig) {
    row = Math.min(row, foe.rig.hatTop);
    for (const [, r] of foe.rig.px) if (r < row) row = r;
  }
  return foe.y - foe.jump + foe.bob + row * foe.s;
}

// The duel's awe and cheering run alongside this. Put the expression on last, just before
// everyone is painted. Don't hang on to a recipient who has started something else.
function recipient(foe, i, count, bag) {
  const gen = foe.gen, own = foe.pose, { eyes, armL, armR, legs } = own;
  const { rot, rotAround, jump } = foe;
  const letter = {
    foe, bag, first: !i, size: Math.max(1, round(unit() * (count === 1 ? 1 : i ? 0.39 : 0.78))),
    here() {
      // The knockout makes its recipient disappear. The paperwork stays behind.
      if (gen !== foe.gen || foe.held || !cast.includes(foe) || (!letter.taken && foe.alpha < 0.5)) letter.gone = true;
      return !letter.gone;
    },
    react(ms) {
      if (letter.done || !letter.here() || ms < 1400) return;
      const spin = ms < 3560, laugh = ms > 4030 && ms < KNOT, flying = ms >= KNOT;
      const lean = Math.sin(ms / 123 + i);
      own.eyes = flying ? 'wide' : laugh ? 'closed' : spin ? ['left', 'up', 'right', 'down'][Math.floor(ms / 145) % 4] : 'down';
      own.armL = own.armR = flying ? 'up' : laugh ? 'crossed' : 'side';
      if (!flying) {
        foe.rot = spin ? lean * 0.17 : laugh ? -0.19 + lean * 0.1 : 0.15;
        if (laugh) foe.jump = 2 * foe.s * Math.abs(wave((ms - 4030) / 220));
        return;
      }
      if (!letter.home) {
        const { anchor, x, y, moving } = foe;
        letter.home = { anchor, x, y, moving };
        letter.side = x > env.W / 2 ? -1 : 1;
        foe.anchor = null; foe.moving = true;
      }
      const { home, side } = letter, pt = (home.anchor && spotPoint(foe, home.anchor)) || home;
      const t = ms - KNOT, k = part(t, 0, 960), fall = part(ms, HIT - 310, 310) ** 2;
      const z = wave(k * 5), half = foe.s * foe.shape.bw / 2;
      foe.jump = 0; own.legs = 'spread';
      const height = foe.y - parcelTop(foe);
      const lift = Math.min(env.H * 0.43, Math.max(0, pt.y - height - 4 * foe.s));
      const dx = side * env.W * 0.075 * (z + 0.85 * wave(k));
      foe.x = lerp(pt.x, clamp(pt.x + dx, half, env.W - half), wave(k) ** 0.5);
      foe.y = pt.y - lift * (easeOut(k) - 0.07 * Math.abs(z)) * (1 - fall);
      foe.rotAround = 'center'; foe.rot = side * (0.78 * z + 0.13 * wave(k));
      letter.top = foe.y - height;
    },
    release(interrupted) {
      if (letter.done || !letter.here()) return;
      Object.assign(own, { eyes, armL, armR, legs });
      Object.assign(foe, { rot, rotAround, jump });
      const { home } = letter;
      if (!home || (interrupted && letter.duel)) return; // the duel drops them from their actual height
      const pt = home.anchor && spotPoint(foe, home.anchor);
      if (!home.anchor || pt) Object.assign(foe, home, pt);
      letter.x = foe.x; letter.y = foe.y;
    },
    duel: duelOn(),
  };
  return letter;
}

function incoming(letter, ms, now, colors) {
  const { foe, size: u, side, top } = letter, x = foe.x;
  if (ms < KNOT + 980) {
    const k = part(ms, KNOT, 960) * 5, beat = k % 1;
    const d = (Math.floor(k) % 2 ? 1 : -1) * side;
    const y = middleOf(foe).y;
    for (let i = -1; i <= 1; i++) {
      const far = (i ? 24 : 36) * u * (1 - beat);
      bar(x - d * far, y + far * 0.44 + i * u * 3, x, y + i * u * 3, i ? u : 2 * u, colors[Math.abs(i)], colors[2]);
    }
    star(x - d * u * 3, y, u * (1 + wave(beat)), colors[2]);
    return;
  }
  const drop = part(ms, HIT - 580, 580), tilt = bank(x, top, u);
  const away = (1 - easeOut(drop)) * Math.max(top, 28 * u);
  const { ctx } = env;
  ctx.save(); ctx.globalAlpha = part(drop, 0, 0.14);
  ctx.translate(round(x + Math.sin(tilt) * away), round(top - Math.cos(tilt) * away)); ctx.rotate(tilt);
  for (let i = -4; i <= 4; i++) {
    bar(i * 2 * u, -env.H, i * 2 * u, -16 * u, u, colors[Math.abs(i) % 3], colors[2]);
  }
  delivery(letter.bag, 0, 0, u, -0.38 + 0.45 * drop, now);
  ctx.restore();
}

function costume(me) {
  const { alpha, rot, target, view, face } = me, shape = { ...me.shape }, pose = { ...me.pose };
  return () => { Object.assign(me, { alpha, rot, target, view, face, shape }); Object.assign(me.pose, pose); };
}

function sky(k, ms, colors) {
  if (!k) return;
  const { ctx, W } = env, H = floorY(), u = Math.max(1, round(H / 185));
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i < 8 ? '#09082F' : '#261042';
    ctx.globalAlpha = k * (0.33 - i * 0.005);
    ctx.fillRect(0, round(i * H / 16), W, round((i + 1) * H / 16) - round(i * H / 16));
  }
  for (let i = 0; i < 84; i++) {
    const x = round(hash(i, 1, 1) * W), y = round(hash(i, 2, 1) * H - ms * 0.006);
    ctx.globalAlpha = k * (0.53 + 0.34 * Math.sin(ms / 430 + i));
    ctx.fillStyle = colors[i % 4];
    if (i % 7) ctx.fillRect(x, y, u, u);
    else star(x, y, u, colors[1]);
  }
  ctx.globalAlpha = 1;
}

async function express(g, targets, strike) {
  const { me } = g, p = me.pose, restore = costume(me), colors = starlightOf(me);
  const bag = postbag(me), letters = targets.map((foe, i) => recipient(foe, i, targets.length, bag));
  const dir = Math.sign(targets[0]?.x - me.x) || 1, lines = routes(me, letters);
  let ms = 0, delivered = false;
  const scene = { kind: 'express', owner: me, draw(now) {
    sky(part(ms, 950, 680) * (1 - part(ms, HIT + 220, 1050)), ms, colors);
    if ((ms >= 890 && ms < 1110) || (ms >= 3030 && ms < 3250)) {
      const k = part(ms, ms < 1400 ? 890 : 3030, 220), s = me.s;
      const x = me.x + dir * 22 * s * (ms < 1400 ? k : 1 - k);
      for (let i = 0; i < 3; i++) {
        const y = me.y - (2 + 4 * i) * s;
        bar(me.x, y, x, y, s, colors[i], colors[1]);
      }
      star(x, me.y - 5 * s, s * 2 * wave(k), colors[1]);
    }
    traces(lines, ms, colors);
    for (const letter of letters) {
      if (!letter.here()) continue;
      letter.react(ms);
      if (ms >= KNOT && !delivered) incoming(letter, ms, now, colors);
      if (letter.taken) land(me, letter, ms, now, colors);
    }
  }, drawFront() {
    if (ms > 3450 && ms < 5310) lace(me, ms, -dir);
  } };
  props.add(scene);
  try {
    await animate(END, g, t => {
      ms = t * END;
      const yawns = ms > 280 && ms < 920, tying = ms > 3300 && ms < 5390;
      const knot = part(ms, KNOT - 120, 120), bend = easeOut(part(ms, 3300, 300)) * (1 - easeOut(part(ms, 5220, 230)));
      setShape(me, yawns ? 'tall' : tying ? 'sideSquash' : ms >= 960 && ms < 6000 ? 'side' : 'normal',
        ms >= 960 && ms < 6000 ? 'side' : 'front', -dir);
      p.eyes = yawns || ms > 7800 ? 'closed' : tying ? 'down' : dir > 0 ? 'right' : 'left';
      p.armR = yawns ? 'up' : tying ? 0.48 + 0.39 * Math.sin(ms / 94) + knot : 'side';
      p.armL = yawns ? 'head' : ms > 7800 ? 'up' : 'side';
      p.grip = ms > 910 && ms < 5800 ? 'none' : null;
      p.legs = tying ? 'none' : 'stand';
      me.rot = -dir * (yawns ? 0.11 : bend * (0.5 + 0.04 * Math.sin(ms / 94) - knot * 0.43));
      me.alpha = ms >= 960 && ms < 3100 ? 0 : 1;
      if (!delivered && ms >= HIT) {
        delivered = true;
        for (const letter of letters) {
          letter.react(HIT);
          letter.release(false); letter.done = true;
          letter.taken = strike(letter.foe) && !letter.gone;
        }
      }
    });
  } finally {
    props.delete(scene);
    bag.forget();
    for (const letter of letters) letter.release(true);
    restore();
  }
}

// In a clash he stays visible. He sends the light out of his staff, then turns away
// to do up his sandal while the parcel catches up with the end of the last thread.
const HELD = 4560;
async function comes(g, foe, hold) {
  const { me } = g, p = me.pose, dir = Math.sign(foe.x - me.x) || 1, restore = costume(me);
  const aim = before(foe, me), colors = starlightOf(me), bag = postbag(me), u = unit();
  const lines = routes(me, [{ foe: aim, here: () => true }]);
  let ms = 0;
  const scene = { kind: 'express', owner: me, draw(now) {
    sky(part(ms, 300, 600), ms, colors);
    traces(lines, 700 + ms * 0.88, colors);
    if (ms < HELD - 800) return;
    const k = part(ms, HELD - 800, 800), y = lerp(-2 * u, aim.y, easeInOut(k));
    const x = lerp(me.x, aim.x, easeOut(k));
    boxAt(bag, x, y, u, -0.22 + 0.28 * Math.sin(now / 118), now, bank(x, aim.y, u));
    star(x, y, u, colors[2]);
  }, drawFront() {
    if (ms > 2500 && ms < 3860) lace(me, ms + 1100, -dir);
  } };
  props.add(scene);
  try {
    setShape(me, 'side', 'side', dir);
    await animate(HELD, g, t => {
      ms = t * HELD;
      if (ms < 2250) {
        const k = easeOut(part(ms, 0, 600));
        holdAt(me, 1.7 * k, lerp(carryAngle(me), 0.24, k));
        me.rot = -dir * k * 0.15; p.eyes = 'up';
      } else {
        const tie = easeOut(part(ms, 2250, 470)) * (1 - easeOut(part(ms, 3600, 250)));
        setShape(me, tie ? 'sideSquash' : 'side', 'side', tie ? -dir : dir);
        p.eyes = tie ? 'down' : 'wide'; p.grip = tie ? 'none' : null;
        p.armR = tie ? 0.45 + 0.34 * Math.sin(ms / 86) : 'side'; p.wrist = 0;
        me.rot = -dir * 0.52 * tie;
      }
    });
    await hold.until(g, () => ({ x: aim.x, y: aim.y }), () => {
      props.delete(scene);
      hold.leaves(snared(me, colors, clockNow()));
    });
    const trip = clockNow();
    p.grip = 'none'; p.eyes = 'wide'; p.armL = p.armR = 'up';
    await hold.struck(g, () => {
      const t = part(clockNow(), trip, 370);
      p.legs = t < 0.8 ? 'spread' : 'stand';
      me.rot = dir * (0.94 * wave(t) - 0.19 * wave(t * 2));
    });
  } finally { props.delete(scene); bag.forget(); restore(); }
}

// Only a rolled-up blind over him and a single strand across his ankle survive the touch.
function snared(me, colors, start) {
  const { s, x, y } = me;
  return { kind: 'snag', owner: me, drawFront(now) {
    const k = easeOut(part(now, start, 420)), fade = part(now, start + 310, 260);
    if (fade === 1) return;
    const { ctx } = env, top = Math.max(s * 2, y - 45 * s);
    ctx.globalAlpha = 1 - fade;
    for (let i = 0; i < 10; i++) {
      const at = lerp(y - (18 + 2.5 * i) * s, top, k);
      bar(x - 16 * s, at, x + 16 * s, at - 2 * s * (1 - k), s, colors[i % 3]);
    }
    bar(x - 17 * s, y - 2 * s, x + 17 * s, y - 2 * s, s, colors[1], colors[2]);
    star(x, y - 2 * s, s, colors[2]); ctx.globalAlpha = 1;
  } };
}

// Fly on one corner so both wings clear the floor. Up against the ceiling,
// roll onto the leading side instead, keeping the very same corner on course.
export const parcelRoll = (y, size, dir) => dir * lerp(-Math.PI / 2, 0.14, part(y, 3 * size, 34 * size));

async function through(g, from, foe, hit) {
  const { me } = g, dir = Math.sign(foe.x - me.x) || 1, restore = costume(me);
  const bag = postbag(me), colors = starlightOf(me), u = unit(), angle = carryAngle(me);
  let burst = 0;
  const packet = { kind: 'wingedParcel', owner: me, drawFront(now) {
    const { ctx } = env, at = packet.head;
    if (!at) {
      const hand = fist(me);
      star(hand.x, hand.y - 5 * me.s, me.s, colors[2]); return;
    }
    const { x, y, t } = at;
    if (burst) {
      ctx.save(); ctx.globalAlpha = 1 - burst * burst;
      for (let i = 0; i < 9; i++) {
        const a = i * Math.PI / 8, r = (9 + i % 2 * 9) * easeOut(burst) * u;
        const X = x + r * Math.cos(a), Y = y - r * Math.sin(a) * (y < 20 * u ? -1 : 1);
        if (i % 2) blit(feather, X, Y, round(u / 2), now, me.look);
        else star(X, Y, u, colors[2]);
      }
      ctx.restore(); return;
    }
    const size = Math.max(1, round(u * (0.15 + 0.85 * easeInOut(t / 2))));
    ctx.save(); ctx.translate(round(x), round(y)); ctx.rotate(parcelRoll(y, size, dir));
    for (let i = -3; i <= 3; i++) {
      const a = (i * 2 - 10) * size;
      bar(-dir * size * 15, a, -dir * size * (39 + (i % 2 ? 9 : 0)), a, size, colors[Math.abs(i)], colors[1]);
    }
    delivery(bag, -dir * 12 * size, 0, size, -0.25 + 0.26 * Math.sin(now / 63), now);
    star(0, 0, size, colors[1]); ctx.restore();
  } };
  props.add(packet);
  try {
    setShape(me, 'side', 'side', dir);
    me.pose.eyes = 'wide';
    await animate(370, g, t => {
      me.rot = -dir * 0.23 * t;
      holdAt(me, 1.8 * t, lerp(angle, 0.3, t));
    });
    await from.comes(g);
    await animate(90, g, t => {
      me.rot = dir * lerp(-0.23, 0.22, t);
      holdAt(me, 1.8, lerp(0.3, Math.PI / 2, t));
    });
    await flies(g, fist(me), from, foe, at => { packet.head = at; }, hit);
    await animate(320, g, t => {
      burst = t;
      me.rot = dir * 0.22 * (1 - t);
      holdAt(me, 1.8 * (1 - t), lerp(Math.PI / 2, angle, t));
    });
  } finally { props.delete(packet); bag.forget(); restore(); }
}

export default { label: 'Special delivery', ultra: express, meets: { lands: HELD, clash }, comes, through };
