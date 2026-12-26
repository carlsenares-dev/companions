// A canvas without a browser that keeps what is painted on it as a list, so that two pictures can be compared: is it the
// same one, and if not, how far did something move and how much did a color change. For measuring how often a drawing
// really changes (rest-watch.mjs). It draws nothing and leaves out what nobody could see (less than 1/16 of a pixel, less
// than one of 255 steps of a color).
//
//   whose.now = () => who;                                    // asked at everything that is painted: who is being drawn
//   ... draw ...; const seen = ctx.list;                      // what was painted since it was wiped, each with its `whose`
//   differ(before, after)                                     // null: the same picture. { moved, faded, shape }

export const whose = { now: () => null };

const FINE = 16;
const colors = new Map();
// A color as [r, g, b, a], 0 to 255 and 0 to 1.
export function rgba(text) {
  let c = colors.get(text);
  if (c) return c;
  const hex = /^#([\da-f]{3,8})$/i.exec(text)?.[1], one = i => parseInt(hex.length < 6 ? hex[i] + hex[i] : hex.slice(2 * i, 2 * i + 2), 16);
  if (hex) c = [one(0), one(1), one(2), hex.length === 4 || hex.length === 8 ? one(3) / 255 : 1];
  else {
    const n = /^(rgb|hsl)a?\((.*)\)$/i.exec(text)?.[2].split(/[\s,/]+/).filter(Boolean).map(v => parseFloat(v));
    c = n?.length >= 3 ? [n[0], n[1], n[2], n[3] ?? 1] : [0, 0, 0, /^transparent$/i.test(text) ? 0 : 1];
  }
  colors.set(text, c);
  return c;
}

const fine = v => Math.round(v * FINE) / FINE;
// The state save() keeps.
const KEPT = ['globalAlpha', 'fillStyle', 'strokeStyle', 'filter', 'globalCompositeOperation', 'lineWidth', 'lineJoin', 'lineCap', 'imageSmoothingEnabled'];

