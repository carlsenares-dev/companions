// What the snowball (ball.js) looks like: a round pixel drawing for each size, `across` units wide, made once and turned as a whole as it rolls. So it is lit
// from nowhere: darker towards the rim all around, which also shows it on a white window, and with lumps that make it look like snow and tell that it
// turns.
import { env, hash } from '../core.js';

const TURN = 2 * Math.PI;
// Where its lumps are: [angle, how far out of all the way to the rim, how many squares wide and high, for balls from so many units across on].
const LUMPS = [[3.9, 0.5, 2, 1, 0], [0.55, 0.45, 1, 2, 0], [2.3, 0.62, 2, 1, 11], [5.4, 0.62, 1, 1, 11], [1.45, 0.7, 2, 2, 14], [3.1, 0.2, 1, 1, 14], [4.75, 0.72, 2, 1, 17], [2.75, 0.75, 1, 2, 17]];

// Its squares: [column, row, color], a color of snow.js.
export function ballSquares(across, { rim, shade, body, top }) {
  const R = across / 2, inside = (c, r) => (c + 0.5 - R) ** 2 + (r + 0.5 - R) ** 2 <= R * R, squares = [];
  // How many squares in from the outside: 0 for the rim.
  const deep = (c, r) => { let n = 0; while (n < 4 && inside(c - n - 1, r) && inside(c + n + 1, r) && inside(c, r - n - 1) && inside(c, r + n + 1)) n++; return n; };
  const rings = across < 11 ? [rim, body] : across < 15 ? [rim, shade, body] : [rim, shade, body, body];
  const lumps = new Set(LUMPS.filter(([, , , , from]) => across >= from).flatMap(([angle, out, wide, high]) => {
    const c = Math.round(R + Math.cos(angle) * out * R - wide / 2), r = Math.round(R + Math.sin(angle) * out * R - high / 2);
    return Array.from({ length: wide * high }, (_, i) => `${c + i % wide},${r + Math.floor(i / wide)}`);
  }));
  for (let r = 0; r < across; r++) for (let c = 0; c < across; c++) {
    if (!inside(c, r)) continue;
    const n = deep(c, r);
    squares.push([c, r, n && lumps.has(`${c},${r}`) ? shade : rings[n] ?? top]);
  }
  return squares;
}

export function createBallLook({ colors, glints: { every, chance } }) {
  let canvas = null;
  const made = { across: 0, S: 0, dpr: 0 };
  // The drawing in the screen's own pixels, with an empty one all around, so that its edges stay straight and soft when it's turned.
  function picture(across, S, dpr) {
    if (made.across === across && made.S === S && made.dpr === dpr) return canvas;
    canvas ??= document.createElement('canvas');
    const side = Math.round(across * S * dpr) + 2, ctx = canvas.getContext('2d');
    canvas.width = canvas.height = side;
    const at = k => 1 + Math.round(k * S * dpr);
    for (const [c, r, color] of ballSquares(across, colors)) { ctx.fillStyle = color; ctx.fillRect(at(c), at(r), at(c + 1) - at(c), at(r + 1) - at(r)); }
    Object.assign(made, { across, S, dpr });
    return canvas;
  }

  // The ball with its middle at (x, y), or `dx` and `dy` beside that, r units large. `ground`: nothing of it shows below that (it sinks away);
  // `twinkles`: now and then it catches the light.
  return function draw({ x, y, r, angle }, now, { dx = 0, dy = 0, ground = Infinity, twinkles = false }) {
    const { ctx, S } = env, dpr = globalThis.devicePixelRatio || 1, across = Math.max(1, Math.round(2 * r)), half = across * S / 2;
    const left = Math.round(x + dx - half), top = Math.round(y + dy - half), image = picture(across, S, dpr);
    ctx.save();
    if (ground < Infinity) { ctx.beginPath(); ctx.rect(left - S, top - S, 2 * half + 2 * S, Math.max(0, Math.round(ground) - top + S)); ctx.clip(); }
    ctx.translate(left + half, top + half);
    const turned = angle % TURN;
    if (turned) { ctx.rotate(turned); ctx.imageSmoothingEnabled = true; }
    ctx.drawImage(image, -half - 1 / dpr, -half - 1 / dpr, image.width / dpr, image.height / dpr);
    ctx.restore();
    if (twinkles) twinkle(ctx, left + half, top + half, half, S, now);
  };
  function twinkle(ctx, x, y, half, S, now) {
    const turn = Math.floor(now / every);
    if (hash(turn, 5, 8) >= chance) return;
    const big = Math.abs((now % every) / every - 0.5) < 0.25, u = Math.max(1, Math.round(S / 2)), arm = big ? 2 * u : u;
    const X = Math.round(x + (hash(turn, 6, 8) - 0.65) * half), Y = Math.round(y - (0.25 + 0.4 * hash(turn, 7, 8)) * half);
    ctx.fillStyle = colors.sparkle;
    ctx.fillRect(X - arm, Y, 2 * arm + u, u); ctx.fillRect(X, Y - arm, u, 2 * arm + u);
    ctx.fillStyle = colors.top; ctx.fillRect(X, Y, u, u);
  }
}
