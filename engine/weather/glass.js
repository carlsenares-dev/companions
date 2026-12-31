// A snowball at the glass. Somebody throws one at the person, out of the screen: it comes closer, larger and larger, and bursts on the glass. There it sticks for a moment, slides down in streaks and is gone.
//
// It is small, and never in the way. It goes to a place beside its thrower that is free, with all it slides down: nobody is there, no window covers the page, and the pointer isn't near. It takes no click. What the pointer
// comes to of it comes off there, as from a pane that somebody wipes. And when the person goes on working one that is on its way falls apart in the air, and one that sticks there drops off at once. Never with less motion.
//
// From when it leaves the hand it is nobody's: whatever becomes of its thrower, it goes on. It leaves no snow behind. The numbers are `glass` in snow.js; it is drawn in fine pixels, as the ball is (balllook.js).
import { env, clamp, density, easeOut, lerp, pick, rand } from '../core.js';
import { clockNow } from '../clock.js';
import { idleIsHeld } from '../companion.js';
import { pointerAt } from '../pointer.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { SNOW } from '../abilities/snowball.js';
import { acrossOf, discsFor, onPixels } from './balllook.js';

// What a burst one looks like, `R` fine pixels from its middle to the ends of its arms: [column, row, color, thick], `thick` from 0 at its edge to 1 where most of it is. `random()`: from 0 to 1.
export function splashOf(R, { arms, colors: { rim, turns }, top }, random = Math.random) {
  const between = (a, b) => a + (b - a) * random(), turn = 2 * Math.PI, a = between(0, turn), b = between(0, turn), rounds = [];
  // Arms of different lengths go out from it all round, each with a drop at its end, and a few drops flew further.
  const far = Array.from({ length: arms }, (_, i) => { const at = (i + between(0, 1)) / arms * turn, big = random() ** 1.6, long = R * lerp(0.62, 1, big), wide = R * between(0.08, 0.13) * lerp(1, 1.5, big); return { x: Math.cos(at), y: Math.sin(at), long, wide }; });
  for (const { x, y, long, wide } of far) rounds.push([x * long * 0.94, y * long * 0.94, wide * 1.15]);
  for (let i = 0; i < arms / 2; i++) { const at = between(0, turn), out = R * between(0.9, 1.05); rounds.push([Math.cos(at) * out, Math.sin(at) * out, R * between(0.05, 0.09)]); }
  const thick = (x, y) => {
    const d = Math.hypot(x, y), at = Math.atan2(y, x), core = R * (0.6 + 0.06 * Math.sin(2 * at + a) + 0.05 * Math.sin(5 * at + b));
    let most = 1 - d / core;
    for (const arm of far) { const along = x * arm.x + y * arm.y, aside = Math.abs(x * arm.y - y * arm.x); if (along > 0 && along < arm.long) most = Math.max(most, 0.5 * (1 - aside / lerp(2.2 * arm.wide, 0.6 * arm.wide, along / arm.long))); }
    for (const [cx, cy, r] of rounds) most = Math.max(most, 0.4 * (1 - Math.hypot(x - cx, y - cy) / r));
    return most;
  };
  // Lumps of it lie in its middle, each lit on its upper left and with a soft shade below its lower right.
  const lumps = Array.from({ length: 4 }, (_, i) => { const at = (i + between(0.2, 0.8)) / 4 * turn, out = R * between(0.2, 0.34); return { x: Math.cos(at) * out, y: Math.sin(at) * out, r: R * between(0.15, 0.24) }; });
  const shaded = (x, y) => lumps.some(o => { const d = Math.hypot(x - o.x, y - o.y); return d > o.r && Math.hypot(x - o.x - 1, y - o.y - 1.2) <= o.r; });
  const size = Math.ceil(R * 1.15), all = new Map(), key = (c, r) => c * 1000 + r, has = (c, r) => all.has(key(c, r));
  for (let r = -size; r < size; r++) for (let c = -size; c < size; c++) { const its = thick(c + 0.5, r + 0.5); if (its > 0) all.set(key(c, r), [c, r, its]); }
  // The light comes from above and the left, as on every ball: the rim is darker below and to the right, and so is what lies before that.
  return [...all.values()].map(([c, r, its]) => {
    const edge = !has(c - 1, r) || !has(c + 1, r) || !has(c, r - 1) || !has(c, r + 1), low = !has(c + 1, r + 1) || !has(c, r + 1) || !has(c + 1, r);
    return [c, r, edge ? rim[low ? 1 : 0] : !has(c + 2, r + 2) ? turns[2] : !has(c + 3, r + 3) || shaded(c + 0.5, r + 0.5) ? turns[1] : !has(c + 5, r + 5) ? turns[0] : top, Math.min(1, its)];
  });
}

