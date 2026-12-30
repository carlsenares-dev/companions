// Ultracode, Clawd's last resort in a fight (fights.js calls ultra). It types one word and presses Enter, and the whole screen is its
// terminal: lines of code shoot across the sky. Up it goes, three times its size and in all colors, and its sunglasses drop onto its face.
// Windows pop open everywhere, in each of them a little one that types like mad, and what is over its head counts them: 1, 4, 16, 64, 256,
// 1024. All is done. Out they jump, and juggle whoever it is for up into the sky: one kicks it from below, one bumps into it, one has a
// tiny hammer, one throws curly brackets. Meanwhile all the others climb onto each other behind it, row by row, and are ONE Clawd as high as
// the screen, with the real one on its head. It opens its eyes. It lifts its arm. One blow, straight down. Done, and ticked off: the giant
// salutes, falls apart into little ones, and they all run home into Clawd. But for one, who is late.
// Whoever it is for may get away while they jump out of their windows (miss.js): then they all bump into each other where it was, and
// sit there on a heap, seeing stars. What is over Clawd's head says 404: not found. And they run home.
//
// ultra(g, targets, strike, slips): targets are the companions it's for (all of them are juggled at the same time), strike(target) is called as
// each lands on the ground, one right after the other.
//
// Every time in it is known as soon as the first window opens (plan), and where everybody is follows from the time alone (placed, whereIs).
// Its pictures are in ultraparts.js. Whoever is juggled is off its feet for real (holding): cut short, it falls from where it is.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, lerp, clamp, rand, readable, hash, Cancelled, easeOut, easeInOut } from '../core.js';
import { cast, landsOn, setShape, pulse } from '../companion.js';
import { baseOf, fallDown } from '../travel.js';
import { floorY, surfaceBelow } from '../world.js';
import { duelOn } from '../duel.js';
import { takeOff } from '../look-over.js';
import { props } from '../stage.js';
import { blendHex, lightness, toLab, fromLab } from '../color.js';
import { drawText, textWidth } from '../pixelfont.js';
import * as fx from '../particles.js';
import { popIn, drawPill, drawIcon } from './badge.js';
import { coat } from './paintover.js';
import { sized } from './crabparts.js';
import { footing, holding } from './footing.js';
import { emptyPlace, lastSeen } from './miss.js';
import { waysOut, impact, scatter, RAINBOW, LIGHT, GOLD, BACK, EDGE, INK, DONE, hueOf, crewSheet, DRESSED, PLAIN, thingColor, codeLines, windowPicture, WINDOW, sparkOf, OPEN, GOING, SPARKS, giantOf, GIANT } from './ultraparts.js';

const WORD = 'ULTRACODE';                      // (the same in every language: it's what one types)
const TICK = '#2FA45B', FLASH = ['#FFFFFF', '#FFF3A0', '#FFD84A'];
const OPENING = 1290, TYPING = 1680;           // ms the windows take to open, and until all that is in them is done
const FLY = 430, TOUCH = 80, OFF = 560;        // ms a little one takes from its window to whoever it is for, is there, and takes to get away
const JUGGLE = 2080, BOUNCE = 250;             // ms from the first hit to the last, and from one to the next of those that keep it up there then
const EARLY = 780, BUILD = 1150;               // ms the giant begins before the last hit, and takes to stand there
const SWING = 170, DOWN = 110, APART = 36;     // ms of its blow, of the way down, and at most from one who is struck to the next
const CRUMBLE = 520, HOME = 400;               // ms it takes to fall apart, and one takes back into Clawd
const BUMPED = 340, LATEST = 120, RUNS = 340;   // ms: from bumping into each other to where they sit then, until the last one runs home, and how long one runs
const NOBODY = 404;
const REST = -2.55, RAISED = -0.2, BACKWARD = -0.5, SALUTE = 0.86;       // the giant's arm, from straight up toward its other side (radians)
const KINDS = ['under', 'side', 'hammer', 'throw', 'head'];              // what they do, one wave after the other
const BRACKETS = [['.##', '.#.', '#..', '.#.', '.##'], ['##.', '.#.', '..#', '.#.', '##.']], HAMMER = ['####', '####', '.w..', '.w..', '.w..'];
const heightOf = c => (c.shape.bh + c.shape.leg) * c.s;
const curve = (a, b, c, t) => (1 - t) * (1 - t) * a + 2 * t * (1 - t) * b + t * t * c;
const part = (now, from, ms) => clamp((now - from) / ms, 0, 1);
const bump = v => (v <= 0 || v >= 1 ? 0 : Math.sin(Math.PI * v) * (1 - v));

function drawArt(rows, x, y, u, color) {
  rows.forEach((line, r) => [...line].forEach((ch, c) => { if (ch !== '.') { env.ctx.fillStyle = ch === 'w' ? '#C9A06B' : color; env.ctx.fillRect(Math.round(x) + c * u, Math.round(y) + r * u, u, u); } }));
}

// ---------- the word and the number ----------
// What it types, on a dark strip over its head: letter by letter (typed), all colors once it's whole. Then how many little ones there are
// (count), and the word again with a tick in front of it when it's done.
function typing(me, u, put) {
  const strip = { typed: 0, sent: Infinity, done: Infinity, gone: Infinity, count: 0, countAt: 0, draw(now) {
    const b = me.bbox, k = 1 - part(now, strip.gone, 200), done = now >= strip.done, counts = strip.count > 0 && !done;
    if (!b || k <= 0) return;
    const text = counts ? String(strip.count) : WORD, from = counts ? 15 : 8, w = textWidth(text) + from + 6, h = 9;
    const ctx = env.ctx, since = counts ? strip.countAt : done ? strip.done : strip.sent, up = Math.round(3 * (now < since ? 0 : 1 - part(now, since, 220)));
    const top = Math.min(me.y - me.jump + me.bob - heightOf(me), b.b), over = top - (h + 3) * u >= 2 || me.moving, x = Math.round(clamp((b.l + b.r) / 2 - w * u / 2, 2, Math.max(2, env.W - w * u - 2))), y = Math.round(over ? Math.max(2, top - (h + 3 + up) * u) : b.b + 3 * u);
    const box = (c, r, cw, ch, fill) => { ctx.fillStyle = fill; ctx.fillRect(x + c * u, y + r * u, cw * u, ch * u); }, a = ctx.globalAlpha;
    ctx.globalAlpha = a * k;
    box(1, 0, w - 2, h, EDGE); box(0, 1, w, h - 2, EDGE); box(1, 1, w - 2, h - 2, BACK);
    if (done) drawIcon(ctx, 'check', x + 2 * u, y + 2 * u, u, DONE);
    else if (counts) put('stand', PLAIN, x + 8 * u, y + 7 * u, u);
    else for (const [c, r] of [[0, 0], [1, 1], [2, 2], [1, 3], [0, 4]]) box(3 + c, 2 + r, 1, 1, INK);
    let c = from;
    const typed = counts ? text.length : strip.typed, whole = typed >= text.length;
    [...text].slice(0, typed).forEach((ch, i) => {
      drawText(ctx, ch, x + c * u, y + 2 * u, u, whole ? RAINBOW[hueOf(i * 1.3 - now / 70)] : '#FFE1D2');
      c += textWidth(ch) + 1;
    });
    if (!counts && now < strip.sent && (!whole || now % 260 < 130)) box(c, 2, 3, 5, INK);
    ctx.globalAlpha = a;
  } };
  return strip;
}

