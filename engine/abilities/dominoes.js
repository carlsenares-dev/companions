// Dominoes, the panda's own game. On its own it sets up a row of little domino tiles beside it, one by
// one. The one at the far end tips, clack, clack, clack they go, back along the row, and the last one
// leans on the panda, and over it goes too.
//
// Now and then, with friends free on screen, they are the dominoes: up to three come and line up beside
// it, it winks at you and tips over into the first, who tips into the next, and down they all go, one
// after the other. A moment lying there, and everybody rocks back up, a heart over the row.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has (where
// it is, walking, a smooth turn of its drawing). fallInARow() is the game itself, with every run token
// (the panda's first), for the gallery.

import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { env, wait, animate, chance, clamp, rand, easeOut, easeInOut, isCurrent, still } from '../core.js';
import { cast, setShape, pulse, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { groundLift } from './roll.js';
import { tipOver, lieThere, rockUp } from './topple.js';

const AGAIN = 4 * 60000;         // friends fall in a row at most once in this long (ms), at normal activity
const MOST = 3;                  // friends in the row
const TILES = 5, APART = 5;      // its own row: how many tiles, and how far apart (its pixels)
const TILE = { w: 2, h: 6 };     // a tile seen from its edge side, its pixels
const FACE = '#F8F1E4', EDGE = '#CFC2B2', PIP = ['#E8505B', '#F2924B', '#6FC36A', '#5A97E6', '#9A78DC'];
const DUST = ['#E9E2D8', '#D8CFC2'];

// A tile standing on (x, y), turned `angle` around its bottom corner on the side it falls to: cream,
// a line across its middle and a pip in a color of its own above and below.
function tileProp(me, ledge, x, i) {
  const q = ledge.geom(), s = me.s;
  const tile = { kind: 'domino', owner: me, ledge, dx: x - q.x1, x, y: q.y, s, angle: 0, lift: 0, alpha: 1 };
  tile.draw = () => {
    const ctx = env.ctx, w = TILE.w * s, h = TILE.h * s, dir = Math.sign(tile.angle);
    const cell = (c, r, cw, ch, color) => { ctx.fillStyle = color; ctx.fillRect(-w / 2 + c * s, -h + r * s, cw * s, ch * s); };
    ctx.save();
    ctx.translate(Math.round(tile.x) + dir * w / 2, Math.round(tile.y - tile.lift)); ctx.rotate(tile.angle); ctx.translate(-dir * w / 2, 0);
    cell(0, 0, TILE.w, TILE.h, FACE);
    cell(TILE.w - 1, 0, 1, TILE.h, EDGE);
    cell(0, 1, 1, 1, PIP[i % PIP.length]); cell(0, 4, 1, 1, PIP[i % PIP.length]);
    ctx.restore();
  };
  props.add(tile);
  return tile;
}

// Its own row: tiles set down one by one on the side with room, the farthest first pushed.
async function ownRow(g) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q) return;
  setShape(me, 'normal', 'front');
  await wait(160, g);
  const first = me.shapes.normal.bw / 2 + 5, row = first + (TILES - 1) * APART + TILE.h;
  const hi = base === FLOOR ? castleLeft() : q.x2;
  const dir = [1, -1].find(d => (d > 0 ? me.x + row * s <= hi : me.x - row * s >= q.x1));
  if (!dir) { const side = chance(0.5) ? 1 : -1; await tipOver(g, side); await lieThere(g, side, 900); await rockUp(g, side); return; }   // no room for a row: it just tips over
  const tiles = [];
  try {
    p.eyes = dir > 0 ? 'right' : 'left';
    const arm = dir > 0 ? 'armR' : 'armL';
    for (let i = 0; i < TILES; i++) {
      p[arm] = 'hold';
      const tile = tileProp(me, base, me.x + dir * (first + i * APART) * s, i);
      tiles.push(tile);
      await animate(150, g, t => { tile.lift = 5 * s * (1 - easeOut(t)); });
      tile.lift = 0;
      fx.burst(tile.x, tile.y, s, DUST, 3, 3, 0, 200);
      p[arm] = 'side';
      await wait(110, g);
    }
    // All in a row. It holds its breath, and the farthest one gets a push.
    p.eyes = 'wide';
    await wait(520, g);
    p.eyes = dir > 0 ? 'right' : 'left';
    const last = TILES - 1, lean = -dir;
    fx.star(tiles[last].x + dir * 3 * s, tiles[last].y - 6 * s, 360);
    // Each one falls onto the next, which starts as it's touched.
    const flat = Math.asin(Math.min(1, (APART - TILE.w) / TILE.h)) + 0.62, start = i => (last - i) * 150;
    const total = start(0) + 260;
    await animate(total, g, t => {
      for (const [i, tile] of tiles.entries()) { const k = clamp((t * total - start(i)) / 260, 0, 1); tile.angle = lean * flat * k * k; }
    });
    fx.burst(me.x + dir * me.shapes.normal.bw / 2 * s, me.y - 6 * s, s, ['#FFFFFF', '#FFF3B0'], 5, 5, 0, 260);
    // The last one leans on the panda...
    await wait(180, g);
    await tipOver(g, lean, 520);
    await lieThere(g, lean, rand(1000, 1700));
    // ...and as it rocks back up the tiles are gone, one twinkle each.
    for (const tile of tiles) { fx.star(tile.x, tile.y - 3 * s, 320); props.delete(tile); }
    await rockUp(g, lean);
  } finally {
    for (const tile of tiles) props.delete(tile);
    Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  }
}

