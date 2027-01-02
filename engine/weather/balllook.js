// What the snowball (ball.js) looks like: round, `across` units wide, in the tones of the hills it lies in (heaps.js), of fine pixels, two to a unit each way. The light comes from above and the left, however far it has
// rolled: white there, a soft blue below and to the right, and a thin rim, just enough to be seen on a white window. Over that lies what turns as it rolls: three soft lumps at most, as on the balls that a
// snowman is made of (manlook.js). The balls of a snowman of the person's own (stacklook.js) are the same ones. Each drawing is made once for its size.
import { env, hash } from '../core.js';
import { SPARKS } from '../abilities/gilded.js';
import { LUMPS, createShelf, pictureOf } from './manlook.js';

const TURN = 2 * Math.PI;
const LEANS = 0.7;                                       // how far each of its lumps is turned from the way it goes round (upright side by side two would be eyes)
const SOFT = [1, 0.7, 0.36];                             // where each of the three tones of a lump begins, from its edge to its middle

// Which squares are its own; pressed it is `tall` high, lower than it is wide.
export const roundOf = (across, tall = across) => (c, r) => ((c + 0.5) * 2 / across - 1) ** 2 + ((r + 0.5) * 2 / tall - 1) ** 2 <= 1;

// One of r units is drawn as many whole units across. How large that is from its middle, in pixels, and where its middle is then, across or down: it begins on a
// whole pixel.
export const acrossOf = r => Math.max(1, Math.round(2 * r));
export const drawnRadius = r => acrossOf(r) * env.S / 2;
export const onPixels = (middle, half) => Math.round(middle - half) + half;
// One that lies there takes a press on three boxes, one inside the other: only what is drawn of it, with its middle at (x, y), and nothing above `top`.
export function boxesOn(r, x, y, top) {
  const R = drawnRadius(r), left = onPixels(x, R) - R, up = onPixels(y, R) - R, list = [];
  for (const part of [0.4, 0.72, 0.93]) {
    const [c, row] = boxIn(r, part), from = Math.max(top, up + row * env.S), to = up + 2 * R - row * env.S;
    if (to > from) list.push({ x: left + c * env.S, y: from, width: 2 * (R - c * env.S), height: to - from });
  }
  return list;
}
// The upper left square, [column, row], of an upright box in one of r units that reaches so far up of all the way to its rim, as wide as it can be with nothing but
// the ball in it. (A small one has fewer rows than that: the one in its middle then, for in every row of its own there is a square that is.)
export function boxIn(r, part) {
  const across = acrossOf(r), inside = roundOf(across), row = Math.min(Math.ceil(across / 2 * (1 - part)), Math.floor((across - 1) / 2));
  let c = 0;
  while (!inside(c, row)) c++;
  return [c, row];
}

// The person's ball in fine pixels, `wide` across and `tall` high: [column, row, color], as it is lit, and for `across` units, `m` a unit, [column, row, color] of what turns on it.
export function litSquares(wide, tall, { ball: { rim, turns }, top }) {
  const inside = roundOf(wide, tall), squares = [];
  for (let r = 0; r < tall; r++) for (let c = 0; c < wide; c++) {
    if (!inside(c, r)) continue;
    const x = (c + 0.5) * 2 / wide - 1, y = (r + 0.5) * 2 / tall - 1, edge = !inside(c - 1, r) || !inside(c + 1, r) || !inside(c, r - 1) || !inside(c, r + 1);
    // (How far it is from where the light falls on it.)
    const far = Math.hypot(x + 0.3, y + 0.42);
    squares.push([c, r, edge ? rim[x + 1.4 * y > 0.3 ? 1 : 0] : far < 0.92 ? top : turns[far < 1.1 ? 0 : far < 1.3 ? 1 : 2]]);
  }
  return squares;
}
// (Each is a little longer than wide, and from its edge to its middle it comes up so softly that one only just sees it go round.)
export function markSquares(across, m, { marks }) {
  const wide = across * m, R = wide / 2, inside = roundOf(wide), squares = [];
  const lumps = LUMPS.filter(([, , from]) => across >= from).map(([angle, out, , size]) => {
    const long = Math.max(1, size * R);
    return { x: Math.round(R + Math.cos(angle) * out * R), y: Math.round(R + Math.sin(angle) * out * R), cos: Math.cos(angle + LEANS), sin: Math.sin(angle + LEANS), long, flat: Math.max(1, 0.75 * long) };
  });
  for (let r = 0; r < wide; r++) for (let c = 0; c < wide; c++) {
    if (!inside(c, r)) continue;
    const far = Math.min(...lumps.map(({ x, y, cos, sin, long, flat }) => { const dx = c + 0.5 - x, dy = r + 0.5 - y; return ((dx * cos + dy * sin) / flat) ** 2 + ((dy * cos - dx * sin) / long) ** 2 - 0.2 / long ** 2; }));
    const tone = marks[SOFT.filter(from => far <= from).length - 1];
    if (tone) squares.push([c, r, tone]);
  }
  return squares;
}

