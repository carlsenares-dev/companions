// Somebody turning to stone, from the feet up, and out of it again. Not an ability itself: Medusa's big attack (stonestill.js) turns her foes
// to stone with it, and herself where her look comes back to her.
//
//   const stone = petrify(me, { owner, side, late });
//     owner   whose thing it is: it goes when that one is taken off or called away (me, where it isn't said)
//     side    from which side it comes (-1 left, 1 right): that side is a little ahead
//     late    late(tag, column, row): for what turns last, after all the rest, when in that (0 to 1), and null for what doesn't
//   stone.level = 0.4       so far it has climbed (0 to 1); stone.late: the same for what turns last. At 1 it stands still as a statue,
//                           whatever its pose does.
//   stone.plinth(rows)      a plinth for it, so many of its pixels high. It comes out of the ground under it as it goes up (me.jump, the caller's).
//                           (None for somebody who hangs by its feet: the statue hangs there as well.)
//   stone.gap               so many rows over the ground it hovers by itself: stone doesn't, so the caller lets it down by that (me.jump)
//   stone.crackAt(x, y)     where the first crack begins, a point on the screen; stone.cracks (0 to 1): how far
//                           they have run. Up to 0.5 it is one crack only, all the way up
//   stone.fall({ power })   all of it falls off at once, in the pieces the cracks made (rubble), and it is itself again
//   stone.off()             away, and nothing left. At any moment, and as often as anybody likes.
//
// It works on everybody, in any look and any skin, because it is only in the drawing: the one under it, its pose and its place are never touched,
// and it has the stone on only while a picture is drawn (cover, below). So nothing has to be put back. Where its thing is taken away (clearProps),
// or the one in it gets something else to do or is picked up, the stone is gone with the next picture, whether anybody calls off() or not. What
// is drawn in its place (me.veil) turns to stone as it is: what that hides stays hidden.

import { clockNow } from '../clock.js';
import { env, density, rand, pick, hash, clamp, easeOut } from '../core.js';
import { rigOf } from '../companion.js';
import { props } from '../stage.js';
import { itemAt } from '../props.js';
import { surfaceBelow } from '../world.js';
import { colorOf } from '../pixels.js';
import { lightness, blendHex } from '../color.js';
import * as fx from '../particles.js';
import { STONE, CHIPS, GLARE } from './stone.js';

const CRACK = '#2C2825';
// From dark to light in small steps, so that a whole figure needs few colors.
const STEPS = 20, TONES = Array.from({ length: STEPS + 1 }, (_, i) => { const k = (i / STEPS) * (STONE.length - 1), n = Math.min(STONE.length - 2, Math.floor(k)); return blendHex(STONE[n], STONE[n + 1], k - n); });
export const tone = k => TONES[Math.round(clamp(k, 0, 1) * STEPS)];
const at = (c, r) => c * 4096 + r;                                 // (a square as one number)
const clearOf = color => color.length === 9 && parseInt(color.slice(7), 16) < 48;
// The stone there: k (0 to 1) how light, a little rough, lit from above.
const roughly = (k, c, r, seed, over, under) => tone(0.34 + 0.5 * k + 0.12 * (hash(c, r, seed) - 0.5) + (over ? 0 : 0.16) - (under ? 0 : 0.14));
const lights = new Map();
function lightOf(color) {
  if (!lights.has(color)) { if (lights.size > 999) lights.clear(); lights.set(color, color[0] === '#' ? lightness(color.slice(0, 7)) : 0.5); }
  return lights.get(color);
}

