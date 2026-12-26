// Sky windows, a general way to travel (see catalog.js): behind the desktop there's a sky, and a
// companion knows how to get there. It pulls a little window down over its spot by a cord, like a
// roller blind, and hops in behind the sill. A row of windows rolls down ahead of it, each a color of
// the rainbow, and through them you see it sail past, behind everything on the screen; between them it
// shows through the desktop as a soft shape in the rainbow's colors, trailing gold. It peeks over the
// sill of the last one while the row rolls up again, and hops out. There are never more than four
// windows at once: on a long way the first ones roll up while the last ones open. The sky is the one
// outside: blue by day, golden in the evening, full of stars at night. Rarely the last blind sticks and
// needs another tug, and a big companion has to look twice at the first title bar before it's as wide
// as it needs to be.
//
// It works from any spot to any spot: the first window hangs right behind the companion and the last
// one right behind where it's going, so neither needs room beside it.
//
// The windows are pixel props drawn behind everyone. While it's in the sky the companion is drawn by
// them (its own alpha is 0, as inside a wormhole), cut off by their frames.

import { clockNow } from './clock.js';
import { env, clamp, chance, rand, lerp, easeInOut, easeOut, hash, tick, wait, animate } from './core.js';
import { setShape, pulse, spotPoint, spotScale, heightOf, reachOf, seenBox, handPoint, drawCompanion } from './companion.js';
import { props } from './stage.js';
import { floorY } from './world.js';
import { mixHex, blendHex } from './color.js';
import * as fx from './particles.js';

// ---------- one window ----------
// { x, y: the middle of its bottom edge; s; w, h: its opening in pixels; hue; sky, disc, seed;
//   barAt: when its title bar slides open; dropAt: when the blind rolls down; rollAt: when it rolls
//   up again (null: not yet); hangs: how far down the blind hangs when it's stuck (null: all the way);
//   pale: how far its color has gone, 0..1; wide: how much of its width it has (a big one's first);
//   hung: it hangs in the air, no surface under it; cord: { x, y } where the end of its cord is, and
//   upAt: when it flies up again (null: not yet), or null; front: a cloud in front of who sails past }
const HUES = ['#EF5350', '#F8963A', '#F6CB45', '#5CC46A', '#38B6C8', '#4A86E8', '#9A66DE'];
const BAR = 3;                                      // the title bar's rows
const BAR_MS = 150, DROP_MS = 300, ROLL_MS = 170, SHUT_MS = 110, CLOSING = ROLL_MS + SHUT_MS, CORD_MS = 130;
const STICKS = 0.07;                                // how often the last blind sticks
const GOLD = '#FFD75E', CORD = '#D9A441', CREAM = '#FFF8E7';

// The rainbow's color at t, 0 (the first window) to 1 (the last).
const hueAt = t => { const k = clamp(t, 0, 1) * (HUES.length - 1), i = Math.min(HUES.length - 2, Math.floor(k)); return blendHex(HUES[i], HUES[i + 1], k - i); };
const outerH = win => BAR + win.h + 1;
const topOf = win => win.y - (win.h + 1) * win.s;     // under its title bar: where the cord comes out

// The blind comes down, bumps on the sill once and settles.
const drops = t => (t < 0.7 ? (t / 0.7) ** 2 : 1 - 0.3 * Math.sin(((t - 0.7) / 0.3) * Math.PI) * 0.35);
const since = (at, ms, now) => (at == null ? 0 : clamp((now - at) / ms, 0, 1));

function openness(win, now) {
  const bar = win.wide * easeOut(since(win.barAt, BAR_MS, now)) * (1 - since(win.rollAt == null ? null : win.rollAt + ROLL_MS, SHUT_MS, now));
  const down = win.hangs ?? drops(since(win.dropAt, DROP_MS, now));
  const up = since(win.rollAt, ROLL_MS, now);
  return { bar, rows: Math.round(win.h * down * (1 - up * up)) };
}
const gone = (win, now) => win.rollAt != null && now >= win.rollAt + CLOSING;

// Where things are on screen: its left edge, its top, and the opening as far as the blind is down.
function frameOf(win, rows) {
  const s = win.s, W = win.w + 2, X = Math.round(win.x) - (W / 2) * s, Y = Math.round(win.y) - outerH(win) * s;
  return { X, Y, W, open: { x: X + s, y: Y + BAR * s, w: win.w * s, h: rows * s } };
}

