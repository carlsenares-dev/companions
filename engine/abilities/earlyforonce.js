// Early for once (Trickle and the White Rabbit). He looks at his watch, he's late, off he runs. The hourglass watches that, and turns
// itself over. And everything he just did happens backwards, up to the moment before he looked. So now he has time. Nobody has ever seen
// him have any, and he doesn't know what one does with it. He looks at it from all sides. Then he looks at his watch.
//
// Without him it does this to a leaf: it comes down, and up it goes again. The next time it comes down somewhere else.
//
// The Rabbit needs the host's hooks.playWith (runtime/index.js). early() is the scene with both run tokens (its own first).

import { env, animate, clamp, easeOut, isCurrent, lerp, tick, wait } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import { say } from '../speech.js';
import { friendNow } from './bitride.js';
import { sameSurface } from './company.js';
import { canMeet, comeBeside } from './gatherflowers.js';
import { bigWatch, composed, dash, gasps, runTo, timeOf } from './lateparts.js';
import { placeOn } from './footing.js';
import { drawTurned, EMPTY } from './weapons.js';
import { keepsHat, turnOver, upright } from './runningsand.js';

const AGAIN = 3 * 60000;                   // at most once in this long (ms), at normal activity
const GAP = 17;                            // how far from it he stands (its pixels)
const BODY = ['jump', 'bob', 'rot'], POSE = ['variant', 'legs', 'stride', 'eyes', 'armL', 'armR', 'grip'];

// What somebody does from now on, every frame of it, until stop(): then back(ms) is all of that the other way round. `more`: what else
// belongs to it, as an object whose numbers are kept too.
function taped(g, more = null) {
  const me = g.me, base = baseOf(me.anchor), tape = [], at = () => me.x - (base.geom()?.x1 ?? 0);
  let on = true;
  const take = () => tape.push({ now: clockNow(), x: at(), view: me.target.view, face: me.target.face, body: BODY.map(k => me[k]), pose: POSE.map(k => me.pose[k]), more: more && { ...more } });
  take();
  (async () => { while (on) { await tick(g); if (on) take(); } })().catch(() => {});
  return {
    stop() { on = false; },
    async back(ms) {
      const from = tape[0].now, all = tape.at(-1).now - from;
      let k = tape.length - 1;
      me.moving = true;
      try {
        await animate(ms, g, t => {
          const q = base.geom();
          while (k > 0 && tape[k].now > from + all * (1 - t)) k--;
          const was = tape[k];
          if (q) { me.x = q.x1 + was.x; me.y = q.y; }
          if (me.target.view !== was.view || me.target.face !== was.face) setShape(me, was.view === 'side' ? 'side' : 'normal', was.view, was.face);
          BODY.forEach((name, i) => { me[name] = was.body[i]; });
          POSE.forEach((name, i) => { me.pose[name] = was.pose[i]; });
          if (more) Object.assign(more, was.more);
        });
      } finally { me.moving = false; }
      if (me.anchor && base.geom() && baseOf(me.anchor) === base) me.anchor = { ...me.anchor, dx: tape[0].x };
    },
  };
}

export async function early([g, gR]) {
  const me = g.me, R = gR.me, p = me.pose, r = R.pose, { s } = R;
  const side = await comeBeside(gR, g, GAP);
  if (!side) return;
  const to = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right';
  let watch = null, tape = null;
  const hold = k => { Object.assign(r, k > 0 ? { grip: EMPTY, eyes: to, [side > 0 ? 'armR' : 'armL']: 1.9 } : { grip: null, armL: 'side', armR: 'side' }); };
  // (He holds it on the side away from the hourglass: that one has enough of its own.)
  const shows = () => { watch = bigWatch(R, () => ({ x: R.x + side * 11 * s, y: R.y - R.jump - 11 * s })); return watch; };
  const putsUp = async () => { shows(); hold(1); await animate(260, gR, t => { watch.k = easeOut(t); }); watch.k = 1; };
  const putsAway = async () => { await animate(170, gR, t => { watch.k = 1 - t; }); props.delete(watch); hold(0); };
  const ticks = async n => { for (let k = 0; k < n; k++) await animate(330, gR, t => { watch.tilt = 0.07 * Math.sin(Math.PI * t) * (k % 2 ? -1 : 1); }); watch.tilt = 0; };
  const late = async () => { await gasps(gR); await say(gR, '{time} already!', 950, { vars: { time: timeOf(R) } }); };
  const away = () => runTo(R, side, { most: 46, least: 14 });
  try {
    p.eyes = to;
    await wait(350, gR);
    await putsUp();
    await ticks(2);
    if (away() === null) { await late(); await putsAway(); r.variant = null; p.eyes = 'closed'; await wait(700, g); return; }
    tape = taped(gR, watch);
    await late();
    await animate(150, gR, t => { watch.k = 1 - t; });
    hold(0); r.variant = null;
    await dash(gR, away());
    tape.stop();
    setShape(R, 'normal', 'front');
    r.eyes = 'closed';
    await wait(620, g);
    p.eyes = 'center';
    await wait(420, g);
    p.eyes = 'closed';
    await wait(280, g);
    // Over it goes.
    await turnOver(g, { dir: side, ms: 560 });
    if (!sameSurface(me, R)) return;
    p.eyes = to;
    await tape.back(1500);
    Object.assign(R, { jump: 0, bob: 0, rot: 0 });
    setShape(R, 'normal', 'front');
    Object.assign(watch, { k: 1, tilt: 0 });
    hold(1); r.variant = null; r.eyes = to;
    await wait(620, gR);
    r.eyes = 'wide';
    await ticks(1);
    r.eyes = to;
    await say(gR, 'I am… early?', 1300);
    await putsAway();
    // And now?
    for (const [eyes, ms] of [['center', 520], ['left', 620], ['right', 620], ['up', 820], ['down', 620], ['center', 900]]) { r.eyes = eyes; await wait(ms, gR); }
    p.eyes = 'closed';
    r.eyes = back; await wait(700, gR);
    r.eyes = 'closed'; await wait(900, gR);
    r.eyes = 'center'; p.eyes = to; await wait(300, gR);
    await putsUp();
    await ticks(1);
    await late();
    await putsAway();
    r.variant = null;
    if (away() !== null) await dash(gR, away());
    setShape(R, 'normal', 'front');
    p.eyes = 'center'; await wait(500, g);
    p.eyes = 'closed'; await wait(700, g);
  } finally {
    tape?.stop();
    props.delete(watch);
    if (isCurrent(gR)) composed(R);
    if (isCurrent(g)) { upright(g); p.eyes = 'center'; }
  }
}

