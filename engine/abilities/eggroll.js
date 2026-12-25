// The Easter Bunny dealing with a pest: side-on, a painted egg pops into its paws and it bowls it
// along the ground at the pest, the egg rolling over and over (and wobbling, as eggs do) until
// bonk: the pest goes over, the egg bounces up and cracks into bits of painted shell. Or it pulls
// out a carrot, rears back and throws it spinning end over end; bonk, and the carrot drops beside
// the pest, where (when it isn't a duel) the bunny hops over, sits up with it and munches it down,
// crunch by crunch. A pest that isn't on its level gets the egg lobbed in an arc instead. In a duel
// it does either from afar.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, weighted, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { killMite } from '../acts.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { pawsOf } from './pebble.js';
import { drawTurned, ledgeOf, groundOf } from './weapons.js';
import { eggLook, drawEgg, shellBits, goldSparkle } from './paintedeggs.js';
import { hopPose } from './bunnyhop.js';

// A carrot, its middle at (0, 0), pointing down: its leaves on top.
const CARROT = sprite(`
G.G
.g.
oOh
oOo
.Oo
.O.
.o.
`, { G: '#6DBB4A', g: '#4E9A3A', O: '#F28C28', o: '#D9691E', h: '#FFB46A' }, -1, -3);
const CRUMBS = ['#F28C28', '#FFB46A', '#D9691E'];
const SPARK = ['#FFFFFF', '#FFF3B0'];

// Something it has in its paws or in the air: an egg (look) or the carrot. thing.held: at its paws
// (raised: lifted up behind its head to throw); else at thing.x, y (an egg: its bottom middle; the
// carrot: its middle), turned `angle`. A carrot being eaten loses `bitten` rows from its tip.
function thingOf(me, egg = null) {
  const o = { kind: 'bunnyThing', owner: me, egg, held: true, raised: 0, x: me.x, y: me.y, angle: 0, bitten: 0, alpha: 1 };
  o.drawFront = now => {
    if (o.held && me.alpha <= 0) return;
    let { x, y, angle } = o;
    if (o.held) {
      const p = pawsOf(me), back = me.view === 'side' ? -me.face : 0;
      x = p.x + back * 3 * me.s * o.raised; y = p.y - 7 * me.s * o.raised + (egg ? 3 * me.s : me.s);
      angle = (egg ? 0 : Math.PI) + back * 0.9 * o.raised;
    }
    if (egg) drawEgg(egg, x, y, me.s, now, { angle });
    else drawTurned(CARROT.filter(([, r]) => r < 4 - o.bitten), x, y, me.s, angle, null, now);
  };
  props.add(o);
  return o;
}

// It stays where it lies a moment and fades by itself (it isn't its owner's any more, so it isn't
// swept away when the attack ends: the duel goes on).
function leaveLying(o, ms = 1600) {
  const t0 = clockNow(), draw = o.drawFront;
  o.owner = o;
  o.drawFront = now => {
    const k = 1 - (now - t0 - ms) / 400;
    if (k <= 0) { props.delete(o); return; }
    env.ctx.globalAlpha = Math.min(1, k);
    draw(now);
    env.ctx.globalAlpha = 1;
  };
}

// On its level: the pest stands on the surface it stands on, or the same height.
const level = (me, mite) => Math.abs(groundOf(mite) - me.y) < 3 * me.s;

// The bonk on the pest: sparks and a star, and down it goes.
function bonk(me, mite, x, y) {
  mite.hit = 1;
  fx.burst(x, y, me.s, SPARK, 6, 8, 0, 300);
  fx.star(x, y - 3 * me.s, 380);
  killMite(mite);
}

