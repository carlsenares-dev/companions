// "Little hut, little hut, turn your back to the forest, your front to me!" In the tales the hut on
// chicken legs stands with its back to whoever comes, until it's asked. So now and then it turns
// round on its feet, shows you its back and sulks: puffs of smoke, a stamp, "Ask nicely!". It peeps
// round to see whether anyone does. A click is nice enough, and it turns at once. If nobody asks it
// gives in by itself after a while.
//
// With a friend about, the friend comes over and says the words, and round it turns, its window
// flaring up bright: "Come in!".
//
// Its design draws its back as the front look "back" (see hutparts.js).

import { clockNow } from '../clock.js';
import { wait, animate, chance } from '../core.js';
import { cast, setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface, asOne } from './company.js';
import { turnRound, puff, patterFeet, LIGHT, DUST } from './hutparts.js';

const AGAIN = 3 * 60000;         // someone comes to ask at most once in this long (ms), at normal activity

// A stamp of its foot, and a huff out of its chimney.
async function huff(g) {
  const me = g.me;
  await animate(200, g, t => { me.jump = 4 * 2 * me.s * t * (1 - t); });
  me.jump = 0;
  fx.burst(me.x, me.y - me.s, me.s, DUST, 5, 6, 8, 260);
  puff(me, { n: 5, power: 1.4 });
}

// It turns to you with its window blazing, hearts or sparkles over it.
async function welcome(g, dir) {
  const me = g.me, p = me.pose;
  await turnRound(g, 'front', dir);
  p.swap = LIGHT.flare;
  p.eyes = 'wide';
  fx.burst(me.x, me.y - (me.shape.leg + 6) * me.s, me.s, ['#FFF3B8', '#FFD55E', '#F5B23A'], 12, 14, 0, 500);
  puff(me, { n: 4 });
}

const tidy = me => { Object.assign(me.pose, { variant: null, swap: null, legs: 'stand', eyes: 'center' }); me.jump = 0; me.bob = 0; };

async function alone(g) {
  const me = g.me, p = me.pose, dir = chance(0.5) ? 1 : -1;
  try {
    await turnRound(g, 'back', dir);
    await wait(500, g);
    await huff(g);
    await say(g, 'Ask nicely!', 1500);
    await wait(700, g);
    // A peep round the corner, and away again.
    setShape(me, 'side', 'side', -dir);
    await wait(420, g);
    p.eyes = 'wide';
    await wait(520, g);
    setShape(me, 'normal', 'front');
    await wait(300, g);
    await patterFeet(g, 300);
    await huff(g);
    await wait(1300, g);
    // Oh, all right.
    await welcome(g, dir);
    await wait(700, g);
  } finally { tidy(me); }
  await wait(250, g);
}

// The whole scene with a friend, with both run tokens. (Exported for the gallery's strip of it.)
export async function askedNicely([g, f]) {
  const me = g.me, friend = f.me;
  standHere(me); standHere(friend);
  const side = Math.sign(friend.x - me.x) || 1;
  try {
    await turnRound(g, 'back', -side);
    const spot = beside(me, side);
    if (spot) await travelTo(spot, f);
    if (!sameSurface(me, friend)) return;                  // (it couldn't get there)
    const toHut = me.x > friend.x ? 'right' : 'left';
    friend.pose.eyes = toHut;
    await huff(g);
    await wait(350, g);
    await say(f, 'Little hut, turn round to me, please!', 2200);
    await wait(250, g);
    await welcome(g, side);
    await say(g, 'Come in!', 1100);
    for (const o of [me, friend]) fx.heart(o.x, (o.bbox?.t ?? o.y - 20 * o.s) - 2 * o.s, o.s);
    await happyHop(f, 1);
    await wait(400, g);
  } finally { tidy(me); friend.pose.eyes = 'center'; }
}

export default {
  label: 'Turns its back until it\'s asked nicely',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Someone comes to ask only now and then (less often, or never, as the screen's pace for getting
    // together says); asked to, whenever there is someone.
    const due = !me.idle || clockNow() - (me.askedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const far = o => Math.hypot(o.x - me.x, o.y - me.y);
    const friend = due && chance(me.idle ? 0.5 : 1) ? cast.filter(o => free(me, o)).sort((a, b) => far(a) - far(b))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], asOne(askedNicely))) { me.askedAt = clockNow(); return; }   // together from here
    await alone(g);
  },
};
