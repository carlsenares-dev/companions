// Sleeping like a capybara: anywhere, and at once. It turns side-on and plops down into a loaf,
// legs tucked under it and its chin on the ground (its design's "loaf" side view), and it's asleep
// before it lands, a bubble at its nose swelling and shrinking with every slow breath. Now and then
// a little bird lands on its back, has a look round and flies off again; it never notices. Waking,
// the bubble pops, it lifts its head, blinks and gets up.
//
// loafDown and loafUp are for its other moves too (company on its back: company.js).

import { clockNow } from '../clock.js';
import { wait, rand, chance } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import * as fx from '../particles.js';
import { snoreBubble, popBubble } from './snooze.js';
import { birdVisit } from './birds.js';
import { topAt, headTop } from './ontop.js';

const BIRD_EVERY = [6000, 14000];     // ms between birds dropping by while it sleeps

// Its drawing of it lying like a loaf, if it has one.
export const loafArt = me => me.design.body.side?.variants?.loaf?.art;

// Down into a loaf, side-on facing `face`, all at once with a puff of dust. False without a loaf drawing.
export async function loafDown(g, face) {
  const me = g.me, p = me.pose, art = loafArt(me);
  if (!art) return false;
  setShape(me, 'side', 'side', face);
  await wait(220, g);
  Object.assign(p, { sit: false, variant: 'loaf', legs: 'none' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face };
  snapShape(me);
  fx.burst(me.x, me.y - me.s, me.s, ['#E9E2D8', '#D8CFC2'], 6, 6, 10, 300);
  return true;
}

// Back up onto its legs, still side-on.
export async function loafUp(g) {
  const me = g.me;
  Object.assign(me.pose, { variant: null, legs: 'stand' });
  setShape(me, 'side', 'side', me.face);
  snapShape(me);
  await wait(250, g);
}

// Its back, a little behind its middle (where a bird lands), on screen.
const onBack = me => topAt(me, -me.face * 0.25);

export default {
  label: 'Falls asleep anywhere, instantly',
  sleep: {
    // The z's rise from its head, at the front.
    zeds: me => { const q = headTop(me); return { x: q.x, y: q.y - me.s }; },
    async fallAsleep(g) {
      const me = g.me, face = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1;
      if (!await loafDown(g, face)) return;
      me.nextBird = clockNow() + rand(2500, 5000);
      snoreBubble(me);
    },
    // Now and then a bird drops by and sits on its back a while.
    sleeping(me, now) {
      if (now < me.nextBird || me.alpha <= 0) return;
      me.nextBird = now + rand(...BIRD_EVERY);
      birdVisit(me, () => (me.sleeping ? onBack(me) : null), { stay: rand(3000, 5000), from: chance(0.5) ? 1 : -1 });
    },
    async wakeUp(g) {
      const me = g.me;
      popBubble(me);
      me.pose.eyes = 'wide';
      await wait(300, g);
      await loafUp(g);
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
