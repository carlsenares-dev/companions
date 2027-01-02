// The tiles of the little mine's game (minefield, fiftyfifty, nextdoor, stepon, tilenap): soft blue ones that nobody can see
// under, and cream ones once they're turned over, with how many mines are right next to them. Those numbers are always worked out from
// where the mines are, never written down. Its flag and its even smaller mines are here, too. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, easeOut, onPixel } from '../core.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { drawText, textWidth } from '../pixelfont.js';
import * as fx from '../particles.js';
import { placeOn } from './footing.js';
import { goAlong } from './goalong.js';

export const PITCH = 10, TALL = 9;       // from one tile to the next, and how high (and wide) one is, in the companion's pixels
const RISE = 240, TURN = 260;            // how long one takes to come up, and to turn over (ms)
const COVER = { top: '#B9C6FA', face: '#8FA0EE', low: '#6878CC', dot: '#A5B4F6' }, OPEN = { top: '#FFFDF6', face: '#FFF3DA', low: '#E2CFA4' };
const INK = ['', '#E8604C', '#1F958A', '#8A56C2', '#D98A1F'];      // the digits, 1 to 4
export const SHARDS = ['#8FA0EE', '#B9C6FA', '#FFF3DA', '#6878CC'];

const SMALL = sprite(`
...c...
.cKKKc.
.KhKKK.
cKwKwKc
.KKKKK.
.cKKKc.
...c...`, { K: '#3B4060', h: '#8A93C4', w: '#FFFFFF', c: '#F0B44A' }, -3, -7);
const PENNANT = [[1, -9, 2], [1, -8, 4], [1, -7, 5], [1, -6, 3], [1, -5, 1]];

// An even smaller mine, standing at x, y.
export const drawSmall = (x, y, s, now) => blit(SMALL, Math.round(x), Math.round(y), s, now, null);

// One tile, its bottom's middle at 0, 0: turn 0 (covered) to 1 (turned over), n: its number, mine: there's a small one on it.
export function drawTile(ctx, s, { turn = 0, n = 0, mine = false, now = 0, tall = TALL } = {}) {
  const open = turn > 0.5, high = Math.max(0.12, Math.abs(Math.cos(turn * Math.PI))), look = open ? OPEN : COVER;
  ctx.save();
  ctx.translate(0, -tall / 2 * s); ctx.scale(1, high); ctx.translate(0, tall / 2 * s);
  const box = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(tall === TALL ? onPixel(c * s) : c * s, r * s, w * s, h * s); }, l = tall === TALL ? -TALL / 2 : -Math.floor(tall / 2);
  box(l, -tall + 1, tall, tall - 2, look.face);
  box(l + 1, -tall, tall - 2, 1, look.top); box(l + 1, -1, tall - 2, 1, look.low); box(l, -2, tall, 1, look.low);
  if (!open) { box(l + 2, -tall + 2, 1, 1, look.dot); box(l + tall - 3, -tall + 2, 1, 1, look.dot); box(l + 2, -4, 1, 1, look.dot); box(l + tall - 3, -4, 1, 1, look.dot); box(l + Math.floor(tall / 2), -tall + Math.floor(tall / 2), 1, 1, look.dot); }
  else if (mine) drawSmall(-s / 2, -s, s, now);
  else if (n) drawText(ctx, String(n), -textWidth(String(n), s) / 2, -7 * s, s, INK[n]);
  ctx.restore();
}

// A row of n tiles on `ledge`, the first one's middle at x0 on screen and the others toward `dir`; mines: which of them have one.
// Nothing is there yet: rise(k) brings one up, open(k) turns it over, drop() lets all of them go down again, one after the other.
// A tile's `high` is how far up it comes (1: all of it), `press` how far it's stepped down (its pixels). top(k) is how high it
// is now (its pixels), at(k) where its bottom's middle is. gone: tiles that aren't there any more.
export function tileRow(me, ledge, x0, dir, n, mines) {
  const place = placeOn(ledge, x0, ledge.geom().y), tiles = Array.from({ length: n }, () => ({ up: 0, open: 0, down: 0, press: 0, high: 1, gone: false }));
  const o = { kind: 'tilerow', owner: me, alpha: 1, n, dir, mines: new Set(mines), tiles, small: true };
  const since = (t0, ms) => (t0 ? clamp((clockNow() - t0) / ms, 0, 1) : 0);
  o.at = k => { const q = place(); return { x: q.x + dir * k * PITCH * me.s, y: q.y }; };
  o.number = k => [k - 1, k + 1].filter(j => o.mines.has(j)).length;
  o.up = k => (tiles[k].gone ? 0 : tiles[k].high * easeOut(since(tiles[k].up, RISE)) * (1 - since(tiles[k].down, RISE)));
  o.top = k => TALL * o.up(k) - tiles[k].press;
  o.rise = k => { tiles[k].up ||= clockNow(); };
  o.open = k => { tiles[k].open ||= clockNow(); };
  o.drop = () => { let last = 0; tiles.forEach((t, k) => { t.down = clockNow() + k * 45; last = k * 45; }); return RISE + last; };
  o.drawFront = now => {
    const s = me.s, ctx = env.ctx;
    ctx.save();
    ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, place().y + 1e5); ctx.clip();      // (they come up out of the ground)
    for (let k = 0; k < n; k++) {
      const up = o.up(k), t = tiles[k];
      if (up <= 0) continue;
      const q = o.at(k);
      ctx.save(); ctx.translate(Math.round(q.x), Math.round(q.y + ((1 - up) * TALL + t.press) * s));
      drawTile(ctx, s, { turn: since(t.open, TURN), n: o.number(k), mine: o.small && o.mines.has(k), now });
      ctx.restore();
    }
    ctx.restore();
  };
  props.add(o);
  return o;
}

