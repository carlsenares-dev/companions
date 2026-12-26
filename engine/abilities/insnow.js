// In lying snow: what a companion's own way with it (`snow` in its ability: abilities.js) does to it where it stands. Not an ability itself.
// The snow is the weather's, known only through hooks.weather, which isn't there on every host: without any, nothing is taken or put, and the
// same scene plays with the little snow it brings along (drift in snowdive.js).
//
//   const snow = snowUnder(g);        it stands up for it; null without ground under it
//   snow.lies                         it stands in snow, a unit deep or more (as this was called: switched off, the picture stays for a while)
//   snow.room(dir, most, half)        how far it can go that way; `half` of its pixels to either side of its middle stay on its ground, with what it pushes along
//   snow.dig(x1, x2, { to: 1 })       the snow between two places down to one unit (`most`: so much of each column at most); how much that was
//   snow.fling(units, x, { dir: 1 })  that much thrown up at x: it comes down over there, and what fits stays
//   const heap = snow.heap(x)         without any snow: a drift of its own there, `heap.w` of its pixels wide and `heap.off` page pixels off that place; in real snow null
//   snow.above(x)                     how far over the ground what lies on the snow there is, a unit into what is drawn of it
//   snow.wades(4)                     up to four rows of it are in front of it from now on, until wades(0) or its run ends
//
// Lengths on the ground are page pixels, the snow's are its units (env.S). The ground is the one it stood on at the start, wherever that is now; what it
// remembers of a place on it is a distance from its left end.
import { later } from '../clock.js';
import { env, animate, pick, rand } from '../core.js';
import { baseOf, onScreen, standHere } from '../companion.js';
import { hooks } from '../hooks.js';
import * as world from '../world.js';
import * as fx from '../particles.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { footing, placeOn } from './footing.js';
import { headTop } from './ontop.js';
import { SNOW } from './snowball.js';
import { drift, driftPx } from './snowdive.js';
import { flake } from './snowfall.js';

// Whether it is snowing or snow lies under it: weather that somebody who foretells or fears another one had better look at.
export const isSnowy = ({ anchor, x }) => !!hooks.weather?.falling?.() || (!!anchor && hooks.weather?.depthAt?.(baseOf(anchor), x) > 0);

