// Asleep as a perfect square (Ninety, the snake): once round in right angles, and it lies there, three squares by three,
// its head in one corner. A light goes slowly through it, from its head to its tail and back, a square at a time.

import { wait, isCurrent } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { placeOn } from './footing.js';
import { asLine, corners, headOver, into, spot, turnedNow } from './snakeline.js';

const MS = 105;                  // a square
const EACH = 420;                // how long the light stays in one
// Where its squares lie then, from its tail to its head (its pixels from its feet; the one behind its head is under it),
// and the way round to there: down to the ground (from the top of it, at `x`), and up and over.
const LIES = [[-3.5, -1.5], [0.5, -1.5], [4.5, -1.5], [4.5, -5.5], [4.5, -9.5], [0.5, -9.5], [-1.5, -5.5]];
const ROUND = x => [[x, -9.5], [x, -1.5], [4.5, -1.5], [4.5, -9.5], [0.5, -9.5]];
const WAVE = ['a', 'b', 'c', 'd', 'e', 'd', 'c', 'b'];

function lie(me) {
  const { art } = me.design.body.variants.curl;
  me.pose.variant = 'curl';
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: 1 };
  snapShape(me);
}
function up(me) { me.pose.variant = null; me.pose.swap = null; setShape(me, 'normal', 'front'); snapShape(me); }
// It goes about as a line from where it is and back there: fn(line, here) says how.
async function round(g, lying, fn) {
  const me = g.me, here = placeOn(baseOf(me.anchor), me.x, me.y), line = asLine(me, here, lying);
  me.moving = true;
  let dir;
  try { dir = await fn(line, here); } finally {
    line.done(dir);
    if (isCurrent(g)) { const q = here(); Object.assign(me, { moving: false, x: q.x, y: q.y }); }
  }
}

export default {
  label: 'Sleeps as a perfect square',
  sleep: {
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - 12 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      standHere(me);
      setShape(me, 'normal', 'front');
      snapShape(me);
      p.eyes = 'down'; await wait(420, g);
      p.eyes = 'closed'; await wait(300, g);
      if (me.anchor) await round(g, null, async (line, here) => {
        // (Two squares on it goes down, so that its head is on the ground before its tail leaves it.)
        const at = ([x, y]) => spot(here, x, y, s), [x0, x1] = turnedNow(me) ? [-1.5, -7.5] : [2.5, -3.5];
        await line.go(g, [...corners([[x0, -9.5], ...ROUND(x1)].map(at), s), at(LIES.at(-1))], MS);
        line.eyes = 'down'; await wait(260, g);
      });
      lie(me);
      p.eyes = 'closed'; await wait(300, g);
    },
    sleeping(me, now) {
      me.pose.breath = false;
      me.pose.swap = { [WAVE[Math.floor(now / EACH) % WAVE.length]]: 'h' };
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s;
      p.swap = null;
      p.eyes = 'closed'; await wait(200, g);
      p.eyes = 'center'; await wait(420, g);
      up(me);
      if (me.anchor) await round(g, LIES, async (line, here) => {
        const foot = spot(here, -9.5, -1.5, s);
        line.end = headOver(1);
        await line.go(g, [...corners([spot(here, -1.5, -5.5, s), spot(here, -9.5, -5.5, s), foot], s), ...into(foot, here, 1, s)], MS);
        return 1;
      });
    },
    cutShort(me) { up(me); },
  },
};
