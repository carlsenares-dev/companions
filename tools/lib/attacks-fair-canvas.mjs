import { SeenCanvas, rgba } from './seen-canvas.mjs';
import { ink } from './attacks-fair-hooks.mjs';

const SeenContext = new SeenCanvas().getContext().constructor;
const bounds = points => {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    l = Math.min(l, points[i]); r = Math.max(r, points[i]);
    t = Math.min(t, points[i + 1]); b = Math.max(b, points[i + 1]);
  }
  return [l, t, r, b];
};
export const meets = (a, b, pad = 0) => a[0] < b[2] + pad && a[2] > b[0] - pad && a[1] < b[3] + pad && a[3] > b[1] - pad;
const intersect = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
const area = ([l, t, r, b]) => Math.max(0, r - l) * Math.max(0, b - t);

class Marks extends SeenContext {
  reset() {
    super.reset();
    this.clips = [];
    this.clipStack = [];
    this.shapes = [];
  }
  save() { super.save(); this.clipStack.push(this.clips); }
  restore() { super.restore(); this.clips = this.clipStack.pop() ?? []; }
  clearRect() { this.list.length = 0; }
  beginPath() { this.shapes = []; }
  moveTo(x, y) { this.shapes.push(this.at(x, y)); }
  lineTo(x, y) { if (!this.shapes.length) this.moveTo(x, y); else this.shapes.at(-1).push(...this.at(x, y)); }
  rect(x, y, w, h) { this.shapes.push(this.quad(x, y, w, h)); }
  quad(x, y, w, h) {
    const [a, b, c, d, e, f] = this.m, X = a*x + c*y + e, Y = b*x + d*y + f;
    return [X, Y, X+a*w, Y+b*w, X+a*w+c*h, Y+b*w+d*h, X+c*h, Y+d*h];
  }
  ellipse(x, y, rx, ry, angle, from, to) {
    const points = [], cos = Math.cos(angle), sin = Math.sin(angle), arc = Math.max(-2 * Math.PI, Math.min(2 * Math.PI, to - from));
    for (let i = 0; i <= 24; i++) {
      const t = from + arc * i / 24, u = rx * Math.cos(t), v = ry * Math.sin(t);
      points.push(...this.at(x + cos*u - sin*v, y + sin*u + cos*v));
    }
    this.shapes.push(points);
  }
  bezierCurveTo(x1, y1, x2, y2, x, y) {
    if (!this.shapes.length) this.moveTo(x1, y1);
    const points = this.shapes.at(-1), [ax, ay] = points.slice(-2);
    const [bx, by] = this.at(x1, y1), [cx, cy] = this.at(x2, y2), [dx, dy] = this.at(x, y);
    for (let i = 1; i <= 12; i++) {
      const t = i / 12, u = 1 - t;
      points.push(u**3*ax + 3*u*u*t*bx + 3*u*t*t*cx + t**3*dx, u**3*ay + 3*u*u*t*by + 3*u*t*t*cy + t**3*dy);
    }
  }
  quadraticCurveTo(x1, y1, x, y) {
    if (!this.shapes.length) this.moveTo(x1, y1);
    const points = this.shapes.at(-1), [ax, ay] = points.slice(-2);
    const [bx, by] = this.at(x1, y1), [cx, cy] = this.at(x, y);
    for (let i = 1; i <= 8; i++) {
      const t = i / 8, u = 1 - t;
      points.push(u*u*ax + 2*u*t*bx + t*t*cx, u*u*ay + 2*u*t*by + t*t*cy);
    }
  }
  clip() { this.clips = [...this.clips, this.shapes.map(bounds)]; }
  colorAlpha(style) { return this.globalAlpha * (typeof style === 'string' ? rgba(style)[3] : style.color[3]); }
  add(points, alpha, line = 0, weapon = ink.weapon) {
    if (!(alpha > 0) || (!this.canvas.scratch && !ink.trial?.wants(ink.who))) return;
    if (['source-in', 'source-atop', 'destination-in', 'destination-out'].includes(this.globalCompositeOperation)) {
      return;
    }
    const box = bounds(points);
    if (line) { box[0] -= line; box[1] -= line; box[2] += line; box[3] += line; }
    this.list.push({ who: ink.who, points, box, clips: this.clips, alpha, line, weapon });
  }
  fillRect(x, y, w, h) {
    if (!w || !h || (!this.canvas.scratch && !ink.trial?.wants(ink.who))) return;
    this.add(this.quad(x, y, w, h), this.colorAlpha(this.fillStyle));
  }
  fill() {
    const alpha = this.colorAlpha(this.fillStyle);
    for (const shape of this.shapes) if (shape.length >= 6) this.add(shape, alpha);
  }
  stroke() {
    const alpha = this.colorAlpha(this.strokeStyle), line = this.lineWidth * Math.hypot(this.m[0], this.m[1]) / 2;
    for (const shape of this.shapes) if (shape.length >= 4) this.add(shape, alpha, line);
  }
  strokeRect(x, y, w, h) { const points = this.quad(x, y, w, h); this.add([...points, points[0], points[1]], this.colorAlpha(this.strokeStyle), this.lineWidth / 2); }
  drawImage(from, ...where) {
    if (!this.canvas.scratch && !ink.trial?.wants(ink.who)) return;
    const [l, t, sw, sh, x, y, w, h] = where.length === 8 ? where : [0, 0, from.width, from.height, where[0], where[1], where[2] ?? from.width, where[3] ?? from.height];
    for (const mark of from.getContext('2d').list ?? []) {
      if (!meets(mark.box, [l, t, l + sw, t + sh])) continue;
      const points = [];
      for (let i = 0; i < mark.points.length; i += 2) points.push(...this.at(x + (mark.points[i] - l) * w / sw, y + (mark.points[i + 1] - t) * h / sh));
      this.add(points, mark.alpha * this.globalAlpha, mark.line * w / sw, ink.weapon || mark.weapon);
    }
  }
  putImageData() {}
  fillText() {}
  setLineDash() {}
}

