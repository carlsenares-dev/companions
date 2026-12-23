// Nobody at all (Chromie). It puts on a hat and dark glasses, right in front of a friend, and turns gray, and the
// friend looks for it everywhere. Off with them: there it is! What joy. On: gone. Off! On! Off! The friend falls
// for it every time. And when it has laughed itself out, the friend has the hat and the glasses on, and now
// Chromie can't find anybody.
//
// With nobody about it puts them on all the same. "Nobody here." Then a small bird sits down on the hat, and
// stays there. So off with them.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has. peekaboo() is
// the scene with its own run token first, then the friend's.

import { clockNow } from '../clock.js';
import { wait, chance, isCurrent, still } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import { lookFor } from '../skins.js';
import { layOver, liesOn, takeOff } from '../look-over.js';
import * as fx from '../particles.js';
import { free, sameSurface, beside } from './company.js';
import { topAt } from './ontop.js';
import { birdVisit } from './birds.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 90;                 // how far it goes for one (its pixels)
const GRAY = ['#9AA0A6', '#5F6368', '#DADCE0'];

// Its hat, its glasses and the gray they bring along, on and off: how it's drawn, its skin itself stays (a skin
// chosen in the meantime too). In a skin that wears them anyway, off means without them.
export function disguise(me) {
  let worn = null;
  const bare = { make: look => (look.wear ? Object.create(look, { wear: { value: null } }) : null) };
  const gray = { make: (look, design) => Object.create(lookFor(design, 'incognito'), { key: { value: look.key }, label: { value: look.label } }) };
  return on => {
    const next = on === null ? null : on ? gray : bare;
    if (worn && liesOn(me, worn)) takeOff(me, worn, next); else if (next) layOver(me, next);
    worn = next;
  };
}

export async function peekaboo([g, gF]) {
  const me = g.me, p = me.pose, s = me.s, F = gF?.me, fp = F?.pose;
  standHere(me);
  if (!me.anchor) return;
  const wear = disguise(me);
  const set = (on, ms = 0) => {
    wear(on);
    pulse(me, on ? 'squash' : 'stretch');
    fx.burst(me.x, me.y - 11 * s, s, GRAY, on ? 9 : 5, 9, 0, 340);
    return wait(ms, g);
  };
  let hatted = false;
  try {
    if (F) {
      const spot = beside(F, Math.sign(me.x - F.x) || 1, me);
      if (spot) await travelTo(spot, g, 'walk');
      if (!sameSurface(me, F)) return;
      still(gF);
      standHere(F); setShape(F, 'normal', 'front');
    }
    setShape(me, 'normal', 'front');
    if (!F) { await alone(g, set); return; }
    const side = Math.sign(F.x - me.x) || 1, there = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right';
    set(false);
    p.eyes = there; fp.eyes = back;
    await wait(420, g);
    p[side > 0 ? 'armR' : 'armL'] = 'up';
    await wait(320, g);
    // Gone. Where did it go? Not there, and not there, and not behind it.
    p.armL = p.armR = 'side'; p.eyes = 'center';
    await set(true, 260);
    fp.eyes = 'wide'; await wait(420, g);
    for (const eyes of [there, back, 'up']) { fp.eyes = eyes; await wait(300, g); }
    fp.eyes = 'center';
    setShape(F, 'side', 'side', side);
    await wait(620, g);
    // There it is!
    p.armL = p.armR = 'up';
    await set(false, 120);
    setShape(F, 'normal', 'front');
    fp.eyes = 'wide';
    await wait(260, g);
    fx.heart(F.x, (F.bbox?.t ?? F.y - 12 * s) - 2 * s, s);
    fp.eyes = 'closed';
    await happyHop(gF, 2);
    p.armL = p.armR = 'side';
    // Gone! There! Gone! There!
    for (const [gone, found] of [[620, 420], [380, 300], [240, 220]]) {
      await set(true); fp.eyes = chance(0.5) ? 'left' : 'right';
      await wait(gone / 2, g); fp.eyes = fp.eyes === 'left' ? 'right' : 'left'; await wait(gone / 2, g);
      p.armL = p.armR = 'up'; fp.eyes = 'wide'; fp.armL = fp.armR = 'up';
      await set(false); pulse(F, 'stretch');
      await wait(found, g);
      p.armL = p.armR = 'side'; fp.armL = fp.armR = 'side';
    }
    // It laughs so much that it has to shut its eyes. And in the meantime...
    p.eyes = 'closed';
    fp.eyes = back;
    await happyHop(g, 2);
    if (F.outfit.head === 'none' && F.design.outfits?.includes('head')) { F.restoreHead = 'none'; F.outfit = { ...F.outfit, head: 'fedora' }; hatted = true; }
    fp.glasses = true; fp.eyes = 'center';
    pulse(F, 'squash');
    fx.burst(F.x, F.bbox?.t ?? F.y - 12 * s, s, GRAY, 9, 9, 0, 340);
    await happyHop(g, 1);
    await wait(260, g);
    // Oh. Where is everybody?
    p.eyes = there; await wait(480, g);
    p.eyes = 'wide'; await wait(420, g);
    for (const eyes of [back, 'up', there]) { p.eyes = eyes; await wait(330, g); }
    await Promise.all([say(g, 'Hello?', 900), (async () => { await wait(450, gF); await happyHop(gF, 1); })()]);
    await wait(260, g);
  } finally {
    if (me.look) wear(null);
    if (isCurrent(g)) Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
    if (F) {
      if (hatted && 'restoreHead' in F) { F.outfit = { ...F.outfit, head: F.restoreHead }; delete F.restoreHead; }
      if (isCurrent(gF)) Object.assign(fp, { eyes: 'center', armL: 'side', armR: 'side', glasses: false });
    }
  }
}

async function alone(g, set) {
  const me = g.me, p = me.pose;
  set(false);
  p.eyes = 'left'; await wait(420, g);
  p.eyes = 'right'; await wait(420, g);
  p.armL = p.armR = 'up'; await wait(240, g);
  p.armL = p.armR = 'side'; p.eyes = 'center';
  await set(true, 600);
  await say(g, 'Nobody here.', 1100);
  // A few steps on the spot, like anybody.
  for (let i = 0; i < 4; i++) { p.legs = i % 2 ? 'walkA' : 'walkB'; me.bob = i % 2 ? -me.s : 0; await wait(150, g); }
  p.legs = 'stand'; me.bob = 0;
  const bird = birdVisit(me, () => topAt(me, 0.1), { stay: 4300, from: chance(0.5) ? 1 : -1 });
  await wait(1250, g);
  pulse(me, 'squash');
  // It keeps very still. The bird sits there. Oh, all right.
  await wait(1900, g);
  p.armL = p.armR = 'up'; p.eyes = 'up';
  await set(false, 520);
  fx.heart(me.x + 6 * me.s, me.y - 14 * me.s, me.s);
  p.armL = p.armR = 'side';
  const end = clockNow() + 4500;
  while (!bird.gone && clockNow() < end) { p.eyes = clockNow() % 1400 < 500 ? 'up' : 'closed'; await wait(120, g); }
}

export default {
  label: 'Is nobody at all',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // With a friend only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.nobodyAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const off = o => Math.abs(o.x - me.x), friend = cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s).sort((a, b) => off(a) - off(b))[0];
      if (friend && hooks.playWith?.(me, [friend], peekaboo)) { me.nobodyAt = clockNow(); return; }      // together from here
    }
    await peekaboo([g]);
  },
};
