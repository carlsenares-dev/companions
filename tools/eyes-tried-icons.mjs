// Made-up icons, as in app-icon.test.mjs.
// A picture of `side` pixels, painted by a function that says each point's color ([red, green, blue] or with a fourth,
// its opacity; null is nothing), four samples a pixel so that edges are soft as a real icon's are. x and y run from 0 to 1.
function painted(side, colorAt) {
  const data = new Uint8ClampedArray(side * side * 4), steps = side >= 512 ? [0.5] : [0.25, 0.75];
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (const dy of steps) for (const dx of steps) { const c = colorAt((x + dx) / side, (y + dy) / side); if (!c) continue; const q = (c[3] ?? 255) / 255; r += c[0] * q; g += c[1] * q; b += c[2] * q; a += q; }
    const k = (y * side + x) * 4, n = steps.length ** 2;
    if (a > 0) { data[k] = r / a; data[k + 1] = g / a; data[k + 2] = b / a; data[k + 3] = (a / n) * 255; }
  }
  return { width: side, height: side, data };
}
// A tile as systems draw them: a square with round corners and a little room around it.
const inTile = (x, y, room = 0.08, round = 0.2) => { const u = Math.abs(x - 0.5), v = Math.abs(y - 0.5), half = 0.5 - room, in0 = half - round; return u <= half && v <= half && (u <= in0 || v <= in0 || Math.hypot(u - in0, v - in0) <= round); };
const onTile = (tile, sign) => (x, y) => (inTile(x, y) ? sign(x, y) ?? tile : null);
// How far a point is from a line between two others.
const fromLine = (x, y, [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
const strokes = (lines, wide, color) => (x, y) => (lines.some(([p, q]) => fromLine(x, y, p, q) <= wide / 2) ? color : null);
// Numbers that look like chance and are the same each time.
function chance(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; }; }

const WHITE = [255, 255, 255], PLUM = [150, 60, 170], BLUE = [30, 110, 240], GREEN = [40, 170, 90];
// A burst of seven rays.
const burst = (x, y) => { const u = x - 0.5, v = y - 0.5, far = Math.hypot(u, v), ray = Math.abs(Math.cos(Math.atan2(v, u) * 3.5)); return far < 0.12 + 0.24 * ray ** 3 ? PLUM : null; };
const ring = (x, y) => { const far = Math.hypot(x - 0.5, y - 0.5); return far < 0.3 && far > 0.17 ? WHITE : null; };
const thinRing = (far, wide) => (x, y) => (Math.abs(Math.hypot(x - 0.5, y - 0.5) - far) < wide / 2 ? WHITE : null);
const bar = (x, y) => (Math.abs(x - 0.5) < 0.11 && Math.abs(y - 0.5) < 0.25 ? WHITE : null);
const bottle = (x, y) => (Math.abs(y - 0.5) < 0.25 && Math.abs(x - 0.5) < (y < 0.4 ? 0.045 : 0.09) ? [210, 60, 60] : null);
const sun = (x, y) => (Math.hypot(x - 0.5, y - 0.75) < 0.34 ? WHITE : null);        // (the tile's edge cuts it)
const dial = (x, y) => { const far = Math.hypot(x - 0.5, y - 0.5); return Math.hypot(x - 0.7, y - 0.3) < 0.035 ? [220, 50, 40] : far < 0.12 ? [112, 112, 116] : far < 0.23 ? [214, 214, 218] : null; };
const lollipop = (x, y) => (Math.hypot(x - 0.5, y - 0.33) < 0.14 || (Math.abs(x - 0.5) < 0.045 && y > 0.4 && y < 0.72) ? WHITE : null), line = (x, y) => (Math.abs(y - 0.72) < 0.025 && Math.abs(x - 0.5) < 0.28 ? WHITE : null);
const letterT = strokes([[[0.3, 0.3], [0.7, 0.3]], [[0.5, 0.3], [0.5, 0.72]]], 0.13, WHITE);
// A rune of this test's own: a staff with a diamond on it and a bar across its foot, in lines a twentieth of the tile wide.
const rune = strokes([[[0.5, 0.2], [0.5, 0.8]], [[0.5, 0.22], [0.66, 0.38]], [[0.66, 0.38], [0.5, 0.54]], [[0.5, 0.54], [0.34, 0.38]], [[0.34, 0.38], [0.5, 0.22]], [[0.36, 0.7], [0.64, 0.7]]], 0.05, WHITE);
const photo = (() => {
  const next = chance(7), blobs = Array.from({ length: 9 }, () => ({ x: next(), y: next(), far: 0.1 + next() * 0.25, color: [next() * 255, next() * 255, next() * 255] }));
  return (x, y) => { const c = [120 + 100 * y, 150 + 60 * x, 200 - 120 * y]; for (const b of blobs) { const w = Math.max(0, 1 - Math.hypot(x - b.x, y - b.y) / b.far) ** 2; for (let k = 0; k < 3; k++) c[k] += (b.color[k] - c[k]) * w; } return inTile(x, y, 0) ? c : null; };
})();
const seeThrough = (picture, much) => ({ ...picture, data: picture.data.map((v, i) => (i % 4 === 3 ? v * much : v)) });
const strip = (width, height) => { const data = new Uint8ClampedArray(width * height * 4); for (let i = 0; i < width * height; i++) data.set([...(Math.floor(((i % width) / width) * 12) % 4 === 1 ? WHITE : BLUE), 255], i * 4); return { width, height, data }; };
const noise = side => { const next = chance(11), data = new Uint8ClampedArray(side * side * 4); for (let i = 0; i < data.length; i++) data[i] = next() * 256; return { width: side, height: side, data }; };

const RING = painted(256, onTile(BLUE, ring));
const ICONS = {
  burst: painted(256, (x, y) => burst(x, y)),                                     // a shape with nothing behind it
  'burst on a tile': painted(256, onTile([224, 236, 250], burst)),
  ring: RING,
  'half see-through': seeThrough(RING, 0.5),
  'a fine ring': painted(256, onTile(BLUE, thinRing(0.2, 0.01))),                 // (nothing of it is left in squares ...)
  'a finer ring': painted(256, onTile(BLUE, thinRing(0.32, 0.004))),              // (... and nothing in the picture it's looked at in)
  bar: painted(256, onTile(BLUE, bar)),                                           // (both so narrow that eyes have little room)
  bottle: painted(256, onTile([250, 250, 250], bottle)),
  'a sun at the edge': painted(256, onTile(BLUE, sun)),
  'a gray dial with a red lamp': painted(256, onTile([44, 44, 47], dial)),
  'a lollipop on a line': painted(256, onTile(GREEN, (x, y) => lollipop(x, y) ?? line(x, y))),
  letter: painted(256, onTile(GREEN, letterT)),
  rune: painted(256, onTile(BLUE, rune)),
  photo: painted(256, photo),
  'gray on gray': painted(256, onTile([226, 226, 228], strokes([[[0.3, 0.5], [0.7, 0.5]], [[0.5, 0.3], [0.5, 0.7]]], 0.16, [170, 170, 174]))),
  'white on white': painted(256, onTile([252, 252, 252], (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.22 ? [240, 240, 240] : null))),
  'one color': painted(64, () => [200, 40, 60]),
  noise: noise(96),
  small: painted(16, onTile(GREEN, ring)),
  'one pixel': { width: 1, height: 1, data: new Uint8ClampedArray([200, 40, 60, 255]) },
  large: painted(1024, onTile(PLUM, ring)),
  wide: (() => { const p = painted(128, onTile(BLUE, ring)); return { width: 128, height: 64, data: p.data.slice(0, 128 * 64 * 4) }; })(),
  'very wide': strip(2048, 32),
  'a wide line': strip(2048, 4),
  'very high': strip(32, 2048),
};
export { ICONS };
