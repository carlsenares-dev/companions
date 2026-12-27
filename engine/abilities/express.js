// Hermes takes the long way round. The forty straight runs of his sandal lace hang in the sky
// until he pulls the knot. The last delivery rides down on the very wings he traced.
import { env, animate, clamp, easeOut, easeInOut, lerp, hash } from '../core.js';
import { cast, setShape, spotPoint } from '../companion.js';
import { floorY } from '../world.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import { sprite, blit, mirror } from '../pixels.js';
import { starlightOf } from './starlight.js';
import { middleOf } from './godsclash.js';

const KNOT = 4850, HIT = 6310, END = 9200;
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
.YWWvvVWWWWWWwwvb........
..YWwwwwwwvvbbb..........
...gbvvvvbbb.............
.....bbbb................
`.replace('V', 'v'), ink, 10, -31);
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
const unit = () => Math.max(1, round(Math.min(floorY() / 66, env.W / 85)));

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

function delivery(me, x, y, size, flap, now) {
  const { ctx } = env;
  ctx.save(); ctx.translate(round(x), round(y));
  for (const [i, side] of [-1, 1].entries()) {
    ctx.save(); ctx.translate(side * 10 * size, -14 * size); ctx.rotate(side * flap);
    blit(wings[i], -side * 10 * size, 14 * size, size, now, me.look); ctx.restore();
  }
  blit(parcel, 0, 0, size, now, me.look);
  ctx.restore();
}

function lace(me, ms, side) {
  const { ctx } = env, s = me.s, x = me.x + side * 4 * s, y = me.y;
  const pull = easeOut(part(ms, KNOT - 125, 125)), loose = 1 - part(ms, KNOT, 200);
  blit(shoes[side > 0 ? 1 : 0], x, y, s, ms, me.look);
  for (const d of [-1, 1]) {
    const reach = 2 + loose * (2 + 5 * pull + Math.sin(ms / 96 + d));
    bar(x, y - 3 * s, x + d * reach * s, y - (4 + loose * 3) * s, s, '#F54532', '#FFAB31');
    ctx.fillStyle = '#FFF3B5'; ctx.fillRect(round(x + d * reach * s), round(y - (4 + loose * 3) * s), s, s);
  }
  if (pull) star(x, y - 3 * s, s * (1 + loose), '#FFC934');
}

// Out and back along each primary feather. Eight more darts pass through the recipients.
function routes(me, letters) {
  const W = env.W, H = floorY(), lines = [];
  const point = (side, x, y) => ({ x: (0.5 + side * x) * W, y: y * H });
  const add = (a, b, faint = false) => lines.push({ a, b, faint });
  for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
    const root = point(side, 0.018 + i * 0.006, 0.34 + i * 0.069);
    const tip = point(side, 0.493 - i * i * 0.008, 0.043 + i * 0.124);
    add(root, tip); add(tip, point(side, 0.16 - 0.019 * i, 0.34 + i * 0.082));
  }
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1, letter = letters[i % letters.length];
    const start = i ? point(side, 0.5, 0.1 + 0.109 * i) : middleOf(me);
    const aim = () => letter?.here() ? middleOf(letter.foe) : point(-side, 0.25, 0.8);
    add(start, aim, true); add(aim, point(-side, 0.5, 0.82 - 0.104 * i), true);
  }
  return lines;
}

function traces(lines, ms, colors) {
  const { ctx } = env, u = Math.max(1, round(floorY() / 230)), progress = (ms - 1400) / 42;
  lines.forEach(({ a, b, faint }, i) => {
    const k = clamp(progress - i, 0, 1), fire = part(ms, KNOT + i * 8, 70);
    if (!k || ms > KNOT + i * 8 + 370) return;
    const A = typeof a === 'function' ? a() : a, B = typeof b === 'function' ? b() : b;
    const x = lerp(A.x, B.x, k), y = lerp(A.y, B.y, k), hot = 1 - clamp(progress - i - 1, 0, 2) / 2;
    const tail = part(ms, KNOT + i * 8 + 100, 270);
    ctx.globalAlpha = (1 - tail) * (faint && !fire && !hot ? 0.42 : 1);
    bar(lerp(A.x, x, tail), lerp(A.y, y, tail), x, y, round(u * (1 + hot + fire)),
      colors[fire || hot ? 0 : i % 2 ? 2 : 1], i % 2 ? '#E47917' : colors[2]);
    if (hot || fire || !faint) star(x, y, u * (1 + hot * 2 + fire), colors[1]);
  });
  ctx.globalAlpha = 1;
}

// The box punches a fan of gold out of the ground, bounces and leaves the delivery slip.
function land(me, letter, ms, now, colors) {
  const { ctx } = env, t = ms - HIT, u = letter.size, x = letter.x, y = letter.top;
  if (t < 680) {
    const k = easeOut(part(t, 0, 680));
    ctx.globalAlpha = 1 - k;
    for (let i = 0; i < 23; i++) {
      const a = i * Math.PI / 22, r = (28 + 43 * hash(i, 2, 3)) * u, d = Math.cos(a) * r, h = Math.sin(a) * r;
      bar(x + d * k * k, y - h * k * k, x + d * k, y - h * k, u, colors[i % 3], '#FD9E30');
      star(x + d * k, y - h * k, u * 0.7, colors[(i + 1) % 4]);
    }
  }
  if (t < 1080) {
    const b = part(t, 0, 510), up = part(t, 540, 540);
    ctx.globalAlpha = 1 - up * up;
    delivery(me, x, y - (wave(b) * 7 + up * up * 80) * u, u, 0.5 * (1 - b) + 0.35 * Math.sin(t / 73), now);
  }
  ctx.globalAlpha = 1;
  if (t < 450) return;
  const k = easeOut(part(t, 450, 470)), end = part(t, 2170, 550), s = Math.max(2, round(u * 0.55));
  const X = clamp(x + letter.side * u * (17 * k + 2 * Math.sin(t / 190)), 7 * s, env.W - 7 * s);
  const Y = lerp(y - 10 * u, letter.y - 6 * s, k * k) - wave(k) * 16 * u;
  ctx.save(); ctx.globalAlpha = 1 - end; ctx.translate(round(X), round(Y)); ctx.rotate(0.35 * Math.sin(t / 180) * (1 - k));
  blit(slip, 0, 0, s, now, me.look);
  if (t > 1300) {
    const sign = part(t, 1300, 480), path = [[-1, 1], [0, 0], [1, 2], [2, 1], [3, 2], [5, 0]];
    for (let i = 0; i < path.length * sign; i++) {
      ctx.fillStyle = '#27386D'; ctx.fillRect(path[i][0] * s, path[i][1] * s, s, s);
    }
    if (sign < 1) star(sign * 6 * s, 0, s, colors[2]);
  }
  ctx.restore();
}

// The duel's awe and cheering run alongside this. Put the expression on last, just before
// everyone is painted. Don't hang on to a recipient who has started something else.
function recipient(foe, i, count) {
  const gen = foe.gen, own = foe.pose, { eyes, armL, armR, legs } = own;
  const { rot, rotAround, jump } = foe;
  const letter = {
    foe, size: Math.max(1, round(unit() * (count === 1 ? 1 : i ? 0.39 : 0.78))),
    here() {
      if (gen !== foe.gen || foe.held || !cast.includes(foe) || foe.alpha < 0.5) letter.gone = true;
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
      const height = Math.max(foe.shape.bh + foe.shape.leg, -(foe.rig?.hatTop ?? 0), -(foe.rig?.top ?? 0)) * foe.s;
      const lift = Math.min(env.H * 0.43, Math.max(0, pt.y - height - 4 * foe.s));
      const dx = side * env.W * 0.075 * (z + 0.85 * wave(k));
      foe.x = lerp(pt.x, clamp(pt.x + dx, half, env.W - half), wave(k) ** 0.5);
      foe.y = pt.y - lift * (easeOut(k) - 0.07 * Math.abs(z)) * (1 - fall);
      foe.rotAround = 'center'; foe.rot = side * (0.78 * z + 0.13 * wave(k));
      foe.jump = 0; own.legs = 'spread';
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

function incoming(me, letter, ms, now, colors) {
  const { foe, size: u, side, top } = letter, x = foe.x;
  if (ms < KNOT + 980) {
    const k = part(ms, KNOT, 960) * 5, beat = k % 1;
    const d = (Math.floor(k) % 2 ? 1 : -1) * side;
    const y = middleOf(foe).y;
    bar(x - d * u * 24 * (1 - beat), y + u * 9 * (1 - beat), x, y, 2 * u, colors[1], colors[2]);
    star(x - d * u * 3, y, u * (1 + wave(beat)), colors[0]);
    return;
  }
  const drop = part(ms, HIT - 480, 480), y = lerp(-2 * u, top, easeInOut(drop));
  for (let i = -4; i <= 4; i++) bar(x + i * 2 * u, 0, x + i * 2 * u, y - 16 * u, u, colors[Math.abs(i) % 3], colors[2]);
  delivery(me, x, y, u, -0.38 + 0.45 * drop, now);
}

function costume(me) {
  const { alpha, rot, target, view, face } = me, shape = { ...me.shape }, pose = { ...me.pose };
  return () => { Object.assign(me, { alpha, rot, target, view, face, shape }); Object.assign(me.pose, pose); };
}

async function express(g, targets, strike) {
  const { me } = g, p = me.pose, restore = costume(me), colors = starlightOf(me);
  const letters = targets.map((foe, i) => recipient(foe, i, targets.length));
  const dir = Math.sign(targets[0]?.x - me.x) || 1, lines = routes(me, letters);
  let ms = 0, delivered = false;
  const scene = { kind: 'express', owner: me, draw(now) {
    const { ctx } = env;
    ctx.globalAlpha = 0.31 * part(ms, 950, 680) * (1 - part(ms, HIT + 220, 1050));
    ctx.fillStyle = '#100B37'; ctx.fillRect(0, 0, env.W, floorY()); ctx.globalAlpha = 1;
    traces(lines, ms, colors);
    for (const letter of letters) {
      if (!letter.here()) continue;
      letter.react(ms);
      if (ms >= KNOT && !delivered) incoming(me, letter, ms, now, colors);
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
    for (const letter of letters) letter.release(true);
    restore();
  }
}

export default { label: 'Special delivery', ultra: express };
