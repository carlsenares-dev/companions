// Telling fortunes (Origami): it folds itself into the paper fortune teller everybody folded at
// school, and a friend comes over and picks a color. It counts that out, open one way, open the
// other, faster and faster, and says what it found under the flap. The friend does what a fortune
// like that asks for. A "Not today." doesn't count: it counts again. With nobody free it tells one
// to itself.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has.
// fortune() is the whole thing with every run token (its own first), for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, pick, chance, isCurrent, readable } from '../core.js';
import { cast, setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say, saying } from '../speech.js';
import { drawText, textWidth } from '../pixelfont.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, beside } from './company.js';
import { shapeOf, foldTeller, backFromTeller } from './folding.js';

const AGAIN = 5 * 60000;         // ms between fortunes told to friends, at the screen's normal pace
const DOTS = ['1', '2', '3', '4'];             // its four colors, letters of its palette
const NOT_TODAY = saying('Not today.');
// What it finds under the flap, and what the friend does then.
const FORTUNES = [
  [saying('Yes!'), 'hop'], [saying('Good luck!'), 'hop'], [saying('Cake. Soon.'), 'hop'], [saying('Look up!'), 'up'],
  [saying('Take a nap.'), 'nap'], [saying('Someone likes you.'), 'love'], [NOT_TODAY, 'sad'],
];

// The number it's at, over its head, in the color that was picked.
function countProp(me, color) {
  const count = { kind: 'fortunecount', owner: me, n: 0, at: 0, drawFront(now) {
    if (!count.n) return;
    const text = String(count.n), r = readable(me.s), u = Math.max(1, Math.round(r * 0.9)), pop = Math.max(0, 1 - (now - count.at) / 160);
    drawText(env.ctx, text, Math.round(me.x - textWidth(text, u) / 2), Math.round(me.y - 20 * me.s - 4.5 * (r - me.s) - pop * 2 * me.s), u, color);
  } };
  props.add(count);
  return count;
}

// It counts to n, opening one way and then the other.
async function countTo(g, n, color) {
  const me = g.me, p = me.pose, count = countProp(me, color);
  for (let k = 1; k <= n; k++) {
    const ms = Math.max(150, 330 - k * 35);
    p.variant = k % 2 ? 'tellerV' : 'tellerH';
    Object.assign(count, { n: k, at: clockNow() });
    await animate(ms, g, t => { me.jump = 1.5 * me.s * Math.sin(Math.PI * t); });
    me.jump = 0;
    p.variant = 'teller';
    await wait(ms * 0.35, g);
  }
  await wait(250, g);
  props.delete(count);
}

// What the friend makes of it.
async function react(g, how) {
  const me = g.me, p = me.pose;
  try {
    if (how === 'hop') await happyHop(g, 2);
    else if (how === 'up') { p.eyes = 'up'; await wait(1300, g); }
    else if (how === 'nap') { p.eyes = 'closed'; for (let k = 0; k < 2; k++) { fx.zed(me.x + 5 * me.s, (me.bbox?.t ?? me.y - 9 * me.s) - 2 * me.s, me.s); await wait(650, g); } }
    else if (how === 'love') { for (let k = 0; k < 3; k++) { fx.heart(me.x + (k - 1) * 3 * me.s, (me.bbox?.t ?? me.y - 9 * me.s) - me.s, me.s); await wait(240, g); } await happyHop(g, 1); }
    else { p.eyes = 'down'; await wait(1100, g); }
  } finally { p.eyes = 'center'; }
}

export async function fortune([g, friend]) {
  const me = g.me, p = me.pose, was = shapeOf(me), there = () => friend && isCurrent(friend) && friend.me.anchor;
  standHere(me);
  setShape(me, 'normal', 'front');
  const other = friend?.me, side = other ? Math.sign(other.x - me.x) || 1 : 1, toMe = side > 0 ? 'left' : 'right';
  try {
    const coming = friend ? travelTo(beside(me, side), friend).catch(() => {}) : null;
    await foldTeller(g, 'teller', { open: true, ms: 140 });
    if (coming) await coming;
    if (there()) other.pose.eyes = toMe;
    p.eyes = there() ? (side > 0 ? 'right' : 'left') : 'center';
    // Pick a color, any color: it shows all four, and one of them it is.
    p.variant = 'tellerV';
    await say(g, 'Pick a color!', 1300);
    const dot = pick(DOTS), color = me.look.color('@' + dot, 0, 0, 0), who = there() ? other : me;
    const top = who.bbox?.t ?? who.y - 12 * who.s;
    for (let k = 0; k < 3; k++) fx.emit({ kind: 'square', x: who.x, y: top - (3 + k * 0.1) * who.s, vy: -2 * who.s, life: 900, size: 2.4 - k * 0.4, color, fade: 1 });
    if (there()) friend && await happyHop(friend, 1).catch(() => {}); else await wait(300, g);
    await wait(350, g);
    let told = pick(FORTUNES);
    p.eyes = 'center';
    for (let round = 0; ; round++) {
      await countTo(g, pick([3, 4, 5]), color);
      p.variant = 'tellerV';
      p.eyes = 'down';
      await wait(300, g);
      p.eyes = 'center';
      const [words, how] = told;
      const heard = there() ? react(friend, how).catch(() => {}) : null;
      await say(g, words, 1500);
      await heard;
      if (words !== NOT_TODAY || round) break;
      told = pick(FORTUNES.filter(([w]) => w !== NOT_TODAY));   // that one doesn't count
    }
    if (!friend) fx.star(me.x + 7 * me.s, me.y - 13 * me.s, 420);
    p.variant = 'teller';
    await wait(260, g);
    await backFromTeller(g, was, { open: true, ms: 120 });
    await wait(200, g);
  } finally {
    me.jump = 0;
    Object.assign(p, { variant: null, eyes: 'center' });
  }
}

export default {
  label: 'Tells future',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.fortuneAt ?? -Infinity) > AGAIN * gatherings().wait;
    const near = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] : null;
    if (near && hooks.playWith?.(me, [near], fortune, { alone: true })) { me.fortuneAt = clockNow(); return; }   // together from here
    await fortune([g]);
  },
};
