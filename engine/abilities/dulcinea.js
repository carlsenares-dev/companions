// Every knight needs a lady to do great things for. Don Quixote has never asked her, and it may be anybody: he walks up to a friend, takes
// off his helmet, goes down on one knee and says it. And off he marches, happy. He doesn't wait for an answer, so the question comes
// too late. With nobody about he tells her from far away.

import { animate, clamp, easeInOut, isCurrent, lerp, wait } from '../core.js';
import { cast, setShape, spanOf, spotPoint, standHere, takesPlace } from '../companion.js';
import { props } from '../stage.js';
import { travelTo } from '../travel.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { beside, sameSurface } from './company.js';
import { withFriend } from './monaparts.js';
import { BARE, LONG, basinProp, couch, hasBasin, roomAlong, shoulder } from './quixoteparts.js';

const HEAD = { x: 0, y: -14.5 }, KNEE = { x: 5, y: -2 };        // where its rim is on his head, and held before him (his pixels)
const toward = dir => (dir > 0 ? 'right' : 'left');
const AHEAD = 11, OFF = 16;                      // how far he reaches before him on his knee, with the basin, and how far he goes off (his pixels)

// The place beside that friend where he speaks to them, or null where there isn't room for both, as on a narrow window.
function placeBeside(me, friend) {
  const spot = beside(friend, Math.sign(me.x - friend.x) || 1, me, 2 * AHEAD), at = spot && spotPoint(me, spot);
  return at && Math.abs(at.x - friend.x) >= friend.shape.bw / 2 * friend.s + AHEAD * me.s ? spot : null;
}
// How many of his pixels it is from his middle to the next one on that side of him (dir: -1, 1).
function nextOne(me, dir) {
  const there = cast.filter(o => o !== me && takesPlace(o) && sameSurface(me, o) && (o.x - me.x) * dir > 0);
  return Math.min(Infinity, ...there.map(o => (Math.abs(o.x - me.x) - Math.max(...spanOf(o).map(Math.abs)) * o.s) / me.s));
}
// The way he looks when he tells her from far away: where there is room before him, and nobody right there.
function farAway(me) {
  const ways = [me.face, -me.face], clear = ways.filter(dir => nextOne(me, dir) >= AHEAD), room = dir => roomAlong(me, dir, 12) >= 12;
  return clear.find(room) ?? clear[0] ?? (nextOne(me, me.face) > nextOne(me, -me.face) ? me.face : -me.face);
}

// scene([his run, the friend's]), for the gallery too.
export async function declares([g, guest]) {
  const me = g.me, p = me.pose, wears = hasBasin(me);
  if (guest) standHere(guest.me);
  // (Without room beside them he tells her from far away after all.)
  const spot = guest && placeBeside(me, guest.me), friend = spot ? guest.me : null;
  if (friend) {
    friend.pose.eyes = toward(me.x - friend.x);
    await travelTo(spot, g, 'walk');
    if (!sameSurface(me, friend)) return;
    friend.pose.eyes = toward(me.x - friend.x);
  }
  const s = me.s, dir = friend ? Math.sign(friend.x - me.x) || 1 : farAway(me);
  // (The lance over his shoulder: upright rather than over whoever stands behind him.)
  const over = Math.min(0.72, Math.asin(clamp((nextOne(me, -dir) - 2) / LONG, 0, 1))), helmet = basinProp(me);
  Object.assign(helmet, { hidden: true, view: 'side', face: dir });
  const puts = (a, b, k) => { helmet.x = dir * lerp(a.x, b.x, k); helmet.y = lerp(a.y, b.y, k) - 2 * Math.sin(Math.PI * k); };
  const goes = (ms, a, b) => animate(ms, g, t => puts(a, b, easeInOut(t)));
  try {
    setShape(me, 'side', 'side', dir);
    p.eyes = toward(dir);
    await animate(340, g, t => couch(me, lerp(0.5, -over, easeInOut(t)), 0.5));
    await wait(300, g);
    // The lance over his shoulder, off with the helmet, and down on his knee.
    if (wears) {
      puts(HEAD, KNEE, 0); helmet.hidden = false; p.variant = BARE;
      await goes(380, HEAD, KNEE);
    }
    setShape(me, 'sideLie', 'side', dir);
    p.variant = wears ? 'kneel' : 'kneelhat';
    if (friend) friend.pose.eyes = 'wide';
    fx.burst(me.x + dir * s, me.y - s, s, ['#EDE7DF', '#D8CFC2'], 4, 4, 14, 260);
    await wait(420, g);
    p.eyes = 'closed';
    await say(g, 'My lady Dulcinea!', 1500);
    fx.heart(me.x, me.y - 17 * s, s);
    await wait(260, g);
    p.eyes = toward(dir);
    await wait(240, g);
    // That was that. Up again, and on.
    setShape(me, 'side', 'side', dir);
    p.variant = wears ? BARE : null;
    await wait(200, g);
    if (wears) { await goes(320, KNEE, HEAD); helmet.hidden = true; p.variant = null; }
    await wait(180, g);
    const off = Math.min(roomAlong(me, -dir, OFF), Math.floor(nextOne(me, -dir)) - 8);
    const leaves = async () => {
      if (off >= 8 && me.anchor) { await travelTo({ ...me.anchor, dx: me.anchor.dx - dir * off * s, rest: 'stand' }, g, 'walk'); return; }
      shoulder(me);
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      await wait(900, g);
    };
    const wonders = async () => {
      if (!friend) return;
      await wait(420, guest);
      friend.pose.eyes = toward(-dir);
      await say(guest, 'Who, me?', 1100);
      await wait(200, guest);
    };
    await Promise.all([leaves(), wonders()]);
    shoulder(me);
    setShape(me, 'normal', 'front');
    p.eyes = 'closed';
    fx.heart(me.x, me.y - 19 * s, s);
    await wait(640, g);
    p.eyes = 'center';
    await wait(160, g);
  } finally {
    props.delete(helmet);
    shoulder(me);
    p.variant = null;
    if (isCurrent(g)) { p.eyes = 'center'; setShape(me, 'normal', 'front'); }
    if (friend && isCurrent(guest)) friend.pose.eyes = 'center';
  }
}

export default {
  label: 'His lady',
  size: ['small', 'medium'],
  idle: g => withFriend(g, declares, placeBeside),
};
