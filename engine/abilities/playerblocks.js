// Blocks of its own (the player skins), to build with: soft cushions with a cord sewn round their
// edge, or a picture someone made. me.block is a built-in id or block: followed by a file id. Without
// one they're cut from its own shirt, so a skin from the settings recolors them too.
// Another choice counts for the next block. One that's there stays as it was made,
// so whatever keeps a block remembers its kind (kindOf) and draws it with that.
//
// blockWork() is something built of them, standing where at() says (so it moves along with the
// window it's built on): blocks puff into place, give under a foot, sway if they're stacked high, and
// tumble down when they're let go, bounce, and burst into fluff. It clears itself away, also when
// whoever built it is picked up in the middle: it only has to be let go.
//
// Not an ability itself: playerbridge.js builds with them. Everything of the player skins' own is in
// the player*.js files; only a design's moves name them.

import { buildingBlock } from '../building.js';
import { keeps } from '../lost.js';
import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, easeOut, easeInOut } from '../core.js';
import { handPoint } from '../companion.js';
import { toLab, fromLab, linearToLab, hexToRgb, toLinear } from '../color.js';
import { mainColors } from '../maincolors.js';
import { props } from '../stage.js';
import { surfaceBelow } from '../world.js';
import { evilLook } from '../skins.js';
import { inkAt } from '../ink.js';
import { PLANS } from '../plans.js';
import * as fx from '../particles.js';
import { useGift, putBack } from './playergift.js';

export const LONG = 10, HIGH = 7;   // a block, its pixels
const G = 260;                   // gravity, its pixels per second squared
const POP = 130;                 // ms a block takes to puff up
const SHRINK = 200;              // ms to fold back into its middle
const GIVE = 190, DEEP = 2;      // ms it gives under a foot, and how far (its pixels)
const AWAKE = 700;               // ms it stays awake after that, if it has a face
const FLUFF = ['#FFFDF6', '#F4EEE2', '#E6DDCD'];

// The blocks there are. The plan lists them, with what the menu calls them (a new one goes there and
// into DRAWN). The first one is what it builds with when nobody chose.
export const BLOCKS = Object.entries(PLANS.player.adds.blocks).map(([id, label]) => ({ id, label }));
const resolve = kind => (typeof kind === 'string' && Object.hasOwn(DRAWN, kind) ? kind : buildingBlock(kind) ?? 'own');
export const kindOf = me => resolve(me.block);

// One of its main colors now ('main', 'second' or 'bright': maincolors.js); n: the how manyeth block
// (a rainbow goes on). One it doesn't have (all in one color) is a lighter shade.
const PALE = { second: 'rgba(255,255,255,0.2)', bright: 'rgba(255,255,255,0.42)' };
const lookOf = me => (me.evil ? evilLook(me.design, me.look) : me.look);
export function ownColor(me, part, n = 0) {
  const look = lookOf(me), k = mainColors(look.design || me.design)[part];
  return k ? look.color('@' + k, n * 3, part === 'main' ? 0 : 2, clockNow()) : PALE[part];
}

// Its shirt, row by row in its palette's letters, each with its paint (ink.js): the body from under the head (where the arms are)
// down to the legs. Nothing for a body that isn't drawn like that.
const shirts = new WeakMap();
function shirtOf(design) {
  if (!shirts.has(design)) {
    const { art, arms, palette } = design.body, rows = art && arms?.row > 0 ? art.slice(arms.row) : [];
    shirts.set(design, rows.map((row, r) => [...row].map((k, c) => [k, inkAt(design.body, 'front', c, arms.row + r)]).filter(([k]) => palette[k])).filter(row => row.length > 3));
  }
  return shirts.get(design);
}