// Room for `half` of its pixels of tiles to either side of it: where there's none it goes along its surface first, to the nearest
// place that has it. False when the surface is too narrow for that.
export async function roomFor(g, half) {
  const me = g.me, base = me.anchor && baseOf(me.anchor), q = base?.geom(), w = half * me.s;
  if (!q || q.at) return false;
  const lo = q.x1 + w, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - w;
  if (lo > hi) return false;
  const x = clamp(me.x, lo, hi);
  if (Math.abs(x - me.x) > 1) await goAlong(g, base, x);
  return !!base.geom();
}

// Somebody hops from `a` to `b` ({ d: how far from their place (foot: footing(who)), h: how high off the ground }, screen pixels)
// in an arc `high` of their pixels over the higher one. The run token is the one of whose move it is.
export async function hopTo(g, who, foot, a, b, { high = 6, ms = 300, each = () => {} } = {}) {
  await animate(ms, g, t => {
    const h1 = typeof b.h === 'function' ? b.h() : b.h, base = lerp(a.h, h1, t);
    foot.by(lerp(a.d, b.d, t));
    who.jump = base + (Math.max(a.h, h1) - base + high * who.s) * 4 * t * (1 - t);
    each(t);
  });
}

// How high the little mine is behind a tile (its pixels): in the air, or below 0 in the ground. At HIDDEN nothing of it shows, and at
// PEEK its eyes are just over the edge.
export const HIDDEN = -15, PEEK = 3.4;
export function level(me, h) {
  me.jump = Math.max(0, h) * me.s;
  me.sink = Math.max(0, -h) / (me.shape.bh + me.shape.leg);
}

// A flag with its foot at at() (on a tile, or on somebody's head): it flutters a little.
export function flagProp(me, at, { height = 10, flutter = true, red = false } = {}) {
  const o = { kind: 'flag', owner: me, at, alpha: 1, rot: 0, height, open: 1 };
  o.drawFront = now => {
    const q = o.at(), s = me.s, ctx = env.ctx;
    ctx.save(); ctx.translate(Math.round(q.x), Math.round(q.y)); ctx.rotate(o.rot);
    ctx.fillStyle = red ? '#8B7794' : '#4A3B54'; ctx.fillRect(0, -o.height * s, s, o.height * s);
    PENNANT.forEach(([c, r, w], k) => {
      const f = flutter && Math.sin(now / 160 + k) > 0.6 ? 1 : 0;
      ctx.fillStyle = red ? (k >= 3 ? '#BD2636' : '#FF493F') : (k >= 3 ? '#C92F6B' : '#F0498A');
      ctx.fillRect(c * s, (r + 10 - o.height) * s, Math.round((w - f) * o.open) * s, s);
    });
    ctx.restore();
  };
  props.add(o);
  return o;
}
// It goes from where it is over to at() in an arc, and stays there.
export async function plant(g, flag, at, { ms = 380, high = 9 } = {}) {
  const from = flag.at(), s = g.me.s;
  await animate(ms, g, t => { const q = at(); flag.at = () => ({ x: lerp(from.x, q.x, t), y: lerp(from.y, q.y, t) - high * s * 4 * t * (1 - t) }); flag.rot = -0.5 * Math.sin(t * Math.PI); });
  flag.at = at; flag.rot = 0;
  const q = at();
  fx.puff(q.x, q.y, s);
}
// The top of somebody's head, for a flag on it.
export const onHead = who => ({ x: who.x, y: (who.bbox ? who.bbox.t : who.y - who.shapes.normal.bh * who.s) + who.s });

// The lamp on top of the little mine: on or off (its letter "a" is drawn as "A"). A new run doesn't put it out: a move does, however it ends.
export const lamp = (me, on) => { me.pose.swap = on ? { a: 'A' } : null; };
// Faster and faster, for `ms`.
export async function fuse(g, ms, { from = 260, to = 60, each = () => {} } = {}) {
  const me = g.me, t0 = clockNow();
  for (let on = true, t = 0; t < 1; on = !on) {
    lamp(me, on);
    await wait(lerp(from, to, t), g);
    t = (clockNow() - t0) / ms;
    each(Math.min(1, t));
  }
  lamp(me, true);
}
