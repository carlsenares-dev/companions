// The lines a person sees in a picture of a page: where one row of pixels differs from the row above it, the same way
// along a stretch, as at the top of a box, a picture or a thin line. The tops of letters are too short for one, and
// what goes up and down from pixel to pixel (a photo's noise) is none.

// How different two colors look (CIE L*a*b*, 1 is just visible side by side): #ddd on white is 12, #eee 6, #f5f5f5 3.5.
const SEEN = 5;
// A stretch this long, in pixels, is a line and not a letter.
const STRETCH = 24;

const linear = Array.from({ length: 256 }, (_, v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const root = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
function lab(r, g, b) {
  const [lr, lg, lb] = [linear[r], linear[g], linear[b]];
  const x = root((0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.9505), y = root(0.2126 * lr + 0.7152 * lg + 0.0722 * lb), z = root((0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

// `picture`: `{ width, height, data }` (RGBA). `at(x, y)`: whether a line runs between the rows y - 1 and y there.
export function linesIn({ width, height, data }) {
  const colors = new Map(), L = new Float32Array(width * height), A = new Float32Array(width * height), B = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4, key = data[o] << 16 | data[o + 1] << 8 | data[o + 2];
    let c = colors.get(key);
    if (!c) colors.set(key, c = lab(data[o], data[o + 1], data[o + 2]));
    [L[i], A[i], B[i]] = c;
  }
  const on = new Uint8Array(width * (height + 1)), runs = [];
  for (let y = 1; y < height; y++) {
    let from = 0, way = 0;
    const end = x => {
      if (way && x - from >= STRETCH) { on.fill(1, y * width + from, y * width + x); runs.push({ y, x1: from, x2: x }); }
    };
    for (let x = 0; x <= width; x++) {
      let now = 0;
      if (x < width) {
        const i = y * width + x, j = i - width, [dl, da, db] = [L[i] - L[j], A[i] - A[j], B[i] - B[j]];
        // (Which way it changes: lighter or darker, or in color alone.)
        if (dl * dl + da * da + db * db >= SEEN * SEEN) now = Math.abs(dl) >= 2 ? Math.sign(dl) : 2 + Math.sign(Math.abs(da) > Math.abs(db) ? da : db);
      }
      if (now !== way) { end(x); from = x; way = now; }
    }
  }
  return { width, height, runs, at: (x, y) => x >= 0 && x < width && y >= 0 && y <= height && on[y * width + x] === 1 };
}

// How much of a stretch at y has a line within `near` pixels above or below: 0 to 1.
export function seenAlong(lines, x1, x2, y, near = 2) {
  let seen = 0;
  for (let x = x1; x < x2; x++) for (let k = -near; k <= near; k++) if (lines.at(x, y + k)) { seen++; break; }
  return x2 > x1 ? seen / (x2 - x1) : 0;
}

// Every line at least `long` pixels long, with `room` pixels up to the next one above it and to the top of the picture.
// Lines closer than `apart` to each other (the two sides of a thin one) count once, the upper one.
export function longLines(lines, { long, room, apart = 6 }) {
  const all = lines.runs.filter(r => r.x2 - r.x1 >= long).sort((p, q) => p.y - q.y || p.x1 - q.x1), out = [];
  const over = (p, q) => Math.min(p.x2, q.x2) - Math.max(p.x1, q.x1);
  for (const r of all) {
    const twin = out.find(q => r.y - q.y < apart && over(q, r) > Math.min(q.x2 - q.x1, r.x2 - r.x1) / 2);
    if (twin) { if (r.y - twin.y <= 1) { twin.x1 = Math.min(twin.x1, r.x1); twin.x2 = Math.max(twin.x2, r.x2); } } else out.push({ ...r });
  }
  return out.filter(r => r.y >= room && !out.some(q => q !== r && q.y < r.y && r.y - q.y < room && over(q, r) >= long / 2));
}
