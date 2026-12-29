// Keeping a friend warm (Foxi). It snows, and only on the friend. The fox can't watch that: it hops over and lies round
// the friend's neck, as warm as a stove. Now it's the world that has the snow. It stands there a while and thinks about
// it, and then it hops over, too, as close as it gets, and the fox lies round both of them.
//
// With nobody free the fox is out by itself (foxaway.js). It needs the host's hooks.playWith (runtime/index.js), and of
// a friend only what every companion has: its eyes and where its mouth is. lent is the visit with both run tokens
// (Foxi's first).

import { clockNow } from '../clock.js';
import { admit, during, wait, animate, tick, lerp, clamp, chance, rand, pick, isCurrent, easeInOut } from '../core.js';
import { pulse } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, mirror, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { mouthOf } from './anybody.js';
import { sameSurface } from './company.js';
import { friendNear, nextTo } from './gentlefive.js';
import { itsTurn } from './nowandthen.js';
import { apart, breath, foxLeaps, foxProp, frostProp, inABlaze, steam } from './foxparts.js';
import { foxOut } from './foxaway.js';
import { footing } from './footing.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const tags = Object.fromEntries([...'YyhOoRM'].map(k => [k, '@' + k]));
// The two ends of it as it lies there: its head, asleep, looking right, and its tail hanging down.
const HEAD = sprite(`
.O...O..
.OO.OO..
OOOOOO..
OOOOOOO.
Okkhkkhk
.ohhhh..
`, { ...tags, k: '#2A1230' }, -4, -5);
const TAIL = sprite(`
yyyy
Yyyy
YYyy
YYYy
.YYY
.YY.
..Y.
`, tags, -2, 0);

// The fox as a scarf, in front of everybody: from x to x2 (its tail's end first) at the height y, which at() gives.
function scarfProp(me, at) {
  const scarf = { kind: 'scarf', owner: me, drawFront(now) {
    const { x, x2, y } = at(), s = me.s, dir = Math.sign(x2 - x) || 1, n = Math.max(3, Math.round(Math.abs(x2 - x) / s)), X = Math.round(x), Y = Math.round(y + Math.sin(now / 500) * 0.4 * s), px = [];
    for (let c = 0; c < n; c++) px.push([dir > 0 ? c : -c - 1, 0, '@O'], [dir > 0 ? c : -c - 1, 1, c % 5 === 2 ? '@O' : '@o'], [dir > 0 ? c : -c - 1, 2, '@R']);
    blit(px, X, Y, s, now, me.look);
    const low = Math.max(4, Math.floor((me.y - Y) / s) - 1), tail = TAIL.filter(([, row]) => row < low);        // (it doesn't hang down to the ground)
    blit(dir > 0 ? tail : mirror(tail), X + dir * 2 * s, Y, s, now, me.look);
    blit(dir > 0 ? HEAD : mirror(HEAD), Math.round(x2), Y + s, s, now, me.look);
  } };
  props.add(scarf);
  return scarf;
}

