// Target practice. Robin Hood hits the middle. His second arrow goes into the end of the first, the third into that of the second, and
// what is left on the target is a bunch of arrows, until it's too much for the target. The last one was the golden arrow, which is what
// one wins. It's he who wins it. It is always he.
//
// Without room for a target beside him he shoots straight up instead, and waits.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, easeOut, easeInOut, isCurrent } from '../core.js';
import { setShape, handPoint, pulse, standOnly } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { drawTurned, along, shove, EMPTY } from './weapons.js';
import { putAway } from './archery.js';
import { placeOn } from './footing.js';
import { glints, ting } from './gilded.js';
import { shoots, flies, sticks, endOf, timeFor, roomTo } from './robinparts.js';

// The target, from the side a little: rings on straw, on two legs. Its feet are at (0, 0).
const TARGET = sprite(`
..SSSSS..
.SRRRRRS.
SRRWWWRRS
SRWWRWWRS
SRWRYRWRS
SRWWRWWRS
SRRWWWRRS
.SRRRRRS.
..SSSSS..
..B...B..
.BB...BB.
`, { S: '#D9B676', W: '#F6EBD2', R: '#D8433F', Y: '#FFD23F', B: '#8C5E34' }, -4, -11);
const HIGH = 6.5;                // from the ground up to the middle of it
const ROOM = 34;                 // how far off it stands (his pixels), 24 at least
const PROPPED = 0.9;             // so far it tips over (radians): there it lies on its arrows, its legs in the air
const FAN = [[0], [-0.3, 0.3], [-0.5, 0, 0.5], [-0.75, -0.28, 0.28, 0.75]];

function targetProp(me, at) {
  // (Tipping over it turns about its foot on that side, not about its middle, or half of it would be in the ground.)
  const foot = () => { const q = at(); return { x: q.x, y: q.y - 4 * me.s * Math.abs(Math.sin(o.tilt)) }; };
  const o = { kind: 'target', owner: me, up: 0, tilt: 0, alpha: 1, draw(now) {
    const q = foot(), { s } = me;
    if (o.up < 1) blit(TARGET, Math.round(q.x), Math.round(q.y + Math.round((1 - o.up) * 3) * s), s, now, null);
    else drawTurned(TARGET, q.x, q.y, s, o.tilt, null, now);
  } };
  o.middle = () => along(me, foot(), o.tilt, HIGH);
  props.add(o);
  return o;
}
// What one wins: an arrow of gold, a bit bigger than his own. Its middle is where a hand has it.
const GOLDEN = sprite(`
..L..
.LYO.
LYYYO
..Y..
..Y..
..Y..
..Y..
..Y..
.OYO.
.OYO.
.OYO.
.O.O.
`, { L: '#FFE98A', Y: '#FFD23F', O: '#D9A92E' }, -2, -6);

