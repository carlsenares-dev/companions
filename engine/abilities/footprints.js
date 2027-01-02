// Sherlock Holmes finds a footprint. "The game is afoot," he says (as he does in the books), and he follows them along with
// his lens, in which one sees them. They lead to a friend, whom he looks at from the feet up. A big eye looks back. And then
// he says something about that friend that nobody can know.
//
// With nobody about they lead a long way off, and back again, to the shoes he has on.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. onTheTrail() is the
// scene with every run token, his own first, for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, pick, lerp, clamp, easeInOut, isCurrent } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say, saying } from '../speech.js';
import { free, sameSurface } from './company.js';
import { goAlong } from './goalong.js';
import { bigLens, takeLens, putLens, larger, eyeOf } from './lens.js';

const AGAIN = 7 * 60000;         // with a friend at most once in this long (ms), at normal activity, whichever of its moves it was
const NEAR = 75, CLOSE = 24;     // how far off a friend may be, and has to be (his pixels)
const STEP = 9;                  // from one print to the next (his pixels)
const REACH = 9, LOW = 6;        // where he holds the lens over the ground: how far before him, and how high
const PRINT = ['.XX..XXX.', 'XXX.XXXXX', 'XXX.XXXXX', '.XX..XXX.'], INK = '#8A7259', PAPER = '#F4E9D2';
// What he sees at once. The first is what he says to Watson when they meet.
const SEEN = [saying('You have been in Afghanistan, I perceive.'), saying('You had toast at 8:14.'), saying('You napped for 43 minutes. On your left side.'),
  saying('You were in the recycle bin. Twice.'), saying('You have been a screensaver.'), saying('You are thinking of a sandwich.')];

const halfOf = o => (o.shapes.normal.bw / 2) * o.s;

// The prints along the surface he is on: { dx (screen pixels from its left end), dir (the way it goes) }. found: how far he has come; only up to there can one see them without the lens.
function trail(me, prints) {
  const base = baseOf(me.anchor), o = { kind: 'footprints', owner: me, prints, found: 0, alpha: 1 };
  o.draw = now => {
    const q = base.geom(), s = me.s;
    if (!q || o.alpha <= 0) return;
    for (const p of prints.slice(0, o.found)) {
      ctxOf(o.alpha * 0.8, c => { c.fillStyle = INK; const x = Math.round(q.x1 + p.dx); c.fillRect(x - s, q.y - s * 0.6, s * 2, s * 0.6); c.fillRect(x + s * (p.dir > 0 ? 1.5 : -2.5), q.y - s * 0.6, s, s * 0.6); });
    }
  };
  // The ones under the lens, as one sees them from above.
  o.under = lens => (ctx, now, k) => {
    const q = base.geom(), s = me.s, r = 9 * s;
    ctx.fillStyle = PAPER; ctx.fillRect(-r, -r, 2 * r, 2 * r);
    if (!q) return;
    const x = lens().x - q.x1;
    prints.forEach((p, i) => {
      const at = (p.dx - x) * k * 0.75;
      if (Math.abs(at) > 14 * s) return;
      ctx.fillStyle = INK;
      PRINT.forEach((row, j) => [...row].forEach((ch, c) => { if (ch === 'X') ctx.fillRect(Math.round(at + (p.dir > 0 ? c - 4.5 : 3.5 - c) * s), Math.round((j - 2 + (i % 2 ? 2.5 : -2.5)) * s), s + 0.5, s + 0.5); }));
      if (Math.abs(at) < 6 * s) o.found = Math.max(o.found, i + 1);
    });
  };
  props.add(o);
  return o;
}
function ctxOf(alpha, fn) { const { ctx } = env; ctx.save(); ctx.globalAlpha *= alpha; fn(ctx); ctx.restore(); }

// The place over the ground before him where he holds the lens.
const ahead = me => () => ({ x: me.x + me.face * REACH * me.s, y: me.y - LOW * me.s });

function turnTo(me, dir) { Object.assign(me.pose, { eyes: 'down', legs: 'stand', sit: false }); setShape(me, 'side', 'side', dir); }
function asBefore(g, ...gone) {
  const me = g.me;
  for (const o of gone) if (o) props.delete(o);
  if (isCurrent(g)) { Object.assign(me, { rot: 0, bob: 0 }); Object.assign(me.pose, { eyes: 'center', variant: null, grip: null, legs: 'stand', armR: 'side' }); setShape(me, 'normal', 'front'); }
}
const fade = (g, o) => animate(500, g, t => { o.alpha = 1 - t; }).then(() => props.delete(o), () => props.delete(o));

