// Anansi's box of stories. In the old tales of the Akan every story once belonged to Nyame, the Sky
// God, and Anansi won them by paying his price: the python, the hornets and the leopard, each caught
// with a trick. Since then they're Spider Stories, for everybody. (The box they came in is from later
// tellings.) He puts it down beside him, opens it, and a tale rises out of its light, one little
// picture at a time; his hands tell it with him. There are two:
//   - how he won the stories: the python measured along a branch, the hornets in the gourd, the
//     leopard in the pit, and the box opening for everyone;
//   - the pot of wisdom: he gathers all the wisdom there is in a pot to keep it for himself, climbs a
//     tree with it tied in front of him, drops it, and so everybody has a little of it.
// At the end he sends them off the way his tellers do: take some with you, let some come back.
//
// Now and then friends who are free come over and gather round. story() is the telling itself, with
// every run token (his first), for the gallery.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, lerp, chance, easeOut, easeInOut, may } from '../core.js';
import { cast, setShape, pulse, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere, happyHop, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { another } from './another.js';
import { free, asOne } from './company.js';
import { roomBeside } from './roombeside.js';
import { roomierSide, nowhereToPut, tight } from './endsof.js';

const AGAIN = 5 * 60000;            // friends come at most once in this long (ms), at normal activity
const LISTENERS = 3;                // at most this many
const COMING = 9000;                // he waits this long for them (ms)
const EACH = 2000;                  // how long a picture stays
const BOX = 11, OVER = 15;          // the box's width, and how high over it the pictures float (his pixels)

const INK = { K: '#2A1020', B: '#6E3B4E', G: '#2FA866', g: '#1B7347', Y: '#F4B92C', y: '#FFE08A', O: '#D8842B', o: '#8A5424', W: '#FFF6E0', S: '#4E86D8', s: '#A8CCF4', R: '#D4482F' };
const picture = art => sprite(art, INK, -5, -8);
const PICTURES = {
  // Up in the sky, the stories: a box among the clouds.
  sky: picture(`
...y...y...
.y..YYY..y.
...YYOYY...
...YOyOY...
...YYOYY...
.ssssssssss
sWWsWWWsWWs
.sssssssss.
`),
  // The python, stretched along a branch to see which is longer.
  python: picture(`
..........g
GG......gg.
GKGGGgGGGgG
RGGgGGGgGG.
.o.o.o.o.o.
ooooooooooo
.W..W..W...
...........
`),
  // The hornets, into the gourd out of the rain.
  hornets: picture(`
.s..s...s..
YK..s..oo..
WYK....oo..
...YK.oOOo.
s.WYK.KKOOo
....s.KKOOo
.YK...oOOOo
WYK....ooo.
`),
  // The leopard, in the pit.
  leopard: picture(`
.Y...Y.....
.YYYYY..Y..
.YKYKY..YY.
.YYKYYYYYY.
oYYYYKYYKYo
ooYKYYYKYoo
oooYYYYYooo
ooooooooooo
`),
  // The box, open for everyone.
  open: picture(`
y..W.y..W.y
..y...y....
.W..y...y.W
YY..yWy..YY
.YYyWWWyYY.
..GYGYGYG..
..YYYYYYY..
..GYGYGYG..
`),
  // All the wisdom there is, in one pot.
  pot: picture(`
....yyy....
.y.yWWWy.y.
...ooooo...
..oOOOOOo..
.oOYOYOYOo.
.oOOOOOOOo.
..oOOOOOo..
...ooooo...
`),
  // Up the tree with it, tied in front of him, where it's in the way.
  tree: picture(`
gGGGGg.....
GGgGGGG....
gGGGgGG....
..oo..B.B..
..ooOOBBB..
..ooYOBBBB.
..ooOOBBB..
..oo..B.B..
`),
  // Down it falls.
  broken: picture(`
.....y.....
..y..W..y..
.W.y...y.W.
...........
.oo..y..oo.
oOO.yWy.OOo
.oOo.y.oOo.
..oo...oo..
`),
  // And everybody has a little of it.
  shared: picture(`
.y...y...y.
yWy.yWy.yWy
.y...y...y.
...........
.BB.GGG.SS.
BBBBGGGSSSS
BKBKKGKSKSK
BBBBGGGSSSS
`),
};
export const TALES = [['sky', 'python', 'hornets', 'leopard', 'open'], ['pot', 'tree', 'broken', 'shared']];

// The box, its lid open by `lid` (0..1), with its light and the picture that's up ({ art, k: how far
// it has risen, alpha }).
function boxProp(me, at, little = false) {
  const o = { kind: 'storybox', owner: me, lid: 0, size: 0, shown: null };
  const block = (p, s, c, r, w, h, color) => { env.ctx.fillStyle = color; env.ctx.fillRect(Math.round(p.x + c * s), Math.round(p.y + r * s), w * s, h * s); };
  o.draw = now => {
    const p = at(), s = me.s, ctx = env.ctx;
    if (!p || o.size <= 0) return;
    const y = { x: p.x, y: p.y - (1 - o.size) * 6 * s }, a = ctx.globalAlpha;
    if (o.lid > 0) {                                                    // the light that comes out of it
      ctx.fillStyle = '#FFE9A8';
      for (let i = 0; i < (little ? 2 : 4); i++) {
        ctx.globalAlpha = a * o.lid * (0.2 - i * 0.04) * (little ? 1 : 0.85 + 0.15 * Math.sin(now / 260 + i));
        const w = (3.5 + i * 1.6) * s, h = (7 + i * 4) * s;
        ctx.beginPath(); ctx.moveTo(y.x - 3 * s, y.y - 5 * s); ctx.lineTo(y.x - w, y.y - 5 * s - h); ctx.lineTo(y.x + w, y.y - 5 * s - h); ctx.lineTo(y.x + 3 * s, y.y - 5 * s); ctx.fill();
      }
      ctx.globalAlpha = a;
    }
    const lift = little ? o.lid * 2 : Math.round(o.lid * 2);
    if (lift) block(y, s, -4, -5 - lift, 8, lift, '#FFF6D0');                                         // the light in it
    block(y, s, -5, -6 - lift, 10, 1, '#D9971C'); block(y, s, -4, -7 - lift, 8, 1, '#FFD766');        // its lid, up on its light
    block(y, s, -5, -5, 10, 5, '#F4B92C');
    for (let c = -5; c < 5; c++) block(y, s, c, c % 2 ? -4 : -3, 1, 1, '#1E8F57');                    // a zigzag round it, like his waistcoat
    block(y, s, -5, -1, 10, 1, '#C98716'); block(y, s, -1, -5, 2, 2, '#FFF1B8');
  };
  o.drawFront = now => {
    const p = at(), s = me.s, ctx = env.ctx, q = o.shown;
    if (!p || !q || q.alpha <= 0) return;
    const a = ctx.globalAlpha, bob = little ? 0 : Math.sin(now / 420) * 0.6;
    ctx.globalAlpha = a * q.alpha;
    blit(q.art, Math.round(p.x), Math.round(p.y - (lerp(4, OVER, q.k) + bob) * s), Math.max(1, Math.round(s * lerp(0.4, 1, q.k))), now);
    ctx.globalAlpha = a;
  };
  if (little) {
    const box = o.draw, picture = o.drawFront;
    delete o.draw;
    o.drawFront = now => { box(now); picture(now); };
  }
  props.add(o);
  return o;
}

// Places to listen from: on his surface, past the box and on his other side, one after the other.
function seats(me, box, friends) {
  const base = box.ledge, q = base.geom(), s = me.s, taken = [], lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s;
  return friends.map(o => {
    const half = (o.shapes.normal.bw / 2) * o.s, tries = [];
    for (let k = 0; k < 4; k++) tries.push(box.x + box.side * ((BOX / 2 + 4 + k * 5) * s + half), me.x - box.side * ((me.shapes.normal.bw / 2 + 5 + k * 5) * s + half));
    const x = tries.find(at => at >= lo && at <= hi && visibleOn(base, at, q.y, s) && taken.every(([t, w]) => Math.abs(t - at) >= w + half + s));
    if (x == null || !fits(o, base)) return null;
    taken.push([x, half]);
    return { ledge: base, dx: x - q.x1, rest: 'stand' };
  });
}

// Someone listening: over it comes, and its eyes are on the pictures, wide at each new one.
async function listen(g, seat, box, show) {
  const me = g.me, p = me.pose;
  if (!seat) return;
  await travelTo(seat, g);
  show.here++;
  const toBox = () => { const x = box()?.x ?? me.x; return Math.abs(x - me.x) < 12 * me.s ? 'up' : x < me.x ? 'left' : 'right'; };
  for (let seen = 0; !show.over;) {
    p.eyes = toBox();
    if (show.n > seen) { seen = show.n; await wait(240, g); p.eyes = 'wide'; pulse(me, 'squash'); await wait(650, g); }
    await tick(g);
  }
  p.eyes = 'closed';
  if (me.bbox) fx.heart(me.x, me.bbox.t - 2 * me.s, me.s);
  await happyHop(g, 2);
  p.eyes = 'center';
}

// The telling, with every run token: his first, then the friends'.
export async function story([g, ...friends], tale = another(g.me, 'storybox', TALES), place = null) {
  const me = g.me, p = me.pose;
  standHere(me);
  const room = place || roomBeside(me, BOX, { gap: 5 });
  if (!room) return;
  setShape(me, 'normal', 'front');
  const at = () => { const q = room.ledge.geom(); return q && { x: q.x1 + room.dx, y: q.y }; };
  const near = room.side > 0 ? 'armR' : 'armL', other = room.side > 0 ? 'armL' : 'armR', look = room.side > 0 ? 'right' : 'left';
  const box = boxProp(me, at), show = { n: 0, here: 0, over: false };
  const seated = seats(me, room, friends.map(gf => gf.me)), coming = seated.filter(Boolean).length;
  const listening = Promise.allSettled(friends.map((gf, i) => listen(gf, seated[i], at, show)));
  try {
    p.eyes = look; p[near] = 'up';
    await animate(260, g, t => { box.size = easeOut(t); });
    p[near] = 'side';
    for (const end = clockNow() + COMING; show.here < coming && clockNow() < end;) { p.eyes = show.here % 2 ? look : 'center'; await wait(120, g); }
    p.eyes = 'center';
    await say(g, 'Listen!', 1100);
    p.eyes = look; p[near] = 'up';
    await animate(450, g, t => { box.lid = easeInOut(t); });
    for (const [i, name] of tale.entries()) {
      box.shown = { art: PICTURES[name], k: 0, alpha: 0 };
      show.n++;
      // (His hands tell it with him, one and then the other.)
      p[i % 2 ? other : near] = 'up'; p[i % 2 ? near : other] = 'side';
      p.eyes = i % 2 ? 'center' : look;
      await animate(480, g, t => { Object.assign(box.shown, { k: easeOut(t), alpha: Math.min(1, t * 1.6) }); });
      const q = at();
      if (q) fx.star(q.x + (i % 2 ? 6 : -6) * me.s, q.y - (OVER + 5) * me.s, 420);
      await wait(EACH - 480 - 300, g);
      await animate(300, g, t => { box.shown.alpha = 1 - t; });
    }
    box.shown = null;
    p[near] = p[other] = 'side';
    await animate(380, g, t => { box.lid = 1 - easeInOut(t); });
    show.over = true;
    p.eyes = 'center';
    await say(g, friends.length ? 'Take some with you!' : 'And that\'s my story.', 1700);
    await listening;
    await animate(260, g, t => { box.size = 1 - t; });
  } finally {
    show.over = true;
    props.delete(box);
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  }
  await wait(250, g);
}

// The lid lifts a little and he watches one picture glow above the box.
async function quiet(g) {
  standHere(g.me);
  const { me } = g, { pose: p, target } = me, { eyes } = p;
  if (nowhereToPut(me) || tight(me, 12)) return lookAround(g);
  const dir = roomierSide(me);
  const box = boxProp(me, () => ({ x: me.x + 10 * dir * me.s, y: me.y }), true);
  try {
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    box.alpha = 0;
    await animate(1100, g, t => { box.size = box.alpha = easeInOut(t); });
    await animate(1200, g, t => { box.lid = 0.5 * easeInOut(t); });
    box.shown = { art: PICTURES.pot, k: 0.5, alpha: 0 };
    await animate(1500, g, t => { box.shown.alpha = easeInOut(t); });
    await wait(2600, g);
    await animate(1500, g, t => { box.shown.alpha = 1 - easeInOut(t); });
    box.shown = null;
    await animate(1200, g, t => { box.lid = 0.5 * (1 - easeInOut(t)); });
    await animate(1100, g, t => { box.size = box.alpha = 1 - easeInOut(t); });
  } finally {
    props.delete(box);
    p.eyes = eyes; me.target = target;
  }
}

export default {
  label: 'Tells stories',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, room = me.anchor && baseOf(me.anchor).kind !== 'text' ? roomBeside(me, BOX, { gap: 5 }) : null;
    if (!room || (me.anchor && room.ledge.geom()?.room != null && room.ledge.geom().room < (OVER + 14) * me.s)) return;
    const due = !g.together && clockNow() - (me.storyAt ?? -Infinity) > AGAIN * gatherings().wait && (!me.idle || chance(0.7));
    const friends = due ? cast.filter(o => free(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)).slice(0, LISTENERS) : [];
    if (friends.length && hooks.playWith?.(me, friends, asOne(tokens => story(tokens)))) { me.storyAt = clockNow(); return; }
    await story([g], undefined, room);
  },
};
