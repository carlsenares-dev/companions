// The politest creature there is (the kappa of the old Japanese tales). Nobody beats him at sumo: a friend runs
// into him and he doesn't budge, and he pushes the friend away with one hand. But all his strength is in the
// water on his head, and he can't leave a bow unanswered. So the friend bows. He bows back, out it runs, and he
// sinks into a heap. The friend is kind and fills his dish again. He's so grateful that he bows.
//
// With nobody about it's a wagtail, who bows all day long, and a small rain cloud that helps him.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has (walking, its
// eyes, a turn at its feet). bout() is the scene with every run token, his own first, for the gallery.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, chance, lerp, isCurrent, easeOut, easeInOut } from '../core.js';
import { cast, pulse, setShape } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, mirror, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { onFours } from './bluedye.js';
import { dish, bowOut, goLimp, getUp, refill, drift } from './kappadish.js';
import { roomierSide, tight } from './endsof.js';

const AGAIN = 4 * 60000;         // with a friend at most once in this long (ms), at normal activity
const NEAR = 110;                // how far off a friend may stand (his pixels)
const ROOM = 10;                 // how far it's pushed back (its pixels)

const halfOf = o => (o.shapes.normal.bw / 2) * o.s;
// Where a friend stands for it: on `side` of him, with room behind it to be pushed back, or null.
function place(me, F, side) {
  const base = baseOf(me.anchor), q = base.geom();
  if (!q || q.at) return null;
  const x = me.x + side * (halfOf(me) + halfOf(F) + 9 * me.s), end = x + side * (halfOf(F) + (ROOM + 2) * F.s);
  return end >= q.x1 && end <= (base === FLOOR ? castleLeft() : q.x2) ? { ledge: base, dx: x - q.x1, rest: 'stand' } : null;
}
// One stamp of a sumo wrestler: over on one leg, and down with it.
async function stamp(g, d) {
  const me = g.me, s = me.s;
  me.rotAround = 'feet';
  try {
    await animate(420, g, t => { me.rot = d * 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.15)); });
  } finally { me.rot = 0; }
  pulse(me, 'squash');
  for (const k of [-1, 1]) fx.puff(me.x + k * 6 * s, me.y - s, s);
}
// A friend's bow, toward `dir`.
async function bow(g, dir, ms = 1300) {
  const me = g.me;
  me.rotAround = 'feet'; me.pose.eyes = 'closed';
  try { await animate(ms, g, t => { me.rot = dir * 0.3 * Math.min(1, 3 * Math.sin(Math.PI * t)); }); } finally { me.rot = 0; me.pose.eyes = 'center'; }
}
// He mustn't. He looks at you, he trembles, the water slops. He has to.
async function mustBow(g, o, side) {
  const me = g.me, p = me.pose;
  p.eyes = 'wide'; await wait(480, g);
  me.rotAround = 'feet';
  p.eyes = side > 0 ? 'right' : 'left';
  try { await animate(900, g, t => { me.rot = 0.04 * t * Math.sin(clockNow() / 17); o.full = 0.85; o.tilt = 0.7 * t * Math.sin(clockNow() / 60); }); } finally { me.rot = 0; }
  o.full = 1; o.tilt = 0;
  onFours(me, 'side', side); p.eyes = 'closed';
  await bowOut(g, o);
}
// He's up again, and so grateful. Oh no.
async function thanks(g, o, side, more) {
  const me = g.me, p = me.pose;
  getUp(me);
  await wait(380, g);
  p.eyes = side > 0 ? 'right' : 'left';
  await say(g, 'Thank you!', 800);
  onFours(me, 'side', side); p.eyes = 'closed';
  await bowOut(g, o, { ms: 480 });
  await goLimp(g);
  await more();
  getUp(me);
  // This time he keeps his head quite still, and only shuts his eyes for a moment.
  p.eyes = side > 0 ? 'right' : 'left'; await wait(520, g);
  p.eyes = 'closed'; await wait(620, g);
  p.eyes = 'center'; await wait(400, g);
}

