// A hand of shadow, as large as one likes, for the lord of the dead's last resort (handfrombelow.js): black, a little lighter
// along its rim, and light in his fire's colors only in the cracks between its fingers. Not an ability itself.
//
// A hand is worked out in squares, `u` screen pixels big, from where its wrist is, which way it points and how far each of its fingers is
// closed, and kept in two little pictures, one dot a square, that go on the screen enlarged: one behind the companions and one in front. So it
// moves without ever being turned or stretched as a picture. A finger has three links that close toward whoever looks: seen from the front it
// gets shorter first, and then comes down over the palm.
//
//   const pictures = handPictures(fire, u)
//   pictures.begin()                       a new frame
//   pictures.hand({ x, y, ... })           a whole hand, its wrist there (screen pixels)
//   pictures.finger({ x, y, ... })         one finger alone, that stands in the ground there
//   pictures.done()                        and they can be shown: pictures.behind(), pictures.ahead()

import { env, density, lerp, hash } from '../core.js';
import { hexToRgb, blendHex } from '../color.js';

// Of the hand, in parts of its size (120 of them from the end of its arm to the tip of its longest finger): each finger from the little one on:
// how far beside the middle and up from the wrist it begins, how long and how thick it is, and which way it leans when they are spread.
const FINGERS = [
  { at: [-15, 31], long: 31, r: 4.3, lean: -0.24 },
  { at: [-5.4, 34], long: 41, r: 4.8, lean: -0.08 },
  { at: [4.6, 34.5], long: 44, r: 4.9, lean: 0.05 },
  { at: [14.6, 32], long: 39, r: 4.8, lean: 0.2 },
];
const LINKS = [0.42, 0.32, 0.26];                              // how long each link of a finger is, of the whole
const FIST = [1.5, 3.05, 4.1], HOOK = [0.1, 1.55, 2.95];        // how far each link is turned, closed: of a hand toward whoever looks, and of a finger alone to the side
const THICK = [1, 0.93, 0.9, 0.7];                             // and how thick it is at each joint and at its tip
const SHADE = ['#0A0812', '#120E1D', '#1C172B', '#2D2645', '#40375F'];
const PALM = 6, NAIL = 7;                                      // (what a square belongs to: 0 nothing, 1 to 5 a finger, the thumb last, 6 the palm and the arm, 7 a nail)

const dot = (hex, alpha = 255) => { const [r, g, b] = hexToRgb(hex); return ((alpha << 24) | (b << 16) | (g << 8) | r) >>> 0; };

