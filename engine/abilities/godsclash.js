// Two gods let their big attacks loose at the same time, and these crash into each other (engine/fights.js: clashOfGods).
// What the attacks share for it is here. Not an ability itself.
//
// An attack that can meet another one says so beside its ultra:
//   meets: { lands: 5300, colors: me => [light to dark, five of them], piece: [...rows], clash }
// `lands`: how long it takes until it is there (ms), so that both can begin in time (tools/gods-clash.test.mjs measures it).
// `piece`: a small thing that flies out of the crash, its letters the numbers of the colors.
// The target it's given then is a stand-in at the point between the two, in the air (meetingAt). It has a `meeting`, and with that
// an attack does three things differently: it waits for the other one right before its blow (inStep), nothing of it strikes the ground,
// and it holds against the other one (holds) until it is cut off, once the crash covers everything.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, tick, hash, easeOut, easeInOut } from '../core.js';
import { floorY } from '../world.js';
import { props } from '../stage.js';
import { sprite, square } from '../pixels.js';
import { inkAt } from '../ink.js';
import { hexToRgb } from '../color.js';
import * as fx from '../particles.js';
import { designOf, itemPx, drawTurned } from './weapons.js';

// ---------- the point between them ----------
// Everything an attack reads of a target, for one that isn't anybody. (No other field: tools/gods-clash.test.mjs.)
function meetingAt(A, B) {
  const { W, H, S } = env, shape = { bw: 8, bh: 8, leg: 0 }, x = clamp((A.x + B.x) / 2, 8 * S, W - 8 * S), y = Math.min(floorY() - 14 * S, H * 0.52);
  return { x, y, s: S, jump: 0, shape, meeting: { due: new Map(), at: null } };
}

// Right before the blow, which is there `ms` from now on: waits until both are so far, and gives back how long it may take now, so that both
// land in the same frame. idle(): what it does in every frame until then.
export async function inStep({ meeting: M }, ms, g, idle = () => {}) {
  M.due.set(g.me, ms);
  while (M.due.size < 2) { await tick(g); idle(); }
  M.at ??= clockNow() + Math.max(...M.due.values());
  while (clockNow() < M.at - ms) { await tick(g); idle(); }
  return Math.max(1, M.at - clockNow());
}
// Against the other one, until it's cut off.
export async function holds(g, idle) { for (;;) { await tick(g); idle(); } }