// What can be seen through it just now: { x, y, w, h }.
export const openingOf = (win, now) => frameOf(win, openness(win, now).rows).open;

// Rolled up, it goes with a twinkle in its own color.
function close(win) {
  if (props.delete(win)) fx.star(win.x, win.y - (outerH(win) - 1) * win.s, 460, { color: win.hue, core: GOLD, unit: win.s });
}

// inside(): draws whoever is behind it.
export function drawWindow(win, now, inside = null) {
  if (gone(win, now)) return close(win);
  const { bar, rows } = openness(win, now);
  if (bar <= 0.02) return;
  const ctx = env.ctx, s = win.s, { X, Y, W, open } = frameOf(win, rows);
  const box = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(X + c * s, Y + r * s, w * s, h * s); };
  const hue = win.pale ? blendHex(win.hue, '#B9BCC6', 0.7 * win.pale) : win.hue;
  if (rows > 0) {
    ctx.save();
    ctx.beginPath(); ctx.rect(open.x, open.y, open.w, open.h); ctx.clip();
    drawSky(win, now, (c, r, w, h, color) => box(c + 1, r + BAR, w, h, color), inside);
    ctx.restore();
    box(0, BAR, 1, rows, hue); box(W - 1, BAR, 1, rows, hue);
  }
  if (win.cord) {                                    // the cord it's pulled down by, a gold knob at its end
    const away = since(win.cord.upAt, CORD_MS, now), at = lerp(win.cord.y, topOf(win), away * away);
    const x = X + Math.round((win.cord.x - X) / s - 0.5) * s, y = Y + 2 * s, end = Math.round((at - Y) / s) * s;
    if (away >= 1) win.cord = null;
    ctx.fillStyle = CORD; ctx.fillRect(x, y, s, Math.max(0, Y + end - y));
    ctx.fillStyle = GOLD; ctx.fillRect(x, Y + end - s, s, 2 * s);
  }
  // The title bar, opening out from its middle, and the sill hanging under it with its gold pull.
  const half = Math.max(1, Math.round((W / 2) * bar)), c0 = W / 2 - half;
  box(c0 + 1, 0, 2 * half - 2, 1, mixHex(hue, 1.16));
  box(c0, 1, 2 * half, BAR - 1, hue);
  if (half > 5) { box(c0 + 2, 1, 4, 1, mixHex(hue, 1.5)); box(c0 + 2 * half - 3, 1, 1, 1, CREAM); }
  box(c0, BAR + rows, 2 * half, 1, mixHex(hue, 0.82));
  if (half > 1) box(W / 2 - 1, BAR + rows, 2, rows < win.h || win.hung ? 2 : 1, GOLD);   // (standing on something: no room under it)
}

// ---------- the sky behind the desktop ----------
// Four bands of color from top to bottom, clouds, and in one window of a row the sun or the moon.
const SKIES = {
  day: { bands: ['#58B4F0', '#79C6F5', '#9BD6F8', '#BEE6FB'], cloud: ['#FFFFFF', '#E1F1FB'] },
  evening: { bands: ['#7A5BB5', '#C968A0', '#F58D78', '#FFC56B'], cloud: ['#FFE3C9', '#FBC3A6'] },
  night: { bands: ['#2A2F6E', '#363D88', '#444D9F', '#5660B4'], cloud: ['#727CC8', '#626CBA'] },
};
export function skyNow(hour = new Date(Date.now()).getHours()) {
  return hour >= 8 && hour < 17 ? 'day' : (hour >= 17 && hour < 20) || (hour >= 6 && hour < 8) ? 'evening' : 'night';
}
const art = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, ch]])));
const BANK = art(['...aaa.....', '.aaaaaaa...', 'aaaaaaaaaaa']), PUFF = art(['..aaa..', 'aaaaaaa', '.bbbbb.']);
const WIDE_BANK = art(['.....aaaa.......', '..aaaaaaaa.aa...', '.aaaaaaaaaaaaaa.', 'aaaaaaaaaaaaaaaa']), WIDE_PUFF = art(['...aaaa.....', '.aaaaaaaaa..', 'aaaaaaaaaaaa', '.bbbbbbbbbb.']);
const SUN = art(['.yyy.', 'yyyyy', 'yyyyy', 'yyyyy', '.yyy.']), MOON = art(['.mmm.', 'mmm..', 'mm...', 'mmm..', '.mmm.']);
const DISC = { y: '#FFE47A', m: '#FFF3C9' };