async function practises(g, dir, far) {
  const me = g.me, p = me.pose, { s } = me, stand = placeOn(baseOf(me.anchor), me.x + dir * far * s, me.y), bunch = [];
  let target = null, flying = null, gold = null;
  try {
    p.eyes = dir > 0 ? 'right' : 'left';
    target = targetProp(me, stand);
    await animate(240, g, t => { target.up = easeOut(t) * 0.99; target.alpha = Math.min(1, t * 2); });
    target.up = 1;
    fx.puff(stand().x, stand().y, s);
    const aim = () => target.middle();
    for (let k = 0; k < 4; k++) {
      const mark = () => (k ? endOf(me, bunch[k >> 1]) : aim());
      flying = await shoots(g, mark, { dir, draw: k ? 130 : 260, aim: k ? 90 : 420 });
      const a = { x: flying.x, y: flying.y };
      await flies(g, flying, t => { const b = mark(); return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }; }, timeFor(flying, mark, s, 260));
      if (k) { const q = mark(); fx.star(q.x, q.y, 320); fx.burst(q.x, q.y, s, ['#FFFFFF', '#D9CBB6', '#B07A45'], 5, 8, 14, 260); }
      sticks(me, flying, aim, dir * Math.PI / 2, { sink: 1, air: true });
      bunch.push(flying); flying = null;
      bunch.forEach((one, i) => { one.lean = dir * (Math.PI / 2) + FAN[k][i]; });
      await animate(200, g, t => { target.tilt = 0.09 * dir * Math.sin(Math.PI * t); });
      target.tilt = 0;
    }
    // A bunch of arrows, and it weighs something.
    p.eyes = 'wide';
    await wait(420, g);
    const last = bunch[3], leans = bunch.map(one => one.lean);
    await animate(620, g, t => { target.tilt = -dir * (0.1 * Math.sin(t * 12) * t + 0.12 * t * t); bunch.forEach((one, i) => { one.lean = leans[i] + target.tilt; }); });
    const was = target.tilt;
    // Over it goes, and off goes the last one, up and round and into his hand.
    const up = endOf(me, last);
    bunch.pop(); props.delete(last);
    gold = { kind: 'arrow', owner: me, x: up.x, y: up.y, angle: 0, alpha: 1, drawFront(now) { drawTurned(GOLDEN, gold.x, gold.y, s, gold.angle, null, now); } };
    props.add(gold);
    ting(up.x, up.y, s);
    putAway(me); setShape(me, 'normal', 'front');
    Object.assign(p, { grip: EMPTY, eyes: 'up', armR: 'up' });
    const mine = bunch.map(one => one.lean - was);
    await animate(820, g, t => {
      const h = handPoint(me, 'R'), k = Math.min(1, t * 2.6);
      target.tilt = lerp(was, -dir * PROPPED, k * k); target.alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      bunch.forEach((one, i) => { one.lean = mine[i] + target.tilt; one.alpha = target.alpha; });
      gold.x = lerp(up.x, h.x, easeInOut(t)); gold.y = lerp(up.y, h.y, t) - 4 * 15 * s * t * (1 - t); gold.angle = -dir * 4 * Math.PI * (1 - t);
      if (k === 1 && !gold.down) { gold.down = true; fx.burst(stand().x - dir * 6 * s, stand().y, s, ['#E9E2D8', '#D8CFC2'], 8, 9, 20, 320); }
    });
    props.delete(target); target = null;
    for (const one of bunch) props.delete(one);
    bunch.length = 0;
    // The golden arrow. Again.
    Object.assign(gold, { drawFront(now) { const h = handPoint(me, 'R'); drawTurned(GOLDEN, h.x + s, h.y, s, 0.12 + 0.1 * Math.sin(now / 300), null, now); } });
    p.eyes = 'center'; p.variant = 'wink';
    pulse(me, 'stretch');
    for (let k = 0; k < 3; k++) { const h = handPoint(me, 'R'); glints(h.x, h.y - 6 * s, s, 5, 3); await wait(k ? 420 : 260, g); }
    await happyHop(g, 2);
    await say(g, 'Again.', 800);
    await animate(260, g, t => { gold.alpha = 1 - t; });
  } finally {
    for (const o of [target, flying, gold, ...bunch]) if (o) props.delete(o);
    if (isCurrent(g)) { putAway(me); Object.assign(p, { variant: null, eyes: 'center', armR: 'side' }); setShape(me, 'normal', 'front'); }
  }
}

// Straight up. It takes a while. He takes a step to the side.
async function straightUp(g) {
  const me = g.me, p = me.pose, { s } = me, dir = roomTo(me, 1) >= roomTo(me, -1) ? 1 : -1, here = placeOn(baseOf(me.anchor), me.x, me.y);
  let arrow = null;
  try {
    arrow = await shoots(g, null, { dir, up: 2.45, draw: 260, aim: 420 });
    const a = { x: arrow.x, y: arrow.y }, high = Math.min(a.y + 12 * s, 90 * s);
    // (As steep as his big head lets him: the rest of the way it finds by itself.)
    await flies(g, arrow, t => ({ x: a.x + dir * 6 * s * Math.sin(t * Math.PI / 2), y: a.y - high * t }), 460);
    arrow.alpha = 0;
    putAway(me); setShape(me, 'normal', 'front'); p.eyes = 'up';
    await wait(700, g);
    for (const e of ['left', 'right', 'up']) { p.eyes = e; await wait(260, g); }
    // (Where there's no room to step aside at all, it comes down beside him anyway.)
    const step = Math.min(roomTo(me, dir), 9 * s), spot = () => ({ x: here().x - (step < 6 * s ? dir * 10 * s : 0), y: here().y });
    if (step > s) await shove(g, me.x + dir * step, 300, easeInOut);
    p.eyes = dir > 0 ? 'left' : 'right';
    await wait(320, g);
    arrow.alpha = 1;
    await flies(g, arrow, t => ({ x: spot().x, y: lerp(spot().y - high - 12 * s, spot().y, t * t) }), 420);
    sticks(me, arrow, spot, Math.PI);
    p.eyes = 'closed';
    await wait(700, g);
    p.eyes = 'center'; p.variant = 'wink';
    await wait(900, g);
    const t0 = clockNow();
    await animate(260, g, () => { arrow.alpha = clamp(1 - (clockNow() - t0) / 260, 0, 1); });
  } finally {
    if (arrow) props.delete(arrow);
    if (isCurrent(g)) { putAway(me); Object.assign(p, { variant: null, eyes: 'center', armR: 'side' }); }
  }
}

export default {
  label: 'Target practice',
  size: 'big',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const dir = [1, -1].sort((a, b) => roomTo(me, b) - roomTo(me, a))[0], far = Math.min(ROOM, roomTo(me, dir) / me.s + 2);
    if (far < 24 || standOnly(me.anchor)) await straightUp(g); else await practises(g, dir, far);
  },
};
