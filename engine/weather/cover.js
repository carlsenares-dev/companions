// Big snowballs on the glass (big.js throws them): each bursts over a good part of the page, one after the other, until most of it is covered. That sticks for a moment, slides down in streaks and is gone; what the pointer
// comes to comes off. Clicks go through it (nothing here is ever a thing that can be grabbed), and ends() takes all of it off at once.
//
// A burst one is a picture of one pixel a unit, made ahead (makes(), a part of it in each call, while they still build) and drawn scaled up, in strips as wide as a few units: each strip goes down at a pace of its own and
// loses its snow from above. The pointer wipes by clearing in that picture. So a frame costs a few hundred cut-outs of pictures, however large the page is. The numbers are `cover` in snow-big.js, lengths in units.
//
// It goes by the time since each one burst, in this page's time, and by the computer's as well: where nobody drew for longer than `gap` (a page that was paused, or stood still) all of it is gone with the next step.
import { env, clamp, density, easeOut, lerp, pick, rand } from '../core.js';
import { clockNow } from '../clock.js';
import * as fx from '../particles.js';
import { SNOW } from '../abilities/snowball.js';
import { discsFor } from './balllook.js';

const TURN = 2 * Math.PI, ANGLES = 720;

// The places for `most` of them at most on a page of W x H units, with `R` as the reach of their snow: each where most of the page is still free, until so much of it (`enough`, a share) is covered or another one would hardly add to that: [{ x, y }]. may(x, y): whether one can be there.
export function placesFor(W, H, R, { most, enough, adds }, random = Math.random, may = () => true) {
  const step = R / 5, points = [], places = [];
  for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) points.push({ x, y, free: true });
  while (places.length < most && points.filter(p => !p.free).length < enough * points.length) {
    let best = null, gains = adds * points.length;
    for (let k = 0; k < 60; k++) {
      const x = W * (0.06 + 0.88 * random()), y = H * (0.1 + 0.7 * random()), n = !may(x, y) ? 0 : points.reduce((sum, p) => sum + (p.free && (p.x - x) ** 2 + (p.y - y) ** 2 < R * R ? 1 : 0), 0);
      if (n > gains) { gains = n; best = { x, y }; }
    }
    if (!best) break;
    places.push(best);
    for (const p of points) if ((p.x - best.x) ** 2 + (p.y - best.y) ** 2 < R * R) p.free = false;
  }
  return places;
}

// And how much of the page those cover (a share).
export function shareOf(W, H, R, places) {
  const step = R / 5;
  let all = 0, covers = 0;
  for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) { all++; if (places.some(p => (p.x - x) ** 2 + (p.y - y) ** 2 < R * R)) covers++; }
  return covers / all;
}

// How far it reaches from its middle at each angle: a ragged clump with arms, some of them long; and the drops around it, [x, y, radius].
export function shapeOf(R, arms, random = Math.random) {
  const between = (a, b) => a + (b - a) * random(), waves = [2, 3, 5, 9, 17].map(n => [n, between(0, TURN), 0.09 / Math.sqrt(n)]), out = new Float32Array(ANGLES), drops = [];
  const far = Array.from({ length: arms }, (_, i) => { const big = random() ** 1.5; return { at: (i + between(0, 1)) / arms * TURN, long: lerp(0.84, 1.02, big), wide: between(0.06, 0.11) * lerp(1, 1.5, big) }; });
  for (let i = 0; i < ANGLES; i++) {
    const at = i / ANGLES * TURN;
    let r = 0.76 + waves.reduce((sum, [n, from, much]) => sum + much * Math.sin(n * at + from), 0);
    for (const arm of far) { const off = Math.abs(((at - arm.at + 1.5 * TURN) % TURN) - TURN / 2) / arm.wide; if (off < 1) r = Math.max(r, lerp(arm.long, r, off ** 3)); }
    out[i] = r * R;
  }
  for (let i = 0; i < 2 * arms; i++) { const at = between(0, TURN), r = R * between(0.012, 0.04), far = R * between(0.96, 1.1); drops.push([Math.cos(at) * far, Math.sin(at) * far, r]); }
  return { out, drops };
}

