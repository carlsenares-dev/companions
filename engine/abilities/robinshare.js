// He takes from the rich and gives to the poor. A bush comes creeping up to whoever has the most on the screen (gold, a hat, sheer size),
// and moves off again with a purse in it. Then an arrow with a note on it: thanks. The purse goes, by arrow, to whoever has the least,
// wherever that one stands. But now that one has a purse, and the other has none. So he has to take it back, and give it to the poor.
//
// With one friend he finds out sooner, and with nobody about he takes it from his right hand and gives it to his left.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. share() is the scene with every run token,
// his own first, then the one he takes from, then the one he gives to.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, chance, easeInOut, isCurrent, Cancelled } from '../core.js';
import { cast, setShape, spotPoint, handPoint, pulse } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { stoppable } from '../pointer.js';
import { gatherings } from '../activity.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { along, EMPTY } from './weapons.js';
import { putAway } from './archery.js';
import { free, sameSurface, beside } from './company.js';
import { placeOn } from './footing.js';
import { glints, ting } from './gilded.js';
import { shoots, flies, arc, sticks, timeFor, purseProp, ropeProp, leaves, intoBush, outOfBush, crouches, rises, sneaks, roomTo } from './robinparts.js';

const AGAIN = 7 * 60000;         // with friends at most once in this long (ms), at normal activity
const NEAR = 130;                // how far off the rich one may stand (his pixels)
const NOTE = sprite(`
WWWW
WbbW
WWWW
WbWW
WWWw
`, { W: '#FFFDF4', w: '#DDD5C2', b: '#8A8172' }, -2, -2);

// Who has how much. Gold counts for a lot, a hat for something, and one can see from afar who eats well.
const RICH = { midas: 12, leprechaun: 11, 'baby-dragon': 9, kratt: 7, hades: 6, zeus: 6, apollo: 5 };
export const wealth = o => (RICH[o.design.id] || 0) + (/gold/i.test(o.chosen?.skin) ? 6 : 0) + (o.outfit?.head && o.outfit.head !== 'none' ? 3 : 0) + o.shapes.normal.bw * o.shapes.normal.bh / 120;

const halfOf = o => o.shapes.normal.bw / 2 * o.s;
const middle = o => ({ x: o.x, y: o.y - o.jump - (o.shapes.normal.bh / 2 + o.shapes.normal.leg) * o.s });
const onFoot = g => g && isCurrent(g) && g.me.anchor && !g.me.moving;
const toward = (o, x) => { o.pose.eyes = x > o.x ? 'right' : 'left'; };

// A purse on its way from a() to b(), over a small arc.
async function tosses(g, purse, a, b, ms, high = 7) {
  await animate(ms, g, t => {
    const p = a(), q = b();
    purse.at = () => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t) - 4 * high * g.me.s * t * (1 - t) });
    purse.turn = 2 * Math.PI * easeInOut(t) * (q.x < p.x ? -1 : 1);
  });
  purse.turn = 0; purse.at = b;
}
// Somebody has a purse now: it's put away, wherever one like that puts a purse.
async function hasIt(gO, purse) {
  const O = gO.me, q = purse.at();
  ting(q.x, q.y - 3 * O.s, O.s);
  O.pose.eyes = 'closed';
  props.delete(purse);
  if (O.bbox) fx.heart(O.x, O.bbox.t - 2 * O.s, O.s);
  await happyHop(gO, 2);
  if (onFoot(gO)) O.pose.eyes = 'center';
}

