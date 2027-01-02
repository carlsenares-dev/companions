// Watched while he works (Heinzel): a friend stands there and nods off, and up he comes from under his cap
// and sweeps. The friend opens an eye: a cap. The eye shuts, and he's back at it. The eye opens: a cap. The
// third time the friend is quicker, and there he stands, his broom in the air, as still as a garden gnome.
// He doesn't blink. They look at each other for a long time. The friend gives up and shuts their eyes
// properly, and when they open them again there's a warm loaf of bread in front of them. And a cap.
//
// With nobody about he practises: he stands as still as a garden gnome, until a little bird sits down on
// his cap.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its
// eyes, a hop). caughtOut() is the scene with both run tokens (his own first).

import { noBlink } from './temporary.js';
import { clockNow } from '../clock.js';
import { wait, animate, chance, isCurrent } from '../core.js';
import { cast, setShape, handPoint } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { birdVisit } from './birds.js';
import { turn } from './bounce.js';
import { vanish, peek, comeUp, BROOM } from './capgone.js';

const AGAIN = 3 * 60000;         // with a friend at most once in this long (ms), at normal activity
const NEAR = 130;                // how far off a friend may stand (its pixels)
const LOAF = sprite(['..CCCCC..', '.CcLcLcC.', 'CcccccccC', 'CCCCCCCCC', '.ddddddd.'].join('\n'), { C: '#B8702F', c: '#D9934A', L: '#F6DDAE', d: '#8C4F1F' }, -4, -5);
const STEAM = '#FFFFFF';

// Where he works: next to the friend, on the side he's on (or the other), with room for a loaf between them.
function placeBy(me, F) {
  const base = baseOf(F.anchor), q = base.geom(), s = F.s, off = ((F.shapes.normal.bw + me.shapes.normal.bw) / 2 + 13) * s;
  if (!q || q.at) return null;
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s;
  for (const side of me.x < F.x ? [-1, 1] : [1, -1]) {
    const x = F.x + side * off;
    if (x >= lo && x <= hi) return { side, spot: { ledge: base, dx: x - q.x1, rest: 'stand' } };
  }
  return null;
}

// He sweeps on the spot, quick, for as long as `on()`; `held`: his broom stays where it is.
function broomProp(me, dir) {
  const broom = { kind: 'broom', owner: me, held: null, drawFront(now) {
    const s = me.s, swing = broom.held ?? Math.round(Math.sin(now / 75) * 2), h = handPoint(me, 'R');
    const x = Math.round((me.x + dir * (7 + swing) * s) / s) * s;
    blit(BROOM, broom.held === null ? x : Math.round(h.x / s) * s, broom.held === null ? me.y : h.y + 4 * s, s, now, null);
  } };
  props.add(broom);
  return broom;
}
async function sweeps(g, broom, dir, ms) {
  const me = g.me, s = me.s;
  me.pose.armR = 'forward'; me.pose.eyes = 'down';
  let next = 0;
  await animate(ms, g, () => {
    const now = clockNow();
    me.bob = Math.floor(now / 90) % 2 ? 0 : -Math.round(s * 0.5);
    if (now < next) return;
    next = now + 110;
    fx.emit({ kind: 'square', x: me.x + dir * 8 * s, y: me.y - s, vx: dir * (3 + Math.random() * 7) * s, vy: -(2 + Math.random() * 6) * s, g: 18 * s, life: 340, size: 0.6, color: '#CFC8BC', fade: 1 });
  });
  me.bob = 0; broom.held = null;
}

