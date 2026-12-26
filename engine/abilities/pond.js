// A little pool of water standing on a surface, for a companion to soak or float in: a hot spring
// in a ring of stones, steaming, a few yuzus bobbing in it (the capybara's), or a pond of cool
// water in a ring of pebbles (the otter's). It's drawn in two layers: the far rim and the water
// behind whoever is in it, then the near half of the water and the near wall in front, so one
// standing in its middle shows only above the water line. It builds up stone by stone and fills
// (rise), and drains and comes apart again (sink). Not an ability itself.
//
// Its sizes are in its maker's pixels: r is how far the water reaches either side of its middle,
// and the water line is lineRows(pond) of them above the ground.

import { env, clamp, rand, hash, wait, animate } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { visibleOn, FLOOR, castleLeft, restsOnFloor } from '../world.js';
import { baseOf, travelTo } from '../travel.js';
import { wet, splash, drops } from './water.js';

// Each look: its water (foam, light, aqua, deep, abyss: as water.js has them), its stones (light,
// middle, dark, the gaps between them), moss on them, steam rising, yuzus bobbing, and reeds
// standing at the back (their stalk and their head).
export const LOOKS = {
  spring: { water: ['#F4FFFB', '#BDEFE5', '#80D7CC', '#52B6B0', '#33918F'], stones: ['#B9B3A9', '#999389', '#7A746C', '#58544E'], moss: '#86A85C', steam: true, yuzu: true, reeds: null },
  pond: { water: ['#F2FFFF', '#A9E5F2', '#62C4E4', '#3291C8', '#1F639C'], stones: ['#CDBFA6', '#AD9C82', '#8A7962', '#675947'], moss: null, steam: false, yuzu: false,
    reeds: ['#5E9440', '#3F7230', '#7A5230'] },
};
const WALL = 3;                                   // rows of the near wall under the water's near edge
const halfHeight = r => clamp(Math.round(r * 0.28), 2, 4);   // the water seen from a little above: a flat ellipse
export const lineRows = pond => WALL + halfHeight(pond.r);    // the water line, its rows above the ground
export const waterOf = pond => pond.water || LOOKS[pond.look].water;

// The water line on screen, at the pond's middle.
export const waterLine = pond => pond.y - lineRows(pond) * pond.s;

// How high a companion standing in the pond's middle (on no legs, or lying) is raised (me.jump) so
// that the bottom `under` rows of its drawing are under water.
export const inWater = (me, pond, under) => (lineRows(pond) - me.shape.leg - under) * me.s;

// The rim, worked out once per size: every cell of its stones ([c, r] from the middle of the
// ground, rows up negative), which layer it's in, the stone it belongs to and how that stone is
// shaded; stones in the order they're laid (left to right, the far ones a little after).
const rims = new Map();
function rimOf(r) {
  if (rims.has(r)) return rims.get(r);
  const e = halfHeight(r), cy = -(WALL + e), cells = [];
  const reach = c => (Math.abs(c) <= r ? e * Math.sqrt(Math.max(0, 1 - (c / (r + 0.5)) ** 2)) : 0);
  for (let c = -r - 2; c <= r + 2; c++) {
    const k = reach(c), top = Math.round(cy - k), bot = Math.round(cy + k), end = Math.abs(c) - r;
    // The far rim: two rows of stones behind the water's far edge (lower round the ends).
    if (end <= 1) for (const row of [top - 2, top - 1]) cells.push({ c, row, layer: 'back' });
    // The near wall: from under the water's near edge down to the ground; the ends round off.
    const from = end <= 0 ? bot + 1 : end === 1 ? cy - 1 : cy + 1;
    for (let row = from; row <= -1; row++) cells.push({ c, row, layer: 'front' });
  }
  // Cut each band of two rows into stones three or four wide, the bands offset like a wall.
  const stones = new Map();
  for (const q of cells) {
    const band = Math.floor((q.row + 200) / 2) + (q.layer === 'back' ? 1000 : 0);
    let c0 = -r - 2 - (band % 2 ? 2 : 0), i = 0;
    while (c0 + 3 + (hash(band, i, 7) < 0.4 ? 1 : 0) <= q.c) { c0 += 3 + (hash(band, i, 7) < 0.4 ? 1 : 0); i++; }
    const w = 3 + (hash(band, i, 7) < 0.4 ? 1 : 0), id = band * 100 + i;
    if (!stones.has(id)) stones.set(id, { id, c0, w, band, cells: [], shade: hash(id, 3, 11), order: 0 });
    const st = stones.get(id);
    q.stone = st;
    q.gap = q.c === c0 + w - 1;                      // the last column of a stone is the crack before the next
    q.topRow = (q.row + 200) % 2 === 0;               // the upper row of its band catches the light
    st.cells.push(q);
  }
  const list = [...stones.values()];
  for (const st of list) {
    const mid = st.cells.reduce((s, q) => s + q.c, 0) / st.cells.length;
    st.mid = [mid, st.cells.reduce((s, q) => s + q.row, 0) / st.cells.length];
    st.order = mid + (st.band >= 1000 ? 4 : 0) + hash(st.id, 5, 1) * 3;
  }
  list.sort((a, b) => a.order - b.order).forEach((st, i) => { st.rank = i; });
  const rim = { cells, stones: list, cy, e, reach };
  rims.set(r, rim);
  return rim;
}

