// What the snowball (ball.js) looks like: round, `across` units wide, in the tones of the hills it lies in (heaps.js), of the same fine pixels. The light comes from above and the left, however far it has
// rolled: white there, a soft blue below and to the right, and a thin rim, just enough to be seen on a white window. Over that lies what turns as it rolls, small lumps, and on a big one the
// snow it was rolled up from, in a spiral that is broken off here and there. Both drawings are made once for each size. ballSquares() is a ball of whole units with a darker rim all around: the snowmen's (manlook.js).
import { env, hash, lerp } from '../core.js';
import { keeps } from '../lost.js';
import { SPARKS } from '../abilities/gilded.js';

const TURN = 2 * Math.PI;
// Where its lumps are: [angle, how far out of all the way to the rim, how many squares wide and high, for balls from so many units across on, and up to so many].
const LUMPS = [
  [3.9, 0.5, 2, 1, 0, 19], [0.55, 0.45, 1, 2, 0, 19], [2.3, 0.62, 2, 1, 11, 19], [5.4, 0.62, 1, 1, 11, 19], [1.45, 0.7, 2, 2, 14, 19], [3.1, 0.2, 1, 1, 14, 19], [4.75, 0.72, 2, 1, 17, 19], [2.75, 0.75, 1, 2, 17, 19],
  [0.5, 0.42, 2, 2, 20, 99], [3.3, 0.66, 3, 2, 20, 99], [5.5, 0.68, 2, 2, 20, 99], [1.75, 0.68, 2, 3, 24, 99], [4.3, 0.36, 2, 1, 24, 99], [2.4, 0.4, 1, 2, 28, 99], [0.1, 0.74, 2, 2, 32, 99],
];
// The spiral of the snow on a big one, from `from` units across on: it goes from `inner` to `outer` of the way out and ends at the angle `at`, going round once
// more for every `every` units across, with a gap wherever `gaps` ([from, to], angles back from its end) says.
const BIG = { from: 20, inner: 0.2, outer: 0.8, every: 19, at: 1.2, gaps: [[1.3, 1.75], [3.7, 4.3], [6.9, 7.5], [9.6, 10.4]] };

const roundOf = across => (c, r) => (c + 0.5 - across / 2) ** 2 + (r + 0.5 - across / 2) ** 2 <= (across / 2) ** 2;      // (which squares are its own)

// The squares its lumps are on: 'column,row'.
const lumpsOf = across => new Set(LUMPS.filter(([, , , , from, to]) => across >= from && across <= to).flatMap(([angle, out, wide, high]) => {
  const R = across / 2, c = Math.round(R + Math.cos(angle) * out * R - wide / 2), r = Math.round(R + Math.sin(angle) * out * R - high / 2);
  return Array.from({ length: wide * high }, (_, i) => `${c + i % wide},${r + Math.floor(i / wide)}`);
}));
// Its squares: [column, row, color], a color of snow.js.
export function ballSquares(across, { rim, shade, body, top, seam }) {
  const R = across / 2, inside = roundOf(across), rolled = across >= BIG.from ? spiral(R) : null, squares = [];
  // How many squares in from the outside: 0 for the rim.
  const deep = (c, r) => { let n = 0; while (n < 4 && inside(c - n - 1, r) && inside(c + n + 1, r) && inside(c, r - n - 1) && inside(c, r + n + 1)) n++; return n; };
  const rings = across < 11 ? [rim, body] : across < 15 ? [rim, shade, body] : [rim, shade, body, body];
  const lumps = lumpsOf(across);
  for (let r = 0; r < across; r++) for (let c = 0; c < across; c++) {
    if (!inside(c, r)) continue;
    const n = deep(c, r), at = `${c},${r}`, wound = n > 1 && rolled?.get(at);
    squares.push([c, r, wound ? (wound === 'seam' ? seam : body) : n && lumps.has(at) ? shade : rings[n] ?? top]);
  }
  return squares;
}
// The spiral on a ball of that radius: the 'seam' itself, and what is 'beside' it, on its inner side.
function spiral(R) {
  const on = new Map(), long = 2 * R / BIG.every * TURN, steps = Math.ceil(long * R * 2);
  for (let i = 0; i <= steps; i++) {
    const back = long * i / steps, angle = BIG.at - back, out = lerp(BIG.outer, BIG.inner, i / steps) * R;
    if (BIG.gaps.some(([from, to]) => back >= from && back <= to)) continue;
    const at = far => `${Math.floor(R + Math.cos(angle) * far)},${Math.floor(R + Math.sin(angle) * far)}`;
    on.set(at(out), 'seam');
    if (!on.has(at(out - 1))) on.set(at(out - 1), 'beside');
  }
  return on;
}

