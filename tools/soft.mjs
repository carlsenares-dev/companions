// A canvas in plain Node that really paints: rectangles, paths and pictures under any transform, 4x4 samples at edges.
import { deflateSync } from 'node:zlib';
const cache = new Map();
function rgba(c) {
  if (typeof c !== 'string') return c?.stops?.[0] ? rgba(c.stops[Math.floor(c.stops.length / 2)]) : [0, 0, 0, 0];
  let v = cache.get(c); if (v) return v;
  let m;
  if (c[0] === '#') { const h = c.slice(1), l = h.length < 6 ? [...h].map(x => x + x) : h.match(/../g); v = [0, 1, 2].map(i => parseInt(l[i], 16)); v.push(l[3] ? parseInt(l[3], 16) / 255 : 1); }
  else if ((m = /^rgba?\(([^)]*)\)/.exec(c))) { const p = m[1].split(/[\s,/]+/).filter(Boolean); v = [+p[0], +p[1], +p[2], p[3] === undefined ? 1 : p[3].endsWith('%') ? parseFloat(p[3]) / 100 : +p[3]]; }
  else if ((m = /^hsla?\(([^)]*)\)/.exec(c))) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat), [h, s, l] = [((p[0] % 360) + 360) % 360, p[1] / 100, p[2] / 100], f = n => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; v = [f(0), f(8), f(4), p[3] ?? 1]; }
  else v = { white: [255, 255, 255, 1], black: [0, 0, 0, 1], transparent: [0, 0, 0, 0] }[c] ?? [255, 0, 255, 1];
  cache.set(c, v); return v;
}
class Ctx {
  constructor(canvas) { this.canvas = canvas; this.reset(); }
  reset() { this.m = [1, 0, 0, 1, 0, 0]; this.fillStyle = '#000'; this.strokeStyle = '#000'; this.globalAlpha = 1; this.lineWidth = 1; this.clipBox = null; this.stack = []; this.path = []; this.globalCompositeOperation = 'source-over'; this.imageSmoothingEnabled = false; }
  save() { this.stack.push([this.m, this.fillStyle, this.strokeStyle, this.globalAlpha, this.lineWidth, this.clipBox, this.globalCompositeOperation]); }
  restore() { const s = this.stack.pop(); if (s) [this.m, this.fillStyle, this.strokeStyle, this.globalAlpha, this.lineWidth, this.clipBox, this.globalCompositeOperation] = s; }
  mul(b) { const a = this.m; this.m = [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; }
  translate(x, y) { this.mul([1, 0, 0, 1, x, y]); } scale(x, y = x) { this.mul([x, 0, 0, y, 0, 0]); } rotate(r) { const c = Math.cos(r), s = Math.sin(r); this.mul([c, s, -s, c, 0, 0]); }
  transform(...b) { this.mul(b); } setTransform(a, ...r) { this.m = typeof a === 'object' ? [a.a, a.b, a.c, a.d, a.e, a.f] : [a, ...r]; } resetTransform() { this.m = [1, 0, 0, 1, 0, 0]; }
  getTransform() { const [a, b, c, d, e, f] = this.m; return { a, b, c, d, e, f }; }
  at(x, y) { const m = this.m; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  blend(px, py, [r, g, b, a], cover) {
    const c = this.clipBox; if (px < 0 || py < 0 || px >= this.canvas.w || py >= this.canvas.h || (c && (px < c[0] || py < c[1] || px >= c[2] || py >= c[3]))) return;
    const d = this.canvas.data, i = 4 * (py * this.canvas.w + px), s = a * cover * this.globalAlpha; if (s <= 0) return;
    if (this.globalCompositeOperation === 'destination-out') { d[i + 3] *= 1 - s; return; }
    const k = this.globalCompositeOperation === 'source-atop' ? d[i + 3] / 255 * s : s, da = d[i + 3] / 255, o = this.globalCompositeOperation === 'source-atop' ? da : k + da * (1 - k);
    if (o <= 0) return;
    d[i] = (r * k + d[i] * da * (1 - k)) / o; d[i + 1] = (g * k + d[i + 1] * da * (1 - k)) / o; d[i + 2] = (b * k + d[i + 2] * da * (1 - k)) / o; d[i + 3] = 255 * o;
  }
  poly(polys, color, sample = null) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of polys) for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const c = this.clipBox ?? [0, 0, this.canvas.w, this.canvas.h]; x0 = Math.max(Math.floor(x0), c[0], 0); y0 = Math.max(Math.floor(y0), c[1], 0); x1 = Math.min(Math.ceil(x1), c[2], this.canvas.w); y1 = Math.min(Math.ceil(y1), c[3], this.canvas.h);
    const N = 4;
    for (let y = y0; y < y1; y++) {
      const rows = [];
      for (let k = 0; k < N; k++) { const sy = y + (k + 0.5) / N, xs = []; for (const p of polys) for (let i = 0; i < p.length; i++) { const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length]; if ((ay <= sy) !== (by <= sy)) xs.push([ax + (sy - ay) * (bx - ax) / (by - ay), by > ay ? 1 : -1]); } xs.sort((a, b) => a[0] - b[0]); const spans = []; let w = 0; for (let i = 0; i < xs.length; i++) { if (w === 0) spans.push([xs[i][0], 0]); w += xs[i][1]; if (w === 0) spans.at(-1)[1] = xs[i][0]; } rows.push(spans); }
      for (let x = x0; x < x1; x++) { let cover = 0; for (const spans of rows) for (const [l, r] of spans) cover += Math.max(0, Math.min(r, x + 1) - Math.max(l, x)); cover /= N; if (cover > 0.002) { const col = sample ? sample(x + 0.5, y + 0.5) : color; if (col) this.blend(x, y, col, Math.min(1, cover)); } }
    }
  }
  corners(x, y, w, h) { return [this.at(x, y), this.at(x + w, y), this.at(x + w, y + h), this.at(x, y + h)]; }
  fillRect(x, y, w, h) { if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; } if (!(w > 0 && h > 0)) return; this.poly([this.corners(x, y, w, h)], rgba(this.fillStyle)); }
  clearRect(x, y, w, h) { const p = this.corners(x, y, w, h), l = Math.max(0, Math.floor(Math.min(p[0][0], p[2][0]))), r = Math.min(this.canvas.w, Math.ceil(Math.max(p[0][0], p[2][0]))), t = Math.max(0, Math.floor(Math.min(p[0][1], p[2][1]))), b = Math.min(this.canvas.h, Math.ceil(Math.max(p[0][1], p[2][1]))); for (let j = t; j < b; j++) this.canvas.data.fill(0, 4 * (j * this.canvas.w + l), 4 * (j * this.canvas.w + r)); }
  strokeRect(x, y, w, h) { const f = this.fillStyle, l = this.lineWidth; this.fillStyle = this.strokeStyle; this.fillRect(x - l / 2, y - l / 2, w + l, l); this.fillRect(x - l / 2, y + h - l / 2, w + l, l); this.fillRect(x - l / 2, y, l, h); this.fillRect(x + w - l / 2, y, l, h); this.fillStyle = f; }
  beginPath() { this.path = []; } closePath() {}
  moveTo(x, y) { this.path.push([this.at(x, y)]); this.last = [x, y]; } lineTo(x, y) { if (!this.path.length) this.path.push([]); this.path.at(-1).push(this.at(x, y)); this.last = [x, y]; }
  rect(x, y, w, h) { this.path.push(this.corners(x, y, w, h)); }
  ellipse(x, y, rx, ry, rot, a0, a1) { const p = this.path.length ? this.path.at(-1) : (this.path.push([]), this.path[0]); const n = 40; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, u = rx * Math.cos(a), v = ry * Math.sin(a); p.push(this.at(x + u * Math.cos(rot) - v * Math.sin(rot), y + u * Math.sin(rot) + v * Math.cos(rot))); } }
  arc(x, y, r, a0, a1) { this.ellipse(x, y, r, r, 0, a0, a1); }
  quadraticCurveTo(cx, cy, x, y) { const [ax, ay] = this.last ?? [cx, cy]; for (let i = 1; i <= 12; i++) { const t = i / 12, u = 1 - t; this.path.at(-1).push(this.at(u * u * ax + 2 * u * t * cx + t * t * x, u * u * ay + 2 * u * t * cy + t * t * y)); } this.last = [x, y]; }
  bezierCurveTo(a, b, c, d, x, y) { const [px, py] = this.last ?? [a, b]; for (let i = 1; i <= 16; i++) { const t = i / 16, u = 1 - t; this.path.at(-1).push(this.at(u ** 3 * px + 3 * u * u * t * a + 3 * u * t * t * c + t ** 3 * x, u ** 3 * py + 3 * u * u * t * b + 3 * u * t * t * d + t ** 3 * y)); } this.last = [x, y]; }
  fill() { if (this.path.length) this.poly(this.path.filter(p => p.length > 2), rgba(this.fillStyle)); } stroke() {}
  clip() { const p = this.path.flat(); if (!p.length) return; const b = [Math.round(Math.min(...p.map(q => q[0]))), Math.round(Math.min(...p.map(q => q[1]))), Math.round(Math.max(...p.map(q => q[0]))), Math.round(Math.max(...p.map(q => q[1])))], c = this.clipBox; this.clipBox = c ? [Math.max(b[0], c[0]), Math.max(b[1], c[1]), Math.min(b[2], c[2]), Math.min(b[3], c[3])] : b; }
  drawImage(img, ...r) {
    if (!(img.w > 0 && img.h > 0)) throw new Error('Drew an empty picture');
    let sx = 0, sy = 0, sw = img.w, sh = img.h, dx, dy, dw, dh; if (r.length === 2) [dx, dy, dw, dh] = [r[0], r[1], sw, sh]; else if (r.length === 4) [dx, dy, dw, dh] = r; else [sx, sy, sw, sh, dx, dy, dw, dh] = r;
    const [a, b, c, d, e, f] = this.m, det = a * d - b * c; if (!det || !dw || !dh) return;
    this.poly([this.corners(dx, dy, dw, dh)], null, (X, Y) => { const ux = (d * (X - e) - c * (Y - f)) / det, uy = (a * (Y - f) - b * (X - e)) / det, x = Math.min(img.w - 1, Math.max(0, Math.floor(sx + (ux - dx) / dw * sw))), y = Math.min(img.h - 1, Math.max(0, Math.floor(sy + (uy - dy) / dh * sh))), i = 4 * (y * img.w + x); return img.data[i + 3] ? [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3] / 255] : null; });
  }
  createLinearGradient() { return { stops: [], addColorStop(at, c) { this.stops.push(c); } }; } createRadialGradient() { return this.createLinearGradient(); }
  getImageData(x, y, w, h) { const out = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = 4 * ((y + j) * this.canvas.w + x + i); for (let q = 0; q < 4; q++) out[4 * (j * w + i) + q] = this.canvas.data[k + q]; } return { width: w, height: h, data: out }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  putImageData(im, x, y) { for (let j = 0; j < im.height; j++) for (let i = 0; i < im.width; i++) { const k = 4 * ((y + j) * this.canvas.w + x + i); for (let q = 0; q < 4; q++) this.canvas.data[k + q] = im.data[4 * (j * im.width + i) + q]; } }
  measureText(t) { return { width: t.length * 6 }; } fillText() {} setLineDash() {} isContextLost() { return false; }
}
export class Canvas {
  constructor() { this.w = 300; this.h = 150; this.style = {}; this.data = new Float32Array(this.w * this.h * 4); this.c = new Ctx(this); }
  size() { this.data = new Float32Array(this.w * this.h * 4); this.c.reset(); }
  set width(v) { this.w = Math.round(v); this.size(); } get width() { return this.w; } set height(v) { this.h = Math.round(v); this.size(); } get height() { return this.h; }
  getContext() { return this.c; } addEventListener() {} setAttribute() {}
}
export function png(cv, k = 1) {
  const W = cv.w * k, H = cv.h * k, raw = Buffer.alloc(H * (1 + 4 * W)), crcT = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 4 * (Math.floor(y / k) * cv.w + Math.floor(x / k)), o = y * (1 + 4 * W) + 1 + 4 * x; for (let q = 0; q < 4; q++) raw[o + q] = Math.max(0, Math.min(255, Math.round(cv.data[i + q]))); }
  const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]); let c = 0xFFFFFFFF; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0); b.copy(out, 4); out.writeUInt32BE((c ^ 0xFFFFFFFF) >>> 0, 8 + data.length); return out; };
  const h = Buffer.alloc(13); h.writeUInt32BE(W, 0); h.writeUInt32BE(H, 4); h[8] = 8; h[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