function drawSky(win, now, box, inside) {
  const { w, h, seed } = win, sky = SKIES[win.sky], left = seed % 2 === 0;
  sky.bands.forEach((color, i) => { const r = Math.round((h * i) / 4); box(0, r, w, Math.round((h * (i + 1)) / 4) - r, color); });
  if (win.sky === 'night') {
    // A star in most sixths of the window, some of them gold, twinkling.
    for (let i = 0; i < 6; i++) {
      if (hash(seed, i, 1) < 0.15) continue;
      const c = Math.floor(((i % 3) + 0.15 + hash(seed, i, 2) * 0.7) * (w / 3)), r = 1 + Math.floor(((i > 2 ? 1 : 0) + hash(seed, i, 3) * 0.8) * ((h - 2) / 2));
      const lit = hash(seed, i, Math.floor(now / 260)) > 0.25;
      box(c, r, 1, 1, lit ? (i % 2 ? GOLD : '#FFFFFF') : '#8F99DB');
    }
  }
  const put = (pixels, c, r, color) => { for (const [dc, dr, ch] of pixels) box(c + dc, r + dr, 1, 1, color[ch]); };
  const big = w > 26, bank = big ? WIDE_BANK : BANK, puff = big ? WIDE_PUFF : PUFF, wide = big ? 16 : 11;
  if (win.disc) put(win.sky === 'night' ? MOON : SUN, left ? w - 7 : 2, win.sky === 'evening' ? Math.round(h * 0.45) : big ? 2 : 1, DISC);
  const drift = Math.floor(now / 900) % 3, cloud = { a: sky.cloud[0], b: sky.cloud[1] };
  if (!win.disc && win.sky !== 'night') put(puff, (left ? w - (big ? 9 : 6) : big ? -2 : 0) - drift, 1 + (seed % 3) + (big ? 1 : 0), cloud);
  inside?.();
  // A bank of cloud in front of whoever sails past, low in a corner.
  if (win.front) put(bank, (left ? -4 : w - wide + 4) + drift * (left ? 1 : -1), h - (big ? 4 : 3), cloud);
}

// ---------- behind the desktop ----------
// Where no window is open it still shows through: a soft shape of it in the color of the rainbow where it
// is on its way, trailing gold. The windows lie over it (layer: see drawStage) and show the real one, and
// any window shows whoever passes behind it, also someone else on a trip of its own.
// { behind: whether it's behind the desktop just now, sail(win, now): draws it as that window shows it }
const showBehind = (win, now) => { for (const q of props) if (q.kind === 'skyshadow' && q.behind) q.sail(win, now); };
const SHADOW = { alpha: 0.6, dye: 0.82 };           // how strong it is, and how far its own colors go into the rainbow's
const SPECK_MS = 640;

function drawSpecks(trail, s, now) {
  const ctx = env.ctx;
  for (const q of trail) {
    const age = (now - q.at) / SPECK_MS;
    if (age >= 1) continue;
    const u = Math.max(1, Math.round(s * (1 - age * 0.8)));
    ctx.fillStyle = q.color; ctx.fillRect(Math.round(q.x - u / 2), Math.round(q.y - u / 2), u, u);
  }
}

function drawBehind(me, now, alpha = 1, tint = me.tint) {
  const own = me.tint;
  Object.assign(me, { alpha, tint });
  drawCompanion(me, now);
  Object.assign(me, { alpha: 0, tint: own, bbox: null, hit: null });
}

// ---------- the row ----------
const MOST = 4;                                     // windows on screen at once, however long the way is
const LEAD = 540;                                   // ms before it comes by that a window starts to open
const FLAT = 9;                                     // one up to this tall (Clawd) shows all of itself when it peeks

