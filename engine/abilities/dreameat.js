// Eating bad dreams (the Baku). In Japan a child waking from a nightmare called out "Baku-san, come
// eat my dream!" It tiptoes over to a friend who's asleep and waits. A dark cloud rises over the
// sleeper's head, and in it the sleeper is running from something all eyes and teeth. The Baku
// stretches out its trunk and sucks it up, thing and all, gulp, and what's left of it is a star. A
// good dream takes its place, with a rainbow in it, and the sleeper smiles.
//
// With nobody asleep, a friend standing about may nod off for it (that needs the host's
// hooks.playWith, runtime/index.js), and alone it finds a stray nightmare drifting by.

import { bystander } from '../records.js';
import { clockNow } from '../clock.js';
import { may, env, admit, during, wait, animate, chance, rand, stoppable, isCurrent, easeOut, easeInOut, lerp } from '../core.js';
import { cast, setShape } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { blendHex } from '../color.js';
import { layOver, takeOff } from '../look-over.js';
import { recipient } from './recipient.js';
import { free } from './company.js';
import { dreamProp, trunkTip, crown, nightmareOf, sweetDreamOf, drawShadow, suckUp, gulp, smileOn } from './dreamparts.js';

const AGAIN = 2 * 60000;         // it looks after someone's dreams at most once in this long (ms), at normal activity
const BED = 18;                  // how far a bed or a chair reaches from its middle, in pixels

// Asleep where it can see them, and not looked after just now.
const asleep = (me, o) => o !== me && o.sleeping && o.alpha > 0.5 && o.anchor && o.bbox && !o.held && !o.atHome
  && !(clockNow() - (o.dreamAt ?? -Infinity) < AGAIN / 2);

// A place beside o to eat its dream from, on what o is on (the floor, for one in a bed or a chair),
// on this side of it if there's room; null without one.
function placeBeside(me, o) {
  const on = baseOf(o.anchor), bed = on.kind === 'bed' || on.kind === 'chair', base = bed ? FLOOR : on, q = base.geom(), s = me.s;
  if (!q || q.at) return null;
  const off = (bed ? BED * o.s : o.shape.bw / 2 * o.s) + (me.shapes.side.bw / 2 + 2) * s;
  const lo = q.x1 + 8 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 8 * s, side = Math.sign(me.x - o.x) || 1;
  for (const d of [side, -side]) {
    const x = o.x + d * off;
    if (x < lo || x > hi || !visibleOn(base, x, q.y, s)) continue;
    if (cast.some(c => c !== me && c !== o && c.alpha > 0.5 && Math.abs(c.y - q.y) < 4 * s && Math.abs(c.x - x) < 14 * s)) continue;
    return { ledge: base, dx: x - q.x1, rest: 'stand' };
  }
  return null;
}

// Beside o already: the nightmare rises, it's eaten, and the good dream comes. sleeps(): whether o
// is still asleep. A sleeper that wakes or leaves takes the dream along.
export async function eatDream(g, o, sleeps = () => o.sleeping && o.alpha > 0) {
  const me = g.me, p = me.pose, s = me.s, dir = Math.sign(o.x - me.x) || 1;
  const here = recipient(o);
  if (!here() || !sleeps()) return;
  g = stoppable(g, () => !here() || !sleeps());
  let last = crown(o), bad = null, good = null, smile = null;
  const head = () => (o.alpha > 0 && o.bbox ? (last = crown(o)) : last);
  o.dreamAt = clockNow();
  try {
    setShape(me, 'side', 'side', dir);
    p.eyes = 'up';
    bad = dreamProp(me, { head, mood: 'bad', scene: nightmareOf(o) });
    await animate(750, g, t => { bad.k = t; });
    // It waits a little: the whole of it has to be there.
    const end = clockNow() + 2100;
    while (clockNow() < end && sleeps()) {
      await wait(330, g);
      const h = head();                                    // (a cold sweat)
      fx.emit({ kind: 'square', x: h.x + rand(-5, 5) * o.s, y: h.y + 2 * o.s, vx: rand(-6, 6) * o.s, vy: -rand(4, 9) * o.s, g: 50 * o.s, life: 480, size: 0.6, color: '#9AD3F2', fade: 0.9 });
    }
    p.eyes = 'center';
    await suckUp(g, bad);
    bad = null;
    await gulp(g);
    p.eyes = 'center';
    if (!sleeps()) return;
    // And a good one instead.
    good = dreamProp(me, { head, mood: 'good', scene: sweetDreamOf(o) });
    await animate(800, g, t => { good.k = t; });
    smile = smileOn(me, o);
    if (smile) smile.keep = !o.sleeping;
    p.eyes = 'closed';
    for (let i = 0; i < 3 && sleeps(); i++) {
      const h = head();
      fx.heart(h.x + (i - 1) * 4 * o.s, h.y + o.s, o.s);
      await wait(620, g);
    }
    p.eyes = 'center';
    await say(g, 'Sweet dreams.', 1100);
    await animate(700, g, t => { good.k = 1 - easeOut(t); if (smile) smile.alpha = 1 - t; });
  } finally {
    for (const d of [bad, good, smile]) if (d) props.delete(d);
    p.eyes = 'center';
  }
  setShape(me, 'normal', 'front');
  await wait(260, g);
}

