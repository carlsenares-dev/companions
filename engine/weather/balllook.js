// What the snowball (ball.js) looks like: round, `across` units wide, in the tones of the hills it lies in (heaps.js), of the same fine pixels. The light comes from above and the left, however far it has
// rolled: white there, a soft blue below and to the right, and a thin rim, just enough to be seen on a white window. Over that lies what turns as it rolls: three soft lumps at most, as on the balls that a
// snowman is made of (manlook.js). Both drawings are made once for each size.
import { env, hash } from '../core.js';
import { keeps } from '../lost.js';
import { SPARKS } from '../abilities/gilded.js';

const TURN = 2 * Math.PI;
// Its lumps, where a snowman's balls have theirs: [angle, how far out of all the way to the rim, how large of that, for balls from so many units across on].
const LUMPS = [[0.6, 0.5, 0.21, 0], [3.5, 0.45, 0.16, 6], [5.3, 0.62, 0.13, 10]];
const LEANS = 0.7;                                       // how far each is turned from the way it goes round (upright side by side two would be eyes)

export const roundOf = across => (c, r) => (c + 0.5 - across / 2) ** 2 + (r + 0.5 - across / 2) ** 2 <= (across / 2) ** 2;      // (which squares are its own)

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
// (Each is longer than wide, and paler toward its edge.)
export function markSquares(across, m, { marks, turns }) {
  const wide = across * m, R = wide / 2, inside = roundOf(wide), squares = [];
  const lumps = LUMPS.filter(([, , , from]) => across >= from).map(([angle, out, size]) => {
    const long = Math.max(1, size * R);
    return { x: Math.round(R + Math.cos(angle) * out * R), y: Math.round(R + Math.sin(angle) * out * R), cos: Math.cos(angle + LEANS), sin: Math.sin(angle + LEANS), long, flat: Math.max(1, 0.6 * long) };
  });
  for (let r = 0; r < wide; r++) for (let c = 0; c < wide; c++) {
    if (!inside(c, r)) continue;
    const far = Math.min(...lumps.map(({ x, y, cos, sin, long, flat }) => { const dx = c + 0.5 - x, dy = r + 0.5 - y; return ((dx * cos + dy * sin) / flat) ** 2 + ((dy * cos - dx * sin) / long) ** 2; }));
    if (far <= 1) squares.push([c, r, far < 0.55 ? marks : turns[0]]);
  }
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
    // (They make what they come over a little darker, in the shade, too: so they can be followed all the way round.)
    ctx.globalCompositeOperation = 'multiply';
    put(picture(marks, () => markSquares(across, m, own), across, S, dpr));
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