// How big a window is for this companion, in its pixels: all of it fits, arms out and a hat on, with
// room for a hop (a flat one hops higher).
function windowSize(me) {
  // (As it was drawn last, not where: a run that was cut short may have moved it since.)
  const b = me.rig ? seenBox(me.rig.px, me.look, clockNow()) : { c0: 0, c1: 0, r0: 0 };
  const tall = Math.ceil(Math.max(heightOf(me, 1) - 2, -b.r0));
  return { w: 2 * Math.ceil(Math.max(reachOf(me), -b.c0, b.c1 + 1) + 2), h: tall + (tall < FLAT ? 8 : 5), tall };
}

// Points along a smooth line through pts, evenly spaced: at(d) for d from 0 to its length; marks: how far
// along it each of pts is.
const STEPS = 24;
function smooth(pts) {
  const p = [pts[0], ...pts, pts[pts.length - 1]], line = [];
  for (let i = 1; i < p.length - 2; i++) for (let k = 0; k < STEPS; k++) {
    const t = k / STEPS, f = key => 0.5 * (2 * p[i][key] + (p[i + 1][key] - p[i - 1][key]) * t
      + (2 * p[i - 1][key] - 5 * p[i][key] + 4 * p[i + 1][key] - p[i + 2][key]) * t * t + (3 * p[i][key] - p[i - 1][key] - 3 * p[i + 1][key] + p[i + 2][key]) * t ** 3);
    line.push({ x: f('x'), y: f('y') });
  }
  line.push(pts[pts.length - 1]);
  const sums = [0];
  for (let i = 1; i < line.length; i++) sums.push(sums[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
  const length = sums[sums.length - 1];
  return { length, marks: pts.map((_, i) => sums[i * STEPS]), at(d) {
    const i = Math.max(1, sums.findIndex(v => v >= Math.min(d, length))), k = clamp((d - sums[i - 1]) / (sums[i] - sums[i - 1] || 1), 0, 1);
    return { x: lerp(line[i - 1].x, line[i].x, k), y: lerp(line[i - 1].y, line[i].y, k) };
  } };
}

// How far along it is at t, 0..1: it slows down behind every window and hurries from one to the next.
function pace({ length, marks }, t) {
  const i = Math.max(1, marks.findIndex(m => m >= t * length)), from = marks[i - 1], leg = marks[i] - from || 1, u = clamp((t * length - from) / leg, 0, 1);
  const slow = k => (k === 0 ? 0.15 : k === marks.length - 1 ? 0.3 : 0.5);
  return from + leg * (3 * u * u - 2 * u ** 3 + (u ** 3 - 2 * u * u + u) * slow(i - 1) + (u ** 3 - u * u) * slow(i));
}

// On the way to a spot where it's smaller (a line of text), it and the windows get smaller step by step.
const scaleAt = (a, b, t) => Math.round(lerp(a, b, t));

// The windows from one spot to the other, in an arch where there's room for one: two to four, side by side
// where it's near and further apart where it's far; only a long way has more, up to one for each color.
// Null when even the first and the last would overlap.
function layOut(a, b, size) {
  const W = (size.w + 2), H = BAR + size.h + 1, big = Math.max(a.s, b.s), dx = Math.abs(b.x - a.x);
  const top = Math.min(a.y, b.y), lift = clamp(dx * 0.26, 0, Math.max(0, top - (H + 2) * big));
  const arch = smooth(Array.from({ length: 13 }, (_, i) => {
    const t = i / 12, u = 1 - t, cx = (a.x + b.x) / 2, cy = top - 2 * lift;
    return lift > 0 ? { x: u * u * a.x + 2 * u * t * cx + t * t * b.x, y: u * u * a.y + 2 * u * t * cy + t * t * b.y } : { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
  }));
  const apart = (p, q) => Math.abs(p.x - q.x) >= (W + 1) * Math.max(p.s, q.s) || Math.abs(p.y - q.y) >= (H + 1) * Math.max(p.s, q.s);
  const room = Math.floor(arch.length / (Math.min(W, H) * 1.2 * big)) + 1, wanted = Math.max(MOST, Math.round(arch.length / (W * 2.6 * big)));
  for (let n = clamp(Math.min(room, wanted), 2, HUES.length); n >= 2; n--) {
    const row = Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1), s = scaleAt(a.s, b.s, t), p = arch.at(t * arch.length), end = i === 0 || i === n - 1, room = (W / 2) * s + 2;
      const x = clamp(p.x, room, Math.max(room, env.W - room));
      // The first and the last stay on their spot, moved over by a pixel or two at most at the screen's edge,
      // and are less high near the top of the screen, so their title bar still shows.
      return { x: Math.round(end ? clamp(x, p.x - 2 * s, p.x + 2 * s) : x), y: Math.round(end ? p.y : clamp(p.y, H * s + 2, floorY())), s,
        h: end ? clamp(Math.floor(p.y / s) - BAR - 1, 6, size.h) : size.h };
    });
    if (row.every((p, i) => row.every((q, j) => i >= j || apart(p, q)))) return row;
  }
  return null;
}