// ---------- the crash ----------
const RAINBOW = ['#FF5D5D', '#FF9A3D', '#FFE04A', '#5FD16B', '#3FB4FF', '#A66BFF'], GOLD = ['#FFF6CF', '#FFE680', '#FFC93C', '#F4A81E'];
const TURN = 256, RAYS = 26;                       // how fine the angles are, and how many rays it has
const GROWS = 430, OPENS = 330, GONE = 1250;       // ms from the burst until it is at its largest, until it opens from the middle, until all of it is gone
const PRESS = 720, DRAWN_IN = 130;          // ms both press against each other, and the last of it, as it all draws together
const dot = (hex, alpha = 255) => { const [r, g, b] = hexToRgb(hex); return ((alpha << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0; };

// The crash at `at`, between A and B, a prop of nobody's: first a ball of light that swells where the two press (press), then all at
// once (burst) as large as the screen, half in the colors of one and half in those of the other, turning into each other, gold between
// them and a rainbow running out ahead; and it opens from the middle (open) and is gone. `wins`: whose colors get the better of it (or null).
// All of it is worked out in squares, `u` screen pixels each, on one small picture that goes on the screen enlarged.
function crashOf(at, A, B, looks, wins) {
  const { W, H } = env, u = Math.max(2, Math.round(Math.max(H / 150, W / 300))), cols = Math.ceil(W / u), rows = Math.ceil(H / u), n = cols * rows;
  const canvas = document.createElement('canvas');
  canvas.width = cols; canvas.height = rows;
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(cols, rows), dots = new Uint32Array(image.data.buffer);
  const left = A.x < at.x || (A.x === at.x && B.x >= at.x) ? A : B, own = [left, left === A ? B : A].map(me => looks.get(me).colors.map(c => dot(c)));
  const gold = GOLD.map(c => dot(c)), bow = RAINBOW.map(c => dot(c)), mid = [at.x / u, at.y / u];
  // How far each square is from the middle, in which direction, and how rough it is there: worked out once.
  const far = new Float32Array(n), way = new Uint8Array(n), rough = new Float32Array(n);
  for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
    const dx = c + 0.5 - mid[0], dy = r + 0.5 - mid[1];
    far[i] = Math.hypot(dx, dy); way[i] = Math.floor((Math.atan2(dy, dx) / (2 * Math.PI) + 1) * TURN) % TURN; rough[i] = hash(c >> 1, r >> 1, 7) - 0.5;
  }
  const spike = Float32Array.from({ length: TURN }, (_, k) => { const v = k / TURN * RAYS, i = Math.floor(v), tall = 0.55 + 0.45 * hash(i % RAYS, 3, 9); return tall * (1 - Math.abs(2 * (v - i) - 1)); });
  const cosine = Float32Array.from({ length: TURN }, (_, k) => Math.cos(k / TURN * 2 * Math.PI));
  const corner = Math.max(...[0, cols].flatMap(c => [0, rows].map(r => Math.hypot(c - mid[0], r - mid[1])))), them = Math.max(...[A, B].map(me => Math.hypot(me.x - at.x, me.y - at.y) / u)) + 30 * env.S / u;
  const most = Math.max(1.18 * corner, 1.45 * them), ahead = wins ? (wins === left ? 1 : -1) : 0;
  const crash = { kind: 'crash', owner: null, alpha: 1, pressed: Infinity, burstAt: Infinity, opened: false, dark: 0,
    // How long after the burst it covers both of them, wherever they are.
    get covers() { return GROWS * (1 - Math.sqrt(1 - Math.min(0.99, them / (0.76 * most)))) + 40; },
    // (In front of everything the two attacks have in front of the companions.)
    press() { crash.pressed = clockNow(); props.delete(crash); props.add(crash); },
    burst() {
      crash.burstAt = clockNow();
      const S = env.S, high = env.H / S;
      for (const [k, me] of [left, left === A ? B : A].entries()) {
        const { colors, piece } = looks.get(me), side = k ? 1 : -1;
        const art = sprite(piece.join('\n'), Object.fromEntries(colors.map((c, i) => [i, c])), -(piece[0].length >> 1), -(piece.length >> 1));
        for (let i = 0; i < 13; i++) fx.emit({ kind: 'sprite', art, x: at.x + side * rand(0, 6) * S, y: at.y, vx: side * rand(0.05, 1) * W * 0.42, vy: -rand(0.2, 1.05) * high * S, g: 1.5 * high * S, life: rand(1300, 2100), scale: Math.max(1, Math.round(S * rand(0.8, 1.7))) });
        for (let i = 0; i < 30; i++) fx.emit({ kind: 'square', x: at.x, y: at.y, vx: side * rand(-0.1, 1) * W * 0.5, vy: -rand(-0.2, 1.1) * high * S, g: 1.3 * high * S, life: rand(1000, 1800), size: rand(0.8, 2.2), color: colors[i % 4], shrink: true, fade: 1 });
      }
    },
    open() { crash.opened = true; },
    // Gold and every color come down on everything afterwards.
    rain() {
      const S = env.S;
      for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: rand(0, W), y: rand(-0.05, 0.6) * H, vx: rand(-4, 4) * S, vy: rand(4, 12) * S, g: 5 * S, life: rand(1200, 2200), size: rand(0.5, 1), color: pick(i ? GOLD : RAINBOW), fade: 1 });
      if (Math.random() < 0.35) fx.star(rand(0.05, 0.95) * W, rand(0.05, 0.8) * H, 620, { color: pick(GOLD), core: '#FFFFFF', unit: Math.max(1, Math.round(S * 0.8)) });
    },
    draw(now) {
      const { ctx: to } = env, a = to.globalAlpha;
      if (crash.opened) {
        const dark = 0.28 * clamp(1 - (now - crash.burstAt - OPENS) / 900, 0, 1);
        if (dark > 0) { to.globalAlpha = a * dark; to.fillStyle = '#120E22'; to.fillRect(0, 0, W, H); to.globalAlpha = a; }
        paint(now);
      }
    },
    drawFront(now) { if (!crash.opened) paint(now); },
  };
  const front = new Float32Array(TURN), hole = new Float32Array(TURN);
  function paint(now) {
    const ms = now - crash.burstAt, before = now - crash.pressed;
    if (before < 0 || !(before < Infinity) || ms > GONE) return;
    const bursts = ms >= 0, t = before / PRESS;
    // How far out it is, and how far it is open again from the middle.
    const last = clamp((before - PRESS + DRAWN_IN) / DRAWN_IN, 0, 1), swell = rows * (0.05 + 0.13 * easeOut(clamp(t * 1.15, 0, 1))) * (1 + 0.09 * Math.sin(now / 38));
    const R = bursts ? lerp(rows * 0.05, most, easeOut(clamp(ms / GROWS, 0, 1))) : swell * (1 - 0.85 * easeInOut(last));
    const open = bursts ? most * 1.12 * clamp((ms - OPENS) / (GONE - OPENS), 0, 1) ** 1.35 : 0, ring = bursts ? most * 1.25 * clamp((ms - 60) / 620, 0, 1) ** 0.8 : -1, thick = Math.max(6, rows * 0.085);
    const spin = Math.floor(now / 1000 * TURN * (bursts ? 0.16 : 0.55)), flicker = Math.floor(now / 45), twist = 0.42 * TURN;
    // (It rocks to and fro while they press; then the colors of the one who has the better of it take over.)
    const lean = bursts ? ahead * 1.25 * easeInOut(clamp((ms - 330) / 560, 0, 1)) : 0.35 * Math.sin(before / 95) * (1 - last), heart = bursts ? lerp(0.42, 0.1, clamp(ms / 300, 0, 1)) : 0.42;
    for (let k = 0; k < TURN; k++) {
      const ray = spike[(k + (bursts ? 0 : spin)) % TURN], wild = hash(k >> 2, flicker, 5) * 0.05;
      front[k] = R * (bursts ? 0.76 + 0.24 * ray + wild : 0.55 + 0.65 * ray + 2 * wild);
      hole[k] = open * (0.86 + 0.2 * spike[(k + 5) % TURN] + wild);
    }
    dots.fill(0);
    const reach = Math.max(R * 1.3, ring) + 2, r0 = Math.max(0, Math.floor(mid[1] - reach)), r1 = Math.min(rows, Math.ceil(mid[1] + reach)), c0 = Math.max(0, Math.floor(mid[0] - reach)), c1 = Math.min(cols, Math.ceil(mid[0] + reach));
    for (let r = r0; r < r1; r++) for (let c = c0, i = r * cols + c0; c < c1; c++, i++) {
      const d = far[i], k = way[i], out = ring - d + rough[i] * 2;
      if (out >= 0 && out < thick) { dots[i] = out < thick * 0.1 ? gold[0] : bow[Math.min(5, Math.floor((out / thick - 0.1) / 0.9 * 6))]; continue; }
      if (d > front[k] || d < hole[k] + rough[i] * open * 0.3) continue;
      const v = d / front[k], w = v + rough[i] * 0.09, rim = open > 0 && d < hole[k] * 1.07 + 2;
      if (rim || w < heart) { dots[i] = gold[rim || w > heart * 0.72 ? (rough[i] > 0 ? 1 : 2) : 0]; continue; }
      const s = -cosine[(k + Math.floor(v * twist) + TURN - (spin >> 1) % TURN) % TURN] + lean, seam = Math.abs(s);
      if (seam < 0.13) { dots[i] = seam < 0.05 ? gold[0] : gold[rough[i] > 0 ? 1 : 2]; continue; }
      const one = own[s > 0 ? 0 : 1], ray = spike[(k + 3) % TURN] > 0.42 ? 0 : 1;
      dots[i] = one[Math.min(4, (w > 0.9 ? 3 : w > 0.68 ? 2 : w > 0.4 ? 1 : 0) + ray)];
    }
    ctx.putImageData(image, 0, 0);
    const to = env.ctx;
    to.save(); to.imageSmoothingEnabled = false;
    to.drawImage(canvas, 0, 0, cols * u, rows * u);
    to.restore();
  }
  props.add(crash);
  return crash;
}

