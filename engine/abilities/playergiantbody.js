// The giant of the player skins, as a thing on screen (playergiant.js and playergiantfight.js tell its
// stories): a copy of whoever builds it, one block of its own (playerblocks.js) for each pixel of its drawing. The blocks
// fly out of its builder and into place, row upon row, up from the feet; then the giant can wave, jump and
// lose its balance; fallen over it's a heap, soft enough to sit in, that goes up in fluff in the end.
//
// It has about 170 blocks. Each part of it (body, arms, legs) is a drawing of its own, each block
// painted into it once, as it arrives, and only those drawings are drawn every frame, turned and moved.
// The heap is two of them: what's behind whoever sits in it, and what's in front. Blocks are drawn one
// by one only while they fly.
//
// One that fights can be broken and mended: knock() takes blocks out where something hits it, and they fly, bounce and
// roll; put() closes such a hole with a new block, one of those its builder builds with, so it stays seen where it was mended;
// cuts() goes right through it, and what is over that is held by nothing any more.
//
// It looks after itself: let go at any moment (its builder picked up), it comes apart and is gone in a
// second or so. One that fights is its builder's thing (`owner`) as long as it stands, and nobody's once
// it comes apart, so that what clears a companion's things doesn't take the cushions out of the air.
//
// Lengths in here are in the giant's pixels, those of its blocks (`u` screen pixels each); x from
// between its feet, y down from the ground it stands on. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, density, clamp, lerp, rand, easeOut } from '../core.js';
import { cast, makeCompanion } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { colorOf } from '../pixels.js';
import { evilLook } from '../skins.js';
import { eyeColorsIn } from '../sunglasses.js';
import { props } from '../stage.js';
import { surfaceBelow } from '../world.js';
import { LONG, HIGH, drawBlock, burst, kindOf, seeThrough } from './playerblocks.js';

// A block that came later isn't a pixel of its drawing: it's one of its builder's own, as it builds with (two of them, from two places on the shirt).
const NEW = ['new-0', 'new-1'], newOne = color => NEW.indexOf(color);

const ACROSS = 9, DOWN = HIGH;         // from one block to the next: side by side they're squeezed together a little
const SLIGHT = 0.01;                   // turned this little, an arm or a leg is a part of its own (rig.js puts straight ones into the body)
const LOOKS = ['closed', 'center', 'left', 'right'], CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
const FLY = 450, BUILD = 870;          // ms a block flies into place, and from the first one's landing to the last one's
const HEAP = { wide: 88, high: 44 };   // the heap: half its width, and its height
// Its outline: how high it is (0 to 1) so far out from its middle (0 to 1), and the other way round.
const outline = c => (1 - Math.min(1, Math.abs(c)) ** 1.8) ** 0.85, outTo = y => (1 - y ** (1 / 0.85)) ** (1 / 1.8);
const IN_FRONT = 0.55;                 // how much of its height is in front of whoever sits in it
const FALL = 230;                      // coming apart: gravity, in its builder's pixels per second squared
const LEFT = 230, SHORT = [180, 320];  // ms in which all of it bursts once nobody is on the screen any more, and how long its fluff is seen then
const SOON = 500;                      // ms in which a heap is gone that nobody has to do with any more
const QUICK = 14, QUIET = 350;         // moving so fast (its pixels a second) its blocks' edges are soft, and still for so long (ms) crisp again
const REPAINT = 45;                    // ms between two paintings of the heap while it goes up in fluff
const POPS = 110, LIES = [700, 1900];  // ms a new block takes to sit, and how long one that has rolled away lies there

