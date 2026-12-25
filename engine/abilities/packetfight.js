// Fighting the way a data packet can (Packet), a different move each time, both from where it stands:
// a little firewall, a wall of bricks that rises out of the ground in front of the pest with flames
// along its top, and the pest runs smack into it and is singed; or it drops the pest, as a network
// drops a bad packet: a red cross pops up over it, and it sinks away and is gone.
//
// In a duel it keeps its distance ("range": "far") and picks between the two: the wall rises right
// under the other, and a dropped one is taken away a moment (it pops back).

import { env, wait, animate, lerp, clamp, weighted } from '../core.js';
import { killMite, miteTo } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { burning } from './fire.js';
import { drawPill, popIn, unitOf } from './badge.js';
import { overHead } from './hearts.js';
import { squish, turn, wobble } from './bounce.js';
import { lightUp } from './packetparts.js';

// The firewall: bricks (b, its shade B) and mortar (m), its bottom middle at (0, 0); and its flames.
const WALL = ['bbbmbbb', 'bbbmbbb', 'mmmmmmm', 'bmbbbmb', 'bmbbbmb', 'mmmmmmm', 'BBBmBBB'];
const BRICK = { b: '#C8553D', B: '#A3402E', m: '#EAD9C4' };
const FIRE = ['#FFF3B0', '#FFD54A', '#FFA024', '#F2541B', '#B8240E'];
const WALL_PX = WALL.flatMap((row, r) => [...row].map((ch, c) => [c - 3, r - WALL.length, BRICK[ch]]));
const RED = '#E5484D';

// The wall standing on (x, y) at size s, risen `k` of the way (0..1) out of the ground.
function wallProp(me, x, y, s) {
  const prop = { kind: 'firewall', owner: me, k: 0, drawFront(now) {
    const shown = Math.round(prop.k * WALL.length);
    if (shown <= 0) return;
    blit(WALL_PX.filter(([, r]) => r >= -shown).map(([c, r, col]) => [c, r + WALL.length - shown, col]), x() - s / 2, y(), s, now, null);
  } };
  props.add(prop);
  return prop;
}

// The firewall: up it comes in front of the pest (under the other, in a duel), flames along its top;
// the pest runs into it, bonk, and is singed.
const firewall = {
  label: 'A little firewall',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 28 * s, 600);
    const ms = mite.s, foe = mite.foe, x0 = foe ? mite.x : mite.x - dir * 4 * ms, y0 = mite.y;
    const wall = wallProp(me, () => x0, () => y0, ms);
    const restore = lightUp(me, 260);
    try {
      squish(me, 1);
      await wait(160, g);
      squish(me, -1);
      // Up it comes, bricks first, then the flames along its top.
      await animate(320, g, t => { wall.k = t; });
      squish(me, 0);
      burning(me, x0, y0 - WALL.length * ms, FIRE, { wide: 3, tall: 4, life: 1300 });
      if (foe) {
        mite.hit = 1;                                            // it rose right under the other
        fx.burst(x0, y0 - WALL.length * ms, ms, FIRE.slice(0, 3), 10, 10, 0, 320);
        await wait(380, g);
        mite.hit = 0;
      } else {
        // The pest scuttles into it: bonk, and singed.
        await miteTo(g, mite, x0 + dir * 4 * ms, 280);
        mite.hit = 1;
        fx.burst(mite.x, mite.y - 2 * ms, ms, [...FIRE.slice(0, 3), ...mite.colors.slice(0, 2)], 10, 9, 0, 320);
        killMite(mite);
        await wait(380, g);
      }
      p.eyes = 'center';
      await wait(500, g);
      await animate(300, g, t => { wall.k = 1 - t; });
    } finally {
      props.delete(wall);
      restore();
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};

// Dropped: a red cross pops up over the pest, and it sinks away and is gone.
const drop = {
  label: 'Drops it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 24 * s, 600);
    const mark = { kind: 'dropMark', owner: me, k: 0, drawFront() {
      const at = overHead(mite, mite.s);
      drawPill(env.ctx, { x: at.x, y: at.y, u: unitOf(s), color: RED, icon: 'cross', k: mark.k });
    } };
    props.add(mark);
    try {
      // A hard look, and the cross pops up over the pest.
      squish(me, 1);
      await animate(240, g, t => { mark.k = popIn(t); });
      squish(me, 0);
      await wait(500, g);
      p.eyes = 'wide';
      if (mite.foe) {
        fx.burst(mite.x, mite.y - 6 * mite.s, s, ['#FFFFFF', RED, ...mite.colors.slice(0, 2)], 12, 9, 0, 340);
        mite.alive = false;                                      // (taken away a moment: it pops back)
      } else {
        // Down it sinks, fading, a few crumbs of it left behind.
        const y0 = mite.y;
        await animate(480, g, t => {
          mite.y = y0 + lerp(0, 4, t * t) * mite.s; mite.alpha = clamp(1 - t * 1.2, 0, 1);
          if (Math.random() < 0.3) fx.emit({ kind: 'square', x: mite.x + (Math.random() - 0.5) * 6 * mite.s, y: y0 - 2 * mite.s, vx: 0, vy: -3 * s,
            life: 300, size: 0.4, color: mite.colors[0], shrink: true, fade: 0.9 });
        });
        mite.alive = false;
        props.delete(mite);
      }
      await animate(180, g, t => { mark.k = 1 - t; });
      p.eyes = 'center';
      squish(me, 2);
      await wobble(g, 2);
    } finally {
      props.delete(mark);
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};

// Each move: how likely it is on a pest, and in a duel.
export const MOVES = [
  { id: 'firewall', move: firewall, pest: 3, duel: 2 },
  { id: 'drop', move: drop, pest: 2, duel: 1.4 },
];

export default {
  label: 'A firewall, or dropped',
  range: 'far',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, m = weighted(MOVES, ({ id, pest }) => (id === me.lastMove ? 0 : pest));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