// Where it falls in two: how far beside its middle that goes, so far down (0: its top, 1: its underside), as a share of its radius.
export const crackAt = down => 0.1 * (Math.abs((down * 5) % 2 - 1) * 2 - 1);

// The balls in the sizes there are now, for whoever draws one: disc(across, tall, left, top, angle) draws one of so many units across, `tall` fine pixels high (pressed it
// is as much wider), its upper left corner there. `shows`: how much of its lumps does.
const MOST = 14;                                         // so many pictures are kept of each kind
const made = new WeakMap();
export function discsFor(kind) {
  if (!made.has(kind)) made.set(kind, createDiscs(kind));
  return made.get(kind);
}
function createDiscs({ colors, mounds: { fine: m } }) {
  const lit = createShelf(MOST), marks = createShelf(MOST);
  return function disc(across, tall, left, top, angle, shows = 1) {
    const { ctx, S } = env, f = S / m, round = across * m, wide = 2 * round - tall, half = f / 2, key = `${across},${tall},${S}`;
    // (A picture's place is seen from the middle of its first column.)
    const put = ({ canvas, x, y, wide: w, high }, cols, rows) => canvas && ctx.drawImage(canvas, x + half - cols * half, y - rows * half, w, high);
    ctx.save();
    ctx.translate(left + wide * half, top + tall * half);
    put(lit(key, () => pictureOf(litSquares(wide, tall, colors), f)), wide, tall);
    const turned = angle % TURN;
    if (tall !== round) { ctx.scale(wide / round, tall / round); ctx.imageSmoothingEnabled = true; }
    if (turned) { ctx.rotate(turned); ctx.imageSmoothingEnabled = true; }
    if (shows < 1) ctx.globalAlpha *= shows;
    // (They make what they come over a little darker, in the shade, too: so they can be followed all the way round.)
    ctx.globalCompositeOperation = 'multiply';
    put(marks(`${across},${S}`, () => pictureOf(markSquares(across, m, colors.ball), f)), round, round);
    ctx.restore();
  };
}

export function createBallLook(kind) {
  const { colors, mounds: { fine: m }, glints: { every, chance }, ball: { twinkles: often } } = kind, disc = discsFor(kind);
  // The ball with its middle at (x, y), r units large. Nothing of it shows above `sky` or below `ground` (it sinks away); `twinkles`: now and then it catches the light; `gold`: a gold sparkle on it, again
  // and again: it is for the person. `shadow`: it lies there, 1: on something hard, 2: in snow. `press`: it gives by that share of how high it is, down onto its underside. `crack`: it is about to fall in two, so far down, and `splits`: so far beside its middle (of its radius).
  return function draw(r, now, { x, y, angle, sky = -Infinity, ground = Infinity, twinkles = false, gold = false, shadow = 0, press = 0, crack = 0, splits = 0 }) {
    const { ctx, S } = env, half = drawnRadius(r), left = onPixels(x, half) - half, top = onPixels(y, half) - half, across = acrossOf(r);
    ctx.save();
    const from = Math.max(top - S, sky), to = Math.min(top + 2 * half + S, Math.round(ground));
    if (from > top - S || to < top + 2 * half + S) { ctx.beginPath(); ctx.rect(left - S, from, 2 * half + 2 * S, Math.max(0, to - from)); ctx.clip(); }
    if (shadow === 1) {
      ctx.fillStyle = colors.under; ctx.globalAlpha = 0.35;
      ctx.fillRect(left + S, top + 2 * half - S / m, 2 * half - 2 * S, S / m);
      ctx.globalAlpha = 1;
    }
    const f = S / m, round = across * m, flat = Math.round(round * press);
    disc(across, round - flat, left - flat * f / 2, top + flat * f, angle);
    if (crack) {
      ctx.fillStyle = colors.ball.rim[1];
      for (let r = flat, n = round - flat; r < flat + n * crack; r++) ctx.fillRect(left + half + Math.round((splits + crackAt(r / round)) * half / f) * f, top + r * f, f, f);
    }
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
