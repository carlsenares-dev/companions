// Helping Santa. With Santa on screen (and free) the elf brings him presents for his
// sack: a stack of two in its arms, it trots over (from further off they pop out from behind its
// back when it gets there), Santa holds his sack open (or turns his back, its mouth toward the
// elf), and it tosses them in one after the other; Santa laughs "Ho ho ho!", and the elf cheers.
// Without him about, it looks out for him, a hand over its eyes.
//
// Playing together needs the host's hooks.playWith (runtime/index.js). fillSack() is the meeting
// itself; it moves Santa only as every companion moves (where he stands, a pose, which way he
// faces), with his sack's own point (sack.js).

import { clockNow } from '../clock.js';
import { wait, rand, chance } from '../core.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { canMeet, comeBeside } from './gatherflowers.js';
import { arc } from './pebble.js';
import { EMPTY } from './weapons.js';
import { sackPoint, presentProp, presentAt } from './sack.js';
import { jingle } from './jingle.js';

const AGAIN = 120000;            // on its own, at most one visit in this long (ms)
const STACK = 2;                 // presents it brings

// Where the k-th present of the stack in its arms stands (its bottom middle): held out in front of it,
// side-on, clear of its face; the top one wobbles a little as it goes.
function stackAt(me, k) {
  const s = me.s, wobble = k && me.moving ? Math.round(Math.sin(clockNow() / 150) * 0.6) * s : 0;
  return { x: handPoint(me, 'R').x + me.face * 5 * s + wobble, y: me.y - (2 + k * 5) * s };
}

// Side-on, its arms held out toward `o`.
function holdOut(me, o) {
  setShape(me, 'side', 'side', Math.sign(o.x - me.x) || 1);
  me.pose.armR = 'forward';
}

// The presents popping up into its arms, one after the other, with a twinkle.
async function loadUp(g, o) {
  const me = g.me, stack = [];
  holdOut(me, o);
  await wait(200, g);
  for (let k = 0; k < STACK; k++) {
    const box = presentProp(me, { held: () => stackAt(me, k) });
    stack.push(box);
    fx.star(stackAt(me, k).x, stackAt(me, k).y - 4 * me.s, 380);
    await wait(220, g);
  }
  return stack;
}

// The elf (gE's companion) brings Santa (gS's) presents for his sack.
export async function fillSack(gE, gS) {
  const E = gE.me, S = gS.me, s = E.s;
  standHere(E); standHere(S);
  let stack = [];
  try {
    // Loaded up, if it can walk over to him, it goes to the side it comes from (or the other, for room).
    if (E.anchor && S.anchor && baseOf(E.anchor) === baseOf(S.anchor)) { stack = await loadUp(gE, S); E.carry = true; }
    const gap = Math.ceil((S.shapes.normal.bw + E.shapes.side.bw) / 2 + 8);
    let side = await comeBeside(gE, gS, gap);
    E.carry = false;
    if (!side) side = -(await comeBeside(gS, gE, gap));   // (or he comes over)
    if (!side) return;
    if (stack.length) holdOut(E, S);
    else stack = await loadUp(gE, S);
    // Santa holds his sack open toward it (his back to it, on his right).
    S.pose.grip = EMPTY;                                  // (whatever he carries, put away)
    if (side > 0) { setShape(S, 'side', 'side', -1); await wait(300, gS); }
    Object.assign(S.pose, { armL: 'up', eyes: side > 0 ? 'center' : 'left' });
    E.pose.eyes = side > 0 ? 'left' : 'right';
    await wait(300, gE);
    // In they go, one after the other, from the top.
    while (stack.length) {
      const box = stack.pop();
      E.pose.armR = 'up';
      await wait(160, gE);
      E.pose.armR = 'hold';
      await arc(gE, box, presentAt(box), () => sackPoint(S), 460, 9);
      props.delete(box);
      const q = sackPoint(S);
      fx.star(q.x, q.y - 2 * s, 380);
      fx.burst(q.x, q.y, s, ['#FFFFFF', '#FFE27A'], 5, 6, 0, 260);
      pulse(S, side > 0 ? 'sideSquash' : 'squash');
      jingle(E);
      E.pose.armR = stack.length ? 'forward' : 'side';
      await wait(240, gE);
    }
    // Ho ho ho! He turns round, laughing, and the elf cheers.
    S.pose.armL = 'side';
    setShape(S, 'normal', 'front'); setShape(E, 'normal', 'front');
    await wait(260, gS);
    Object.assign(S.pose, { variant: 'laugh', eyes: 'closed' });
    Object.assign(E.pose, { variant: 'cheer', eyes: 'closed', armL: 'up', armR: 'up' });
    const laugh = say(gS, 'Ho ho ho!', 1100);
    laugh.catch(() => {});
    fx.heart((S.x + E.x) / 2, Math.min(S.y, E.y) - 19 * s, s);
    jingle(E, 2);
    await happyHop(gE, 1);
    Object.assign(E.pose, { armL: 'side', armR: 'side' });
    await laugh;
  } finally {
    for (const box of stack) props.delete(box);
    E.carry = false;
    Object.assign(E.pose, { armL: 'side', armR: 'side', variant: null, eyes: 'center' });
    Object.assign(S.pose, { armL: 'side', variant: null, eyes: 'center', grip: null });
    setShape(S, 'normal', 'front');
  }
}

// He's not about: it looks out for him, a hand over its eyes, this way and that.
async function lookOut(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  try {
    for (const dir of chance(0.5) ? [-1, 1] : [1, -1]) {
      setShape(me, 'side', 'side', dir);
      await wait(260, g);
      Object.assign(p, { armR: 2.3, eyes: dir > 0 ? 'right' : 'left' });
      await wait(rand(900, 1300), g);
      p.armR = 'side';
    }
    setShape(me, 'normal', 'front');
    p.eyes = 'closed';
    await wait(400, g);
    jingle(me);
  } finally {
    Object.assign(p, { armR: 'side', eyes: 'center' });
  }
}

const roomForPair = (me, santa) => canMeet(me, santa, Math.ceil((me.shapes.side.bw + santa.shapes.normal.bw) / 2) + 8);

export default {
  roomForPair,
  label: 'Helps Santa',
  size: [null, 'medium'],
  // Who it does this with (Show me brings him on screen when he isn't: runtime/showme.js).
  partners: ['santa'],
  async idle(g) {
    const me = g.me, now = clockNow();
    if (!me.evil && (!me.idle || now > (me.helpAt || 0))) {   // (asked to, a Show me: always)
      const santa = cast.find(o => o.design.id === 'santa' && !o.evil && free(me, o));
      if (santa && roomForPair(me, santa) && hooks.playWith?.(me, [santa], ([gE, gS]) => fillSack(gE, gS))) { me.helpAt = now + AGAIN; return; }
    }
    await lookOut(g);
  },
};