export async function lent([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, q = F.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  let own = null, fox = null, frost = null, scarf = null, snowOn = F, shivers = F, over = false;
  // It snows on one of them, and that one shivers, until it's warm again.
  const weather = async () => {
    for (let next = 0, last = clockNow(), puffs = last + 700; !over;) {
      await tick(g);
      const now = clockNow(), ms = now - last;
      last = now;
      if (snowOn && now > next) {
        next = now + 75;
        const o = snowOn, half = Math.min(9, o.shape.bw / 2 + 1) * o.s, top = (o.bbox?.t ?? o.y - 14 * o.s) - 9 * s;
        fx.emit({ kind: 'square', x: o.x + rand(-half, half), y: top, vx: rand(-1, 1) * s, vy: rand(9, 13) * s, life: 1100, size: rand(0.5, 1), color: pick(['#FFFFFF', '#D5E6F5', '#EAF3FA']), fade: 1, wobble: true });
      }
      for (const o of [me, F]) if (o === shivers) o.rot = Math.sin(now / 24) * 0.04; else if (Math.abs(o.rot) < 0.05) o.rot = 0;
      if (shivers === me && now > puffs) { puffs = now + 900; breath(me, Math.sign(F.x - me.x) || 1); }
      if (frost) frost.cold = clamp(frost.cold + ms * (shivers === me ? 0.00045 : -0.0018), 0, 1);
    }
  };
  const visit = async () => {
    const side = Math.sign(F.x - me.x) || 1;
    own = footing(me);
    p.eyes = side > 0 ? 'right' : 'left'; q.eyes = 'up';
    await wait(900, g);
    q.eyes = 'wide';
    await wait(1100, g);
    // Off it goes, and round the friend's neck.
    await inABlaze(g, () => { apart(me, true); frost = frostProp(me); fox = foxProp(me, me.x, me.y - 4 * s); fox.dir = side; fox.frame = 'run1'; }, 420);
    const neck = Math.max(F.y - mouthOf(F).y - s, (F.shape.leg + 2.5) * F.s), half = Math.min(13, F.shape.bw / 2 + 1) * F.s;      // (how high its neck is)
    await foxLeaps(g, fox, () => ({ x: F.x, y: F.y - neck + 4 * s }), 460, 7);
    props.delete(fox);
    let shared = 0;
    const low = Math.min(neck, 7 * s);
    scarf = scarfProp(me, () => ({ x: lerp(F.x - side * half, me.x - side * 6 * s, shared), x2: F.x + side * half, y: F.y - lerp(neck, low, shared) }));
    snowOn = null; shivers = null;
    pulse(F, 'squash');
    q.eyes = 'closed';
    await wait(700, g);
    fx.heart(F.x, (F.bbox?.t ?? F.y - 14 * F.s) - 3 * s, s);
    await wait(500, g);
    // And who has the snow now?
    snowOn = me;
    p.eyes = 'up';
    await wait(800, g);
    shivers = me;
    p.eyes = 'wide';
    await wait(1700, g);
    p.eyes = side > 0 ? 'right' : 'left';
    await wait(600, g);
    // It hops over, as close as it gets, and there's fox enough for both.
    const close = F.x - side * (F.shape.bw / 2 * F.s + 5.5 * s) - me.x, n = Math.max(1, Math.round(Math.abs(close) / s / 5));
    shivers = null;
    for (let i = 0; i < n; i++) await animate(210, g, t => { own.by(close * (i + t) / n); me.jump = 3 * s * Math.sin(t * Math.PI); });
    me.jump = 0;
    snowOn = null;
    await animate(520, g, t => { shared = easeInOut(t); });
    steam(me);
    p.eyes = 'closed';
    pulse(me, 'squash');
    await wait(600, g);
    fx.heart((me.x + F.x) / 2, Math.min(F.bbox?.t ?? F.y, me.y - 13 * s) - 3 * s, s);
    await wait(1700, g);
    // Everybody's warm. Home again.
    over = true;
    p.eyes = 'center'; q.eyes = side > 0 ? 'left' : 'right';
    props.delete(scarf);
    await inABlaze(g, () => { props.delete(frost); apart(me, false); }, 480);
    for (let i = 0; i < n; i++) await animate(210, g, t => { own.by(close * (1 - (i + t) / n)); me.jump = 2.5 * s * Math.sin(t * Math.PI); });
    me.jump = 0;
    pulse(F, 'stretch');
    q.eyes = 'center';
    await wait(500, g);
  };
  try {
    if (!(await nextTo(g, F)) || !sameSurface(me, F)) return;
    await Promise.all([visit(), weather()]);
  } finally {
    over = true;
    for (const prop of [fox, frost, scarf]) if (prop) props.delete(prop);
    apart(me, false);
    own?.by(0);
    Object.assign(me, { rot: 0, jump: 0 });
    p.eyes = 'center';
    if (isCurrent(gF)) { F.rot = 0; q.eyes = 'center'; }
  }
}

export default {
  label: 'Warms friend',
  size: ['big', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor || !me.design.body.variants?.world) return;
    const due = !me.idle || clockNow() - (me.lentAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? friendNear(me) : null;
    if (friend && hooks.playWith?.(me, [friend], lent)) { me.lentAt = clockNow(); return; }      // together from here
    const away = admit(me, 'foxaway');
    if (away && itsTurn(me, 'foxaway', 4, 8)) await during(g, away, () => foxOut(g));
  },
};