export async function share([g, gF, gP]) {
  const me = g.me, p = me.pose, { s } = me, F = gF?.me, P = gP?.me;
  standHere(me);
  if (!me.anchor) return;
  if (!F) { await bothHands(g); return; }
  const robin = g, rich = gF, poor = gP;
  const parted = () => !isCurrent(robin) || !isCurrent(rich);
  [g, gF] = [g, gF].map(one => stoppable(one, parted));
  if (gP) gP = stoppable(gP, parted);
  standHere(F);
  if (!onFoot(gF)) return;
  const out = [], put = o => { out.push(o); return o; }, richHere = () => onFoot(gF), poorHere = () => onFoot(gP);
  try {
    setShape(F, 'normal', 'front');
    await intoBush(g);
    // Up to the rich one, who has a feeling.
    if (!richHere()) return;
    const want = Math.sign(me.x - F.x) || 1, spot = beside(F, want, me);
    const far = () => { const q = spot && spotPoint(me, spot); return q ? q.x - me.x : 0; }, all = Math.abs(far()), speed = Math.max(13, all / s / 3.4);
    F.pose.eyes = far() > 0 ? 'right' : 'left';
    if (all > 4 * s) {
      await sneaks(g, Math.sign(far()), Math.abs(far()) * 0.6, undefined, speed);
      if (!richHere()) return;
      toward(F, me.x); crouches(me);
      await wait(750, g);
      if (!richHere()) return;
      F.pose.eyes = 'center'; await wait(350, g);
      if (!richHere()) return;
      F.pose.eyes = me.x > F.x ? 'left' : 'right';
      rises(me);
      await wait(250, g);
      await sneaks(g, Math.sign(far()) || 1, Math.abs(far()), undefined, speed);
    }
    if (!richHere() || !sameSurface(me, F)) return;
    const side = Math.sign(me.x - F.x) || 1, away = side > 0 ? 'left' : 'right';
    crouches(me);
    F.pose.eyes = away;
    await wait(450, g);
    p.variant = 'bush'; p.eyes = side > 0 ? 'left' : 'right';
    await wait(350, g);
    // In it goes.
    if (!richHere()) return;
    let purseAt;
    const pocket = () => {
      if (richHere()) purseAt = { x: F.x + side * (halfOf(F) - 1.5 * F.s), y: middle(F).y + 3 * F.s };
      return purseAt;
    };
    const first = pocket();
    let purse = put(purseProp(me, pocket));
    fx.star(first.x, first.y - 4 * s, 340);
    await wait(260, g);
    await tosses(g, purse, pocket, () => ({ x: me.x, y: me.y - 6 * s }), 380, 6);
    props.delete(purse);
    leaves(me, me.x, me.y - 9 * s, 9);
    pulse(me, 'squash');
    crouches(me);
    await wait(420, g);
    await sneaks(g, side, Math.min(roomTo(me, side), 11 * s), undefined, 20);
    if (!richHere() || !sameSurface(me, F)) return;
    await outOfBush(g);
    // And his thanks, by arrow.
    if (!richHere() || !sameSurface(me, F)) return;
    const ground = placeOn(baseOf(F.anchor), F.x + side * (halfOf(F) + 4 * s), F.y);
    const note = put(await shoots(g, ground, { dir: -side, draw: 170, aim: 200 }));
    const paper = put({ kind: 'note', owner: me, alpha: 1, drawFront(now) { const q = along(me, note, note.angle, -4.5); blit(NOTE, Math.round(q.x), Math.round(q.y), s, now, null); } });
    props.add(paper);
    await flies(g, note, arc(note, ground, 0), timeFor(note, ground, s));
    sticks(me, note, ground, -side * 2.55);
    putAway(me); setShape(me, 'normal', 'front');
    if (!richHere()) return;
    F.pose.eyes = 'wide'; pulse(F, 'stretch');
    await wait(420, gF);
    if (!richHere()) return;
    toward(F, me.x);
    await say(gF, 'Thanks?', 800);
    if (!richHere()) return;
    F.pose.eyes = 'down';
    // He has a purse in his hand.
    const hand = () => { const h = handPoint(me, 'R'); return { x: h.x, y: h.y + 4 * s }; };
    p.armR = 'reach'; p.eyes = 'center';
    purse = put(purseProp(me, hand));
    glints(hand().x, hand().y - 5 * s, s, 4, 3);
    await wait(500, g);
    if (poorHere()) {
      // Off to the poor one with it, wherever that is.
      toward(me, P.x);
      await say(g, 'For the poor!', 900);
      if (!poorHere()) return;
      const by = Math.sign(me.x - P.x) || 1, base = baseOf(P.anchor), feet = placeOn(base, P.x + by * (halfOf(P) + 4 * s), P.y);
      const at = middle(P), aim = placeOn(base, at.x, at.y);
      const carrier = put(await shoots(g, () => poorHere() ? middle(P) : aim(), { dir: -by, draw: 170, aim: 160 }));
      if (!poorHere()) return;
      purse.at = () => { const q = along(me, carrier, carrier.angle, -3); return { x: q.x, y: q.y + 5 * s }; };
      P.pose.eyes = by > 0 ? 'right' : 'left';
      await flies(g, carrier, arc(carrier, feet, 10 * s), Math.max(420, timeFor(carrier, feet, s, 130)));
      if (!poorHere()) return;
      sticks(me, carrier, feet, -by * 2.6);
      purse.at = () => ({ x: feet().x + by * 4 * s, y: feet().y });
      putAway(me); setShape(me, 'normal', 'front');
      P.pose.eyes = 'wide'; ting(feet().x, feet().y - 5 * s, s);
      await wait(500, g);
      if (!poorHere()) return;
      await happyHop(gP, 2).catch(e => { if (!(e instanceof Cancelled) || poorHere()) throw e; });
      if (!poorHere()) return;
      // Wait a moment.
      if (!richHere()) return;
      toward(me, F.x); await wait(420, g);
      if (!poorHere()) return;
      toward(me, P.x); await wait(420, g);
      if (!poorHere()) return;
      await say(g, 'Now {name} is rich.', 1400, { vars: { name: P.design.name } });
      if (!poorHere()) return;
      // So back it comes, on a rope.
      const from = () => { const h = handPoint(me, 'R'); return { x: h.x, y: h.y }; };
      p.armR = 'reach';
      const rope = put(ropeProp(me, from, () => { const q = purse.at(); return { x: q.x, y: q.y - 5 * s }; }, { shown: 0, sag: 5 * s }));
      await animate(260, g, t => { rope.shown = t; });
      if (!poorHere()) return;
      const lay = purse.at;
      P.pose.eyes = 'wide';
      await animate(Math.max(380, timeFor(lay(), from, s, 150)), g, t => {
        const a = lay(), b = hand(), k = easeInOut(t);
        rope.sag = 5 * s * (1 - t);
        purse.at = () => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) - 4 * 6 * s * k * (1 - k) });
      });
      props.delete(rope); props.delete(carrier);
      purse.at = hand;
      if (poorHere()) P.pose.eyes = me.x > P.x ? 'right' : 'left';
      await wait(260, g);
    } else {
      // A fine purse. And the other one has nothing at all. Nothing...
      p.eyes = 'closed';
      await wait(600, g);
      if (!richHere()) return;
      F.pose.eyes = 'closed'; await wait(260, gF);
      if (!richHere()) return;
      F.pose.eyes = 'down';
      toward(me, F.x);
      await wait(700, g);
      p.eyes = 'wide';
      await wait(350, g);
      if (!richHere()) return;
      toward(me, F.x);
    }
    await say(g, 'For the poor!', 900);
    if (!richHere()) return;
    await tosses(g, purse, hand, pocket, 520, 9);
    if (!richHere()) return;
    p.armR = 'side';
    const done = hasIt(gF, purse);
    p.variant = 'wink'; p.eyes = 'center';
    await done;
    await wait(500, g);
  } finally {
    for (const o of out) props.delete(o);
    if (isCurrent(robin)) {
      putAway(me);
      Object.assign(p, { variant: null, eyes: 'center', sit: false, legs: 'stand', armL: 'side', armR: 'side' });
      me.bob = 0;
      setShape(me, 'normal', 'front');
    }
    for (const o of [rich, poor]) if (onFoot(o)) o.me.pose.eyes = 'center';
  }
}

