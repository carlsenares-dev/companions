// The Tin Woodman's heart is made of silk and filled with sawdust, and now and then it loses some. Then he takes it out and holds it, and a
// friend sews it up for him: the Scarecrow, who knows about seams, Bobbin, who has wool for anything, or whoever stands nearest. He puts it
// back, and it shines so brightly that one can see it from outside. And then he tells that friend how nice it must be to have one. With
// nobody about he sews it himself.

import { animate, clockNow, easeInOut, env, isCurrent, lerp, wait } from '../core.js';
import { setShape, spotPoint, standHere } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { travelTo } from '../travel.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { beside, sameSurface } from './company.js';
import { asLongAs } from './footing.js';
import { withFriend } from './monaparts.js';
import { GLOWS, axeProp, besideHim, glow, openPlate, picksUp, putsDown, shoulder, trickles } from './tinparts.js';

const OUT = { x: 9, y: -9 }, IN = { x: 0, y: -5 };      // the middle of it in his hand, and in his chest (his pixels from his feet)
const INK = { R: '#E8415A', r: '#FF8FA0', q: '#B92C48' }, THREAD = '#F0B22E', OPEN = '#6E1B33', STEEL = '#8C9DB3';
const HEART = sprite(`
.rR.RR.
rRRRRRq
RRRRRRq
.RRRRq.
..RRq..
...q...`, INK, -3.5, -3);
const SEAM = [[0, -2], [-1, 0], [0, 1]];          // where it is open: the stitches that close it, one after another

// It, with so many stitches in it. way: the side the one with the needle stands on. thread: where that comes from ({ x, y } on screen).
function heartProp(me, way) {
  const o = { kind: 'silkheart', owner: me, x: IN.x, y: IN.y, sewn: 0, needle: null, thread: null,
    at: () => ({ x: me.x + o.x * me.s, y: me.y + o.y * me.s }),
    hole: () => { const q = o.at(); return { x: q.x, y: q.y + 2 * me.s }; },
    // The needle's place at stitch i: on the heart (k 1) or drawn back from it (k 0).
    stitch(i, k) { const q = o.at(), [c, r] = SEAM[i]; return { x: q.x + (c + way * lerp(5, 0.5, k)) * me.s, y: q.y + (r - lerp(3, 0, k)) * me.s }; },
    drawFront(now) {
      const s = me.s, { ctx } = env, q = o.at(), X = Math.round(q.x), Y = Math.round(q.y);
      blit(HEART, X, Y, s, now);
      // (The open seam is dark, and there is gold where it is sewn.)
      for (const [i, [c, r]] of SEAM.entries()) { ctx.fillStyle = i < o.sewn ? THREAD : OPEN; ctx.fillRect(Math.round(X + (c - 0.5) * s), Math.round(Y + r * s), s, s); }
      const n = o.needle, from = n && o.thread?.();
      if (!from) return;
      // The thread hangs through a little, and the needle points at the heart.
      const steps = Math.max(2, Math.round(Math.hypot(n.x - from.x, n.y - from.y) / s));
      ctx.fillStyle = THREAD;
      for (let k = 0; k <= steps; k++) { const t = k / steps; ctx.fillRect(Math.round(lerp(from.x, n.x, t) - s / 4), Math.round(lerp(from.y, n.y, t) + 2.5 * s * 4 * t * (1 - t)), Math.ceil(s / 2), Math.ceil(s / 2)); }
      ctx.fillStyle = STEEL;
      for (let k = 0; k < 3; k++) ctx.fillRect(Math.round(n.x - way * k * 0.7 * s), Math.round(n.y + k * 0.7 * s), Math.ceil(0.7 * s), Math.ceil(0.7 * s));
    } };
  props.add(o);
  return o;
}

// How far apart the two stand for it at least, from middle to middle.
const apart = (me, friend) => friend.shape.bw / 2 * friend.s + 11 * me.s;
// The place beside that friend for it, or null where there isn't room for both, as on a narrow window.
function placeBeside(me, friend) {
  const spot = beside(friend, Math.sign(me.x - friend.x) || 1, me), at = spot && spotPoint(me, spot);
  return at && Math.abs(at.x - friend.x) >= apart(me, friend) ? spot : null;
}
const toward = dir => (dir > 0 ? 'right' : 'left');

