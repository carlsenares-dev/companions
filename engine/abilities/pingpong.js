// Pinging a friend (Packet): now and then it turns to a friend standing about on screen and pings it.
// Its header lights up and a tiny packet of its own kind flies over in an arc; where it lands over
// the friend a ring goes out, and the friend looks up. A moment later the pong comes back the same
// way, and a pill pops up over it with how long that took, "pong 23 ms": the further the friend, the
// longer. With nobody about it pings itself (localhost): out and straight back, "pong 1 ms".

import { bystander } from '../records.js';
import { clockNow } from '../clock.js';
import { may, env, wait, animate, stoppable, lerp, rand, clamp, easeInOut } from '../core.js';
import { recipient, glance, standingBy } from './recipient.js';
import { cast } from '../companion.js';
import { standHere } from '../acts.js';
import { spoken } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawPill, popIn, unitOf } from './badge.js';
import { squish, turn } from './bounce.js';
import { drawMini, lightUp, overHead } from './packetparts.js';

// A ring going out at (x, y).
function ring(x, y, s, colors) {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * Math.PI;
    fx.emit({ kind: 'square', x: x + Math.cos(a) * 3 * s, y: y + Math.sin(a) * 2 * s, vx: Math.cos(a) * 13 * s, vy: Math.sin(a) * 9 * s,
      life: 320, size: 0.45, color: colors[i % colors.length], fade: 0.9 });
  }
}

// The tiny packet flying from a() to b() (read live) in an arc over ms.
async function fly(g, tiny, a, b, ms, high) {
  await animate(ms, g, t => {
    const p = a(), q = b();
    tiny.x = lerp(p.x, q.x, t); tiny.y = lerp(p.y, q.y, t) - Math.sin(Math.PI * t) * high;
  });
}

// Its header brightens and a little packet peeks out, looks around and sinks back in.
async function quiet(g) {
  const me = g.me, p = me.pose, eyes = p.eyes;
  if (!me.anchor) return;
  let level = 0, rise = 0, look = 'center';
  const { paint, restore } = lightUp(me, undefined, () => level);
  const tiny = { kind: 'ping', owner: me, drawFront(now) {
    if (!rise) return;
    const at = overHead(me, 0), s = me.s, ctx = env.ctx, top = Math.max(6.5 * s, at.y);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, env.W, top); ctx.clip();
    ctx.translate(at.x, top + (1 - rise) * 5 * s - rise * 2 * s);
    ctx.scale(0.45, 0.45);
    drawMini(me, 0, 0, s, now, { eyes: look });
    ctx.restore();
  } };
  props.add(tiny);
  const shine = k => { level = k; paint(clockNow()); };
  try {
    p.eyes = 'up';
    await animate(1050, g, t => shine(easeInOut(t)));
    await animate(1250, g, t => { rise = easeInOut(t); });
    for (const eyes of ['left', 'right', 'center']) { look = eyes; await wait(700, g); }
    await animate(1250, g, t => { rise = 1 - easeInOut(t); });
    p.eyes = 'closed';
    await animate(1150, g, t => shine(1 - easeInOut(t)));
  } finally {
    props.delete(tiny);
    restore();
    p.eyes = eyes;
  }
}

export default {
  label: 'Pings friends',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const friend = cast.filter(o => standingBy(me, o) && bystander(o, 'look')).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))
      .find(o => may(g, 'medium', [o]));
    const present = friend && recipient(friend);
    const trip = friend ? stoppable(g, () => !present() || !bystander(friend, 'look')) : g;
    let restoreEyes;
    const ink = [me.look.color('@O', 0, 0, clockNow()), '#FFFFFF'];
    const tiny = { kind: 'ping', owner: me, x: 0, y: 0, on: false, drawFront(now) {
      if (tiny.on) drawMini(me, tiny.x, tiny.y, Math.max(1, Math.round(s / 3)), now, { eyes: 'center' });
    } };
    const pill = { kind: 'pong', owner: me, k: 0, text: '', drawFront() {
      const at = overHead(me, 2);
      drawPill(env.ctx, { x: at.x, y: at.y, u: unitOf(s), color: '#2B3A55', ink: '#FFFFFF', text: pill.text, k: pill.k });
    } };
    props.add(tiny); props.add(pill);
    const restore = lightUp(me, 200);
    try {
      turn(me, 0);
      const here = () => overHead(me, 2), there = friend ? () => overHead(friend, 2) : here;
      p.eyes = friend ? (friend.x < me.x ? 'left' : 'right') : 'up';
      // Sent: its header lights up and the ping is off.
      squish(me, 1);
      await wait(180, trip);
      squish(me, -1);
      tiny.on = true;
      const dist = friend ? Math.hypot(friend.x - me.x, friend.y - me.y) : 0;
      const ms = friend ? clamp(dist / (150 * s) * 1000, 320, 950) : 380, high = friend ? clamp(dist * 0.25, 8 * s, 40 * s) : 12 * s;
      await fly(trip, tiny, here, there, ms, high);
      squish(me, 0);
      // There: a ring, and the friend looks up at it.
      ring(tiny.x, tiny.y, s, ink);
      if (friend && standingBy(me, friend)) restoreEyes = glance(friend, 'up');
      await wait(friend ? 280 : 120, trip);
      // The pong comes back the same way.
      await fly(trip, tiny, there, here, ms, high);
      tiny.on = false;
      restoreEyes?.();
      ring(tiny.x, tiny.y, s, ink);
      p.eyes = 'center';
      pill.text = spoken('pong {ms} ms', { ms: friend ? Math.max(2, Math.round(dist / s / 4 + rand(2, 9))) : 1 });
      await animate(200, g, t => { pill.k = popIn(t); });
      await wait(1300, g);
      await animate(160, g, t => { pill.k = 1 - t; });
    } finally {
      props.delete(tiny); props.delete(pill);
      restore();
      squish(me, 0);
      p.eyes = 'center';
      restoreEyes?.();
    }
  },
};
