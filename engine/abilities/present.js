// Handing out presents. Now and then Santa picks someone free on screen and goes over to them (or,
// with no room by them, calls them over), reaches over his shoulder into his sack and holds out a
// wrapped present: "Merry Christmas!" He sets it down before them; it rattles, the lid flies off in a
// shower of paper and a little toy pops out (a teddy bear, a train, a top, a duck, a rocking horse or
// a toy soldier). Hearts float up, they hop for joy, and the toy stays a while. With nobody about he
// checks his sack instead: a present pops up out of it, he shakes it by his ear and tucks it back.
//
// Playing with the others needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, a pose, hopping); givePresent() is the meeting itself.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, rand, pick, easeOut } from '../core.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { say, saying } from '../speech.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { canMeet, comeBeside } from './gatherflowers.js';
import { arc } from './pebble.js';
import { EMPTY } from './weapons.js';
import { sackPoint, presentProp, presentAt, confetti, lidOff, toyProp, leaveToy, PAPERS } from './sack.js';

const AGAIN = 90000;             // on his own, at most one present in this long (ms)
const GREETINGS = [saying('Merry Christmas!'), saying('For you!'), saying('Ho ho ho!')];

// Out of his sack over his shoulder and round to his hand on `arm` ('L' or 'R'): the present, held.
async function fromSack(g, arm) {
  const me = g.me, p = me.pose, s = me.s;
  p.armL = 'up';                                         // (the sack is over his left shoulder)
  p.eyes = 'left';
  await wait(320, g);
  let k = 0;
  const box = presentProp(me, { held: () => {
    const a = sackPoint(me), b = handPoint(me, arm);
    return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y + 2 * s, k) - Math.sin(Math.PI * k) * 5 * s };
  } });
  fx.star(sackPoint(me).x, sackPoint(me).y - 2 * s, 360);
  p.armL = 'side';
  p['arm' + arm] = 'hold';
  await animate(380, g, t => { k = easeOut(t); });
  return box;
}

// Santa (gS's companion) gives a present to gF's: over to them, a present out of the sack, set down
// before them, and they open it.
export async function givePresent(gS, gF) {
  const S = gS.me, F = gF.me, s = S.s;
  const gap = Math.ceil((S.shapes.normal.bw + F.shapes.normal.bw) / 2 + 6);
  if (!(await comeBeside(gS, gF, gap)) && !(await comeBeside(gF, gS, gap))) return;   // he goes over, or calls them over
  const toward = Math.sign(F.x - S.x) || 1, arm = toward > 0 ? 'R' : 'L';
  setShape(S, 'normal', 'front'); setShape(F, 'normal', 'front');
  S.pose.grip = EMPTY;                                   // (whatever he carries, put away)
  F.pose.eyes = toward > 0 ? 'left' : 'right';
  let box = null, toy = null;
  try {
    box = await fromSack(gS, arm);
    S.pose.eyes = toward > 0 ? 'right' : 'left';
    say(gS, pick(GREETINGS), 1300).catch(() => {});
    await wait(350, gS);
    // He sets it down before them.
    const spot = { x: F.x - toward * (F.shapes.normal.bw / 2 + 3) * F.s, y: F.y };
    await arc(gS, box, presentAt(box), spot, 420, 5);
    S.pose['arm' + arm] = 'side';
    // It rattles, and off comes the lid in a shower of paper.
    F.pose.eyes = 'down';
    await wait(300, gF);
    for (let k = 0; k < 2; k++) { box.shake = 1; await wait(200, gF); box.shake = 0; await wait(160, gF); }
    pulse(F, 'stretch');
    await animate(180, gF, t => { box.lid = 2 * t; });
    toy = toyProp(S, { x: spot.x, y: spot.y - 2 * s });
    props.delete(box); props.add(box);                   // (in front of the toy inside it)
    lidOff(box);
    confetti(spot.x, spot.y - 5 * s, s, PAPERS[box.paper]);
    // A toy pops up out of it.
    F.pose.eyes = 'wide';
    await animate(420, gF, t => { toy.lift = 7 * easeOut(t); });
    fx.star(toy.x + 2 * s, toy.y - 9 * s, 480);
    await animate(260, gF, t => { box.alpha = 1 - t; });
    const high = toy.lift + 2;                            // (down onto the ground)
    toy.y = spot.y;
    await animate(320, gF, t => { toy.lift = high * (1 - t * t); });
    toy.lift = 0;
    // Hearts, and a hop for joy.
    F.pose.eyes = 'closed'; S.pose.eyes = 'closed';
    for (let k = 0; k < 3; k++) fx.heart(F.x + rand(-4, 4) * s, F.y - (F.shapes.normal.bh + 4) * F.s, s);
    S.pose.variant = 'laugh';
    await happyHop(gF, 2);
    S.pose.variant = null;
    await wait(300, gF);
    leaveToy(toy);
  } finally {
    for (const p of [box, toy]) if (p) props.delete(p);
    Object.assign(S.pose, { armL: 'side', armR: 'side', eyes: 'center', variant: null, grip: null });
    F.pose.eyes = 'center';
  }
}

// No one about: he checks his sack. A present pops up out of it, he shakes it by his ear, and tucks it back.
async function checkSack(g) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  setShape(me, 'normal', 'front');
  let rise = 0, box = null;
  try {
    Object.assign(p, { armL: 'up', eyes: 'left', grip: EMPTY });
    await wait(300, g);
    box = presentProp(me, { held: () => { const q = sackPoint(me); return { x: q.x, y: q.y - rise * s }; } });
    await animate(300, g, t => { rise = 5 * easeOut(t); });
    p.eyes = 'up';
    await wait(250, g);
    box.shake = 1;
    await wait(700, g);
    box.shake = 0;
    p.eyes = 'closed';
    fx.star(sackPoint(me).x + 3 * s, sackPoint(me).y - 9 * s, 400);
    await wait(400, g);
    await animate(300, g, t => { rise = 5 * (1 - t); });
  } finally {
    if (box) props.delete(box);
    Object.assign(p, { armL: 'side', eyes: 'center', grip: null });
  }
}

export default {
  label: 'Gives presents',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me, now = clockNow();
    const friends = cast.filter(o => free(me, o));
    if (friends.length && (!me.idle || now > (me.presentAt || 0))) {   // (asked to, a Show me: always)
      const friend = pick(friends);
      if (canMeet(me, friend, Math.ceil((me.shapes.normal.bw + friend.shapes.normal.bw) / 2) + 6) && hooks.playWith?.(me, [friend], ([gS, gF]) => givePresent(gS, gF))) { me.presentAt = now + AGAIN; return; }   // together from here
    }
    await checkSack(g);
  },
};