// ---------- a picture of stone, and the pieces it falls into ----------
// cells: [[column, row, color], ...], each square once.
function picture(cells, s) {
  let c0 = Infinity, c1 = -Infinity, r0 = Infinity, r1 = -Infinity;
  for (const [c, r] of cells) { c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
  const w = c1 - c0 + 1, h = r1 - r0 + 1, n = Math.max(1, Math.round(s * density())), canvas = document.createElement('canvas');
  canvas.width = w * n; canvas.height = h * n;
  const ctx = canvas.getContext('2d');
  for (const [c, r, color] of cells) { ctx.fillStyle = color; ctx.fillRect((c - c0) * n, (r - r0) * n, n, n); }
  return { canvas, n, w, h, c0, r0,
    // Its (0, 0) at (x, y), of its rows only those from `from` on, `rows` of them.
    draw(x, y, from = 0, rows = h) {
      if (rows <= 0) return;
      const to = env.ctx;
      to.imageSmoothingEnabled = false;
      to.drawImage(canvas, 0, from * n, w * n, rows * n, Math.round(x) + c0 * s, Math.round(y) + (r0 + from) * s, w * s, rows * s);
    } };
}

// The squares in about `n` pieces, each of them in one, with rough edges: { of: piece by square, seams: the squares on an edge }.
export function split(cells, n, seed) {
  if (!cells.length) return { of: new Map(), seams: [] };
  const seeds = [cells[Math.floor(hash(seed, 1) * cells.length)]], near = cells.map(() => Infinity), of = new Map(), seams = [];
  while (seeds.length < Math.min(n, cells.length)) {
    const [c, r] = seeds.at(-1);
    let far = 0;
    cells.forEach((q, i) => { near[i] = Math.min(near[i], Math.hypot(q[0] - c, q[1] - r)); if (near[i] * (0.7 + 0.6 * hash(q[0], q[1], seed)) > near[far] * (0.7 + 0.6 * hash(cells[far][0], cells[far][1], seed))) far = i; });
    seeds.push(cells[far]);
  }
  for (const [c, r] of cells) {
    let best = 0, least = Infinity;
    seeds.forEach(([a, b], i) => { const d = Math.hypot(a - c, b - r) + 1.3 * hash(c >> 1, r, seed + i); if (d < least) { least = d; best = i; } });
    of.set(at(c, r), best);
  }
  for (const [c, r] of cells) { const own = of.get(at(c, r)); if ([at(c + 1, r), at(c, r + 1)].some(k => of.has(k) && of.get(k) !== own)) seams.push([c, r]); }
  return { of, seams };
}
// When each square on an edge cracks. Up to 0.5 only one crack runs, with a few short branches: from the edge nearest to (c, r) up to the highest one
// it can get to. From there on all the others, as far as they go.
function spreads(seams, c, r) {
  const when = new Map(), from = new Map(), left = new Set(seams.map(q => at(...q)));
  let round = seams.length ? [seams.reduce((a, b) => (Math.hypot(b[0] - c, b[1] - r) < Math.hypot(a[0] - c, a[1] - r) ? b : a))] : [], step = 0, top = round[0];
  for (const q of round) left.delete(at(...q));
  while (round.length) {
    const next = [];
    for (const q of round) {
      when.set(at(...q), step);
      if (q[1] < top[1]) top = q;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (left.delete(at(q[0] + i, q[1] + j))) { next.push([q[0] + i, q[1] + j]); from.set(at(q[0] + i, q[1] + j), at(...q)); }
    }
    round = next; step++;
  }
  for (const k of left) when.set(k, step);
  const line = new Map(), long = top ? Math.max(1, when.get(at(...top))) : 1;
  for (let k = top && at(...top); k !== undefined; k = from.get(k)) line.set(k, when.get(k));
  for (const [k, v] of when) {
    let near = k, far = 0;
    while (far < 3 && near !== undefined && !line.has(near)) { near = from.get(near); far++; }
    const branch = line.has(near) && (!far || hash(line.get(near), 17) < 0.3);
    when.set(k, branch ? 0.5 * Math.min(1, (line.get(near) + far) / long) : 0.5 + 0.5 * v / Math.max(1, step));
  }
  return when;
}

// Pieces of stone that fall: { owner, s, parts: [{ cells, x, y, vx, vy }] (x, y: where its (0, 0) is; vx, vy in its pixels a second), ground,
// edges: [left, right] of what they fall on, lies: ms until they crumble }. They tumble, land, bounce once, lie there and crumble away. It ends by itself.
const PULL = 330, CRUMBLES = 260;
export function rubble(owner, { s, parts, ground, edges = [-Infinity, Infinity], lies = 620, spin = 1 }) {
  const t0 = clockNow(), mid = parts.reduce((sum, q) => sum + q.x, 0) / Math.max(1, parts.length);
  const pieces = parts.map(({ cells, x, y, vx, vy }) => {
    const pic = picture(cells, s), x0 = x + (pic.c0 + pic.w / 2) * s, y0 = y + (pic.r0 + pic.h / 2) * s;
    const side = Math.sign(x0 - mid) || pick([-1, 1]), flat = Math.round(rand(-1.4, 1.4)) * Math.PI / 2, tall = flat % Math.PI ? pic.w : pic.h;
    // (Those that land in the middle lie on others.)
    const lie = ground - (tall / 2 + 2.6 * hash(pic.c0, pic.r0, 3) * Math.max(0, 1 - Math.abs(x0 - mid) / (9 * s))) * s, g = PULL * s, up = vy * s;
    const lands = y0 >= lie ? 0 : (-up + Math.sqrt(up * up + 2 * g * (lie - y0))) / g, end = x0 + vx * s * lands;
    // (However far down it is, they lie there for a moment first.)
    return { pic, x0, y0, vx: vx * s, up, g, lie, lands, off: end < edges[0] || end > edges[1], flat, turns: side * rand(0.5, 2.2) * spin, hop: rand(0.5, 2.2) * s, goes: Math.max(lies + rand(-120, 160), 1000 * lands + 260), dust: false };
  });
  const heap = { kind: 'rubble', owner, alpha: 1, layer: 0, drawFront(now) {
    const ms = now - t0, ctx = env.ctx, a = ctx.globalAlpha;
    let left = false;
    for (const q of pieces) {
      const t = ms / 1000, down = Math.max(0, t - q.lands), gone = q.off ? clamp(down / 0.25, 0, 1) : clamp((ms - q.goes) / CRUMBLES, 0, 1);
      if (gone >= 1) continue;
      left = true;
      let x = q.x0 + q.vx * Math.min(t, q.off ? t : q.lands), y = Math.min(q.off ? Infinity : q.lie, q.y0 + q.up * t + q.g * t * t / 2), turn = q.turns * Math.min(t, q.lands) / Math.max(0.1, q.lands);
      if (down && !q.off) {
        const k = clamp(down / 0.17, 0, 1);
        x += q.vx * 0.14 * easeOut(clamp(down / 0.3, 0, 1)); y -= 4 * q.hop * k * (1 - k); turn += (q.flat - q.turns) * easeOut(k);
        if (!q.dust) { q.dust = true; for (let i = 0; i < 2; i++) fx.emit({ kind: 'square', x, y: ground - s, vx: rand(-14, 14) * s, vy: -rand(3, 11) * s, g: 50 * s, life: rand(260, 420), size: rand(0.5, 0.9), color: pick(CHIPS), fade: 1, owner }); }
      }
      ctx.globalAlpha = a * (1 - gone);
      ctx.save(); ctx.translate(Math.round(x), Math.round(y + gone * s)); ctx.rotate(turn); ctx.imageSmoothingEnabled = true;
      ctx.drawImage(q.pic.canvas, -q.pic.w * s / 2, -q.pic.h * s / 2, q.pic.w * s, q.pic.h * s);
      ctx.restore();
    }
    ctx.globalAlpha = a;
    if (!left) props.delete(heap);
  } };
  if (pieces.length) props.add(heap);
  return heap;
}
// A block of stone, cells as in picture() with its (0, 0) at (x, y), in `n` pieces that fly apart from its middle (power: how hard) and fall.
// over: it is upside down, turned over round its (0, 0).
function broken(owner, cells, { s, x, y, n, of, seed = 1, power = 1, over = false, ...how }) {
  of ??= split(cells, n, seed).of;
  const groups = [];
  for (const q of cells) (groups[of.get(at(q[0], q[1]))] ??= []).push(q);
  const parts = groups.filter(Boolean).map(group => {
    const own = over ? turnedOver(group) : group, c = own.reduce((sum, q) => sum + q[0], 0) / own.length + 0.5;
    return { cells: own, x, y, vx: power * (c * 1.5 + rand(-4, 4)), vy: -power * rand(0, 16) };
  });
  return rubble(owner, { s, parts, ...how });
}

const turnedOver = cells => cells.map(([c, r, ...rest]) => [-1 - c, -1 - r, ...rest]);

// A block of stone by itself (a shadow that turned to stone): level, as of a statue, x and y, where its (0, 0) is, and fall() and off() as there.
// `before`: what it is until it has turned, a color. down: it turns from above (it hangs there).
export function stoneBlock(owner, cells, { s, x, y, before = null, down = false, seed = Math.floor(rand(0, 1e6)) }) {
  const has = new Set(cells.map(([c, r]) => at(c, r))), stone = cells.map(([c, r, k = 0.5]) => [c, r, roughly(k, c, r, seed, has.has(at(c, r - 1)), has.has(at(c, r + 1)))]);
  const pic = picture(stone, s), was = before && picture(cells.map(([c, r]) => [c, r, before]), s);
  const block = { kind: 'stoneBlock', owner, alpha: 1, x, y, level: 0, draw() {
    const rows = Math.round(pic.h * block.level);
    was?.draw(block.x, block.y, down ? rows : 0, pic.h - rows);
    pic.draw(block.x, block.y, down ? 0 : pic.h - rows, rows);
  },
  fall(how) { block.off(); return broken(owner, stone, { s, x: block.x, y: block.y, n: clamp(Math.round(cells.length / 24), 4, 14), seed, ground: block.y, ...how }); },
  off() { props.delete(block); } };
  props.add(block);
  return block;
}

// ---------- somebody in stone ----------
const MEANDER = ['xxx.', 'x.x.', 'x.xx'];
// A plinth `rows` high for somebody whose feet go from column c0 to c1: its squares, the first row of it 0, right under the feet.
function plinthOf(rows, c0, c1, seed) {
  const cells = [], n = c1 - c0 + 1, wide = 4 * Math.floor((n - 3) / 4) - 1, first = Math.round((n - wide) / 2);
  for (let r = 0; r < rows; r++) {
    const foot = rows - 1 - r, edge = r < 2 || foot < 2, inset = edge ? 0 : 1, mid = Math.floor((rows - 1) / 2);
    for (let c = c0 + inset; c <= c1 - inset; c++) {
      // (Lit along the top, dark under the edge, and with a band of meanders cut into it.)
      const k = r === 0 ? 1 : r === 1 ? 0.78 : r === 2 ? 0.28 : foot === 1 ? 0.88 : foot === 0 ? 0.5 : 0.62 - 0.14 * ((c - c0) / n), i = c - c0 - first;
      const band = rows >= 9 && i >= 0 && i < wide && MEANDER[r - mid + 1]?.[i % 4] === 'x';
      cells.push([c, r, tone(k - (band ? 0.3 : 0) + 0.1 * (hash(c, r, seed) - 0.5))]);
    }
  }
  return cells;
}

// Whoever is in stone has it on for the drawing of each picture only: from what is drawn behind everybody (stone.draw) to what comes in front of
// all (stone.drawFront) it is what is drawn in its place, over whatever that is otherwise, and it doesn't hover up and down. In between nothing of
// the stone is on it. So whoever puts something in its place, keeps what there was or takes that away never meets the stone, and in whatever order
// these end, and two stones on one, there is nothing to put back.
const covered = new WeakMap();                                      // somebody -> { stones on it, veil and steady: its own, over: what it has on }
function cover(me, stone) {
  if (covered.has(me) && me.veil !== covered.get(me).over) uncover(me);     // (A picture that broke off, and something else since.)
  if (!covered.has(me)) {
    const its = { stones: new Set(), veil: me.veil, steady: me.steady, over(rig, now) {
      for (const one of its.stones) if (!one.on) one.off();
      return [...its.stones].reduce((under, one) => one.over(under), usual(me))(rig, now);
    } };
    covered.set(me, its);
    me.veil = its.over; me.steady = true;
  }
  covered.get(me).stones.add(stone);
}
function uncover(me) {
  const its = covered.get(me);
  if (!its) return;
  covered.delete(me);
  if (me.veil === its.over) me.veil = its.veil;
  me.steady = its.steady;
}
// What is drawn of it without any stone: usual(me)(rig, now), its layers. (The ones with what it has in its hand are made once for each drawing.)
const held = new WeakMap();
const usual = me => (rig, now) => (covered.has(me) ? covered.get(me).veil : me.veil)?.(rig, now) ?? allOf(me, rig);
function allOf(me, rig) {
  if (!held.has(rig)) {
    const { hold, holdArm } = me.pose, arm = rig.holder || holdArm || 'R', layers = rig.layers ?? [{ px: rig.px }];
    held.set(rig, hold ? [...layers, { px: itemAt(hold, rig.hand[arm], me.view === 'side' ? me.face : arm === 'L' ? -1 : 1) }] : layers);
  }
  return held.get(rig);
}
// It hangs by its feet, upside down. Then what falls off it lands on whatever is below, else on what it stands on: { ground, edges }.
const hangs = me => Math.cos(me.rot) < 0;
function landing(me) {
  if (!hangs(me)) return { ground: me.y };
  const { g } = surfaceBelow(me.x, me.y + me.s);
  return { ground: g.y, edges: [g.x1, g.x2] };
}

export function petrify(me, { owner = me, side = 0, late = null } = {}) {
  const { gen } = me, seed = Math.floor(rand(0, 1e6));
  const ground = () => me.y, seen = { rig: null, source: null, squares: null, level: -1, late: -1, layers: null };
  let under = null, cut = null, cracked = null;

  // What is drawn of it, each square with what it is as stone and when it turns. Anew only when what is under it is another drawing.
  function look(layers, rig) {
    if (seen.source === layers) return;
    const over = hangs(me), above = over ? 1 : -1, has = new Set(), squares = layers.map(({ px, limb }) => {
      if (px) { for (const q of px) has.add(at(q[0], q[1])); return px.map(q => ({ q, c: q[0], r: q[1] })); }
      const cos = Math.cos(limb.angle), sin = Math.sin(limb.angle);
      return limb.px.map(q => {
        const x = limb.ox + q[0] + 0.5, y = limb.oy + q[1] + 0.5, c = Math.floor(limb.pivot[0] + x * cos - y * sin), r = Math.floor(limb.pivot[1] + x * sin + y * cos);
        has.add(at(c, r));
        return { q, c, r };
      });
    });
    const rows = rig.bottom - rig.top + 1, slope = 0.16 * (over ? -side : side);
    let lo = Infinity, hi = -Infinity, dark = 1, light = 0;
    for (const layer of squares) for (const o of layer) {
      const color = colorOf(o.q[2], o.q[0], o.q[1], 0, me.look, o.q[3]);
      o.see = !clearOf(color);
      o.light = lightOf(color);
      if (o.see) { dark = Math.min(dark, o.light); light = Math.max(light, o.light); }
    }
    // (Dark or light as what was there, next to the rest of it: also somebody all in black is a light statue.)
    const mid = (dark + light) / 2, range = Math.max(0.45, light - dark);
    for (const layer of squares) for (const o of layer) {
      o.late = late?.(o.q[2], o.c, o.r) ?? null;
      o.stone = roughly(clamp(0.5 + (o.light - mid) / range, 0, 1), o.c, o.r, seed, has.has(at(o.c, o.r + above)), has.has(at(o.c, o.r - above)));
      o.when = rig.bottom - o.r - slope * o.c + 0.14 * rows * hash(o.c, 7, seed);
      if (o.late === null) { lo = Math.min(lo, o.when); hi = Math.max(hi, o.when); }
    }
    for (const layer of squares) for (const o of layer) o.when = o.late ?? 0.03 + 0.94 * (o.when - lo) / Math.max(1, hi - lo);
    Object.assign(seen, { source: layers, squares, layers: null });
  }
  // (The light is on the edge of it, as it climbs.)
  function colored(o) {
    const level = o.late === null ? stone.level : stone.late, over = level - o.when;
    if (!o.see || level <= 0 || over < 0) return o.q;
    const tag = level < 1 && over < 0.05 ? GLARE[2] : level < 1 && over < 0.1 ? STONE[4] : cut && stone.cracks > 0 && cut.when.get(at(o.c, o.r)) <= stone.cracks ? CRACK : o.stone;
    return [o.q[0], o.q[1], tag];
  }
  // What it looks like in this stone, laid over what is drawn of it otherwise: below(rig, now), its layers.
  const over = below => (rig, now) => {
    const { level, late: last, cracks } = stone;
    if (!level && !last) return below(rig, now);
    if (level < 1 || (late && last < 1) || !seen.rig) seen.rig = rig;       // (a statue: it stays as it stood)
    look(below(seen.rig, now), seen.rig);
    if (!seen.layers || seen.level !== level || seen.last !== last || seen.cracks !== cracks) {
      Object.assign(seen, { level, last, cracks, layers: seen.squares.map((list, i) => {
        const px = list.map(colored), { limb } = seen.source[i];
        return limb ? { ...seen.source[i], limb: { ...limb, px } } : { ...seen.source[i], px };
      }) });
    }
    return seen.layers;
  };

  const stone = { kind: 'petrified', owner, me, alpha: 1, level: 0, late: 0, cracks: 0, over,
    get on() { return props.has(stone) && me.gen === gen && !me.held; },
    get gap() { return Math.max(0, -1 - rigOf(me, clockNow()).bottom); },
    get height() { const rig = rigOf(me, clockNow()); return rig.bottom - rig.top + 1; },
    plinth(rows) {
      if (hangs(me)) return 0;
      const rig = rigOf(me, clockNow()), feet = rig.px.filter(q => q[1] > rig.bottom - 3).map(q => q[0]), mid = (Math.min(...feet) + Math.max(...feet)) / 2, half = Math.max(4.5, (Math.max(...feet) - Math.min(...feet)) / 2 + 2);
      under = { cells: plinthOf(rows, Math.ceil(mid - half), Math.floor(mid + half), seed), gap: stone.gap };
      under.pic = picture(under.cells, me.s);
      return half * me.s;
    },
    draw() {
      if (!stone.on) { stone.off(); return; }
      cover(me, stone);
      if (!under) return;
      const { s } = me, top = Math.round(me.y - me.jump) - under.gap * s, rows = clamp((ground() - top) / s, 0, under.pic.h);
      under.pic.draw(me.x, top, 0, rows);
      if (!cut || !stone.cracks) return;
      env.ctx.fillStyle = CRACK;
      for (const [c, r] of cut.below) if (r < rows && cut.when.get(at(c, r - under.gap)) <= stone.cracks) env.ctx.fillRect(Math.round(me.x) + c * s, top + r * s, s, s);
    },
    drawFront() { uncover(me); },
    // All the squares there are, the plinth's too. (0, 0) is where its feet are.
    cells() {
      const all = new Map(), now = clockNow();
      if (under) for (const [c, r, color] of under.cells) all.set(at(c, r - under.gap), [c, r - under.gap, color]);
      const rig = seen.rig ?? rigOf(me, now);
      look(usual(me)(rig, now), rig);
      for (const layer of seen.squares) for (const o of layer) if (o.see) all.set(at(o.c, o.r), [o.c, o.r, o.stone]);
      return [...all.values()];
    },
    crackAt(x, y) {
      const cells = stone.cells(), { of, seams } = split(cells, clamp(Math.round(cells.length / 24), 6, 20), seed), way = (hangs(me) ? -1 : 1) / me.s;
      cut = { of, when: spreads(seams, (x - me.x) * way, (y - me.y + me.jump) * way), below: under ? seams.filter(([, r]) => r + under.gap >= 0).map(([c, r]) => [c, r + under.gap]) : [] };
      cracked = cells;
    },
    // edges, ground: the ends of what its pieces land on and how high that is, where it isn't what it stands on or hangs over.
    fall({ power = 1, edges, ground, lies } = {}) {
      if (!stone.on) return null;
      const cells = cracked ?? stone.cells(), { s, x, y, jump } = me, lands = landing(me), { of } = cut ?? split(cells, clamp(Math.round(cells.length / 24), 6, 20), seed);
      stone.off();
      return broken(owner, cells, { s, x: Math.round(x), y: Math.round(y - jump), of, power, over: hangs(me), ground: ground ?? lands.ground, edges: edges ?? lands.edges, lies });
    },
    off() {
      props.delete(stone);
      const its = covered.get(me);
      if (its?.stones.delete(stone) && !its.stones.size) uncover(me);
    },
  };
  props.add(stone);
  return stone;
}