// A stone cell's color: light on top of each stone, darker below, the cracks darkest; some
// stones a shade darker, now and then a little moss on top.
function stoneColor(look, q) {
  const [light, mid, dark, gap] = look.stones, st = q.stone;
  if (q.gap) return gap;
  if (q.topRow && look.moss && hash(q.c + 50, q.row + 50, 13) < 0.16) return look.moss;
  if (q.topRow) return st.shade < 0.3 ? mid : light;
  return st.shade < 0.3 ? dark : mid;
}

// Cells drawn s screen pixels each, the cell (c, r) at (x + c * s, y + r * s).
function cells(ctx, list, x, y, s) {
  const X = Math.round(x - s / 2), Y = Math.round(y);
  for (const [c, r, color] of list) { ctx.fillStyle = color; ctx.fillRect(X + c * s, Y + r * s, s, s); }
}

// A few reeds behind the far rim at either end: stalks, a leaf, a brown head.
function reeds(prop, rim, [stalk, leaf, head]) {
  const px = [];
  for (const [c, tall] of [[-prop.r + 1, 7], [-prop.r + 3, 5], [prop.r - 2, 6]]) {
    const base = Math.round(rim.cy - rim.reach(c)) - 3;
    for (let k = 0; k < tall; k++) px.push([c, base - k, stalk]);
    px.push([c, base - tall, head], [c, base - tall - 1, head], [c - 1, base - 2, leaf]);
  }
  return px;
}

// A yuzu bobbing in the water (3 wide, its top half showing), a leaf on its top.
const YUZU = [[-1, 0, '#F2B42A'], [0, 0, '#F7C531'], [1, 0, '#E09A1C'], [0, -1, '#F7C531'], [-1, -1, '#FBDB6A'], [1, -1, '#5DA83A']];

// A pond on `ledge` with its middle at screen x, made by `me` (its pixels, and it goes when me's
// action is interrupted). Empty at first: rise() builds and fills it. built: how many of its
// stones are laid (0..1), fill: how full of water it is (0..1). Its water can take other colors
// for a while (water: five colors as a look has them; King Midas turns the river Pactolus gold).
export function pond(me, ledge, x, { r = 13, look = 'spring' } = {}) {
  const g = ledge.geom() || { x1: x, y: me.y }, s = me.s, L = LOOKS[look];
  const prop = { kind: 'pond', owner: me, ledge, dx: x - g.x1, x, y: g.y, s, r, look, built: 0, fill: 0, alpha: 1, nextSteam: 0 };
  // The far rim and the water behind whoever is in it.
  prop.draw = now => {
    const rim = rimOf(prop.r), shown = prop.built * rim.stones.length, list = [], ctx = env.ctx;
    for (const q of rim.cells) if (q.layer === 'back' && q.stone.rank < shown) list.push([q.c, q.row, stoneColor(L, q)]);
    if (L.reeds && prop.built >= 1) list.push(...reeds(prop, rim, L.reeds));
    if (prop.built >= 1) {
      const water = [], floor = [];
      for (let c = -prop.r; c <= prop.r; c++) {
        const k = rim.reach(c), top = Math.round(rim.cy - k);
        for (let row = top; row < rim.cy; row++) {
          floor.push([c, row, L.stones[3]]);
          water.push([c, row, wet(waterOf(prop), c, row, now, row === top ? 1 : 2.4)]);
        }
      }
      list.push(...floor);
      cells(ctx, list, prop.x, prop.y, prop.s);
      paintWater(ctx, prop, water);
    } else cells(ctx, list, prop.x, prop.y, prop.s);
    if (L.steam && prop.fill > 0.6 && now > prop.nextSteam) {
      prop.nextSteam = now + rand(90, 170);
      steam(prop);
    }
  };
  // The near half of the water and the near wall, in front of everyone.
  prop.drawFront = now => {
    const rim = rimOf(prop.r), shown = prop.built * rim.stones.length, ctx = env.ctx;
    if (prop.built >= 1) {
      const water = [], floor = [];
      for (let c = -prop.r; c <= prop.r; c++) {
        const k = rim.reach(c), bot = Math.round(rim.cy + k);
        for (let row = rim.cy; row <= bot; row++) {
          floor.push([c, row, L.stones[2]]);
          water.push([c, row, wet(waterOf(prop), c, row, now, row === rim.cy ? 1.2 : row === bot ? 3 : 2.5)]);
        }
      }
      cells(ctx, floor, prop.x, prop.y, prop.s);
      paintWater(ctx, prop, water, 0.92);
      if (L.yuzu && prop.fill >= 1) {                      // a couple of yuzus bobbing at the sides
        for (const [dc, phase] of [[-prop.r + 3, 0], [prop.r - 4, 1.7]]) {
          const bob = Math.sin(now / 520 + phase) > 0.3 ? -1 : 0;
          cells(ctx, YUZU.map(([c, r, col]) => [c + dc, r + rim.cy + 1 + bob, col]), prop.x, prop.y, prop.s);
        }
      }
    }
    const list = [];
    for (const q of rim.cells) if (q.layer === 'front' && q.stone.rank < shown) list.push([q.c, q.row, stoneColor(L, q)]);
    cells(ctx, list, prop.x, prop.y, prop.s);
  };
  props.add(prop);
  return prop;
}