// ---------- where everything is going to be ----------
// The giant stands so that whoever is up in the sky is before it, beside one of its shoulders, under the arm that strikes it; with several
// it stands in the middle, and each of its arms has its share of them. Clawd is on its head from the beginning, before there is a giant.
function stageFor(me, foes, slips) {
  const { W, H } = env, s = me.s, base = floorY(), ink = Math.max(2, Math.round(readable() * 0.7)), big = clamp(3 * s, s, Math.max(s, Math.round(0.028 * H)));
  const G = Math.max(8, Math.min((base - 5 * big - 14 * ink) / (GIANT.h + GIANT.leg), W / 9.4)), top = base - (GIANT.h + GIANT.leg) * G, half = GIANT.w / 2, edge = Math.min(W / 2, 4.7 * G);
  // (With one as high up as that head, near the top of the screen, there is room between them, also once it has backed off a little.)
  const [foe] = foes, high = foe.y - heightOf(foe) < top + 2 * s, aside = high ? Math.max(1.3 * G, 6 * big + foe.shape.bw * foe.s / 2 + 12 * s) : 1.3 * G;
  const middle = foes.length > 1 ? W / 2 : clamp(foe.x + (foe.x < W / 2 ? 1 : -1) * aside, edge, W - edge);
  // (One on a window that may get away leaps off away from where Clawd stood. So until there is a giant, Clawd hovers on the near side of it,
  // its arms on the screen too, unless it would then be over one as high up as itself.)
  const room = (high ? 6 : 9) * big, hoverX = slips && foe.y < base ? clamp(foe.x - (Math.sign(foe.x - me.x) || 1) * aside, room, W - room) : middle;
  const order = [...foes].sort((a, b) => a.x - b.x), n = order.length, left = n > 1 ? clamp(order.filter(foe => foe.x < W / 2).length, Math.floor(n / 3), Math.ceil(2 * n / 3)) : foe.x < W / 2 ? 1 : 0;
  const shoulder = side => ({ x: middle + side * (half - 0.35) * G, y: top + GIANT.shoulder * G });
  const list = order.map((foe, i) => {
    const side = i < left ? -1 : 1, many = side < 0 ? left : n - left, k = side < 0 ? left - 1 - i : i - left;           // (k: from the middle outward)
    const off = n > 1 ? (many > 1 ? lerp(0.62, 3.15, k / (many - 1)) : 1.5) * G : clamp(Math.abs(foe.x - middle), 0.9 * G, 3.1 * G);
    const high = heightOf(foe), wide = foe.shape.bw * foe.s / 2, to = shoulder(side), sky = { x: middle + side * off, y: to.y + G + high / 2 + (many > 2 ? (k % 2 ? 0.45 : 0) * G : 0) };
    return { foe, gen: foe.gen, seen: lastSeen(foe), side, high, wide, sky, angle: Math.atan2(Math.abs(to.x - sky.x), to.y - (sky.y - high / 2)), hits: [], from: null, has: null, at: { x: foe.x, y: foe.y }, downAt: Infinity, landAt: Infinity, landed: false, struck: false, shone: -Infinity };
  });
  return { W, H, s, base, ink, big, G, top, middle, hoverX, shoulder, list };
}

