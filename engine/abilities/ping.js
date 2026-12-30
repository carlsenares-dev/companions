// Pinging, Discord's way of getting someone's attention: now and then it turns to a friend on
// screen and reaches out, and a red notification badge flies over and lands over the friend's
// head with a ping, a ripple going out from it. The friend looks up at it, and after a moment it's
// read and gone. With a crowd around it sometimes pings @everyone: a badge for each of them.
// With nobody around, the pings are for itself: they land on its own corner, the count going up
// with each one, until it reads them all and the badge goes away.

import { bystander } from '../records.js';
import { clockNow } from '../clock.js';
import { may, wait, tick, animate, lerp, rand, chance, easeInOut } from '../core.js';
import { recipient, glance, standingBy } from './recipient.js';
import { cast, pointOf, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

const RED = '#ED4245', LIGHT = '#FF9A9C', WHITE = '#FFFFFF';
// Its digits, 3 pixels wide and 5 tall.
const DIGITS = { 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['##.', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.#.', '..#', '##.'] };
const FLY = 450, HOLD = 1900;            // ms a badge flies over, and stays before it's read

// A red badge 7 pixels across with the count in white, around (0, 0).
const badges = new Map();
function badgeArt(n) {
  if (!badges.has(n)) {
    const px = [], digit = DIGITS[Math.min(3, n)];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) {
      if ((r === 0 || r === 6) && (c === 0 || c === 6)) continue;             // round corners
      const d = digit[r - 1]?.[c - 2];
      px.push([c - 3, r - 3, d === '#' ? WHITE : RED]);
    }
    badges.set(n, px);
  }
  return badges.get(n);
}

// A ring going out from a badge that just landed: the ping.
function ripple(x, y, s) {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * Math.PI;
    fx.emit({ kind: 'square', x: x + Math.cos(a) * 3 * s, y: y + Math.sin(a) * 3 * s, vx: Math.cos(a) * 14 * s, vy: Math.sin(a) * 14 * s,
      life: 320, size: 0.5, color: i % 2 ? LIGHT : WHITE, fade: 0.9 });
  }
}

// The badges on screen, drawn in front of everyone on every frame: layer.items, each { n, x, y }
// (the count, and where its middle is).
function badgeLayer(me, scale = null) {
  const layer = { kind: 'badges', owner: me, items: [], drawFront(now) {
    const k = scale === null ? Math.max(1, Math.round(me.s * 0.7)) : scale * me.s;
    for (const b of layer.items) {
      const { x, y } = b.at ? b.at() : b;
      blit(badgeArt(b.n), x - k / 2, y - k / 2, k, now, null);
    }
  } };
  props.add(layer);
  return layer;
}

// Just above a companion's head, a little to the right, where a badge sits.
const overHead = o => ({ x: o.x + 3 * o.s, y: (o.bbox ? o.bbox.t : o.y - 14 * o.s) - 4 * o.s });

// Badges fly from its hand to each friend's head one after another, stay a while and are read.
async function pingFriends(g, friends) {
  const me = g.me, s = me.s, p = me.pose, near = friends[0], dir = Math.sign(near.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L';
  p.eyes = dir > 0 ? 'right' : 'left';
  if (friends.length > 1) { p.armL = p.armR = 'up'; } else p['arm' + arm] = 'reach';
  const recipients = friends.map(recipient);
  await wait(260, g);
  const hand = me.rig?.hand[arm] || [dir * 8, -6], from = { x: me.x + (hand[0] + 0.5) * s, y: me.y + hand[1] * s };
  const list = friends.map((o, i) => ({ o, here: recipients[i], t0: clockNow() + i * 160, landed: false, read: false }));
  const layer = badgeLayer(me);
  try {
    for (;;) {
      await tick(g);
      const now = clockNow();
      let busy = false;
      layer.items = [];
      for (const b of list) {
        const age = now - b.t0;
        if (age < 0) { busy = true; continue; }
        if (b.read || !b.here() || !bystander(b.o, 'look')) continue;
        busy = true;
        const to = overHead(b.o);
        if (age < FLY) {                                         // on its way, in an arc
          const t = easeInOut(age / FLY);
          layer.items.push({ n: 1, x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) - Math.sin(Math.PI * t) * 10 * s });
          continue;
        }
        if (!b.landed) {                                         // ping!
          b.landed = true;
          ripple(to.x, to.y, s);
          if (standingBy(me, b.o)) b.restore = glance(b.o, 'up');           // it looks up at it
        }
        if (age < FLY + HOLD) { layer.items.push({ n: 1, x: to.x, y: to.y + Math.round(Math.sin((age - FLY) / 160)) * 0.5 * s }); continue; }
        b.read = true;                                           // seen: gone in a little burst
        fx.burst(to.x, to.y, s, [RED, LIGHT, WHITE], 8, 6, 0, 300);
        b.restore?.();
      }
      if (now - list[0].t0 > 300) p.armL = p.armR = 'side';
      if (!busy) return;
    }
  } finally {
    props.delete(layer);
    p.armL = p.armR = 'side';
    for (const b of list) b.restore?.();   // cut short
  }
}

// The pings are for itself: badges land on its own top corner, counting up, until it reads them.
async function pingMe(g) {
  const me = g.me, s = me.s, p = me.pose, art = me.design.body.art;
  const corner = () => { const c = pointOf(me, [art[0].length - 1.5, 0.5]); return { x: c.x, y: c.y - s }; };
  const pings = chance(0.5) ? 2 : 3, layer = badgeLayer(me);
  let count = 0, next = clockNow() + 300, readAt = Infinity;
  try {
    for (;;) {
      await tick(g);
      const now = clockNow(), at = corner();
      if (count < pings && now >= next) {                          // another one: ping!
        count++;
        next = now + rand(650, 900);
        ripple(at.x, at.y, s);
        p.eyes = 'right';
        me.jump = s;                                               // it jumps a little at each one
        if (count === pings) readAt = now + 1300;
      }
      me.jump = Math.max(0, me.jump - 0.2 * s);
      if (now >= readAt + 200) break;
      if (now >= readAt) p.eyes = 'closed';                        // it reads them all...
      if (count) layer.items = [{ n: count, x: at.x, y: at.y }];
    }
    const at = corner();                                           // ...and the badge is gone
    fx.burst(at.x, at.y, s, [RED, LIGHT, WHITE], 10, 7, 0, 340);
  } finally {
    props.delete(layer);
    p.eyes = 'center'; me.jump = 0;
  }
}

// A single badge fades in at its corner, is read, and fades out.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes } = p, { target } = me;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const layer = badgeLayer(me, 0.6), width = me.design.body.art[0].length;
  layer.alpha = 0;
  layer.items = [{ n: 1, at: () => pointOf(me, [width - 2, 0]) }];
  try {
    await wait(600, g);
    await animate(1400, g, t => { layer.alpha = easeInOut(t); });
    p.eyes = 'right';
    await wait(2300, g);
    p.eyes = 'closed';
    await animate(1500, g, t => { layer.alpha = 1 - easeInOut(t); });
  } finally {
    props.delete(layer);
    p.eyes = eyes;
    me.target = target;
  }
}

export default {
  label: 'Pings friends',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    if (!me.anchor) return;
    const friends = cast.filter(o => standingBy(me, o) && bystander(o, 'look')).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
    const who = friends.length > 1 && chance(0.3) ? friends : friends.slice(0, 1);
    if (who.length && may(g, who.length > 1 ? 'big' : 'medium', who)) await pingFriends(g, who);
    else await pingMe(g);
    await wait(300, g);
  },
};
