// Robin Hood goes about as a bush. It creeps along on its toes as long as nobody looks, and is a bush at once when somebody does (when
// the pointer moves). A bush says "Rustle, rustle."
//
// His own way with the pointer: the bush comes creeping up beside it, and he pops out and asks it for a coin for the poor. It has one. It
// goes by pointer.js's rules: only while the pointer is calm, and over at once when the person works.

import { clockNow } from '../clock.js';
import { may, easeInOut, tick, wait, animate, lerp, chance, isCurrent, Cancelled, stoppable } from '../core.js';
import { setShape, spotPoint, handPoint, heightOf, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say, saying } from '../speech.js';
import { pointerAt, restingFor, clearOf, calm } from '../pointer.js';
import { target, spotBeside, chase, halfWidth, eyesOn } from '../pointer-moves.js';
import { coinPx } from './goldcoin.js';
import { ting } from './gilded.js';
import { costume, intoBush, outOfBush, crouches, rises, sneaks, roomTo, leaves } from './robinparts.js';

const LOOKS = 380;               // ms after the pointer has moved that it still looks at him
const PATIENCE = 2600;           // ms he is a bush at most, whatever the pointer does

const looked = () => !!pointerAt() && restingFor() < LOOKS;

// Out of the bush, whatever has ended it.
function shows(me) {
  Object.assign(me.pose, { variant: null, sit: false, legs: 'stand', eyes: 'center', armL: 'side', armR: 'side' });
  me.bob = 0;
}

// A bush, and nothing but a bush, for `ms` at least and as long as somebody looks.
async function onlyABush(g, ms, words = null) {
  const me = g.me, t0 = clockNow();
  crouches(me);
  await wait(ms, g);
  if (words) await say(g, words, 900);
  while (looked() && clockNow() - t0 < PATIENCE + ms) await tick(g);
  // Is anybody there? Two eyes.
  me.pose.variant = 'bush';
  for (const e of ['left', 'right']) { me.pose.eyes = e; await wait(260, g); }
}

async function creeps(g) {
  const me = g.me, { s } = me;
  standHere(me);
  if (!me.anchor) return;
  try {
    await intoBush(g);
    const dir = roomTo(me, 1) > roomTo(me, -1) ? 1 : -1;
    for (let k = 0; k < 3; k++) {
      const far = Math.min(roomTo(me, dir), [15, 18, 12][k] * s);
      if (far > 3 * s) await sneaks(g, dir, far, looked);
      await onlyABush(g, [700, 500, 900][k], k === 1 ? saying('Rustle, rustle.') : null);
    }
    await outOfBush(g);
    me.pose.eyes = 'closed';
    await wait(500, g);
  } finally { if (isCurrent(g)) shows(me); }
}

// ---------- the pointer ----------
async function begs(g, shown) {
  const me = g.me, p = me.pose, { s } = me;
  let coin = null;
  try {
    await outOfBush(g);
    const at = target(me, shown);
    if (!at) return;
    eyesOn(me, at);
    const right = at.x >= me.x, arm = right ? 'armR' : 'armL', hand = right ? 'R' : 'L';
    p[arm] = 'reach';
    await say(g, 'A coin for the poor?', 1300);
    await wait(250, g);
    // The pointer has one.
    const from = target(me, shown) || at;
    coin = { kind: 'coin', owner: me, x: from.x, y: from.y, spin: 0, alpha: 1, drawFront(now) { blit(coinPx(coin.spin), coin.x - s / 2, coin.y - s / 2, s, now, null); } };
    props.add(coin);
    ting(from.x, from.y, s);
    p[arm] = 'up';
    await animate(520, g, t => {
      const h = handPoint(me, hand);
      coin.x = lerp(from.x, h.x, t); coin.y = lerp(from.y, h.y - 2 * s, t * t) - 5 * s * Math.sin(Math.PI * t); coin.spin = t * 9;
    });
    ting(coin.x, coin.y, s);
    await animate(420, g, t => { const h = handPoint(me, hand); coin.x = h.x; coin.y = h.y - 2 * s - 3 * s * Math.sin(Math.PI * t); coin.spin = 9 + t * 5; });
    props.delete(coin); coin = null;
    p[arm] = 'side'; p.eyes = 'center'; p.variant = 'wink';
    pulse(me, 'squash');
    await wait(900, g);
    p.variant = null;
    await happyHop(g, 1);
  } finally {
    if (coin) props.delete(coin);
  }
}

async function play(g, { shown }) {
  const me = g.me, going = stoppable(g, () => !shown && !calm());
  setShape(me, 'normal', 'front');
  let first = target(me, shown);
  const there = first && spotBeside(me, first);
  // Somewhere else, he goes there first (however far, when he was asked).
  if (there && baseOf(there).id !== baseOf(me.anchor)?.id) {
    if (!await chase(g, { shown, far: shown, until: clockNow() + 9000 })) return;
    first = target(me, shown);
  }
  if (!first) return;
  // The bush never passes the pointer, unless that is high above his head. (A hair less than the gap: sums of fractions.)
  const side = Math.sign(me.x - first.x) || 1, gap = halfWidth(me) + clearOf(me) - 0.01, tall = heightOf(me) + clearOf(me);
  const clear = (x, at) => at && (at.y <= me.y - tall || (side * (me.x - at.x) >= gap && side * (x - at.x) >= gap));
  const endBeside = at => {
    const spot = at && spotBeside(me, at, { sameSide: true });
    const end = spot && me.anchor && baseOf(spot).id === baseOf(me.anchor).id && spotPoint(me, spot);
    return end && clear(end.x, at) ? end : null;
  };
  try {
    if (!endBeside(first)) return;
    await intoBush(going);
    for (let k = 0; k < 3; k++) {
      const end = endBeside(target(me, shown));
      if (!end) return;
      const far = end.x - me.x;
      if (Math.abs(far) < 2 * me.s) break;
      const half = Math.abs(far) / me.s > 24 && k < 2;
      const gotThere = await sneaks(going, Math.sign(far), Math.abs(far) * (half ? 0.55 : 1),
        x => !clear(x, target(me, shown)), Math.max(16, Math.abs(far) / me.s / 2.6));
      if (!gotThere) return;
      if (half) { crouches(me); await wait(450, going); rises(me); if (chance(0.5)) leaves(me, me.x, me.y - 8 * me.s, 2); }
    }
    crouches(me);
    await wait(420, going);
    if (!clear(me.x, target(me, shown))) return;
    await begs(going, shown);
  } catch (e) {
    if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;      // (the person works: he is out of the bush, and that's it)
  } finally { if (isCurrent(g)) shows(me); }
}

// Leaves settle around him, his eyes look both ways, and the leaves sink.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const bush = costume(me, 4, true, 0);
  try {
    await animate(1800, g, t => { bush.up = Math.round(4 * (1 - easeInOut(t))); bush.alpha = t; });
    p.variant = 'bush';
    bush.alpha = 0;
    for (const eyes of ['left', 'right']) {
      p.eyes = eyes;
      await wait(1450, g);
    }
    p.eyes = 'center';
    p.variant = null;
    bush.alpha = 1;
    await animate(2100, g, t => {
      bush.up = -Math.round(2 * easeInOut(t));
      bush.alpha = 1 - t;
    });
  } finally {
    props.delete(bush);
    shows(me);
  }
}

export default {
  label: 'Is a bush',
  size: 'small',
  idle: g => may(g, 'medium') ? creeps(g) : quiet(g),
  pointer: { size: 'medium', again: [50, 140], play },
};