// The water as full as the pond is (see-through as it comes and goes).
function paintWater(ctx, prop, water, alpha = 1) {
  if (prop.fill <= 0) return;
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha * Math.min(1, prop.fill);
  cells(ctx, water, prop.x, prop.y, prop.s);
  ctx.globalAlpha = a;
}

// A wisp of steam off the water, rising, swaying and fading.
function steam(prop) {
  const s = prop.s, rim = rimOf(prop.r), c = rand(-prop.r + 1, prop.r - 1);
  fx.emit({ kind: 'square', x: prop.x + c * s, y: prop.y + (rim.cy - rim.reach(c) * rand(0, 1)) * s, vx: rand(-1.5, 1.5) * s, vy: -rand(5, 9) * s,
    life: rand(900, 1500), size: rand(0.5, 0.9), color: '#FFFFFF', fade: 0.42, wobble: true, shrink: true, redraw: 'drift' });
}

// Builds it up, a stone at a time with a little dust, then the water wells up and fills it.
export async function rise(g, prop) {
  const rim = rimOf(prop.r), n = rim.stones.length, L = LOOKS[prop.look], s = prop.s;
  for (let i = 1; i <= n; i++) {
    prop.built = i / n;
    const st = rim.stones[i - 1];
    if (i % 2) fx.burst(prop.x + st.mid[0] * s, prop.y + st.mid[1] * s, s, [L.stones[0], '#E9E2D8'], 3, 4, 20, 260);
    await wait(28, g);
  }
  prop.built = 1;
  const at = waterLine(prop);
  splash(prop.owner, prop.x, at, L.water, 0.5);
  await animate(700, g, t => { prop.fill = t; });
  prop.fill = 1;
}

// Drains it, and its stones go again, the last with a puff.
export async function sink(g, prop) {
  if (!props.has(prop)) return;
  await animate(600, g, t => { prop.fill = 1 - t; });
  prop.fill = 0;
  const rim = rimOf(prop.r), n = rim.stones.length;
  for (let i = n; i >= 0; i -= 2) { prop.built = i / n; await wait(16, g); }
  fx.puff(prop.x, prop.y - 2 * prop.s, prop.s, LOOKS[prop.look].stones[0]);
  props.delete(prop);
}

// Where on the surface it stands on a pond of size r fits, as near to `near` (screen x: where it
// stands, unless said) as there's room for: { ledge, x } (the pond's middle), or null. Not on a line
// of text, nor where the floor lies over something (floor.rest), nor where a window covers its ends.
export function pondRoom(me, r, near = me.x) {
  if (!me.anchor) return null;
  const base = baseOf(me.anchor), q = base.geom(), s = me.s;
  if (!q || ['text', 'caret', 'pill', 'top'].includes(base.kind)) return null;
  const half = (r + 3) * s, lo = q.x1 + half, hi = (base === FLOOR ? castleLeft() : q.x2) - half;
  if (hi < lo) return null;
  const x = clamp(near, lo, hi);
  if (base === FLOOR && !restsOnFloor(x - half, x + half)) return null;
  const inner = Math.max(0, half - 8 * s);            // (visibleOn looks 8 of its pixels either way)
  if (![x - inner, x, x + inner].every(px => visibleOn(base, px, q.y, s))) return null;
  return { ledge: base, x };
}

// It walks along `ledge` (the surface it's on) to x, to where its pond goes (or its place in
// one), and stands there; true once it's there.
export async function walkOver(g, ledge, x) {
  const me = g.me, q = ledge.geom();
  if (!q) return false;
  const dx = x - q.x1;
  if (Math.abs(x - me.x) > 1) await travelTo({ ledge, dx, rest: 'stand' }, g, 'walk');
  return me.anchor?.ledge === ledge && Math.abs((me.anchor.dx ?? 0) - dx) <= 2;
}

// A good shake to dry off: it wiggles from side to side, quick and quicker, drops flying off it.
export async function shakeDry(g, water) {
  const me = g.me, s = me.s, half = (me.shape.bw / 2) * s, h = (me.shape.bh + me.shape.leg) * s;
  me.rotAround = 'feet';
  try {
    await animate(760, g, t => {
      me.rot = 0.13 * Math.sin(t * t * Math.PI * 14) * (1 - t * 0.4);
      if (Math.random() < 0.6) drops(me, me.x + rand(-1, 1) * half, me.y - h * rand(0.3, 0.9), water, { n: 2, speed: 26, up: 0.35, life: 520 });
    });
  } finally { me.rot = 0; }
}