export async function caughtOut([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, f = F.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const at = placeBy(me, F);
  if (!at) return;
  let broom = null, loaf = null;
  const zed = () => { if (F.bbox) fx.zed(F.x + 4 * F.s, F.bbox.t, F.s); };
  const away = () => { if (broom) props.delete(broom); broom = null; };
  try {
    setShape(F, 'normal', 'front');
    if (Math.abs(me.x - F.x) > 34 * me.s || Math.abs(me.x - F.x) < 14 * me.s || !sameSurface(me, F)) await travelTo(at.spot, g);
    if (!me.anchor || !F.anchor || !sameSurface(me, F)) return;
    const dir = Math.sign(F.x - me.x) || 1, look = dir > 0 ? 'left' : 'right';    // (which way the friend looks at him)
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    f.eyes = look;
    await wait(500, gF);
    await vanish(g);
    await wait(500, gF);
    // The friend nods off. Up he comes and sweeps. An eye opens. Twice.
    for (const [doze, work] of [[1100, 1300], [700, 1700]]) {
      f.eyes = 'closed'; zed();
      await wait(doze, gF);
      await peek(g, [dir > 0 ? 'right' : 'left'], 300);
      await comeUp(g);
      turn(me, dir);
      broom = broomProp(me, dir);
      zed();
      await sweeps(g, broom, dir, work);
      f.eyes = look;
      away();
      await vanish(g);
      await wait(650, gF);
      f.eyes = 'wide'; await wait(300, gF);
      f.eyes = look; await wait(450, gF);
    }
    // The friend only pretends.
    f.eyes = 'closed'; zed();
    await wait(650, gF);
    await comeUp(g);
    turn(me, dir);
    broom = broomProp(me, dir);
    await sweeps(g, broom, dir, 700);
    broom.held = 1;
    p.armR = 'up'; turn(me, 0); p.eyes = 'center'; p.variant = null;
    f.eyes = 'wide';
    noBlink(g, 5000);                    // he does not blink
    await wait(700, gF);
    f.eyes = look;
    await wait(900, gF);
    if (F.bbox) fx.emit({ kind: 'square', x: F.x, y: F.bbox.t - 2 * F.s, vy: -3 * F.s, life: 500, size: 0.8, color: '#8A93A8', fade: 1 });
    f.eyes = 'center'; await wait(350, gF);
    f.eyes = look; await wait(900, gF);
    p.eyes = dir > 0 ? 'right' : 'left'; await wait(170, g); p.eyes = 'center';     // (only for a moment)
    await wait(600, gF);
    // All right, all right. The friend shuts both eyes, and this time it's quick.
    f.eyes = 'closed';
    await wait(500, gF);
    p.armR = 'side'; away();
    zed();
    await wait(200, g);
    fx.puff(me.x + dir * 8 * me.s, me.y - 4 * me.s, me.s);
    loaf = { kind: 'loaf', owner: me, y: 1, drawFront(now) { blit(LOAF, me.x + dir * 12 * me.s, me.y - Math.round(loaf.y * 8) * me.s, me.s, now, null); } };
    props.add(loaf);
    await animate(260, g, t => { loaf.y = 1 - t * t; });
    const steam = () => fx.emit({ kind: 'square', x: me.x + (dir * 12 + Math.random() * 6 - 3) * me.s, y: me.y - 7 * me.s, vx: 0, vy: -5 * me.s, life: 800, size: 0.7, color: STEAM, wobble: true, fade: 1 });
    steam();
    await vanish(g);
    steam();
    await wait(400, gF);
    f.eyes = 'wide'; steam();
    await wait(500, gF);
    f.eyes = 'down'; steam();
    await wait(500, gF);
    await happyHop(gF, 2);
    if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
    f.eyes = look; steam();
    await wait(900, gF);
    await peek(g, [dir > 0 ? 'right' : 'left', 'center'], 500);
    await comeUp(g);
    // It's eaten.
    for (let k = 0; k < 9; k++) fx.emit({ kind: 'square', x: me.x + (dir * 12 + Math.random() * 8 - 4) * me.s, y: me.y - 3 * me.s, vx: (Math.random() * 10 - 5) * me.s, vy: -(3 + Math.random() * 5) * me.s, g: 34 * me.s, life: 420, size: 0.6, color: k % 2 ? '#D9934A' : '#F6DDAE', fade: 1 });
    props.delete(loaf); loaf = null;
    await wait(400, g);
  } finally {
    away();
    if (loaf) props.delete(loaf);
    if (isCurrent(g)) { me.sink = 0; me.bob = 0; Object.assign(p, { armR: 'side', variant: null, eyes: 'center' }); setShape(me, 'normal', 'front'); }
    if (isCurrent(gF)) f.eyes = 'center';
  }
}

// As still as a garden gnome.
async function statue(g) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'normal', 'front');
  let bird = null;
  try {
    p.eyes = 'left'; await wait(300, g);
    p.eyes = 'right'; await wait(300, g);
    p.eyes = 'center'; p.armR = 'up'; p.armL = 'side'; p.variant = 'smile';
    noBlink(g, 12000);
    await wait(1300, g);
    bird = birdVisit(me, () => (me.bbox ? { x: me.x + s, y: me.y - (me.shape.bh + me.shape.leg) * s - s / 2 } : null), { stay: 3200, from: chance(0.5) ? 1 : -1 });
    await wait(1500, g);
    p.eyes = 'up'; await wait(900, g);
    p.eyes = 'center'; await wait(1000, g);
    p.eyes = 'up'; p.variant = 'oh';
    const end = clockNow() + 4000;
    while (!bird.gone && clockNow() < end) await wait(100, g);
    p.armR = 'side'; p.variant = null; p.eyes = 'center';
    await wait(300, g);
  } finally {
    if (bird) props.delete(bird);
    if (isCurrent(g)) Object.assign(p, { armR: 'side', variant: null, eyes: 'center' });
  }
}

export default {
  label: 'Almost caught',
  size: ['big', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.caughtAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s && placeBy(me, o))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], caughtOut)) { me.caughtAt = clockNow(); return; }     // together from here
    await statue(g);
  },
};
