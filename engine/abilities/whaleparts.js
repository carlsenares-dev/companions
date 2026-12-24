// Parts for Moby Dock's moves: its nine containers one by one (they're part of its drawing, so a move that takes
// them off its back shows it in its look "bare" and draws them itself, exactly where they were), a container of any
// size, and the gull that lives on whatever has just been built. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, animate, easeInOut, lerp } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite, mirror } from '../pixels.js';
import * as fx from '../particles.js';
import { keeps } from '../lost.js';

export const DUST = ['#E9E2D8', '#D8CFC2'];
export const SEA = ['#FFFFFF', '#D9F3FD', '#9EDCF5', '#62C4EC', '#2B9FD6'];

// Its cargo as it's stacked, the lowest row first: the letter of each container (its shade is the small letter) and
// its top left square in the drawing. Each is two squares wide and two high.
export const CARGO = [['Q', 5, 6], ['R', 8, 6], ['S', 11, 6], ['U', 14, 6], ['V', 17, 6], ['X', 7, 3], ['Y', 10, 3], ['Z', 13, 3], ['O', 7, 0]]
  .map(([k, c, r]) => ({ light: '@' + k, dark: '@' + k.toLowerCase(), at: [c, r] }));

// Where a container has its place on its back: the middle of its lower edge on screen (while it floats level).
export function placeOf(me, { at: [c, r] }) {
  const p = pointOf(me, [c + 0.5, r + 0.5]);
  return { x: p.x, y: p.y + me.s };
}

// A container w by h squares, from the middle of its lower edge: small ones as in the drawing, larger ones with a rail
// along the top and ribs. (Each made once: they're drawn every frame.)
const MADE = new Map();
export function boxPx(w, h, light, dark) {
  const key = [w, h, light, dark].join(), known = MADE.get(key);
  if (known) return known;
  const px = [], left = -Math.floor(w / 2);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) px.push([left + c, r - h, h < 3 ? (r ? dark : light) : r === 0 ? light : r === h - 1 || c % 2 ? dark : light]);
  MADE.set(key, px);
  return px;
}
// One drawn at x, y (the middle of its lower edge), turned about its own middle.
export function drawBox(box, s, now, look) {
  const { x, y, w = 2, h = 2, light, dark, turn = 0 } = box, half = (h * s) / 2;
  turnedAbout(x, y - half, (w + h) * s, turn, (X, Y) => blit(boxPx(w, h, light, dark), X, Y + half, s, now, look));
}

// Whatever paint(x, y) draws round the point (x, y), up to `reach` screen pixels away from it, turned about that point:
// drawn upright first and then turned as a whole, so no lines show between its squares. (The canvas for that only ever
// grows.)
const spare = document.createElement('canvas'), its = spare.getContext('2d');
keeps(() => { spare.width = 0; });
export function turnedAbout(x, y, reach, turn, paint) {
  if (Math.abs(turn) < 0.001) { paint(Math.round(x), Math.round(y)); return; }
  const ctx = env.ctx, R = Math.ceil(reach), dpr = window.devicePixelRatio || 1;
  const size = Math.ceil(2 * R * dpr);
  if (Math.min(spare.width, spare.height) < size) spare.width = spare.height = size;
  its.setTransform(dpr, 0, 0, dpr, 0, 0); its.clearRect(0, 0, spare.width / dpr, spare.height / dpr);
  env.ctx = its;
  try { paint(R, R); } finally { env.ctx = ctx; }
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(turn);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(spare, -R, -R, spare.width / dpr, spare.height / dpr);
  ctx.restore();
}

// Containers it has let go of, as a prop: boxes is the list of drawBox's boxes, each with a `hidden` of its own.
// `clip()`: the height nothing shows under (the water they float in), or null.
export function boxesProp(me, boxes, { front = false, clip = null } = {}) {
  const draw = now => {
    const ctx = env.ctx, line = clip?.();
    ctx.save();
    if (line != null) { ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, line + 1e5); ctx.clip(); }
    for (const b of boxes) if (!b.hidden) drawBox(b, b.s ?? me.s, now, me.look);
    ctx.restore();
  };
  const prop = { kind: 'cargo', owner: me, boxes, alpha: 1, [front ? 'drawFront' : 'draw']: draw };
  props.add(prop);
  return prop;
}

// Something heavy has come down on it: it dips and comes up again.
export async function dip(g, by = 0.9, ms = 240) {
  const me = g.me;
  await animate(ms, g, t => { me.jump = -Math.sin(t * Math.PI) * by * me.s; });
  me.jump = 0;
}

