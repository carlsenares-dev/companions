// Its cursor gets away (Termi): the blinking block hops out of its screen and sits there, on, off, on, off.
// Termi pounces, and it's off just then: nothing there. It comes on again a step further, twice. So Termi nods
// along until it knows when, pounces while it's off and lands as it comes on, and puts it back where it
// belongs. Where there's no room beside it, the cursor hops onto its head, and Termi looks everywhere but there.

import { may, wait, tick, animate, lerp, clockNow, isCurrent } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { jump, turnTo } from './jump.js';
import { restingX } from './anybody.js';
import { roomBeside } from './roombeside.js';
import { cursorAway } from './commandline.js';

const BLINK = 530;                                     // on, off: as on its screen, so it's in time when it's back there
const STEP = 13;                                       // how far it gets, in its pixels
// The block on a bit of dark screen: from its middle, on the ground.
const CURSOR = ['DDDDD', 'DCCCD', 'DCCCD', 'DCCCD', 'DDDDD'].flatMap((row, r) => [...row].map((ch, c) => [c - 2, r - 5, '@' + ch]));
const HOME = [5, 7];                                   // its place on the screen: the middle square of it

const beat = now => Math.floor(now / BLINK), isOn = now => beat(now) % 2 === 0;
// Until it comes on (or goes off) the next time, and a little longer or shorter.
async function until(g, on, ms = 0) {
  const b = beat(clockNow()), end = (b + ((b % 2 === 0) === on ? 2 : 1)) * BLINK + ms;
  while (clockNow() < end) await tick(g);
}

export default {
  label: 'Chases cursor',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const base = baseOf(me.anchor), room = may(g, 'medium') ? roomBeside(me, 16, { gap: 0 }) : null, dx0 = me.x - base.geom().x1;
    // Where the loose cursor is: at() gives it on screen. It's only seen while it's on, or held tight.
    const loose = { kind: 'looseCursor', owner: me, at: null, held: false, drawn: false, drawFront(now) {
      const q = loose.at?.();
      loose.drawn = !!q && (loose.held || isOn(now));
      if (loose.drawn) blit(CURSOR, q.x, q.y, me.s, now, me.look);
    } };
    const ground = dx => () => { const q = base.geom(); return q && { x: q.x1 + dx, y: q.y }; };
    const onHead = () => ({ x: me.x, y: me.y - me.jump - (me.shape.bh + me.shape.leg) * me.s });
    const home = () => { const q = pointOf(me, HOME); return { x: q.x, y: q.y + 2.5 * me.s }; };
    // It hops from one place to another, for as long as it's on.
    const hop = async (from, to, high = 7, ms = 300) => {
      await animate(ms, g, t => { loose.at = () => { const a = from(), b = to(); return a && b && { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) - 4 * high * t * (1 - t) * me.s }; }; });
      loose.at = to;
    };
    const pounce = async (dx, ms) => {
      me.moving = true;
      await jump(g, ground(dx), { over: 8, ms, crouch: 0, fist: false, stayTurned: true });
      const q = base.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
      me.moving = false;
      fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 6, 7, 0, 300);
    };
    try {
      await until(g, true);
      // Out it comes.
      cursorAway(me, true);
      loose.at = home;
      props.add(loose);
      p.eyes = 'down';
      const s = me.s;
      if (!room) {
        await hop(home, onHead, 6);
        for (const eyes of ['left', 'right', 'down', 'left']) { p.eyes = eyes; await wait(560, g); }
        // Up there? No: off just then.
        await until(g, false, 40);
        p.eyes = 'up';
        await until(g, true, -60);
        p.eyes = 'center';
        await wait(400, g);
      } else {
        const { side } = room, far = dx0 + side * STEP * s, near = dx0, looks = d => (d > 0 ? 'right' : 'left');
        await hop(home, ground(dx0 + side * 9 * s), 4);
        await until(g, true);
        p.eyes = 'wide';
        await hop(ground(dx0 + side * 9 * s), ground(far), 4, 240);
        await until(g, true);
        for (const [dx, dir, next] of [[far, side, near], [near, -side, far]]) {
          turnTo(me, dir);
          p.eyes = looks(dir);
          pulse(me, 'sideSquash');
          // It's off as it comes down.
          await until(g, false, -250);
          await pounce(dx, 330);
          setShape(me, 'normal', 'front');
          p.eyes = 'down';
          loose.at = ground(next);
          await until(g, true, 260);
          p.eyes = looks(-dir);
          await wait(200, g);
          p.eyes = dir === side ? 'wide' : 'up';
          await until(g, true);
        }
        setShape(me, 'normal', 'front');
      }
      // Nodding along: on, off, on, off. Up as it comes on, down as it goes.
      const nod = on => { p.eyes = !on ? 'closed' : room ? (room.side > 0 ? 'right' : 'left') : 'center'; setShape(me, on ? 'stretch' : 'squash'); pulse(me, on ? 'stretch' : 'squash'); };
      for (let k = 0; k < 3; k++) {
        nod(true);
        await until(g, false);
        nod(false);
        if (k < 2) await until(g, true);
      }
      // Now.
      if (room) {
        await until(g, true, -330);
        turnTo(me, room.side);
        p.eyes = room.side > 0 ? 'right' : 'left';
        await pounce(dx0 + room.side * STEP * s, 330);
      } else {
        await until(g, true, 60);
      }
      setShape(me, 'normal', 'front');
      loose.held = true;
      Object.assign(p, { eyes: 'up', armL: 'up', armR: 'up' });
      const wriggle = t => { const q = onHead(); return { x: q.x + Math.round(Math.sin(t * 40) * 1) * me.s, y: q.y }; };
      if (me.bbox) fx.star(me.x + 5 * s, me.bbox.t - 4 * s, 500);
      const t0 = clockNow();
      loose.at = () => wriggle((clockNow() - t0) / 1000);
      await wait(900, g);
      // Back where it belongs.
      p.armL = p.armR = 'hold';
      p.eyes = 'down';
      await hop(onHead, home, 1, 260);
      pulse(me, 'squash');
      props.delete(loose);
      cursorAway(me, false);
      p.armL = p.armR = 'side'; p.eyes = 'closed';
      await wait(500, g);
    } finally {
      props.delete(loose);
      cursorAway(me, false);
      if (isCurrent(g)) {
        me.moving = false; me.jump = 0;
        const q = base.geom();
        if (q && me.anchor) { me.x = restingX(me, base, me.x); me.anchor = { ...me.anchor, dx: me.x - q.x1 }; }
        Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center', legs: 'stand' });
        setShape(me, 'normal', 'front');
      }
    }
  },
};
