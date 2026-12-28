// A conservative Canvas2D recorder, not a rasterizer. Records painted rectangles after the
// current affine transform; offscreen canvases carry their painted bounds through drawImage.
// Clipping uses bounding boxes (so a rotated clip can overestimate, never underestimate).
const identity = () => [1, 0, 0, 1, 0, 0];
const intersect = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
const empty = () => [Infinity, Infinity, -Infinity, -Infinity];
const valid = b => b[0] < b[2] && b[1] < b[3];
// What save() keeps, besides the matrix and the clip.
const STATE = { globalAlpha: 1, fillStyle: '#000000', filter: 'none', globalCompositeOperation: 'source-over',
  strokeStyle: '#000000', lineWidth: 1, lineJoin: 'miter', lineCap: 'butt' };
// How far a pointed corner at q sticks out, in halves of the line's width. (Sharper than the canvas's limit
// of 10 it is cut off.)
function pointed(p, q, r) {
  const u = [p[0] - q[0], p[1] - q[1]], v = [r[0] - q[0], r[1] - q[1]], l = Math.hypot(...u) * Math.hypot(...v);
  if (!l) return 1;
  const out = 1 / Math.sqrt((1 - (u[0] * v[0] + u[1] * v[1]) / l) / 2);
  return out <= 10 ? out : 1;
}

export class BoundsCanvas {
  constructor() {
    // A new canvas feature must be implemented here before a recording may use it.
    this.ctx = Object.preventExtensions(new BoundsContext(this));
    this.width = this.height = 300;
  }
  set width(v) { this.w = v; this.ctx.reset(); }
  get width() { return this.w; }
  set height(v) { this.h = v; this.ctx.reset(); }
  get height() { return this.h; }
  getContext(kind) { if (kind !== '2d') throw new Error(`Unsupported context ${kind}`); return this.ctx; }
}

