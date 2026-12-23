// The flakes in the air. They are only for show: the snow that lies grows by the clock (field.js). Half of them fall far away, behind the
// windows and down to the floor, half near, in front of everything, down to the first edge they reach that has snow.
//
// Each falls all the way down the page and starts again above it, also while it can't be seen: so as many come in at the top at any moment,
// whatever the windows do, and nowhere do they get denser. No objects are made while they fall. They move by single pixels of the page, not by
// whole units: at 15 frames a second that is even, while by units they would stop for a frame now and then and jump aside.
import { env, hash } from '../core.js';

const OUT = 0, SEEN = 1, BEHIND = 2, DOWN = 3;             // not falling at all; in the air; behind a window; landed, and falling on unseen

// They are kept in order: the far ones, then the near dots, the small crosses and the sparkles.
export function createFlakes(kind, S, W, H) {
  const { per, most, far, crosses, sparkles } = kind.flakes, n = Math.min(most, Math.round(W * H / per));
  const sparks = Math.round(n * sparkles), crossed = Math.round(n * crosses), away = Math.round(n * far);
  return { kind, S, W, H, n, dots: away, crosses: n - sparks - crossed, sparkles: n - sparks,
    x: new Float32Array(n), at: new Float32Array(n), y: new Float32Array(n), speed: new Float32Array(n), swing: new Float32Array(n), state: new Uint8Array(n),
    on: false, wind: 0, share: 1, alpha: 0, fadeAt: Infinity, fades: 1, falling: 0, seen: 0 };      // (share: how strongly all of them are drawn, a part of 1; falling: how many are in the air; seen: how many of them can be seen now; at: in which column of the page's pixels each is drawn)
}

// It begins to snow. `whole`: all over the page at once (they appear softly), otherwise they come in from the top. Those still in the air fall on.
export function startFlakes(flakes, wind, whole) {
  const { n, H, state, y } = flakes;
  for (let i = 0; i < n; i++) if (state[i] === OUT) { begin(flakes, i); y[i] = Math.random() * H - (whole ? 0 : H); }
  Object.assign(flakes, { on: n > 0, wind: wind * flakes.kind.flakes.blown, fadeAt: Infinity });
}
function begin(flakes, i) {
  const { kind: { flakes: { speed } }, S, W, speed: speeds, swing, state, dots } = flakes, [least, most] = speed.pace;
  put(flakes, i, Math.random() * W); swing[i] = Math.random() * 2 * Math.PI;
  speeds[i] = (i < dots ? speed.far : speed.near) * S * (least + Math.random() * (most - least));
  state[i] = SEEN;
}
// It is at `to` now, across the page: past one edge it comes in at the other. What is kept is always in [0, W): the array rounds, so that a
// hair left of the page would be W itself.
function put({ x, W }, i, to) {
  x[i] = to < 0 ? to + W : to >= W ? to - W : to;
  if (!(x[i] >= 0 && x[i] < W)) x[i] = 0;
}

// No more come. What is in the air falls on for `after` ms and then fades within `fades`. Called again, the sooner end counts.
export function stopFlakes(flakes, now, after, fades) {
  flakes.on = false;
  if (now + after < flakes.fadeAt) { flakes.fadeAt = now + after; flakes.fades = fades; }
}
// All gone at once.
export function endFlakes(flakes) { flakes.on = false; flakes.alpha = flakes.falling = flakes.seen = 0; flakes.state.fill(OUT); }