const egg = {
  label: 'Bowls an egg',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || me.face || 1, look = eggLook({ golden: 1 / 20 });
    let o = null;
    try {
      hopPose(me, dir, 'side');
      await wait(160, g);
      // An egg pops into its paws.
      o = thingOf(me, look);
      const p = pawsOf(me);
      fx.star(p.x, p.y - 4 * s, 380);
      if (look.pattern === 'golden') goldSparkle(p.x, p.y - 3 * s, s);
      await wait(320, g);
      // Down into a crouch, and away it goes.
      hopPose(me, dir, 'crouch');
      await wait(220, g);
      hopPose(me, dir, 'side');
      pulse(me, 'sideSquash');
      const from = pawsOf(me), x0 = from.x;
      o.held = false;
      let at;
      if (level(me, mite)) {                                 // bowled along the ground, rolling and wobbling
        const ground = () => groundOf(mite), dist = Math.abs(mite.x - x0);
        await animate(clamp(dist / (75 * s), 0.35, 1.1) * 1000, g, t => {
          o.x = lerp(x0, mite.x - dir * 2 * s, t);
          const turned = (o.x - x0) / (2.6 * s);
          o.angle = dir * turned;
          o.y = lerp(from.y + 3 * s, ground(), Math.min(1, t * 6)) - Math.abs(Math.sin(turned)) * 0.6 * s;
        });
        at = { x: o.x + dir * 2 * s, y: o.y - 3 * s };
      } else {                                               // lobbed up (or down) onto it
        const y0 = from.y + 3 * s, dist = Math.abs(mite.x - x0) / s;
        await animate(clamp(dist * 18, 380, 800), g, t => {
          o.x = lerp(x0, mite.x, t); o.y = lerp(y0, mite.y, t) - 4 * clamp(dist * 0.35, 6, 22) * s * t * (1 - t);
          o.angle = dir * t * 2 * Math.PI;
        });
        at = { x: o.x, y: o.y - 3 * s };
      }
      bonk(me, mite, at.x, at.y);
      // The egg bounces back up and cracks.
      const bx = o.x, by = o.y, ground = groundOf(mite) ?? by;
      await animate(420, g, t => {
        o.x = bx - dir * 7 * s * t; o.y = lerp(by, ground, t) - 4 * 7 * s * t * (1 - t);
        o.angle = -dir * t * 1.5 * Math.PI;
      });
      shellBits(look, o.x, o.y - 2 * s, s, 9);
      if (look.pattern === 'golden') goldSparkle(o.x, o.y - 3 * s, s);
      props.delete(o); o = null;
      await wait(200, g);
    } finally {
      if (o) props.delete(o);
    }
  },
};

const carrot = {
  label: 'Throws a carrot',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || me.face || 1;
    let o = null;
    try {
      hopPose(me, dir, 'side');
      await wait(160, g);
      // A carrot, raised up behind its head.
      o = thingOf(me);
      fx.star(pawsOf(me).x, pawsOf(me).y - 4 * s, 380);
      await animate(320, g, t => { o.raised = easeOut(t); });
      await wait(200, g);
      // Thrown, spinning end over end.
      pulse(me, 'sideSquash');
      const p = pawsOf(me), x0 = p.x - dir * 3 * s, y0 = p.y - 6 * s, dist = Math.abs(mite.x - x0) / s, a0 = Math.PI - dir * 0.9;
      o.held = false;
      await animate(clamp(dist * 16, 360, 760), g, t => {
        o.x = lerp(x0, mite.x, t); o.y = lerp(y0, mite.y - 3 * s, t) - 4 * clamp(dist * 0.3, 5, 18) * s * t * (1 - t);
        o.angle = a0 + dir * t * 3 * Math.PI;
      });
      bonk(me, mite, o.x, o.y);
      // It drops beside the pest.
      const ledge = ledgeOf(mite), bx = o.x, by = o.y, ground = groundOf(mite), a1 = o.angle;
      await animate(380, g, t => {
        o.x = bx - dir * 5 * s * t; o.y = lerp(by, ground - s, t) - 4 * 4 * s * t * (1 - t);
        o.angle = lerp(a1, dir * Math.PI / 2, easeOut(t));     // on its side
      });
      if (mite.foe || !ledge?.geom()) { leaveLying(o); o = null; return; }
      // Not a duel: it hops over and munches it.
      const q = ledge.geom(), side = Math.sign(me.x - o.x) || -dir;
      await travelTo({ ledge, dx: clamp(o.x + side * 7 * s, q.x1 + 6 * s, q.x2 - 6 * s) - q.x1, rest: 'stand' }, g);
      setShape(me, 'normal', 'front');
      await wait(200, g);
      Object.assign(o, { held: true, raised: 0 });                // up in its paws, tip up
      await wait(300, g);
      for (let k = 0; k < 6; k++) {                           // crunch, crunch
        o.bitten = Math.min(5, k + 1);
        me.pose.variant = k % 2 ? 'twitch' : null;
        me.pose.eyes = 'closed';
        const m = pawsOf(me);
        for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: m.x + rand(-1, 1) * s, y: m.y - 3 * s, vx: rand(-8, 8) * s, vy: -rand(4, 10) * s, g: 60 * s,
          life: rand(260, 420), size: rand(0.35, 0.55), color: pick(CRUMBS), fade: 1 });
        await wait(k % 3 === 2 ? 320 : 170, g);
      }
      props.delete(o); o = null;
      me.pose.variant = null;
      await wait(250, g);
      fx.heart(me.x, (me.bbox ? me.bbox.t : me.y - 18 * s) - 2 * s, s);
      me.pose.eyes = 'center';
      await wait(400, g);
    } finally {
      if (o) props.delete(o);
      me.pose.variant = null;
    }
  },
};

const MOVES = [{ id: 'egg', move: egg, duel: 1.2 }, { id: 'carrot', move: carrot, duel: 1 }];

export default {
  label: 'Bowls an egg or throws a carrot',
  range: 'far',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const m = weighted(MOVES, x => (x.id === g.me.lastMove ? 0.4 : 1));
    g.me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
