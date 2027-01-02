// Shipping a container, Docker's way (Moby Dock): now and then the container on top of its stack
// lifts off its back and unfolds into a full-size shipping container in the air, and off it goes:
// to a friend on screen if one is free (it lands beside them with a thump, its doors swing open and
// out burst confetti and a heart: a delivery), else up and away into the sky. Then a fresh one
// comes down and settles onto the stack with a clunk.
//
// A pest gets shipped off too: the container comes down over it, rattles while it tries to
// get out, and flies off with it inside. In a duel it's a container as big as the other one, who looks
// out through a slot in it, its legs kicking below; it lifts off, and out of the bottom it falls (shipOther).
//
// The top container is the design's "cargo": [col, row], the top left of a 2 x 2 block in its
// drawing in palette letters O (its top row) and o, and its look "shipped" is the drawing without
// it. The container keeps those colors, so it follows the skin.

import { bystander } from '../records.js';
import { may, wait, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { recipient, glance, standingBy } from './recipient.js';
import { cast, pointOf, setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { PARTY_COLORS } from '../game-art.js';
import * as fx from '../particles.js';
import { eyeRows, grab, peeking, put, sizeOf, throwOut } from './caught.js';
import { besideIt, itself } from './heavyblow.js';
import { groundOf } from './weapons.js';

const FULL = [9, 5];             // a container's size once it unfolds, in its pixels
const DUST = ['#E9E2D8', '#D8CFC2'];

// A shipping container w x h of its pixels around (0, 0), its bottom middle: a light top rail,
// ribbed sides and a dark bottom rail. Open, the doors at its end (1 right, -1 left) swing out and
// show its inside.
function crate(w, h, open) {
  const px = [], left = -Math.floor(w / 2), end = open > 0 ? w - 2 : 0;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const inside = open && c >= end && c < end + 2 && r > 0 && r < h - 1;
    px.push([left + c, r - h, inside ? '#1E2A30' : r === 0 ? '@O' : r === h - 1 ? '@o' : c % 2 ? '@o' : '@O']);
  }
  if (open) for (let r = 1; r < h - 1; r++) px.push([open > 0 ? left + w : left - 1, r - h, '@O']);   // a door, swung out
  return px;
}

// The container as a prop: box = { x, y (its bottom middle on screen), w, h, open (0 shut, or the
// side its doors open to), alpha }, drawn
// in front of everyone (so it can come down over a pest) in the colors of its skin.
function crateProp(me, box) {
  const prop = { kind: 'container', owner: me, get alpha() { return box.alpha; },
    drawFront: now => blit(crate(Math.round(box.w), Math.round(box.h), box.open), box.x, box.y, me.s, now, me.look) };
  props.add(prop);
  return prop;
}

// Where the top container sits on its back: its bottom middle on screen.
function onStack(me) {
  const [c, r] = me.design.body.cargo, p = pointOf(me, [c + 0.5, r + 0.5]);
  return { x: p.x, y: p.y + me.s };
}

// The box flies from where it is to `to` (read every frame) over ms in an arc `lift` of its
// pixels high, unfolding to `full` size on the way.
async function fly(g, box, to, ms, lift, full = FULL) {
  const s = g.me.s, x0 = box.x, y0 = box.y, w0 = box.w, h0 = box.h;
  await animate(ms, g, t => {
    const end = to(), k = easeInOut(t);
    box.x = lerp(x0, end.x, k); box.y = lerp(y0, end.y, k) - Math.sin(Math.PI * t) * lift * s;
    const grow = clamp(t / 0.45, 0, 1);
    box.w = lerp(w0, full[0], grow); box.h = lerp(h0, full[1], grow);
  });
}

// Off it goes, up into the sky, swaying a little, until it's gone with a twinkle.
async function shipAway(g, box, full = FULL) {
  const s = g.me.s, x0 = box.x, y0 = box.y, w0 = box.w, h0 = box.h;
  await animate(1300, g, t => {
    const grow = clamp(t / 0.35, 0, 1);
    box.w = lerp(w0, full[0], grow); box.h = lerp(h0, full[1], grow);
    box.x = x0 + Math.sin(t * 7) * 1.2 * s * t;
    box.y = y0 - 34 * s * t * t;
    box.alpha = t < 0.7 ? 1 : (1 - t) / 0.3;
    if (Math.random() < 0.35) fx.emit({ kind: 'square', x: box.x + rand(-3, 3) * s, y: box.y + s, vy: 5 * s, life: 260, size: 0.5, color: '#FFFFFF', fade: 0.7 });
  });
  fx.star(box.x, box.y - 3 * s, 600);
}

// A delivery: down beside the friend (on its side toward the whale, if there's room between them),
// a thump, the doors open and out comes a burst of confetti and a heart. The friend looks at it.
async function deliver(g, box, friend, here) {
  if (!here() || !standingBy(g.me, friend) || !bystander(friend, 'look')) return shipAway(g, box);          // it went off meanwhile
  const me = g.me, s = me.s, base = baseOf(friend.anchor), q = base.geom();
  if (!q) return shipAway(g, box);
  const half = (friend.shape.bw / 2 + 7) * s, clear = (me.shape.bw / 2 + 7) * s;
  let x = friend.x + (me.x > friend.x ? 1 : -1) * half;
  if (Math.abs(x - me.x) < clear) x = friend.x - (me.x > friend.x ? 1 : -1) * half;   // too close to the whale: the far side
  const dx = clamp(x, q.x1 + 6 * s, q.x2 - 6 * s) - q.x1;
  const to = () => { const b = base.geom() || q; return { x: b.x1 + dx, y: b.y }; };
  const dist = Math.hypot(to().x - box.x, to().y - box.y);
  await fly(g, box, to, clamp(dist / (70 * s), 0.7, 1.8) * 1000, clamp(dist / (4 * s), 8, 24));
  fx.burst(box.x, box.y, s, DUST, 10, 8, 20, 360);
  // (Whoever walked on meanwhile doesn't look at it. It opens all the same, and fades.)
  const restore = here() && standingBy(me, friend) && baseOf(friend.anchor).id === base.id ? glance(friend, box.x > friend.x ? 'right' : 'left') : null;
  try {
    await wait(550, g);
    box.open = friend.x > box.x ? 1 : -1;                         // its doors open toward the friend
    const door = box.x + box.open * 3 * s;
    fx.burst(door, box.y - 3 * s, s, PARTY_COLORS, 16, 10, 30, 750);
    fx.heart(door, box.y - 6 * s, s);
    for (let k = 0; k < 3; k++) fx.star(box.x + rand(-5, 6) * s, box.y - rand(5, 10) * s, 500 + k * 120);
    await wait(900, g);
    await animate(380, g, t => { box.alpha = 1 - t; });
    fx.puff(box.x, box.y - 2 * s, s);
  } finally { restore?.(); }
}

// A fresh container comes down out of the sky onto the stack, with a clunk.
async function load(g, { looks = true } = {}) {
  const me = g.me, s = me.s, p = me.pose, box = { ...onStack(me), w: 2, h: 2, open: 0, alpha: 1 };
  const prop = crateProp(me, box);
  try {
    if (looks) p.eyes = 'up';
    await animate(520, g, t => { const at = onStack(me); box.x = at.x; box.y = at.y - 22 * s * (1 - t * t); box.alpha = Math.min(1, t * 4); });
  } finally { props.delete(prop); }
  p.variant = null;
  fx.burst(box.x, box.y, s, DUST, 6, 5, 10, 300);
  await animate(240, g, t => { me.jump = -Math.sin(t * Math.PI) * 0.8 * s; });   // the clunk
  me.jump = 0;
}

// Lifts the top container off its back: its look without it, and the container on its own.
async function liftOff(g, ms = 380) {
  const me = g.me, s = me.s, box = { ...onStack(me), w: 2, h: 2, open: 0, alpha: 1 };
  me.pose.variant = 'shipped';
  const prop = crateProp(me, box), y0 = box.y;
  await animate(ms, g, t => { box.x = onStack(me).x; box.y = y0 - 4 * s * easeOut(t); });
  return { box, prop };
}

// In a duel: down over the other, whose legs stick out below and who looks out through a slot. It rattles, and lifts off
// with it, higher and higher, until its bottom gives way. The container goes on without it.
async function shipOther(g, mite) {
  const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, F = mite.foe, k = F.s, { w, h } = sizeOf(F), legs = Math.max(1, Math.min(2, F.shape.leg || 1));
  if (dir !== me.face) { setShape(me, 'normal', 'front', dir); await wait(160, g); }
  let lift, eyes, full;
  try {
    lift = await liftOff(g, 180);
    const { box } = lift, W = w + 4, H = h - legs + 2, o = itself(mite);
    const over = up => ({ x: besideIt(mite, o, mite.foe.x, W * k, H * k), y: groundOf(mite) - (legs + up) * k });
    p.eyes = dir > 0 ? 'right' : 'left';
    await fly(g, box, () => over(h + 2), 400, 5, [W * k / s, H * k / s]);
    // (From here on it's as big as the other one, in that one's pixels, with its slot.)
    props.delete(lift.prop);
    full = { kind: 'container', owner: me, get alpha() { return box.alpha; }, drawFront(now) {
      const [from, to] = eyeRows(F), row = r => r - legs;
      blit([...crate(W, H, 0), ...(box.slot ? Array.from({ length: (to - from + 3) * (W - 2) }, (_, i) => [1 - Math.floor(W / 2) + i % (W - 2), row(from) + 2 * legs - 1 + Math.floor(i / (W - 2)), '#1E2A30']) : [])], box.x, box.y, k, now, me.look);
    } };
    props.add(full);
    const x0 = box.x, y0 = box.y;
    await animate(110, g, t => { const to = over(0); box.x = lerp(x0, to.x, t); box.y = lerp(y0, to.y, t * t); });
    fx.burst(box.x, box.y, k, DUST, 12, 9, 20, 380);
    if (!grab(mite)) { await animate(260, g, t => { box.alpha = 1 - t; }); return; }
    box.slot = true;
    eyes = peeking(me, mite);
    const x = box.x, ground = groundOf(mite), at = (dx, up) => { box.x = x + dx * k; box.y = ground - (legs + up) * k; put(mite, { x: box.x, y: ground - up * k }); };
    // It rattles: somebody is trying to get out.
    for (let n = 0; n < 2; n++) { await animate(150, g, t => at(Math.round(Math.sin(t * Math.PI * 2) * 1.4), 0)); fx.burst(box.x, box.y, k, mite.colors.slice(0, 3), 4, 6, 10, 260); }
    // Up it goes, and a fresh one comes down onto the stack.
    p.eyes = 'up';
    const fresh = load(g, { looks: false });
    fresh.catch(() => {});
    await animate(480, g, t => at(Math.sin(t * 9) * 1.2 * t, 16 * easeOut(t)));
    // Out it falls.
    props.delete(eyes); box.slot = false;
    fx.burst(box.x, box.y, k, DUST, 8, 8, 10, 280);
    const y1 = box.y, off = animate(420, g, t => { box.y = y1 - 20 * k * t * t; box.alpha = Math.min(1, 2 * (1 - t)); });
    off.catch(() => {});
    await throwOut(g, mite, () => ({ x, y: groundOf(mite) }), { ms: 300, high: 0, turns: 0 });
    mite.down();
    await off;
    fx.star(box.x, box.y - 3 * k, 500);
    await fresh;
  } finally {
    for (const prop of [lift?.prop, full, eyes]) if (prop) props.delete(prop);
    p.eyes = 'center';
    if (p.variant === 'shipped') p.variant = null;
  }
}

const canShip = me => !!me.design.body.cargo && !!me.design.body.variants?.shipped;

export default {
  label: 'Sends container',
  size: 'big',
  range: 'far',
  async idle(g) {
    const me = g.me, p = me.pose;
    if (!me.anchor || !canShip(me)) return;
    // The nearest friend standing around, if any.
    const friend = cast.filter(o => standingBy(me, o) && bystander(o, 'look')).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))
      .find(o => may(g, 'big', [o]));
    const here = friend && recipient(friend);
    p.eyes = 'up';
    await wait(300, g);
    let lift;
    try {
      lift = await liftOff(g);
      p.eyes = 'center';
      if (friend) await deliver(g, lift.box, friend, here); else await shipAway(g, lift.box);
      props.delete(lift.prop);
      await wait(500, g);
      await load(g);
    } finally {
      if (lift) props.delete(lift.prop);
      if (p.variant === 'shipped') p.variant = null;   // cut short: the container is back where it was
    }
    p.eyes = 'center';
    await wait(300, g);
  },
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    if (!canShip(me)) return;
    if (mite.foe) return shipOther(g, mite);
    if (dir !== me.face) { setShape(me, 'normal', 'front', dir); await wait(320, g); }
    let lift;
    try {
      lift = await liftOff(g);
      const { box } = lift;
      // Over the pest, then down on top of it: a container it fits into, antennae and all (a bigger
      // one for a pest that came before everyone was made smaller).
      const k = Math.max(1, mite.s / s), tall = Math.ceil(mite.tall * k);
      const full = [Math.ceil(FULL[0] * k), Math.max(FULL[1], tall)], over = () => ({ x: mite.x, y: mite.y - (tall + 3) * s });
      await fly(g, box, over, clamp(Math.abs(mite.x - box.x) / (60 * s), 0.6, 1.2) * 1000, 6, full);
      const y0 = box.y;
      await animate(130, g, t => { box.x = mite.x; box.y = lerp(y0, mite.y, t * t); });
      mite.alpha = 0;
      fx.burst(box.x, box.y, s, DUST, 12, 9, 20, 380);
      // It rattles: the pest trying to get out.
      const x0 = box.x;
      for (let k = 0; k < 3; k++) {
        await wait(220, g);
        fx.burst(x0, box.y - 1, s, mite.colors.slice(0, 3), 4, 5, 10, 300);
        await animate(160, g, t => { box.x = x0 + Math.sin(t * Math.PI * 4) * 0.6 * s; });
        box.x = x0;
      }
      await wait(250, g);
      // Shipped, pest and all.
      mite.alive = false;
      props.delete(mite);
      await shipAway(g, box, full);
      props.delete(lift.prop);
      await load(g);
    } finally {
      if (lift) props.delete(lift.prop);
      if (p.variant === 'shipped') p.variant = null;
    }
  },
};
