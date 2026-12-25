// Star dust, how a little star deals with a pest (Spark), one of three ways each time, never the
// same twice running:
//
//   Pinwheel       it spins up on the spot like a pinwheel, faster and faster, glowing, and whirls
//                  right through the pest, which goes flying; it spins down, a little dizzy.
//   Twinkle toss   it scrunches up, glows, and with a bounce flicks a twinkling star off its top
//                  point in a high arc: it lands on the pest with a burst of sparkles, and the pest,
//                  seeing stars, keels over.
//   Glitter        it floats up over the pest and gives itself a shake: glitter rains down on it,
//                  the pest sneezes, jumps, and topples over.
//
// In a duel (fights.js) it fights up close, and its twinkle toss reaches the other from afar too.

import { wait, animate, lerp, rand, pick, weighted, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { BANG } from '../props.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite, miteTo, standHere } from '../acts.js';
import { shove } from './weapons.js';
import { knockFlying } from './knockback.js';
import { dizzy } from './ballroll.js';
import { starlightOf, starProp } from './starlight.js';
import { RAINBOW, BRIGHT, glowing, spunPoints, pointsOf, speck } from './twinkle.js';

const AFAR = 60;                 // how far apart (its pixels) a twinkle toss still lands in a duel
const SPIN = 26;                 // how fast it whirls at full spin, radians per second

// Its sparkle colors: its light and its rainbow.
const sparkles = me => [...starlightOf(me).slice(0, 2), ...RAINBOW];

// ---------- the pinwheel ----------
const pinwheel = {
  label: 'Whirls into it like a pinwheel',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    await miteTo(g, mite, me.x + dir * 20 * s, 700);         // it comes closer
    standHere(me);
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    me.rotAround = 'center';
    let a = 0, flying = null;
    const flick = () => { const pt = pick(spunPoints(me)); speck(me, pt.x, pt.y, { vx: rand(-6, 6) * s, vy: -rand(2, 6) * s, star: 0.15 }); };
    try {
      // It spins up where it is, faster and faster, glowing brighter.
      const UP = 700;
      await animate(UP, g, t => {
        a = dir * SPIN * (UP / 1000) * t * t / 2;
        me.rot = a;
        me.tint = glowing(me, 0.35 * t);
        if (Math.random() < 0.5 * t) flick();
      });
      // ...and whirls right through the pest, which goes flying.
      const a1 = a, GO = 360;
      const hitIt = () => {
        if (flying) return;
        flying = knockFlying(g, mite, dir, { far: 16, high: 10, ms: 600 });
        flying.catch(() => {});                              // awaited below
      };
      await shove(g, mite.x + dir * 12 * s, GO, t => t * t, t => {
        a = a1 + dir * SPIN * (GO / 1000) * t;
        me.rot = a;
        flick();
        if ((me.x - mite.x) * dir >= -3 * s) hitIt();
      });
      hitIt();
      // It spins down and stops upright.
      const a2 = a, extra = Math.ceil((Math.abs(a2) + 1.5) / (2 * Math.PI)) * 2 * Math.PI - Math.abs(a2), DOWN = (2 * extra / SPIN) * 1000;
      await animate(DOWN, g, t => {
        me.rot = a2 + dir * extra * (2 * t - t * t);
        me.tint = glowing(me, 0.35 * (1 - t));
        if (Math.random() < 0.3 * (1 - t)) flick();
      });
      await flying;
    } finally {
      me.rot = 0; me.rotAround = 'feet'; me.tint = null;
    }
    if (mite.alive) killMite(mite);
    p.eyes = 'center';
    await dizzy(g, 750);
  },
};