// ---------- all of it together ----------
function crowd(me, foes, slips) {
  const stage = stageFor(me, foes, slips), { W, H, s, base, ink, big, G, middle, shoulder, list: hold } = stage, now0 = clockNow();
  const u = Math.max(1, Math.round(0.75 * s)), put = crewSheet(me, now0), strip = typing(me, ink, put), code = codeLines(), frame = windowPicture(), thin = Math.max(1, Math.round(H / 160));
  const giant = giantOf(me, put, G, now0), spark = sparkOf(11 * big), burst = sparkOf(Math.min(0.3 * H, 75 * s) * Math.max(0.55, hold.length ** -0.4), true);
  const S = { kind: 'ultracode', owner: me, aboveFloor: true, alpha: 1, strip, hold, crew: [], windows: [], giant, stage, u, dark: 0, light: 0, flow: 0, speed: 0, turn: REST, front: false, shake: 0, buildAt: Infinity, fullAt: Infinity,
    swingAt: Infinity, fallAt: Infinity, homeAt: Infinity, closeAt: Infinity, closes: 62, late: null };
  const heart = () => ({ x: me.x, y: me.y - me.jump + me.bob - heightOf(me) / 2 });
  const ahead = Array.from({ length: SPARKS }, () => burst.ahead);

  // The windows, all over the screen, each a little aside from its place; none where Clawd is.
  const rows = W * H < 5e5 ? 2 : 3, cols = rows === 2 ? 6 : 5, v = Math.max(1, Math.round(Math.min(W / 225, H / 126))), w = WINDOW.w * v, h = WINDOW.h * v, head = { x: stage.hoverX, y: stage.top };
  const cells = Array.from({ length: cols * rows }, (_, i) => ({ x: ((i % cols) + 0.5 + 0.44 * (hash(i, 1, 21) - 0.5)) / cols * W, y: 0.05 * H + (Math.floor(i / cols) + 0.5 + 0.5 * (hash(i, 2, 21) - 0.5)) / rows * 0.86 * H, i }));
  cells.sort((a, b) => Math.hypot(a.x - head.x, a.y - head.y) - Math.hypot(b.x - head.x, b.y - head.y));
  S.windows = cells.slice(1).sort((a, b) => hash(a.i, 3, 21) - hash(b.i, 3, 21)).map(({ x, y }) => ({ x: clamp(x, w / 2 + 2, Math.max(w / 2 + 2, W - w / 2 - 2)), y: clamp(y, h / 2 + 2, Math.max(h / 2 + 2, H - h / 2 - 2)), popAt: Infinity, emptyAt: Infinity }));
  // (Every third one opens half over the one before it, but not over who types there.)
  S.windows.forEach((one, i) => { const prev = S.windows[i - 1]; if (i % 3 === 2) Object.assign(one, { x: prev.x + (prev.x > W - w ? -0.45 : 0.45) * w, y: prev.y - h > 0 ? prev.y - 0.5 * h : prev.y + 0.75 * h }); });

  // When everything happens, from the moment the first window opens.
  S.plan = t0 => {
    S.windows.forEach((one, i) => { one.popAt = t0 + OPENING * (i / (S.windows.length - 1)) ** 0.62; });
    S.fullAt = t0 + TYPING;
    const first = S.fullAt + FLY + 20, add = one => { const win = S.windows[S.crew.length % S.windows.length]; S.crew.push({ n: S.crew.length, row: S.crew.length % DRESSED, win, ...one }); };
    const each = hold.length === 1 ? 30 : Math.max(5, Math.round((hold.length < 4 ? 36 : 40) / hold.length)), stay = hold.length === 1 ? 3 : hold.length < 4 ? 2 : 1;
    for (const [q, one] of hold.entries()) {
      for (let i = 0; i < each; i++) {
        // (Each wave does one thing, from both sides in turn. The first is always from below, the last ones come quicker.)
        const kind = KINDS[Math.floor(i * KINDS.length / each)], d = (i + q) % 2 ? 1 : -1, hit = { at: first + JUGGLE * (i / (each - 1)) ** 0.8 + q * 17, kind, d };
        one.hits.push(hit);
        add({ one, ...hit, hit, j: d * (0.25 + 0.5 * hash(i, q, 23)) });
      }
      for (let i = 0; i < stay; i++) add({ one, kind: 'keep', at: first + JUGGLE + 60 + i * BOUNCE + q * 17, d: i % 2 ? 1 : -1, j: stay === 1 ? 0 : (i - (stay - 1) / 2) * (stay > 2 ? 0.95 : 1.1), turn: i });
    }
    S.lastHit = first + JUGGLE; S.buildAt = S.lastHit - EARLY; S.standsAt = S.buildAt + BUILD; S.litAt = S.buildAt + 0.2 * BUILD;
    S.swingAt = S.standsAt + 640;
    // The arm passes one after the other of them.
    const end = Math.max(...hold.map(({ angle }) => angle)) + 0.4;
    S.armAt = t => (t < 1 ? lerp(BACKWARD, end, t ** 1.7) : end);
    let last = -Infinity;
    const apart = Math.min(APART, SWING / hold.length);      // (also the last of many falls while it still swings)
    for (const one of [...hold].sort((a, b) => a.angle - b.angle)) { last = one.downAt = Math.max(last + apart, S.swingAt + SWING * ((one.angle - BACKWARD) / (end - BACKWARD)) ** (1 / 1.7)); one.landAt = last + DOWN; }
    S.struckAt = last + DOWN;
    for (const k of S.crew) if (k.at - FLY < k.win.emptyAt) k.win.emptyAt = k.at - FLY - (k.kind === 'throw' ? 240 : 0);
  };

  // Nobody is at that place any more: all of them are there at once at `at`, and come down on a heap, as wide as there is room for.
  const escape = Math.sign(foes[0].x - me.x) || 1;
  S.misses = (place, at) => {
    // At window height they could cross the leap. Send them from the other side of the empty place.
    const windows = place.y < base ? S.windows.filter(win => (win.x - place.x) * escape <= 0) : S.windows;
    if (!windows.length) windows.push(S.windows.reduce((a, b) => (a.x - b.x) * escape < 0 ? a : b));
    const { x1 = 0, x2 = W } = (place.anchor && baseOf(place.anchor))?.geom() ?? {}, wide = 12 * u, left = Math.max(x1, 0), right = Math.min(x2, W), low = clamp(Math.floor((right - left) / wide), 3, 9), x = clamp(place.x, left + low / 2 * wide, Math.max(left + low / 2 * wide, right - low / 2 * wide)), seats = [];
    for (let row = 0; row < 3; row++) for (let i = 0; i < low - 3 * row; i++) seats.push({ x: x + (i - (low - 3 * row - 1) / 2) * wide + (hash(i, row, 27) - 0.5) * 3 * u, y: place.y - 6 * row * u });
    hold.length = 0; S.buildAt = Infinity;
    S.crew = seats.map((seat, i) => ({ n: i, row: i % DRESSED, win: windows[i % windows.length], kind: 'miss', at: at + i * 7, place, ...seat, up: rand(9, 20) * u, wait: hash(i, 4, 27) * LATEST,
      dx: (hash(i, 1, 27) - 0.5) * 16 * u, dy: 5 * u - hash(i, 2, 27) * Math.max(heightOf(place), 10 * u) }));
    for (const one of S.windows) one.emptyAt = 0;
  };

  // Where one that is juggled is (the middle of its feet), from the first hit on: every hit takes it a step further up, and aside for a moment.
  S.whereIs = (one, now) => {
    const { hits, from, sky, foe } = one, f = foe.s, n = hits.length;
    if (!from) return { x: foe.x, y: foe.y - (foe.jump || 0) };
    let up = 0, dx = 0, dy = 0;
    for (const { at, kind, d } of hits) {
      if (now < at) break;
      const t = now - at;
      up += easeOut(part(now, at, 200)) / n;
      if (kind !== 'under' && kind !== 'head') dx -= d * 11 * f * bump(t / 330);
      dy += (kind === 'under' ? -13 : kind === 'head' ? 7 : -4) * f * bump(t / 380);
    }
    if (now > S.lastHit) dy -= 7 * f * Math.abs(Math.sin(Math.PI * (now - S.lastHit) / BOUNCE)) * part(now, S.lastHit, 120);
    const q = { x: clamp(lerp(from.x, sky.x, up) + dx, one.wide + 3 * f, Math.max(one.wide + 3 * f, W - one.wide - 3 * f)), y: clamp(lerp(from.y, sky.y, up) + dy, Math.min(one.high + 3 * f, base), base) };
    if (now < one.downAt) return q;
    one.high0 ??= q;
    return { x: one.high0.x, y: lerp(one.high0.y, one.ground.y, part(now, one.downAt, DOWN)) };
  };

  // Where a little one touches it, by what it does.
  function spot(k) {
    const { one, d, j } = k, { x, y } = one.at, { wide, high } = one, within = v => clamp(v, 8 * u, Math.max(8 * u, W - 8 * u));
    if (k.kind === 'under') return { x: within(x + j * wide), y: y + 5 * u };
    if (k.kind === 'head') return { x: within(x + j * wide), y: y - high + u };
    if (k.kind === 'throw') return { x: within(x + d * (wide + 26 * u)), y: y - high * 0.35 + 2 * u };
    return { x: within(x + d * (wide + 5 * u)), y: y - high * (k.kind === 'hammer' ? 0.5 : 0.3) + 2 * u };
  }
  // The place of one now, how it stands, and how large: null while it isn't there. (front: before everyone.)
  const placed = (k, now) => {
    const lead = k.kind === 'throw' ? 240 : 0, start = k.at - lead - FLY;
    if (now < start || (k.one && !mine(k.one))) return null;
    const from = { x: k.win.x, y: k.win.y + 5 * v }, goal = () => {
      if (k.kind === 'miss') return { x: k.place.x + k.dx, y: k.place.y + k.dy };
      if (k.kind !== 'keep') return spot(k);
      const { x, y } = k.one.at, away = 9 * u * Math.abs(Math.sin(Math.PI * (now - k.at) / (3 * BOUNCE)));
      return { x: x + k.j * k.one.wide * 1.3, y: y + 5 * u + away };
    };
    if (now < k.at - lead) {
      const t = (now - start) / FLY, e = easeInOut(t), q = goal();
      return { x: curve(from.x, lerp(from.x, q.x, 0.4), q.x, e), y: curve(from.y, Math.min(from.y, q.y) - 14 * u, q.y, e), u: Math.round(lerp(v, u, Math.min(1, t * 1.5))), pose: t < 0.75 ? 'laugh' : k.kind === 'side' ? 'ram' : 'fly', front: true };
    }
    if (k.kind === 'miss') {
      const q = goal(), t = part(now, k.at, BUMPED), runs = easeInOut(part(now, S.homeAt + k.wait, RUNS)), c = heart();
      if (runs === 1) return null;
      if (runs) return { x: curve(k.x, lerp(k.x, c.x, 0.4), c.x, runs), y: curve(k.y, Math.min(k.y, c.y) - 8 * s, c.y + 2 * u, runs), u, pose: 'fly', front: true };
      if (t === 1) return { x: k.x, y: k.y + u, u, pose: 'sat', front: true, dizzy: k.n % 3 === 1 };
      return { x: lerp(q.x, k.x, t), y: lerp(q.y, k.y, t) - 4 * k.up * t * (1 - t), u, pose: Math.floor(now / 80 + k.n) % 2 ? 'laugh' : 'fly', front: true };
    }
    const leaves = k.kind === 'keep' ? S.swingAt - 60 : k.at + TOUCH;
    if (now < leaves) return { ...goal(), u, front: true, pose: k.kind === 'head' ? 'cheer' : k.kind === 'side' || ((k.kind === 'hammer' || k.kind === 'throw') && now >= k.at - 60) ? 'ram' : 'fly' };
    k.off ??= goal();
    // And away, in an arc, to where the giant is or stood.
    const t = (now - leaves) / OFF, way = Math.sign(k.off.x - k.one.at.x) || k.d, x = clamp(k.off.x + way * 30 * u, middle - 3.4 * G, middle + 3.4 * G);
    if (t >= 1) return null;
    return { x: curve(k.off.x, k.off.x + way * 26 * u, x, t), y: curve(k.off.y, k.off.y - 26 * u, base, t), u, pose: t < 0.6 ? 'laugh' : 'fly', front: t < 0.4 };
  };

  // Those who run in from both sides and climb up, while the giant grows.
  function builders(now, climbing) {
    const t0 = S.buildAt, g = Math.max(u, giant.u);
    if (!climbing) for (let i = 0; i < 30; i++) {
      const t = part(now, t0 - 260 + i * 34, 560), side = i % 2 ? 1 : -1;
      if (t <= 0 || t >= 1) continue;
      put(Math.floor(now / 70 + i) % 2 ? 'runA' : 'runB', i % DRESSED, lerp(side < 0 ? -8 * g : W + 8 * g, middle + side * 3.4 * G * hash(i, 1, 24), t), base - (Math.floor(now / 70 + i) % 2) * g, g);
    } else for (let i = 0; i < 26; i++) {
      const t = part(now, t0 + 60 + i * 40, 430);
      if (t > 0 && t < 1) put(Math.floor(now / 60 + i) % 2 ? 'fly' : 'laugh', i % DRESSED, middle + (hash(i, 2, 24) - 0.5) * 7.4 * G, base - giant.top * t, g);
    }
  }
  // What the giant falls apart into, two out of each piece: down in an arc, one bounce, and home.
  const falling = [];
  function rain(now) {
    const g = 2.6 * H, gu = Math.max(u, giant.u);
    for (const k of falling) {
      const t = (now - k.at) / 1000, back = part(now, S.homeAt + k.wait, HOME);
      if (t < 0 || back >= 1) continue;
      const lands = (k.vy + Math.sqrt(k.vy * k.vy + 2 * g * (base - k.y))) / g, on = t - lands;
      let x = clamp(k.x + k.vx * Math.min(t, lands), 7 * gu, W - 7 * gu), y = on < 0 ? k.y - k.vy * t + g * t * t / 2 : base - Math.max(0, 0.05 * H * Math.sin(Math.PI * Math.min(1, on / 0.26)));
      if (back > 0) { k.home ??= { x, y }; const q = heart(), e = easeInOut(back); x = curve(k.home.x, lerp(k.home.x, q.x, 0.4), q.x, e); y = curve(k.home.y, Math.min(k.home.y, q.y) - 8 * s, q.y + 2 * u, e); }
      put(back ? 'fly' : on < 0 ? 'laugh' : 'cheer', k.row, x, y, back ? Math.round(lerp(gu, u, back)) : gu);
    }
  }
  S.crumble = now => {
    S.fallAt = now;
    const drop = (x, y, due, i) => falling.push({ x, y, at: now + due * CRUMBLE, vx: (hash(i, 1, 25) - 0.5) * 0.5 * G * 4, vy: 0.3 * H * hash(i, 2, 25), row: hash(i, 3, 25) < 0.5 ? PLAIN : i % DRESSED, wait: hash(i, 4, 25) * 260 });
    giant.pieces.filter(p => !p.empty).forEach((p, i) => { for (const k of [0, 1]) drop(middle + p.x + (k - 0.5) * 12 * giant.u, Math.min(base, base + p.y), p.due, 2 * i + k); });
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) drop(shoulder(side).x - side * i * 0.4 * G, shoulder(side).y - i * 0.4 * G, 0.6 - 0.15 * i, 300 + 10 * side + i);
  };

  function drawWindow(one, i, now) {
    const ctx = env.ctx, open = part(now, one.popAt, 190), shut = part(now, S.closeAt + i * S.closes, 130), k = popIn(open) * (1 - shut);
    if (open <= 0 || shut >= 1) return;
    ctx.save();
    ctx.translate(Math.round(one.x), Math.round(one.y));
    if (k !== 1) ctx.scale(k, k);
    const L = -Math.round(w / 2), T = -Math.round(h / 2), full = part(now, one.popAt, S.fullAt - 40 - one.popAt) ** 0.8, done = full >= 1, line = Math.floor(now / 90 + 7 * i);
    ctx.drawImage(frame, L, T, w, h);
    for (let r = 0; r < 4; r++) code.piece(line + r, 0, 10 + Math.floor(hash(line + r, 7, 26) * 14), L + 2 * v, T + (4 + 2 * r) * v, v);
    if (now < one.emptyAt) put(done ? 'cheer' : Math.floor(now / 65 + i) % 2 ? 'typeA' : 'typeB', i % DRESSED, 0, T + WINDOW.desk * v, v);
    ctx.fillStyle = done ? DONE : INK;
    ctx.fillRect(L + 3 * v, T + (WINDOW.desk + 2) * v, Math.round((WINDOW.w - 6) * full) * v, 2 * v);
    ctx.restore();
  }
  // What one has in its hands: a hammer that comes down, a bracket that flies.
  function gear(k, q, now) {
    const to = k.at - now, x = q.x - k.d * 6 * q.u;
    if (k.kind === 'hammer' && now < k.at + TOUCH + 200) {
      const ctx = env.ctx;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(q.y - 4 * q.u)); ctx.scale(-k.d, 1); ctx.rotate(to > 70 ? -0.6 : lerp(1.45, -0.6, clamp(to / 70, 0, 1)));
      drawArt(HAMMER, -2 * q.u, -6 * q.u, q.u, thingColor(k.row));
      ctx.restore();
    }
    if (k.kind === 'throw' && to > 0 && to < 260) {
      const t = clamp(1 - to / 200, 0, 1), goal = k.one.at.x + k.d * k.one.wide, big = u + 1;
      drawArt(BRACKETS[k.d < 0 ? 0 : 1], lerp(x, goal, t) - 1.5 * big, q.y - 5 * big - (to > 200 ? 3 * u : 5 * u * Math.sin(Math.PI * t)), big, thingColor(k.row));
    }
  }

  const drawArms = (now, front) => {
    const k = part(now, S.buildAt + BUILD * 0.55, BUILD * 0.5) * (1 - part(now, S.fallAt, CRUMBLE * 0.6));      // (they come out of the shoulder, and go from the hand up)
    if (k <= 0) return;
    for (const side of [-1, 1]) {
      const strikes = hold.some(one => one.side === side);
      if ((strikes && S.front) === front) giant.arm(shoulder(side).x + S.shake, shoulder(side).y, side, strikes ? S.turn : REST, k);
    }
  };
  const behind = now => {
    const ctx = env.ctx, a = ctx.globalAlpha, c = heart();
    if (S.dark > 0) { ctx.globalAlpha = a * 0.3 * S.dark; ctx.fillStyle = '#17122B'; ctx.fillRect(0, 0, W, H); }
    if (S.dark > 0 && S.flow > 0) { ctx.globalAlpha = a * S.dark * (now < S.fullAt ? 0.8 : 0.3); code(S.flow, thin); }
    ctx.globalAlpha = a;
    S.windows.forEach((one, i) => drawWindow(one, i, now));
    ctx.globalAlpha = a * 0.85 * (1 - part(now, S.standsAt ?? Infinity, 1));
    if (S.light > 0) spark(c.x, c.y, S.light < 1 ? Math.floor(S.light * OPEN) : OPEN + Math.floor(now / 170) % 2);
    ctx.globalAlpha = a;
    if (now > S.buildAt - 300) {
      if (now < S.standsAt) builders(now, false);
      if (now < S.fallAt + CRUMBLE) giant.draw(middle + S.shake, base);
      if (now < S.standsAt + 200) builders(now, true);
      drawArms(now, false);
    }
  };
  // Eight squares that fly apart, for a moment from `since` on.
  function flash(x, y, since, now) {
    const t = (now - since) / 130;
    if (t < 0 || t >= 1) return;
    const { ctx } = env, r = Math.round((1.5 + 2.5 * t) * u);
    ctx.fillStyle = FLASH[Math.floor(t * 3)];
    for (const [cx, cy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) ctx.fillRect(Math.round(x + cx * r - u), Math.round(y + cy * r - u), 2 * u, 2 * u);
  }
  const before = now => {
    const ctx = env.ctx, a = ctx.globalAlpha;
    for (const k of S.crew) {
      const q = k.seen = placed(k, now);
      if (!q || !q.front) continue;
      put(q.pose, k.row, q.x, q.y, q.u);
      if (k.one) gear(k, q, now);
      if (q.dizzy) for (const turn of [0, 2.1, 4.2]) { ctx.fillStyle = GOLD; ctx.fillRect(Math.round(q.x + Math.cos(now / 160 + turn) * 5 * u - u / 2), Math.round(q.y - 8 * u + Math.sin(now / 160 + turn) * 1.5 * u), u, u); }
    }
    // (Every hit has its flash, where the little one hits it, for as long as it is theirs to throw about.)
    for (const one of hold) if (one.from && mine(one)) for (const { at, kind, d } of one.hits) {
      const across = kind === 'under' || kind === 'head';
      flash(Math.round(one.at.x + (across ? 0 : d * one.wide)), Math.round(one.at.y - (kind === 'under' ? 0 : kind === 'head' ? one.high : one.high * 0.45)), at, now);
    }
    drawArms(now, true);
    for (const one of hold) {
      if (!one.struck) continue;
      const its = one.seen();
      if (its.here) flash(one.at.x, one.at.y - one.high * 0.45, one.landAt, now);
      // Straight down, and what it leaves in the air.
      const t = (now - one.downAt) / 330;
      if (t >= 0 && t < 1 && one.high0 && its.here) {
        const top = one.high0.y - one.high, bottom = one.at.y, thick = Math.max(1, Math.round(2 * u * (1 - t)));
        ctx.globalAlpha = a * 0.9 * (1 - t * t);
        for (const [side, long, color] of STREAKS) { const from = Math.round(lerp(bottom, top, long)); ctx.fillStyle = color; ctx.fillRect(Math.round(one.high0.x + side * one.wide - thick / 2), from, thick, Math.max(0, Math.round(bottom) - from)); }
        ctx.globalAlpha = a;
      }
      const i = now - one.landAt, f = i < 120 ? Math.floor(i / 40) : i < 260 ? OPEN : GOING + Math.floor((i - 260) / 60);
      if (f < SPARKS) burst(one.at.x, one.at.y - 2 * s, f);
      // Another thing done: a tick on its head.
      const b = its.here && its.alpha >= 0.5 && its.bbox, on = part(now, one.landAt + 760, 200), unit = Math.max(1, Math.round(0.8 * env.S));
      if (b && on > 0) drawPill(ctx, { x: clamp((b.l + b.r) / 2, 6 * unit, W - 6 * unit), y: Math.max(9 * unit, b.t + 2 * unit), u: unit, color: TICK, icon: 'check', k: popIn(on), edge: '#FFFFFF' });
    }
    if (now >= S.fallAt) rain(now);
    if (S.late && !S.late.behind) put(S.late.pose, PLAIN, S.late.x, S.late.y, u);
    strip.draw(now);
  };
  const sharp = fn => now => { const ctx = env.ctx, smooth = ctx.imageSmoothingEnabled, a = ctx.globalAlpha; ctx.imageSmoothingEnabled = false; fn(now); ctx.imageSmoothingEnabled = smooth; ctx.globalAlpha = a; };
  return Object.assign(S, { put, heart, head, big, ahead: () => ahead.shift()?.(), draw: sharp(now => { behind(now); if (S.late?.behind) put(S.late.pose, PLAIN, S.late.x, S.late.y, u); }), drawFront: sharp(before) });
}
// The lines somebody leaves in the air on the way straight down: where (of half its width), how long (of the way), and the color.
const STREAKS = [[-0.85, 0.5, GOLD], [-0.45, 0.8, LIGHT], [0, 1, '#FFFFFF'], [0.45, 0.7, LIGHT], [0.85, 0.42, GOLD]];