// When each window opens and rolls up again (ms from now; it comes by at `by[i]`): the later ones wait
// until an earlier one is gone, so there are never more than MOST. The last ones stay until it's there and
// roll up one after another behind its back; the very last waits for it to step out (null).
function timetable(by) {
  const n = by.length, opens = [], closes = [];
  for (let i = 0; i < n; i++) {
    opens[i] = i === 0 ? 0 : Math.max(0, by[i] - LEAD, i < MOST ? 0 : closes[i - MOST] + CLOSING + 40);
    closes[i] = i === n - 1 ? null : i + MOST < n ? Math.max(by[i] + 180, by[i + MOST] - LEAD - CLOSING - 40)
      : by[n - 1] + 40 + (i - Math.max(0, n - MOST)) * 100;
  }
  return { opens, closes };
}

// How far down behind the sill it stays as it peeks over it, in its pixels: a third of it or so, but its
// eyes look over it, and a flat one is up there with all of itself.
function peekDepth(me, tall) {
  const { art, eyes } = me.design.body, down = Math.min(Math.floor(tall * 0.36), Math.max(0, tall - FLAT)), lowest = art && eyes?.at ? Math.max(...eyes.at.map(([, r]) => r)) : null;
  return lowest == null ? down : clamp(art.length + me.shapes.normal.leg - lowest - 5, Math.min(1, down), down);
}

// It hops up at the window's cord and comes down with it, `times` tugs; pulled() at the last one.
async function pullCord(win, g, pulled, times = 1) {
  const me = g.me, s = me.s;
  const hand = () => { const h = handPoint(me, 'R'); return { x: h.x, y: h.y + 0.5 * s }; };
  const top = topOf(win);
  await animate(110, g, t => { const h = hand(); win.cord = { x: h.x, y: lerp(top, h.y - 2 * s, easeOut(t)), upAt: null }; });
  await wait(50, g);
  for (let i = 0; i < times; i++) {
    await animate(100, g, t => { me.jump = 2 * s * easeOut(t); });
    if (i === times - 1) pulled();
    await animate(90, g, t => { me.jump = 2 * s * (1 - t * t); win.cord.y = hand().y; });
    me.jump = 0; pulse(me, 'squash');
    if (i < times - 1) { await wait(190, g); win.cord.y -= 2 * s; }
  }
  win.cord.upAt = clockNow() + 40;                   // it lets go, and up the cord flies
}

// ---------- the trip ----------
// Whether they're here (if not, that sends for them), and what brings them: true once they are. Here with everything else,
// from the start; the website's script has web/sky-later.js in the place of this module, and gets it when somebody would go
// this way.
export const skyReady = () => true;
export const bringSky = async () => true;

// Whether someone else is on such a trip just now (one row of windows at a time is plenty: travel.js).
export const skyBusy = me => [...props].some(p => p.kind === 'skywindows' && p.owner !== me);

// Whether the way there has room for them: the first and the last one side by side at least.
export const skyWindowsFit = (me, spot) => { const to = spotPoint(me, spot); return !!to && !!layOut({ x: me.x, y: me.y, s: me.s }, { ...to, s: spotScale(me, spot) }, windowSize(me)); };