// A friend nods off for it: every run token, its own first.
export async function sleepWell([g, gF]) {
  const me = g.me, F = gF.me, there = () => isCurrent(gF) && cast.includes(F) && F.alpha > 0;
  // The friend's part; should it be called away meanwhile, the rest goes on without it.
  const friend = async play => { if (there()) { try { await play(gF); } catch (e) { if (isCurrent(gF)) throw e; } } };
  standHere(me);
  if (!me.anchor) return;
  let dozing = false;
  const doze = async o => {                                 // on its feet, sagging, a z now and then
    F.rotAround = 'feet';
    for (let i = 0; dozing; i++) {
      if (i % 3 === 0) { const h = crown(F); fx.zed(h.x + 4 * F.s, h.y, F.s); }
      await animate(560, o, t => { F.pose.eyes = 'sleep'; F.rot = 0.025 * Math.sin(t * Math.PI * 2); });
    }
  };
  let nap = null;
  try {
    await friend(async o => {
      setShape(F, 'tall');                                  // a yawn
      F.pose.eyes = 'closed';
      await wait(620, o);
      setShape(F, 'normal', 'front');
      F.pose.eyes = 'sleep';
      dozing = true;
    });
    if (dozing) { nap = doze(gF); nap.catch(() => {}); }
    const spot = there() && placeBeside(me, F);
    if (spot) await travelTo(spot, g, baseOf(spot).id === baseOf(me.anchor).id ? 'walk' : undefined);
    if (spot && there()) await eatDream(g, F, () => dozing && there());
  } finally {
    dozing = false;
    if (isCurrent(gF)) { F.rot = 0; F.pose.eyes = 'center'; }
  }
  await friend(async o => {
    F.rot = 0;
    F.pose.eyes = 'wide';
    await wait(240, o);
    F.pose.eyes = 'center';
    await happyHop(o, 1);
    await say(o, 'I slept so well!', 1200);
  });
}

// Alone: a stray nightmare drifts by, looking for a sleeper, and finds the Baku.
async function stray(g) {
  const me = g.me, p = me.pose, s = me.s, dir = chance(0.5) ? 1 : -1;
  const at = { x: me.x + dir * 34 * s, y: me.y - 16 * s, u: 0 };
  let cloud = null;
  try {
    setShape(me, 'normal', 'front');
    cloud = dreamProp(me, { at: () => ({ x: at.x, y: at.y + Math.sin(clockNow() / 330) * s }), mood: 'bad', size: 0.62,
      scene: ({ x, y, s: S, now, k, pull }) => { if (pull < 0.4) drawShadow(x, y + 3.6 * S, Math.max(1, Math.round(S * 0.5)), now, { face: -dir, size: k * (1 - pull * 1.8) }); } });
    const from = at.x;
    await animate(1700, g, t => { at.x = lerp(from, me.x + dir * 17 * s, easeInOut(t)); cloud.k = Math.min(1, t * 2.4); if (t > 0.35) p.eyes = dir > 0 ? 'right' : 'left'; });
    setShape(me, 'side', 'side', dir);
    p.eyes = 'up';
    await wait(620, g);
    p.eyes = 'center';
    await suckUp(g, cloud, { ms: 1100 });
    cloud = null;
    await gulp(g);
    p.eyes = 'closed';
    await say(g, 'Yum.', 800);
  } finally {
    if (cloud) props.delete(cloud);
    p.eyes = 'center';
  }
  setShape(me, 'normal', 'front');
  await wait(260, g);
}

