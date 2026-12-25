// The giant of the player skins, as a thing on screen (playergiant.js tells its story): a copy of
// whoever builds it, one block of its own (playerblocks.js) for each pixel of its drawing. The blocks
// fly out of its builder and into place, row upon row, up from the feet; then the giant can wave, jump and
// lose its balance; fallen over it's a heap, soft enough to sit in, that goes up in fluff in the end.
//
// It has about 170 blocks. Each part of it (body, arms, legs) is a drawing of its own, each block
// painted into it once, as it arrives, and only those drawings are drawn every frame, turned and moved.
// The heap is two of them: what's behind whoever sits in it, and what's in front. Blocks are drawn one
// by one only while they fly.
//
// It looks after itself: let go at any moment (its builder picked up), it comes apart and is gone in a
// second or so.
//
// Lengths in here are in the giant's pixels, those of its blocks (`u` screen pixels each); x from
// between its feet, y down from the ground it stands on. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, easeOut } from '../core.js';
import { makeCompanion } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { colorOf } from '../pixels.js';
import { evilLook } from '../skins.js';
import { props } from '../stage.js';
import { surfaceBelow } from '../world.js';
import { LONG, HIGH, drawBlock, burst, kindOf } from './playerblocks.js';

const ACROSS = 9, DOWN = HIGH;         // from one block to the next: side by side they're squeezed together a little
const SLIGHT = 0.01;                   // turned this little, an arm or a leg is a part of its own (rig.js puts straight ones into the body)
const LOOKS = ['closed', 'center', 'left', 'right'];
const FLY = 450, BUILD = 870;          // ms a block flies into place, and from the first one's landing to the last one's
const HEAP = { wide: 88, high: 44 };   // the heap: half its width, and its height
// Its outline: how high it is (0 to 1) so far out from its middle (0 to 1), and the other way round.
const outline = c => (1 - Math.min(1, Math.abs(c)) ** 1.8) ** 0.85, outTo = y => (1 - y ** (1 / 0.85)) ** (1 / 1.8);
const IN_FRONT = 0.55;                 // how much of its height is in front of whoever sits in it
const FALL = 230;                      // coming apart: gravity, in its builder's pixels per second squared
const REPAINT = 45;                    // ms between two paintings of the heap while it goes up in fluff

// ---------- what it's made of ----------
// Its builder's drawing, taken apart: { parts: [{ name, leg, x, y (its joint), cells }], half, tall }. The
// body's cells are listed for each look (looks[eyes]). A cell is { x, y, color }: the middle of
// its lower edge, from the joint.
export function takeApart(me) {
  const look = me.evil ? evilLook(me.design, me.look) : me.look, wear = look.wear, now = clockNow();
  const outfit = wear?.head && me.outfit.head === 'none' ? { ...me.outfit, head: wear.head } : me.outfit;
  const still = makeCompanion(me.design, 1).pose;
  const drawn = eyes => buildCompanion(look.design || me.design, { ...still, armL: SLIGHT, armR: SLIGHT, legs: 'walk', stride: SLIGHT, eyes, glasses: !!wear?.glasses,
    outfit, eyeColors: look.eyes, extra: look.extra, view: 'front', face: 1, ...me.shapes.normal }, now).layers;
  // One block for each place, in the color painted there last; none where it's see-through.
  const cellsOf = (px, ox = 0, oy = 0) => {
    const at = new Map();
    for (const [c, r, tag, ink] of px) at.set(`${c},${r}`, [c, r, colorOf(tag, c, r, now, look, ink)]);
    return [...at.values()].filter(([, , color]) => !(color.length === 9 && color.endsWith('00')))
      .map(([c, r, color]) => ({ x: (c + ox + 0.5) * ACROSS, y: (r + oy + 1) * DOWN, color })).sort((a, b) => b.y - a.y || a.x - b.x);
  };
  const looks = {}, limbs = [];
  for (const eyes of LOOKS) {
    const layers = drawn(eyes);
    looks[eyes] = cellsOf(layers.flatMap(l => l.px || []));
    if (eyes === 'closed') for (const { limb } of layers) if (limb?.kind === 'arm' || limb?.kind === 'leg') limbs.push(limb);
  }
  const parts = limbs.map(({ kind, px, ox, oy, pivot: [x, y] }) => ({ name: kind + (x < 0 ? 'L' : 'R'), leg: kind === 'leg', x: x * ACROSS, y: y * DOWN, cells: cellsOf(px, ox, oy) }));
  parts.push({ name: 'body', x: 0, y: 0, cells: looks.closed, looks });
  const all = parts.flatMap(p => p.cells.map(q => ({ x: p.x + q.x, y: p.y + q.y })));
  return { parts, blocks: all.length, half: Math.max(...all.map(q => Math.abs(q.x))) + LONG / 2, tall: DOWN - Math.min(...all.map(q => q.y)) };
}

