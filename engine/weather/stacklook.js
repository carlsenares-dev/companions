// What a snowman of a person's own (stacks.js) looks like: their snowballs, as they are drawn in the hand (balllook.js), in one another. With two or three it has what the companions' ones have (manlook.js): coal eyes, a
// carrot, coal buttons and twigs, as large as its balls ask for, in fine pixels, two to a unit, as the balls are. The eyes and the carrot sit on a round head: where it looks they go round it, and away from us they get narrower.
//
// Everything of it is in fine pixels (`m` a unit), column 0 right of its middle, row -1 the lowest over its foot. `form` is what snowman.js asks of it.
import { env, density, clamp, lerp, rand } from '../core.js';
import { discsFor, acrossOf, litSquares } from './balllook.js';
import { createShelf, pictureOf, shades } from './manlook.js';
import { drawFeetRow } from './heaps.js';

// From 0 to 1, a little too far first; and there and back again, smaller each time.
const pops = t => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2), sways = (ms, { every, stills }) => Math.exp(-ms / stills) * Math.sin(2 * Math.PI * ms / every);

// `men`: snowman.js. ground(): the snow they stand in.
export function createStackLook({ kind, men, ground, field }) {
  const { stack: own, mounds: { fine: m }, colors: { man: { coal, twig, band, carrot: [bright, dark] }} } = kind, { face: its, gives, wakes } = own, disc = discsFor(kind), shelf = createShelf(60);
  const fineOf = () => env.S / m, snap = v => { const dpr = density(); return Math.round(v * dpr) / dpr; };

  // ---------- its balls ----------
  // Its balls from the lowest up: { across, tall, top, bottom, dc, round, wide }: so many fine pixels wide, high, its upper row and the one after its lowest, how far its middle is beside that of the lowest; round: how
  // many units across it is when nothing presses it. `press`: by how many rows each is pressed down now.
  function ballsOf({ stack, stage }, press = null) {
    const [share, flat, sinks] = own.melts[stage];
    let foot = 0, dc = 0, below = 0;
    return stack.map((one, i) => {
      const round = acrossOf(one.r * share), full = round * m, tall = Math.max(2, Math.round(full * (1 - flat)) - (press?.[i] ?? 0)), wide = 2 * full - tall;
      const bottom = foot + Math.round((i ? own.sits + sinks : sinks) * Math.min(full, below || full));
      foot = bottom - tall; below = full; dc += Math.round(one.off * m);
      return { round, across: wide, tall, top: foot, bottom, dc };
    });
  }
  // How far each is pressed down at this moment, by what has just come down on one of them: it gives most, those under it less.
  function pressOf({ balls, gives: it, leant, stack, s }, now) {
    if (!it && !leant) return null;
    const by = it ? it.by * sways(now - it.at, gives) : 0, on = leant ? stack.findLastIndex(one => !one.comes) : -1;
    return balls.map(({ tall }, i) => clamp(Math.round((it && i <= it.i ? by * gives.under ** (it.i - i) * tall : 0) + (i <= on ? leant / s * gives.under ** (on - i + 1) : 0)), -Math.round(0.06 * tall), Math.round(0.3 * tall)));
  }
  // The middle of one of r units that would be set on top of it, on the page.
  function placeFor(man, r) {
    const { x, y, s } = man, all = ballsOf({ stack: [...man.stack, { r, off: 0 }], stage: man.stage }), { dc, top, tall } = all.at(-1);
    return { x: x + dc * s, y: y + (top + tall / 2) * s, high: -top * s };
  }

  // ---------- its face and all that ----------
  // An oval of whole fine pixels with its middle there.
  function oval(squares, x, y, wide, tall, color) {
    const w = Math.max(1, Math.round(wide)), h = Math.max(1, Math.round(tall)), left = Math.round(x - w / 2), top = Math.round(y - h / 2);
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (w < 3 || h < 3 || ((c + 0.5) * 2 / w - 1) ** 2 + ((r + 0.5) * 2 / h - 1) ** 2 <= 1.12) squares.push([left + c, top + r, color]);
  }
  // Something round that goes from (x0, y0) to (x1, y1) and gets thinner on its way; its underside is in the shade.
  function cone(squares, x0, y0, x1, y1, from, to) {
    const dx = x1 - x0, dy = y1 - y0, long = dx * dx + dy * dy, reach = Math.ceil(from) + 1;
    for (let r = Math.floor(Math.min(y0, y1) - reach); r <= Math.max(y0, y1) + reach; r++) for (let c = Math.floor(Math.min(x0, x1) - reach); c <= Math.max(x0, x1) + reach; c++) {
      const px = c + 0.5 - x0, py = r + 0.5 - y0, t = long ? clamp((px * dx + py * dy) / long, 0, 1) : 0, off = Math.hypot(px - t * dx, py - t * dy), thick = lerp(from, to, t);
      if (off <= thick) squares.push([c, r, py - t * dy > 0.3 * thick ? dark : bright]);
    }
  }
  // Where a point of a ball that is turned aside by `yaw` and down by `pitch` is, of all the way to its rim.
  const onBall = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)];
  // The face on a head of so many fine pixels: its middle is at (0, 0). `eyes`, `nose`: where those look; `shows`: how much of each eye and of the carrot is there; `shut`: it blinks.
  function faceSquares(wide, tall, { eyes, nose, face, shows, shut, stage }) {
    const Rx = wide / 2, Ry = tall / 2, squares = [], R = Math.min(Rx, Ry), size = Math.max(2, 2 * its.eye * R);
    // The carrot. Ahead it points at whoever looks at it, a little to its own side; melting, its tip hangs.
    if (shows[2] > 0) {
      const yaw = nose[0] * its.turns[0], pitch = its.nose + nose[1] * its.turns[1], [bx, by] = onBall(yaw, pitch), ahead = 1 - Math.hypot(...nose);
      const to = [Math.sin(1.25 * yaw + face * its.aside * (0.2 + 0.8 * ahead)), Math.sin(1.3 * pitch) + 0.09 * stage], long = its.long * R * Math.min(1.15, shows[2]), thick = Math.max(1, its.thick * R) * Math.min(1, 0.5 + shows[2]);
      cone(squares, bx * Rx, by * Ry, bx * Rx + to[0] * long, by * Ry + to[1] * long, thick, Math.max(0.55, 0.3 * thick));
    }
    for (const [i, side] of [-1, 1].entries()) if (shows[i] > 0) {
      const yaw = side * its.apart + eyes[0] * its.turns[0], [x, y] = onBall(yaw, -its.up + eyes[1] * its.turns[1]), w = size * Math.max(0.6, Math.cos(yaw)) * shows[i], h = 1.15 * size * shows[i];
      if (shut) oval(squares, x * Rx, y * Ry + 0.1 * size, Math.max(3, 1.3 * size), Math.max(1, 0.4 * size), coal); else oval(squares, x * Rx, y * Ry, w, h, coal);
    }
    return squares;
  }
  // Its buttons, on the ball that has them: down its front, as far as that can be seen under the one on top.
  function buttonSquares(balls, shows) {
    const on = balls.length - 2, { tall, across } = balls[on], top = balls[on + 1].bottom, R = tall / 2, size = clamp(2 * own.buttons.size * R, 2, 2.4 * its.eye * balls.at(-1).tall / 2 + 1), squares = [], mid = balls[on].top + R;
    const from = Math.max(top + size, mid - 0.45 * R), to = mid + 0.5 * R, n = to - from > 4.4 * size && across > 16 ? 3 : 2;
    for (let i = 0; i < n; i++) if (shows[i] > 0) oval(squares, balls[on].dc, lerp(from, to, n > 1 ? i / (n - 1) : 0), size * shows[i], size * shows[i], coal);
    return squares;
  }

  // ---------- what somebody gives it ----------
  // A hat or a scarf (gift.js), as large as its head asks for: [column, row, color], seen from its middle and its foot.
  function giftSquares({ balls, gets: { what, color }, faces }, part) {
    if ((what === 'scarf') !== (part === 'scarf') || !color) return [];
    const { m: main, d: dull, l: light } = shades(color), { across, tall, top, dc } = balls.at(-1), R = Math.min(across, tall) / 2, squares = [], n = v => Math.max(1, Math.round(v));
    // `rows` of them from row r up, `half` as wide, the right part in the shade.
    const rows = (r, count, half, colors, shape = () => 1) => { for (let k = 0; k < count; k++) { const w = Math.round(half * shape((k + 0.5) / count)); for (let c = -w; c < w; c++) squares.push([dc + c, r - k, c >= 0.4 * w ? colors[1] : colors[0]]); } };
    if (part === 'scarf') {
      const half = n(own.scarf.half * R), thick = n(own.scarf.thick * R), from = balls.length > 1 ? Math.round(balls.at(-1).bottom - own.scarf.up * R) : -thick, sags = c => Math.round(own.scarf.sags * R * (1 - ((c + 0.5) / half) ** 2));
      const wide = n(own.scarf.end * R), long = n(own.scarf.long * R), side = -faces * Math.round(0.42 * half);
      // (One end hangs down, with a lighter stripe and a fringe.)
      for (let k = 0; k < long; k++) for (let c = 0; c < wide; c++) {
        const last = k >= long - n(0.1 * R);
        if (!last || c % 3 < 2) squares.push([dc + side - (wide >> 1) + c, from + k + sags(side), k >= long - n(0.42 * R) && k < long - n(0.24 * R) ? light : c >= 0.7 * wide ? dull : main]);
      }
      for (let c = -half; c < half; c++) for (let k = 0; k < thick; k++) squares.push([dc + c, from - (thick >> 1) + k + sags(c), k >= 0.72 * thick || c >= 0.6 * half ? dull : main]);
      return squares;
    }
    const foot = Math.round(top + (1 - own.hats.at) * tall / 2) - 1;
    if (what === 'top') {
      const brim = n(own.hats.brim * R), high = n(own.hats.high * R), strip = n(own.hats.strip * R), crown = own.hats.crown * R;
      rows(foot, brim, own.hats.wide * R, [main, dull]);
      rows(foot - brim, strip, crown, [band, band]);
      rows(foot - brim - strip, high, crown, [main, dull]);
    } else {
      const cuff = n(own.hats.cuff * R), high = n(own.hats.dome * R), ball = n(own.hats.ball * R);
      rows(foot, cuff, own.hats.warm * R, [light, main]);
      rows(foot - cuff, high, 0.94 * own.hats.warm * R, [main, dull], t => Math.sqrt(1 - t * t));
      rows(foot - cuff - high + n(0.3 * ball), 2 * ball, ball, [light, main], t => Math.sqrt(1 - (2 * t - 1) ** 2));
    }
    return squares;
  }
  // (It is drawn from a picture; the hat hops by itself.)
  function drawGift(man, part, X, Y, up = 0) {
    if (!man.has.has(part)) return;
    const { across, tall, top, dc, bottom } = man.balls.at(-1), f = fineOf();
    place(shelf(`${part}${across},${tall},${top},${dc},${bottom},${man.gets.what},${man.gets.color},${man.faces},${f}`, () => pictureOf(giftSquares(man, part), f)), X, Y - up);
  }

  // How far each piece of it is there, `ms` after it woke: [the eyes, the carrot], [the buttons], [the arms].
  function shownAt({ woke }, now) {
    const part = at => pops((now - woke - at) / wakes.pop);
    return { face: wakes.face.map(part), buttons: wakes.buttons.map(part), arms: wakes.arms.map(part) };
  }
  // Its arms: a twig out of either side of the ball that has them, turned at its shoulder as one piece, with a little fork.
  function drawArms(man, balls, X, Y, shows, now) {
    const { ctx } = env, f = fineOf(), ball = balls[balls.length > 2 ? 1 : 0], R = ball.tall / 2, wide = ball.across / 2, { long, thick, up, at: high, droops } = own.arms, w = Math.max(1.5, thick * R) * f, hangs = droops * man.stage;
    ctx.fillStyle = twig;
    for (const [i, side] of [-1, 1].entries()) if (shows[i] > 0) {
      const l = long * Math.max(R, 7) * f * Math.min(1.1, shows[i]), inside = 0.3 * wide * f, turn = up[i] - hangs;
      ctx.save();
      ctx.translate(X + (ball.dc + side * wide * Math.sqrt(1 - high * high)) * f, Y + (ball.top + R - high * R) * f);
      ctx.scale(side, 1);
      ctx.rotate(-turn);
      ctx.fillRect(-inside, -w / 2, inside + l, w);
      for (const [from, by, size] of own.arms.twigs) { ctx.save(); ctx.translate(from * l, 0); ctx.rotate(-by); ctx.fillRect(0, -0.42 * w, size * l, 0.84 * w); ctx.restore(); }
      ctx.restore();
    }
  }
  const place = (picture, x, y) => picture.canvas && env.ctx.drawImage(picture.canvas, snap(x + picture.x + fineOf() / 2), snap(y + picture.y), picture.wide, picture.high);
  const alive = man => man.woke !== null && man.stack.length > 1;

  function draw(man, now) {
    const { ctx } = env, { x, y, heap, stack, stage, sunk } = man, f = fineOf(), balls = ballsOf(man, pressOf(man, now)), rot = men.tiltOf(man, now), still = ballsOf(man);
    // (Its lowest ball begins on a whole pixel, as one that lies there does.)
    const low = still[0], X = Math.round(x - low.across / 2 * f) + low.across / 2 * f, foot = y + 2 * sunk * low.tall * f, Y = Math.round(foot - low.tall * f) + low.tall * f;
    ctx.save();
    if (sunk) { ctx.beginPath(); ctx.rect(X - 2 * low.across * f, 0, 4 * low.across * f, Math.max(0, Math.round(y))); ctx.clip(); }
    if (rot) { ctx.translate(X, Y); ctx.rotate(rot); ctx.translate(-X, -Y); ctx.imageSmoothingEnabled = true; }
    const lives = alive(man), shows = lives && shownAt(man, now);
    const pressed = (balls.at(-1).top - still.at(-1).top) * f;
    if (shows && stage < own.bare) drawArms(man, balls, X, Y, shows.arms, now);
    for (const [i, { round, tall, across, top, dc }] of balls.entries()) {
      const { angle, comes } = stack[i];
      disc(round, tall, snap(X + (dc - across / 2) * f + (comes?.x ?? 0)), snap(Y + top * f + (comes?.y ?? 0)), angle, lives && i === balls.length - 1 ? its.lumps : 1);
    }
    if (shows) {
      const { across, tall, top, dc } = balls.at(-1), { eyes, nose } = man.face, near = v => Math.round(v * 24) / 24;
      drawGift(man, 'scarf', X, Y + pressed);
      const buttons = buttonSquares(balls, shows.buttons), look = { eyes: eyes.map(near), nose: nose.map(near), face: man.faces, shows: shows.face, shut: man.winks !== null && now - man.winks < kind.snowman.winks, stage };
      if (buttons.length) place(shelf(`b${buttons},${f}`, () => pictureOf(buttons, f)), X, Y);
      const squares = faceSquares(across, tall, look);
      if (squares.length) place(shelf(`f${across},${tall},${look.eyes},${look.nose},${look.face},${look.shows},${look.shut},${stage},${f}`, () => pictureOf(squares, f)), X + dc * f, Y + (top + tall / 2) * f);
    }
    if (man.snowed.length) place(shelf(`s${man.snowed}${f}`, () => pictureOf(man.snowed.map(([c, r]) => [c, r, kind.colors.man.snow.fresh]), f)), X, Y);
    drawGift(man, 'hat', X, Y + pressed, men.hopOf(man, now));
    ctx.restore();
    if (!sunk) drawFeetRow(field(), standing(X, foot, low.across / 2 * f, heap.y));
  }
  // (It lies in the snow as whoever stands there: with the drift in front of it.)
  const lone = [{ y: 0, rot: 0, bbox: { l: 0, r: 0, t: 0, b: 0 } }];
  function standing(x, y, R, edge) { Object.assign(lone[0].bbox, { l: x - R, r: x + R, t: y - 2 * R, b: edge }); lone[0].y = edge; return lone; }

  // Where on it snow stays that has come upon it at (c, r), from something so large: a few lumps close to there, with a ragged edge.
  function snowedAt({ balls, s, u }, c, r, size) {
    const far = 0.75 * size * u / s, on = [], inside = (x, y) => balls.some(({ across, tall, top, dc }) => ((x - dc) * 2 / across) ** 2 + ((y - top - tall / 2) * 2 / tall) ** 2 < 0.94);
    for (let y = Math.floor((r - far) / m) * m; y < Math.min(0, r + far); y += m) for (let x = Math.floor((c - far) / m) * m; x < c + far; x += m) {
      if (Math.hypot(x + m / 2 - c, y + m / 2 - r) > far * rand(0.55, 1) || !inside(x + m / 2, y + m / 2)) continue;
      for (let k = 0; k < m * m; k++) on.push([x + k % m, y + Math.floor(k / m)]);
    }
    return on;
  }
  // A few squares that tell of a part of it as it comes off.
  function bitsOf(man, part) {
    const { balls } = man, { top, tall, across, dc } = balls.at(-1), mid = top + tall / 2, R = tall / 2;
    if (part === 'hat') return giftSquares(man, part);
    if (part === 'scarf') return giftSquares(man, part).filter((_, i) => i % 9 === 0);
    if (part === 'face') return [[dc - 0.4 * R, mid - 0.25 * R, coal], [dc + 0.4 * R, mid - 0.25 * R, coal], [dc, mid + 0.1 * R, bright], [dc + man.faces * 0.3 * R, mid + 0.1 * R, bright], [dc + man.faces * 0.6 * R, mid + 0.15 * R, dark]];
    if (balls.length < 2) return [];
    const on = balls[balls.length - 2], high = on.top + on.tall / 2;
    if (part === 'buttons') return [0, 1].map(i => [on.dc, high + (i - 0.3) * 0.4 * on.tall, coal]);
    const arm = balls[balls.length > 2 ? 1 : 0];
    return part === 'arms' ? [-1, 1].flatMap(side => [1.1, 1.4, 1.7].map(k => [arm.dc + side * k * arm.across / 2, arm.top + (0.5 - 0.3 * k + 0.1) * arm.tall, twig])) : [];
  }

  const form = {
    shows: 0.4, foots: 0,
    balls: man => { man.n = man.stack.length; return ballsOf(man); },
    stands: (man, most) => Math.min(most, ground().bed(man.heap, man.x, man.stack[0].r, most)),
    snow: ({ stack, stage }, i) => ({ units: stack[i].snow.units * (1 - stage / own.melts.length), got: stack[i].snow.got }),
    loose: ({ balls, s }, i) => { const { across, tall } = balls[i]; return pictureOf(litSquares(across, tall, kind.colors).map(([c, r, color]) => [c - across / 2 + 0.5, r - tall / 2, color]), s); },
    part: bitsOf, snowed: snowedAt,
    reach: man => (Math.max(...man.balls.map(({ across, dc }) => across / 2 + Math.abs(dc))) + m) * man.s,
    draw,
  };
  return { form, placeFor, alive, giftSquares };
}