async function sumo([g, fF]) {
  const me = g.me, F = fF.me, p = me.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const want = Math.sign(F.x - me.x) || 1, to = place(me, F, want) || place(me, F, -want);
  if (!to) return;
  let o = null;
  try {
    onFours(me);
    o = dish(me);
    const come = travelTo(to, fF);
    come.catch(() => {});
    await say(g, 'Sumo!', 700);
    await stamp(g, 1); await stamp(g, -1);
    await come;
    if (!sameSurface(me, F)) return;
    const side = Math.sign(F.x - me.x) || 1, there = side > 0 ? 'left' : 'right', x0 = F.x;
    F.pose.eyes = there;
    p.variant = 'smile'; p.eyes = side > 0 ? 'right' : 'left';
    // The friend runs into him. Twice. He doesn't notice.
    const gap = Math.abs(F.x - me.x) - halfOf(me) - halfOf(F) + 1.5 * s;
    F.moving = true;
    for (let k = 0; k < 2; k++) {
      await animate(210, fF, t => { F.x = x0 - side * gap * t * t; F.jump = 4 * 3 * F.s * t * (1 - t); });
      F.jump = 0; F.pose.eyes = 'closed'; pulse(F, 'sideSquash');
      fx.star(F.x - side * halfOf(F), F.y - 6 * s, 300);
      await animate(280, fF, t => { F.x = x0 - side * gap * (1 - easeOut(t)); });
      F.pose.eyes = there;
      await wait(200, g);
    }
    // One hand.
    F.x = x0;
    onFours(me, 'side', side); p.eyes = 'closed'; p.armR = 'forward';
    await wait(150, g);
    const x1 = x0 + side * ROOM * F.s;
    F.pose.eyes = 'wide';
    await animate(520, fF, t => { F.x = lerp(x0, x1, easeOut(t)); if (t < 0.6) fx.emit({ kind: 'square', x: F.x - side * halfOf(F), y: F.y - s / 2, vx: -side * 6 * s, vy: -6 * s, g: 30 * s, life: 320, size: 0.8, color: '#D8CFC2', fade: 0.9 }); });
    F.moving = false;
    if (F.anchor && F.anchor.dx !== undefined) F.anchor.dx += x1 - x0;
    p.armR = 'side'; onFours(me); p.variant = 'smile';
    await wait(700, g);
    // The friend thinks. And bows, very politely.
    F.pose.eyes = 'up'; await wait(850, fF);
    fx.star(F.x, F.bbox ? F.bbox.t - 4 * s : F.y - 14 * s, 480);
    F.pose.eyes = there; await wait(300, fF);
    p.eyes = side > 0 ? 'right' : 'left';
    await bow(fF, -side);
    p.variant = null;
    await mustBow(g, o, side);
    await goLimp(g);
    F.pose.eyes = 'closed';
    await happyHop(fF, 2);
    F.pose.eyes = there;
    await wait(500, g);
    // Oh, all right.
    await refill(g, o, { side });
    await thanks(g, o, side, async () => { F.pose.eyes = 'closed'; await wait(700, fF); F.pose.eyes = there; await refill(g, o, { side }); });
    if (F.bbox) fx.heart(F.x, F.bbox.t - 5 * F.s, F.s);
    await wait(300, g);
  } finally {
    o?.end();
    if (isCurrent(g)) { onFours(me); Object.assign(p, { eyes: 'center', nod: 0, armR: 'side' }); me.bob = 0; }
    if (isCurrent(fF)) { F.moving = false; F.jump = 0; F.pose.eyes = 'center'; }
  }
}

// A white wagtail, facing left, its feet on row 0: standing, and with its head down and its tail up.
const COLORS = { w: '#F5F5F0', k: '#26282E', g: '#8E97A3', l: '#4A4A4A' };
const BIRD = { up: ['.kk......', 'kwwk.....', '.wkgg....', '.wwgggkkk', '..www....', '...l.l...'], bow: ['........k', '......kk.', '..gggkk..', '.kkwgg...', 'kwwkww...', '...l.l...'] };
const BIRDS = Object.fromEntries(Object.entries(BIRD).map(([k, rows]) => [k, sprite(rows.join('\n'), COLORS, -4, -6)]));