// ---------- without him: a leaf ----------
const LEAF = sprite(`
..R.Y
.RRRY
RRRRR
.RRr.
b.r..`, { R: '#E0653A', r: '#B94A2A', Y: '#F5B23E', b: '#8A5A34' }, -2, -2);
const HIGH = 31, OVER = 15;
// Where it is on its way down, t 0 to 1: from high up to `end` (its place, from the middle between the feet), to and fro.
const falls = (end, t) => ({ x: end.x + Math.sin((1 - t) * 8.2) * 5.5 * (1 - t * 0.55), y: lerp(-HIGH, end.y, t), turn: Math.sin((1 - t) * 8.2 + 0.9) * 0.7 * Math.min(1, (1 - t) * 4) + end.turn });

async function leaf(g) {
  const me = g.me, p = me.pose, base = baseOf(me.anchor), at = placeOn(base, me.x, me.y), q = base.geom(), half = 12 * me.s;
  const side = me.x + half < Math.min(q.x2, env.W) ? 1 : -1, end = { x: side * 11, y: -2, turn: 0.2 * side }, top = { x: 1, y: -OVER - 2, turn: -0.15 };
  const bare = me.outfit.head === 'none';    // (asked now: a hat becomes something of its own meanwhile, and then it has none on)
  const o = { kind: 'leaf', owner: me, pos: falls(end, 0), alpha: 0, drawFront(now) {
    const { ctx } = env, a = ctx.globalAlpha, { x, y } = at();
    ctx.globalAlpha = a * o.alpha;
    drawTurned(LEAF, x + o.pos.x * me.s, y + o.pos.y * me.s - me.jump * (o.on ? 1 : 0), me.s, o.pos.turn, me.look, now);
    ctx.globalAlpha = a;
  } };
  const looks = () => { const { x, y } = o.pos; p.eyes = y < -17 ? 'up' : Math.abs(x) < 6 ? (y > -8 ? 'down' : 'center') : x > 0 ? 'right' : 'left'; };
  const comes = async (to, ms) => { await animate(ms, g, t => { o.pos = falls(to, t); o.alpha = clamp(t * 8, 0, 1); looks(); }); };
  await keepsHat(g, async () => {
    props.add(o);
    try {
      await comes(end, 2300);
      await wait(520, g);
      p.eyes = 'center'; await wait(360, g);
      p.eyes = 'closed'; await wait(240, g);
      await turnOver(g, { dir: -side, ms: 620 });
      // Up it goes, just as it came.
      await animate(1700, g, t => { o.pos = falls(end, 1 - t); o.alpha = clamp((1 - t) * 8, 0, 1); looks(); });
      p.eyes = 'up';
      await wait(900, g);
      await comes(bare ? top : { ...end, x: -end.x }, 2100);
      o.on = true;
      p.eyes = bare ? 'up' : side > 0 ? 'left' : 'right';
      await wait(700, g);
      p.eyes = 'closed';
      await wait(900, g);
      await animate(420, g, t => { o.alpha = 1 - t; });
      p.eyes = 'center';
    } finally {
      props.delete(o);
      if (isCurrent(g)) { upright(g); p.eyes = 'center'; }
    }
  });
}

const roomForPair = (me, rabbit) => canMeet(me, rabbit, GAP);

export default {
  roomForPair,
  label: 'Early for once',
  size: ['medium', 'big'],
  partners: ['white-rabbit'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.earlyAt ?? -Infinity) > AGAIN * gatherings().wait;
    const rabbit = due && (await friendNow(g, 'white-rabbit'));
    if (rabbit && roomForPair(me, rabbit) && hooks.playWith?.(me, [rabbit], early)) { me.earlyAt = clockNow(); return; }   // together from here
    if (me.anchor && baseOf(me.anchor).geom()) await leaf(g);
  },
};