// While they press (each frame): sparks off the point between them, to the side each comes from.
function sparksOff(at, A, B, looks) {
  const S = env.S;
  for (const me of [A, B]) {
    const side = Math.sign(me.x - at.x) || (me === A ? -1 : 1), { colors } = looks.get(me);
    for (let i = 0; i < 2; i++) fx.emit({ kind: 'square', x: at.x + rand(-4, 4) * S, y: at.y + rand(-4, 4) * S, vx: side * rand(10, 95) * S, vy: rand(-70, 45) * S, g: 90 * S, life: rand(260, 560), size: rand(0.6, 1.3), color: i ? pick(GOLD) : colors[Math.floor(rand(0, 3))], shrink: true, fade: 1 });
  }
}

// ---------- who has won ----------
// Down on one knee, toward `toward`: the leg that stands in front of it, and its weapon upright in the ground beside that. One without a side
// view (Clawd) goes down on its front legs, and the two at its back still stand (`lift`: how far up its middle is then, its pixels).
// `k`: how far down it is (0 to 1), which the weapon comes down with.
const LEANS = 0.2;                          // how far it leans, down there (radians)
function kneeOf(me, toward, weapon) {
  const s = me.s, side = me.view === 'side', { body } = designOf(me), { legs } = body, own = side && legs?.sideArt, drawn = own || legs?.art, art = drawn && !Array.isArray(drawn[0]) ? drawn : null, wide = art ? art[0].length : 1;
  const leg = legs?.style === 'none' ? [] : [0, 1].flatMap(r => Array.from({ length: wide }, (_, c) => {
    const row = Math.min(r, (art?.length ?? 1) - 1);
    return square(toward < 0 ? wide - 1 - c : c, r, art ? `@${art[row][c]}` : '@body', art ? inkAt(body, own ? 'legSide' : 'leg', c, row) : undefined);
  })).filter(([, , tag]) => tag !== '@.');
  const half = me.shapes[side ? 'side' : 'normal'].bw / 2, lift = side ? 0 : half * Math.sin(LEANS);
  const item = weapon ? itemPx(me, weapon) : [], low = Math.max(0, ...item.map(([, r]) => r));
  const knee = { kind: 'knee', owner: me, alpha: 1, k: 0, weapon: item.length > 0, leans: LEANS, lift,
    get hand() { return { x: me.x + toward * (half + 3) * s, y: me.y - (low - 1) * s }; },
    draw(now) {
      if (knee.k > 0 && item.length) drawTurned(item, knee.hand.x, knee.hand.y - 5 * s * (1 - knee.k), s, 0, me.look, now);
      if (knee.k > 0 && !side && leg.length) for (const at of [1.5, 3.5]) drawTurned([[0, 0, '@body'], [0, 1, '@body'], [0, 2, '@body']], me.x - toward * (half - at) * s, me.y - 2.5 * s, s, 0, me.look, now);
    },
    drawFront(now) { if (knee.k > 0.5 && side) drawTurned(leg, me.x + toward * (half - 1) * s - (wide / 2 - 0.5) * s, me.y - 1.5 * s, s, 0, me.look, now); },
  };
  props.add(knee);
  return knee;
}

