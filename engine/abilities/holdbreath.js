// Hold your breath, and a jiangshi can't tell you're there: that's the old advice, and he and his
// friends have made it a game of tag. A friend sees him coming and holds its breath, going a little
// blue. He hops up close, sniffs left, sniffs right: nobody. He turns away, the friend lets go,
// "Phew!", and he's round in a flash: "Tag!".
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every companion
// has. tag() is the game itself, his run token first, for the gallery. Alone, he tries it on himself:
// he holds his own breath, and it works so well that he can't find himself any more.

import { clockNow } from '../clock.js';
import { wait, animate } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { blendHex } from '../color.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface, asOne } from './company.js';
import { turnTo } from './jump.js';
import { quiver, stiffJump, dip } from './stiffhop.js';

const AGAIN = 2.5 * 60000;           // at most once in this long (ms), at normal activity
const BLUE = '#5B93F5', AIR = ['#FFFFFF', '#E4F0FA', '#CFE2F2'];

const crown = me => ({ x: me.x, y: me.bbox?.t ?? me.y - me.jump - (me.shape.bh + me.shape.leg) * me.s });

// A sniff or two: little wisps drawn in toward his nose.
async function sniff(g, dir) {
  const me = g.me, s = me.s, nose = { x: me.x + dir * 6 * s, y: me.y - 10 * s };
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: nose.x + dir * (4 + i) * s, y: nose.y + (i - 1) * 2 * s, vx: -dir * 11 * s, vy: -(i - 1) * 6 * s, life: 260, size: 0.7, color: '#C4D4E0', fade: 1 });
    await animate(150, g, t => { me.bob = -Math.round(Math.sin(Math.PI * t)) * s; });
    me.bob = 0;
    await wait(110, g);
  }
}

export async function tag([gJ, gF]) {
  const J = gJ.me, F = gF.me, p = J.pose, s = J.s;
  standHere(J); standHere(F);
  if (!J.anchor || !F.anchor) return;
  const side = Math.sign(J.x - F.x) || 1;
  let held = 0;                                                    // how long the friend has held on, 0..1
  try {
    // The friend sees him: a deep breath, and not a sound.
    F.pose.eyes = side > 0 ? 'right' : 'left';
    await wait(350, gF);
    F.pose.eyes = 'wide';
    pulse(F, 'stretch');
    await wait(380, gF);
    F.pose.eyes = 'closed';
    F.tint = c => blendHex(c, BLUE, 0.68 * held);
    const blue = animate(5200, gF, t => { held = t; F.bob = t > 0.55 ? (Math.floor(t * 60) % 2 ? Math.max(1, Math.round(F.s * 0.4)) : 0) : 0; });
    blue.catch(() => {});
    // He hops over, arms first.
    const spot = beside(F, side);
    if (!spot) return;
    await travelTo(spot, gJ);
    if (!sameSurface(J, F)) return;
    const dir = Math.sign(F.x - J.x) || -side;
    turnTo(J, dir);
    await wait(200, gJ);
    await sniff(gJ, dir);
    turnTo(J, 0);
    p.eyes = 'left'; await wait(260, gJ);
    p.eyes = 'right'; await wait(260, gJ);
    p.eyes = 'center';
    await say(gJ, 'Nobody here.', 1100);
    // Off he goes, then. One hop, two...
    turnTo(J, -dir);
    await wait(260, gJ);
    await blue;
    // ...and that's as long as anybody can.
    F.bob = 0;
    F.pose.eyes = 'wide';
    const c = crown(F);
    for (let i = 0; i < 7; i++) fx.emit({ kind: 'square', x: F.x - dir * F.shape.bw * 0.4 * s, y: c.y + F.shape.bh * 0.5 * s, vx: -dir * (6 + i * 2) * s, vy: ((i % 3) - 1) * 4 * s, life: 420, size: 1, color: AIR[i % 3], shrink: true, fade: 0.9 });
    const phew = say(gF, 'Phew!', 800);
    phew.catch(() => {});
    await animate(260, gF, t => { held = 1 - t; });
    F.tint = null;
    await wait(260, gJ);
    // Round in a flash, and a tap with both hands.
    turnTo(J, dir);
    await stiffJump(gJ, { x: J.x, y: J.y }, { over: 5, ms: 230 });
    await phew;
    const got = say(gJ, 'Tag!', 1000);
    got.catch(() => {});
    await animate(260, gJ, t => { dip(J, 0.5 * Math.sin(Math.PI * t)); });
    dip(J, 0);
    fx.star(F.x - dir * F.shape.bw * 0.4 * s, c.y + F.shape.bh * 0.4 * s, 380);
    pulse(F, 'squash');
    F.pose.eyes = 'closed';
    const joy = happyHop(gF, 2);
    joy.catch(() => {});
    await quiver(gJ, 0.05, 400);
    await joy; await got;
    fx.heart((J.x + F.x) / 2, Math.min(crown(J).y, crown(F).y) - 2 * s, s);
    await wait(500, gJ);
  } finally {
    F.tint = null; F.bob = 0; F.jump = 0; F.pose.eyes = 'center';
    J.bob = 0; J.jump = 0; J.rot = 0; p.eyes = 'center';
    dip(J, 0);
  }
  setShape(J, 'normal', 'front');
  await wait(200, gJ);
}

// By himself.
async function vanish(g) {
  const me = g.me, p = me.pose, s = me.s;
  let held = 0;
  try {
    turnTo(me, 0);
    p.eyes = 'wide';
    await wait(400, g);
    p.eyes = 'closed';
    me.tint = c => blendHex(c, BLUE, 0.4 * held);
    await animate(1500, g, t => { held = t; me.bob = t > 0.7 ? (Math.floor(t * 24) % 2 ? Math.max(1, Math.round(s * 0.4)) : 0) : 0; });
    me.bob = 0;
    // Nobody to the left, nobody to the right, nobody here either.
    for (const dir of [-1, 1, -1]) {
      turnTo(me, dir);
      p.eyes = 'wide';
      await stiffJump(g, { x: me.x, y: me.y }, { over: 2, ms: 200 });
      await sniff(g, dir);
    }
    turnTo(me, 0);
    await say(g, 'Where am I?', 1200);
    // He can't hold it any longer.
    p.eyes = 'closed';
    for (let i = 0; i < 8; i++) fx.emit({ kind: 'square', x: me.x, y: me.y - 8 * s, vx: (i % 2 ? 1 : -1) * (5 + i) * s, vy: ((i % 3) - 1) * 4 * s, life: 420, size: 1, color: AIR[i % 3], shrink: true, fade: 0.9 });
    const phew = say(g, 'Phew!', 700);
    phew.catch(() => {});
    await animate(260, g, t => { held = 1 - t; });
    me.tint = null;
    await phew;
    p.eyes = 'wide';
    const found = say(g, 'Oh, here!', 1000);
    found.catch(() => {});
    await happyHop(g, 2);
    await found;
  } finally { me.tint = null; me.bob = 0; me.jump = 0; p.eyes = 'center'; }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'Plays hold-your-breath tag',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.taggedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && cast.filter(o => free(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (friend && hooks.playWith?.(me, [friend], asOne(tag))) { me.taggedAt = clockNow(); return; }   // together from here
    await vanish(g);
  },
};