// One of r units is drawn as many whole units across. How large that is from its middle, in pixels, and where its middle is then, across or down: it begins on a
// whole pixel.
const acrossOf = r => Math.max(1, Math.round(2 * r));
export const drawnRadius = r => acrossOf(r) * env.S / 2;
export const onPixels = (middle, half) => Math.round(middle - half) + half;
// The upper left square, [column, row], of an upright box in one of r units that reaches so far up of all the way to its rim, as wide as it can be with nothing but
// the ball in it.
export function boxIn(r, part) {
  const across = acrossOf(r), inside = roundOf(across), row = Math.ceil(across / 2 * (1 - part));
  let c = 0;
  while (!inside(c, row)) c++;
  return [c, row];
}

// The person's ball in fine pixels, `m` a unit: [column, row, color], as it is lit, and [column, row] of what turns on it.
function litSquares(across, m, { rim, turns }) {
  const wide = across * m, R = wide / 2, inside = roundOf(wide), squares = [];
  for (let r = 0; r < wide; r++) for (let c = 0; c < wide; c++) {
    if (!inside(c, r)) continue;
    const x = (c + 0.5 - R) / R, y = (r + 0.5 - R) / R, edge = !inside(c - 1, r) || !inside(c + 1, r) || !inside(c, r - 1) || !inside(c, r + 1);
    // (How far it is from where the light falls on it.)
    const far = Math.hypot(x + 0.3, y + 0.42);
    squares.push([c, r, edge ? rim[x + 1.4 * y > 0.3 ? 1 : 0] : far < 0.92 ? null : turns[far < 1.1 ? 0 : far < 1.3 ? 1 : 2]]);
  }
  return squares;
}
function markSquares(across, m) {
  const all = lumpsOf(across), on = (c, r) => all.has(`${Math.floor(c / m)},${Math.floor(r / m)}`), wide = across * m, squares = [];
  if (across >= BIG.from) for (const [at, is] of spiral(across / 2)) if (is === 'seam') all.add(at);
  // (Not on the rim. And corners of theirs that stand out are taken off: soft lumps.)
  for (let r = 0; r < wide; r++) for (let c = 0; c < wide; c++) if (on(c, r) && Math.hypot(c + 0.5 - wide / 2, r + 0.5 - wide / 2) < wide / 2 - m && (on(c - 1, r) || on(c + 1, r)) && (on(c, r - 1) || on(c, r + 1))) squares.push([c, r]);
  return squares;
}

let lost = 0;                                            // how often the browser has lost the pictures
keeps(() => { lost++; });

