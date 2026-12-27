// White horses, the sea god's last resort (fights.js calls ultra). He raises his trident and the sea
// comes up along the whole floor; he drives it into the ground, and the water runs off again to the
// far side of the screen, as it does before the great waves, and leaves a few fish behind. There it
// stands up, as high as the screen, its crest curling over, and in the wall of water something moves:
// eyes, heads, manes. He swings the trident down. The wave breaks loose, and out of it gallop horses of
// foam, half as high as the screen, their hooves of gold: the first one leaps and comes down on his foe,
// and around it the sea goes up to the top of the screen, in a crown of water with gold glinting in it. The
// wave runs on over everything to the other side; only around him it parts. Then the water runs off, and
// there's a rainbow in the spray.
//
// ultra(g, targets, strike): the horses' leader comes down on the first of the targets, the wave hits all
// others as it passes them. It needs block arms and a trident among its own items (weapons.js); the water
// and the horses take its outfit's sea (water.js), the bridles, manes and hooves its gold.
//
// All of it is worked out in squares of the sea, `u` screen pixels big, and always as if it went to the
// right: `a` squares along from the side it comes from, `z` up from the bottom of the screen. The water is
// kept in two little pictures, one dot a square, that go on the screen enlarged, each in one go: one behind
// the companions, one in front. A horse is made of a few pictures, drawn once, that turn at its joints.

import { clockNow } from '../clock.js';
import { env, density, wait, animate, lerp, clamp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { floorY } from '../world.js';
import { blit } from '../pixels.js';
import { hexToRgb, blendHex } from '../color.js';
import * as fx from '../particles.js';
import { weaponOf, holdAt, carryAngle, fist, gripAngle, along, itemPx, reachOf } from './weapons.js';
import { waterOf, ripple, drops, pool, splash } from './water.js';
import { letterColor } from './fire.js';
import { BANDS } from './rainbowarch.js';
import { slam } from './warleap.js';
import { before, flies, clash } from './godsclash.js';

const RAISED = 2.4, DOWN = 0.75, POINT = 1.2;      // the arm raised high, with the trident on the ground, and pointing at the foe (radians out from hanging)
const STANDS = 0.18;                               // where the wave stands before it breaks loose (of the screen's width)
const LIP = 20, HOLLOW = 9;                        // how far its crest hangs over, and how deep its face is hollowed under it

// ---------- the horses ----------
// The front half of one, all there is: W L A D N the sea from foam to the deep, G gold, E its eye.
const BODY = [
  '.....................W....W.............',
  '....................WL...WL.............',
  '....................WLA..WLA............',
  '....................WLA.WLLA............',
  '...................WWLLWWLLA............',
  '.................WWWGWWWWWWLL...........',
  '...............WWWWWGGGGGGGWLL..........',
  '.............WWWWWWLGWWWWWWWWLL.........',
  '............WWWWLLLLWGWWEEWWWWLL........',
  '...........WWWWLLLLLWGWWENWWWWWLL.......',
  '..........WWWWLLLLLLLWGWWWWWWWWGLL......',
  '.........WWWWLLLLLLALLWGLWWWWWGGWLL.....',
  '........WWWWLLLLLLAALLLGLLWWWWGWWWLL....',
  '.......WWWWLLLLLLLADLLLLGLLWWGGWWWWLL...',
  '......WWWWLLLLLLLLADALLLLGLLLGLWWWWNLL..',
  '.....WWWWLLLLLLLLLADALLLLLGLGGLLWWNNWLL.',
  '....WWWWLLLLLLLLLLADDALLLLLGGAALLLWWWLL.',
  '....WWWLLLLLLLLLLLLADDAAALLAAAALLLLLLLA.',
  '...WWWLLLLLLLLLLLLLAADDDAAAA..DDAALLLAA.',
  '..WWWWLLLLLLLLLLLLLLAADDD.....ADNNDDA...',
  '..WWWLLLLLLLLLLLLLLLLAAD......LAANNN....',
  '.WWWWLLLLLLLLLLLLLLLLLAA.......LLLA.....',
  '.WWWLLLLLLLLLLLLLLLLLLLAA.......AA......',
  '.WWWLLLLLLLLLLLLLLLLLLLLAA..............',
  'WWWWLLLLLLLLLLLLLLLLLLLLLAA.............',
  'WWWLLLLLLLLLLLLLLLLLWWWLLLAA............',
  'WWWLLLLLLLALLLLLLLLWWWWWLLLA............',
  'WWLLLLLLLAALLLLLLLWWWWLLLLLAA...........',
  'WWLLLLLLAALLLLLLLLWWWLLLLLLAA...........',
  'WLLLLLLLAALLLLLLLLWWLLLLLLLAA...........',
  'WLLLLLLAAALLLLLLLLLLLLLLLLLAA...........',
  'LLLLLLLAAALLLLLLLLLLLLLLLLAAD...........',
  'LLLLLLLLAAALLLLLLLLLLLLLLAAAD...........',
  'ALLLLLLLLAAALLLLLLLLLLLAAAAD............',
  '.AALLLLLLLAAAAALLLLAAAAAAADD............',
  '...AALLLLLLAAAAAAAAAAAAADDD.............',
  '.....AAAAALAAAAAAADDDDDDD...............',
  '.........AAAAAAADDDDDD..................',
];
const MID = [14, 28], EYE = [24, 8];               // what it turns around, and its eye (two squares wide and high)
const NEAR = [20, 31], FAR = [23, 30];             // its shoulders
const CREST = [[18, 5, 0.8], [15, 7, 0.62], [12, 10, 0.47], [9, 13, 0.32], [7, 17, 0.17], [5, 21, 0], [4, 25, -0.15]];   // where the locks of its mane grow, and how steep
const LOOM = 0.8;                                  // how far out of the wave they come while it stands
const HOOF = 16, STAND = 23, INSIDE = 36;          // from its middle to where its hooves come down: so far ahead, so far below; and so far behind the wave's face nothing of it shows
// A foreleg down to the knee, and from there to the hoof, both hanging; a lock of the mane, blown back; and
// the foam where the horse comes out of the wave.
const UPPER = ['.LLLLL.', 'LLLLLLA', 'WLLLLLA', 'WLLLLAA', 'WLLLLAA', 'WLLLLA.', '.LLLLA.', '.LLLLA.', '.LLLA..', '.LLLA..', '.LLLA..', '.LLLLA.', '.WLLLA.', '..LLA..'];
const LOWER = ['.LLL..', '.LLA..', '.LLA..', '.LLA..', '.LLA..', '.LLA..', '.LLLA.', '.WLLAA', 'WWLLLA', 'WWGYY.', '.GGGYY', '.GGGGY', 'gGGGGG'];
const LOCK = ['...WWWW...........', '.WWWWWWW....LLLL..', 'WWL..WWWLLLLWWWWL.', 'WL....WWYYYYGGWWWL', 'WW..W..LWWWWWYYGWW', '.WWWW...LLWWWWWWWW', '..WW......LWWWWWWW', '............WWWWWW', '..............LLL.'];
const FOAM = ['......WWWW........', '...WWWWWWWWW.WWW..', '..WWWWWWWWWWWWWWW.', '.WWWWWWWWWWWWWWWWW', '.WWWWWWWWLWWWWWWWW', 'WWWWWWWWLLWWWWWWWL', 'WWWWWWWLLWWWWWWWLL',
  'WWWLWWWWWWWWLWWWL.', '.WLLWWWWWWWLLWWLL.', '.LLWWWWLWWWLWWLL..', '..LLWWLLLWWWLLLA..', '...ALLLLLLLLLLA...', '.....AALLLLAA.....', '........AA........'];

// A drawing as a picture, `u` to a square, that goes where the canvas's own middle is with its square `mid` there.
function picture(rows, colors, mid, u) {
  const w = rows[0].length * u, h = rows.length * u, d = density(), canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * d); canvas.height = Math.ceil(h * d);
  const cx = canvas.getContext('2d');
  cx.setTransform(d, 0, 0, d, 0, 0);
  blit(rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, colors[ch]]]))), 0, 0, u, 0, null, null, cx);
  return ctx => ctx.drawImage(canvas, -mid[0] * u, -mid[1] * u, w, h);
}
// Everything a horse is drawn with; `deeper`: so many steps darker than foam (those further back).
function herdPictures(me, water, u) {
  const [Y, G, g] = ['Y', 'G', 'g'].map((k, i) => letterColor(me, k) || ['#FFF1A6', '#F4C02E', '#B5800F'][i]);
  const set = deeper => {
    const at = i => { const k = Math.min(4, i + deeper), n = Math.floor(k); return blendHex(water[n], water[Math.min(4, n + 1)], k - n); };
    const colors = { W: at(0), L: at(1), A: at(2), D: at(3), N: water[4], E: '#FFFFFF', Y, G, g };
    return { body: picture(BODY, colors, MID, u), lock: picture(LOCK, colors, [16, 5], u), upper: picture(UPPER, colors, [3, 2], u), lower: picture(LOWER, colors, [2.5, 0], u) };
  };
  const [front, back, last] = [0, 0.4, 0.9].map(set);
  return { leader: { ...front, far: back }, others: { ...back, far: last }, foam: picture(FOAM, { W: water[0], L: water[1], A: water[2] }, [9, 7], u) };
}