export async function onTheTrail([g, fF]) {
  const me = g.me, F = fF.me, p = me.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const base = baseOf(me.anchor), q = base.geom();
  if (!q) return;
  const side = Math.sign(F.x - me.x) || 1, prints = [];
  for (let x = me.x + side * 10 * s; side * (F.x - x) > halfOf(F) * 0.5; x += side * STEP * s) prints.push({ dx: x - q.x1, dir: side });
  let lens = null, steps = null;
  try {
    p.eyes = 'down';
    await wait(300, g);
    turnTo(me, side);
    steps = trail(me, prints);
    lens = bigLens(me, ahead(me));
    lens.show = steps.under(lens.at);
    await wait(180, g);
    await takeLens(g, lens);
    await wait(350, g);
    await say(g, 'The game is afoot.', 1000);
    F.pose.eyes = side > 0 ? 'left' : 'right';
    // Along they go, up to the friend's shoes.
    const stop = () => F.x - side * (halfOf(F) + (me.shapes.side.bw / 2 + 5) * s);
    if (side * (stop() - me.x) > s) await goAlong(g, base, stop());
    if (!sameSurface(me, F)) return;
    turnTo(me, side);
    // And from there up, slowly.
    const from = lens.at(), feet = () => ({ x: F.x - side * halfOf(F) * 0.4, y: F.y - 2 * F.s }), eye = () => eyeOf(F, -side);
    let k = 0, m = 0;
    const over = () => { const a = feet(), b = eye(), y = easeInOut(k); return { x: lerp(a.x, b.x, y), y: lerp(a.y, b.y, y) }; };
    const seen = larger(F, over);
    lens.at = () => { const o = over(); return { x: lerp(from.x, o.x, m), y: Math.min(lerp(from.y, o.y, m), F.y - 5 * s) }; };
    await animate(320, g, t => { m = easeInOut(t); });
    m = 1; lens.show = seen;
    p.eyes = 'center';
    await wait(450, g);
    F.pose.eyes = 'center';
    await animate(1300, g, t => { k = t; p.eyes = t > 0.6 ? 'center' : 'down'; });
    k = 1;
    await wait(500, g);
    for (const ms of [130, 160]) { F.pose.eyes = 'closed'; await wait(ms, g); F.pose.eyes = 'center'; await wait(260, g); }
    F.pose.eyes = 'wide';
    await wait(700, g);
    await putLens(g, lens); lens = null;
    F.pose.eyes = side > 0 ? 'left' : 'right';
    // Aha.
    p.variant = 'aha'; p.armR = 2.2; pulse(me, 'sideSquash');
    await wait(200, g);
    await say(g, pick(SEEN), 2100);
    F.pose.eyes = 'wide'; pulse(F, 'stretch');
    fade(g, steps); steps = null;
    await wait(500, g);
    F.pose.eyes = 'down'; await wait(420, g); F.pose.eyes = side > 0 ? 'left' : 'right';
    await say(fF, 'How did you know?', 1100);
    Object.assign(p, { variant: null, armR: 'side', eyes: 'closed' });
    setShape(me, 'normal', 'front');
    await wait(260, g);
    p.eyes = 'closed';
    await say(g, 'You know my methods.', 1200);
    await wait(250, g);
  } finally {
    asBefore(g, lens, steps);
    if (isCurrent(fF)) F.pose.eyes = 'center';
  }
}

async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, base = baseOf(me.anchor), q = base.geom();
  if (!q) return;
  // Out to the side with more room, and back again.
  const side = me.x - q.x1 < q.x2 - me.x ? 1 : -1, room = (side > 0 ? q.x2 - me.x : me.x - q.x1) / s - 22, far = clamp(room, 12, 40), x0 = me.x, prints = [];
  for (let k = 10; k < far + 12; k += STEP) prints.push({ dx: x0 + side * k * s - q.x1, dir: side });
  let lens = null, steps = null;
  try {
    p.eyes = 'down';
    await wait(300, g);
    turnTo(me, side);
    steps = trail(me, prints);
    lens = bigLens(me, ahead(me));
    lens.show = steps.under(lens.at);
    await wait(180, g);
    await takeLens(g, lens);
    await wait(350, g);
    await say(g, 'The game is afoot.', 1000);
    const home = me.anchor.dx;
    await goAlong(g, base, me.x + side * far * s);
    turnTo(me, side);
    await wait(420, g);
    // They turn round here. So does he.
    p.eyes = 'center'; await wait(300, g);
    for (const o of prints) o.dir = -side;
    turnTo(me, -side);
    await wait(420, g);
    const g1 = base.geom();
    if (!g1) return;
    await goAlong(g, base, g1.x1 + home);
    turnTo(me, -side);
    await wait(200, g);
    // Up to the shoes in the last one. He knows them.
    const from = lens.at(), foot = () => ({ x: me.x + me.face * s, y: me.y - 1.5 * s });
    let m = 0;
    lens.at = () => { const o = foot(); return { x: lerp(from.x, o.x + me.face * 4 * s, m), y: lerp(from.y, me.y - 6 * s, m) }; };
    await animate(380, g, t => { m = easeInOut(t); });
    lens.show = larger(me, foot, { grip: 'none' });
    await wait(900, g);
    p.eyes = 'center'; await wait(500, g); p.eyes = 'down'; await wait(400, g);
    await putLens(g, lens); lens = null;
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    await wait(350, g);
    await say(g, 'Mine.', 1000);
    fade(g, steps); steps = null;
    await wait(300, g);
  } finally { asBefore(g, lens, steps); }
}

export default {
  label: 'Follows tracks',
  size: 'big',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (as the screen's pace for getting together says); asked to (a Show me), whenever there is one.
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait, off = o => Math.abs(o.x - me.x) / me.s;
    const F = due && cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR && off(o) > CLOSE).sort((a, b) => off(a) - off(b))[0];
    if (F && hooks.playWith?.(me, [F], onTheTrail)) { me.metAt = clockNow(); return; }     // together from here
    await alone(g);
  },
};