export function snowUnder(g) {
  const { me } = g;
  standHere(me);
  const ledge = me.anchor && baseOf(me.anchor);
  if (!ledge?.geom()) return null;
  const S = env.S, deep = x => hooks.weather?.depthAt?.(ledge, x) ?? 0;
  const left = () => ledge.geom()?.x1 ?? null;
  const columns = (x1, x2, each) => { for (let x = Math.min(x1, x2) + S / 2; x < Math.max(x1, x2); x += S) each(x); };

  // Where all of it stays on this ground, on the screen and in what shows of it, `most` page pixels on at the farthest. (`half` of its pixels to either side of its middle.
  // Where it stands already it may stand, also with a foot over the end.)
  function room(dir, most, half = me.shapes.side.bw / 2 + 2) {
    const q = ledge.geom(), side = half * me.s, end = Math.min(q.x2, ledge === world.FLOOR ? world.castleLeft() : env.W);
    const [from, to] = onScreen(me, me.s, Math.max(q.x1, 0) + side, end - side), lo = Math.min(from, me.x), hi = Math.max(to, me.x), wins = world.windowList();
    const stays = x => x >= lo && x <= hi && world.visibleOn(ledge, x, q.y, me.s, wins) && (ledge !== world.FLOOR || world.restsOnFloor(x - side, x + side));
    let far = 0;
    while (far < most && stays(me.x + dir * Math.min(most, far + S))) far = Math.min(most, far + S);
    return far;
  }
  function dig(x1, x2, { to = 0, most = Infinity } = {}) {
    let units = 0;
    columns(x1, x2, x => { const more = Math.min(most, deep(x) - to); if (more > 0) units += hooks.weather.take(ledge, x, more); });
    return units;
  }
  // So much more on the columns between two places, the same on each: what doesn't fit is gone.
  function strew(units, x1, x2) {
    const n = Math.max(1, Math.round(Math.abs(x2 - x1) / S));
    if (units > 0) for (let i = 0; i < n; i++) hooks.weather?.put?.(ledge, Math.min(x1, x2) + (i + 0.5) * S, units / n);
  }
  // `n` lumps fly `far` of its pixels to that side (0: to both) and `high` up, from `y`. (Without any units they are only to look at.)
  function fling(units, x, { dir = 0, far = [4, 14], high = [4, 11], n = 10, y = me.y - me.s, size = [0.6, 1.1], g: pull = 95 } = {}) {
    const from = left();
    if (from === null) return;
    for (let i = 0; i < n; i++) {
      const way = (dir || (i % 2 ? 1 : -1)) * rand(...far) * me.s, up = rand(...high) * me.s, G = pull * me.s, vy = Math.sqrt(2 * G * up);
      const life = 1000 * (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0, me.y - y))) / G, x0 = x + rand(-1, 1) * me.s, to = x0 + way - from;
      fx.emit({ kind: 'square', x: x0, y, vx: way / life * 1000, vy: -vy, g: G, life, size: rand(...size) * me.s / S, color: pick(SNOW), fade: 1 });
      if (units > 0) later(() => { const now = left(); if (now !== null) hooks.weather?.put?.(ledge, now + to, units / n); }, life);
    }
  }
  const lies = deep(me.x) >= 1, at = (x, y = me.y) => placeOn(ledge, x, y);
  function heap(x) {
    if (lies) return null;
    return pinned(drift(me, x, me.y), at(x));
  }
  const above = x => Math.max(0, Math.floor(hooks.weather?.seenAt?.(ledge, x) ?? 0) - 1) * S;
  return { ledge, lies, deep, above, room, dig, strew, fling, heap, wades: units => hooks.weather?.wades?.(g, units), at, foot: footing(me) };
}

// A prop that stays at a place on the ground (at(): placeOn), `off` page pixels beside it.
export function pinned(prop, at) {
  prop.off ??= 0;
  return Object.defineProperties(prop, { x: { get: () => at().x + prop.off }, y: { get: () => at().y } });
}

// A big flake comes down from `high` of its pixels above at() (a point that may move), swaying, over ms, `until` so much of the way; then it's gone. Where that was.
export async function flakeFalls(g, at, { ms = 1300, high = 24, sway = 2.5, until = 1, on = null } = {}) {
  const { me } = g, f = { kind: 'flake', owner: me, t: 0, drawFront() { const { x, y } = f.at(); env.ctx.globalAlpha = Math.min(1, f.t * 6); flake(env.ctx, x, y, me.s, true, '#FFFFFF'); env.ctx.globalAlpha = 1; } };
  f.at = () => { const { x, y } = at(), up = 1 - f.t; return { x: x + Math.sin(f.t * 7) * sway * me.s * Math.min(1, up * 2), y: y - high * me.s * up }; };
  props.add(f);
  try { await animate(ms * until, g, t => { f.t = t * until; on?.(f.at()); }); return f.at(); } finally { props.delete(f); }
}

// Snow that is stuck to it, until the prop is taken away: on(now) says what and where, as [its pixels, x, y] each (its middle, on the page).
export function snowOn(me, on) {
  const it = { kind: 'snowOn', owner: me, drawFront(now) { if (me.sink > 0 || Math.abs(me.rot) > 0.3) return; for (const [px, x, y] of on(now)) blit(px, x, y, me.s, now, null); } };
  props.add(it);
  return it;
}
// A lump of it, its lowest row at (0, -1): a drift that lies on something light, not on the ground.
export const lumpPx = (w, rows) => driftPx(w, rows).map(([c, r, color]) => [c, r, r === -1 ? '#DCE8F6' : color]);
// One on top of its head, `w` pixels wide.
export const onHead = (me, w, rows = 3) => { const { x, y } = headTop(me); return [lumpPx(w, rows), x, y + me.s / 2]; };