// A little dream floats by, goes up its trunk puff by puff, and it licks its lips.
async function littleDream(g) {
  const me = g.me, p = me.pose, dir = me.x < env.W / 2 ? 1 : -1;
  standHere(me);
  const { target } = me, { eyes, variant } = p;
  setShape(me, 'side', 'side', dir);
  let cloud = null, drift = 0, lick = 0;
  // The dark underside of the outstretched trunk, from its mouth to its tip.
  const lips = { make(own) {
    return Object.assign(Object.create(own), { moves: true, color(tag, c, r, now, ink) {
      const color = own.color(tag, c, r, now, ink);
      if (tag !== '@d' || color.length !== 7) return color;
      const col = dir > 0 ? c : -1 - c;
      return blendHex(color, own.color('@R', c, r, now), Math.max(0, 1 - Math.abs(col - lick) / 2));
    } });
  } };
  try {
    await wait(600, g);
    const at = () => ({ x: me.x + dir * (13 - Math.round(2 * drift)) * me.s, y: me.y - (10 + Math.round(2 * drift)) * me.s });
    const puffs = [[-3, 0, 2], [-2, 0, 2], [-1, -1, 3], [0, -1, 3], [1, 0, 3], [2, 0, 2], [3, 0, 2]].map(([x, y, r]) => [dir * x, y, r]);
    cloud = dreamProp(me, { at, mood: 'dusk', k: 1, puffs, still: true });
    cloud.alpha = 0;
    p.eyes = 'up';
    await animate(2600, g, t => { drift = t; cloud.alpha = Math.min(1, 3 * t); });
    p.variant = 'inhale'; p.eyes = 'center';
    cloud.to = () => trunkTip(me);
    await animate(4400, g, t => { cloud.pull = t; });
    p.eyes = 'closed';
    layOver(me, lips);
    await animate(2800, g, t => { lick = 1 + 8 * t; });
    takeOff(me, lips);
    p.variant = null;
    await wait(800, g);
    me.target = target;
    await wait(450, g);
  } finally {
    takeOff(me, lips);
    if (cloud) props.delete(cloud);
    me.target = target;
    Object.assign(p, { eyes, variant });
  }
}

export default {
  label: 'Eats bad dreams',
  size: ['small', 'big'],
  async idle(g) {
    if (!may(g, 'big')) return littleDream(g);
    const me = g.me;
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.dreamsAt ?? -Infinity) > AGAIN * gatherings().wait, near = (a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y);
    const o = due && cast.filter(c => asleep(me, c) && bystander(c, 'pose')).sort(near)[0];
    if (o && !admit(me, 'dream', [o])) return;
    standHere(me);
    if (due) {
      // Someone's asleep: over there, on tiptoe.
      const spot = o && placeBeside(me, o);
      if (spot) {
        const here = recipient(o), left = clockNow();
        await travelTo(spot, g);
        if (here() && bystander(o, 'pose') && asleep(me, o) && me.anchor && Math.abs(o.x - me.x) < 44 * me.s && Math.abs(o.y - me.y) < 20 * me.s) {
          await during(g, 'dream', () => { me.dreamsAt = left; return eatDream(g, o, () => o.sleeping && o.alpha > 0 && bystander(o, 'pose')); }, [o]);
        }
        return;
      }
      const friend = chance(me.idle ? 0.5 : 1) && cast.filter(c => free(me, c) && Math.abs(c.y - me.y) < 60 * me.s).sort(near)[0];
      if (friend && placeBeside(me, friend) && hooks.playWith?.(me, [friend], sleepWell, { alone: true })) { me.dreamsAt = clockNow(); return; }   // together from here
    }
    await stray(g);
  },
};