// ---------- the sea ----------
const dot = (hex, alpha) => { const [r, g, b] = hexToRgb(hex); return ((alpha << 24) | (b << 16) | (g << 8) | r) >>> 0; };
// How high the back of the wave is, v of the way back from its face (0) to its end (1).
const slope = v => (v >= 1 ? 0 : v < 0.08 ? 1 : Math.cos(((v - 0.08) / 0.92) * Math.PI / 2) ** 1.2);

// The sea, coming from the left (dir 1) or the right: a prop that is all there is to see of it. What the move
// changes as it goes: dark (0..1, how dark the sky), film (how high the water stands on the floor) and reach
// (how far along), front (where the wave's face is), high (0..1), curl (0..1), surf (0..1: the white water in
// front of everyone), calm (0..1: how wide it parts around him), fish, horses, crowns, bow (0..1: the rainbow). Without a wave a
// horse comes out of its `source` ({ a, z }).
function theSea(me, dir) {
  const { W, H } = env, u = Math.max(2, Math.round(Math.min(H / 90, W / 110))), cols = Math.ceil(W / u), rows = Math.ceil(H / u);
  const water = waterOf(me), herd = herdPictures(me, water, u), body = water.map((c, i) => dot(c, [242, 226, 206, 196, 192][i])), t0 = clockNow();
  const picturesOf = () => {
    const canvas = document.createElement('canvas');
    canvas.width = cols; canvas.height = rows;
    const ctx = canvas.getContext('2d'), image = ctx.getImageData(0, 0, cols, rows);
    return { canvas, ctx, image, dots: new Uint32Array(image.data.buffer) };
  };
  const back = picturesOf(), front = picturesOf(), bow = picturesOf(), ground = () => (H - floorY()) / u;
  const sea = { kind: 'sea', owner: me, alpha: 1, u, cols, rows, water, dark: 0, film: 0, reach: cols, front: -30, high: 0, curl: 0, surf: 0, calm: 0, fish: [], horses: [], crowns: [], bow: 0, shook: -Infinity, source: null };
  sea.along = x => (dir > 0 ? x : W - x) / u;
  sea.up = y => (H - y) / u;
  sea.at = (a, z) => ({ x: dir > 0 ? a * u : W - a * u, y: H - z * u });
  sea.ground = ground;
  sea.seen = () => [back, front];                    // (what there is of it behind the companions and in front of them: for a test)
  // Spray: n big drops from (a, z), thrown `out` along and `up` (squares a second).
  sea.spray = (a, z, n, out, up, spread = 4) => {
    for (let i = 0; i < n; i++) {
      const q = sea.at(a + rand(-spread, spread), z + rand(-spread, spread) / 2);
      fx.emit({ kind: 'square', ...q, vx: dir * u * (out + rand(-0.5, 0.5) * Math.max(12, Math.abs(out))), vy: -u * up * rand(0.4, 1), g: 60 * u, life: rand(420, 900), size: rand(0.5, 1.1) * u / env.S, color: water[pick([0, 0, 1, 1, 2])], shrink: true, fade: 1 });
    }
  };
  // One square of water, k from foam (0) to the deep (4). He stands dry: around him it parts, with an edge of foam.
  let dry = null;
  const put = (dots, a, z, k) => {
    if (a < 0 || a >= cols || z < 0 || z >= rows) return;
    const e = ((a + 0.5 - dry.a) / dry.w) ** 2 + ((z + 0.5 - dry.z) / dry.h) ** 2;
    if (e >= 1) dots[(rows - 1 - z) * cols + a] = body[e < 1.45 ? 0 : k < 0 ? 0 : k > 4 ? 4 : k];
  };
  const blob = (dots, a, z, r, look) => {
    const n = Math.ceil(r), A = Math.round(a), Z = Math.round(z);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (i * i + j * j <= r * r + 0.4) { const k = look(j / r, A + i, Z + j); if (k >= 0) put(dots, A + i, Z + j, k); }
  };
  const tall = () => sea.high * (rows - 4);
  // Where the wave's face is at height z: hollowed under the crest.
  const face = z => { const v = z / Math.max(1, tall()); return sea.front - (v > 0.1 && v < 0.8 ? HOLLOW * Math.sin((v - 0.1) / 0.7 * Math.PI) : 0); };

  function wave(dots, t) {
    const top = tall(), long = cols * 0.62, lip = LIP * sea.curl * Math.min(1, top / 40), round = 0.4 * (1 - sea.curl);   // (it comes up round)
    if (top < 1) return;
    // (n: a column's place on the wave, so what it shows moves along with it.)
    for (let a = Math.max(0, Math.floor(sea.front - long)), end = Math.min(cols - 1, sea.front + Math.max(lip, 10)); a <= end; a++) {
      const n = Math.floor(sea.front) - a, d = sea.front - a, wob = Math.sin(n * 0.7 + t * 2.3) * 1.3 + hash(n, 1, 3) * 1.4;
      const fill = (from, to, look) => { for (let z = Math.max(0, Math.round(from)); z < to; z++) put(dots, a, z, look(z, to - z, z - from)); };
      const water = (z, under) => {
        if (under < 1.8 + wob) return 0;
        const v = z / top + 0.025 * Math.sin(n * 0.13 + t * 1.6), k = under < 4 + wob || v > 0.82 ? 1 : v > 0.5 ? 2 : v > 0.17 ? 3 : 4;
        if (Math.sin(under * 0.46 + 0.9 * Math.sin(n * 0.11 - t * 1.4) - t * 3) > 0.8) return k - 1;   // stripes that sweep up its back to the crest
        return v > 0.4 && Math.sin(n * 0.9 + z * 0.5 + t) * Math.sin(n * 0.35 - z * 0.8 - t * 0.7) > 0.86 ? k - 2 : k;   // foam on it
      };
      if (d >= 0) {
        const crest = top * slope(d / long) * (1 - round * Math.max(0, 1 - d / 18) ** 2) + (d > 10 ? 0.9 * Math.sin(n * 0.35 + t * 3) : 0), k = d / HOLLOW;
        if (k >= 1 || top < 24) { fill(0, crest, water); continue; }
        const open = 0.7 * Math.asin(k) / Math.PI;                                            // the hollow: under it and over it
        fill(0, top * (0.1 + open), (z, under) => (under < 1.5 ? 1 : water(z, under + 6)));
        fill(top * (0.8 - open), crest, (z, under, over) => (over < 3 ? 4 : water(z, under)));
        continue;
      }
      // Ahead of its face: its crest hanging over, with claws of foam, and its foot.
      const x = -d, q = x / Math.max(1, lip);
      if (q < 1) {
        const claw = q > 0.4 ? 1 + 6 * q * Math.max(0, Math.sin(n * 1.25)) : 0, under = top * (0.8 - 0.12 * q * q) - claw;
        const edge = top * (1 - round) * (1 - 0.2 * q * q - 0.11 * q ** 8);
        if (edge - under > 3) fill(under, edge, (z, below, over) => (over < claw + 1 ? (q > 0.4 ? 0 : 4) : q > 0.8 ? (hash(n, z, 2) < 0.6 ? 0 : 1) : water(z, below)));
      }
      if (x < 10) fill(0, top * 0.1 * (1 - x / 10) ** 2, (z, below) => (below < 2 ? 0 : 1));
    }
  }
  // The water on the floor, running along it as it comes and goes.
  function film(dots, t) {
    const g0 = ground();
    if (sea.film <= -g0) return;
    for (let a = 0, end = Math.min(cols, sea.reach); a < end; a++) {
      const edge = sea.reach < cols && end - a < 6 ? end - a : 6, top = g0 + sea.film * Math.min(1, edge / 6 + 0.3) + 0.6 * Math.sin(a * 0.5 + t * 4);
      for (let z = 0; z < top; z++) put(dots, a, z, top - z < 1.2 || edge < 3 ? 0 : Math.sin(a * 0.16 + 2.4 * Math.sin(z * 1.9) + t * 5) > 0.8 ? 1 : 2);
    }
  }
  // The water a horse trails, narrow in the wave and as wide as the horse where it begins, foam running along it.
  function trail(dots, h, t) {
    if (h.out < 0.35) return;
    const { source } = sea, to = h.a - 12 * (h.size ?? 1), from = source ? Math.min(to, source.a) : Math.min(to - 20, face(h.z) - 6), low = source ? source.z : Math.min(h.z, tall() * 0.8), n = Math.ceil((to - from) / 3);
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      blob(dots, lerp(from, to, k), lerp(low, h.z + 1, easeInOut(k)) + 3 * Math.sin(Math.PI * k), lerp(3, 9.5, k ** 0.6) * (h.size ?? 1), (y, a, z) => {
        const m = Math.sin((z - h.z) * 0.8 + 1.4 * Math.sin(a * 0.16 - t * 7));
        return y > 0.8 || m > 0.55 ? 0 : m > -0.5 ? 1 : 2;
      });
    }
  }
  // The white water in front of everyone, about the horses' legs.
  function surf(dots, t) {
    const from = sea.front + 9;
    if (sea.surf <= 0.02) return;
    for (let a = Math.max(0, Math.floor(from - 56)); a < Math.min(cols, from); a++) {
      const n = Math.floor(from) - a, d = from - a, high = sea.surf * 25 * (d < 6 ? Math.sin((d / 6) * Math.PI / 2) : Math.cos(((d - 6) / 50) * Math.PI / 2)) * (0.84 + 0.16 * Math.sin(n * 0.6 + t * 9) * Math.sin(n * 0.23 - t * 4));
      for (let z = 0; z < high; z++) {
        const m = Math.sin((high - z) * 0.62 + 1.7 * Math.sin(n * 0.21 - t * 5) + 0.7 * Math.sin(n * 0.55 + z * 0.3 + t * 8));   // it rolls over in layers
        put(dots, a, z, high - z < 2 || m > 0.55 ? 0 : m > -0.45 ? 1 : 2);
      }
    }
  }
  // The sea going up where the wave hits: a crown of water, `wide` each way, with pointed tongues that lean outward and
  // sink back again. Its far side is behind the horse and dark, so the horse stands out; the near tongues go up left and
  // right of the one it hits, who stays to be seen in the middle (`behind`: those on the horse's side go up behind it too). Off each tip fly drops.
  function crown(dots, p, now, near) {
    const t = (now - p.t0) / p.ms, rise = Math.sin(Math.PI * Math.min(1, t * 1.04) ** 0.62), open = p.wide * (0.55 + 0.45 * easeOut(Math.min(1, t * 2.4))), Z = Math.round(p.z);
    const streak = (c, z) => Math.sin(c * 0.62 + 0.9 * Math.sin(z * 0.14 - t * 15));
    if (!near) for (let c = -Math.round(open * 0.75); c <= open * 0.75; c++) {
      const top = p.high * rise * (0.5 - 0.25 * (c / open) ** 2 + 0.05 * Math.sin(c * 0.42) + 0.03 * Math.sin(c * 1.1));
      for (let z = 0; z < top; z++) put(dots, Math.round(p.a) + c, Z + z, top - z < 2 ? 1 : streak(c, z) > 0.8 ? 2 : 3);
    }
    for (const j of p.jets) if (near === (Math.abs(j.k) > 0.45 && !(p.behind && j.k < 0))) {
      const side = Math.abs(j.k) > 0.45 ? Math.sign(j.k) * 0.34 + j.k * 0.36 : j.k, up = j.up * rise;
      const leans = z => p.a + open * (side + j.k * 0.62 * (z / Math.max(1, j.up)) ** 1.9);
      for (let z = 0; z < up; z++) {
        const k = z / up, half = j.r * (1 - k) ** 0.5, mid = leans(z);
        for (let c = -Math.round(half); c <= half; c++) put(dots, Math.round(mid) + c, Z + z, k > 0.86 || Math.abs(c) > half - 1.4 ? 0 : streak(c + j.k * 9, z) > 0.45 - 0.5 * k ? 1 : k < 0.45 ? 2 : 1);
      }
      const q = Math.min(1, t * 0.98);
      for (const [size, far] of [[0.32, 1], [0.22, 1.5], [0.14, 2.1]]) {
        const off = j.up * (4.2 + 0.5 * far) * q * (1 - q);
        if (off > up) blob(dots, leans(j.up) + j.k * 11 * far * q, p.z + off + 3, j.r * size, () => 0);
      }
    }
  }

  // One horse: its middle at (a, z), turned by `pitch`, galloping at `phase`; its forelegs raised to strike
  // (rears, 0..1), then down on what it strikes (lands), or out at it when that is high above (kick).
  function horse(ctx, h, now) {
    const { others, leader, foam } = herd, it = h.leads ? leader : others;
    const at = ([c, r]) => ctx.translate((c - MID[0]) * u, (r - MID[1]) * u);
    const leg = (shoulder, phase, set) => {
      const swing = lerp(lerp(0.45 + 0.8 * Math.sin(phase), 1.6 + 0.12 * Math.sin(phase * 3), h.rears), lerp(0.5, 1.45, h.kick), h.lands), knee = lerp(lerp(0.15 + 1.25 * Math.max(0, Math.cos(phase)), 1.7, h.rears), lerp(0.05, 0.25, h.kick), h.lands);
      ctx.save(); at(shoulder); ctx.rotate(-swing); set.upper(ctx); ctx.translate(0, 10 * u); ctx.rotate(knee); set.lower(ctx); ctx.restore();
    };
    const whole = () => {
      ctx.save(); ctx.translate(h.a * u, H - h.z * u); ctx.rotate(h.pitch);
      if (h.size) ctx.scale(h.size, h.size);
      leg(FAR, h.phase + 2.3, it.far);
      it.body(ctx);
      CREST.forEach(([c, r, steep], i) => { ctx.save(); at([c, r]); ctx.rotate(steep + 0.17 * Math.sin(now / 120 - i * 0.9 + h.phase * 0.5)); it.lock(ctx); ctx.restore(); });
      leg(NEAR, h.phase, it); ctx.restore();
    };
    // Inside the wave it's a shape in the water with eyes; as it comes out, more and more of it is there.
    const inside = 1 - clamp(h.out / 0.7, 0, 1), line = (face(h.z) - 50 * (1 - inside)) * u, top = H - (tall() - 3) * u, a = ctx.globalAlpha;
    const side = (from, to, y, alpha, draw) => { ctx.save(); ctx.beginPath(); ctx.rect(from, y, to - from, 3 * H); ctx.clip(); ctx.globalAlpha = a * alpha; draw(); ctx.restore(); };
    if (inside) {
      side(-W, line, top, 0.3 * sea.high * inside, whole);
      side(-W, line, top, 0.95 * sea.high, () => { ctx.translate(h.a * u, H - h.z * u); ctx.rotate(h.pitch); at(EYE); ctx.fillStyle = water[0]; ctx.fillRect(0, 0, 2 * u, 2 * u); });
      side(line, 3 * W, -H, 1, whole);
    } else whole();
    if (h.out > 0.35 && !sea.source) for (const [back, up, k] of [[17, 8, 0], [14, -8, 2.2]]) {
      ctx.save(); ctx.translate((h.a - back + Math.sin(now / 90 + k)) * u, H - (h.z + up) * u + Math.cos(now / 110 + k) * u); foam(ctx); ctx.restore();
    }
  }

  // On the screen, going the way it goes, and shaken for a moment where it hit something.
  const show = draw => {
    const { ctx } = env, shake = Math.max(0, 1 - (clockNow() - sea.shook) / 380);
    ctx.save();
    if (dir < 0) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    if (shake) ctx.translate(0, Math.round(Math.sin(clockNow() / 17) * 1.6 * shake) * u);
    draw(ctx);
    ctx.restore();
  };
  const enlarged = (ctx, it) => { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(it.canvas, 0, H - rows * u, cols * u, rows * u); ctx.restore(); };
  let last = t0;
  sea.draw = now => {
    const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000), high = (me.shape.bh + me.shape.leg) * me.s;
    last = now;
    dry = { a: sea.along(me.x), z: sea.up(me.y - high * 0.6), w: Math.max(0.01, sea.calm * Math.max(6, (me.shape.bw / 2 + 7) * me.s / u)), h: Math.max(0.01, sea.calm * Math.max(8, (high / 2 + 9 * me.s) / u)) };
    sea.crowns = sea.crowns.filter(p => now - p.t0 < p.ms);
    back.dots.fill(0);
    film(back.dots, t); wave(back.dots, t);
    for (const h of sea.horses) { h.phase += dt * h.pace; trail(back.dots, h, t); }
    for (const p of sea.crowns) crown(back.dots, p, now, false);
    back.ctx.putImageData(back.image, 0, 0);
    const { ctx } = env, a = ctx.globalAlpha;
    if (sea.dark > 0) { ctx.globalAlpha = a * 0.24 * sea.dark; ctx.fillStyle = water[4]; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = a; }
    show(c => {
      if (sea.bow > 0.01) { c.globalAlpha = a * 0.5 * sea.bow; enlarged(c, bow); c.globalAlpha = a; }
      enlarged(c, back);
      for (const f of sea.fish) if (f.a > sea.reach + 2 && f.a > sea.front + 9) flop(c, f, now);
      for (const h of sea.horses) horse(c, h, now);
    });
    // Spray blown off its crest.
    if (sea.high > 0.3 && sea.front < cols + 10) sea.spray(sea.front + LIP * sea.curl * 0.8, tall() * 0.86, Math.random() < 0.6 ? 1 : 0, 16, 8, 6);
  };
  sea.drawFront = now => {
    front.dots.fill(0);
    if (sea.surf <= 0.02 && !sea.crowns.length) return;
    surf(front.dots, (now - t0) / 1000);
    for (const p of sea.crowns) crown(front.dots, p, now, true);
    front.ctx.putImageData(front.image, 0, 0);
    show(c => enlarged(c, front));
  };
  // A fish the water left behind, hopping about on the floor, now this side up and now that.
  function flop(ctx, f, now) {
    const s = me.s, beat = now / f.beat + f.a, t = beat % 1, turned = Math.floor(beat) % 2;
    FISH.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.') return;
      ctx.fillStyle = f.colors[ch];
      ctx.fillRect(Math.round(f.a * u) + (turned ? 6 - c : c) * s, Math.round(H - ground() * u) + ((turned ? 2 - r : r) - 3) * s - Math.round(5 * 4 * t * (1 - t)) * s, s, s);
    }));
  }
  // The rainbow, worked out once: an arch over the whole screen.
  const colors = BANDS.map(c => dot(c, 255)), mid = (cols - 1) / 2, low = Math.round(rows * 0.12), far = Math.round(Math.min(rows * 1.02, cols * 0.62)) + 0.4;
  for (let a = 0; a < cols; a++) for (let z = 0; z < rows; z++) { const k = Math.floor((far - Math.hypot(a - mid, z + low)) / 1.7); if (k >= 0 && k < 7) bow.dots[(rows - 1 - z) * cols + a] = colors[k]; }
  bow.ctx.putImageData(bow.image, 0, 0);
  props.add(sea);
  return sea;
}
const FISH = ['..aaa.t', 'aKbbbtt', '..aaa.t'];
const SCALES = [{ a: '#FF8A4C', b: '#FFD0A6', t: '#E0602A', K: '#18181D' }, { a: '#F4C02E', b: '#FFF1A6', t: '#B5800F', K: '#18181D' }, { a: '#8FB3D1', b: '#DCE8F3', t: '#6E94B5', K: '#18181D' }];