export function createCover({ kind, lessFlashing = () => false }) {
  const own = kind.cover, { colors } = kind, tones = colors.ball, disc = discsFor(kind);
  let shelf = [], making = null;                            // the pictures that are ready, and the one that is being made
  let flying = [], lying = [], pointer = null, wall = null, first = null;
  const seen = { burst: 0, wiped: 0 };

  // ---------- made ahead ----------
  const reach = () => Math.round(Math.min(env.W, env.H) / env.S * own.reach);
  // One more is made, `rows` of it a call; true once `n` are ready.
  function makes(n, rows = own.rows) {
    if (shelf.length >= n) return true;
    const R = making?.R ?? reach();
    if (!making) {
      const size = Math.ceil(1.12 * R), canvas = document.createElement('canvas');
      canvas.width = canvas.height = 2 * size;
      const lumps = Array.from({ length: own.lumps }, () => { const at = rand(0, TURN), far = R * 0.66 * Math.sqrt(rand(0, 1)); return [Math.cos(at) * far, Math.sin(at) * far, R * rand(0.05, 0.13)]; });
      making = { R, size, canvas, ctx: canvas.getContext('2d'), row: -size, lumps, ...shapeOf(R, own.arms) };
    }
    const { size, ctx, out, drops, lumps } = making;
    for (const end = Math.min(size, making.row + rows); making.row < end; making.row++) {
      const y = making.row + 0.5;
      let from = null, was = null;
      const near = lumps.filter(([, cy, r]) => Math.abs(y - cy) < r + 4), by = drops.filter(([, cy, r]) => Math.abs(y - cy) < r);
      for (let c = -size; c <= size; c++) {
        const color = c < size ? toneAt(c + 0.5, y, out, near, by, R) : null;
        if (color === was) continue;
        if (was) { ctx.fillStyle = was; ctx.fillRect(from + size, making.row + size, c - from, 1); }
        from = c; was = color;
      }
    }
    if (making.row >= size) { shelf.push(making); making = null; }
    return shelf.length >= n;
  }
  // The light comes from above and the left: white there, and a soft blue towards the lower right, with a thin rim. Lumps lie in it, each with a shade under its lower right.
  function toneAt(x, y, out, lumps, drops, R) {
    const d = Math.hypot(x, y), angle = Math.atan2(y, x), rim = out[Math.floor((angle / TURN + 1) % 1 * ANGLES)] - d;
    if (rim <= 0) return drops.some(([cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 < r * r) ? (y > 0 ? tones.turns[2] : tones.turns[1]) : null;
    const low = (x + y) / (d || 1) / Math.SQRT2;            // (1: towards the lower right)
    if (rim <= 1.4) return low > -0.2 ? tones.rim[1] : tones.rim[0];
    if (low > 0 && rim < R * 0.05 * low + 2) return tones.turns[2];
    if (low > 0 && rim < R * 0.11 * low + 3) return tones.turns[1];
    for (const [cx, cy, r] of lumps) {
      const at = Math.hypot(x - cx, y - cy);
      if (at > r) { if (Math.hypot(x - cx - 0.12 * r - 1, y - cy - 0.16 * r - 1) <= r) return tones.turns[1]; } else if (Math.hypot(x - cx - 0.3 * r, y - cy - 0.38 * r) > r) return colors.top;
    }
    return low < -0.35 && rim < R * 0.12 ? colors.top : tones.turns[0];
  }

  // ---------- on their way ----------
  // One flies from there (page pixels, `r` units large) to that place (page pixels), `up` over the straight line, and bursts. What it gives says how it goes: { state: 'flying', then 'burst' or 'lost' }.
  function flies({ x, y, r }, to) {
    const one = { state: 'flying', from: clockNow(), x0: x, y0: y, r0: r, x, y, r, to, angle: 0 };
    flying.push(one);
    first ??= Date.now();
    return one;
  }
  function comes(one, now) {
    const t = clamp((now - one.from) / own.flies, 0, 1), near = reach() * own.near, r = one.r0 / (1 - t * (1 - one.r0 / near)), part = (t + (r - one.r0) / (near - one.r0)) / 2;
    Object.assign(one, { r, x: lerp(one.x0, one.to.x, part), y: lerp(one.y0, one.to.y, part) - 4 * own.up * env.S * t * (1 - t), angle: own.spin * t });
    // (Never two of them sooner after each other, however long the frames were since they flew: until then it is as good as there.)
    if (t >= 1 && !(now - lying.at(-1)?.since < own.between)) bursts(one, now);
  }
  function bursts(one, now) {
    const { x, y } = one.to;
    while (!shelf.length) makes(1, Infinity);
    const { canvas, ctx, size, R } = shelf.shift(), strips = [], [w1, w2, w3] = [rand(0, TURN), rand(0, TURN), rand(0, TURN)];
    // (Neighbours go down nearly alike, in broad tongues with a ragged edge, and only here and there one runs ahead.)
    for (let c = 0; c < 2 * size;) {
      const wide = Math.min(2 * size - c, Math.round(rand(...own.streak))), at = c / size, broad = 0.5 + 0.26 * Math.sin(5 * at + w1) + 0.16 * Math.sin(13 * at + w2) + 0.08 * Math.sin(31 * at + w3);
      strips.push({ c, wide, pace: clamp(broad + rand(-0.06, 0.06) + (rand(0, 1) < 0.08 ? 0.25 : 0), 0.05, 1.2) });
      c += wide;
    }
    lying.push({ x, y, size, canvas, ctx, strips, since: now });
    for (let k = 0; k < own.specks; k++) { const a = TURN * rand(0, 1), v = rand(40, 150) * env.S; speck(x + Math.cos(a) * R * 0.6 * env.S, y + Math.sin(a) * R * 0.6 * env.S, Math.cos(a) * v, Math.sin(a) * v - 20 * env.S, k); }
    seen.burst++;
    one.state = 'burst';
  }
  function speck(x, y, vx, vy, k) { fx.emit({ kind: 'square', x, y, vx, vy, g: 160 * env.S, life: rand(380, 720), size: rand(0.9, 2.4), color: k % 4 ? pick(SNOW) : tones.rim[1], shrink: true, fade: 1 }); }

  // ---------- on the glass ----------
  // All of it slides at the same time, `stays` after the last one burst; or since it was called off (`hurry`), then it's a matter of `sooner`.
  let slides = null, lasts = own.slides, more = false;
  // more: whether another one comes. (Until then all sticks there.)
  function waits(others) { more = others; }
  const partOf = now => (slides === null ? 0 : clamp((now - slides) / lasts, 0, 1));
  // How far a strip came down, and how much of it is gone from above, both in units.
  const downBy = ({ pace }, part) => Math.round(own.down * pace * part ** 1.5);
  const goneOf = ({ pace }, part, size) => Math.round(2 * size * clamp(part * (1 + own.late * pace) - own.late * (0.5 - 0.5 * pace) * (1 - part), 0, 1));
  function wipes(one, a, b, part) {
    const { S } = env, { size, ctx, strips } = one, reach = own.wipes, toX = v => (v - one.x) / S + size, toY = v => (v - one.y) / S + size, long = Math.hypot(b.x - a.x, b.y - a.y) / S, n = Math.max(1, Math.ceil(long / (reach / 2)));
    for (let k = 0; k <= n; k++) {
      const x = toX(lerp(a.x, b.x, k / n)), y = toY(lerp(a.y, b.y, k / n));
      if (x < -reach || x > 2 * size + reach || y < -reach - own.down || y > 2 * size + reach + own.down) continue;
      for (const strip of strips) {
        if (strip.c + strip.wide < x - reach || strip.c > x + reach) continue;
        const down = downBy(strip, part);
        for (let c = strip.c; c < strip.c + strip.wide; c++) { const half = Math.sqrt(Math.max(0, reach * reach - (c + 0.5 - x) ** 2)); if (half >= 0.5) ctx.clearRect(c, Math.round(y - half) - down, 1, Math.round(2 * half)); }
      }
    }
    if (long > 0.5) { seen.wiped++; for (let k = 0; k < 2; k++) speck(b.x + rand(-reach, reach) * S, b.y + rand(-reach, reach) * S, (b.x - a.x) * rand(2, 6), rand(-20, 10) * S, k); }
  }

  // Asked in every frame. True: the page stood still, or all of it takes longer than it may. Then nothing of it is there any more, and whoever throws has to stop as well.
  function step(p) {
    const now = clockNow(), at = Date.now(), late = wall !== null && (at - wall > own.gap || at < wall || (first !== null && at - first >= own.longest));
    wall = at;
    if (late) { clear(); return true; }
    for (const one of flying) comes(one, now);
    flying = flying.filter(({ state }) => state === 'flying');
    if (lying.length) {
      if (slides === null && !flying.length && !more && now - lying.at(-1).since >= own.stays) slides = now;
      const part = partOf(now);
      if (p) for (const one of lying) wipes(one, pointer ?? p, p, part);
      if (part >= 1) clear();
    }
    pointer = p;
    return false;
  }
  // It's called off: none bursts any more, and what lies there is gone within `sooner`.
  function ends() {
    for (const one of flying) { one.state = 'lost'; for (let k = 0; k < 10; k++) speck(one.x, one.y, rand(-40, 40) * env.S, rand(-40, 10) * env.S, k); }
    flying = []; more = false;
    if (!lying.length) { clear(); return; }
    const now = clockNow(), part = partOf(now);
    if (slides === null || (1 - part) * lasts > own.sooner) { lasts = own.sooner / (1 - part); slides = now - part * lasts; }
  }
  // Nothing of it is there any more, at once. (The pictures, too.)
  function clear() {
    for (const one of flying) one.state = 'lost';
    for (const { canvas } of [...lying, ...shelf, ...(making ? [making] : [])]) canvas.width = canvas.height = 0;
    flying = []; lying = []; shelf = []; making = null; slides = first = null; lasts = own.slides; more = false; pointer = null;
  }

  // ---------- drawn ----------
  function draw(now) {
    const { ctx, S } = env, dpr = density(), snap = v => Math.round(v * dpr) / dpr;
    if (!lying.length && !flying.length) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const part = partOf(now), opens = lessFlashing() ? own.softly : own.bursts;
    for (const one of lying) {
      // (Called off meanwhile, it opens no further, and fades.)
      const { size, canvas, strips, x, y } = one, open = clamp((Math.min(now, slides ?? now) - one.since) / opens, 0, 1), opened = lerp(own.opens, 1, easeOut(open));
      if (opened < 1) {
        ctx.globalAlpha = (lessFlashing() ? open : 1) * (1 - part);
        const wide = 2 * size * S * opened;
        ctx.drawImage(canvas, snap(x - wide / 2), snap(y - wide / 2), snap(wide), snap(wide));
        ctx.globalAlpha = 1;
        continue;
      }
      const left = x - size * S, top = y - size * S;
      if (part === 0) { ctx.drawImage(canvas, snap(left), snap(top), 2 * size * S, 2 * size * S); continue; }
      for (const strip of strips) {
        const gone = goneOf(strip, part, size), rows = 2 * size - gone, x0 = snap(left + strip.c * S);
        if (rows > 0) ctx.drawImage(canvas, strip.c, gone, strip.wide, rows, x0, snap(top + (gone + downBy(strip, part)) * S), snap(left + (strip.c + strip.wide) * S) - x0, rows * S);
      }
    }
    // (The nearer it is the larger are its own pixels: it is one drawing.)
    for (const one of flying) {
      const across = own.drawn, k = 2 * one.r / across;
      ctx.save();
      ctx.translate(one.x, one.y); ctx.scale(k, k);
      disc(across, across * kind.mounds.fine, -across * S / 2, -across * S / 2, one.angle);
      ctx.restore();
    }
    ctx.restore();
  }

  const busy = () => flying.length > 0 || lying.length > 0;
  return { makes, flies, waits, step, ends, clear, draw, busy, reach, now: () => ({ flying, lying, slides, ready: shelf.length, ...seen }) };
}