// A canvas `w` by `h` screen pixels big, as sharp as the screen, but never more than MOST pixels (a huge
// giant's heap on a sharp screen: a little softer there); (0, 0) is at (left, top) in it.
const MOST = 3e6;
function sheet(left, top, w, h) {
  const canvas = document.createElement('canvas'), dpr = Math.min(window.devicePixelRatio || 1, Math.sqrt(MOST / (w * h))), ctx = canvas.getContext('2d');
  canvas.width = Math.ceil(w * dpr); canvas.height = Math.ceil(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
  return { canvas, ctx, clear: () => ctx.clearRect(left, top, w, h), draw: to => to.drawImage(canvas, left, top, canvas.width / dpr, canvas.height / dpr) };
}

// ---------- the giant ----------
// at(): the screen point between its feet, live. dir: the way it will fall (1 right, -1 left).
export function giantOf(me, at, u, dir, made = takeApart(me)) {
  const s = me.s, size = u / s, kind = kindOf(me), { parts, half, tall } = made, foot = dir * 2 * ACROSS;   // (the foot it stands on, its middle)
  // Arms and legs: radians outward; crouch, lift and a foot raised (stepL, stepR): its pixels; rot: tipped over.
  const pose = { armL: 0, armR: 0, legL: 0, legR: 0, stepL: 0, stepR: 0, crouch: 0, lift: 0, rot: 0, squash: 0, eyes: 'closed' };
  const giant = { kind: 'giant', owner: null, pose, u, half, tall, phase: 'builds', heap: null, hand: null };
  const sheets = [];
  const make = (...box) => { const q = sheet(...box); sheets.push(q); return q; };

  // One block of each color, to draw those that fly: (x, y) is its middle on screen.
  const W = (LONG + 2) * u, H = (HIGH + 2) * u, ones = new Map();
  const block = (color, x, y, rot = 0, k = 1, ctx = env.ctx) => {
    if (!ones.has(color)) { ones.set(color, make(-W / 2, -H / 2, W, H)); drawBlock(me, 0, HIGH / 2 * u, { size, kind, cloth: color, ctx: ones.get(color).ctx }); }
    ctx.save();
    ctx.translate(x, y); if (rot) ctx.rotate(rot); if (k !== 1) ctx.scale(k, k);
    ones.get(color).draw(ctx);
    ctx.restore();
  };

  // The parts, painted block by block, each as it arrives.
  const paint = (q, { x, y, color }) => drawBlock(me, x * u, y * u, { size, kind, cloth: color, ctx: q.ctx });
  const sheetFor = cells => {
    const xs = cells.map(q => q.x), ys = cells.map(q => q.y), l = Math.min(...xs) - LONG / 2 - 1, t = Math.min(...ys) - HIGH - 1;
    return make(l * u, t * u, (Math.max(...xs) + LONG / 2 + 1 - l) * u, (Math.max(...ys) + 1 - t) * u);
  };
  for (const p of parts) p.sheet = sheetFor(p.cells);
  const body = parts.at(-1), faces = { closed: body.sheet };
  const faceOf = eyes => {
    const k = body.looks[eyes] ? eyes : 'center';
    if (!faces[k]) { faces[k] = sheetFor(body.looks[k]); for (const q of body.looks[k]) paint(faces[k], q); }
    return faces[k];
  };

  // ---------- where its blocks are ----------
  // It tips over the edge of its foot, the outer one or the inner one.
  const edge = () => foot + Math.sign(pose.rot) * 2 * ACROSS;
  const downBy = p => (p.leg ? -pose[p.name.replace('leg', 'step')] : pose.crouch);
  const angle = p => (p.name === 'body' ? 0 : p.name.endsWith('L') ? pose[p.name] : -pose[p.name]);
  // The middle of block q of part p on screen now, and how it's turned.
  const where = (p, q) => {
    const a = angle(p), e = edge(), y0 = q.y - HIGH / 2, x = p.x + q.x * Math.cos(a) - y0 * Math.sin(a) - e, y = (p.y + downBy(p) + q.x * Math.sin(a) + y0 * Math.cos(a)) * (1 - pose.squash);
    const o = at(), cos = Math.cos(pose.rot), sin = Math.sin(pose.rot);
    return { x: o.x + (e + x * cos - y * sin) * u, y: o.y + (x * sin + y * cos - pose.lift) * u, rot: a + pose.rot };
  };
  const everyBlock = () => parts.flatMap(p => p.cells.map(q => ({ p, q })));

  // ---------- built ----------
  // Up from the feet, faster and faster. Each block leaves its builder's hands in time.
  const line = everyBlock().sort((a, b) => (b.p.y + b.q.y) - (a.p.y + a.q.y) || a.p.x + a.q.x - b.p.x - b.q.x), t0 = clockNow();
  line.forEach((b, i) => { b.lands = t0 + FLY + BUILD * (i / line.length) ** 0.62; b.side = rand(-1, 1); b.high = rand(14, 40); b.spin = rand(-5, 5); });
  giant.built = () => giant.phase !== 'builds';
  function build(now) {
    let left = 0;
    for (const b of line) {
      if (b.there) continue;
      left++;
      if (now >= b.lands) { b.there = true; paint(b.p.sheet, b.q); continue; }
      const t = 1 - (b.lands - now) / FLY;
      if (t < 0) continue;
      if (!b.start) b.start = { x: me.x, y: me.y - 10 * s };
      const to = where(b.p, b.q), k = easeOut(t), mid = { x: lerp(b.start.x, to.x, 0.4) + b.side * 26 * u, y: Math.max(8 * u, Math.min(b.start.y, to.y) - b.high * u) };
      const x = (1 - k) * (1 - k) * b.start.x + 2 * k * (1 - k) * mid.x + k * k * to.x, y = (1 - k) * (1 - k) * b.start.y + 2 * k * (1 - k) * mid.y + k * k * to.y;
      block(b.q.color, x, y, to.rot + b.spin * (1 - k), Math.min(1, 0.3 + t * 1.9) + 0.18 * Math.sin(clamp(t * 5 - 4, 0, 1) * Math.PI));
    }
    if (!left) giant.phase = 'stands';
  }

  // ---------- standing ----------
  function stand() {
    const ctx = env.ctx, o = at(), e = edge();
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.translate(Math.round(o.x) + e * u, Math.round(o.y - pose.lift * u));
    if (pose.rot) ctx.rotate(pose.rot);
    if (pose.squash) ctx.scale(1 + pose.squash * 0.6, 1 - pose.squash);
    ctx.translate(-e * u, 0);
    for (const p of parts) {
      ctx.save();
      ctx.translate(p.x * u, (p.y + downBy(p)) * u);
      const a = angle(p);
      if (a) ctx.rotate(a);
      (p === body && giant.phase !== 'builds' ? faceOf(pose.eyes) : p.sheet).draw(ctx);
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------- the heap ----------
  // It comes apart, and its blocks tumble into a heap `x` of its pixels from its feet, `wide` to either
  // side, or past the surface's ends (ends(): [left, right] on screen) and down.
  giant.crumble = (x, ends, wide = HEAP.wide) => {
    const high = HEAP.high, blocks = everyBlock().map(b => ({ ...b, ...where(b.p, b.q) })), now = clockNow();
    // Places for them all, from the ground up, each a little askew and leaning along the slope.
    const spots = [], up = 4.4, rows = Array.from({ length: Math.ceil(high / up) }, (_, k) => k * up);
    const apart = rows.reduce((sum, y) => sum + 2 * wide * outTo(y / high), 0) / blocks.length;
    for (const y of rows) {
      const w = wide * outTo(y / high), n = Math.max(1, Math.round(2 * w / apart));
      for (let k = 0; k < n; k++) { const c = n > 1 ? lerp(-w, w, k / (n - 1)) : 0; spots.push({ x: c + rand(-3, 3), y: y + rand(0, 3), rot: rand(-0.4, 0.4) + 0.6 * (c / wide) ** 3 }); }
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
      heap.list.push({ color: b.q.color, x: spot.x, y: spot.y, rot: spot.rot, front: low < IN_FRONT * outline(spot.x / wide),
        from: { x: (b.x - o.x) / u - x, y: (b.y - o.y) / u, rot: b.rot }, born: now, ms: 300 + 330 * low + rand(0, 130), over: rand(4, 26), turns: rand(-2.4, 2.4) });
    }
    for (let k = 0; k < 14; k++) { const b = blocks[Math.floor(Math.random() * blocks.length)]; loosen({ ...b, q: { color: b.q.color } }, rand(-60, 60), -rand(70, 130)); }   // a few hop out of it
    giant.phase = 'heap';
  };
  // How high the heap is at x on screen, and how high in front of whoever sits in it (screen pixels, to
  // the top of its blocks).
  giant.level = x => {
    const h = giant.heap;
    if (!h) return { high: 0, front: 0 };
    const high = h.high * u * h.left * outline(((x - at().x) / u - h.x) / h.wide), thick = high && 0.7 * HIGH * u;
    return { high: high + thick, front: high * IN_FRONT + thick };
  };
  // Goes up in fluff from the top down, in so many ms.
  giant.fluff = (ms = 1100) => {
    const h = giant.heap;
    if (!h || h.goes) return;
    h.goes = { t0: clockNow(), ms };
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
        for (const b of gone) burst(me, { x: o.x + (h.x + b.x) * u, y: o.y - b.y * u }, 3);
        h.list = h.list.filter(b => now < b.until); h.painted = now;
        if (gone.length) paintHeap();
      }
      if (!h.list.length) { giant.end(); return; }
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
      const k = clamp(t, 0, 1), fall = k * k;
      block(b.color, o.x + (h.x + lerp(b.from.x, b.x, k)) * u, o.y + (lerp(b.from.y, -b.y - HIGH / 2, fall) - 4 * b.over * k * (1 - k)) * u, lerp(b.from.rot, b.rot, k) + b.turns * k * (1 - k) * 4);
    }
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
  // Blocks that aren't part of anything: they fall, turning, bounce once and burst. (vx, vy: its
  // builder's pixels per second.)
  const loose = [];
  function loosen({ q, x, y, rot }, vx, vy) { loose.push({ color: q.color, x, y, rot, vx: vx * s, vy: vy * s, spin: rand(-6, 6), ground: null, hits: 0 }); }
  function drawLoose(now) {
    const dt = clamp((now - (giant.last ?? now)) / 1000, 0, 0.05);
    giant.last = now;
    for (let i = loose.length - 1; i >= 0; i--) {
      const b = loose[i];
      if (b.vy >= 0 && b.ground === null) b.ground = surfaceBelow(b.x, b.y).g.y;
      b.vy += FALL * s * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.spin * dt;
      if (b.ground !== null && b.y > b.ground - HIGH / 2 * u) {
        b.y = b.ground - HIGH / 2 * u;
        if (b.hits++) { burst(me, { x: b.x, y: b.ground }, 3); loose.splice(i, 1); continue; }
        b.vy *= -0.42; b.vx *= 0.6;
      }
      block(b.color, b.x, b.y, b.rot);
    }
  }
  // Blocks thrown at someone (o), one after the other, there in `ms`.
  giant.fling = (o, ms, n = 6) => {
    const a = at(), h = giant.heap, all = everyBlock();
    for (let k = 0; k < n; k++) thrown.push({ o, color: all[Math.floor(Math.random() * all.length)].q.color, x: a.x + ((h?.x ?? 0) + rand(-12, 12)) * u, y: a.y - 12 * u, t0: clockNow() + k * 45, ms, over: rand(24, 44), spin: rand(-9, 9) });
  };
  const thrown = [];
  function drawThrown(now) {
    for (let i = thrown.length - 1; i >= 0; i--) {
      const b = thrown[i], t = (now - b.t0) / b.ms, to = { x: b.o.x, y: b.o.y - 9 * b.o.s };
      if (t < 0) continue;
      if (t >= 1) { burst(me, { x: to.x, y: to.y + 4 * s }, 5); thrown.splice(i, 1); continue; }
      block(b.color, lerp(b.x, to.x, t), lerp(b.y, to.y, t) - 4 * b.over * u * t * (1 - t), b.spin * t);
    }
  }

  // Let go: whatever it is just now, it comes apart by itself. (Nothing more to do: it's gone soon.)
  giant.letGo = () => {
    if (giant.phase === 'heap') { giant.hand = null; giant.fluff(500); return; }
    if (giant.phase === 'loose' || giant.phase === 'gone') return;
    for (const b of line) {
      if (giant.phase === 'builds' && !b.there && !b.start) continue;    // (still in its pocket)
      const q = where(b.p, b.q);
      loosen({ q: b.q, ...q }, rand(-14, 14), -rand(0, 24));
    }
    giant.phase = 'loose';
  };
  giant.end = () => { props.delete(giant); Object.assign(giant, { phase: 'gone', heap: null, hand: null }); for (const q of sheets) q.canvas.width = 0; };

  giant.draw = now => {
    if (giant.phase === 'builds') build(now);
    if (giant.phase === 'builds' || giant.phase === 'stands') stand();
    if (giant.phase === 'heap') heapUp(now, false);
  };
  giant.drawFront = now => {
    if (giant.phase === 'heap') heapUp(now, true);
    drawLoose(now); drawThrown(now);
    if (giant.phase === 'loose' && !loose.length) giant.end();
  };
  props.add(giant);
  return giant;
}
