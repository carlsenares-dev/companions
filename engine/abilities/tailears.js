// A picture together (the ahuizotl): "Say cheese!" He smiles, his friend smiles, and behind his friend's head the
// hand on his tail puts up two fingers. There's the picture. His friend looks at it. His friend looks at him. It
// wasn't him! He looks at his hand. The hand points at him. Then it's sorry, and pats his friend on the head.
//
// With nobody about it does the same behind his own head, and is never there when he looks.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. cheese() is the
// scene with every run token, his own first, for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, chance, isCurrent, easeOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { drawCopy } from './superposition.js';
import { topOf, onFours } from './bluedye.js';
import { tailHand, goes, waves, goesHome, homeOf, crownOf, RISE } from './tailhand.js';

const AGAIN = 4 * 60000;         // with a friend at most once in this long (ms), at normal activity
const NEAR = 110;                // how far off a friend may stand (his pixels)

const halfOf = o => (o.shapes.normal.bw / 2) * o.s;
// Where a friend stands for it: beside him on `side`, or null where there's no room.
function place(me, F, side) {
  const base = baseOf(me.anchor), q = base.geom();
  if (!q || q.at) return null;
  const x = me.x + side * (halfOf(me) + halfOf(F) + (side > 0 ? 8 : 3) * me.s), end = x + side * (halfOf(F) + 2 * F.s);
  return end >= q.x1 && end <= (base === FLOOR ? castleLeft() : q.x2) ? { ledge: base, dx: x - q.x1, rest: 'stand' } : null;
}
// Two fingers up behind a head: only the fingers show.
const behind = (o, top = topOf) => () => { const q = top(o) || o; return { x: q.x, y: q.y + 3 * o.s }; };