// ---------- whoever is juggled ----------
// Before the giant they are lit by it: each of their colors that is about as light as its chest behind them (`chest`) is as much lighter as
// it takes to be seen there, those that are far darker or lighter stay as they are. One that is dark as a whole stays dark, and is seen by that.
// (Lightness as in color.js: 0 black, 1 white.)
const DARKER = 0.16, LIGHTER = 0.3;
const isDark = (foe, chest, now) => { const main = foe.look.color('@main', 0, 0, now); return main?.[0] === '#' && lightness(main) < lightness(chest) - DARKER; };
// (A strong color can't be that light: it gets paler until it is.)
function asLight(l, a, b) {
  let color;
  for (let c = 1; c > 0; c -= 0.1) { color = fromLab([l, c * a, c * b]); if (lightness(color) > l - 0.01) break; }
  return color;
}
function litBefore(chest) {
  const back = lightness(chest), made = new Map();
  return (color, k) => {
    const key = `${color}${k}`;
    if (!made.has(key)) {
      const [l, a, b] = toLab(color), to = lerp(back + DARKER, back + LIGHTER, (l - back + DARKER) / (LIGHTER + DARKER));
      if (made.size > 400) made.clear();                   // (a skin whose colors change all the time)
      made.set(key, l > back - DARKER && to > l ? asLight(lerp(l, to, k), a, b) : color);
    }
    return made.get(key);
  };
}
// How one of them is colored while it is up there: lit by the giant, and pale for a moment when it is hit. Its opacity stays.
const PALE = 70, AGAIN = 240;                               // (ms it is pale, and at least from one time to the next)
const LAMPS = 6;                                           // (the giant's light comes on in so many steps)
function tinted(one, S) {
  const { chest } = S.giant, lamp = isDark(one.foe, chest, clockNow()) ? null : litBefore(chest);
  return color => {
    const now = clockNow(), k = Math.round(LAMPS * part(now, S.litAt, 0.5 * BUILD)) / LAMPS;
    if (color[0] !== '#') return color;
    const rgb = color.slice(0, 7), own = k > 0 && lamp ? lamp(rgb, k) : rgb;
    return (now - one.shone < PALE ? blendHex(own, '#FFFFFF', 0.5) : own) + color.slice(7);
  };
}
// Whether it is still theirs to throw about: not once it does something else, is in somebody's hand, or has gone.
const there = foe => !foe.held && foe.alpha >= 0.5 && cast.includes(foe);
const mine = one => !one.lost && one.gen === one.foe.gen && there(one.foe);
function takeOffItsFeet(one) {
  const { foe } = one;
  Object.assign(one, { from: { x: foe.x, y: foe.y - (foe.jump || 0) }, on: foe.anchor && baseOf(foe.anchor) });
}
// Where it comes down: on what it stood on, if that is under it, else on whatever is far enough below it.
function groundFor(one) {
  const { x } = one.at, least = one.at.y + 0.2 * env.H, own = one.on?.geom();
  if (own && own.y >= least && x >= own.x1 && x <= own.x2) return { ledge: one.on, x1: own.x1, y: own.y };
  const { ledge, g } = surfaceBelow(x, least, undefined, undefined, l => landsOn(one.foe, l));
  return { ledge, x1: g.x1, y: g.y };
}
// Each frame: they are where they are thrown, and shine for a moment when they are hit. What belongs to the landing waits for a yes.
function juggle(S, me, now, strike) {
  for (const one of S.hold) {
    const { foe } = one;
    if (one.landed) continue;
    if (!mine(one)) {
      if (!one.lost) { goesOut(one); one.lost = true; }
      if (now >= one.landAt) { one.landed = true; strike(foe); }
      continue;
    }
    if (!one.from) {
      if (now < one.hits[0].at) { one.at = { x: foe.x, y: foe.y - (foe.jump || 0) }; continue; }
      takeOffItsFeet(one);
    }
    if (now >= one.downAt) one.ground ??= groundFor(one);
    one.at = S.whereIs(one, now);
    const hit = one.hits.findLast(({ at }) => at <= now);
    if (hit !== one.last) {
      one.last = hit;
      if (now - one.shone > AGAIN) one.shone = now;
      scatter(me, one.at.x, one.at.y - one.high / 2, S.stage.s, FLASH, 3, 34, 240);
    }
    if (!one.has?.()) {
      strike.claim?.(foe);
      Object.assign(foe, { anchor: null, dest: null, moving: true });
      one.has = holding(foe, me);
    }
    Object.assign(foe, { x: one.at.x, y: one.at.y, jump: 0, tint: now - one.shone < PALE || now > S.litAt ? one.light ??= tinted(one, S) : null });
    if (now < S.swingAt) Object.assign(foe.pose, { eyes: 'wide', armL: 'up', armR: 'up' });
    if (now < one.landAt) continue;
    letGo(one);
    one.landed = true;
    one.struck = strike(foe) !== false && mine(one);
    if (!one.struck) continue;
    const p = Math.max(0.5, S.hold.length ** -0.4) * 0.62;
    impact(me, one.at.x, one.at.y, p);
    for (let k = 0; k < Math.round(46 * p); k++) fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: one.at.x + rand(-4, 4) * S.stage.s, y: one.at.y, vx: rand(-40, 40) * S.stage.s, vy: -rand(20, 80) * S.stage.s, g: 80 * S.stage.s, life: rand(700, 1300), size: rand(0.7, 1.3), color: RAINBOW[k % RAINBOW.length], fade: 1 });
  }
}
// Whoever is out of their hands has its own colors again.
function goesOut({ foe, light }) { if (light && foe.tint === light) foe.tint = null; }
// Down on the ground, as somebody who stands there.
function letGo(one) {
  const { foe, ground } = one;
  Object.assign(foe, { x: one.at.x, y: ground.y, jump: 0, tint: null, anchor: { ledge: ground.ledge, dx: one.at.x - ground.x1, rest: 'stand' }, dest: null, moving: false });
  Object.assign(foe.pose, { eyes: 'center', armL: 'side', armR: 'side' });
}
// Cut short: whoever is up in the air falls from there. A fighter does by itself (fights.js: ending), and so does one that something else has begun for.
function drops(S, fighters) {
  for (const one of S.hold) {
    const { foe } = one;
    goesOut(one);
    if (!one.from || one.landed || !mine(one) || !one.has?.()) continue;
    Object.assign(foe.pose, { eyes: 'center', armL: 'side', armR: 'side' });
    if (fighters.includes(foe)) continue;
    fallDown({ me: foe, n: foe.gen }, { dropped: true }).catch(e => { if (!(e instanceof Cancelled)) console.error(e); });
  }
}

