// A canvas without a browser that knows what is on top at a point: the color of whatever was painted there last, if nothing shows through it.
// So a test can ask what a person would see there. It knows nothing of the engine, only what that asks of a canvas: filled rectangles and
// outlines, cut out, turned, moved and made larger, and other canvases drawn onto it.
//   const canvas = new PointCanvas(), ctx = canvas.getContext('2d'); ... draw ...; ctx.colorAt(x, y)      '#rrggbb', or null: nothing is there
const START = [1, 0, 0, 1, 0, 0];
const times = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
const put = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];
const back = ([a, b, c, d, e, f], x, y) => { const n = a * d - b * c; return [(d * (x - e) - c * (y - f)) / n, (a * (y - f) - b * (x - e)) / n]; };
const isSolid = color => typeof color === 'string' && !/^#[\da-f]{8}$/i.test(color) && !/^(rgb|hsl)a\(/i.test(color) && color !== 'transparent';
// Whether a point is in an outline: how often a line from there crosses it.
function isIn(outlines, x, y, evenOdd) {
  let turns = 0;
  for (const points of outlines) for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length];
    if ((y1 > y) !== (y2 > y) && x < x1 + (y - y1) / (y2 - y1) * (x2 - x1)) turns += y2 > y1 ? 1 : -1;
  }
  return evenOdd ? Math.abs(turns) % 2 === 1 : turns !== 0;
}
const KEPT = ['globalAlpha', 'fillStyle', 'strokeStyle', 'globalCompositeOperation', 'lineWidth', 'imageSmoothingEnabled', 'filter', 'lineJoin', 'lineCap'];

class PointContext {
  constructor(canvas) { this.canvas = canvas; this.reset(); }
  reset() { this.all = []; this.m = START; this.cut = []; this.path = []; this.stack = []; Object.assign(this, { globalAlpha: 1, fillStyle: '#000000', strokeStyle: '#000000', globalCompositeOperation: 'source-over', lineWidth: 1 }); }
  save() { this.stack.push([this.m, this.cut, KEPT.map(k => this[k])]); }
  restore() { const was = this.stack.pop(); if (!was) return; [this.m, this.cut] = was; KEPT.forEach((k, i) => { this[k] = was[2][i]; }); }
  getTransform() { const [a, b, c, d, e, f] = this.m; return { a, b, c, d, e, f }; }
  setTransform(...m) { this.m = m.length === 6 ? m : START; }
  resetTransform() { this.m = START; }
  transform(...m) { this.m = times(this.m, m); }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  rotate(a) { this.transform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0); }
  beginPath() { this.path = []; }
  closePath() {}
  moveTo(x, y) { this.path.push([put(this.m, x, y)]); }
  lineTo(x, y) { if (this.path.length) this.path.at(-1).push(put(this.m, x, y)); else this.moveTo(x, y); }
  rect(x, y, w, h) { this.path.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([a, b]) => put(this.m, a, b))); }
  // (Rough is good enough for these.)
  ellipse(x, y, rx, ry, turned, from, to) { this.path.push(Array.from({ length: 24 }, (_, i) => { const a = from + (to - from) * i / 24; return put(this.m, x + rx * Math.cos(a), y + ry * Math.sin(a)); })); }
  arc(x, y, r, from, to) { this.ellipse(x, y, r, r, 0, from, to); }
  quadraticCurveTo(a, b, x, y) { this.lineTo(x, y); }
  bezierCurveTo(a, b, c, d, x, y) { this.lineTo(x, y); }
  clip(rule) { this.cut = [...this.cut, { outlines: this.path, evenOdd: rule === 'evenodd' }]; }
  // (What lets through what is under it hides nothing.)
  adds(outlines, evenOdd, colorOf) {
    if (this.globalAlpha < 0.99 || this.globalCompositeOperation !== 'source-over') return;
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const points of outlines) for (const [x, y] of points) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
    this.all.push({ outlines, evenOdd, colorOf, cut: this.cut, l, r, t, b });
  }
  fill(rule) { const { fillStyle: color } = this; if (isSolid(color)) this.adds(this.path, rule === 'evenodd', () => color); }
  fillRect(x, y, w, h) { const { path } = this; this.path = []; this.rect(x, y, w, h); this.fill(); this.path = path; }
  clearRect() { this.all = []; }
  stroke() {}
  strokeRect() {}
  drawImage(from, ...at) {
    const [sx, sy, sw, sh, x, y, w, h] = at.length === 8 ? at : [0, 0, from.width, from.height, at[0], at[1], at[2] ?? from.width, at[3] ?? from.height], { m } = this, other = from.getContext('2d'), { all } = other;
    this.adds([[[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([a, b]) => put(m, a, b))], false, (px, py) => { const [a, b] = back(m, px, py); return topOf(all, sx + (a - x) * sw / w, sy + (b - y) * sh / h); });
  }
  createLinearGradient() { return { addColorStop() {} }; }
  createRadialGradient() { return this.createLinearGradient(); }
  measureText(text) { return { width: 6 * String(text).length }; }
  fillText() {}
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  putImageData() {}
  isContextLost() { return false; }
  colorAt(x, y) { return topOf(this.all, x, y); }
}
function topOf(all, x, y) {
  for (let i = all.length - 1; i >= 0; i--) {
    const { outlines, evenOdd, colorOf, cut, l, r, t, b } = all[i];
    if (x < l || x > r || y < t || y > b || !isIn(outlines, x, y, evenOdd) || cut.some(one => !isIn(one.outlines, x, y, one.evenOdd))) continue;
    const color = colorOf(x, y);
    if (color) return color;
  }
  return null;
}

export class PointCanvas {
  constructor() { this.ctx = new PointContext(this); this.w = 300; this.h = 150; this.style = {}; }
  set width(v) { this.w = v; this.ctx.reset(); }
  get width() { return this.w; }
  set height(v) { this.h = v; this.ctx.reset(); }
  get height() { return this.h; }
  getContext() { return this.ctx; }
  addEventListener() {}
}