export function handPictures(fire, u) {
  const cols = Math.ceil(env.W / u) + 1, rows = Math.ceil(env.H / u) + 1, size = cols * rows;
  const picture = () => {
    const canvas = document.createElement('canvas');
    canvas.width = cols; canvas.height = rows;
    const ctx = canvas.getContext('2d'), image = ctx.getImageData(0, 0, cols, rows);
    return { canvas, ctx, image, dots: new Uint32Array(image.data.buffer), used: false, visible: [] };
  };
  // Where something is on them, in boxes that don't lie over each other ([left, top, right, bottom], the last ones included), and where something was the last
  // time: only that much of them is wiped, made anew and put on the screen, for a picture as large as the screen costs a lot, however little is on it.
  let boxes = [];
  // What is left of a box beside another one.
  const beside = ([l, t, r, b], [L, T, R, B]) => (l > R || L > r || t > B || T > b ? [[l, t, r, b]]
    : [[l, t, r, T - 1], [l, B + 1, r, b], [l, Math.max(t, T), L - 1, Math.min(b, B)], [R + 1, Math.max(t, T), r, Math.min(b, B)]].filter(([x, y, X, Y]) => X >= x && Y >= y));
  const add = ({ l, t, r, b }) => { if (r >= l && b >= t) boxes.push(...boxes.reduce((parts, other) => parts.flatMap(part => beside(part, other)), [[l, t, r, b]])); };
  const back = picture(), front = picture(), part = new Uint8Array(size), near = new Float32Array(size), rim = new Float32Array(size);
  const glows = fire.map(color => dot(color)), haze = [150, 116, 86, 60, 38, 20].map(alpha => dot(fire[2], alpha));
  // (The nearer to the ground, the more of the light from down there is on it.)
  const shades = [0, 0.16, 0.34, 0.55].map(k => SHADE.map((color, i) => dot(blendHex(color, fire[3], k * (i > 2 ? 1 : 0.55)))));
  const nail = ['#7A6CA0', '#4C4270'].map(color => dot(color));
  let links = [], wide = 0;

  // A link from a to b ([column, row, how near]), ra thick at one end and rb at the other.
  const link = (id, a, b, ra, rb) => links.push({ id, a, b, ra, rb });
  // The links of one finger: from `base` on, toward `way` (0 is up), closed `k` of the way.
  function digit(id, base, way, long, r, k, turns) {
    let from = base;
    const d = [Math.sin(way), -Math.cos(way)];
    LINKS.forEach((part, i) => {
      const a = turns[i] * k, far = long * part * Math.cos(a), to = [from[0] + d[0] * far, from[1] + d[1] * far, from[2] + long * part * Math.sin(a)];
      const thick = (n, z) => r * THICK[n] * (1 + Math.max(0, z) / (long * 5));
      link(id, from, to, thick(i, from[2]), thick(i + 1, to[2]));
      from = to;
    });
  }
  // Which square belongs to what: the nearest link to whoever looks.
  function spread(low) {
    let [l, r, t, b] = [cols, -1, rows, -1];
    for (const { a, b: e, ra, rb } of links) {
      const m = Math.max(ra, rb) + 1;
      l = Math.min(l, a[0] - m, e[0] - m); r = Math.max(r, a[0] + m, e[0] + m); t = Math.min(t, a[1] - m, e[1] - m); b = Math.max(b, a[1] + m, e[1] + m);
    }
    const box = { l: Math.max(0, Math.floor(l) - wide), r: Math.min(cols - 1, Math.ceil(r) + wide), t: Math.max(0, Math.floor(t) - wide), b: Math.min(rows - 1, Math.ceil(b), low) };
    for (let y = box.t; y <= box.b; y++) part.fill(0, y * cols + box.l, y * cols + box.r + 1);
    for (const { id, a, b: e, ra, rb } of links) {
      const m = Math.max(ra, rb) + 1, dx = e[0] - a[0], dy = e[1] - a[1], long = dx * dx + dy * dy;
      for (let y = Math.max(box.t, Math.floor(Math.min(a[1], e[1]) - m)); y <= Math.min(box.b, Math.max(a[1], e[1]) + m); y++) {
        for (let x = Math.max(box.l, Math.floor(Math.min(a[0], e[0]) - m)); x <= Math.min(box.r, Math.max(a[0], e[0]) + m); x++) {
          const px = x + 0.5 - a[0], py = y + 0.5 - a[1], k = long < 0.01 ? 1 : Math.max(0, Math.min(1, (px * dx + py * dy) / long)), r = ra + (rb - ra) * k;
          const across = px - dx * k, along = py - dy * k, d2 = across * across + along * along;
          if (d2 > r * r) continue;
          const far = Math.sqrt(d2) / r;
          const z = a[2] + (e[2] - a[2]) * k + Math.sqrt(r * r - d2) + (id === PALM ? -4 : 0), i = y * cols + x;
          // (Where two links of one finger meet, it's one rounding, no rim between them.)
          if (part[i] === id) { rim[i] = Math.min(rim[i], far); near[i] = Math.max(near[i], z); } else if (!part[i] || z > near[i]) { part[i] = id; near[i] = z; rim[i] = far; }
        }
      }
    }
    return box;
  }
  // The colors: dark, its rim a little lighter, and where two fingers meet, or one lies over the palm, the light behind them. `ahead`: its fingers are in front
  // of the companions. `lit`: how bright the light is (0 to 1), `low`: the row of the ground.
  function colors(box, { ahead, lit, low, k }, now) {
    const beat = Math.floor(now / 90), open = Math.round(9 * k);
    for (let y = box.t; y <= box.b; y++) {
      const high = (low - y) / k, shade = shades[high < 5 ? 3 : high < 12 ? 2 : high < 22 ? 1 : 0];
      let last = -1;                                           // (the last square of a finger in this row)
      for (let x = box.l; x <= box.r; x++) {
        const i = y * cols + x, id = part[i];
        if (!id) continue;
        const on = ahead && id !== PALM ? front : back, to = on.dots;
        on.used = true;
        let glow = 9;
        if (lit > 0 && id < PALM) {
          for (let n = 1; n <= wide && glow === 9; n++) for (let side = 0; side < 4; side++) {
            const j = i + (side < 2 ? n : n * cols) * (side % 2 ? 1 : -1);
            const other = part[j];
            if (other && other !== id && other !== NAIL && near[j] < near[i] + 2 && (other !== PALM || near[i] - near[j] > 5 * k)) { glow = n + (other === PALM ? 1 : 0); break; }
          }
        }
        if (id === NAIL) to[i] = nail[rim[i] > 0.6 ? 1 : 0];
        else if (glow < 5) to[i] = glows[Math.min(4, Math.round(glow + (1 - lit) * 3 + (hash(x, y, beat) < 0.25 ? 1 : 0)))];
        else to[i] = shade[rim[i] > 0.86 ? 4 : rim[i] > 0.68 ? 3 : rim[i] > 0.4 ? 2 : hash(x >> 1, y >> 1, 5) < 0.12 ? 0 : 1];
        // Between two spread fingers there's a haze of the same light.
        if (lit > 0 && id !== PALM && last >= 0 && x - last > 1 && x - last <= open && part[y * cols + last] !== id) {
          const n = Math.min(5, Math.floor(6 * (x - last) / (open + 1)) + (lit < 0.6 ? 1 : 0));
          for (let c = last + 1; c < x; c++) to[y * cols + c] = haze[n];
          for (const c of [last, x]) to[y * cols + c] = glows[Math.min(4, 2 + (n > 1 ? 1 : 0) + (n > 3 ? 1 : 0))];
        }
        last = id === PALM ? -1 : x;
      }
    }
  }
  // When the fingers curl in front of the companions, only the palm is left
  // behind them. Trim the two pictures separately, a few rows at a time.
  function trim({ dots, visible }, [l, t, r, b]) {
    for (let start = t; start <= b; start += 24) {
      const end = Math.min(start + 23, b);
      let left = r + 1, right = l - 1, top = end + 1, bottom;
      for (let y = start; y <= end; y++) {
        const row = y * cols;
        let x = l;
        while (x <= r && !dots[row + x]) x++;
        if (x > r) continue;
        left = Math.min(left, x);
        x = r;
        while (!dots[row + x]) x--;
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = y;
      }
      if (left <= right) visible.push([left, top, right, bottom]);
    }
  }
  const show = ({ canvas, visible }) => {
    if (!visible.length) return;
    const { ctx } = env;
    ctx.save(); ctx.imageSmoothingEnabled = false;
    // (Their edges on whole pixels of the screen, or a line would show where two of them meet.)
    const dpr = density(), on = v => Math.round(v * u * dpr) / dpr;
    for (const [l, t, r, b] of visible) { const x = on(l), y = on(t), w = on(r + 1) - x, h = on(b + 1) - y; ctx.drawImage(canvas, x / u, y / u, w / u, h / u, x, y, w, h); }
    ctx.restore();
  };
  const paint = (box, look, now) => { add(box); colors(box, look, now); };
  return {
    u, cols, rows,
    begin() {
      for (const p of [back, front]) {
        if (p.used) for (const [l, t, r, b] of boxes) for (let y = t; y <= b; y++) p.dots.fill(0, y * cols + l, y * cols + r + 1);
        p.used = false;
        p.visible.length = 0;
      }
      boxes = [];
    },
    // A hand: `k`, how many squares one part of its size is; `way`, where it points (0 is up); `side`, -1 with its thumb on the left; `closed`, of each finger and the
    // thumb (0 to 1), `drops`, how far each still is behind its place (parts), `wider`, how far they are spread; `arm`, how long its arm is, and `bend`, where
    // that comes from (0: straight up from below, otherwise it goes on the way the hand points), `thick`, its other end; `ground`, below which there's nothing of it to be
    // seen (screen pixels).
    hand({ x, y, k, way = 0, side = 1, closed, drops = [0, 0, 0, 0, 0], wider = 1, arm = 60, bend = way, thick = 13, ground = Infinity, ahead = false, lit = 1 }, now) {
      const W = [x / u, y / u], d = [Math.sin(way), -Math.cos(way)], n = [Math.cos(way) * side, Math.sin(way) * side];
      const at = (across, along, z = 0) => [W[0] + (n[0] * across + d[0] * along) * k, W[1] + (n[1] * across + d[1] * along) * k, z * k];
      links = []; wide = Math.max(1, Math.round(1.3 * k));
      const wrist = at(0, -6), elbow = [wrist[0] - Math.sin(bend) * (arm - 6) * k, wrist[1] + Math.cos(bend) * (arm - 6) * k, 0];
      link(PALM, elbow, wrist, thick * k, 9.5 * k);
      link(PALM, at(0, -6), at(0, 8), 9.5 * k, 13 * k);
      link(PALM, at(-9, 12), at(-10, 29), 9.5 * k, 8.5 * k);
      link(PALM, at(0, 10), at(0, 30), 11 * k, 9 * k);
      link(PALM, at(9, 12), at(10, 30), 9.5 * k, 8.5 * k);
      FINGERS.forEach(({ at: [across, along], long, r, lean }, i) => {
        digit(i + 1, at(across, along - drops[i]), way + side * lean * wider * (1 - 0.8 * closed[i]), long * k, r * k, closed[i], FIST);
      });
      // The thumb: out to its side, and closed across the others.
      const c = closed[4], a = way + side * lerp(0.62 + 0.25 * wider, 0.35, c), b = way + side * lerp(0.2 + 0.25 * wider, -1.45, c), from = at(12, 7 - drops[4], 26 * c);
      const mid = [from[0] + Math.sin(a) * 17 * k, from[1] - Math.cos(a) * 17 * k * lerp(1, 0.4, c), 34 * c * k], tip = [mid[0] + Math.sin(b) * lerp(16, 21, c) * k, mid[1] - Math.cos(b) * lerp(16, 21, c) * k, 36 * c * k];
      link(5, from, mid, 6.4 * k, 5.4 * k); link(5, mid, tip, 5.4 * k, 4.2 * k);
      const low = Math.min(rows - 1, Math.floor(ground / u) - 1);
      paint(spread(low), { ahead, lit, low, k }, now);
    },
    // One finger alone, `long` parts of it over the ground. It closes to its `side` (1: to the right), over whoever stands there.
    finger({ x, y, k, side = 1, long, r = 6.4, closed, ground = Infinity, ahead = false, lit = 1 }, now) {
      let from = [x / u, y / u, 0];
      links = []; wide = Math.max(1, Math.round(1.3 * k));
      LINKS.forEach((part, i) => {
        const a = side * (HOOK[i] * closed + 0.05), far = long * part * k, to = [from[0] + Math.sin(a) * far, from[1] - Math.cos(a) * far, 0], thick = n => r * k * THICK[n];
        link(1, from, to, thick(i), thick(i + 1));
        // (Its nail, on the far side of its last link.)
        if (i === 2) { const out = 0.62 * r * k, on = v => [lerp(from[0], to[0], v) - side * Math.cos(a) * out, lerp(from[1], to[1], v) - side * Math.sin(a) * out, r * k]; link(NAIL, on(0.6), on(1.12), 1.9 * k, 2.1 * k); }
        from = to;
      });
      const low = Math.min(rows - 1, Math.floor(ground / u) - 1);
      paint(spread(low), { ahead, lit, low, k }, now);
    },
    done() {
      // show() reads only these rectangles. Everything inside them, including empty
      // squares from the previous frame, is already up to date in the pixel buffer.
      for (const p of [back, front]) if (p.used) for (const box of boxes) {
        const n = p.visible.length;
        trim(p, box);
        if (p.visible.length === n) continue;
        const [l, t, r, b] = box;
        p.ctx.putImageData(p.image, 0, 0, l, t, r - l + 1, b - t + 1);
      }
    },
    behind() { show(back); },
    ahead() { show(front); },
    // (What there is of it, for a test.)
    seen: () => [back.dots, front.dots],
  };
}
