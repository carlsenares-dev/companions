// Not in the glass (Dracula). A shaving glass stands there, and he combs his moustache in front of it. In the glass
// there's a comb. That's all. With a friend beside him it's worse: the friend sees itself, sees that there's nobody
// between it and the glass, and looks at him, and at the glass again. So he throws it out of the window, in the words
// of the book.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a hop).
// shave() is the scene with their run tokens, his own first; false when there's no room for the glass.

import { clockNow } from '../clock.js';
import { env, wait, animate, chance, lerp, isCurrent, still, easeOut, easeInOut, rand, may } from '../core.js';
import { cast, setShape, pulse, pointOf } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface, beside } from './company.js';
import { drawCopy } from './superposition.js';
import { roomBeside } from './roombeside.js';
import { drawTurned } from './weapons.js';

const AGAIN = 7 * 60000;         // a friend at most once in this long (ms), at normal activity, whichever of its moves it was
const NEAR = 120;                // how far it may be from him (his pixels)
const RIM = '#8C8A99', LIGHT = '#C9C7D6', DARK = '#5F5C6E', GLASS = '#CFE3EC', SHINE = '#EDF7FB', COMB = '#B9803F';
const R = 5.4, HIGH = 10;        // the glass: its radius, and its middle over the ground (its pixels)

// Its squares round its middle: the rim, the glass, and the stand down to the ground.
const cells = [];
for (let r = -7; r <= 7; r++) for (let c = -7; c <= 7; c++) {
  const d = Math.hypot(c, r);
  if (d < R + 1.4) cells.push([c, r, d < R ? 'glass' : c + r < -4 ? LIGHT : RIM]);
}
const FACE = cells.filter(q => q[2] === 'glass'), RING = cells.filter(q => q[2] !== 'glass');
const STAND = [[0, 7, DARK], [0, 8, RIM], [-1, 8, DARK], [1, 8, DARK], ...[-3, -2, -1, 0, 1, 2, 3].map(c => [c, 9, DARK])];