// A horse turns to foam where it is: for a moment it still has its shape, then it falls apart, thrown `out` along and `up` (squares a second).
const FALLS = 700;                                 // ms it takes until nothing is left of it, or of the wave
function foams(sea, h, { n = 40, out = 24, up = 26 } = {}) {
  const { owner: me, u, water } = sea, k = h.size ?? 1, t0 = clockNow(), bits = [], cells = [];
  for (let r = 0; r < BODY.length; r += 2) for (let c = 0; c < BODY[0].length; c += 2) {
    const ch = [BODY[r][c], BODY[r][c + 1], BODY[r + 1]?.[c], BODY[r + 1]?.[c + 1]].find(x => x && x !== '.');
    if (!ch) continue;
    const a = h.a + (c + 1 - MID[0]) * k, z = h.z + (MID[1] - r - 1) * k;
    cells.push([a, z]);
    bits.push({ a, z, color: water['WGE'.includes(ch) ? 0 : ch === 'L' ? (Math.random() < 0.6 ? 0 : 1) : 1], out: out * rand(0, 0.8), up: up * rand(-0.2, 0.8), from: rand(0, 0.45) });
  }
  for (let i = 0; i < n; i++) { const [a, z] = pick(cells); sea.spray(a, z, 1, out * rand(0.3, 1), up, 1); }
  const prop = { kind: 'foam', owner: me, alpha: 1, draw(now) {
    const t = (now - t0) / 1000, { ctx } = env;
    if (t >= FALLS / 1000) { props.delete(prop); return; }
    for (const b of bits) {
      const v = Math.max(0, t - 0.05 - b.from * 0.3), size = Math.round(2.3 * k * u * (1 - clamp((t * 1000 / FALLS - b.from) / (1 - b.from), 0, 1)));
      if (size < 1) continue;
      const q = sea.at(b.a + b.out * v, b.z + b.up * v - 75 * v * v);
      ctx.fillStyle = b.color; ctx.fillRect(Math.round(q.x - size / 2), Math.round(q.y - size / 2), size, size);
    }
  } };
  props.add(prop);
  return prop;
}
// The whole wave falls together where it stands: lumps of water, foam on each, down to the ground.
function falls(sea) {
  const { owner: me, u, water, cols, rows } = sea, top = sea.high * (rows - 4), long = cols * 0.62, t0 = clockNow(), lumps = [];
  for (let d = -LIP * 0.7; d < long; d += 5) for (let z = 3; z < top * slope(Math.max(0, d) / long); z += 7) {
    if (d < 4 && z < top * 0.75) continue;                                    // (under its crest there is nothing)
    const a = sea.front - d + rand(-1.5, 1.5), k = z / top;
    lumps.push({ a, z: z + rand(-2, 2), wide: Math.round(rand(5, 8)), high: Math.round(rand(5, 9)), k: k > 0.8 ? 1 : k > 0.45 ? 2 : 3, out: rand(-3, 12), up: rand(-14, 10), late: 0.12 * k });
  }
  const prop = { kind: 'falls', owner: me, alpha: 1, draw(now) {
    const t = (now - t0) / 1000, { ctx } = env, ground = sea.ground();
    if (t >= FALLS / 1000) { props.delete(prop); return; }
    for (const l of lumps) {
      const v = Math.max(0, t - l.late), z = l.z + l.up * v - 190 * v * v, left = 1 - 0.75 * (t * 1000 / FALLS) ** 1.5, wide = Math.round(l.wide * left), high = Math.round(l.high * left);
      if (z < ground || wide < 2 || high < 2) continue;
      const q = sea.at(l.a + l.out * v, z), x = Math.round(q.x / u) * u - Math.floor(wide / 2) * u, y = Math.round(q.y / u) * u - high * u;
      const box = (k, c, r, w, h) => { ctx.fillStyle = water[k]; ctx.fillRect(x + c * u, y + r * u, w * u, h * u); };
      box(l.k, 1, 0, wide - 2, high); box(l.k, 0, 1, wide, high - 2); box(0, 1, 0, wide - 2, 1); box(l.k - 1, 1, 1, Math.max(1, wide - 3), 1);
    }
  } };
  props.add(prop);
  return prop;
}
// What is left of the sea on the ground at (x, y): a puddle that runs out and dries up again.
const DRIES = 1900;
function puddle(me, x, y, water, wide) {
  const t0 = clockNow(), it = pool(me, x, y, water, { r: 0 }), { draw } = it;
  it.draw = now => { const t = (now - t0) / DRIES; if (t >= 1) { props.delete(it); return; } it.r = wide * easeOut(Math.min(1, t * 4)) * Math.sqrt(1 - t * t); draw(now); };
  return it;
}