export class AttackCanvas extends SeenCanvas {
  constructor(scratch = false) {
    super();
    this.scratch = scratch;
    this.ctx = new Marks(this);
  }
}

export function shownBox(marks, clipped = true) {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const mark of marks) {
    let boxes = [mark.box];
    for (const group of clipped ? mark.clips : []) boxes = boxes.flatMap(box => group.map(clip => intersect(box, clip)).filter(q => area(q) > 0));
    for (const box of boxes) {
      l = Math.min(l, box[0]); t = Math.min(t, box[1]); r = Math.max(r, box[2]); b = Math.max(b, box[3]);
    }
  }
  return [l, t, r, b];
}

function inside({ box, clips, points, line }, x, y) {
  const has = (q, pad = 0) => x >= q[0] - pad && x < q[2] + pad && y >= q[1] - pad && y < q[3] + pad;
  if (!has(box) || clips.some(group => !group.some(q => has(q)))) return false;
  let hit = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const [ax, ay, bx, by] = [points[j], points[j + 1], points[i], points[i + 1]];
    if (line && i !== 0) {
      const dx = bx - ax, dy = by - ay, u = Math.max(0, Math.min(1, ((x - ax)*dx + (y - ay)*dy) / (dx*dx + dy*dy || 1)));
      if ((x - ax - u*dx)**2 + (y - ay - u*dy)**2 <= line*line) return true;
    }
    if (!line && (ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) hit = !hit;
  }
  return hit;
}

// Unique samples in the actual painted body, on a two-screen-pixel grid. Bounding boxes
// only reject distant paint. Empty space between letters, wheels, limbs and rays stays empty.
export function contact(body, attack, alpha, pad = 0) {
  const box = shownBox(body), near = attack.filter(mark => mark.alpha >= alpha && meets(mark.box, box, pad));
  if (!near.length) return 0;
  let hits = 0;
  const visited = new Set();
  for (const mark of body) {
    const [l, t, r, b] = mark.box;
    for (let y = Math.floor(t / 2) * 2 + 1; y < b; y += 2) for (let x = Math.floor(l / 2) * 2 + 1; x < r; x += 2) {
      const key = y * 10000 + x;
      if (visited.has(key) || !inside(mark, x, y)) continue;
      visited.add(key);
      if (near.some(q => inside(q, x, y) || (pad && (inside(q, x - pad, y) || inside(q, x + pad, y) || inside(q, x, y - pad) || inside(q, x, y + pad))))) hits++;
    }
  }
  return hits;
}