function glassProp(me, room) {
  const s = me.s, M = { kind: 'shavingglass', owner: me, layer: -1, up: 0, shine: -1, comb: null, guest: null, fly: null, draw(now) {
    if (!room) return;
    const q = room.ledge.geom(), ctx = env.ctx, x = q ? q.x1 + room.dx : room.x, y = q ? q.y : me.y;
    const X = Math.round(x), Y = Math.round(y - HIGH * s + (1 - M.up) * 19 * s);
    M.at = { x, y: y - HIGH * s };
    if (M.fly) { drawTurned([...RING, ...FACE.map(([c, r]) => [c, r, c + r === -3 ? SHINE : GLASS])], x + M.fly.x * s, y - HIGH * s + M.fly.y * s, s, M.fly.rot, me.look, now); return; }
    ctx.save();
    ctx.beginPath(); ctx.rect(X - 9 * s, y - 40 * s, 18 * s, 40 * s); ctx.clip();
    blit([...STAND, ...RING], X, Y, s, now, me.look);
    blit(FACE.map(([c, r]) => [c, r, Math.abs(c + r - M.shine) < 1.5 ? SHINE : GLASS]), X, Y, s, now, me.look);
    // In it: whoever is there. He isn't.
    ctx.beginPath();
    for (const [c, r] of FACE) ctx.rect(X + c * s, Y + r * s, s, s);
    ctx.clip();
    const F = M.guest;
    if (F) {
      // (Its eyes in the middle of the glass, or the middle of one that has none drawn on.)
      const look = { left: 'right', right: 'left' }[F.pose.eyes] || F.pose.eyes, eyes = F.design.body.eyes?.at || [];
      const high = eyes.length ? F.y - F.jump + F.bob - pointOf(F, eyes[0]).y : (F.shape.leg + F.shape.bh / 2) * F.s;
      drawCopy(F, now, { x: X, y: Math.round(Y + high - F.jump), pose: { eyes: look }, shape: { ...F.shape, view: 'front', face: -F.face } });
    }
    if (M.comb?.alpha != null) ctx.globalAlpha *= M.comb.alpha;
    if (M.comb) blit(combPx, X - M.comb.x * 0.6 * s, Y + (M.comb.y + HIGH - 1) * s, s, now, me.look);
    ctx.restore();
  }, drawFront(now) {
    if (M.comb?.alpha != null) env.ctx.globalAlpha *= M.comb.alpha;
    if (M.comb) blit(combPx, me.x + M.comb.x * s, me.y - me.jump + M.comb.y * s, s, now, me.look);
  } };
  props.add(M);
  return M;
}
const combPx = [[-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [1, 1]].map(([c, r]) => [c, r, COMB]);

export async function shave([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor) return false;
  if (F) {
    standHere(F);
    const spot = beside(F, Math.sign(me.x - F.x) || 1, me);
    if (spot) await travelTo(spot, g, 'walk');
    if (!sameSurface(me, F)) return false;
    still(g);
  }
  const away = F ? Math.sign(me.x - F.x) || 1 : undefined;
  const room = roomBeside(me, 14, { gap: 1.5, ...(away && { prefer: away }) });
  if (!room || (away && room.side !== away)) return false;
  const dir = room.side, to = dir > 0 ? 'right' : 'left', back = dir > 0 ? 'left' : 'right';
  setShape(me, 'normal', 'front');
  p.eyes = to;
  const glass = glassProp(me, room);
  try {
    await animate(520, g, t => { glass.up = easeOut(t); });
    animate(700, g, t => { glass.shine = lerp(-12, 12, t); }).catch(() => {});
    pulse(me, 'stretch');
    await wait(500, g);
    // The comb, down one side of his moustache and down the other.
    for (const side of [dir, -dir, dir]) {
      for (let k = 0; k < 2; k++) await animate(330, g, t => { glass.comb = { x: side * (2.5 + 1.5 * t), y: -8 + 2 * t }; });
      if (F && side === dir) { setShape(F, 'normal', 'front'); F.pose.eyes = to; }
    }
    glass.comb = null;
    p.eyes = 'closed'; await wait(300, g);
    p.eyes = to; await wait(400, g);
    if (F) {
      // The friend is there. Nobody else is.
      glass.guest = F;
      await animate(260, gF, t => { F.jump = 3 * F.s * 4 * t * (1 - t); });
      F.jump = 0;
      F.pose.eyes = 'closed'; await wait(200, gF);
      F.pose.eyes = to; await wait(700, gF);
      for (const eyes of ['center', to, 'center', 'wide']) { F.pose.eyes = eyes; await wait(330, gF); }
      await say(gF, '?!', 700);
      F.pose.eyes = to;
      p.eyes = back; await wait(500, g);
      p.eyes = to; await wait(300, g);
    } else {
      // He looks for himself in it, from closer by.
      p.eyes = 'wide'; await wait(260, g);
      p.eyes = to; await wait(420, g);
      p.eyes = 'center'; await wait(620, g);
      p.eyes = to; await wait(320, g);
    }
    await say(g, 'A foul bauble of man\'s vanity.', 1700);
    glass.guest = null;
    pulse(me, 'squash');
    p.eyes = 'closed';
    const said = say(g, 'Away with it!', 900);
    said.catch(() => {});
    if (F) F.pose.eyes = 'up';
    await animate(760, g, t => { glass.fly = { x: dir * 17 * t, y: -34 * t + 42 * t * t, rot: dir * 9 * t }; });
    const { x, y } = glass.at;
    props.delete(glass);
    for (let k = 0; k < 14; k++) fx.emit({ kind: 'square', x: x + dir * 17 * s, y: y + 8 * s, vx: rand(-14, 14) * s, vy: -rand(6, 22) * s, g: 52 * s, life: rand(500, 900), size: rand(0.5, 1.1), color: [GLASS, SHINE, RIM][k % 3] });
    fx.star(x + dir * 17 * s, y + 8 * s, 420);
    if (F) { F.pose.eyes = to; }
    p.eyes = to;
    await said;
    p.eyes = 'center'; await wait(500, g);
    if (F) { F.pose.eyes = back; p.eyes = back; await wait(420, g); p.eyes = 'closed'; F.pose.eyes = 'wide'; await wait(420, g); }
    return true;
  } finally {
    props.delete(glass);
    if (isCurrent(g)) p.eyes = 'center';
    if (gF && isCurrent(gF)) { F.pose.eyes = 'center'; F.jump = 0; }
  }
}

// He combs each side once and studies the comb alone in the glass.
async function quiet(g) {
  standHere(g.me);
  const { me } = g, { pose: p, target } = me, { eyes } = p;
  const room = roomBeside(me, 14, { gap: 0, height: 16 }), dir = room?.side ?? 1;
  const glass = glassProp(me, room), comb = { x: 0, y: -4, alpha: 0 };
  const move = (x, y, alpha, ms) => {
    const from = { ...comb };
    return animate(ms, g, t => {
      const k = easeInOut(t);
      comb.x = lerp(from.x, x, k); comb.y = lerp(from.y, y, k); comb.alpha = lerp(from.alpha, alpha, k);
    });
  };
  try {
    setShape(me, 'normal', 'front');
    p.eyes = room ? dir > 0 ? 'right' : 'left' : 'down';
    await animate(1500, g, t => { glass.up = easeInOut(t); });
    glass.comb = comb;
    await move(2 * dir - 1, -8, 1, 1000);
    await move(3 * dir - 1, -6, 1, 1400);
    await move(-2 * dir - 1, -8, 1, 1300);
    await move(-3 * dir - 1, -6, 1, 1400);
    await wait(1200, g);
    p.eyes = 'closed';
    await move(0, -4, 0, 1000);
    await animate(1500, g, t => { glass.up = 1 - easeInOut(t); });
  } finally {
    props.delete(glass);
    p.eyes = eyes; me.target = target;
  }
}

export default {
  label: 'No reflection',
  size: ['small', 'big'],
  async idle(g) {
    if (!may(g, 'big')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says); asked to (a
    // Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const friend = cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
      if (friend && hooks.playWith?.(me, [friend], shave)) { me.metAt = clockNow(); return; }
    }
    await shave([g]);
  },
};