// The row with friends: [the panda's token, ...theirs].
export async function fallInARow([g, ...others]) {
  const me = g.me, s = me.s;
  standHere(me);
  const base = me.anchor && baseOf(me.anchor);
  if (!base?.geom()) return;
  setShape(me, 'normal', 'front');
  // Which way the row goes: where there's room for everybody.
  const half = o => (o.shapes.normal.bw / 2 + 1) * o.s, room = others.reduce((sum, gg) => sum + 2 * half(gg.me) + 2 * s, half(me));
  const q = base.geom(), hi = (base === FLOOR ? castleLeft() : q.x2) - 6 * s;
  const dir = me.x + room <= hi ? 1 : me.x - room >= q.x1 + 6 * s ? -1 : 0;
  if (!dir) return;
  if (hooks.makeRoom?.([me, ...others.map(gg => gg.me)]) === false) return;
  me.pose.eyes = dir > 0 ? 'right' : 'left';
  let at = half(me);
  const seats = others.map(gg => { const x = me.x + dir * (at + half(gg.me) + 2 * s) - q.x1; at += 2 * half(gg.me) + 2 * s; return x; });
  await Promise.allSettled(others.map(async (gg, i) => {
    await wait(i * 260, gg);
    await travelTo({ ledge: base, dx: seats[i], rest: 'stand' }, gg);
    gg.me.pose.eyes = dir > 0 ? 'left' : 'right';
  }));
  still(g);
  // A wink at you, a sway, and it goes.
  me.pose.eyes = 'center'; await wait(200, g);
  me.pose.blink = true; await wait(170, g); me.pose.blink = false; await wait(260, g);
  const falls = [g, ...others.filter(gg => isCurrent(gg) && sameSurface(me, gg.me))];
  await Promise.allSettled(falls.map(async (gg, i) => {
    const o = gg.me;
    try {
      await wait(i * 260, gg);
      await topple(gg, dir);
      await wait(900 + (falls.length - i) * 180, gg);
      await upAgain(gg, dir);
    } finally {
      if (isCurrent(gg)) { Object.assign(o, { rot: 0, rotAround: 'feet', jump: 0 }); o.pose.eyes = 'center'; }
    }
  }));
  still(g);
  const mid = falls.reduce((sum, gg) => sum + gg.me.x, 0) / falls.length;
  fx.heart(mid, me.y - 16 * s, s);
  for (const gg of falls) if (isCurrent(gg)) pulse(gg.me, 'stretch');
  await wait(500, g);
}

// Anyone tipping over sideways and rocking back up (only what every companion has).
async function topple(g, dir) {
  const me = g.me;
  me.pose.eyes = 'wide';
  me.rotAround = 'center';
  await animate(420, g, t => { const a = dir * (Math.PI / 2) * 0.94 * t * t * t; me.rot = a; me.jump = groundLift(me, a) * me.s; });
  fx.burst(me.x + dir * 5 * me.s, me.y, me.s, DUST, 7, 6, 0, 320);
  me.pose.eyes = 'closed';
}
async function upAgain(g, dir) {
  const me = g.me, a0 = me.rot;
  await animate(560, g, t => { const a = a0 * (1 - easeInOut(t)); me.rot = a; me.jump = groundLift(me, a) * me.s; });
  await animate(420, g, t => { const a = -dir * 0.2 * Math.sin(t * 2 * Math.PI) * (1 - t); me.rot = a; me.jump = groundLift(me, a) * me.s; });
}

export default {
  label: 'Dominoes',
  size: ['big', 'medium'],
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    // Friends only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (a Show me), whenever there are any.
    const due = !me.idle || clockNow() - (me.dominoAt ?? -Infinity) > AGAIN * gatherings().wait;
    const base = baseOf(me.anchor), friends = due && chance(me.idle ? 0.5 : 1)
      ? cast.filter(o => free(me, o) && fits(o, base)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)).slice(0, MOST) : [];
    if (friends.length && canMakeRoom([me, ...friends], 22 * env.S) && hooks.playWith?.(me, friends, fallInARow)) { me.dominoAt = clockNow(); return; }   // together from here
    await ownRow(g);
  },
};