// ---------- the gull ----------
const GULL_COLORS = { w: '#FFFFFF', g: '#A9B6C3', d: '#6E7C8A', k: '#22282E', o: '#F2A23A', f: '#E58A2B' };
const gull = art => sprite(art, GULL_COLORS, -5, -7);
const GULL = {
  sit: gull(`
.....www..
....wwkw..
....wwwwoo
gggggwww..
dgggggww..
.dwwwww...
...f.f....
`),
  call: gull(`
.....ww..o
....wwkwo.
....wwwwoo
gggggwww..
dgggggww..
.dwwwww...
...f.f....
`),
  up: gull(`
..dg......
..ggg.....
...ggg.ww.
dwwwggwwkw
..wwwwwwwoo
....www...
..........
`),
  down: gull(`
..........
.......ww.
dwwwwwwwkw
..wggwwwwoo
...ggww...
..ggg.....
..dg......
`),
};
const HAT = sprite(`
...a...
..ata..
.attta.
aaaaaaa
`, { a: '#FFE08A', t: '#EDBE4E' }, -3, -4);
export const paperHat = (x, y, s, now) => blit(HAT, x, y, s, now, null);

// A gull as a prop at x, y (its feet): `look` one of the four above, or null for beating its wings; `dir` the way it
// faces; `hat` puts a paper hat on it.
export function gullProp(me, at) {
  const bird = { kind: 'gull', owner: me, x: at.x, y: at.y, dir: 1, look: null, hat: false, alpha: 1, turn: 0, drawFront(now) {
    const art = GULL[bird.look] || GULL[Math.floor(now / 110) % 2 ? 'up' : 'down'], s = me.s;
    turnedAbout(bird.x, bird.y, 14 * s, bird.turn, (x, y) => {
      blit(bird.dir < 0 ? mirror(art) : art, x, y, s, now, null);
      if (bird.hat) paperHat(x + bird.dir * 1.5 * s, y - 6 * s, s, now);
    });
  } };
  props.add(bird);
  return bird;
}
// It flies from where it is to `to()` (read as it goes) in a shallow arc, `lift` squares high.
export async function gullFlies(g, bird, to, ms, lift = 4) {
  const x0 = bird.x, y0 = bird.y, s = g.me.s;
  bird.look = null;
  await animate(ms, g, t => {
    const end = to(), k = easeInOut(t);
    bird.dir = Math.sign(end.x - x0) || bird.dir;
    bird.x = lerp(x0, end.x, k); bird.y = lerp(y0, end.y, k) - 4 * lift * s * t * (1 - t) + Math.sin(clockNow() / 110 * Math.PI) * 0.4 * s;
  });
}

// Drops thrown up from the sea at x, y.
export function spray(me, x, y, n, speed = 26, wide = 1) {
  const s = me.s;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() * 2 - 1) * wide, v = (0.45 + 0.55 * Math.random()) * speed * s;
    fx.emit({ kind: 'square', x: x + (Math.random() * 4 - 2) * s, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 70 * s, life: 480 + Math.random() * 380,
      size: 0.5 + Math.random() * 0.45, color: SEA[Math.floor(Math.random() * 4)], fade: 1 });
  }
}

// ---------- a piece of sea ----------
// Water on a surface, in front of whoever is in it. at(): { x, y, lo, hi } on screen, its middle on the surface and the
// ends it keeps between, read as it's drawn (null: not there any more). Live: w (how far it reaches to either side,
// its squares), high (how deep it is, over the edge), swell (how high its waves go) and flow (how far they've gone by).
export function seaProp(me, at, { w = 0, high = 2, swell = 0.6 } = {}) {
  const sea = { kind: 'sea', owner: me, alpha: 0.9, w, high, swell, flow: 0, drawFront(now) {
    const q = at();
    if (!q || sea.w < 0.5) return;
    const ctx = env.ctx, s = me.s, X = Math.round(q.x), Y = Math.round(q.y), W = Math.round(sea.w);
    for (let c = -W; c < W; c++) {
      if (X + c * s < q.lo - 1 || X + (c + 1) * s > q.hi + 1) continue;
      const end = Math.min(W - Math.abs(c + 0.5), (X - q.lo) / s + c + 0.5, (q.hi - X) / s - c - 0.5);    // (lower towards its ends)
      const rows = Math.round(waterAt(sea, c, now) * Math.min(1, end / 4 + 0.15));
      for (let r = 0; r < rows; r++) {
        const deep = rows - 1 - r;                                       // (0: the top row)
        ctx.fillStyle = SEA[deep === 0 ? (((c + Math.floor(now / 180 + sea.flow)) % 5) + 5) % 5 ? 1 : 0 : deep === 1 ? 2 : deep < 4 ? 3 : 4];
        ctx.fillRect(X + c * s, Y - (r + 1) * s, s, s);
      }
    }
  } };
  props.add(sea);
  return sea;
}
// How high the water stands `c` squares from its middle just now.
export const waterAt = (sea, c, now) => Math.max(0, sea.high + sea.swell * (Math.sin((c + sea.flow) * 0.22 - now / 330) + 0.3 * Math.sin((c + sea.flow) * 0.8 + now / 190)));