// ---------- what it's made of ----------
// Its builder's drawing, taken apart: { parts: [{ name, leg, x, y (its joint), cells, fist }], arm, half, tall }. The
// body's cells are listed for each look (looks[eyes]). A cell is { x, y, color }: the middle of
// its lower edge, from the joint. box: a part's corners, from there too.
export function takeApart(me) {
  const look = me.evil ? evilLook(me.design, me.look) : me.look, wear = look.wear, now = clockNow();
  const outfit = wear?.head && me.outfit.head === 'none' ? { ...me.outfit, head: wear.head } : me.outfit;
  const still = makeCompanion(me.design, 1).pose;
  const drawn = eyes => buildCompanion(look.design || me.design, { ...still, armL: SLIGHT, armR: SLIGHT, legs: 'walk', stride: SLIGHT, eyes, glasses: !!wear?.glasses,
    outfit, eyeColors: eyeColorsIn(look, me.design, !!wear?.glasses), extra: look.extra, view: 'front', face: 1, ...me.shapes.normal }, now).layers;
  // One block for each place, in the color painted there last; none where it's see-through.
  const cellsOf = (px, ox = 0, oy = 0) => {
    const at = new Map();
    for (const [c, r, tag, ink] of px) at.set(`${c},${r}`, [c, r, colorOf(tag, c, r, now, look, ink)]);
    for (const [k, [, , color]] of at) if (color.length === 9 && color.endsWith('00')) at.delete(k);
    // (inner: its corners where others meet it. Round ones leave a hole there.)
    const inner = (c, r) => CORNERS.filter(([x, y]) => at.has(`${c + x},${r}`) && at.has(`${c},${r + y}`));
    return [...at.values()].map(([c, r, color]) => ({ x: (c + ox + 0.5) * ACROSS, y: (r + oy + 1) * DOWN, color, inner: inner(c, r) })).sort((a, b) => b.y - a.y || a.x - b.x);
  };
  const looks = {}, limbs = [];
  for (const eyes of LOOKS) {
    const layers = drawn(eyes);
    looks[eyes] = cellsOf(layers.flatMap(l => l.px || []));
    if (eyes === 'closed') for (const { limb } of layers) if (limb?.kind === 'arm' || limb?.kind === 'leg') limbs.push(limb);
  }
  const parts = limbs.map(({ kind, px, ox, oy, pivot: [x, y] }) => ({ name: kind + (x < 0 ? 'L' : 'R'), leg: kind === 'leg', x: x * ACROSS, y: y * DOWN, cells: cellsOf(px, ox, oy) }));
  parts.push({ name: 'body', x: 0, y: 0, cells: looks.closed, looks });
  for (const p of parts) {
    const xs = p.cells.map(q => q.x), ys = p.cells.map(q => q.y), [l, r, t, b] = [Math.min(...xs) - LONG / 2, Math.max(...xs) + LONG / 2, Math.min(...ys) - HIGH, Math.max(...ys)];
    p.box = [[l, t], [r, t], [r, b], [l, b]];
  }
  // The fist of an arm (the middle of its lowest row, from the joint), and of the arms: the shoulder, from between the feet, and how long
  // one is, down to there.
  for (const p of parts) p.fist = { x: p.cells.reduce((sum, q) => sum + q.x, 0) / (p.cells.length || 1), y: Math.max(...p.cells.map(q => q.y)) - HIGH / 2 };
  const one = parts.find(p => p.name === 'armR') ?? { x: 5 * ACROSS, y: -7 * DOWN, fist: { y: 3 * DOWN } };
  const all = parts.flatMap(p => p.cells.map(q => ({ x: p.x + q.x, y: p.y + q.y })));
  return { parts, arm: { x: Math.abs(one.x), up: -one.y, long: one.fist.y }, blocks: all.length, half: Math.max(...all.map(q => Math.abs(q.x))) + LONG / 2, tall: DOWN - Math.min(...all.map(q => q.y)) };
}

// It tips over the edge of its foot, the outer one or the inner one: how far that is from its middle.
const edgeOf = (pose, foot) => (pose.on ? pose.on * 2 * ACROSS : foot) + Math.sign(pose.rot) * 2 * ACROSS;
const downBy = (pose, p) => (p.leg ? -(pose[p.name.replace('leg', 'step')] ?? 0) : pose.crouch);
const angleOf = (pose, p) => (p.name.endsWith('L') ? pose[p.name] : p.name.endsWith('R') ? -pose[p.name] : 0);
// Where the point (qx, y0) of part p, from its joint, is in this pose, from between its feet, and how it's turned there. (foot: the one it
// falls over, its middle, for a pose that doesn't say.)
export function pointOf(pose, p, qx, y0, foot = 0) {
  const a = angleOf(pose, p), e = edgeOf(pose, foot), x = p.x + qx * Math.cos(a) - y0 * Math.sin(a) - e, y = (p.y + downBy(pose, p) + qx * Math.sin(a) + y0 * Math.cos(a)) * (1 - pose.squash);
  const cos = Math.cos(pose.rot), sin = Math.sin(pose.rot);
  return { x: e + x * cos - y * sin, y: x * sin + y * cos - pose.lift, rot: a + pose.rot };
}

