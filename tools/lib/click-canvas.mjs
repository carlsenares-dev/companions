// Records the filled rectangles seen by a Canvas2D client, including those copied
// from a scratch canvas. Geometry comes from canvas calls alone.
const identity = [1, 0, 0, 1, 0, 0];
const transform = ([a, b, c, d, e, f], { x, y }) => ({
  x: a * x + c * y + e, y: b * x + d * y + f,
});
const rectangle = (x, y, w, h) => [
  { x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h },
];
const cross = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
const area = points => points.reduce((sum, p, i) => sum + cross({ x: 0, y: 0 }, p, points[(i + 1) % points.length]), 0);

function intersection(points, outline) {
  const sign = Math.sign(area(outline));
  if (!sign) return [];
  for (const [i, a] of outline.entries()) {
    const b = outline[(i + 1) % outline.length], next = [];
    for (const [j, p] of points.entries()) {
      const q = points[(j + 1) % points.length];
      const left = sign * cross(a, b, p), right = sign * cross(a, b, q);
      if (left >= 0) next.push(p);
      if ((left < 0) !== (right < 0)) {
        const t = left / (left - right);
        next.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
      }
    }
    points = next;
  }
  return points;
}

function opacity(color) {
  if (color === 'transparent') return 0;
  if (/^#[\da-f]{8}$/i.test(color)) return parseInt(color.slice(-2), 16) / 255;
  if (/^#[\da-f]{4}$/i.test(color)) return parseInt(color.at(-1), 16) / 15;
  const alpha = /^(?:rgba|hsla)\(.+[,/]\s*([\d.]+)(%)?\s*\)$/i.exec(color);
  return alpha ? Number(alpha[1]) / (alpha[2] ? 100 : 1) : 1;
}

class Context {
  constructor(canvas) { this.canvas = canvas; this.reset(); }
  reset() {
    this.matrix = identity; this.clipping = null; this.path = []; this.stack = []; this.marks = [];
    this.globalAlpha = 1; this.fillStyle = '#000000'; this.globalCompositeOperation = 'source-over';
  }
  save() {
    const { matrix, clipping, globalAlpha, fillStyle, globalCompositeOperation } = this;
    this.stack.push({ matrix, clipping, globalAlpha, fillStyle, globalCompositeOperation });
  }
  restore() { Object.assign(this, this.stack.pop()); }
  setTransform(...matrix) { this.matrix = matrix; }
  transform(a, b, c, d, e, f) {
    const { x, y } = transform(this.matrix, { x: e, y: f }), [A, B, C, D] = this.matrix;
    this.matrix = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, x, y];
  }
  translate(x, y) { this.transform(1, 0, 0, 1, x, y); }
  scale(x, y) { this.transform(x, 0, 0, y, 0, 0); }
  rotate(a) { this.transform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0); }
  beginPath() { this.path = []; }
  rect(...args) { this.path.push(rectangle(...args).map(p => transform(this.matrix, p))); }
  clip() {
    if (this.path.length !== 1) throw new Error('Expected one rectangle for clipping');
    this.clipping = this.clipping ? intersection(this.clipping, this.path[0]) : this.path[0];
  }
  clearRect(x, y, w, h) {
    if (this.marks.length && (x > 0 || y > 0 || w < this.canvas.width || h < this.canvas.height)) {
      throw new Error('Unexpected partial clear of recorded paint');
    }
    this.marks = [];
  }
  record(points, color, alpha, fillOpacity) {
    if (this.globalCompositeOperation === 'source-in') return; // A tint adds no painted area.
    if (this.globalCompositeOperation !== 'source-over') throw new Error(`Unexpected paint: ${this.globalCompositeOperation}`);
    if (this.clipping) points = intersection(points, this.clipping);
    if (points.length >= 3 && Math.abs(area(points)) > 1e-7) this.marks.push({ points, color, alpha, fillOpacity });
  }
  fillRect(...args) {
    this.record(rectangle(...args).map(p => transform(this.matrix, p)), this.fillStyle,
      this.globalAlpha * opacity(this.fillStyle), opacity(this.fillStyle));
  }
  drawImage(source, ...args) {
    const [sx, sy, sw, sh, dx, dy, dw, dh] = args.length === 8 ? args :
      [0, 0, source.width, source.height, args[0], args[1], args[2] ?? source.width, args[3] ?? source.height];
    if (!sw || !sh) return;
    const crop = rectangle(sx, sy, sw, sh);
    for (const { points, color, alpha, fillOpacity } of source.getContext('2d').marks) {
      const inside = intersection(points, crop);
      const placed = inside.map(p => transform(this.matrix, { x: dx + (p.x - sx) * dw / sw, y: dy + (p.y - sy) * dh / sh }));
      this.record(placed, color, alpha * this.globalAlpha, fillOpacity);
    }
  }
  getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; }
  createLinearGradient() { return { addColorStop() {} }; }
  createRadialGradient() { return { addColorStop() {} }; }
}

// These paths are used by effects, which are outside the body click contract.
for (const name of ['closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'ellipse',
  'fill', 'stroke', 'strokeRect', 'putImageData']) Context.prototype[name] = () => {};

export class ClickCanvas {
  constructor() {
    this.w = 300; this.h = 150; this.style = {}; this.ctx = new Context(this);
  }
  get width() { return this.w; }
  set width(value) { this.w = value; this.ctx.reset(); }
  get height() { return this.h; }
  set height(value) { this.h = value; this.ctx.reset(); }
  getContext() { return this.ctx; }
}

export const middle = ({ points }) => points.reduce((sum, p) => ({
  x: sum.x + p.x / points.length, y: sum.y + p.y / points.length,
}), { x: 0, y: 0 });

export function bounds(points) {
  return {
    x: Math.min(...points.map(p => p.x)), y: Math.min(...points.map(p => p.y)),
    right: Math.max(...points.map(p => p.x)), bottom: Math.max(...points.map(p => p.y)),
  };
}

// Euclidean screen distance to the clipped piece of paint.
export function distance({ points }, p) {
  const sign = Math.sign(area(points));
  if (points.every((a, i) => sign * cross(a, points[(i + 1) % points.length], p) >= 0)) return 0;
  return Math.min(...points.map((a, i) => {
    const b = points[(i + 1) % points.length], x = b.x - a.x, y = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)));
    return Math.hypot(p.x - a.x - t * x, p.y - a.y - t * y);
  }));
}
