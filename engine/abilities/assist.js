// Offering help, the Office assistant's way. Now and then it goes over to where you write (the end
// of a line of text, in the writing app if there is one), looks at what you wrote, raises its
// eyebrows, taps on the glass of the screen to get your attention and pops up its famous bubble:
// "It looks like you're writing a letter. Would you like help?", with two choices. With no text
// on screen it offers its help where it is. In between it doesn't come over again for a while.
//
// A pest gets the same treatment ("It looks like you have a bug"): it offers its help, then springs
// onto it (spring.js).
//
// Its eyebrows go up with its design's "brows" look (see brows.js); tapGlass works for anyone.

import { clockNow } from '../clock.js';
import { env, rand, pick, wait } from '../core.js';
import { CARET } from '../acts.js';
import { fits } from '../companion.js';
import { travelTo } from '../travel.js';
import { discoverLedges, visibleOn, windowList } from '../world.js';
import { speak, saying } from '../speech.js';
import * as fx from '../particles.js';
import { springOnto } from './spring.js';
import { raiseBrows } from './brows.js';

const AT_TEXT = { text: saying("It looks like you're writing a letter. Would you like help?"), options: [saying('Get help'), saying('Just type')] };
const ANYWHERE = [
  { text: saying("It looks like you're busy. Would you like help?"), options: [saying('Yes please'), saying('No thanks')] },
  { text: saying("It looks like you're taking a break. Can I help?"), options: [saying('Sure'), saying('Not now')] },
];
// What it says to a pest, by its kind (pestkinds.js), and in a duel.
const AT_PEST = {
  bug: saying('It looks like you have a bug. Would you like help?'),
  glitch: saying('It looks like you have a glitch. Would you like help?'),
  duel: saying("It looks like you're picking a fight. Would you like help?"),
};
const AGAIN = [60000, 150000];      // how long it waits before it comes over to help again

// A place at the end of a line of text where nothing is written above it, as high as it is tall,
// so it doesn't stand in front of your words: in the writing app if there is one, else in any.
function besideText(me) {
  const art = me.design.body.art, wins = windowList();
  const lines = discoverLedges().filter(l => l.kind === 'text');
  for (const app of [CARET.ownerId, null]) {
    const spots = [];
    for (const l of lines.filter(o => !app || o.ownerId === app)) {
      const g = l.geom();
      if (!g || !fits(me, l)) continue;            // no room above the line (a web page's text)
      const s = Math.min(env.S, g.s ?? env.S), half = (art[0].length / 2 + 1) * s, tall = (art.length + 1) * s;
      let lo = g.x1 + half;
      for (const o of lines) {                     // the lines above it in the same app end before it
        const q = o !== l && o.ownerId === l.ownerId && o.geom();
        if (q && q.y < g.y && q.y > g.y - tall) lo = Math.max(lo, q.x1 + half);
      }
      const hi = g.x2 - half, x = rand(lo, hi);
      if (hi >= lo && visibleOn(l, x, g.y, s, wins)) spots.push({ ledge: l, dx: x - g.x1, rest: 'sit' });
    }
    if (spots.length) return pick(spots);
  }
  return null;
}

// It comes right up to the glass of the screen (drawn bigger) and taps on it three times, a
// little flash of light where it taps.
export async function tapGlass(g) {
  const me = g.me, s0 = me.s;
  try {
    for (let k = 1; k <= 2; k++) { me.s = s0 + k; await wait(70, g); }
    for (let k = 0; k < 3; k++) {
      me.s = s0 + 3;
      const b = me.bbox, x = me.x + rand(-2, 2) * s0, y = (b ? b.t : me.y - 14 * s0) + 3 * s0;
      fx.star(x, y, 320);
      fx.burst(x, y, s0, ['#FFFFFF', '#E6F2FF'], 6, 9, 0, 220);
      await wait(80, g);
      me.s = s0 + 2;
      await wait(220, g);
    }
    await wait(200, g);
    for (let k = 1; k >= 0; k--) { me.s = s0 + k; await wait(70, g); }
  } finally { me.s = s0; }
}

// Offers its help where it is, the bubble up while it looks at you.
async function offer(g, { text, options }) {
  const me = g.me, p = me.pose;
  await raiseBrows(g, 500);
  await tapGlass(g);
  p.eyes = 'wide';
  const bubble = await speak(g, text, { options });
  await raiseBrows(g, 600);
  p.eyes = 'center';
  await wait(1400, g);
  await raiseBrows(g, 400);
  await wait(1600, g);
  await bubble.close();
  p.eyes = 'center';
}

export default {
  label: 'Offers help',
  size: 'medium',
  async idle(g) {
    const me = g.me, now = clockNow();
    if (now < (me.helpAgain || 0)) { await raiseBrows(g, 700); return; }   // it helped not long ago: just a look
    me.helpAgain = now + rand(...AGAIN);
    // Over to the end of a line in the writing app, or any text on screen.
    const spot = besideText(me);
    if (spot) {
      await travelTo(spot, g);
      me.pose.eyes = 'left';                          // it reads what you wrote
      await wait(900, g);
      await offer(g, AT_TEXT);
    } else await offer(g, pick(ANYWHERE));
  },
  async attack(g, mite) {
    const me = g.me;
    if (mite.foe) {                                   // (a duel, fights.js: it doesn't wait for an answer, and says so all the way over)
      raiseBrows(g, 520).catch(() => {});
      const bubble = await speak(g, AT_PEST.duel);
      me.pose.eyes = mite.x > me.x ? 'right' : 'left';
      await wait(600, g);
      await Promise.all([springOnto(g, mite), wait(880, g).then(bubble.close)]);
      return;
    }
    await raiseBrows(g, 300);
    const bubble = await speak(g, AT_PEST[mite.type] ?? AT_PEST.bug);
    me.pose.eyes = mite.x > me.x ? 'right' : 'left';
    await wait(1500, g);
    await bubble.close();
    await springOnto(g, mite);
  },
};
