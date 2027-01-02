// Canvases without a browser that really have pixels, for tests of what reads its own pictures (ui/portrait.js, ui/recolor.js):
// filled rectangles and other canvases, moved, turned and cut off by rectangles, each pixel as its middle is. No soft edges, no
// lines and no text.
//   import { openPage } from './pretend-page.mjs';           (first)
//   pixelCanvases();                                          from now on every canvas of that page has them
//   pixelCanvases({ plain: false })                           the same, but only one with `willReadFrequently` can be read
//                                                             (as in the WebKit of macOS 27 on GitHub's machines: engine/readback.js)
import { PaintedCanvas } from '../live-runtime.mjs';
import { rgba } from './seen-canvas.mjs';

const NONE = [1, 0, 0, 1, 0, 0];
class Pixels {
  constructor(canvas) { this.canvas = canvas; }
  reset(w, h) { Object.assign(this, { w, h, data: new Uint8ClampedArray(w * h * 4), fillStyle: '#000000', globalAlpha: 1, at: NONE, cut: null, path: null, kept: [] }); }
  save() { this.kept.push([this.at, this.cut, this.globalAlpha, this.fillStyle]); }
  restore() { if (this.kept.length) [this.at, this.cut, this.globalAlpha, this.fillStyle] = this.kept.pop(); }
  setTransform(...m) { this.at = m.length === 6 ? m : NONE; }
  transform(a, b, c, d, e, f) { const [A, B, C, D, E, F] = this.at; this.at = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  rotate(angle) { const cos = Math.cos(angle), sin = Math.sin(angle); this.transform(cos, sin, -sin, cos, 0, 0); }
  beginPath() { this.path = null; }
  rect(...box) { this.path = this.around(...box); }
  clip() { if (this.path) this.cut = this.cut ? this.path.map((v, i) => (i < 2 ? Math.max(v, this.cut[i]) : Math.min(v, this.cut[i]))) : this.path; }
  around(x, y, w, h) {
    const [a, b, c, d, e, f] = this.at, all = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([p, q]) => [a * p + c * q + e, b * p + d * q + f]);
    return [Math.min(...all.map(([p]) => p)), Math.min(...all.map(([, q]) => q)), Math.max(...all.map(([p]) => p)), Math.max(...all.map(([, q]) => q))];
  }
  // Every pixel whose middle is in this rectangle: color(x, y) gives it for a place in there.
  cover(x, y, w, h, color, put = (k, [r, g, b, a]) => this.mix(k, r, g, b, a * this.globalAlpha)) {
    const [a, b, c, d, e, f] = this.at, n = a * d - b * c;
    if (!n) return;
    let [l, t, r, u] = this.around(x, y, w, h);
    if (this.cut) [l, t, r, u] = [Math.max(l, this.cut[0]), Math.max(t, this.cut[1]), Math.min(r, this.cut[2]), Math.min(u, this.cut[3])];
    for (let row = Math.max(0, Math.floor(t)); row < Math.min(this.h, Math.ceil(u)); row++) for (let col = Math.max(0, Math.floor(l)); col < Math.min(this.w, Math.ceil(r)); col++) {
      const X = col + 0.5, Y = row + 0.5, p = (d * (X - e) - c * (Y - f)) / n - x, q = (a * (Y - f) - b * (X - e)) / n - y;
      if (X >= l && X < r && Y >= t && Y < u && p >= 0 && p < w && q >= 0 && q < h) put((row * this.w + col) * 4, color(p, q));
    }
  }
  mix(k, r, g, b, a) {
    const { data } = this, under = data[k + 3] / 255, all = a + under * (1 - a);
    if (!all) return;
    [r, g, b].forEach((v, i) => { data[k + i] = (v * a + data[k + i] * under * (1 - a)) / all; });
    data[k + 3] = all * 255;
  }
  clearRect(...box) { this.cover(...box, () => null, k => this.data.fill(0, k, k + 4)); }
  fillRect(...box) { const color = rgba(this.fillStyle); this.cover(...box, () => color); }
  drawImage(from, ...to) {
    const [sx, sy, sw, sh, x, y, w, h] = to.length > 4 ? to : [0, 0, from.width, from.height, to[0], to[1], to[2] ?? from.width, to[3] ?? from.height], { data, w: wide } = from.getContext('2d');
    this.cover(x, y, w, h, (p, q) => { const k = (Math.floor(sy + q * sh / h) * wide + Math.floor(sx + p * sw / w)) * 4; return [data[k], data[k + 1], data[k + 2], data[k + 3] / 255]; });
  }
  // Only the part of it from (left, top) on, if one is named, and only what is on the canvas.
  putImageData({ data, width, height }, x, y, left = 0, top = 0, w = width, h = height) {
    for (let r = Math.max(top, -y); r < Math.min(top + h, height, this.h - y); r++) for (let c = Math.max(left, -x); c < Math.min(left + w, width, this.w - x); c++) {
      const from = (r * width + c) * 4;
      this.data.set(data.subarray(from, from + 4), ((y + r) * this.w + x + c) * 4);
    }
  }
  createImageData(width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4) }; }
  getImageData(x, y, width, height) {
    if (!this.canBeRead) throw new DOMException('The object is in an invalid state.', 'InvalidStateError');
    const data = new Uint8ClampedArray(width * height * 4);
    for (let row = 0; row < height; row++) data.set(this.data.subarray(((y + row) * this.w + x) * 4, ((y + row) * this.w + x + width) * 4), row * width * 4);
    return { width, height, data };
  }
}
// (Some canvases of the engine are there before a test begins, like the one it draws the arms of a moving skin on: they get pixels, too.)
export function pixelCanvases({ plain = true } = {}) {
  const opened = (ctx, how) => { ctx.canBeRead ||= plain || !!how?.willReadFrequently; return ctx; };
  const made = new WeakMap(), pixelsOf = (canvas, w, h) => { if (!made.has(canvas)) { const ctx = new Pixels(canvas); ctx.reset(w, h); made.set(canvas, ctx); } return made.get(canvas); };
  const side = small => ({ configurable: true, get() { return this[small]; }, set(v) { this[small] = Math.trunc(v); pixelsOf(this, this.w, this.h).reset(this.w, this.h); } });
  Object.defineProperties(PaintedCanvas.prototype, { width: side('w'), height: side('h'), getContext: { configurable: true, value(_, how) { return opened(pixelsOf(this, this.w, this.h), how); } } });
  const create = document.createElement;
  document.createElement = tag => {
    const el = create(tag);
    if (tag !== 'canvas') return el;
    const ctx = new Pixels(el), size = { width: 300, height: 150 };
    for (const key of ['width', 'height']) Object.defineProperty(el, key, { get: () => size[key], set(v) { size[key] = Math.trunc(v); ctx.reset(size.width, size.height); } });
    ctx.reset(300, 150);
    el.getContext = (_, how) => opened(ctx, how);
    return el;
  };
}
