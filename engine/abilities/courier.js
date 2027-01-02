// Carrying a message (Packet): now and then, with two friends standing about, it zips over to one,
// who hands it a little letter: it flies onto Packet's top, and its header lights up (loaded). Off it
// goes to the other friend, the letter riding on top, and delivers it: the letter flies over, a heart
// pops out of it and the friend hops for joy; a check pops up over both Packet and the one who sent
// it (ACK). With only one friend about it brings that one a letter of its own. Alone, it looks around.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, hopping, its eyes). deliver() is the delivery itself, with
// every run token (Packet's first; no sender: its own letter), for the gallery.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, chance, may, env, easeInOut } from '../core.js';
import { cast, pulse, setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, lookAround, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface, asOne } from './company.js';
import { headTop } from './ontop.js';
import { ack, lightUp, overHead } from './packetparts.js';

const AGAIN = 2.5 * 60000;       // at most once in this long (ms), at normal activity
// The letter: white with its flap's fold and a red heart for a seal, its bottom middle at (0, 0).
const LETTER = ['WWWWWWW', 'WfWWWfW', 'WWfrfWW', 'WWWWWWW'];
const INK = { W: '#FFFFFF', f: '#C9C1B6', r: '#E5484D' };
const LETTER_PX = LETTER.flatMap((row, r) => [...row].map((ch, c) => [c - 3, r - LETTER.length, INK[ch]]));
const POST = LETTER_PX.map(([c, r, color]) => [c, r, r === -1 ? '#547189' : color === INK.r ? '#547189' : color === INK.f ? '#8499AC' : '#BCCFDF']);

// The letter, drawn in front of everyone at (x, y) (its bottom middle), `s` big; while it rides
// somewhere, wherever follow() says.
function letterProp(me, s, { art = LETTER_PX, whole = false } = {}) {
  const prop = { kind: 'letter', owner: me, x: 0, y: 0, on: false, follow: null, alpha: 1, drawFront(now) {
    if (!prop.on) return;
    if (prop.follow) Object.assign(prop, prop.follow());
    if (whole) {
      const ctx = env.ctx;
      ctx.save(); ctx.globalAlpha *= prop.alpha;
      blit(art, prop.x, prop.y, me.s, now, null);
      ctx.restore();
    } else blit(art, prop.x - s / 2, prop.y, Math.max(1, Math.round(s * 0.6)), now, null);
  } };
  props.add(prop);
  return prop;
}

// The letter flies from a() to b() (read live) in an arc.
const flyLetter = (g, letter, a, b, ms = 520) => animate(ms, g, t => {
  const p = a(), q = b();
  letter.x = lerp(p.x, q.x, t); letter.y = lerp(p.y, q.y, t) - Math.sin(Math.PI * t) * 10 * g.me.s;
});

// The delivery, with Packet's token first, then the sender's (or null) and the one it's for.
export async function deliver(gP, gA, gB) {
  const P = gP.me, A = gA?.me, B = gB.me, s = P.s;
  standHere(P); standHere(B); if (A) standHere(A);
  if (!P.anchor || !B.anchor) return;
  const letter = letterProp(P, s), onTop = () => { const q = headTop(P); return { x: q.x, y: q.y }; };
  try {
    if (A) {
      // Over to the sender, who hands it the letter.
      await travelTo(beside(A, Math.sign(P.x - A.x) || 1), gP);
      if (!sameSurface(P, A)) return;
      P.pose.eyes = A.x < P.x ? 'left' : 'right';
      A.pose.eyes = P.x < A.x ? 'left' : 'right';
      pulse(A, 'stretch');
      letter.on = true;
      await flyLetter(gP, letter, () => overHead(A), onTop);
    } else {
      letter.on = true;
      Object.assign(letter, onTop());
    }
    // Loaded: its header lights up, the letter rides on top.
    letter.follow = onTop;
    lightUp(P, 220);
    pulse(P, 'squash');
    await wait(350, gP);
    if (A) A.pose.eyes = 'center';
    // Off to the one it's for.
    await travelTo(beside(B, Math.sign(P.x - B.x) || 1), gP);
    if (!sameSurface(P, B)) return;
    P.pose.eyes = B.x < P.x ? 'left' : 'right';
    B.pose.eyes = P.x < B.x ? 'left' : 'right';
    letter.follow = null;
    await flyLetter(gP, letter, onTop, () => overHead(B));
    // Delivered: a heart pops out of it, and the friend hops for joy.
    letter.on = false;
    fx.burst(letter.x, letter.y - 2 * s, s, ['#FFFFFF', '#E5484D', '#FFC2CC'], 8, 7, 0, 300);
    fx.heart(letter.x, letter.y - 3 * s, s);
    await Promise.all([happyHop(gB, 2), (async () => { await wait(200, gP); ack(P); if (A && A.alpha > 0.5) ack(A); })()]);
    await wait(500, gP);
  } finally {
    props.delete(letter);
    P.pose.eyes = 'center'; B.pose.eyes = 'center';
    if (A) A.pose.eyes = 'center';
  }
}

// A letter lands on Packet, is taken in, and leaves a little green check.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const eyes = p.eyes, { rot, rotAround, bob } = me;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const letter = letterProp(me, me.s, { art: POST, whole: true });
  let dx = 0, rise = 2, level = 0, check;
  const header = lightUp(me, 0, () => level);
  letter.on = true;
  letter.alpha = 0;
  letter.follow = () => {
    const q = headTop(me), s = me.s;
    return { x: me.x + Math.round(dx) * s, y: q.y - Math.round(rise) * s };
  };
  try {
    header.paint(clockNow());
    p.eyes = 'up';
    await animate(1250, g, t => { letter.alpha = t; rise = 2 * (1 - easeInOut(t)); });
    await animate(950, g, t => { level = 0.75 * easeInOut(t); });
    me.rotAround = 'feet';
    await animate(3200, g, t => {
      dx = t === 1 ? 0 : 2 * Math.sin(2 * Math.PI * easeInOut(t));
      me.rot = dx * 0.055;
      const sin = Math.sin(me.rot), cos = Math.cos(me.rot);
      const low = me.rig?.px.reduce((end, [c, r]) => Math.max(end, (c + (sin > 0 ? 1 : 0)) * sin + (r + 1) * cos), 0);
      me.bob = -Math.ceil((low ?? Math.abs(sin) * me.shape.bw / 2) * me.s);
    });
    await animate(1250, g, t => { rise = -3 * easeInOut(t); letter.alpha = 1 - t; level = 0.75 * (1 - t); });
    props.delete(letter);
    p.eyes = 'closed';
    check = ack(me, { hold: 1250, fade: 750 });
    await wait(2750, g);
  } finally {
    props.delete(letter);
    if (check) props.delete(check);
    header.restore();
    p.eyes = eyes;
    Object.assign(me, { rot, rotAround, bob });
  }
}

export default {
  label: 'Brings letters',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever a friend is about.
    const due = !me.idle || clockNow() - (me.deliveredAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due ? cast.filter(o => free(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)) : [];
    const pair = friends.length >= 2 && chance(0.75) ? friends.slice(0, 2) : friends.slice(0, 1);
    if (pair.length && hooks.playWith?.(me, pair, asOne(([gP, ...gs]) => (gs.length === 2 ? deliver(gP, gs[0], gs[1]) : deliver(gP, null, gs[0]))))) {
      me.deliveredAt = clockNow();
      return;
    }
    await lookAround(g);
  },
};
