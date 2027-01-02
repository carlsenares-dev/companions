// Where on the screen something was painted, for tests: every rectangle a canvas was filled with, wherever it was
// turned or moved to and whatever canvases it went through, with how opaque it is. It knows nothing of the engine,
// only what the engine asks of a canvas, so a test can hold what the engine says against what a person would see.
//   const seen = painted(ctx, 0.25)          what was painted since the canvas was cleared, at least so opaque
//   nearest(seen, { x, y })                  how far the point is from the nearest of it, in pixels (0: on it)
//   middles(seen)                            the middle of each, on the screen, where that shows
import { PaintedCanvas } from '../live-runtime.mjs';

const Context = Object.getPrototypeOf(new PaintedCanvas().getContext('2d')), plain = { reset: Context.reset, clearRect: Context.clearRect };
const start = () => ({ m: [1, 0, 0, 1, 0, 0], clip: null });
const times = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
const put = ([a, b, c, d, e, f], x, y) => ({ x: a * x + c * y + e, y: b * x + d * y + f });
const back = ([a, b, c, d, e, f], { x, y }) => { const n = a * d - b * c; return [(d * (x - e) - c * (y - f)) / n, (a * (y - f) - b * (x - e)) / n]; };
const cut = (p, q) => [Math.max(p[0], q[0]), Math.max(p[1], q[1]), Math.min(p[2], q[2]), Math.min(p[3], q[3])];
const some = ([l, t, r, b]) => r > l && b > t;
const opacity = color => {
  if (/^#[0-9a-f]{8}$/i.test(color)) return parseInt(color.slice(7), 16) / 255;
  const alpha = /^rgba\(.*,\s*([\d.]+)\)$/.exec(color);
  return alpha ? Number(alpha[1]) : 1;
};
const state = ctx => (ctx.at ??= start());

Object.assign(Context, {
  reset() { plain.reset.call(this); this.at = start(); this.kept = []; this.marks = []; this.path = []; },
  save() { this.saved++; const { m, clip } = state(this); (this.kept ??= []).push({ m, clip }); },
  restore() { this.saved--; this.at = this.kept.pop() ?? start(); },
  setTransform(...m) { state(this).m = m.length === 6 ? m : start().m; },
  translate(x, y) { const at = state(this); at.m = times(at.m, [1, 0, 0, 1, x, y]); },
  scale(x, y) { const at = state(this); at.m = times(at.m, [x, 0, 0, y, 0, 0]); },
  rotate(a) { const at = state(this), cos = Math.cos(a), sin = Math.sin(a); at.m = times(at.m, [cos, sin, -sin, cos, 0, 0]); },
  beginPath() { this.path = []; },
  rect(x, y, w, h) { (this.path ??= []).push([x, y, x + w, y + h]); },
  // (Only the engine's cut at the ground is needed: one upright rectangle on a canvas that isn't turned.)
  clip() {
    const at = state(this), [one, ...more] = this.path ?? [];
    if (!one || more.length || at.m[1] || at.m[2]) return;
    const p = put(at.m, one[0], one[1]), q = put(at.m, one[2], one[3]);
    at.clip = cut(at.clip ?? [-Infinity, -Infinity, Infinity, Infinity], [p.x, p.y, q.x, q.y]);
  },
  clearRect(x, y, w, h) { plain.clearRect.call(this, x, y, w, h); this.marks = []; },
  fillRect(x, y, w, h) {
    if (!(this.globalAlpha > 0)) return;
    this.colors.add(this.fillStyle);
    const { m, clip } = state(this);
    (this.marks ??= []).push({ m, box: [x, y, x + w, y + h], clip, opacity: opacity(this.fillStyle) });
  },
  // What the other canvas holds, where it's put, as much of it as fits on that canvas.
  drawImage(from, x, y, w = from.width, h = from.height) {
    if (!(this.globalAlpha > 0)) return;
    const { colors, marks = [] } = from.getContext('2d'), { m, clip } = state(this);
    for (const color of colors) this.colors.add(color);
    if (!from.width || !from.height) return;
    const placed = times(m, [w / from.width, 0, 0, h / from.height, x, y]);
    for (const mark of marks) {
      // (Upright on the other canvas, as the engine paints: what is over its edges is cut off. Else all of it stays.)
      let { box, m: own } = mark;
      if (!own[1] && !own[2]) {
        const p = put(own, box[0], box[1]), q = put(own, box[2], box[3]);
        box = cut([p.x, p.y, q.x, q.y], [0, 0, from.width, from.height]);
        if (!some(box)) continue;
        own = [1, 0, 0, 1, 0, 0];
      }
      (this.marks ??= []).push({ m: times(placed, own), box, clip, opacity: mark.opacity });
    }
  },
});

export function painted(ctx, least = 0) {
  const seen = [];
  for (const mark of ctx.marks ?? []) {
    if (!(mark.opacity >= least) || !some(mark.box)) continue;
    let { box, m, clip } = mark, whole = true;
    if (clip && !m[1] && !m[2]) {
      const p = put(m, box[0], box[1]), q = put(m, box[2], box[3]);
      box = cut([p.x, p.y, q.x, q.y], clip); m = [1, 0, 0, 1, 0, 0];
      if (!some(box)) continue;
    } else if (clip) {
      // Turned and cut: all of it counts while a corner shows, but its middle only if that does.
      const out = ({ x, y }) => x <= clip[0] || x >= clip[2] || y <= clip[1] || y >= clip[3], [l, t, r, b] = box;
      if ([[l, t], [r, t], [l, b], [r, b]].every(([x, y]) => out(put(m, x, y)))) continue;
      whole = !out(put(m, (l + r) / 2, (t + b) / 2));
    }
    seen.push({ m, box, size: Math.hypot(m[0], m[1]), opacity: mark.opacity, whole });
  }
  return seen;
}
// (Sideways or up and down, whichever is more, along the edges of what was painted. enough: near enough, stop looking.)
export function nearest(seen, point, enough = 0) {
  let far = Infinity;
  for (const { m, box: [l, t, r, b], size } of seen) {
    const [x, y] = back(m, point);
    far = Math.min(far, Math.max(l - x, x - r, t - y, y - b, 0) * size);
    if (far <= enough) break;
  }
  return far;
}
export const middles = seen => seen.filter(mark => mark.whole).map(({ m, box: [l, t, r, b] }) => put(m, (l + r) / 2, (t + b) / 2));
