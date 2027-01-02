// What time is it? He holds up his watch, and it says what time it really is, and that is always too late. Off he runs, and loses a glove. He
// comes back for the glove, runs off, and has lost the watch. He comes back for the watch, has another look at it, and it was yesterday.

import { wait, animate, pick, easeOut, isCurrent, may, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { say, saying } from '../speech.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { placeOn } from './footing.js';
import { EMPTY, itemPx, drawTurned } from './weapons.js';
import { bigWatch, besideHim, timeOf, dash, runTo, gasps, composed, DUST } from './lateparts.js';

const GLOVE = sprite(`
.WcWc.
.WcWc.
WWWWWc
WWWWWc
.WWWc.
.BBBB.`, { W: '#FBF7FC', c: '#B7A9C4', B: '@J' }, -3, -6);
const RIGHT_AFTER_ALL = [saying('Oh. That was yesterday.'), saying('Oh. That is tomorrow.')];

// Something of his lying on the ground at at(), `up` above it (his pixels) while it falls: the glove or the watch.
function lost(me, at, watch) {
  const o = { kind: 'lateglove', owner: me, up: 7, turn: 0, alpha: 1, draw(now) {
    const { x, y } = at(), { s } = me;
    if (watch) drawTurned(itemPx(me, 'watch').map(([c, r, t]) => [c - 2, r, t]), x, y - (1.5 + o.up) * s, s, o.turn, me.look, now);
    else drawTurned(GLOVE, x, y - (0.5 + o.up) * s, s, o.turn, me.look, now);
  } };
  props.add(o);
  return o;
}
const drops = (o, ms, turn) => t => { o.up = 7 * (1 - Math.min(1, t * ms) ** 2); o.turn = turn * Math.sin(Math.min(1, t * ms) * Math.PI) + (turn > 0.5 ? 0.35 * Math.min(1, t * ms) : 0); };

// He checks the watch, listens to it, checks again and lets out a little sigh.
async function quiet(g) {
  standHere(g.me);
  const { me } = g, { pose: p, target, rot } = me, { grip, armR, eyes } = p;
  const px = itemPx(me, 'watch');
  let ear = 0;
  const watch = { kind: 'bigwatch', owner: me, drawFront(now) {
    const s = me.s, x = 4 + Math.sin(p.armR) + 1.4 * ear, y = -4 + Math.cos(p.armR) - 5.5 * ear;
    drawTurned(px, me.x + x * s, me.y + y * s, s, 0, me.look, now);
  } };
  const hold = (out, up) => {
    ear = up;
    p.armR = 1.4 * out + 1.1 * up; me.rot = rot + 0.07 * up;
  };
  try {
    setShape(me, 'normal', 'front');
    await wait(600, g);
    p.grip = EMPTY; hold(0, 0); props.add(watch);
    p.eyes = 'right';
    await animate(1200, g, t => hold(easeInOut(t), 0));
    await wait(1000, g);
    await animate(1400, g, t => hold(1, easeInOut(t)));
    p.eyes = 'closed';
    await wait(1600, g);
    await animate(1300, g, t => hold(1, 1 - easeInOut(t)));
    p.eyes = 'right';
    await wait(1000, g);
    p.eyes = 'closed';
    await animate(1800, g, t => { me.rot = rot + 0.075 * Math.sin(Math.PI * t); });
    p.eyes = 'down';
    await animate(1200, g, t => hold(1 - easeInOut(t), 0));
  } finally {
    props.delete(watch);
    Object.assign(p, { grip, armR, eyes });
    me.rot = rot; me.target = target;
  }
}

export default {
  label: 'Checks the time',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, { s } = me, out = [], put = o => { out.push(o); return o; };
    standHere(me);
    if (!me.anchor) return;
    // Holds up the watch, large, and has a look at it.
    const look = async (ticks, then) => {
      const { side, at } = besideHim(me), watch = put(bigWatch(me, at));
      Object.assign(p, { grip: EMPTY, eyes: side > 0 ? 'right' : 'left', [side > 0 ? 'armR' : 'armL']: 1.9 });
      await animate(260, g, t => { watch.k = easeOut(t); });
      watch.k = 1;
      for (let k = 0; k < ticks; k++) {
        await animate(330, g, t => { watch.tilt = 0.07 * Math.sin(Math.PI * t) * (k % 2 ? -1 : 1); });
        fx.emit({ kind: 'square', x: at().x + (k % 2 ? -8 : 8) * s, y: at().y - 5 * s, vy: -4 * s, vx: (k % 2 ? -3 : 3) * s, life: 340, size: 0.7, color: '#FFD24A', fade: 1 });
      }
      watch.tilt = 0;
      await then(watch, side);
      await animate(170, g, t => { watch.k = 1 - t; });
      props.delete(watch);
      Object.assign(p, { grip: null, armL: 'side', armR: 'side', eyes: 'center' });
    };
    try {
      setShape(me, 'normal', 'front');
      await look(3, async () => {
        await gasps(g);
        await say(g, '{time} already!', 1150, { vars: { time: timeOf(me) } });
      });
      p.variant = null;
      const home = placeOn(baseOf(me.anchor), me.x, me.y), dir = Math.random() < 0.5 ? 1 : -1, way = [dir, -dir].find(d => runTo(me, d) !== null);
      if (way) {
        const far = runTo(me, way) - me.x;
        // Off. (And there goes the glove.)
        for (const watch of [false, true]) {
          const thing = put(lost(me, home, watch)), fall = drops(thing, watch ? 3 : 1.6, watch ? 0.2 : 0.9);
          if (watch) p.grip = EMPTY;
          const falling = animate(700, g, fall);
          falling.catch(() => {});
          await dash(g, home().x + far);
          // At the end of the ground he stops, feels in his pockets, and there is nothing there.
          setShape(me, 'normal', 'front');
          if (watch) { p.eyes = 'down'; await wait(360, g); await gasps(g, 200); await wait(120, g); } else {
            p.eyes = 'closed'; await wait(300, g); p.eyes = 'down'; await wait(320, g);
            await gasps(g, 200);
            await say(g, 'My glove!', 620);
          }
          p.variant = null;
          await falling;
          await dash(g, home().x);
          setShape(me, 'normal', 'front'); p.eyes = 'down'; pulse(me, 'squash');
          await wait(160, g);
          props.delete(thing);
          fx.star(me.x, me.y - 3 * s, 320);
          p.grip = null; p.eyes = 'center';
          await wait(watch ? 260 : 120, g);
        }
      } else {                                                   // (no room to run: he runs where he is)
        Object.assign(p, { legs: 'kick', eyes: 'wide' });
        await animate(1300, g, t => { me.bob = -Math.round(Math.abs(Math.sin(t * 30)) * s); if (Math.random() < 0.2) fx.burst(me.x, me.y, s, DUST, 1, 7, 0, 260); });
        Object.assign(p, { legs: 'stand', eyes: 'center' }); me.bob = 0;
      }
      // Now then.
      await look(2, async (watch, side) => {
        // He holds it to his ear, and shakes it.
        p.eyes = 'closed'; await wait(420, g);
        await animate(420, g, t => { watch.tilt = 0.3 * Math.sin(t * Math.PI * 6) * (1 - t); });
        p.eyes = side > 0 ? 'right' : 'left'; await wait(480, g);
        p.eyes = 'center'; await wait(260, g);
        await say(g, pick(RIGHT_AFTER_ALL), 1500);
      });
      await wait(250, g);
    } finally {
      for (const o of out) props.delete(o);
      if (isCurrent(g)) composed(me);
    }
  },
};