// A canvas `w` by `h` screen pixels big, as sharp as the screen, but never more than MOST pixels (a huge
// giant's heap on a sharp screen: a little softer there); (0, 0) is at (left, top) in it.
const MOST = 3e6;
function sheet(left, top, w, h) {
  const canvas = document.createElement('canvas'), dpr = Math.min(density(), Math.sqrt(MOST / (w * h))), ctx = canvas.getContext('2d');
  canvas.width = Math.ceil(w * dpr); canvas.height = Math.ceil(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
  return { canvas, ctx, clear: () => ctx.clearRect(left, top, w, h), draw: to => to.drawImage(canvas, left, top, canvas.width / dpr, canvas.height / dpr) };
}

// ---------- the giant ----------
// at(): the screen point between its feet, live. dir: the way it will fall (1 right, -1 left). fly, takes: how long a block
// flies into place, and all of them after the first (ms). weight: how many times as hard as usual whatever comes off it falls.
// aboveFloor: nothing of it is seen below the floor's line (stage.js). lives: how long a bit of its fluff is (ms: burst). rolls: what comes
// off it rolls on along the ground and lies there for a while. lies, sits: asked while it is a heap, whether there is still something under it
// (else it bursts at once), and whether whoever came down in it is still there (else it's gone soon).
export function giantOf(me, at, u, dir, made = takeApart(me), { owner = null, fly = FLY, takes = BUILD, weight = 1, aboveFloor = false, lives, rolls = false, lies = () => true, sits = lies } = {}) {
  const s = me.s, size = u / s, kind = kindOf(me), { half, tall } = made, parts = made.parts.map(p => ({ ...p })), foot = dir * 2 * ACROSS;   // (the foot it stands on, its middle)
  // Arms and legs: radians outward; crouch, lift and a foot raised (stepL, stepR): its pixels; rot: tipped over; on: over
  // which foot (-1 its left one, 1 its right one; 0: the one it falls over).
  const pose = { armL: 0, armR: 0, legL: 0, legR: 0, stepL: 0, stepR: 0, crouch: 0, lift: 0, rot: 0, on: 0, squash: 0, eyes: 'closed' };
  // up: how high it is built. holes: where blocks of it are missing, each { p (its part), x, y, inner } as a block of that part.
  const giant = { kind: 'giant', owner, aboveFloor, pose, u, half, tall, up: 0, phase: 'builds', heap: null, hand: null, holes: [] };
  const sheets = [], bursts = (q, n, ms = lives) => burst(me, q, n, { aboveFloor, lives: ms });
  const make = (...box) => { const q = sheet(...box); sheets.push(q); return q; };

  // One block of each color, to draw those that fly, with soft edges, and to paint those that lie in the heap, with crisp ones: (x, y) is
  // its middle there.
  const W = (LONG + 2) * u, H = (HIGH + 2) * u, ones = new Map(), sewn = color => (newOne(color) < 0 ? { cloth: color } : { n: newOne(color), soft: false });
  const block = (color, x, y, rot = 0, k = 1, ctx = env.ctx) => {
    const soft = ctx === env.ctx, key = color + soft;
    if (!ones.has(key)) { ones.set(key, make(-W / 2, -H / 2, W, H)); drawBlock(me, 0, HIGH / 2 * u, { size, kind, soft, ...sewn(color), ctx: ones.get(key).ctx }); }
    ctx.save();
    ctx.translate(x, y); if (rot) ctx.rotate(rot); if (k !== 1) ctx.scale(k, k);
    ones.get(key).draw(ctx);
    ctx.restore();
  };

  // The parts, painted block by block, each as it arrives.
  const paint = (q, { x, y, color, inner }, soft = true) => drawBlock(me, x * u, y * u, { size, kind, soft, ...sewn(color), square: soft && newOne(color) < 0 ? inner : [], ctx: q.ctx });
  const sheetFor = cells => {
    const xs = cells.map(q => q.x), ys = cells.map(q => q.y), l = Math.min(...xs) - LONG / 2 - 1, t = Math.min(...ys) - HIGH - 1;
    return make(l * u, t * u, (Math.max(...xs) + LONG / 2 + 1 - l) * u, (Math.max(...ys) + 1 - t) * u);
  };
  // (Each has room for all of a part, also for what is missing just now. state: how often its blocks have changed, for a part and for its sheets.)
  for (const p of parts) Object.assign(p, { whole: p.looks ? { ...p.looks } : { closed: p.cells }, sheet: sheetFor(p.cells), state: 0 });
  const body = parts.at(-1), faces = { closed: body.sheet }, key = (x, y) => `${Math.round(x)},${Math.round(y)}`;
  function paintAll(q, p, cells, soft) {
    // (Where a block is missing its neighbors have their round corners again.)
    const there = p.state ? new Set(cells.map(c => key(c.x, c.y))) : null;
    for (const c of cells) paint(q, there ? { ...c, inner: c.inner.filter(([x, y]) => there.has(key(c.x + x * ACROSS, c.y)) && there.has(key(c.x, c.y + y * DOWN))) } : c, soft);
    q.state = p.state;
  }
  const upToDate = (q, p, cells) => { if ((q.state ?? 0) !== p.state) { q.clear(); paintAll(q, p, cells, true); } return q; };
  const faceOf = eyes => {
    const k = body.looks[eyes] ? eyes : 'center';
    if (!faces[k]) { faces[k] = sheetFor(body.whole[k]); paintAll(faces[k], body, body.looks[k], true); }
    return upToDate(faces[k], body, body.looks[k]);
  };
  // Changes the blocks a part is made of, in each of its drawings.
  function remake(p, change) {
    if (p.looks) { p.looks = Object.fromEntries(Object.entries(p.looks).map(([k, cells]) => [k, change(cells)])); p.cells = p.looks.closed; } else p.cells = change(p.cells);
    p.state++;
    blunt();
  }

  // Crisp edges while it stands still, soft ones on the move (hemOf in playerblocks.js). `crisp`: up to 1 the crisp ones come up over the
  // soft ones, up to 2 the soft ones under them go. See-through ones change at once: over each other they'd be darker.
  const crisps = new Map(), corners = p => [p.box[0], p.box[2]].map(([x, y]) => pointOn(p, x, y)), clear = parts.some(p => p.cells.some(q => seeThrough(q.color)));
  let crisp = 0, last = null, moved = 0;
  function crispOf(p, cells, whole) {
    if (!crisps.has(cells)) { const q = sheetFor(whole); paintAll(q, p, cells, false); crisps.set(cells, q); }
    return crisps.get(cells);
  }
  const blunt = () => { crisp = 0; for (const q of crisps.values()) q.canvas.width = 0; crisps.clear(); };   // (no crisp ones any more, or not these)
  function settles(now) {
    const at = parts.flatMap(corners), ms = now - (last?.now ?? now);
    if (last && !ms) return;
    const far = last?.at.length === at.length ? Math.max(...at.map((q, i) => Math.hypot(q.x - last.at[i].x, q.y - last.at[i].y))) / u : Infinity;
    const moves = giant.phase !== 'stands' || ms < 0 || far > QUICK * ms / 1000;
    if (moves) moved = now;
    // (Not at the first picture without a move: with few of them a second, a window that is dragged has some of those.)
    crisp = clamp(crisp + (moves ? -Math.abs(ms) / 40 : now - moved > QUIET ? Math.min(ms, 100) / 130 : 0), 0, 2);
    last = { now, at };
  }

  // ---------- where its blocks are ----------
  // The point (qx, y0) of part p, from its joint, on screen now, and how it's turned; where: the middle of its block q.
  const pointOn = (p, qx, y0, o = at()) => { const { x, y, rot } = pointOf(pose, p, qx, y0, foot); return { x: o.x + x * u, y: o.y + y * u, rot }; };
  const where = (p, q, o) => pointOn(p, q.x, q.y - HIGH / 2, o);
  const everyBlock = () => parts.flatMap(p => p.cells.map(q => ({ p, q })));

  // ---------- built ----------
  // Up from the feet, faster and faster. Each block leaves its builder's hands in time.
  const line = everyBlock().sort((a, b) => (b.p.y + b.q.y) - (a.p.y + a.q.y) || a.p.x + a.q.x - b.p.x - b.q.x), t0 = clockNow();
  line.forEach((b, i) => { b.lands = t0 + fly + takes * (i / line.length) ** 0.62; b.side = rand(-1, 1); b.high = rand(14, 40); b.spin = rand(-5, 5); });
  giant.built = () => giant.phase !== 'builds';
  function build(now) {
    let left = 0;
    const o = at();
    for (const b of line) {
      if (b.there) continue;
      left++;
      if (now >= b.lands) {
        b.there = true; paint(b.p.sheet, b.q);
        if (Math.abs(b.p.x + b.q.x) < 3 * ACROSS) giant.up = Math.max(giant.up, HIGH - b.p.y - b.q.y);
        continue;
      }
      const t = 1 - (b.lands - now) / fly;
      if (t < 0) continue;
      if (!b.start) b.start = { x: me.x, y: me.y - 10 * s };
      const to = where(b.p, b.q, o), k = easeOut(t), mid = { x: lerp(b.start.x, to.x, 0.4) + b.side * 26 * u, y: Math.max(8 * u, Math.min(b.start.y, to.y) - b.high * u) };
      const x = (1 - k) * (1 - k) * b.start.x + 2 * k * (1 - k) * mid.x + k * k * to.x, y = (1 - k) * (1 - k) * b.start.y + 2 * k * (1 - k) * mid.y + k * k * to.y;
      block(b.q.color, x, y, to.rot + b.spin * (1 - k), Math.min(1, 0.3 + t * 1.9) + 0.18 * Math.sin(clamp(t * 5 - 4, 0, 1) * Math.PI));
    }
    if (!left) giant.phase = 'stands';
  }

  // ---------- its hands and its head ----------
  const named = name => parts.find(p => p.name === name);
  const crown = -Math.min(0, ...parts.at(-1).cells.filter(q => Math.abs(q.x) < 2 * ACROSS).map(q => q.y - HIGH));
  // On screen now: the middle of the fist of an arm (null: it has lost it), and the top of its head (as high as it is by now).
  giant.fist = name => { const p = named(name); return p ? pointOn(p, p.fist.x, p.fist.y) : null; };
  // (Coming apart from the top down, `top` is how far it is.)
  giant.top = () => melted;
  giant.crown = () => { const { x, y, rot } = pointOn(parts.at(-1), 0, -(giant.phase === 'builds' ? giant.up : crown)); return { x, y, rot }; };
  // The point of its body (x from its middle, y down from the ground, its pixels) on screen now; and how high the topmost block there is (at
  // x, or in the `wide` pixels round it).
  giant.spot = (x, y) => pointOn(body, x, y);
  giant.over = (x, wide = 2) => HIGH - Math.min(0, ...body.cells.filter(q => Math.abs(q.x - x) < LONG / 2 + wide).map(q => q.y));

  // ---------- standing ----------
  function stand() {
    const ctx = env.ctx, o = at(), e = edgeOf(pose, foot);
    ctx.save();
    if (giant.phase === 'melts') { ctx.beginPath(); ctx.rect(-1e5, melted, 2e5, 2e5); ctx.clip(); }
    ctx.imageSmoothingEnabled = true;
    ctx.translate(Math.round(o.x) + e * u, Math.round(o.y - pose.lift * u));
    if (pose.rot) ctx.rotate(pose.rot);
    if (pose.squash) ctx.scale(1 + pose.squash * 0.6, 1 - pose.squash);
    ctx.translate(-e * u, 0);
    for (const p of parts) {
      ctx.save();
      ctx.translate(p.x * u, (p.y + downBy(pose, p)) * u);
      const a = angleOf(pose, p);
      if (a) ctx.rotate(a);
      const alpha = ctx.globalAlpha, over = clear ? +(crisp > 1) : Math.min(1, crisp), under = clear ? 1 - over : Math.min(1, 2 - crisp);
      if (under) { ctx.globalAlpha = alpha * under; (p === body && giant.phase !== 'builds' ? faceOf(pose.eyes) : upToDate(p.sheet, p, p.cells)).draw(ctx); }
      if (over) { const k = p === body && !body.looks[pose.eyes] ? 'center' : p === body ? pose.eyes : 'closed'; ctx.globalAlpha = alpha * over; crispOf(p, p === body ? body.looks[k] : p.cells, p.whole[k]).draw(ctx); }
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------- the heap ----------
  // It comes apart, and its blocks tumble into a heap `x` of its pixels from its feet, `wide` to either
  // side, or past the surface's ends (ends(): [left, right] on screen) and down. seat: a hollow in its middle, so far to
  // either side, with only its lowest row behind whoever is in there: one sees all of them.
  giant.crumble = (x, ends, wide = HEAP.wide, high = HEAP.high, seat = 0) => {
    blunt(); dropPuts();
    const blocks = everyBlock().map(b => ({ ...b, ...where(b.p, b.q) })), now = clockNow();
    // Places for them all, from the ground up, each a little askew and leaning along the slope.
    const spots = [], up = 4.4, rows = Array.from({ length: Math.ceil(high / up) }, (_, k) => k * up);
    const spans = y => { const w = wide * outTo(y / high), l = seat && y ? seat + 0.4 * y : 0; return !l ? [[-w, w]] : w > l ? [[-w, -l], [l, w]] : []; };
    const apart = rows.flatMap(spans).reduce((sum, [l, r]) => sum + r - l, 0) / blocks.length;
    for (const y of rows) for (const [l, r] of spans(y)) {
      const n = Math.max(1, Math.round((r - l) / apart));
      for (let k = 0; k < n; k++) { const c = n > 1 ? lerp(l, r, k / (n - 1)) : (l + r) / 2; spots.push({ x: c + rand(-3, 3), y: y + rand(0, 3), rot: rand(-0.4, 0.4) + 0.6 * (c / wide) ** 3 }); }
    }
    // Left ones go left and low ones low, so they don't all cross.
    const [l, r] = ends(), o = at();
    blocks.sort((a, b) => a.x - b.x); spots.sort((a, b) => a.x - b.x);
    const pairs = blocks.map((b, i) => ({ b, spot: spots[Math.min(spots.length - 1, Math.round(i * (spots.length - 1) / (blocks.length - 1)))] }));
    const heap = giant.heap = { x, wide, high, left: 1, list: [], goes: null, painted: 0 };
    const box = [-(wide + 14) * u, -(high + 16) * u, (2 * wide + 28) * u, (high + 18) * u];
    heap.back = make(...box); heap.front = make(...box);
    for (const { b, spot } of pairs.sort((a, c) => a.spot.y - c.spot.y)) {
      const to = o.x + (x + spot.x) * u, low = spot.y / high;
      if (to < l || to > r) { loosen(b, Math.sign(spot.x) * rand(20, 46), -rand(20, 70)); continue; }
      heap.list.push({ color: b.q.color, x: spot.x, y: spot.y, rot: spot.rot, front: low < IN_FRONT * outline(spot.x / wide) && Math.abs(spot.x) >= seat,
        from: { x: (b.x - o.x) / u - x, y: (b.y - o.y) / u, rot: b.rot }, born: now, ms: 300 + 330 * low + rand(0, 130), over: rand(4, 26), turns: rand(-2.4, 2.4) });
    }
    // (A few hop out of it.)
    for (let k = 0; k < 14; k++) { const b = blocks[Math.floor(Math.random() * blocks.length)], vx = rand(-60, 60); loosen({ ...b, q: { color: b.q.color } }, vx + (seat && 40 * Math.sign(vx)), -rand(70, 130)); }
    giant.phase = 'heap'; giant.owner = null;
  };
  // How high the heap is at x on screen, and how high in front of whoever sits in it (screen pixels, to
  // the top of its blocks).
  giant.level = x => {
    const h = giant.heap;
    if (!h) return { high: 0, front: 0 };
    const high = h.high * u * h.left * outline(((x - at().x) / u - h.x) / h.wide), thick = high && 0.7 * HIGH * u;
    return { high: high + thick, front: high * IN_FRONT + thick };
  };
  // Goes up in fluff from the top down, in so many ms, `after` so many.
  giant.fluff = (ms = 1100, after = 0) => {
    const h = giant.heap;
    if (!h || h.goes) return;
    h.goes = { t0: clockNow() + after, ms };
    for (const b of h.list) b.until = h.goes.t0 + ms * clamp(1 - b.y / h.high + rand(-0.08, 0.08), 0.02, 0.98);
  };
  const paintHeap = () => {
    const h = giant.heap;
    h.back.clear(); h.front.clear();
    for (const b of h.list) if (b.there) block(b.color, b.x * u, -(b.y + HIGH / 2) * u, b.rot, 1, (b.front ? h.front : h.back).ctx);
  };
  function heapUp(now, front) {
    const h = giant.heap, o = at(), ctx = env.ctx;
    if (!front && h.goes) {
      h.left = clamp(1 - (now - h.goes.t0) / h.goes.ms, 0, 1);
      if (now - h.painted > REPAINT) {
        const gone = h.list.filter(b => now >= b.until);
        for (const b of gone) bursts({ x: o.x + (h.x + b.x) * u, y: o.y - b.y * u }, 3);
        h.list = h.list.filter(b => now < b.until); h.painted = now;
        if (gone.length) paintHeap();
      }
      if (!h.list.length) { if (!loose.length) { giant.end(); return; } Object.assign(giant, { phase: 'loose', heap: null, hand: null }); if (rolls) hurries(); return; }   // (what still lies about goes soon after it)
    }
    if (!front && giant.hand) armUp(o, h);
    ctx.save();
    ctx.translate(Math.round(o.x + h.x * u), Math.round(o.y));
    (front ? h.front : h.back).draw(ctx);
    ctx.restore();
    for (const b of h.list) {
      if (b.there || b.front !== front) continue;
      const t = (now - b.born) / b.ms;
      if (t >= 1) { b.there = true; block(b.color, b.x * u, -(b.y + HIGH / 2) * u, b.rot, 1, (front ? h.front : h.back).ctx); }
      const q = inHeap(b, now, o, h);
      block(b.color, q.x, q.y, q.rot);
    }
  }
  // Where a block of it is on screen now, on its way there or in its place.
  function inHeap(b, now, o, h) {
    const k = clamp((now - b.born) / b.ms, 0, 1), fall = k * k;
    return { x: o.x + (h.x + lerp(b.from.x, b.x, k)) * u, y: o.y + (lerp(b.from.y, -b.y - HIGH / 2, fall) - 4 * b.over * k * (1 - k)) * u, rot: lerp(b.from.rot, b.rot, k) + b.turns * k * (1 - k) * 4 };
  }
  // Its arm coming up out of the heap: hand is { x (from the heap's middle), up (0 to 1), wave (radians) }.
  function armUp(o, h) {
    const p = parts.find(q => q.name === 'armR') || parts[0], { x, up, wave } = giant.hand, ctx = env.ctx, long = 6 * DOWN;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, env.W, o.y); ctx.clip();        // (nothing of it under the ground)
    ctx.translate(o.x + (h.x + x) * u, o.y - giant.level(o.x + (h.x + x) * u).high + ((1 - up) * long + 2) * u);
    ctx.rotate(Math.PI + wave);
    p.sheet.draw(ctx);
    ctx.restore();
  }

  // ---------- coming apart ----------
  // Blocks that aren't part of anything: they fall, turning, bounce once and burst, or (rolls) roll on and lie there first. (vx, vy: its
  // builder's pixels per second.)
  const loose = [], tallOf = rot => (Math.abs(Math.cos(rot)) * HIGH + Math.abs(Math.sin(rot)) * LONG) / 2 * u;
  function loosen({ q, x, y, rot }, vx, vy) { loose.push({ color: q.color, x, y, rot, vx: vx * s, vy: vy * s, spin: rand(-6, 6), ground: null, hits: 0, rolled: 0 }); }
  const groundUnder = b => surfaceBelow(b.x, b.y - HIGH * u).g.y;
  function drawLoose(now) {
    const dt = clamp((now - (giant.last ?? now)) / 1000, 0, 0.05);
    giant.last = now;
    for (let i = loose.length - 1; i >= 0; i--) {
      const b = loose[i];
      if (now >= b.until) { bursts(b, 2, SHORT); loose.splice(i, 1); continue; }
      if (b.lies) { block(b.color, b.x, b.y, b.rot); continue; }
      if (b.vy >= 0 && b.ground === null) b.ground = surfaceBelow(b.x, b.y).g.y;
      b.vy += FALL * weight * s * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.spin * dt;
      const low = b.ground === null ? Infinity : b.ground - (rolls ? tallOf(b.rot) : HIGH / 2 * u);
      if (b.y > low) {
        b.y = low;
        if (!rolls) {
          if (b.hits++) { bursts({ x: b.x, y: b.ground }, 3, b.until && SHORT); loose.splice(i, 1); continue; }
          b.vy *= -0.42; b.vx *= 0.6;
        } else land(b, now, dt);
      }
      block(b.color, b.x, b.y, b.rot);
    }
  }
  // It comes down there: it hops once or twice more, then it rolls over its edges, slower and slower, and lies flat.
  function land(b, now, dt) {
    if (b.vy > 46 * s) { b.hits++; b.vy *= -0.34; b.vx *= 0.8; b.spin = b.vx / (4.6 * u) * rand(0.7, 1.2); return; }
    b.vy = 0; b.vx *= Math.exp(-2.1 * dt); b.spin = b.vx / (4.6 * u); b.rolled += Math.abs(b.vx * dt);
    if (b.rolled > 5 * u) { b.rolled = 0; const y = groundUnder(b); if (y > b.ground + 1) { b.ground = y; return; } }   // (past the end of what it rolls on)
    if (Math.abs(b.vx) > 9 * s) return;
    const flat = Math.round(b.rot / Math.PI) * Math.PI, left = flat - b.rot;
    b.spin = 0; b.vx *= Math.exp(-9 * dt); b.rot += clamp(left, -9 * dt, 9 * dt);
    if (Math.abs(left) > 0.02) return;
    // (No longer than the heap there is.)
    const goes = giant.heap?.goes;
    Object.assign(b, { lies: true, rot: 0, y: b.ground - HIGH / 2 * u, until: Math.min(b.until ?? Infinity, now + rand(...LIES), goes ? goes.t0 + goes.ms * rand(0.3, 1) : Infinity) });
  }
  // The ground shakes: what lies there hops (k: how hard).
  giant.shakes = k => { for (const b of loose) if (b.lies || (b.ground !== null && !b.vy)) Object.assign(b, { lies: false, vy: -rand(40, 75) * k * s, spin: rand(-3, 3) * k, vx: rand(-12, 12) * k * s }); };

  // And what lies within `wide` of its pixels of x on screen is gone at once (somebody is to be seen there).
  giant.clears = (x, wide) => { const now = clockNow(); for (const b of loose) if (Math.abs(b.x - x) < wide * u) b.until = now + rand(0, 160); };

  // ---------- broken and mended ----------
  const inPlace = (list, o = at()) => list.map(b => ({ ...b, ...where(b.p, b.q, o) }));
  // These blocks ({ p, q }) aren't part of it any more.
  function comesOut(list) {
    for (const p of new Set(list.map(b => b.p))) { const off = new Set(list.filter(b => b.p === p).map(({ q }) => key(q.x, q.y))); remake(p, cells => cells.filter(q => !off.has(key(q.x, q.y)))); }
    const off = new Set(list.map(({ q }) => q));
    for (let i = line.length - 1; i >= 0; i--) if (off.has(line[i].q)) line.splice(i, 1);
  }
  // Something hits it at (x, y) on screen: the blocks up to `r` of its pixels from there, the nearest `most` of them, come out and fly off
  // (throws(b): how fast one does, [vx, vy] in its builder's pixels per second; b: where it was on screen). Gives how many.
  giant.knock = (x, y, r, most, throws) => {
    if (giant.phase !== 'stands') return 0;
    const list = inPlace(everyBlock()).filter(b => (b.far = Math.hypot(b.x - x, b.y - y) / u) < r).sort((a, b) => a.far - b.far).slice(0, most);
    if (list.length) comesOut(list);
    for (const b of list) { giant.holes.push({ p: b.p, x: b.q.x, y: b.q.y, inner: b.q.inner }); loosen(b, ...throws(b)); }
    return list.length;
  };
  // Where a hole is: on screen now, and on the body (spot), as it would be with its arms and legs straight down.
  giant.holeAt = h => where(h.p, h);
  giant.holeOn = h => ({ x: h.p.x + h.x, y: h.p.y + h.y - HIGH / 2 });
  // A new block flies from a point on screen into a hole, in `ms`.
  const puts = [];
  giant.put = (h, from, ms = 120) => { if (giant.holes.includes(h)) { giant.holes.splice(giant.holes.indexOf(h), 1); puts.push({ h, from, t0: clockNow(), ms, color: NEW[puts.length % 2], turn: rand(-2, 2) }); } };
  const putNow = (b, now) => { const t = clamp((now - b.t0) / b.ms, 0, 1), to = where(b.h.p, b.h); return { x: lerp(b.from.x, to.x, t), y: lerp(b.from.y, to.y, t) - 4 * 5 * u * t * (1 - t), rot: to.rot + b.turn * (1 - t), k: 0.55 + 0.45 * t }; };
  function drawPuts(now) {
    for (let i = puts.length - 1; i >= 0; i--) {
      const b = puts[i], { p } = b.h;
      if (!b.in && now - b.t0 >= b.ms) {
        if (!parts.includes(p)) { const q = putNow(b, now); loosen({ q: b, ...q }, rand(-20, 20), -rand(0, 30)); puts.splice(i, 1); continue; }
        const q = { x: b.h.x, y: b.h.y, inner: b.h.inner, color: b.color };
        b.in = now;
        remake(p, cells => [...cells, q]); line.push({ p, q, there: true });
      }
      // (It's a little too fat for a moment, then it sits.)
      if (b.in && now - b.in >= POPS) { puts.splice(i, 1); continue; }
      const q = putNow(b, now);
      block(b.color, q.x, q.y, q.rot, b.in ? 1 + 0.28 * Math.sin((now - b.in) / POPS * Math.PI) : q.k);
    }
  }
  // Right through it, from side to side, between two heights over the ground (its pixels): what was there flies off (throws, as above). What is
  // under it stands by itself from then on (with the legs), and what is over it is held by nothing: pose.crouch lets it down. Not to be mended.
  giant.cuts = (low, high, throws) => {
    if (giant.phase !== 'stands') return;
    const over = q => HIGH / 2 - q.y, list = inPlace(body.cells.filter(q => over(q) > low && over(q) < high).map(q => ({ p: body, q }))), under = body.cells.filter(q => over(q) <= low);
    comesOut(list);
    for (const b of list) loosen(b, ...throws(b));
    if (under.length) {
      const waist = { name: 'waist', leg: true, x: 0, y: 0, box: body.box, cells: under, whole: { closed: under }, sheet: sheetFor(under), state: 1 };
      for (const b of line) if (under.includes(b.q)) b.p = waist;
      remake(body, cells => cells.filter(q => over(q) > low));
      parts.unshift(waist);
    }
    giant.holes.length = 0;
  };
  // What still stands on the ground of it bursts apart under the rest.
  giant.crushed = throws => {
    const low = parts.filter(p => p.leg), list = inPlace(low.flatMap(p => p.cells.map(q => ({ p, q }))));
    for (const p of low) { parts.splice(parts.indexOf(p), 1); p.sheet.canvas.width = 0; }
    for (let i = line.length - 1; i >= 0; i--) if (low.includes(line[i].p)) line.splice(i, 1);
    blunt();
    for (const b of list) loosen(b, ...throws(b));
  };
  // n more of its blocks fly out at (x, y) on screen, in a fan, up to `v` of its builder's pixels per second fast, leaning `way`.
  giant.spills = (x, y, n, v, way = 0) => {
    for (let k = 0; k < n; k++) {
      const a = lerp(-1.25, 1.25, (k + rand(0.1, 0.9)) / n) + 0.5 * way, w = v * rand(0.55, 1), { q } = line[Math.floor(Math.random() * line.length)];
      loosen({ q, x, y, rot: rand(-1, 1) }, Math.sin(a) * w, -Math.cos(a) * w);
    }
  };

  // n blocks thrown at someone (o) from a point on screen, one after the other, there in `ms`. its(o): where that one is
  // ({ x, y, s }), or null: they aren't for it any more, and fall from where they are.
  giant.fling = (o, ms, n, from, its) => {
    const all = everyBlock();
    for (let k = 0; k < n; k++) thrown.push({ o, its, color: all[Math.floor(Math.random() * all.length)].q.color, x: from.x, y: from.y, to: from, t0: clockNow() + k * 45, ms, over: rand(24, 44), spin: rand(-9, 9) });
  };
  const thrown = [];
  // Where one is on screen now.
  const inFlight = (b, now) => { const t = clamp((now - b.t0) / b.ms, 0, 1); return { x: lerp(b.x, b.to.x, t), y: lerp(b.y, b.to.y, t) - 4 * b.over * u * t * (1 - t), rot: b.spin * t }; };
  function drawThrown(now) {
    for (let i = thrown.length - 1; i >= 0; i--) {
      const b = thrown[i], t = (now - b.t0) / b.ms, o = b.its(b.o);
      if (!o) { thrown.splice(i, 1); if (t > 0) loosen({ q: b, ...inFlight(b, now) }, rand(-16, 16), 0); continue; }
      if (t < 0) continue;
      b.to = { x: o.x, y: o.y - 9 * o.s };
      if (t >= 1) { bursts({ x: b.to.x, y: b.to.y + 4 * s }, 5); thrown.splice(i, 1); continue; }
      const q = inFlight(b, now);
      block(b.color, q.x, q.y, q.rot);
    }
  }

  // It comes apart softly, a row after the other from the top down, in `ms`. (Nothing more to do: it's gone soon.)
  let melted = 0, melting = null;
  giant.melts = ms => {
    if (giant.phase !== 'stands') return;
    dropPuts();
    const list = line.map(b => ({ b, ...where(b.p, b.q) })).sort((a, b) => a.y - b.y);
    melted = list[0].y - HIGH * u; melting = { t0: clockNow(), ms, list, from: melted, to: at().y };
    Object.assign(giant, { phase: 'melts', owner: null });
    blunt();
  };
  function melt(now) {
    const t = clamp((now - melting.t0) / melting.ms, 0, 1), { list } = melting;
    melted = lerp(melting.from, melting.to, t * t * (3 - 2 * t));
    while (list.length && (t === 1 || list[0].y < melted)) { const q = list.shift(); loosen({ ...q, q: q.b.q }, rand(-16, 16), -rand(4, 34)); if (rolls) loose.at(-1).until = now + rand(700, 1400); }
    if (t === 1) giant.phase = 'loose';
  }

  // Let go: whatever it is just now, it comes apart by itself. (Nothing more to do: it's gone soon.)
  giant.letGo = () => {
    if (giant.phase === 'heap') {
      const h = giant.heap, left = h.goes ? clamp(1 - (clockNow() - h.goes.t0) / h.goes.ms, 0, 1) : 1;
      if (h.let) return;
      h.let = true; h.goes = null; giant.hand = null;
      hurries(60, SOON);
      giant.fluff(SOON, (left - 1) * SOON);                                // (on from where it is, if it's on its way already)
      return;
    }
    if (['loose', 'melts', 'gone'].includes(giant.phase)) return;
    blunt();
    if (giant.owner) { giant.owner = null; props.add(giant); }            // (also when it was just cleared away with its builder's things)
    for (const b of line) {
      if (giant.phase === 'builds' && !b.there && !b.start) continue;    // (still in its pocket)
      const q = where(b.p, b.q);
      loosen({ q: b.q, ...q }, rand(-14, 14), -rand(0, 24));
    }
    giant.phase = 'loose';
    hurries();
  };
  // Nobody builds on it any more: blocks on their way into a hole fall down, and (hurries) what lies about is gone soon as well.
  function dropPuts() { const now = clockNow(); for (const b of puts.splice(0)) if (!b.in) loosen({ q: b, ...putNow(b, now) }, rand(-20, 20), -rand(0, 30)); giant.holes.length = 0; }
  function hurries(from = 500, to = 1100) { const now = clockNow(); dropPuts(); for (const b of loose) b.until = Math.min(b.until ?? Infinity, now + rand(from, to)); }
  // Nobody is on the screen any more: a host stops drawing a second later (desktop/app/overlay.js), and whatever is still in the air
  // then would hang there. So all of it bursts where it is.
  let seen = false, deserted = false;
  function leftAlone(now) {
    if (cast.length) seen = true;
    if (cast.length || !seen || deserted) return;
    deserted = true;
    for (const b of thrown.splice(0)) if (now > b.t0) loosen({ q: b, ...inFlight(b, now) }, 0, 0);
    goesAtOnce(now);
  }
  function goesAtOnce(now) {
    const { heap: h, phase } = giant, o = at();
    if (phase === 'heap') for (const b of h.list) loosen({ q: b, ...inHeap(b, now, o, h) }, 0, 0);
    else if (phase === 'melts') for (const q of melting.list) loosen({ ...q, q: q.b.q }, 0, 0);
    else giant.letGo();
    Object.assign(giant, { phase: 'loose', owner: null, heap: null, hand: null });
    for (const b of loose) b.until = now + rand(0, LEFT);
  }
  giant.end = () => { props.delete(giant); Object.assign(giant, { phase: 'gone', heap: null, hand: null }); for (const q of sheets) q.canvas.width = 0; };

  giant.draw = now => {
    leftAlone(now);
    if (giant.phase === 'heap' && !lies()) goesAtOnce(now); else if (giant.phase === 'heap' && !sits()) giant.letGo();
    if (giant.phase === 'builds') build(now);
    if (giant.phase === 'melts') melt(now);
    settles(now);
    if (['builds', 'stands', 'melts'].includes(giant.phase)) stand();
    if (giant.phase === 'heap') heapUp(now, false);
  };
  giant.drawFront = now => {
    if (giant.phase === 'heap') heapUp(now, true);
    drawLoose(now); drawPuts(now); drawThrown(now);
    if (giant.phase === 'loose' && !loose.length && !puts.length && !thrown.length) giant.end();
  };
  props.add(giant, owner ?? me);
  return giant;
}