// ---------- drawing one ----------
// The cord round its edge, [upper left, lower right]: it stands out from the cloth, lighter on dark
// cloth and darker on light cloth, so a black skin's blocks don't vanish on a dark window. Where the
// color shimmers (a rainbow) it's just light and shade.
const cords = new Map();
function cordOf(cloth) {
  if (cloth[0] !== '#') return ['rgba(255,255,255,0.34)', 'rgba(0,0,0,0.28)'];
  if (!cords.has(cloth)) {
    if (cords.size > 200) cords.clear();
    const [L, A, B] = toLab(cloth), at = l => fromLab([clamp(l, 0, 1), A, B]);
    cords.set(cloth, L < 0.42 ? [at(L + 0.36), at(L + 0.2)] : L > 0.86 ? [at(L - 0.07), at(L - 0.24)] : [at(L + 0.13), at(L - 0.2)]);
  }
  return cords.get(cloth);
}
// The same, but soft: light, cloth and shade less than a tenth of the brightness of white apart. A giant's blocks have it while they
// move fast: a place that a dozen of them pass in a second would get lighter and darker with each one, and with it a large part of the
// screen (WCAG 2.3.1 counts that as flashing).
const hems = new Map(), APART = 0.085;
function hemOf(cloth) {
  const cord = cordOf(cloth);
  if (cloth[0] !== '#') return cord;
  if (!hems.has(cloth)) {
    if (hems.size > 200) hems.clear();
    const all = [cloth, ...cord].map(c => hexToRgb(c).map(v => toLinear(v / 255))), bright = all.map(([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b);
    const k = APART / (Math.max(...bright) - Math.min(...bright));
    hems.set(cloth, k < 1 ? cord.map((_, i) => fromLab(linearToLab(all[0].map((v, j) => lerp(v, all[i + 1][j], k))))) : cord);
  }
  return hems.get(cloth);
}
export const seeThrough = color => color.length === 9 && !/ff$/i.test(color);
const edgesOf = (cloth, soft) => (soft ? hemOf : cordOf)(cloth);
// Soft corners, whatever its size: the body and the cord round it.
const plump = (w, h, color) => [[1, 0, w - 2, h, color], [0, 1, w, h - 2, color]];
const corded = (w, h, [light, shade]) => [[1, 0, w - 2, 1, light], [0, 1, 1, h - 3, light], [w - 1, 1, 1, h - 2, shade], [1, h - 1, w - 2, 1, shade], [0, h - 2, 1, 1, shade]];
// Each: [left, top, width, height, color] painted over each other, w wide and h high in its pixels
// (they're pressed flatter under a foot). mood: 'calm', 'trod' (just now) or 'falls'. cloth: sewn from
// that one color instead (each block of its giant is one of its pixels: playergiant.js), soft: with soft edges.
const plain = (w, h, cloth, soft) => [...plump(w, h, cloth), ...corded(w, h, edgesOf(cloth, soft))];
const DRAWN = {
  // Cut from its shirt, each block from another place on it, so what's on the shirt is on them too.
  own(w, h, me, n, mood, cloth, soft) {
    if (cloth) return plain(w, h, cloth, soft);
    const main = ownColor(me, 'main', n), list = plump(w, h, main), look = lookOf(me), shirt = shirtOf(look.design || me.design), now = clockNow();
    const from = n % 2 ? 5 : 1, tall = shirt.length;
    for (let r = 1; tall && r < h - 1; r++) for (let c = 1; c < w - 1; c++) {
      const row = shirt[Math.min(tall - 1, Math.round((r - 1) * (tall - 1) / Math.max(1, h - 3)))], [k, ink] = row[(c + from) % row.length];
      const over = c < w - 2 || r < h - 2 ? 2 : 1;             // (each reaches under the next, so no seams show when it's turned)
      list.push([c, r, over, over, look.color('@' + k, c + n * 3, r, now, ink)]);
    }
    return [...list, ...corded(w, h, cordOf(main))];
  },
  linen: (w, h, me, n, mood, cloth, soft) => cloth ? plain(w, h, cloth, soft) : [...plump(w, h, '#EFE9DD'), ...corded(w, h, ['#FFFDF7', '#BDB19C'])],
  // A face, fast asleep. Stepped on it wakes up, falling it's wide awake.
  sleepy(w, h, me, n, mood, cloth, soft) {
    const r = h > 5 ? Math.floor((h - 3) / 2) : 1, e = 2, ink = cloth ? edgesOf(cloth, soft)[1] : '#5A4632', list = cloth ? plain(w, h, cloth, soft) : [...plump(w, h, '#FFDC7E'), ...corded(w, h, ['#FFF0BC', '#DFA94A'])];
    for (const c of [e, w - 2 - e]) {
      if (mood === 'calm') list.push([c, r + 1, 2, 1, ink]);
      else list.push([c, r, 2, 2, '#FFFFFF'], [c + (mood === 'falls' ? 0 : 1), r + (mood === 'falls' ? 1 : 0), 1, 1, ink]);
    }
    if (!cloth) list.push([e - 1, r + 2, 1, 1, '#FF9A85'], [w - e, r + 2, 1, 1, '#FF9A85']);
    if (mood !== 'calm') list.push([w / 2 - 1, r + 2, 2, mood === 'falls' ? Math.max(1, Math.min(2, h - r - 3)) : 1, ink]);
    return list;
  },
  // A little box, taped shut, with a heart on it.
  parcel(w, h, me, n, mood, cloth, soft) {
    const x = w - 4, [light, shade] = cloth && soft ? hemOf(cloth) : ['rgba(255,255,255,0.35)', 'rgba(0,0,0,0.26)'];
    return [[0, 0, w, h, cloth || '#D9A469'], [4, 0, 2, h, cloth ? edgesOf(cloth, soft)[0] : '#F0D9A8'], [0, 0, w, 1, light], [w - 1, 1, 1, h - 1, shade], [0, h - 1, w - 1, 1, shade],
      ...(h > 5 && !cloth ? [[x, 2, 1, 1, '#DB4B45'], [x + 2, 2, 1, 1, '#DB4B45'], [x, 3, 3, 1, '#DB4B45'], [x + 1, 4, 1, 1, '#DB4B45']] : [])];
  },
};

// One transparent picture for each whole height, so a turn never opens seams between squares.
let tiles = new WeakMap();
keeps(() => { tiles = new WeakMap(); });
function tile(block, h) {
  if (!tiles.has(block)) tiles.set(block, []);
  const heights = tiles.get(block);
  if (heights[h]) return heights[h];
  const canvas = document.createElement('canvas');
  canvas.width = LONG;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  for (let r = 0; r < h; r++) {
    const row = block.rows[Math.round((HIGH - 1) * r / (h - 1))];
    for (let c = 0; c < LONG; c++) if (row[c] !== '.') {
      ctx.fillStyle = block.colors[row[c]];
      ctx.fillRect(c, r, 1, 1);
    }
  }
  heights[h] = canvas;
  return canvas;
}

// A block of me's standing on the point (x, y) on screen (the middle of its lower edge), `size`
// times as big, turned by `rot` round its middle, pressed `flat` pixels flatter (less than 0: fatter).
// kind: what it was made as; of: a friend whose block this is, in that one's own colors whatever me builds
// with; cloth: in that one color, soft: with soft edges, square: the corners of it that aren't round ([-1 or 1, -1 or 1], left and up are -1);
// ctx: onto another canvas.
export function drawBlock(me, x, y, { size = 1, rot = 0, flat = 0, n = 0, mood = 'calm', kind = me.block, of = null, cloth = null, soft = false, square = [], ctx = env.ctx } = {}) {
  if (!(size > 0)) return;
  const what = of ? 'own' : resolve(kind), custom = typeof what === 'object' && !cloth;
  const h = clamp(HIGH - flat, 3, HIGH + 3), u = me.s * size, w = LONG * u;
  ctx.save();
  if (rot) { ctx.translate(x, y - (HIGH / 2) * u); ctx.rotate(rot); ctx.translate(0, (HIGH / 2) * u); } else ctx.translate(Math.round(x - w / 2) + w / 2, Math.round(y));
  if (custom) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tile(what, Math.round(h)), -w / 2, -h * u, w, h * u);   // (as high as it has to be: a stack has no gaps)
  } else {
    // (See-through cloth, soft: even all over, or it would be darker wherever two pieces overlap. Twice, as strong as the middle of a crisp one.)
    const list = soft && seeThrough(cloth) ? [[0, 0, LONG - 1, h, cloth], [0, 0, LONG - 1, h, cloth]]
      : [...square.map(([x, y]) => [x < 0 ? 0 : LONG - 1, y < 0 ? 0 : h - 1, 1, 1, cloth]), ...DRAWN[typeof what === 'string' ? what : 'linen'](LONG, h, of || me, n, mood, cloth, soft)];
    for (const [c, r, cw, ch, color] of list) {
      ctx.fillStyle = color;
      ctx.fillRect(c * u - w / 2, (r - h) * u, cw * u, ch * u);
    }
  }
  ctx.restore();
}