async function ultracode(g, targets, strike, slips) {
  const me = g.me, s = me.s, p = me.pose, foes = targets.filter(Boolean), fighters = duelOn()?.fighters ?? [];
  let first = foes[0];
  if (!first) return;
  const toward = () => (first.x < me.x ? 'left' : 'right'), home = footing(me).at;
  setShape(me, 'normal', 'front');
  const S = crowd(me, foes, !!slips), { strip, big, stage } = S;
  let paint = null, up = 0, last = clockNow(), stands = false;
  // Where Clawd is, from the ground (up: 0) to over everything (1); and what goes on around it.
  const to = S.head;
  // It goes sideways, and gets larger, only once it is over the heads of those who stand as high up as itself (over: that part of its way up).
  // Near the top of the screen there is little way up, and it leaps over them.
  const rise = me.y - to.y, clear = Math.max(0, ...foes.map(foe => me.y - foe.y + heightOf(foe) + 3 * s)), over = Math.min(0.3, clear / Math.max(1, rise));
  const arc = v => 1 - (2 * v - 1) ** 4, leap = clamp((clear - over * rise) / arc(0.3), 0, clamp(me.y - 16 * s - rise / 2, 0, 24 * s));
  const hover = () => {
    const now = clockNow(), q = home(), free = clamp((up - over) / (1 - over), 0, 1);
    me.s = Math.round(lerp(s, big, clamp(free * 1.5 - 0.25, 0, 1)));
    me.x = lerp(q.x, to.x, free) + (up === 1 ? S.shake : 0); me.y = q.y;
    me.jump = up ? q.y - lerp(q.y, to.y, up) + leap * arc(up) + (stands ? 0 : Math.sin(now / 260) * s * up) : 0;
    S.flow += S.speed * (now - last); last = now;
  };
  const until = async (time, fn = () => {}) => { while (clockNow() < time) { await tick(g); hover(); fn(clockNow()); } };
  props.add(S);
  try {
    p.eyes = toward();
    await wait(110, g);
    // It types, a claw at a time. The whole word. And Enter.
    p.eyes = 'down';
    for (let i = 1; i <= WORD.length; i++) {
      strip.typed = i;
      p.armL = i % 2 ? 'down' : 'hold'; p.armR = i % 2 ? 'hold' : 'down';
      me.bob = i % 2 ? 0 : -Math.round(s / 3);
      await wait(56, g);
    }
    me.bob = 0; p.armL = 'side'; p.armR = 'up'; p.eyes = 'center';
    await wait(190, g);
    p.armR = 'down';
    pulse(me, 'squash');
    strip.sent = clockNow();
    scatter(me, me.x, me.y - heightOf(me), s, RAINBOW, 24, 22, 520);
    S.speed = env.W / 2600;
    await wait(100, g);
    // The screen is its terminal. Off the ground it goes, in all colors, and its sunglasses drop onto its face.
    paint = coat(me, 'rainbow', 12000);
    strike.claim?.(me);                                      // (a duel keeps the two apart, and would push it about up there)
    me.moving = true;
    p.eyes = 'closed'; p.armL = p.armR = 'up'; p.legs = 'none';
    sized(me, 12, 4, 0);
    await animate(800, g, t => {
      up = easeInOut(t); paint.progress = Math.min(1, t * 1.8); S.dark = Math.min(1, t * 1.6); S.light = clamp(t * 2 - 1, 0, 0.99); S.speed = lerp(env.W / 2600, env.W / 620, t);
      me.rot = 0.04 * Math.sin(t * 50) * t;
      hover();
      if (Math.random() < 0.7) fx.emit({ kind: 'square', owner: me, aboveFloor: true, x: me.x + rand(-7, 7) * s, y: me.y - me.jump + rand(0, 3) * s, vy: rand(6, 16) * s, life: rand(300, 520), size: rand(0.5, 0.9), color: RAINBOW[hueOf(rand(0, RAINBOW.length))], shrink: true, fade: 1 });
    });
    me.rot = 0; up = 1; S.light = 1;
    p.glasses = true;
    fx.star(me.x + 1.3 * big, S.heart().y - big, 420, { owner: me, color: '#FFFFFF' });
    // Windows, all over the screen, quicker and quicker.
    S.plan(clockNow());
    let shown = 0;
    await until(S.fullAt, now => {
      const n = S.windows.filter(one => one.popAt <= now).length, count = 4 ** Math.floor(5 * (n - 1) / (S.windows.length - 1));
      if (n !== shown) { shown = n; p.armL = n % 2 ? 'reach' : 'up'; p.armR = n % 2 ? 'up' : 'reach'; }
      if (n && count !== strip.count) { strip.count = count; strip.countAt = now; }
      S.ahead();
    });
    // All done. Out they come.
    pulse(me, 'stretch');
    const arm = toward() === 'left' ? 'armL' : 'armR';
    p.armL = p.armR = 'side'; p[arm] = 'hold';
    S.speed = env.W / 5200;
    // Whoever it is for may have got away: they bump into each other where it was, sit there on a heap, and all run home. There is no giant then.
    const place = foes.length === 1 && emptyPlace(slips, first, FLY + 20);
    if (place) {
      const bump = S.fullAt + FLY + 20, { x, y } = first = place;
      S.misses(place, bump);
      await until(bump);
      scatter(me, x, y - heightOf(place) * 0.4, s, FLASH, 18, 30, 320);
      Object.assign(p, { eyes: 'wide', armL: 'up', armR: 'up' });
      Object.assign(strip, { count: NOBODY, countAt: bump, gone: bump + 860 });
      Object.assign(S, { closeAt: bump + 40, closes: 28, homeAt: bump + 700 });
      paint.fadeFrom = bump;
      await until(S.homeAt + LATEST + RUNS, now => {
        up = 1 - easeInOut(part(now, bump + 160, 720)); S.light = 0.99 * (1 - part(now, bump, 260)); S.dark = 1 - part(now, bump + 260, 700);
        if (up === 0 && p.legs === 'none') { p.legs = 'stand'; p.glasses = false; p.armL = p.armR = 'side'; setShape(me, 'normal', 'front'); pulse(me, 'squash'); scatter(me, me.x, me.y, s, ['#EDE7DF'], 9, 8, 360); }
      });
      return;
    }
    // (There is no room to pass over one near the top. So Clawd stays beside it until the hits have brought it down, unless it is over it already.)
    let goes = Math.abs(first.x - me.x) < 6 * big + S.hold[0].wide ? S.fullAt : S.standsAt - 900;
    const all = now => {
      if (S.hold.every(({ at, high }) => at.y - high > stage.top + 10 * s)) goes = Math.min(goes, now);
      to.x = lerp(stage.hoverX, stage.middle, easeInOut(part(now, goes, 900)));
      juggle(S, me, now, strike);
    };
    await until(S.buildAt, all);
    // Behind them the others climb onto each other, until Clawd stands on the head of a much larger one.
    p.eyes = 'down';
    await until(S.standsAt, now => { all(now); S.giant.grow(part(now, S.buildAt, BUILD)); });
    S.giant.grow(1);
    stands = true; S.light = 0;
    p.legs = 'stand'; p.armL = p.armR = 'side';
    sized(me, 12, 4, 1);
    pulse(me, 'squash');
    // It opens its eyes. It lifts its arm.
    const opens = S.standsAt + 40;
    await until(S.swingAt - 370, now => { all(now); S.giant.look(part(now, opens, 170)); });
    p.armL = p.armR = 'up';
    await until(S.swingAt, now => { all(now); const t = part(now, S.swingAt - 370, 290); S.turn = t < 1 ? lerp(REST, RAISED, easeInOut(t)) : lerp(RAISED, BACKWARD, part(now, S.swingAt - 80, 80)); });
    // One blow. (All of it trembles with that, smoothly: as large as it is, it would flash if it jumped about.)
    let hit = null;
    const trembles = now => Math.round(s * Math.sin((now - (hit ??= now)) / 32));
    S.front = true;
    p.armL = p.armR = 'down'; p[arm] = 'hold';
    await until(S.struckAt, now => { all(now); S.turn = S.armAt(part(now, S.swingAt, SWING)); S.shake = S.hold.some(one => one.struck) ? trembles(now) : 0; });
    const t0 = clockNow(), low = S.turn;
    await until(t0 + 280, now => { S.shake = Math.round(trembles(now) * (1 - part(now, t0, 260))); });
    S.shake = 0;
    // Done. The giant salutes, and so does Clawd.
    if (S.hold.some(one => one.struck)) strip.done = clockNow();
    else strip.count = NOBODY;
    p.armL = 'side'; p.armR = 'head';
    S.closeAt = t0 + 380;
    await until(t0 + 760, now => { S.turn = lerp(low, SALUTE, easeInOut(part(now, t0 + 280, 220))); });
    // It falls apart into little ones, and down comes Clawd.
    S.crumble(clockNow());
    S.homeAt = S.fallAt + 780;
    paint.fadeFrom = S.fallAt - 300;
    stands = false;
    p.legs = 'none'; p.armL = p.armR = 'up';
    sized(me, 12, 4, 0);
    await until(S.homeAt + 260 + HOME, now => {
      S.giant.crumble(part(now, S.fallAt, CRUMBLE));
      up = 1 - easeInOut(part(now, S.fallAt + 60, 1180)); S.dark = 1 - part(now, S.fallAt, 900);
      if (now > S.homeAt) { p.armL = p.armR = 'reach'; if (Math.random() < 0.3) fx.star(me.x + rand(-7, 7) * s, S.heart().y + rand(-4, 4) * s, 380, { owner: me, color: GOLD }); }
    });
    Object.assign(me, { x: home().x, s, jump: 0, moving: false });
    Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side' });
    setShape(me, 'normal', 'front');
    pulse(me, 'squash');
    scatter(me, me.x, me.y, s, ['#EDE7DF'], 9, 8, 360);
    strip.gone = clockNow() + 60;
    await wait(150, g);
    p.glasses = false; p.eyes = toward();
    // One is late. It comes down onto Clawd's head, and salutes.
    const side = toward() === 'left' ? -1 : 1, head = () => me.y - heightOf(me);
    await animate(370, g, t => { S.late = { pose: 'fly', x: me.x + side * 34 * s * (1 - t), y: head() - 30 * s * (1 - t) * (1 - t) - 5 * s * Math.sin(Math.PI * t) }; });
    pulse(me, 'squash');
    p.eyes = 'up';
    S.late.pose = 'salute';
    await animate(380, g, () => { S.late.y = head(); });
    S.late.behind = true;                                  // (and in it goes)
    await animate(150, g, t => { S.late.y = head() + t * 4 * S.u; });
    S.late = null;
    p.eyes = 'closed';
    fx.star(me.x, head(), 420, { owner: me, color: GOLD });
    await wait(110, g);
  } finally {
    props.delete(S);
    if (paint) takeOff(me, paint);
    drops(S, fighters);
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', glasses: false });
    Object.assign(me, { s, rot: 0, jump: 0, bob: 0, moving: false });      // (x is where it was up there: a fighter falls from there)
  }
  setShape(me, 'normal', 'front');
}

export default {
  label: 'Ultracode',
  ultra: ultracode,
  clear: waysOut,
};