export function createBallLook({ colors, mounds: { fine: m }, glints: { every, chance }, ball: { twinkles: often } }) {
  const lit = { canvas: null }, marks = { canvas: null }, { ball: own } = colors;
  // One of them in the screen's own pixels, with an empty one all around, so that its edges stay straight and soft when it's turned.
  function picture(made, squares, across, S, dpr) {
    if (made.across === across && made.S === S && made.dpr === dpr && made.since === lost) return made.canvas;
    made.canvas ??= document.createElement('canvas');
    const side = Math.round(across * S * dpr) + 2, ctx = made.canvas.getContext('2d');
    made.canvas.width = made.canvas.height = side;
    const at = k => 1 + Math.round(k * S / m * dpr);
    for (const [c, r, color] of squares()) { ctx.fillStyle = color ?? colors.top; ctx.fillRect(at(c), at(r), at(c + 1) - at(c), at(r + 1) - at(r)); }
    Object.assign(made, { across, S, dpr, since: lost });
    return made.canvas;
  }

  // The ball with its middle at (x, y), r units large. Nothing of it shows above `sky` or below `ground` (it sinks away); `twinkles`: now and then it catches the light; `gold`: a gold sparkle on it, again
  // and again: it is for the person. `shadow`: it lies there, 1: on something hard, 2: in snow.
  return function draw(r, now, { x, y, angle, sky = -Infinity, ground = Infinity, twinkles = false, gold = false, shadow = 0 }) {
    const { ctx, S } = env, dpr = globalThis.devicePixelRatio || 1, half = drawnRadius(r), left = onPixels(x, half) - half, top = onPixels(y, half) - half, across = acrossOf(r);
    ctx.save();
    const from = Math.max(top - S, sky), to = Math.min(top + 2 * half + S, Math.round(ground));
    if (from > top - S || to < top + 2 * half + S) { ctx.beginPath(); ctx.rect(left - S, from, 2 * half + 2 * S, Math.max(0, to - from)); ctx.clip(); }
    if (shadow === 1) {
      ctx.fillStyle = colors.under; ctx.globalAlpha = 0.35;
      ctx.fillRect(left + S, top + 2 * half - S / m, 2 * half - 2 * S, S / m);
      ctx.globalAlpha = 1;
    }
    ctx.translate(left + half, top + half);
    const put = image => ctx.drawImage(image, -half - 1 / dpr, -half - 1 / dpr, image.width / dpr, image.height / dpr);
    put(picture(lit, () => litSquares(across, m, own), across, S, dpr));
    const turned = angle % TURN;
    if (turned) { ctx.rotate(turned); ctx.imageSmoothingEnabled = true; }
    put(picture(marks, () => markSquares(across, m).map(([c, r]) => [c, r, own.marks]), across, S, dpr));
    ctx.restore();
    if (twinkles) twinkle(ctx, left + half, top + half, half, S, now, sky);
    if (gold) sparkle(ctx, left + half, top + half, half, S, now, sky);
  };
  // It opens and closes in the first half of its time, each time somewhere else on the upper side.
  function sparkle(ctx, x, y, half, S, now, sky) {
    const turn = Math.floor(now / often), open = Math.sin(Math.PI * Math.min(1, 2 * (now / often - turn)));
    const u = Math.max(1, Math.round(S / 2)), arm = Math.round(4 * open) * u, short = Math.round(1.5 * open) * u;
    const angle = (-0.9 + 0.8 * hash(turn, 5, 9)) * Math.PI, X = Math.round(x + 0.75 * half * Math.cos(angle)), Y = Math.max(sky + arm, Math.round(y + 0.75 * half * Math.sin(angle)));
    if (!arm) return;
    ctx.fillStyle = SPARKS[2];
    ctx.fillRect(X - arm, Y, 2 * arm + u, u); ctx.fillRect(X, Y - arm, u, 2 * arm + u);
    ctx.fillRect(X - short, Y - short, 2 * short + u, 2 * short + u);
    ctx.fillStyle = SPARKS[0];
    ctx.fillRect(X - short, Y, 2 * short + u, u); ctx.fillRect(X, Y - short, u, 2 * short + u);
  }
  function twinkle(ctx, x, y, half, S, now, sky) {
    const turn = Math.floor(now / every);
    if (hash(turn, 5, 8) >= chance) return;
    const big = Math.abs((now % every) / every - 0.5) < 0.25, u = Math.max(1, Math.round(S / 2)), arm = big ? 2 * u : u;
    const X = Math.round(x + (hash(turn, 6, 8) - 0.65) * half), Y = Math.round(y - (0.25 + 0.4 * hash(turn, 7, 8)) * half);
    if (Y - arm < sky) return;
    ctx.fillStyle = colors.glint;
    ctx.fillRect(X - arm, Y, 2 * arm + u, u); ctx.fillRect(X, Y - arm, u, 2 * arm + u);
    ctx.fillStyle = colors.top; ctx.fillRect(X, Y, u, u);
  }
}