// `dt` ms further. `windows` is the world's windowList(), `sky` where its screen begins (ceiling()): what is above that isn't seen. `blows`: what a gust adds to the wind just now.
export function stepFlakes(flakes, field, windows, dt, now, sky = 0, blows = 0) {
  if (!flakes.on && !flakes.falling) return;
  const { kind: { flakes: { sway, swing: rhythm, veil, comes } }, S, H, n, dots, x, at, y, speed, swing, state, on } = flakes, wind = flakes.wind + blows, seconds = dt / 1000;
  if (now < flakes.fadeAt) flakes.alpha = Math.min(1, flakes.alpha + dt / comes);
  else if ((flakes.alpha -= Math.min(dt, now - flakes.fadeAt) / flakes.fades) <= 0) { endFlakes(flakes); return; }
  const floor = field.heaps.get('floor'), last = field.landY.length - 1;
  // They sway by a soft wave: how far since the last step is the difference of two points of it, however far apart those are.
  const turn = 2 * Math.PI / rhythm, wide = sway * S / 1000 / turn, before = (now - dt) * turn, here = now * turn;
  let falling = 0, seen = 0;
  for (let i = 0; i < n; i++) {
    if (state[i] === OUT) continue;
    if (state[i] === DOWN && !on) { state[i] = OUT; continue; }
    y[i] += speed[i] * seconds;
    put(flakes, i, x[i] + wind * speed[i] * seconds + wide * (Math.cos(before + swing[i]) - Math.cos(here + swing[i])));
    // (Its column follows when it is clearly beside it: where the wave turns, a flake would jitter between two.)
    if (Math.abs(x[i] - at[i]) > 0.75) at[i] = Math.round(x[i]);
    if (y[i] >= H) {                                       // at the bottom: from the top again, as long as it snows
      const over = y[i] - H;
      if (!on) { state[i] = OUT; continue; }
      begin(flakes, i); y[i] = over - 2 * S;               // (2 units: a cross's arm doesn't show yet)
    }
    if (state[i] === DOWN) continue;
    if (y[i] < 0) { if (on) falling++; else state[i] = OUT; continue; }
    const k = Math.min(last, Math.floor(x[i] / S));
    if (i < dots) {
      if (floor && y[i] + S / 2 >= top(floor, x[i], S)) { state[i] = DOWN; continue; }
      state[i] = covered(windows, x[i], y[i]) ? BEHIND : SEEN;
    } else if (y[i] + S >= landing(field, k, x[i], S) || (field.veil[k] && hash(i, 5, 0) >= veil && covered(windows, x[i], y[i]))) { state[i] = DOWN; continue; }
    falling++;
    if (state[i] === SEEN && y[i] >= sky) seen++;
  }
  flakes.falling = falling; flakes.seen = flakes.alpha > 0 ? seen : 0;
  if (!on && !falling) endFlakes(flakes);
}

function covered(windows, x, y) {
  for (let i = 0; i < windows.length; i++) { const w = windows[i]; if (x >= w.l && x < w.r && y >= w.t && y < w.b) return true; }
  return false;
}
// How far down one comes in column k of the page: onto the snow that lies on the highest edge there.
function landing({ landY, landOwner, heaps }, k, x, S) {
  const owner = landOwner[k];
  return owner === null ? landY[k] : top(heaps.get(owner), x, S);
}
// The top of a heap's snow at x, as it is drawn (heaps.js).
function top({ x0, y, strip }, x, S) {
  const c = Math.floor((x - x0) / S);
  return strip && c >= 0 && c < strip.tall.length ? y - strip.tall[c] * S : y;
}

// Far ones are half a unit and faint, near ones a whole unit, or a cross three halves wide, or a twinkling sparkle. Each has a faint bluish
// shadow to the right and below: on a light wallpaper that is what shows it.
export function drawFlakes(flakes, now) {
  const { S, n, dots, crosses, sparkles, at, y, state, kind: { colors, flakes: { faint, shadow, twinkles } } } = flakes, { ctx } = env, alpha = flakes.alpha * flakes.share;
  const half = Math.max(1, Math.round(S / 2)), off = Math.max(1, Math.round(S / 4));
  // Those from `from` up to `to`, `by` further to the right and down.
  const each = (from, to, by, shape) => { for (let i = from; i < to; i++) if (state[i] === SEEN) shape(ctx, at[i] + by, Math.round(y[i]) + by, half, S, i); };
  const twinkle = (ctx, x, y, half, S, i) => (Math.floor(now / twinkles + i) % 2 ? cross : star)(ctx, x, y, half);
  ctx.save();
  ctx.fillStyle = colors.under; ctx.globalAlpha = shadow * alpha;
  each(0, dots, off, speck); each(dots, crosses, off, dot); each(crosses, sparkles, off, cross);
  ctx.fillStyle = colors.top; ctx.globalAlpha = faint * alpha;
  each(0, dots, 0, speck);
  ctx.globalAlpha = alpha;
  each(dots, crosses, 0, dot); each(crosses, sparkles, 0, cross);
  ctx.fillStyle = colors.cross; each(crosses, sparkles, 0, speck);
  ctx.fillStyle = colors.sparkle; each(sparkles, n, 0, twinkle);
  ctx.fillStyle = colors.top; each(sparkles, n, 0, speck);
  ctx.restore();
}
const speck = (ctx, x, y, half) => ctx.fillRect(x, y, half, half);
const dot = (ctx, x, y, half, S) => ctx.fillRect(x, y, S, S);
function cross(ctx, x, y, half) { ctx.fillRect(x - half, y, 3 * half, half); ctx.fillRect(x, y - half, half, 3 * half); }
function star(ctx, x, y, half) { ctx.fillRect(x - 2 * half, y, 5 * half, half); ctx.fillRect(x, y - 2 * half, half, 5 * half); }