async function wagtail(g) {
  const me = g.me, p = me.pose, s = me.s, base = baseOf(me.anchor), q = base?.geom();
  if (!q || q.at) return;
  const far = 15 * s, fits = d => { const x = me.x + d * far; return x - 6 * s >= q.x1 && x + 6 * s <= (base === FLOOR ? castleLeft() : q.x2); };
  const side = [chance(0.5) ? 1 : -1].flatMap(d => [d, -d]).find(fits);
  if (!side) return;
  const bird = { kind: 'wagtail', owner: me, look: 'up', x: me.x + side * far, y: me.y, lift: 0, alpha: 0, drawFront(now) {
    const px = BIRDS[bird.look];
    blit(side > 0 ? px : px.map(([c, r, k]) => [-c, r, k]), bird.x, bird.y - bird.lift, s, now, null);
  } };
  const land = bird.x;
  let o = null, cloud = null;
  const nod = async n => { for (let k = 0; k < n; k++) { bird.look = 'bow'; await wait(190, g); bird.look = 'up'; await wait(190, g); } };
  try {
    onFours(me);
    o = dish(me);
    props.add(bird);
    p.eyes = side > 0 ? 'right' : 'left';
    await animate(850, g, t => { const k = easeInOut(t); bird.alpha = 1; bird.x = land + side * 34 * s * (1 - k); bird.lift = (24 * (1 - k) + 2 * Math.abs(Math.sin(t * 24)) * (1 - t)) * s; bird.look = Math.floor(t * 14) % 2 ? 'up' : 'bow'; });
    Object.assign(bird, { x: land, lift: 0, look: 'up' });
    await wait(600, g);
    // It bows! (It does that all day.)
    await nod(2);
    await mustBow(g, o, side);
    await goLimp(g);
    await nod(2);
    await wait(400, g);
    cloud = await refill(g, o, { ladle: false, side: -side, keep: true });
    await thanks(g, o, side, async () => {
      await nod(1);
      const c = cloud; cloud = null;
      await refill(g, o, { ladle: false, cloud: c, side: -side });
    });
    // And one more from the bird. Oh no, you don't.
    await nod(2);
    p.eyes = 'closed'; await wait(500, g);
    await animate(700, g, t => { bird.x = land + side * 40 * s * t * t; bird.lift = 26 * s * t; bird.look = Math.floor(t * 12) % 2 ? 'up' : 'bow'; });
    props.delete(bird);
    p.eyes = 'center';
    await wait(300, g);
  } finally {
    props.delete(bird);
    if (cloud) drift(cloud);
    o?.end();
    if (isCurrent(g)) { onFours(me); Object.assign(p, { eyes: 'center', nod: 0 }); }
  }
}
export const bout = tokens => (tokens.length > 1 ? sumo(tokens) : wagtail(tokens[0]));

// He bows just far enough to keep the water in, and the wagtail answers twice.
async function courtesy(g) {
  const me = g.me, p = me.pose, side = roomierSide(me);
  standHere(me);
  if (tight(me, 13)) return lookAround(g);
  const { target } = me, { eyes, nod } = p;
  setShape(me, 'side', 'side', side);
  const facing = px => side > 0 ? px : mirror(px);
  const up = facing(BIRDS.up), down = facing(BIRDS.bow);
  const bird = { kind: 'wagtail', owner: me, alpha: 0, nod: 0, drawFront(now) {
    const x = me.x + side * 11 * me.s, ctx = env.ctx;
    ctx.globalAlpha = bird.alpha * (1 - bird.nod);
    blit(up, x, me.y, me.s, now, null);
    ctx.globalAlpha = bird.alpha * bird.nod;
    blit(down, x, me.y, me.s, now, null);
  } };
  props.add(bird);
  try {
    p.eyes = 'down';
    await animate(1200, g, t => { bird.alpha = t; });
    for (let i = 0; i < 2; i++) {
      p.eyes = 'closed';
      await animate(2300, g, t => { p.nod = 0.37 * Math.sin(Math.PI * t) ** 2; });
      p.nod = 0; p.eyes = 'down';
      await animate(900, g, t => { bird.nod = t; });
      await wait(700, g);
      await animate(900, g, t => { bird.nod = 1 - t; });
      await wait(500, g);
    }
    await animate(1200, g, t => { bird.alpha = 1 - t; });
    me.target = target;
    await wait(400, g);
  } finally {
    props.delete(bird);
    me.target = target;
    Object.assign(p, { eyes, nod });
  }
}

export default {
  label: 'Bows back',
  size: ['small', 'big'],
  async idle(g) {
    if (!may(g, 'big')) return courtesy(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says); asked
    // to (a Show me), whenever there is one.
    const due = !me.idle || clockNow() - (me.sumoAt ?? -Infinity) > AGAIN * gatherings().wait;
    const F = due && chance(me.idle ? 0.6 : 1) ? cast.filter(q => free(me, q) && Math.hypot(q.x - me.x, q.y - me.y) < NEAR * me.s && (place(me, q, 1) || place(me, q, -1)))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (F && hooks.playWith?.(me, [F], bout)) { me.sumoAt = clockNow(); return; }     // together from here
    await wagtail(g);
  },
};