// All of it. `hold`: the first one of these foes is another god, whose own big attack goes through this one before it lands (godsclash.js). The sea
// comes from behind him then.
async function whitehorses(g, targets, strike, hold = null) {
  const me = g.me, s = me.s, p = me.pose, weapon = weaponOf(me), a0 = carryAngle(me), reach = reachOf(itemPx(me, weapon));
  const foes = targets.filter(Boolean), foe = foes[0] ?? { x: env.W - me.x, y: me.y }, splashed = new Set();
  const way = Math.sign(foe.x - me.x) || me.face || 1, holds = (out, angle) => holdAt(me, out, angle);
  const sea = theSea(me, hold ? way : foe.x > env.W / 2 ? 1 : -1), { cols, rows, water, along: far } = sea;   // (from the side further away from the foe)
  // It hits one: the sea goes up there, over the first of them as high as the screen.
  let leader = null;
  const hit = (o, first) => {
    if (splashed.has(o)) return;
    splashed.add(o);
    const a = far(o.x), z = Math.max(0, sea.up(o.y)), high = first ? Math.max(rows - z + 3, rows * 0.55) : Math.min(rows - z, rows * 0.5), n = first ? 9 : 7;
    sea.crowns.push({ a, z, high, wide: first ? 44 : 16, behind: first && leader.kick > 0.5, ms: first ? 1100 : 850, t0: clockNow(),
      jets: Array.from({ length: n }, (_, i) => { const k = lerp(-1, 1, i / (n - 1)) + rand(-0.06, 0.06); return { k, up: high * (1.1 - 0.5 * Math.abs(k)) * rand(0.85, 1), r: first ? 8 : 3.4 }; }) });
    sea.spray(a, z + 4, first ? 46 : 12, 0, first ? 62 : 40, 6);
    if (first) sea.shook = clockNow();
    slam(me, o.x, o.y, first ? 1.9 : 1);
    ripple(me, o.x, o.y, water, first ? 44 : 18);
    if (foes.includes(o)) strike(o);
  };
  // Gold glinting in the water over him.
  const gold = letterColor(me, 'G') || '#F4C02E', glint = o => fx.star(o.x + rand(-40, 40) * sea.u, o.y - rand(0.1, 0.8) * env.H, 480, { color: gold, core: '#FFFFFF', unit: Math.max(1, Math.round(sea.u / 3)) });
  const passes = () => { for (const o of foes) if (o !== foe && far(o.x) < sea.front + 9) hit(o); };
  const place = h => { h.a = sea.front + (h.out < LOOM ? lerp(-INSIDE, h.looms, h.out / LOOM) : lerp(h.looms, h.ahead, (h.out - LOOM) / (1 - LOOM))); };
  setShape(me, 'side', 'side', way);
  try {
    await wait(160, g);
    // He raises his trident, and the sea comes up along the whole floor.
    Object.assign(p, { grip: weapon, eyes: 'up' });
    await animate(950, g, t => {
      const k = easeInOut(Math.min(1, t * 1.8));
      holds(lerp(0, RAISED, k), lerp(a0, 0.12, k));
      sea.film = 3.4 * easeOut(t); sea.dark = 0.4 * t;
      p.tail = 0.5 * t;
      if (Math.random() < 0.5) { const q = along(me, fist(me), gripAngle(me), reach); drops(me, q.x, q.y, water, { n: 1, speed: 12 }); }
      if (Math.random() < 0.4) sea.spray(rand(0, cols), sea.ground() + 3, 1, 0, 14, 1);
    });
    // Down into the ground with it...
    await animate(150, g, t => holds(lerp(RAISED, DOWN, t * t), lerp(0.12, 0, t)));
    pulse(me, 'sideSquash');
    const butt = fist(me);
    slam(me, butt.x, me.y, 1.3); ripple(me, butt.x, me.y, water, 26);
    p.eyes = 'center';
    await wait(120, g);
    // ...and the water runs off to the side it will come from, and leaves some fish behind.
    sea.fish = SCALES.concat(SCALES).map((colors, i) => ({ a: cols * (0.24 + 0.125 * i) + rand(-4, 4), beat: rand(330, 460), colors }));
    await animate(850, g, t => { sea.reach = cols * (1 - easeInOut(t)) + 0.01; sea.film = 3.4 + 2 * t; });
    // There it stands up, as high as the screen, and the horses come up in it, one after the other.
    sea.film = 0;
    sea.horses = [{ looms: 20, ahead: 9, z: rows * 0.54, at: 0.58 }, { looms: -14, ahead: -12, z: rows * 0.62, at: 0.66 }, { looms: 10, ahead: 21, z: 30, at: 0.5, leads: true }]
      .map(h => ({ ...h, z0: h.z, a: -60, out: 0, pitch: 0, phase: rand(0, 6), pace: 4, rears: 0, lands: 0, kick: 0 }));
    leader = sea.horses.find(h => h.leads);
    const stands = hold ? Math.min(cols * STANDS, far(foe.x) - HOOF - 34) : cols * STANDS;
    await animate(1900, g, t => {
      const k = easeInOut(Math.min(1, t * 1.6)), now = clockNow() / 1000;
      Object.assign(sea, { high: k, curl: easeInOut(clamp(t * 1.6 - 0.4, 0, 1)), front: lerp(-8, stands, easeOut(t)), dark: lerp(0.4, 1, t), calm: easeOut(t) });
      for (const h of sea.horses) { h.out = LOOM * easeOut(clamp((t - h.at) / 0.34, 0, 1)); h.pitch = 0.13 * Math.sin(now * 5 + h.z); h.z = h.z0 * Math.min(1, 0.4 + k); place(h); }
      holds(lerp(DOWN, RAISED, easeInOut(clamp(t * 1.6, 0, 1))), 0.12 * t + Math.sin(t * 60) * 0.03 * t);
      p.tail = lerp(0.5, 1, t);
      me.rot = -way * 0.05 * t;
      if (Math.random() < 0.5 * t) fx.emit({ kind: 'square', x: rand(0, env.W), y: floorY() - s, vy: -rand(6, 16) * s, g: 60 * s, life: 340, size: rand(0.4, 0.8), color: pick(water.slice(0, 3)), fade: 1 });   // the ground trembles
    });
    p.eyes = 'wide';
    const tip = along(me, fist(me), gripAngle(me), reach);
    fx.star(tip.x, tip.y, 420);
    await animate(260, g, () => { for (const h of sea.horses) h.pitch = 0.13 * Math.sin(clockNow() / 200 + h.z) - 0.08; });
    // Down it comes, at his foe, and the wave breaks loose: the leader leaps...
    const aim = clamp(Math.atan2((foe.x - me.x) * way, me.y - foe.y), 0.35, 2.4);
    await animate(120, g, t => { holds(lerp(RAISED, POINT, t * t), lerp(0.12, aim, t * t)); me.rot = way * lerp(-0.05, 0.07, t); });
    const gallop = pace => { for (const h of sea.horses) { h.pace = pace; h.pitch = 0.09 * Math.cos(h.phase); if (h !== leader) h.z = h.z0 + 1.6 * Math.sin(h.phase); } };
    const from = { front: sea.front, a: leader.a, z: leader.z, out: sea.horses.map(h => h.out) }, down = () => {
      // (At another god high above it is a little smaller, so that its hoof gets there.)
      const up = sea.up(foe.y), kick = clamp((up + STAND - rows + 22) / 18, 0, 1), size = hold ? lerp(1, 0.72, kick) : 1, top = rows - (hold ? lerp(22, 14, kick) : 22);
      return { a: far(foe.x) - lerp(HOOF, 27, kick) * size, z: Math.min(up + lerp(STAND, 5, kick) * size, top), kick, size };
    };
    const leap = clamp((down().a - from.a) / (cols * 0.75), 0.64, 1.1) * 1000;
    await animate(leap, g, t => {
      const k = t * (0.55 + 0.45 * t), to = down();
      sea.front = lerp(from.front, Math.max(from.front + 3, to.a - 26), k);
      sea.surf = Math.min(1, t * 2);
      sea.horses.forEach((h, i) => { h.pace = 12; h.out = lerp(from.out[i], 1, Math.min(1, t * 1.6)); h.pitch = 0.09 * Math.cos(h.phase); place(h); h.z = h.z0 + 1.6 * Math.sin(h.phase); });
      Object.assign(leader, { kick: to.kick, ...(hold && { size: lerp(1, to.size, k) }), a: lerp(from.a, to.a, k), z: Math.min(hold ? rows - 12 : rows - 20, lerp(from.z, to.z, t * t) + 17 * Math.sin(Math.PI * t)), rears: clamp(t * 3, 0, 1), lands: clamp((t - 0.76) / 0.22, 0, 1),
        pitch: t < 0.55 ? -0.4 * Math.sin((t / 0.55) * Math.PI / 2) : lerp(-0.4, lerp(0.3, -0.12, to.kick), (t - 0.55) / 0.45) });
      if (Math.random() < 0.8) sea.spray(leader.a - 8, leader.z - 10, 1, 20, 6, 6);
      passes();
    });
    // Another god's attack goes through it: the wave falls together, the horses are foam, and what is left is a puddle.
    if (hold) {
      const { a, z, kick, size } = leader, hoof = () => sea.at(leader.a + lerp(HOOF, 27, kick) * size, leader.z - lerp(STAND, 5, kick) * size);
      await hold.until(g, hoof, () => {
        hold.leaves(falls(sea));
        for (const h of sea.horses) hold.leaves(foams(sea, h));
        props.delete(sea);
        // (On what he stands on himself: beside the end of it there's nothing it could lie on.)
        const { x1 = -Infinity, x2 = Infinity } = me.anchor?.ledge.geom() ?? {}, wide = Math.min(26, (x2 - x1) / 2 / s);
        hold.leaves(puddle(me, clamp(lerp(me.x, foe.x, 0.62), x1 + wide * s, x2 - wide * s), me.y, water, wide));
      }, () => {
        gallop(9);
        Object.assign(leader, { a, z, rears: 0.55 + 0.2 * Math.sin(clockNow() / 90), lands: lerp(0.45, 0.88, kick) + 0.12 * Math.sin(clockNow() / 80), pitch: lerp(0.1, -0.12, kick) + 0.03 * Math.sin(clockNow() / 110) });
      });
      const t0 = clockNow();
      p.eyes = 'wide';
      await hold.struck(g, () => { const t = Math.min(1, (clockNow() - t0) / 220); me.rot = -way * 0.1 * t; holds(lerp(POINT, 0.4, t), lerp(aim, a0, t)); });
      return;
    }
    // ...and comes down on him. For a moment everything holds its breath.
    hit(foe, true);
    p.tail = 1.3;
    await animate(190, g, () => { if (Math.random() < 0.6) glint(foe); });
    // On runs the wave over everything, to the other side and off the screen.
    const lands = { front: sea.front, ahead: leader.a - sea.front, z: leader.z, pitch: leader.pitch }, off = cols + LIP + 14;
    await animate((off - lands.front) / (cols * 0.62) * 1000, g, t => {
      const k = clamp(t * 3, 0, 1);
      if (t < 0.4 && Math.random() < 0.4) glint(foe);
      sea.front = lerp(lands.front, off, t); sea.high = lerp(1, 0.82, t); sea.film = 8 * k; sea.reach = sea.front;
      sea.horses.forEach(h => { if (h === leader) Object.assign(h, { rears: 0, lands: 1 - k, ahead: lerp(lands.ahead, 14, k), pitch: lerp(lands.pitch, 0, k) + 0.09 * Math.cos(h.phase) * k, z: lerp(lands.z, sea.ground() + STAND, easeOut(k)) + 1.6 * Math.sin(h.phase) * k }); else { h.pitch = 0.09 * Math.cos(h.phase); h.z = h.z0 + 1.6 * Math.sin(h.phase); } place(h); });
      p.tail = 1.1 + 0.2 * Math.sin(clockNow() / 90);
      passes();
    });
    for (const o of foes) hit(o);                             // (whoever got out of its way in the meantime)
    // It sinks, the water runs off, and in the spray there's a rainbow.
    sea.horses = [];
    const high = sea.high, end = sea.front;
    await animate(620, g, t => { Object.assign(sea, { front: end + 30 * t, high: high * (1 - easeInOut(t)), surf: 1 - t, dark: 1 - t, reach: cols, bow: me.evil ? 0 : easeOut(t) }); me.rot = way * 0.07 * (1 - t); p.tail = lerp(1.1, 0.2, t); });
    p.eyes = 'closed';
    const lowest = -sea.ground() - 1;
    await animate(1100, g, t => {
      sea.film = lerp(8, lowest, easeInOut(Math.min(1, t * 1.25))); sea.calm = 1 - t; sea.bow = me.evil ? 0 : Math.min(1, (1 - t) * 2.2);
      holds(lerp(POINT, 0, easeInOut(t)), lerp(aim, a0, easeInOut(t)));
      if (Math.random() < 0.3) { const k = rand(0.15, 0.85) * Math.PI, r = Math.min(rows * 0.95, cols * 0.55), q = sea.at(cols / 2 + r * Math.cos(k), r * Math.sin(k) - rows * 0.12); fx.star(q.x, q.y, 500, { unit: Math.max(1, Math.round(sea.u / 2)) }); }
    });
  } finally {
    props.delete(sea);
    Object.assign(p, { grip: null, wrist: 0, armR: 'side', tail: 0, eyes: 'center' });
    me.rot = 0;
  }
  setShape(me, 'normal', 'front');
  pulse(me, 'stretch');
  await wait(260, g);
}

