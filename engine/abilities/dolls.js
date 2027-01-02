// The dolls inside (Matryoshka): each opens at its waist, and there's a smaller one in it, down to Pip, who
// doesn't open. Here is all four of them drawn and moved, for its moves (nestopen, playwooden, findpip, leapin,
// lidtrap). The big one is the companion itself, in its skin and its hat; the others are the looks "first",
// "second" and "third" of its design. Not an ability itself.
//
//   const set = dollsOf(me);                                   // a prop; it itself isn't drawn meanwhile
//   await score(g, [...set.out(1, 0, SPOT[1]), ...])           // the first one jumps out and lands there
//   set.done();                                                // as it was, all of them inside

import { clockNow } from '../clock.js';
import { animate, clamp, lerp, rand, easeOut } from '../core.js';
import { buildCompanion } from '../rig.js';
import { evilLook } from '../skins.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { inkAt } from '../ink.js';
import { designOf, drawTurned } from './weapons.js';

// Of each doll: how wide it is, the rows of its lid and of its lower half, and where its eyes are (a cell each,
// `tall` high). The big one's are its design's own.
const DOLLS = [
  { w: 11, up: 8, low: 7 },
  { w: 9, up: 7, low: 5, eyes: [2, 6], row: 3, tall: 2, look: 'first' },
  { w: 7, up: 4, low: 5, eyes: [2, 4], row: 1, tall: 2, look: 'second' },
  { w: 5, up: 6, low: 0, eyes: [1, 3], row: 2, tall: 1, look: 'third', turns: true },      // (so small that it turns its head to look)
];
export const PIP = 3;
export const tallOf = i => DOLLS[i].up + DOLLS[i].low;
export const wideOf = i => DOLLS[i].w;
// In a row by size: where each stands, its pixels from the middle of the big one. ROW: how far that goes.
export const SPOT = [0, 12, 22, 30], ROW = 27;
const HIGH = [0, 11, 10, 12];             // how high each jumps when it gets out (its pixels)

// Parts of a scene that overlap: [at (ms), ms, part(0..1)], each part called every frame while it's on, and with 1 at its end.
export async function score(g, parts) {
  const all = Math.max(...parts.map(([at, ms]) => at + ms)), over = new Set();
  await animate(all, g, t => {
    for (const q of parts) {
      const [at, ms, part] = q, u = (t * all - at) / ms;
      if (u < 0 || over.has(q)) continue;
      if (u >= 1 || t >= 1) over.add(q);
      part(clamp(over.has(q) ? 1 : u, 0, 1));
    }
  });
}

// A small doll's pixels, from its feet: its lid, the rest, and its eyes looking that way.
function kidArt(design, i, eyes) {
  const { w, up, eyes: at, row, tall, look, turns } = DOLLS[i], art = design.body.variants[look].art, c0 = -Math.floor(w / 2), H = art.length;
  const px = art.flatMap((line, r) => [...line].flatMap((ch, c) => (ch === '.' ? [] : [[c + c0, r - H, '@' + ch, inkAt(design.body, `front.${look}`, c, r)]])));
  const [a, b] = eyes === 'left' ? [at[0] - (turns ? 1 : 0), at[1] - 1] : eyes === 'right' ? [at[0] + 1, at[1] + (turns ? 1 : 0)] : at, shut = eyes === 'closed';
  const dy = eyes === 'up' ? -1 : 0, rows = shut ? [tall - 1] : [...Array(tall).keys()];
  const on = rows.flatMap(k => [a, b].map(c => [c + c0, row + k + dy - H, shut && tall === 1 ? '@h' : '@K']));
  return { up: [...px.filter(q => q[1] < up - H), ...on], low: px.filter(q => q[1] >= up - H) };
}
// The big one's, hat and all.
function bigArt(me, look, design, eyes) {
  const rig = buildCompanion(design, { ...me.pose, eyes, variant: null, legs: 'none', nod: 0, sit: false, blink: eyes === 'closed', breath: false,
    outfit: me.outfit, eyeColors: look.eyes, extra: look.extra, view: 'front', face: 1, ...me.shapes.normal }, clockNow());
  const px = rig.layers?.length ? rig.layers.filter(l => l.px).flatMap(l => l.px) : rig.px;
  return { up: px.filter(q => q[1] < -DOLLS[0].low), low: px.filter(q => q[1] >= -DOLLS[0].low) };
}
// Looking into an open one: the dark inside, and its rim.
const hollow = i => { const { w, low } = DOLLS[i], half = Math.floor(w / 2) - (i < 2 ? 2 : 1), n = 2 * half + (w % 2); return [...Array(n).keys()].map(c => [c - half, -low - 1, c === 0 || c === n - 1 ? '@r' : '@k']); };