const pieces = new WeakMap();
const boxGap = (a, b) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));

function clipPolygon(points, rect) {
  for (const [axis, edge, sign] of [[0, rect[0], 1], [1, rect[1], 1], [0, rect[2], -1], [1, rect[3], -1]]) {
    const out = [];
    for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
      const a = points[j + axis], b = points[i + axis];
      const isIn = sign * (b - edge) >= 0, wasIn = sign * (a - edge) >= 0;
      if (isIn !== wasIn) {
        const f = (edge - a) / (b - a);
        out.push(points[j] + f * (points[i] - points[j]), points[j + 1] + f * (points[i + 1] - points[j + 1]));
      }
      if (isIn) out.push(points[i], points[i + 1]);
    }
    points = out;
  }
  return points;
}

function polygons(mark) {
  if (pieces.has(mark)) return pieces.get(mark);
  const { points, line, clips } = mark;
  let shapes = line ? [] : [points];
  if (line) for (let i = 2; i < points.length; i += 2) {
    const [x, y, u, v] = points.slice(i - 2, i + 2), length = Math.hypot(u - x, v - y) || 1;
    const dx = line * (y - v) / length, dy = line * (u - x) / length;
    shapes.push([x + dx, y + dy, u + dx, v + dy, u - dx, v - dy, x - dx, y - dy]);
  }
  for (const group of clips) shapes = shapes.flatMap(points => group.map(rect => clipPolygon(points, rect)).filter(q => q.length >= 6));
  const result = shapes.map(points => ({ points, box: bounds(points), clips: [], line: 0 }));
  pieces.set(mark, result);
  return result;
}

function fromSegment(x, y, a, b, dx, dy) {
  const u = Math.max(0, Math.min(1, ((x - a)*dx + (y - b)*dy) / (dx*dx + dy*dy || 1)));
  return Math.hypot(x - a - u*dx, y - b - u*dy);
}

function polygonGap(a, b) {
  const p = a.points, q = b.points;
  if (inside(a, q[0], q[1]) || inside(b, p[0], p[1])) return 0;
  let gap = Infinity;
  for (let i = 0, h = p.length - 2; i < p.length; h = i, i += 2) {
    const x = p[h], y = p[h + 1], dx = p[i] - x, dy = p[i + 1] - y;
    for (let k = 0, j = q.length - 2; k < q.length; j = k, k += 2) {
      const u = q[j], v = q[j + 1], ex = q[k] - u, ey = q[k + 1] - v, cross = dx*ey - dy*ex;
      if (cross) {
        const t = ((u - x)*ey - (v - y)*ex) / cross, s = ((u - x)*dy - (v - y)*dx) / cross;
        if (t >= 0 && t <= 1 && s >= 0 && s <= 1) return 0;
      }
      gap = Math.min(gap, fromSegment(x, y, u, v, ex, ey), fromSegment(u, v, x, y, dx, dy));
    }
  }
  return gap;
}

// Distance between the outlines of the visible marks. Once within the allowed gap, no
// further measurements are needed. Box distances only rule out more distant pairs.
export function paintGap(body, attack, allowed, best = Infinity) {
  const whole = shownBox(body);
  if (!body.length) return best;
  const near = attack.filter(mark => mark.alpha >= 0.18 && boxGap(mark.box, whole) < best)
    .map(mark => [boxGap(mark.box, whole), mark]).sort((a, b) => a[0] - b[0]);
  for (const [distance, mark] of near) {
    if (distance >= best) break;
    for (const cell of body) {
      if (boxGap(cell.box, mark.box) >= best) continue;
      for (const a of polygons(cell)) for (const b of polygons(mark)) {
        if (boxGap(a.box, b.box) >= best) continue;
        best = Math.min(best, polygonGap(a, b));
        if (best <= allowed) return best;
      }
    }
  }
  return best;
}