// The flash, and the picture: everybody small in a white frame, held up over them for a while.
function flash(me, x, y) {
  const t0 = clockNow(), f = { kind: 'flash', owner: me, until: t0 + 420, drawFront(now) {
    const t = (now - t0) / 420;
    if (t >= 1) { props.delete(f); return; }
    const ctx = env.ctx, a = ctx.globalAlpha;
    ctx.fillStyle = '#FFFFFF';
    for (const [r, k] of [[34, 0.35], [24, 0.5], [13, 0.8]]) { ctx.globalAlpha = a * k * (1 - t); ctx.beginPath(); ctx.arc(x, y, r * me.s, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = a;
  } };
  props.add(f);
}
function pictureProp(me, F) {
  const u = Math.max(1, Math.round(me.s * 0.5)), side = Math.sign(F.x - me.x) || 1;
  const wide = o => o.shapes.normal.bw * o.s / me.s, tall = o => (o.shapes.normal.bh + o.shapes.normal.leg) * o.s / me.s;
  const w = Math.round(wide(me) + wide(F) + 8), h = Math.round(Math.max(tall(me), tall(F) + 5) + 4), xm = -side * (wide(F) + 2) / 2, xf = side * (wide(me) + 2) / 2;
  const pic = { kind: 'picture', owner: me, up: 0, alpha: 1, drawFront(now) {
    if (!F.shapes) return;
    const ctx = env.ctx, X = Math.round((me.x + F.x) / 2), Y = Math.round(Math.max((h + 6) * u, me.y - 25 * me.s - (1 - pic.up) * 5 * me.s)), L = Math.round(X - w * u / 2), T = Y - h * u;
    ctx.save();
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(L - 2 * u, T - 2 * u, (w + 4) * u, (h + 6) * u);
    ctx.fillStyle = '#F3CF7A'; ctx.fillRect(L, T, w * u, h * u);
    ctx.fillStyle = '#E3B65A'; ctx.fillRect(L, Y - 2 * u, w * u, 2 * u);
    ctx.beginPath(); ctx.rect(L, T, w * u, h * u); ctx.clip();
    // The two fingers, behind the friend.
    ctx.fillStyle = me.look.dyeOver ? me.look.dyeOver.own.color('@H', 0, 0, now) : me.look.color('@H', 0, 0, now);
    const fx0 = Math.round(X + xf * u), top = Math.round(Y - u - tall(F) * u);
    for (const c of [-3, 1]) ctx.fillRect(fx0 + c * u, top - 4 * u, 2 * u, 6 * u);
    const still = { eyes: 'closed', blink: false, legs: 'stand', armL: 'side', armR: 'side' };
    drawCopy(F, now, { x: fx0, y: Y - u, s: u * F.s / me.s, pose: still, shape: { ...F.shapes.normal } });
    drawCopy(me, now, { x: Math.round(X + xm * u), y: Y - u, s: u, pose: { ...still, variant: 'smile' }, shape: { ...me.shapes.normal } });
    ctx.restore();
  } };
  props.add(pic);
  return pic;
}

async function together([g, fF]) {
  const me = g.me, F = fF.me, p = me.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const want = Math.sign(F.x - me.x) || 1, to = place(me, F, want) || place(me, F, -want);
  if (!to) return;
  let hand = null, pic = null;
  try {
    onFours(me);
    await travelTo(to, fF);
    if (!sameSurface(me, F)) return;
    const side = Math.sign(F.x - me.x) || 1, there = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right';
    hand = tailHand(me);
    const call = say(g, 'Say cheese!', 1300);
    call.catch(() => {});
    p.variant = 'smile';
    await wait(500, g);
    // There it goes, behind them both (and not below the ground, behind a small one).
    hand.under = me.y;
    await goes(g, hand, () => { const q = behind(F)(); return { x: q.x, y: q.y + 6 * s }; }, 420, { look: 'two' });
    await call;
    await goes(g, hand, behind(F), 260);
    p.eyes = 'closed'; F.pose.eyes = 'closed';
    await waves(g, hand, 2, 0.12, 240);
    flash(me, (me.x + F.x) / 2, me.y - 9 * s);
    await wait(420, g);
    p.eyes = 'center'; F.pose.eyes = 'center'; p.variant = null;
    goesHome(g, hand, 420).catch(() => {});
    pic = pictureProp(me, F);
    await animate(260, g, t => { pic.up = easeOut(t); });
    await wait(350, g);
    p.eyes = 'up'; F.pose.eyes = 'up';
    await wait(1100, g);
    F.pose.eyes = 'wide'; await wait(500, g);
    // Hey!
    F.pose.eyes = back; await wait(450, g);
    p.eyes = 'wide'; p.variant = 'oops'; await wait(300, g);
    me.rotAround = 'feet';
    await animate(620, g, t => { me.rot = 0.07 * Math.sin(t * Math.PI * 4); });
    me.rot = 0;
    p.eyes = 'right'; await wait(500, g);
    // It was him.
    hand.front = true; hand.look = 'point'; hand.under = null;
    await goes(g, hand, () => { const q = homeOf(me); return { x: q.x + 7 * s, y: q.y + 4 * s }; }, 260, { rot: -Math.PI / 2 });
    for (let k = 0; k < 2; k++) { await animate(200, g, t => { hand.x = homeOf(me).x + (7 - 2 * Math.sin(Math.PI * t)) * s; }); await wait(90, g); }
    F.pose.eyes = 'up'; await wait(260, g);
    await animate(200, g, t => { pic.alpha = 1 - t; pic.up = 1 - t; });
    props.delete(pic); pic = null;
    F.pose.eyes = back;
    p.variant = null; p.eyes = 'right';
    await wait(900, g);
    // All right, all right.
    await goes(g, hand, () => { const q = homeOf(me); return { x: q.x + 3 * s, y: q.y + 8 * s }; }, 600, { rot: 2.5, look: 'open' });
    await wait(500, g);
    p.eyes = there;
    const over = k => () => { const q = topOf(F) || F; return { x: q.x, y: q.y - (RISE.open - 1 + k) * s }; };
    await goes(g, hand, over(3), 520, { rot: Math.PI, arc: 4 });
    for (let k = 0; k < 3; k++) {
      await goes(g, hand, over(0), 120); F.pose.eyes = 'closed'; pulse(F, 'squash');
      await goes(g, hand, over(3), 150);
    }
    fx.heart(F.x, (topOf(F) || F).y - 3 * s, s);
    p.variant = 'smile'; p.eyes = 'closed';
    const home = goesHome(g, hand, 520);
    home.catch(() => {});
    await happyHop(fF, 2);
    await home;
    hand.front = false;
    await waves(g, hand, 2);
  } finally {
    if (pic) props.delete(pic);
    hand?.end();
    if (isCurrent(g)) { me.rot = 0; onFours(me); p.eyes = 'center'; }
    if (isCurrent(fF)) F.pose.eyes = 'center';
  }
}

async function alone(g) {
  const me = g.me, p = me.pose, s = me.s;
  let hand = null;
  const ears = behind(me, crownOf), under = () => { const q = ears(); return { x: q.x, y: q.y + 5 * s }; };
  try {
    onFours(me);
    hand = tailHand(me);
    p.variant = 'smile';
    fx.star(me.x - 9 * s, me.y - 17 * s, 460);
    await wait(500, g);
    for (const eyes of ['up', 'right']) {
      await goes(g, hand, under, 360, { look: 'two' });
      await goes(g, hand, ears, 200);
      await waves(g, hand, 3, 0.13, 230);
      await wait(150, g);
      p.variant = null; p.eyes = eyes;                 // Is there somebody?
      await goes(g, hand, under, 90);
      await goesHome(g, hand, 200);
      await wait(620, g);
      p.eyes = 'center'; p.variant = 'smile';
      await wait(420, g);
    }
    await goes(g, hand, under, 360, { look: 'two' });
    await goes(g, hand, ears, 200);
    await waves(g, hand, 2, 0.13, 230);
    // Got it!
    p.variant = 'oops'; p.eyes = 'up'; pulse(me, 'squash');
    await wait(700, g);
    hand.look = 'open';
    await waves(g, hand, 2, 0.2, 260);
    // It boops him on the nose.
    hand.front = true;
    await goes(g, hand, () => ({ x: me.x + 9 * s, y: me.y - 9 * s }), 420, { look: 'point', rot: -Math.PI / 2, arc: 4 });
    await goes(g, hand, () => ({ x: me.x + 6.5 * s, y: me.y - 9.5 * s }), 110);
    p.eyes = 'closed'; pulse(me, 'squash');
    fx.heart(me.x, me.y - 19 * s, s);
    await wait(260, g);
    p.variant = 'smile';
    await goesHome(g, hand, 460);
    hand.front = false; p.eyes = 'center';
    await waves(g, hand, 2);
  } finally {
    hand?.end();
    if (isCurrent(g)) { onFours(me); p.eyes = 'center'; }
  }
}
export const cheese = tokens => (tokens.length > 1 ? together(tokens) : alone(tokens[0]));

export default {
  label: 'His tail makes ears behind heads',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says); asked
    // to (a Show me), whenever there is one.
    const due = !me.idle || clockNow() - (me.cheeseAt ?? -Infinity) > AGAIN * gatherings().wait;
    const F = due && chance(me.idle ? 0.6 : 1) ? cast.filter(q => free(me, q) && Math.hypot(q.x - me.x, q.y - me.y) < NEAR * me.s && (place(me, q, 1) || place(me, q, -1)))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (F && hooks.playWith?.(me, [F], cheese)) { me.cheeseAt = clockNow(); return; }     // together from here
    await alone(g);
    setShape(me, 'normal', 'front');
  },
};