// Behind the one that has won: rays of gold, slowly turning, under a rainbow, from the ground it stands on. `k`: how far it is out (0 to 1).
const GLORY = 27;                           // how far out it goes, its pixels
function gloryOf(me) {
  const canvas = document.createElement('canvas'), cols = 2 * GLORY + 1, rows = GLORY + 12, mid = GLORY, base = GLORY + 1;
  canvas.width = cols; canvas.height = rows;
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(cols, rows), dots = new Uint32Array(image.data.buffer);
  // (A glow, brightest around it and thinner further out, the rays a little brighter in it: so it stands out before them on any background.)
  const rays = [235, 160, 100, 50].map(v => dot(GOLD[2], v)), between = [200, 120, 65, 28].map(v => dot(GOLD[3], v)), bow = RAINBOW.map(c => dot(c)), tall = Math.round((me.shapes.normal.bh + me.shapes.normal.leg) / 2);
  const glory = { kind: 'glory', owner: me, alpha: 1, k: 0, draw(now) {
    if (glory.k <= 0) return;
    const s = me.s, R = (GLORY - 0.5) * easeOut(glory.k), foot = base + Math.min(tall, rows - base - 1), turn = now / 2600;
    dots.fill(0);
    for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
      const dx = c - mid, dy = r - base, d = Math.hypot(dx, dy);
      if (d > R || r >= foot) continue;
      if (d > R - 6) { dots[i] = bow[clamp(Math.floor(R - d), 0, 5)]; continue; }
      dots[i] = ((Math.atan2(dy, dx) / (2 * Math.PI) + 1 + turn) * 14 % 1 < 0.5 ? rays : between)[clamp(Math.floor((d - 7) / 4), 0, 3)];
    }
    ctx.putImageData(image, 0, 0);
    const to = env.ctx;
    to.save(); to.imageSmoothingEnabled = false;
    to.drawImage(canvas, Math.round(me.x - (mid + 0.5) * s), Math.round(me.y - foot * s), cols * s, rows * s);
    to.restore();
  } };
  props.add(glory);
  return glory;
}

// For whoever has the two of them meet (fights.js), who gets it with the attack: a website loads it with those who have one.
export const clash = { at: meetingAt, crash: crashOf, sparks: sparksOff, press: PRESS, knee: kneeOf, glory: gloryOf };