// scene([his run, the friend's]), for the gallery too.
export async function mended([g0, guest0]) {
  const me = g0.me, p = me.pose;
  if (guest0) standHere(guest0.me);
  const spot = guest0 && placeBeside(me, guest0.me), friend = spot ? guest0.me : null;
  // (A square less is still room enough: who breathes or turns needn't let go.)
  const near = () => isCurrent(guest0) && sameSurface(me, friend) && Math.abs(me.x - friend.x) >= apart(me, friend) - me.s;
  if (friend) {
    friend.pose.eyes = toward(me.x - friend.x);
    await travelTo(spot, g0, 'walk');
    if (!near()) return;
    friend.pose.eyes = toward(me.x - friend.x);
  }
  // (It's over for both of them when one is taken away, or when there is no room for the two any more.)
  const [g] = friend ? asLongAs([g0], near) : [g0];
  const s = me.s, way = friend ? Math.sign(friend.x - me.x) || 1 : -besideHim(me), arm = way > 0 ? 'armR' : 'armL', other = way > 0 ? 'armL' : 'armR';
  let axe = null, heart = null;
  const goes = (ms, a, b) => animate(ms, g, t => { const k = easeInOut(t); heart.x = way * lerp(a.x, b.x, k); heart.y = lerp(a.y, b.y, k) - 2 * Math.sin(Math.PI * k); });
  let shed = 0;
  // (A little sawdust every now and then, as long as it's open.)
  const leaks = (every = 130) => { const now = clockNow(); if (now - shed < every) return; shed = now; trickles(me, heart.hole); };
  try {
    setShape(me, 'normal', 'front');
    axe = axeProp(me, -way);
    await putsDown(g, axe);
    p.eyes = 'down';
    await wait(260, g);
    // Out with it.
    openPlate(me);
    heart = heartProp(me, way);
    await wait(200, g);
    p[arm] = 1.2;
    await goes(420, IN, OUT);
    if (friend) friend.pose.eyes = 'wide';
    p.eyes = toward(way);
    await animate(900, g, () => leaks());
    if (friend) friend.pose.eyes = toward(-way);
    // Needle and thread.
    heart.thread = friend ? () => ({ x: friend.x - way * Math.max(0, friend.shape.bw / 2 - 1) * friend.s, y: friend.y - 4 * friend.s }) : () => ({ x: me.x + way * 5 * s, y: me.y - 4 * s });
    if (!friend) p[other] = 1.2;
    for (let i = 0; i < SEAM.length; i++) {
      const open = () => { if (i < SEAM.length - 1) leaks(130 + 120 * i); };
      await animate(260, g, t => { heart.needle = heart.stitch(i, easeInOut(t)); open(); });
      heart.sewn = i + 1;
      if (friend) friend.bob = 0;
      await animate(260, g, t => { heart.needle = heart.stitch(i, 1 - easeInOut(t)); if (friend) friend.bob = -Math.round(Math.sin(Math.PI * t)) * friend.s; open(); });
    }
    if (friend) friend.bob = 0;
    heart.needle = null;
    p[other] = 'side';
    const q = heart.at();
    fx.star(q.x, q.y - 2 * s, 480, { color: '#FFD0DA' });
    p.eyes = 'closed';
    await animate(360, g, t => { heart.y = OUT.y - 1.5 * Math.sin(Math.PI * t); });
    // In with it, and how it shines.
    await goes(460, OUT, IN);
    props.delete(heart);
    p[arm] = 'side';
    await animate(500, g, t => glow(me, GLOWS * (t < 0.3 ? 1 : 1 - 0.25 * Math.sin(t * 2 * Math.PI))));
    p.eyes = toward(way);
    await wait(200, g);
    // (That.)
    await say(g, 'It must be nice to have a heart.', 1800);
    if (friend) friend.pose.eyes = 'wide';
    await wait(420, g);
    p.eyes = 'down';
    if (friend) friend.pose.eyes = 'center';
    await animate(700, g, t => glow(me, GLOWS * (1 - t)));
    glow(me, 0);
    await wait(300, g);
    await picksUp(g, axe);
    p.eyes = 'center';
  } finally {
    props.delete(axe); props.delete(heart);
    glow(me, 0);
    shoulder(me);
    p.armL = 'side';
    if (isCurrent(g0)) p.eyes = 'center';
    if (friend && isCurrent(guest0)) { friend.pose.eyes = 'center'; friend.bob = 0; }
  }
}

// (When a friend last sewed is kept with it, for all who can start it: metAt, withFriend.)
const silkheart = {
  label: 'His silk heart',
  size: ['small', 'medium'],
  partners: ['scarecrow', 'spider'],
  idle: g => withFriend(g, mended, placeBeside, silkheart),
};
export default silkheart;