// His own through another god's: the water runs up his trident, and out of it leaps the first of the horses, as large as in the wave.
async function sendsThrough(g, from, foe, hit) {
  const me = g.me, s = me.s, p = me.pose, weapon = weaponOf(me), a0 = carryAngle(me), reach = reachOf(itemPx(me, weapon)), dir = Math.sign(foe.x - me.x) || me.face || 1;
  const sea = theSea(me, dir), { water, u } = sea, tip = () => along(me, fist(me), gripAngle(me), reach);
  const horse = { a: 0, z: 0, out: 1, size: 0.2, pitch: -0.2, phase: 1, pace: 15, rears: 0.3, lands: 0, kick: 0, leads: true }, large = clamp(Math.abs(foe.x - me.x) / (46 * u), 0.5, 1);
  Object.assign(sea, { kind: 'horse', film: -Infinity, calm: 0 });
  setShape(me, 'side', 'side', dir);
  try {
    Object.assign(p, { grip: weapon, eyes: 'wide' });
    const ready = k => {
      holdAt(me, lerp(0, -0.9, k), lerp(a0, 1.25, k));
      me.rot = -dir * 0.14 * k; p.tail = 0.6 * k;
      const q = tip();
      drops(me, q.x, q.y, water, { n: 1, speed: 6 + 8 * k, life: 420 });
      if (Math.random() < 0.6) { const b = along(me, fist(me), gripAngle(me), rand(0, reach)); fx.emit({ kind: 'square', x: b.x, y: b.y, vx: rand(-3, 3) * s, vy: -rand(3, 10) * s, life: 300, size: rand(0.6, 1.1), color: pick(water.slice(0, 3)), shrink: true, fade: 1 }); }
    };
    await animate(420, g, t => ready(easeOut(t)));
    await from.comes(g, () => ready(1));
    await animate(100, g, t => { holdAt(me, lerp(-0.9, 1.35, t * t), lerp(1.25, Math.PI / 2, t)); me.rot = dir * lerp(-0.14, 0.14, t); });
    await flies(g, tip(), from, foe, ({ x, y, way, t }) => {
      sea.source ??= { a: sea.along(x), z: sea.up(y) };
      // (Its hooves are what goes ahead: they strike as it comes there, and stretch out in between.)
      const size = horse.size = large * lerp(0.2, 1, easeOut(Math.min(1, t))), lands = t < 1 ? t : t < 1.35 ? 1 - (t - 1) / 0.35 : clamp((t - 1.72) / 0.24, 0, 1);
      Object.assign(horse, { a: sea.along(x) - HOOF * size, z: sea.up(y) + STAND * size, lands, rears: 0.85, pitch: clamp(way[1] * 0.45, -0.35, 0.4) });
      sea.horses = [horse]; sea.head = { x, y };
      sea.spray(horse.a - 8, horse.z - 8, 1, 14, 6, 6);
    }, (at, way) => {
      hit(at, way);
      if (foe.jump < foe.s) splash(me, foe.x, foe.y, water, 3); else drops(me, at.x, at.y, water, { n: 26, speed: 44, up: 0.6 });
      slam(me, foe.x, foe.y, 1);
      from.leaves(foams(sea, horse, { out: 40 }));
      props.delete(sea);
    });
    await animate(420, g, t => { me.rot = dir * 0.14 * (1 - t); holdAt(me, lerp(1.35, 0, easeInOut(t)), lerp(Math.PI / 2, a0, easeInOut(t))); p.tail = 0.6 * (1 - t); });
  } finally {
    props.delete(sea);
    Object.assign(p, { grip: null, wrist: 0, armR: 'side', tail: 0, eyes: 'center' });
    me.rot = 0;
  }
}

export default {
  label: 'White horses',
  meets: { lands: 5480, clash },
  ultra: (g, targets, strike) => whitehorses(g, targets, strike),
  comes: (g, foe, hold) => whitehorses(g, [before(foe, g.me)], null, hold),
  through: sendsThrough,
};
