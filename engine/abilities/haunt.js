// Haunting a pest (Mallow), one of two ways each time, never the same twice running:
//
//   Boo!      it waits for the pest to come closer, then says BOO (spook.js): the pest jumps out of
//             its skin and flees, scuttling off and back where it came from (behind its edge, out
//             of the static, into the ground).
//   Swoop     it turns see-through, draws back and swoops right through the pest, leaving it
//             shivering in a cold sparkle of frost, and it keels over.
//
// In a duel (fights.js) it fights up close, and the boo's fright is its blow: the other jumps and
// trembles where it stands, it doesn't run.

import { wait, animate, weighted, rand, pick, clamp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { BANG } from '../props.js';
import { pestLeaves } from '../pests.js';
import * as fx from '../particles.js';
import { killMite, miteTo, standHere } from '../acts.js';
import { shove } from './weapons.js';
import { boo, giggle } from './spook.js';
import { wisp } from './waft.js';

const FROST = ['#FFFFFF', '#E3F4FF', '#B9E2FF', '#8CCBF5'];

// The pest jumps out of its skin with a "!", up and down where it is. (In a duel this is the blow,
// and moving it takes hold of the other: it jumps, and stays frozen in fright while the ghost
// giggles. It's kept on its surface there, or it would tumble as if thrown.)
async function startle(g, mite) {
  const s = mite.s, y0 = mite.y, ledge = mite.ledge;
  fx.emit({ kind: 'sprite', art: BANG, x: mite.x, y: y0 - 9 * s, vy: -4 * s, life: 600, scale: Math.max(1, Math.round(s * 0.8)) });
  mite.hit = 1;
  if (!mite.foe) mite.ledge = null;                          // (up off its surface, so it can jump)
  await animate(380, g, t => { mite.y = y0 - 8 * s * 4 * t * (1 - t); });
  mite.y = y0; mite.hit = 0;
  if (ledge) mite.ledge = ledge;
}

const spookIt = {
  label: 'Boo!',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    await miteTo(g, mite, me.x + dir * 15 * s, 700);         // it comes closer, none the wiser
    const scare = boo(g, dir);
    scare.catch(() => {});                                   // (cut short, it stops with the rest)
    await wait(250, g);
    await startle(g, mite);
    if (!mite.foe) {
      // It turns tail and flees, back where it came from.
      const geo = mite.ledge?.geom();
      if (geo) await miteTo(g, mite, clamp(mite.x + dir * 22 * s, geo.x1 + 2 * s, geo.x2 - 2 * s), 500);
      if (mite.alive) await pestLeaves(g, mite);
    }
    await scare;
    await giggle(g, mite.foe ? 600 : 800);
  },
};

const swoop = {
  label: 'Swoops through it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    await miteTo(g, mite, me.x + dir * 20 * s, 700);         // it comes closer
    standHere(me);
    setShape(me, 'side', 'side', dir);
    Object.assign(p, { armL: 'none', armR: 'down', eyes: 'center' });
    try {
      // See-through, it draws back...
      await animate(450, g, t => { me.alpha = 1 - 0.6 * t; me.rot = -dir * 0.08 * t; });
      // ...and swoops right through it.
      let through = false;
      const passed = () => {
        if (through) return;
        through = true;
        mite.hit = 1;
        fx.burst(mite.x, mite.y - 2 * s, s, FROST, 12, 8, 0, 520);
      };
      await shove(g, mite.x + dir * 10 * s, 380, t => t * t, () => {
        me.rot = dir * 0.1;
        wisp(me, dir);
        if ((me.x - mite.x) * dir >= 0) passed();
      });
      passed();
      // Solid again on the other side, it turns round to look: the pest shivers, and keels over.
      await animate(320, g, t => { me.alpha = 0.4 + 0.6 * t; me.rot = dir * 0.1 * (1 - t); });
      setShape(me, 'side', 'side', -dir);
      const x0 = mite.ledge ? mite.dx : mite.x;
      await animate(450, g, t => {
        const x = x0 + Math.sin(t * 50) * 0.5 * s;
        if (mite.ledge) mite.dx = x; else mite.x = x;
        if (Math.random() < 0.25) fx.emit({ kind: 'square', x: mite.x + rand(-2, 2) * s, y: mite.y - rand(1, 5) * s, vy: -rand(2, 5) * s, life: 400, size: 0.5, color: pick(FROST), fade: 0.9 });
      });
      mite.hit = 0;
      killMite(mite);
      pulse(me, 'sideSquash');
      await wait(250, g);
    } finally {
      me.alpha = 1; me.rot = 0;
      Object.assign(p, { armL: 'side', armR: 'side' });
    }
    setShape(me, 'normal', 'front');
    await giggle(g, 700);
  },
};

// Each move: how likely it is on a pest, and in a duel.
export const MOVES = [
  { id: 'boo', move: spookIt, pest: 1, duel: 1 },
  { id: 'swoop', move: swoop, pest: 1, duel: 1.3 },
];

export default {
  label: 'Boo, or a swoop right through it',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, m = weighted(MOVES, ({ id, pest }) => (id === me.lastMove ? 0 : pest));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