// Resolves to false when they don't fit (nothing has happened then). start: what it stands on.
export async function skyWindowsTo(spot, g, start = null) {
  const me = g.me, p = me.pose, s = me.s, from = { x: me.x, y: me.y, s };
  let end = spotPoint(me, spot);
  if (!end) return true;
  setShape(me, 'normal', 'front', Math.sign(end.x - me.x) || me.face);
  const size = windowSize(me), s1 = spotScale(me, spot), row = layOut(from, { ...end, s: s1 }, size);
  if (!row) return false;
  const n = row.length, dir = Math.sign(end.x - me.x), sky = skyNow(), seed = Math.floor(clockNow() / 7) % 1000, tall = size.tall;
  const inAir = ledge => ledge?.kind === 'air';
  const windows = row.map((at, i) => {
    const between = i > 0 && i < n - 1;
    const win = { kind: 'skywindows', layer: -1, owner: me, ...at, w: size.w, sky, seed: seed + i, disc: i === n >> 1, front: between, hung: between || inAir(i ? spot.ledge : start), wide: 1, cord: null,
      hue: hueAt(i / (n - 1)), barAt: null, dropAt: null, rollAt: null, hangs: null, pale: 0 };
    win.draw = now => drawWindow(win, now, () => showBehind(win, now));
    return win;
  });
  const first = windows[0], last = windows[n - 1], offset = last.x - end.x;
  // Its trail, and how far on its way it is (0..1): the color it shows through the desktop in.
  const trail = [];
  // shows: how clearly it shows between the windows; not at all where the first or the last one's sill hides it.
  let along = 0, shows = 0;
  const shadow = { kind: 'skyshadow', layer: -2, owner: me, behind: false, sail, draw(now) {
    drawSpecks(trail, me.s, now);
    if (!shadow.behind || shows <= 0) return;
    const hue = hueAt(along);
    drawBehind(me, now, SHADOW.alpha * shows, c => blendHex(c, hue, SHADOW.dye));
  } };
  function sail(win, now) {
    if (Math.abs(me.x - win.x) > (win.w / 2) * win.s + size.w * me.s || Math.abs(me.y - win.y) > (win.h + tall) * 1.2 * Math.max(win.s, me.s)) return;
    drawSpecks(trail, me.s, now);
    drawBehind(me, now);
  }
  const goBehind = () => { shadow.behind = true; me.alpha = 0; };
  const comeOut = () => { shadow.behind = false; me.alpha = 1; };
  // The last window stays on its spot when someone moves what it's on.
  const follow = () => { end = spotPoint(me, spot) || end; last.x = end.x + offset; last.y = end.y; return end; };
  const during = (ms, fn) => animate(ms, g, t => fn(t, follow()));
  const sunk = part => Math.min(part * tall, tall - 4);      // so much of it behind the sill, a flat one less: it still shows
  const under = (at, k, part) => at.y + sunk(part) * k;
  try {
    // A title bar slides open over its head, and out of it comes a cord. It hops up at it, and down
    // comes the blind. A big one gets a small one's bar first, and looks at it till it's wide enough.
    p.eyes = 'up';
    first.barAt = clockNow(); props.add(shadow); props.add(first);
    if (size.w > 26) {
      first.wide = 0.4; await wait(240, g);
      p.blink = true; await wait(90, g); p.blink = false;
      await animate(130, g, t => { first.wide = 0.4 + 0.6 * easeOut(t); });
    } else await wait(130, g);
    p.armR = 'up'; await tick(g);
    await pullCord(first, g, () => { first.dropAt = clockNow(); });
    await wait(60, g);
    p.armR = 'side';
    if (dir) p.eyes = dir < 0 ? 'left' : 'right'; else p.eyes = end.y < me.y ? 'up' : 'down';
    await wait(150, g);
    // In it hops: up in front of the sill, down behind it, but never quite out of sight.
    pulse(me, 'squash'); await wait(80, g);
    setShape(me, 'stretch');
    Object.assign(p, { armL: 'up', armR: 'up', legs: 'spread', eyes: 'wide' });
    await animate(130, g, t => { me.y = from.y - 3 * s * easeOut(t); });
    goBehind();
    await animate(170, g, t => { me.y = lerp(from.y - 3 * s, under(from, s, 0.55), t * t); });
    // Behind the desktop it sails along the row, the windows rolling down just ahead of it.
    setShape(me, 'normal');
    me.rotAround = 'center';
    const through = windows.slice(1, -1).map(win => ({ x: win.x, y: win.y - win.s * (1 + (win.h - tall) / 2) }));
    const goal = follow(), way = smooth([{ x: from.x, y: under(from, s, 0.55) }, ...through, { x: goal.x, y: under(goal, s1, 0.6) }]);
    const ms = clamp(560 + 5 * (way.length / Math.max(s, s1)), 750, 3100), t0 = clockNow();
    const { opens, closes } = timetable(way.marks.map(m => (m / way.length) * ms));
    windows.forEach((win, i) => {
      if (i) { win.barAt = t0 + opens[i]; win.dropAt = win.barAt + BAR_MS - 30; props.add(win); }
      if (closes[i] != null) win.rollAt = t0 + closes[i];
    });
    let speck = 0;
    await during(ms, (t, at) => {
      const d = pace(way, t), q = way.at(d), next = way.at(d + 2 * s), now = clockNow(), late = t * t * (3 - 2 * t);
      // (Its spot may have moved meanwhile, and between two windows high up the way must not leave the screen.)
      const x = q.x + (at.x - goal.x) * late, y = Math.max(q.y + (at.y - goal.y) * late, Math.min((tall + 1) * me.s, from.y, at.y));
      const ahead = (next.x - q.x) / (Math.hypot(next.x - q.x, next.y - q.y) || 1);     // how much of its way goes sideways just now
      along = t; me.s = scaleAt(s, s1, t); me.x = x; me.y = y;
      shows = clamp(Math.min(d, way.length - d) / ((size.w / 2) * me.s), 0, 1);
      me.rot = (ahead * 0.3 + Math.sin(now / 170) * 0.07) * Math.min(1, t * 6, (1 - t) * 8);   // leaning into it, bobbing a little
      p.eyes = t < 0.2 ? 'wide' : dir < 0 ? 'left' : dir > 0 ? 'right' : 'center';
      if (now > speck && shows > 0.5) {
        speck = now + 30;
        trail.push({ x: x - ahead * 3 * me.s + rand(-3.5, 3.5) * me.s, y: y - rand(0.15, 0.95) * tall * me.s, at: now, color: chance(0.6) ? GOLD : mixHex(hueAt(t), 1.15) });
        if (trail.length > 30) trail.shift();
      }
    });
    // It comes up behind the last sill and peeks over it: back at the row rolling up, then ahead. A flat
    // one pops up high above the sill first, tilting over to look.
    me.rot = 0; me.rotAround = 'feet'; me.s = s1; along = 1; shows = 0;
    const low = peekDepth(me, tall), pop = clamp(FLAT + 2 - tall, 0, 5), back = dir || 1;
    const rise = (row0, row1, ease, tilt = () => 0) => (t, at) => { me.x = at.x; me.y = at.y + lerp(row0, row1, ease(t)) * s1; me.rot = tilt(t); };
    p.eyes = back > 0 ? 'left' : 'right';
    await during(170, rise(sunk(0.6), low - pop, easeOut, t => (pop ? -back * 0.2 * t : 0)));
    await during(170, rise(low - pop, low - pop, easeOut, () => (pop ? -back * 0.2 : 0)));
    p.eyes = back > 0 ? 'right' : 'left';
    if (pop) await during(120, rise(low - pop, low, t => t * t, t => -back * 0.2 * (1 - t)));
    await during(pop ? 110 : 180, rise(low, low, easeOut));
    p.eyes = 'center';
    // Out it hops, in front of the sill again.
    await during(80, rise(low, low + 1.5, t => t));
    setShape(me, 'stretch');
    await during(150, rise(low + 1.5, -3, easeOut));
    comeOut();
    setShape(me, 'normal');
    await during(120, rise(-3, 0, t => t * t));
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand' });
    pulse(me, 'squash');
    // The last one rolls up too. Now and then, after a short way, it sticks halfway, gone pale: it looks up
    // at it and gives the cord two good tugs.
    p.eyes = 'up';
    if (ms < 2100 && chance(STICKS)) {
      last.rollAt = null;
      await during(180, t => { last.hangs = 1 - 0.45 * easeOut(t); last.pale = t; });
      await during(560, () => {});
      p.armR = 'up'; await tick(g);
      await pullCord(last, g, () => { last.pale = 0; last.rollAt = clockNow() + 90; }, 2);   // up it flies
      p.armR = 'side'; p.eyes = 'wide';
    } else last.rollAt = clockNow() + 20;
    while (!gone(last, clockNow())) { await tick(g); follow(); }
    close(last);
    p.eyes = 'center';
    return true;
  } finally {
    Object.assign(me, { alpha: 1, rot: 0, rotAround: 'feet', jump: 0 });
    props.delete(shadow);
    for (const win of windows) props.delete(win);
  }
}