const latest = new WeakMap();             // companion -> its dolls now (a move cut short lets go of older ones a moment later)

export function dollsOf(me, smooth = false) {
  // It itself is still there (it can be clicked, and speaks), only not seen while its dolls are. A light on it from
  // elsewhere (a blow in a duel) falls on them.
  let light = null;
  const unseen = c => (props.has(set) ? '#00000000' : c), hide = () => { if (me.tint !== unseen) { light = me.tint; me.tint = unseen; } };
  // Each: x, y (its feet, from the big one's, in its pixels; up is less), lid (how far that is up), rot, eyes.
  // home: it's in the next bigger one. behind: on its way out of that one or into it, so its front hides it.
  // on: it stands on that one's head.
  const list = DOLLS.map((_, i) => ({ x: 0, y: 0, lid: 0, rot: 0, eyes: 'center', home: i > 0, behind: null, on: null }));
  const at = i => {
    const q = list[i];
    if (q.home) { const p = at(i - 1); return { x: p.x, y: p.y - 1 }; }
    if (q.on !== null) { const p = at(q.on); return { x: p.x + q.x, y: p.y - tallOf(q.on) - list[q.on].lid + q.y }; }
    return { x: q.x, y: q.y };
  };
  const set = { kind: 'dolls', owner: me, list, at, base: null, apart: null, drawFront(now) {
    hide();
    const look = me.evil ? evilLook(me.design, me.look) : me.look, design = designOf(me), s = me.s, base = set.base?.() ?? { x: me.x, y: me.y - me.jump };
    const put = (px, q, p, dy = 0) => {
      const X = base.x + p.x * s, Y = base.y + (p.y - dy) * s;
      if (q.rot) drawTurned(px, X + s / 2, Y + s / 2, s, q.rot, look, now); else blit(px, X, Y, s, now, look, light);
    };
    const draw = i => {
      const q = list[i], p = at(i), art = i ? kidArt(design, i, q.eyes) : bigArt(me, look, design, q.eyes), open = q.lid > 0 || (i === 0 && !!set.apart);
      if (open) put(hollow(i), q, p);
      for (let k = i + 1; k < list.length; k++) if (list[k].behind === i || (open && k === i + 1 && list[k].home)) draw(k);
      put(art.low, q, p);
      if (open && i === 0 && set.apart) return;
      put(art.up, q, p, smooth ? q.lid : Math.round(q.lid));
    };
    // (The one that's on another's head after it.)
    for (const i of [0, 1, 2, 3]) if (!list[i].home && list[i].behind === null) draw(i);
    // The big one's lid off on its own (lidtrap): where its lower edge is, turning round its middle.
    if (set.apart) {
      const q = set.apart, { low, up } = DOLLS[0], px = bigArt(me, look, design, list[0].eyes).up.map(([c, r, tag, ink]) => [c, r + low + up / 2, tag, ink]);
      drawTurned(px, base.x + (q.x + 0.5) * s, base.y + (q.y - up / 2 + 0.5) * s, s, q.rot, look, now);
    }
  } };

  // ---------- parts of a scene (score) ----------
  const s = () => me.s, screen = p => { const b = set.base?.() ?? { x: me.x, y: me.y - me.jump }; return { x: b.x + p.x * s(), y: b.y + p.y * s() }; };
  // Its lid pops up that high, or comes down again: clop.
  set.lidUp = (i, t, high, ms = 170) => [t, ms, u => { list[i].lid = high * easeOut(u); }];
  set.lidDown = (i, t, ms = 190) => { let from = null; return [t, ms, u => { from ??= list[i].lid; list[i].lid = from * (1 - u * u); if (u >= 1) set.clop(i); }]; };
  // Clop: bits of dust where the two halves meet, and a blink.
  set.clop = i => {
    const p = at(i), q = screen({ x: p.x, y: p.y - DOLLS[i].low });
    for (const d of [-1, 1]) for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: q.x + d * (DOLLS[i].w / 2 + 0.5) * s(), y: q.y, vx: d * rand(4, 9) * s(), vy: -rand(0, 4) * s(), g: 20 * s(), life: 260, size: 0.6, color: k ? '#E9BE85' : '#F6E3C5', shrink: true });
  };
  // A jump from where it is to (x, y), `high` over the higher end. Out of the one it's in: straight up first.
  set.leap = (i, t, x, y, { high = 5, ms = 320, spin = 0, land = null } = {}) => {
    let from = null, out = null;
    return [t, ms, u => {
      const q = list[i];
      if (!from) { from = at(i); out = q.home || q.behind !== null ? (q.behind ?? i - 1) : null; q.home = false; q.on = null; q.behind = out; }
      const top = Math.min(from.y, y) - high, a = Math.sqrt(from.y - top), b = Math.sqrt(y - top), v = u * (a + b) - a;      // (thrown: as fast down as up)
      q.y = top + v * v;
      q.x = lerp(from.x, x, out === null ? u : clamp((u - 0.22) / 0.78, 0, 1));
      q.rot = spin * u;
      if (out !== null && q.y < at(out).y - DOLLS[out].low) { q.behind = null; }
      if (u >= 1) { q.x = x; q.y = y; q.rot = spin; q.behind = null; land?.(); }
    }];
  };
  // Out it comes: the lid of the one it's in, the jump, the lid again.
  set.out = (i, t, x) => { const p = i - 1, h = tallOf(i) + HIGH[i] - DOLLS[p].low + 3; return [set.lidUp(p, t, h), set.leap(i, t + 110, x, 0, { high: HIGH[i], ms: 430 }), set.lidDown(p, t + 430, 210)]; };
  // A jump into doll p, which is open: over its rim and down inside.
  set.into = (i, p, t, { high = 4, ms = 380 } = {}) => {
    let from = null;
    return [t, ms, u => {
      const q = list[i], to = at(p);
      if (!from) { from = at(i); q.home = false; q.on = null; }
      const y1 = to.y - 1, top = Math.min(from.y, to.y - DOLLS[p].low) - high, a = Math.sqrt(from.y - top), b = Math.sqrt(y1 - top), v = u * (a + b) - a;
      q.y = top + v * v; q.x = lerp(from.x, to.x, clamp(u / 0.72, 0, 1)); q.rot = 0;
      q.behind = u > 0.72 || (v > 0 && q.y > to.y - DOLLS[p].low) ? p : null;
      if (u >= 1) { q.behind = null; if (p === i - 1) { q.home = true; q.x = q.y = 0; } else q.behind = p; }
    }];
  };
  // In it goes, with the lid.
  set.in = (i, t) => { const p = i - 1, h = tallOf(i) + 7; return [set.lidUp(p, t, h), set.into(i, p, t + 130), set.lidDown(p, t + 480, 200)]; };
  // Little hops on the spot, n of them.
  set.hops = (i, t, n = 1, high = 2, ms = 220) => { let y0 = null; return [t, ms * n, u => { y0 ??= list[i].y; list[i].y = y0 - high * Math.abs(Math.sin(Math.PI * n * u)); if (u >= 1) list[i].y = y0; }]; };
  // A shake: it's knocked from inside or outside.
  set.rattle = (i, t, ms = 220, much = 0.05) => [t, ms, u => { list[i].rot = u >= 1 ? 0 : Math.sin(u * Math.PI * 4) * much; }];
  // Its eyes, from t on.
  set.eyes = (i, t, eyes) => [t, 1, () => { list[i].eyes = eyes; }];
  set.look = eyes => { for (const q of list) q.eyes = eyes; };
  // The way out for all of them, one out of the other, to that side, and back in, the smallest first. Each: how long it takes.
  set.allOut = (side, t = 0) => [1, 2, 3].flatMap(i => set.out(i, t + (i - 1) * 560, side * SPOT[i]));
  set.allIn = (t = 0) => [3, 2, 1].flatMap(i => set.in(i, t + (3 - i) * 640));

  set.screen = screen;
  set.done = () => { props.delete(set); if (latest.get(me) === set) latest.delete(me); if (me.tint === unseen) me.tint = smooth ? light : null; };
  latest.set(me, set);
  props.add(set);
  hide();
  return set;
}