// ---------- the twinkle toss ----------
const toss = {
  label: 'Flicks a twinkling star at it',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    await miteTo(g, mite, me.x + dir * 24 * s, 600);         // it comes a little closer
    setShape(me, 'normal', 'front');
    let star = null;
    try {
      // Scrunched up, glowing brighter...
      p.eyes = 'closed';
      pulse(me, 'squash');
      await animate(420, g, t => { me.tint = glowing(me, 0.4 * t); });
      // ...a bounce, and a star flicks off its top point.
      p.eyes = dir > 0 ? 'right' : 'left';
      pulse(me, 'stretch');
      const [top] = pointsOf(me);
      star = starProp(me, { x: top.x, y: top.y, size: 2 });
      fx.burst(top.x, top.y, s, sparkles(me), 6, 8, 0, 300);
      const x0 = top.x, y0 = top.y, high = Math.max(10, Math.abs(mite.x - x0) / s * 0.35) * s;
      const ms = Math.min(900, 380 + Math.abs(mite.x - x0) / s * 9);
      animate(300, g, t => { me.tint = glowing(me, 0.4 * (1 - t)); me.jump = 2.5 * s * Math.sin(Math.PI * t); }).catch(() => {});
      let trail = 0;
      await animate(ms, g, t => {
        const x1 = mite.x, y1 = mite.y - 3 * s;
        star.x = lerp(x0, x1, t);
        star.y = lerp(y0, y1, t) - 4 * high * t * (1 - t);
        star.size = 2 + Math.round(Math.sin(t * 9));
        if (t > trail) { trail = t + 0.06; fx.emit({ kind: 'square', x: star.x, y: star.y, vx: rand(-1, 1) * s, vy: rand(0, 2) * s, life: 360, size: 0.5, color: pick(BRIGHT), shrink: true, fade: 0.9 }); }
      });
      // It lands with a burst of sparkles, and the pest sees stars and keels over.
      props.delete(star); star = null;
      fx.burst(mite.x, mite.y - 3 * s, s, sparkles(me), 12, 11, 0, 420);
      mite.hit = 1;
      for (let k = 0; k < 3; k++) fx.star(mite.x + (k - 1) * 3 * s, mite.y - (6 + (k % 2) * 2) * s, 380 + k * 120);
      await wait(380, g);
      mite.hit = 0;
      killMite(mite);
      me.jump = 0;
      p.eyes = 'closed';                                     // beaming
      await wait(420, g);
    } finally {
      if (star) props.delete(star);
      me.tint = null; me.jump = 0;
      p.eyes = 'center';
    }
  },
};

// ---------- the glitter ----------
const glitter = {
  label: 'Showers it with glitter',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, RISE = 10 * s;
    await miteTo(g, mite, me.x + dir * 16 * s, 700);         // it comes closer
    standHere(me);
    const x0 = me.x;
    try {
      // Up and over it it floats.
      setShape(me, 'side', 'side', dir);
      await shove(g, mite.x, 650, easeInOut, t => { me.jump = RISE * easeOut(t); me.rot = dir * 0.06 * Math.sin(Math.PI * t); });
      me.rot = 0;
      setShape(me, 'normal', 'front');
      p.eyes = 'down';
      await wait(160, g);
      // A shake, and glitter rains down on the pest.
      me.rotAround = 'center';
      const colors = [...sparkles(me), '#FFFFFF'];
      await animate(800, g, t => {
        me.rot = 0.16 * Math.sin(t * 8 * Math.PI) * (1 - t * 0.5);
        for (let k = 0; k < 2; k++) {
          fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y - RISE - rand(1, 4) * s, vx: rand(-2, 2) * s, vy: rand(4, 9) * s, g: 40 * s,
            life: rand(420, 620), size: rand(0.35, 0.6), color: pick(colors), fade: 0.9 });
        }
        if (t > 0.45) mite.hit = 1;                          // it's covered in it
      });
      me.rot = 0; me.rotAround = 'feet';
      // The pest sneezes, jumps, and topples over.
      const y0 = mite.y, ledge = mite.ledge;
      fx.emit({ kind: 'sprite', art: BANG, x: mite.x, y: y0 - 9 * s, vy: -4 * s, life: 500, scale: Math.max(1, Math.round(s * 0.8)) });
      fx.burst(mite.x + (mite.face || 1) * 3 * s, y0 - 2 * s, s, ['#FFFFFF', '#F2F2F2', ...colors.slice(0, 2)], 8, 9, 0, 320);
      if (!mite.foe) {
        mite.ledge = null;                                   // (up off its surface, so it can jump)
        await animate(320, g, t => { mite.y = y0 - 6 * s * 4 * t * (1 - t); });
        mite.y = y0;
        if (ledge) mite.ledge = ledge;
      } else await wait(320, g);
      mite.hit = 0;
      killMite(mite);
      // And back and down it floats again, pleased.
      p.eyes = 'closed';
      await shove(g, x0, 520, easeInOut, t => { me.jump = RISE * (1 - easeInOut(t)); });
      await wait(200, g);
    } finally {
      Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' });
      p.eyes = 'center';
    }
  },
};

// Each move: how likely it is on a pest, and in a duel; the twinkle toss lands from further off.
export const MOVES = [
  { id: 'pinwheel', move: pinwheel, pest: 1, duel: 1.2 },
  { id: 'toss', move: toss, pest: 1, duel: 1.2, reach: AFAR },
  { id: 'glitter', move: glitter, pest: 1, duel: 1 },
];

export default {
  label: 'A pinwheel, a twinkle or glitter',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, m = weighted(MOVES, ({ id, pest }) => (id === me.lastMove ? 0 : pest));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