export class BoundsContext {
  constructor(canvas) { this.canvas = canvas; this.reset(); }
  reset() {
    this.bounds = empty(); this.matrix = identity(); this.clipBox = [-Infinity, -Infinity, Infinity, Infinity];
    Object.assign(this, STATE); this.imageSmoothingEnabled = false;
    this.stack = []; this.beginPath();
  }
  clearRect(x, y, w, h) {
    // Partial/rotated clears retain the old bounds, conservatively. Scratch canvases normally
    // reset on resize; a clear can empty the recorder only if it demonstrably erases all ink.
    const m = this.matrix, box = intersect(this.box(x, y, w, h), this.clipBox), b = this.bounds;
    if (!m[1] && !m[2] && box[0] <= b[0] && box[1] <= b[1] && box[2] >= b[2] && box[3] >= b[3]) this.bounds = empty();
  }
  save() { this.stack.push([this.matrix.slice(), this.clipBox.slice(), Object.fromEntries(Object.keys(STATE).map(k => [k, this[k]]))]); }
  restore() {
    if (!this.stack.length) throw new Error('Unbalanced canvas restore');
    const [matrix, clipBox, state] = this.stack.pop();
    Object.assign(this, { matrix, clipBox }, state);
  }
  setTransform(...m) { if (m.length !== 6) throw new Error('Expected six transform values'); this.matrix = m; }
  transform(a, b, c, d, e, f) {
    const [A, B, C, D, E, F] = this.matrix;
    this.matrix = [A*a+C*b, B*a+D*b, A*c+C*d, B*c+D*d, A*e+C*f+E, B*e+D*f+F];
  }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  rotate(t) { this.transform(Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0); }
  box(x, y, w, h) {
    const [a, b, c, d, e, f] = this.matrix;
    const X = a*x+c*y+e, Y = b*x+d*y+f, wx = a*w, wy = b*w, hx = c*h, hy = d*h;
    return [X+Math.min(0, wx)+Math.min(0, hx), Y+Math.min(0, wy)+Math.min(0, hy),
      X+Math.max(0, wx)+Math.max(0, hx), Y+Math.max(0, wy)+Math.max(0, hy)];
  }
  include(box, target = this.bounds) {
    if (!box.every(Number.isFinite)) throw new Error(`Non-finite drawing bounds: ${box}`);
    if (!valid(box)) return;
    target[0] = Math.min(target[0], box[0]); target[1] = Math.min(target[1], box[1]);
    target[2] = Math.max(target[2], box[2]); target[3] = Math.max(target[3], box[3]);
  }
  // `style`: the color it paints with, if any.
  paint(box, style = this.fillStyle) {
    if (!(this.globalAlpha > 0) || /^(#[\da-f]{6}00|transparent)$/i.test(style)) return;
    if (this.filter !== 'none') throw new Error(`Unmeasured canvas filter: ${this.filter}`);
    // Painting `source-in` only recolors what is there already (and takes away the rest), `source-atop` colors over it: they add nothing.
    if (['source-in', 'source-atop'].includes(this.globalCompositeOperation)) return;
    if (this.globalCompositeOperation !== 'source-over') throw new Error(`Unmeasured way of painting: ${this.globalCompositeOperation}`);
    const clipped = intersect(box, this.clipBox);
    if (valid(clipped)) this.include(clipped);
  }
  fillRect(x, y, w, h) { this.paint(this.box(x, y, w, h)); }
  // (`line`: the points of the line being drawn; `sharpest`: how far the path's corners stick out at most.)
  beginPath() { this.path = empty(); this.line = []; this.sharpest = 1; }
  rect(x, y, w, h) { this.include(this.box(x, y, w, h), this.path); this.sharpest = Math.max(this.sharpest, Math.SQRT2); }
  moveTo(x, y) { this.line = []; this.lineTo(x, y); }
  lineTo(x, y) {
    const [a,b,c,d,e,f] = this.matrix, X = a*x+c*y+e, Y = b*x+d*y+f;
    this.path[0] = Math.min(this.path[0], X); this.path[1] = Math.min(this.path[1], Y);
    this.path[2] = Math.max(this.path[2], X); this.path[3] = Math.max(this.path[3], Y);
    this.line.push([X, Y]);
    this.corner(this.line.slice(-3));
  }
  corner(points) { if (points.length === 3) this.sharpest = Math.max(this.sharpest, pointed(...points)); }
  closePath() { const l = this.line; if (l.length > 2) { this.corner([l.at(-2), l.at(-1), l[0]]); this.corner([l.at(-1), l[0], l[1]]); } }
  ellipse(x, y, rx, ry, rotation = 0) {
    const c = Math.cos(rotation), s = Math.sin(rotation);
    const dx = Math.hypot(rx*c, ry*s), dy = Math.hypot(rx*s, ry*c);
    this.include(this.box(x-dx, y-dy, 2*dx, 2*dy), this.path);
  }
  // (All of the circle's box counts, whatever part of it is drawn.)
  arc(x, y, r) { this.ellipse(x, y, r, r); }
  fill() { this.paint(this.path); }
  // The path, wider by half the line on every side, more at pointed corners and square ends.
  stroke() {
    const [a, b, c, d] = this.matrix, half = this.lineWidth / 2 * Math.max(Math.hypot(a, b), Math.hypot(c, d));
    const out = half * Math.max(this.lineJoin === 'miter' ? this.sharpest : 1, this.lineCap === 'square' ? Math.SQRT2 : 1);
    const [l, t, r, u] = this.path;
    if (l <= r && t <= u) this.paint([l - out, t - out, r + out, u + out], this.strokeStyle);
  }
  clip() { this.clipBox = intersect(this.clipBox, this.path); }
  createLinearGradient() { return { addColorStop() {} }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  // (Single pixels, wherever this canvas is turned or cut: all of the box counts.)
  putImageData({ width, height }, x, y, l = 0, t = 0, w = width, h = height) { this.include([x + l, y + t, x + l + w, y + t + h]); }
  drawImage(canvas, x, y, w = canvas.width, h = canvas.height) {
    if (arguments.length === 9) return this.drawPart(...arguments);
    if (arguments.length !== 3 && arguments.length !== 5) throw new Error('Unsupported drawImage overload');
    const b = canvas.getContext('2d').bounds;
    if (!valid(b)) return;
    this.paint(this.box(x+b[0]*w/canvas.width, y+b[1]*h/canvas.height,
      (b[2]-b[0])*w/canvas.width, (b[3]-b[1])*h/canvas.height), null);
  }
  // (A part of it: as much of that as is painted.)
  drawPart(canvas, left, top, wide, high, x, y, w, h) {
    const b = intersect(canvas.getContext('2d').bounds, [left, top, left + wide, top + high]);
    if (valid(b)) this.paint(this.box(x + (b[0]-left)*w/wide, y + (b[1]-top)*h/high, (b[2]-b[0])*w/wide, (b[3]-b[1])*h/high), null);
  }
}