class SeenContext {
  constructor(canvas) { this.canvas = canvas; this.reset(); }
  reset() {
    this.list = []; this.m = [1, 0, 0, 1, 0, 0]; this.cut = ''; this.path = []; this.stack = [];
    Object.assign(this, { globalAlpha: 1, fillStyle: '#000000', strokeStyle: '#000000', filter: 'none', globalCompositeOperation: 'source-over', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt', imageSmoothingEnabled: true });
  }
  save() { this.stack.push([this.m, this.cut, KEPT.map(k => this[k])]); }
  restore() { const kept = this.stack.pop(); if (!kept) return; [this.m, this.cut] = kept; KEPT.forEach((k, i) => { this[k] = kept[2][i]; }); }
  getTransform() { const [a, b, c, d, e, f] = this.m; return { a, b, c, d, e, f }; }
  setTransform(...m) { this.m = m; }
  transform(g, h, i, j, k, l) { const [a, b, c, d, e, f] = this.m; this.m = [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f]; }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  rotate(t) { this.transform(Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0); }
  at(x, y) { const [a, b, c, d, e, f] = this.m; return [fine(a * x + c * y + e), fine(b * x + d * y + f)]; }
  corners(x, y, w, h) { return [...this.at(x, y), ...this.at(x + w, y), ...this.at(x, y + h)]; }
  // `what`: the kind of thing it is, the same one only if this is the same. at: its points. color: [r, g, b, a].
  put(what, at, color) {
    const a = color[3] * this.globalAlpha;
    if (!(a > 0.5 / 255)) return;
    this.list.push({ whose: whose.now(), what: `${what}${this.cut}${this.globalCompositeOperation === 'source-over' ? '' : this.globalCompositeOperation}`, at, color, a });
  }
  // (What is no color leaves the one before, as in a browser.)
  get fillStyle() { return this.fills; }
  set fillStyle(color) { if (color) this.fills = color; }
  // A picture that is wiped is empty. (The engine wipes all of one.)
  clearRect() { this.list = []; }
  fillRect(x, y, w, h) { if (w && h) this.put('r', this.corners(x, y, w, h), typeof this.fillStyle === 'string' ? rgba(this.fillStyle) : this.fillStyle.color); }
  strokeRect(x, y, w, h) { this.put(`s${this.lineWidth}`, this.corners(x, y, w, h), rgba(this.strokeStyle)); }
  beginPath() { this.path = []; }
  closePath() {}
  moveTo(x, y) { this.path.push(...this.at(x, y)); }
  lineTo(x, y) { this.path.push(...this.at(x, y)); }
  quadraticCurveTo(...p) { this.bezierCurveTo(...p); }
  bezierCurveTo(...p) { for (let i = 0; i < p.length; i += 2) this.path.push(...this.at(p[i], p[i + 1])); }
  rect(x, y, w, h) { this.path.push(...this.corners(x, y, w, h)); }
  arc(x, y, r, from, to) { this.ellipse(x, y, r, r, 0, from, to); }
  ellipse(x, y, rx, ry, turned, from, to) { for (const t of [from, (from + to) / 2, to]) this.path.push(...this.at(x + rx * Math.cos(t), y + ry * Math.sin(t))); }
  fill() { this.put(`p${this.path.length}`, this.path, typeof this.fillStyle === 'string' ? rgba(this.fillStyle) : this.fillStyle.color); }
  stroke() { this.put(`l${this.path.length} ${this.lineWidth}`, this.path, rgba(this.strokeStyle)); }
  clip() { this.cut += `|${this.path}`; }
  // A gradient counts as the mean of its colors.
  createLinearGradient() { const stops = [], color = [0, 0, 0, 0]; return { color, addColorStop(at, text) { stops.push(rgba(text)); for (let i = 0; i < 4; i++) color[i] = stops.reduce((sum, c) => sum + c[i], 0) / stops.length; } }; }
  createRadialGradient() { return this.createLinearGradient(); }
  measureText(text) { return { width: 6 * String(text).length }; }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return this.getImageData(0, 0, w, h); }
  // (Pixel by pixel: another picture as soon as one of them is another.)
  putImageData({ width, data }, x, y, l = 0, t = 0, w = width, h = data.length / 4 / width) {
    let sum = 0, any = 0;
    for (let row = t; row < t + h; row++) for (let k = 4 * (row * width + l); k < 4 * (row * width + l + w); k++) { sum = Math.imul(sum, 31) + data[k] | 0; any |= data[k]; }
    // (It takes the place of what was there, as nothing else does.)
    const at = this.corners(x + l, y + t, w, h);
    this.list = this.list.filter(one => one.what[0] !== 'i' || one.at.some((v, i) => v !== at[i]));
    if (any) this.put(`i${sum}`, at, [255, 255, 255, 1]);
  }
  isContextLost() { return false; }
  // What is on the other canvas goes along, each thing where it comes to lie.
  // (With eight numbers: that part of it, as large as the last two say. What is only partly in there is taken whole.)
  drawImage(from, ...where) {
    if (!from.width || !from.height) throw new Error('Drew an empty canvas');
    const [l, t, wide, tall, left, top, w, h] = where.length === 8 ? where : [0, 0, from.width, from.height, where[0], where[1], where[2] ?? from.width, where[3] ?? from.height];
    const kx = w / wide, ky = h / tall, x = left - l * kx, y = top - t * ky;
    for (const one of from.getContext('2d').list) {
      const at = [];
      for (let i = 0; i < one.at.length; i += 2) at.push(...this.at(x + one.at[i] * kx, y + one.at[i + 1] * ky));
      this.put(one.what, at, [one.color[0], one.color[1], one.color[2], one.a]);
    }
  }
}

export class SeenCanvas {
  constructor() { this.ctx = new SeenContext(this); this.w = 300; this.h = 150; this.style = {}; }
  set width(v) { this.w = v; this.ctx.reset(); }
  get width() { return this.w; }
  set height(v) { this.h = v; this.ctx.reset(); }
  get height() { return this.h; }
  getContext() { return this.ctx; }
  addEventListener() {}
}

// What is another between two lists: moved, how far (screen pixels) the farthest went; faded, how much of 255 the most
// any color or how strongly it covers changed; shape: other things than before. null: nothing.
const same = (p, q) => { for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return false; return true; };
export function differ(before, after) {
  if (before.length !== after.length) return { moved: 0, faded: 0, shape: true };
  let moved = 0, faded = 0;
  for (let i = 0; i < after.length; i++) {
    const p = before[i], q = after[i];
    if (p.what !== q.what) return { moved: 0, faded: 0, shape: true };
    if (!same(p.at, q.at)) for (let k = 0; k < q.at.length; k += 2) moved = Math.max(moved, Math.hypot(q.at[k] - p.at[k], q.at[k + 1] - p.at[k + 1]));
    if (p.a !== q.a || p.color !== q.color) {
      const a = Math.max(p.a, q.a);
      for (let k = 0; k < 3; k++) faded = Math.max(faded, Math.abs(q.color[k] - p.color[k]) * a);
      faded = Math.max(faded, Math.abs(q.a - p.a) * 255);
    }
  }
  return moved > 0 || faded >= 1 ? { moved, faded, shape: false } : null;
}
