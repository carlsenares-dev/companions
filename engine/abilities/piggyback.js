// Hitching a ride, a sloth's way: to get somewhere a long way off it holds up its arms to a friend,
// like a little one asking to be carried ("Up?"), the friend comes over and crouches, and up it
// floats in its slow-motion hop onto the friend's head. It sits there, legs dangling, and dozes
// off on the way. There it floats down beside its friend, and a heart for the ride. With nobody
// free to carry it, it looks about with its arms up, and lowers them again, ever so slowly.
// The ride itself, and whom it rides on, is hitchhike.js's.

import { wait, animate, easeInOut } from '../core.js';
import { lookAround } from '../acts.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { hitchhike } from './hitchhike.js';

const ARMS_UP = Math.PI * 0.85;      // asking to be carried (radians out from hanging down)

const raise = (g, to, ms) => {
  const p = g.me.pose, from = typeof p.armL === 'number' ? p.armL : 0;
  return animate(ms, g, t => { p.armL = p.armR = from + (to - from) * easeInOut(t); });
};

export const SLOTH = {
  async ask(g) {
    await raise(g, ARMS_UP, 1100);
    await say(g, 'Up?', 1200);
  },
  // Up there it sits, legs dangling, and soon its eyes close.
  seated(S, on) {
    Object.assign(S.pose, { sit: on, eyes: on ? 'closed' : 'center', armL: 'side', armR: 'side' });
  },
  glee: S => fx.zed(S.x + S.face * 4 * S.s, S.y - 12 * S.s, S.s),
  async giveUp(g) {
    await raise(g, ARMS_UP, 1100);
    await lookAround(g);
    await say(g, 'Up?', 1000);
    await raise(g, 0, 1600);
    g.me.pose.armL = g.me.pose.armR = 'side';
    await wait(300, g);
  },
};

export default {
  label: 'Rides on friend',
  size: ['small', 'medium'],
  idle: g => hitchhike(g, SLOTH),
};