// One under its arm (`arm` of what this gives: it can change hands), as long as `shown` is true.
export function blockInHand(me, arm = 'R', size = 0.6) {
  const prop = { kind: 'block', owner: me, shown: true, arm, drawFront() {
    if (!prop.shown) return;
    const h = handPoint(me, prop.arm);
    drawBlock(me, h.x, h.y + 1.5 * me.s, { size });
  } };
  props.add(prop);
  return prop;
}

// ---------- something built of them ----------
// A stack `rise` of its pixels high, from the ground up: each block's top edge and the room below it.
// The lowest makes up for what whole blocks don't: flatter, or a little fatter instead of a sliver more.
export function stackOf(rise) {
  const n = Math.ceil(rise / HIGH - 0.4), tops = Array.from({ length: n }, (_, k) => rise - (n - 1 - k) * HIGH);
  return tops.map((top, k) => ({ top, low: k ? HIGH : top }));
}

// at(): the screen point the work stands on. Its blocks are placed in its builder's pixels from
// there: put(x, top), the middle of the block across and its top edge upward. list: those there are, in the order they were put down.
// Bound to a ledge, it goes with its builder or the ledge, whichever goes first.
export function blockWork(me, at, { on = null } = {}) {
  const s = me.s, list = [], gift = 1 + Math.floor(Math.random() * 3);   // (one of the first few is a friend's, if it was given one)
  let last = clockNow(), count = 0;
  const work = { kind: 'blocks', owner: on ? me : null, sway: 0, list,
    // How far something `up` pixels above the ground sways to the side now (a high stack: sway 1).
    swayAt: up => (work.sway ? work.sway * Math.min(3, (Math.max(0, up) / 55) ** 1.6) * Math.sin(clockNow() / 190) : 0) };

  // low: so many of its pixels there are below its top (it's squeezed in there, or swells a little).
  work.put = (x, top, { low = HIGH } = {}) => {
    const b = { x, top, kind: kindOf(me), squeezed: HIGH - Math.max(3, low), n: count++, born: clockNow(), trod: -Infinity };
    if (b.n === gift) b.of = useGift(me, work);
    list.push(b);
    return b;
  };
  // Stepped on, it gives; dip(): how far its top is down just now, its pixels.
  work.tread = b => {
    if (!b || clockNow() - b.trod <= GIVE) return;
    b.trod = clockNow();
    if (b.of && !b.liked) { b.liked = true; const q = foot(b); fx.heart(q.x, q.y - (HIGH + 1) * s, s); }
  };
  work.dip = b => { const t = b ? (clockNow() - b.trod) / GIVE : 1; return t < 1 ? Math.round(DEEP * Math.sin(t * Math.PI)) : 0; };
  // place: a function (block) => { x, y, rot } for where one stands (the middle of its lower edge on
  // screen, and how it's turned), once what's built isn't upright any more (a tower tipping over).
  const foot = b => { if (work.place) return work.place(b); const o = at(); return { x: o.x + (b.x + work.swayAt(b.top)) * s, y: o.y - (b.top - HIGH + b.squeezed) * s }; };
  // Comes loose: it flies off (its pixels per second) and falls, turning, onto what's below it.
  work.loosen = (b, { vx = rand(-6, 6), vy = 0, spin = rand(-3, 3) } = {}) => {
    if (b.loose) return;
    const q = foot(b);
    if (b.of) { Object.assign(b, { loose: true, home: clockNow(), x: q.x, y: q.y }); return; }   // (that one isn't let fall)
    Object.assign(b, { loose: true, x: q.x, y: q.y, vx: vx * s, vy: vy * s, spin, rot: q.rot || 0, hits: 0, hit: -Infinity });
    b.ground = surfaceBelow(q.x, q.y - 3 * s).g.y;
  };
  // One of them is gone, at once.
  work.take = b => { if (list.includes(b)) list.splice(list.indexOf(b), 1); };
  work.clear = () => { list.length = 0; putBack(me, work); props.delete(work); };
  // Lets go of all of it, one block after the other, `every` ms apart, in the order they were put
  // down (or the other way round). Shrinking in place: when the last one will be gone.
  work.letGo = ({ every = 45, after = 0, backward = false, shrink = false } = {}) => {
    const rest = list.filter(b => !b.loose && b.goes === undefined);
    if (backward) rest.reverse();
    rest.forEach((b, i) => {
      b.goes = clockNow() + after + i * every;
      if (shrink) b.shrinks = true;
    });
    work.done = true;
    if (shrink) return rest.length ? rest.at(-1).goes + SHRINK : 0;
  };

  work.draw = now => {
    if (on && !on.geom()) return work.clear();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const b of [...list]) {
      if (b.shrinks && now >= b.goes + SHRINK) {
        work.take(b);
        if (b.of) putBack(me, work);
        continue;
      }
      if (!b.shrinks && b.goes !== undefined && !b.loose && now >= b.goes) work.loosen(b);
      if (b.home !== undefined) {
        // Back into its pocket, for next time.
        const t = clamp((now - b.home) / 520, 0, 1), k = t * t * (3 - 2 * t);
        if (t === 1) { list.splice(list.indexOf(b), 1); putBack(me, work); fx.star(me.x, me.y - 6 * s, 300); continue; }
        drawBlock(me, b.x + (me.x - b.x) * k, b.y + (me.y - 4 * s - b.y) * k - 4 * 12 * s * t * (1 - t), { size: 1 - 0.65 * k, rot: t * Math.PI * 2, n: b.n, of: b.of });
        continue;
      }
      if (b.loose) {
        b.vy += G * s * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.spin * dt;
        if (b.y >= b.ground) {
          b.y = b.ground;
          if (++b.hits > 2 || b.vy < 26 * s) { burst(me, b); list.splice(list.indexOf(b), 1); continue; }
          b.hit = now; b.vy *= -0.46; b.vx *= 0.7; b.spin *= -0.6;
        }
        drawBlock(me, b.x, b.y, { rot: now - b.hit < 70 ? 0 : b.rot, flat: now - b.hit < 70 ? 2 : 0, n: b.n, kind: b.kind, mood: 'falls' });
        continue;
      }
      // Puffing up into place: a little too fat for a moment, then it sits.
      const q = foot(b), t = clamp((now - b.born) / POP, 0, 1);
      let size = t < 1 ? 0.3 + 0.7 * easeOut(t) + 0.2 * Math.sin(t * Math.PI) : 1;
      if (b.shrinks && now > b.goes) size *= 1 - easeInOut((now - b.goes) / SHRINK);
      drawBlock(me, q.x, q.y - (1 - size) * (HIGH / 2) * s, { size, rot: q.rot, flat: b.squeezed + work.dip(b), n: b.n, kind: b.kind, mood: now - b.trod < AWAKE ? 'trod' : 'calm', of: b.of });
    }
    if (work.done && !list.length) props.delete(work);
  };
  props.add(work, me);
  return work;
}

// It bursts: fluff everywhere, floating down (n bits of it). lives: how long one is seen, at least and at most (ms).
export function burst(me, { x, y }, n = 9, { lives = [420, 900], ...more } = {}) {
  const s = me.s;
  for (let k = 9 - n; k < 9; k++) {
    fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y: y - rand(1, 5) * s, vx: rand(-11, 11) * s, vy: -rand(5, 15) * s, g: 20 * s, life: rand(...lives),
      size: rand(0.7, 1.4), color: k < 7 ? FLUFF[k % 3] : ownColor(me, k < 8 ? 'main' : 'second'), wobble: true, fade: 1, ...more });
  }
}