// Nobody is about. One of his hands has a purse, the other one has nothing.
async function bothHands(g) {
  const me = g.me, p = me.pose, { s } = me;
  let purse = null;
  const at = which => () => { const h = handPoint(me, which); return { x: h.x, y: h.y - s }; };
  try {
    setShape(me, 'normal', 'front');
    Object.assign(p, { holdArm: 'L', grip: EMPTY, armL: 'reach', armR: 'reach', eyes: 'right' });      // (without his bow for once)
    purse = purseProp(me, at('R'));
    glints(at('R')().x, at('R')().y - 4 * s, s, 4, 3);
    await say(g, 'From the rich...', 900);
    await tosses(g, purse, at('R'), at('L'), 420, 5);
    p.eyes = 'left';
    await say(g, '...to the poor.', 900);
    // Hm. Now it's the left one that has everything.
    p.eyes = 'right'; await wait(450, g);
    p.eyes = 'left'; await wait(450, g);
    p.eyes = 'wide'; await wait(350, g);
    for (let k = 0; k < 5; k++) {
      const to = k % 2 ? 'L' : 'R';
      p.eyes = k % 2 ? 'left' : 'right';
      await tosses(g, purse, at(k % 2 ? 'R' : 'L'), at(to), 330 - 30 * k, 5);
      await wait(180 - 30 * k, g);
    }
    p.eyes = 'closed';
    await wait(500, g);
    // It's a good thing he has a hat.
    p.eyes = 'up';
    await tosses(g, purse, at('R'), () => ({ x: me.x, y: me.y - 16 * s }), 380, 7);
    props.delete(purse);
    pulse(me, 'squash');
    Object.assign(p, { armL: 'side', armR: 'side', variant: 'wink', eyes: 'center' });
    await wait(900, g);
  } finally {
    if (purse) props.delete(purse);
    if (isCurrent(g)) { putAway(me); Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side', holdArm: 'R' }); }
  }
}

// Who it is this time: the richest of those on what he stands on, and the poorest of all the others he can see.
function whoms(me) {
  const about = cast.filter(o => free(me, o)).sort((a, b) => wealth(b) - wealth(a)), rich = about.find(o => sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s);
  if (!rich) return [];
  const poor = about.filter(o => o !== rich).pop();
  return poor ? [rich, poor] : [rich];
}

export default {
  label: 'Takes and gives',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const friends = whoms(me);
      if (friends.length && hooks.playWith?.(me, friends, share)) { me.metAt = clockNow(); return; }      // together from here
    }
    await share([g]);
  },
};