// cast(): everybody on the page. atEase(): the person doesn't work just now. covered(): a window lies over the whole page. less(): there is to be less motion.
export function createGlass({ kind, cast, atEase, covered = () => false, less = () => false }) {
  const own = kind.glass, { mounds: { fine: m }, colors } = kind, disc = discsFor(kind);
  let ball = null, splashes = [], pointer = null;          // the one on its way; those that stick there; where the pointer was in the last step
  let burst = 0;                                           // how many did (to look at)

  // ---------- where to ----------
  // A place for one that this one throws: beside it and higher up, on the pointer's side if it can be, { x, y }. Null: none is free, or it isn't the moment for one.
  function placeFor(me) {
    if (ball || splashes.length || less() || idleIsHeld() || !atEase() || covered()) return null;
    const { S } = env, p = pointerAt(), to = Math.sign((p?.x ?? env.W / 2) - me.x) || 1;
    const spots = [to, -to].flatMap(side => own.places.map(([out, up]) => ({ x: me.x + side * out * S, y: me.y - up * S })));
    return spots.find(isFree) ?? null;
  }
  // All that it covers there from the first moment to the last one.
  function boxAt({ x, y }) { const { S } = env, R = own.size * 1.1 * S; return { l: x - R, r: x + R, t: y - R, b: y + R + own.slides * S }; }
  function isFree(at) {
    const { S, W } = env, { l, r, t, b } = boxAt(at), p = pointerAt(), near = own.clear * S;
    if (l < 2 * S || r > W - 2 * S || t < (world.ceiling() ?? 0) + 2 * S || b > world.floorY()) return false;
    if (p && p.x > l - near && p.x < r + near && p.y > t - near && p.y < b + near) return false;
    return !cast().some(({ bbox: o, alpha }) => o && alpha > 0 && o.l < r + S && o.r > l - S && o.t < b + S && o.b > t - S);
  }

  // ---------- on its way ----------
  // This ball, { x, y, r, angle }, flies there from now on. What it gives says how that goes: { state: 'flying', then 'burst' or, when it came to nothing, 'lost', x, y }.
  function flies({ x, y, r, angle = 0 }, to) { return ball = { state: 'flying', from: clockNow(), x0: x, y0: y, r0: r, x, y, r, angle, turned: angle, to, up: Math.min(own.up * env.S, Math.max(0, Math.min(y, to.y) - (world.ceiling() ?? 0) - 6 * env.S)) }; }
  function comes(now) {
    const t = clamp((now - ball.from) / own.flies, 0, 1), { x0, y0, r0, to, up } = ball;
    if (!atEase() || less() || covered()) { falls(); return; }
    // The nearer something comes, the faster it seems to grow, and the faster it goes across.
    const r = r0 / (1 - t * (1 - r0 / own.near)), part = (t + (r - r0) / (own.near - r0)) / 2;
    Object.assign(ball, { r, x: lerp(x0, to.x, part), y: lerp(y0, to.y, part) - 4 * up * t * (1 - t), angle: ball.turned + own.spin * t });
    if (t >= 1) bursts();
  }
  // It comes to nothing: a few specks, back there where it still was small.
  function falls() {
    const { S } = env, { x, y } = ball;
    for (let k = 0; k < 8; k++) speck(x + rand(-1, 1) * S, y + rand(-1, 1) * S, rand(-14, 14) * S, rand(-12, 4) * S, k);
    ball.state = 'lost'; ball = null;
  }
  // (Every third one is as dark as the rim, for a white page.)
  function speck(x, y, vx, vy, k, life = 1) { fx.emit({ kind: 'square', x, y, vx, vy, g: 90 * env.S, life: rand(320, 560) * life, size: rand(0.7, 1.3), color: k % 3 ? pick(SNOW) : colors.ball.rim[1], shrink: true, fade: 1 }); }

  // ---------- on the glass ----------
  function bursts() {
    const { S } = env, { to: { x, y } } = ball, R = own.size * m, squares = splashOf(R, { arms: own.arms, colors: colors.ball, top: colors.top }), now = clockNow();
    // Every few columns go down as fast as each other, next to some that stay behind.
    const pace = new Map(), paceOf = c => { const at = Math.floor(c / own.streak); if (!pace.has(at)) pace.set(at, rand(0.15, 1) ** 1.5); return pace.get(at); };
    // It gets thinner from above, in each streak at a time of its own, and what is thin goes before what is thick: at last a few drops are left at the lower ends.
    const lasts = new Map(), lastsOf = c => { const at = Math.floor(c / own.streak); if (!lasts.has(at)) lasts.set(at, rand(0.62, 1)); return lasts.get(at); };
    const cells = squares.map(([c, r, color, thick]) => ({ c, r, color, out: Math.hypot(c, r) / R, pace: paceOf(c), ends: clamp((0.3 + 0.55 * (r / R + 1) / 2 + 0.2 * thick) * lastsOf(c) + rand(0, 0.03), 0, 1) }));
    splashes.push({ x, y, cells, since: now, slides: now + own.stays, ends: now + own.stays + own.falls });
    for (let k = 0; k < own.specks; k++) { const a = 2 * Math.PI * (k + rand(0, 1)) / own.specks, v = rand(22, 46) * S; speck(x + Math.cos(a) * own.size * 0.7 * S, y + Math.sin(a) * own.size * 0.7 * S, Math.cos(a) * v, Math.sin(a) * v - 8 * S, k); }
    burst++;
    Object.assign(ball, { state: 'burst', x, y }); ball = null;
  }
  const slidden = (one, now) => clamp((now - one.slides) / (one.ends - one.slides), 0, 1);
  const downBy = (cell, part) => Math.round(own.slides * m * cell.pace * part ** 1.2);
  // The person works: it drops off now.
  function hurries(one, now) { if (one.ends - now > own.sooner) Object.assign(one, { slides: Math.min(one.slides, now), ends: now + own.sooner }); }
  // Where the pointer comes to it, it comes off, all along the way that went since the last step.
  function wiped(one, a, b, now) {
    const { S } = env, f = S / m, reach = own.wipes * S, part = slidden(one, now), dx = b.x - a.x, dy = b.y - a.y, long = dx * dx + dy * dy;
    let n = 0;
    one.cells = one.cells.filter(cell => {
      const x = one.x + (cell.c + 0.5) * f, y = one.y + (cell.r + 0.5 + downBy(cell, part)) * f, at = long ? clamp(((x - a.x) * dx + (y - a.y) * dy) / long, 0, 1) : 0;
      if (Math.hypot(x - a.x - at * dx, y - a.y - at * dy) > reach) return true;
      if (n++ % 9 === 0) speck(x, y, rand(-10, 10) * S + clamp(dx, -8, 8) * S, rand(-10, 2) * S, n);
      return false;
    });
  }

  function step() {
    const now = clockNow(), p = pointerAt();
    if (ball) comes(now);
    if (splashes.length) {
      for (const one of splashes) {
        if (!atEase() || less() || idleIsHeld()) hurries(one, now);
        if (p) wiped(one, pointer ?? p, p, now);
        const part = slidden(one, now);
        if (part > 0) one.cells = one.cells.filter(cell => cell.ends > part);
      }
      splashes = splashes.filter(one => one.cells.length && now < one.ends);
    }
    pointer = p;
  }

  // ---------- drawn ----------
  function draw(now) {
    const { ctx, S } = env, f = S / m;
    if (ball) { const n = acrossOf(ball.r), half = n * S / 2; disc(n, n * m, onPixels(ball.x, half) - half, onPixels(ball.y, half) - half, ball.angle); }
    if (!splashes.length) return;
    // (On whole pixels of the screen, so that no line shows between two of its squares.)
    const dpr = density(), snap = v => Math.round(v * dpr) / dpr;
    ctx.save();
    for (const one of splashes) {
      const part = slidden(one, now), opened = lerp(own.opens, 1.2, easeOut(clamp((now - one.since) / own.bursts, 0, 1)));
      for (const cell of one.cells) {
        if (cell.out > opened) continue;
        const { c, color } = cell, r = cell.r + downBy(cell, part), x = snap(one.x + c * f), y = snap(one.y + r * f);
        ctx.fillStyle = color;
        ctx.fillRect(x, y, snap(one.x + (c + 1) * f) - x, snap(one.y + (r + 1) * f) - y);
      }
    }
    ctx.restore();
  }
  // It flies, it bursts or slides, or it only sticks there (then it needs few frames: only the pointer can change it).
  function level(now = clockNow()) {
    if (ball) return 'fast';
    return !splashes.length ? 'still' : splashes.some(one => now < one.since + own.bursts || now >= one.slides) ? 'active' : 'drift';
  }
  function clear() { if (ball) ball.state = 'lost'; ball = null; splashes = []; pointer = null; }

  // now(): to look at.
  return { placeFor, flies, step, draw, level, clear, busy: () => !!ball || splashes.length > 0, now: () => ({ ball, splashes, burst, boxAt }) };
}
