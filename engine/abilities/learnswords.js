// Learning by watching (Frankenstein's Monster). In the book he listens to a family through a hole in the wall for a
// whole winter, and that's how he learns to speak: "I learned and applied the words, fire, milk, bread, and wood." He
// knows them well. So he sits down beside a friend and tries which of them it is. The friend says its name. It's the
// best word he has ever heard. The friend hops, so he hops too, and something comes off; and since he has it in his hand
// anyway, he gives the friend a flower with it.
//
// With nobody about he goes through his words by himself.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a hop, its
// name). words() is the scene with their run tokens, his own first.

import { clockNow } from '../clock.js';
import { wait, animate, chance, lerp, isCurrent, still, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface, beside } from './company.js';
import { LIMBS, flowerProp, limbProp, onBody } from './sewparts.js';

const AGAIN = 7 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far he goes for one (his pixels)

async function alone(g) {
  const me = g.me, p = me.pose;
  setShape(me, 'normal', 'front');
  for (const [eyes, word] of [['left', () => say(g, 'Fire.', 700)], ['right', () => say(g, 'Milk.', 700)], ['up', () => say(g, 'Bread.', 700)]]) {
    p.eyes = eyes; await wait(260, g);
    await word();
  }
  // There was one more.
  p.eyes = 'down'; await wait(700, g);
  p.eyes = 'left'; await wait(500, g);
  p.eyes = 'right'; await wait(500, g);
  p.eyes = 'wide'; p.armL = p.armR = 'up'; pulse(me, 'stretch');
  const said = say(g, 'Wood!', 900);
  said.catch(() => {});
  await happyHop(g, 1);
  await said;
  p.armL = p.armR = 'side'; p.eyes = 'closed'; await wait(420, g);
  p.eyes = 'center';
}

export async function words([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor) return;
  let arm = null, flower = null;
  try {
    if (!F) { await alone(g); return; }
    standHere(F);
    const spot = beside(F, Math.sign(me.x - F.x) || 1, me);
    if (spot) await travelTo(spot, g, 'walk');
    if (!sameSurface(me, F)) return;
    still(g);
    const dir = Math.sign(F.x - me.x) || 1, to = dir > 0 ? 'right' : 'left', back = dir > 0 ? 'left' : 'right', near = dir > 0 ? 'armR' : 'armL';
    const no = async () => { for (const eyes of ['left', 'right', 'left']) { F.pose.eyes = eyes; await wait(150, gF); } F.pose.eyes = back; };
    setShape(me, 'normal', 'front'); setShape(F, 'normal', 'front');
    p.eyes = to; F.pose.eyes = back;
    await wait(420, g);
    // Which one is it?
    p[near] = 1.3;
    await say(g, 'Fire?', 700); await no();
    await say(g, 'Milk?', 700); await no();
    await say(g, 'Bread?', 700); await no();
    p[near] = 'side'; p.eyes = 'down'; await wait(420, g);
    p.eyes = to;
    await say(gF, '{name}.', 1000, { vars: { name: F.design.name } });
    p.eyes = 'wide'; await wait(420, g);
    p.armL = p.armR = 'up'; pulse(me, 'stretch');
    const said = say(g, '{name}!', 1200, { vars: { name: F.design.name } });
    said.catch(() => {});
    F.pose.eyes = 'closed';
    await happyHop(gF, 2);
    await said;
    F.pose.eyes = back; p.armL = p.armR = 'side'; p.eyes = to; await wait(240, g);
    // So that's what one does. He's a good deal heavier.
    await animate(420, g, t => { me.jump = 4 * 7 * s * t * (1 - t); p.legs = 'spread'; });
    me.jump = 0; p.legs = 'stand'; pulse(me, 'squash');
    fx.puff(me.x - 4 * s, me.y - s, s); fx.puff(me.x + 4 * s, me.y - s, s);
    F.pose.eyes = 'wide';
    animate(260, gF, t => { F.jump = 4 * 3 * F.s * t * (1 - t); }).catch(() => {});
    // His arm.
    arm = limbProp(me, 'arm'); p.armR = 'none'; p.variant = 'oh';
    // (Where it is, from his feet: it goes along with him.)
    const on = at => { const q = onBody(me, at); return { x: q.x - me.x, y: q.y - me.y }; }, from = on(LIMBS.arm.at), lies = { x: 8, y: -1.2 };
    arm.on = null;
    await animate(420, g, t => Object.assign(arm, { x: lerp(from.x, lies.x * s, t), y: lerp(from.y, lies.y * s, t * t), angle: 1.5 * t }));
    F.jump = 0;
    p.eyes = 'right'; await wait(520, g);
    p.eyes = 'down'; await wait(320, g);
    // Up with it, the wrong way round, held out to the friend.
    p.variant = null;
    p.eyes = to;
    if (dir < 0) p.armL = 1.4;
    const held = [dir * 5.5, -5.5], a1 = dir > 0 ? -1.5 : 1.5;
    const flowerAt = () => ({ x: me.x + arm.x + Math.sin(-arm.angle) * 2.6 * s, y: me.y + arm.y + Math.cos(arm.angle) * 2.6 * s - 0.5 * s });
    await animate(520, g, t => { const k = easeInOut(t), q = on(held); Object.assign(arm, { x: lerp(lies.x * s, q.x, k), y: lerp(lies.y * s, q.y, k) - 4 * s * Math.sin(Math.PI * t), angle: lerp(1.5, a1, k) }); });
    flower = flowerProp(me, 0, 0);
    flower.at = flowerAt; flower.angle = dir * 0.25;
    fx.star(flowerAt().x, flowerAt().y - 4 * s, 420);
    F.pose.eyes = back; await wait(900, gF);
    if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
    F.pose.eyes = 'closed'; await wait(420, gF);
    // The friend has it now.
    const o = { x: flowerAt().x - me.x, y: flowerAt().y - me.y }, over = () => ({ x: F.x - dir * (F.shape.bw / 2 + 1) * F.s, y: F.y });
    let k = 0;
    flower.at = () => { const q = over(); return { x: lerp(me.x + o.x, q.x, k), y: lerp(me.y + o.y, q.y, k) }; };
    await animate(420, g, t => { k = easeInOut(t); flower.angle = dir * 0.25 * (1 - k); });
    F.pose.eyes = back;
    p.eyes = 'closed'; await wait(520, g);
    // And his arm goes back on.
    p.armL = 'side';
    const q0 = { x: arm.x, y: arm.y };
    await animate(420, g, t => { const e = easeInOut(t), q = on(LIMBS.arm.at); Object.assign(arm, { x: lerp(q0.x, q.x, e), y: lerp(q0.y, q.y, e), angle: lerp(a1, 0, e) }); });
    props.delete(arm); arm = null; p.armR = 'side'; pulse(me, 'squash');
    p.eyes = to; await wait(900, g);
  } finally {
    if (arm) props.delete(arm);
    if (flower) props.delete(flower);
    if (isCurrent(g)) { Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', variant: null }); me.jump = 0; }
    if (gF && isCurrent(gF)) { F.pose.eyes = 'center'; F.jump = 0; }
  }
}

export default {
  label: 'Learns words',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const friend = cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
      if (friend && hooks.playWith?.(me, [friend], words)) { me.metAt = clockNow(); return; }
    }
    await words([g]);
  },
};
