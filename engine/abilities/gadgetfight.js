// Fighting with gadgets, a little robot's way (Beep), a different one each time. From afar it zaps
// the pest: sparks crawl up its antenna, arms up, and a crackling bolt jumps from the antenna's tip
// to the pest. Closer, a red horseshoe magnet pops into its hand and pulls the pest over, off its
// feet, until it sticks with a clink; a shake, and it's flicked off and lands on its back. Or a tiny
// vacuum cleaner: a whoosh, the pest holds on, then flies in tumbling and shrinking, thup, and a
// puff of dust comes out of the back.
//
// In a duel it fights up close ("range": "near") and picks among the three: the zap still lands
// from afar (reach); the magnet reels the other in and flings it back; the vacuum sucks it up and
// blows it back out (a companion is never kept).

import { wait, animate, lerp, clamp, rand, pick, weighted } from '../core.js';
import { setShape, pulse, pointOf, handPoint } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { props } from '../stage.js';
import { blit, mirror } from '../pixels.js';
import * as fx from '../particles.js';
import { bolt, flash, zap as sparks } from './lightning.js';
import { groundOf, onSurfaceOf } from './weapons.js';

const FAR = 22;                  // a pest further off than this (its pixels) is far
const AFAR = 64;                 // how far apart its zap still lands in a duel (screen-size pixels)
const ELECTRIC = ['#FFFFFF', '#E0FDFF', '#7DF3FF', '#3FC7FF', '#1E6FAE'];
const AIR = ['#FFFFFF', '#EAF7FF', '#D2EEFA'];
const DUST = ['#B9AE9F', '#D8CFC2', '#8C8273'];

// Its gadgets, drawn facing right with the grip at [0, 0] (its hand), and `tip`: the cell where they work.
const art = (rows, colors) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r - 1, colors[ch]]])));
const MAGNET = { px: art(['RRRw', 'R...', 'rrrw'], { R: '#E8423B', r: '#B02A25', w: '#E8EEF3' }), tip: [3, 0] };
const VACUUM = { px: art(['cc.....', 'CCcnnnN', 'cc.....'], { c: '#E8703F', C: '#FF9B6B', n: '#8C99A6', N: '#2A3038' }), tip: [6, 0] };

// A gadget in its hand (the arm on the pest's side, held out), drawn in front of everyone, turned
// the way it points. wiggle: how far it shakes up and down now (its pixels).
function gadget(me, kind, dir) {
  const arm = dir > 0 ? 'R' : 'L', px = dir > 0 ? kind.px : mirror(kind.px);
  const prop = { kind: 'gadget', owner: me, wiggle: 0,
    at: () => { const h = handPoint(me, arm); return { x: h.x - me.s / 2, y: h.y - me.s / 2 + prop.wiggle * me.s }; },
    tip: () => { const a = prop.at(); return { x: a.x + dir * (kind.tip[0] + 0.5) * me.s, y: a.y + (kind.tip[1] + 0.5) * me.s }; },
    drawFront(now) { const a = prop.at(); blit(px, a.x, a.y, me.s, now, null); } };
  me.pose[dir > 0 ? 'armR' : 'armL'] = 'hold';
  props.add(prop);
  return prop;
}

// Where to aim at it: the middle of the other companion in a duel, or the bug.
const aimAt = mite => (mite.foe?.bbox ? { x: (mite.foe.bbox.l + mite.foe.bbox.r) / 2, y: (mite.foe.bbox.t + mite.foe.bbox.b) / 2 }
  : { x: mite.x, y: mite.y - 2 * mite.s });

// From afar: a bolt from its antenna.
const zap = {
  label: 'Zaps it from its antenna',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 30 * s, 500);
    const tip = () => pointOf(me, [me.view === 'side' ? 4 : 5, 0]);
    try {
      // Charging up: arms up, sparks crawling up its antenna.
      p.armL = p.armR = 'up';
      await animate(480, g, t => { if (Math.random() < 0.3 + 0.5 * t) { const q = tip(); sparks(me, q.x, q.y, 1, 6, ELECTRIC); } });
      // Zap!
      bolt(me, tip, () => aimAt(mite), { colors: ELECTRIC, width: 1, forks: 1, jag: 2, step: 4, hold: 220, fade: 200, tempo: g.tempo ?? 1 });
      pulse(me, 'squash');
      await wait(90, g);
      const q = aimAt(mite);
      flash(me, q.x, q.y, 6, 260, ELECTRIC);
      sparks(me, q.x, q.y, 10, 12, ELECTRIC);
      mite.hit = 1;
      killMite(mite);
      await wait(450, g);
    } finally {
      p.armL = p.armR = 'side';
      p.eyes = 'center';
    }
  },
};

// Closer: a magnet pulls it in until it sticks, a shake, and it's flicked off.
const magnet = {
  label: 'Pulls it in with a magnet',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 24 * s, 500);
    const tool = gadget(me, MAGNET, dir);
    try {
      fx.star(tool.tip().x, tool.tip().y - 2 * s, 300);
      await wait(260, g);
      // The pull: off its feet it slides over, faster and faster, and sticks. Clink!
      const from = { x: mite.x, y: mite.y }, ground = groundOf(mite);
      mite.ledge = null;
      await animate(620, g, t => {
        const q = tool.tip(), k = t * t;
        mite.x = lerp(from.x, q.x + dir * mite.s, k);
        mite.y = lerp(from.y, q.y + 2 * mite.s, k);
        if (Math.random() < 0.35) {                                   // the pull, in little waves toward the magnet
          const x = lerp(q.x, mite.x, rand(0.3, 1));
          fx.emit({ kind: 'square', x, y: q.y + rand(-2, 2) * s, vx: -dir * 18 * s, vy: 0, life: 200, size: 0.4, color: '#B8C3CE', shrink: true, fade: 0.9 });
        }
      });
      const q = tool.tip();
      fx.burst(q.x, q.y, s, ['#FFFFFF', '#E8EEF3', ...mite.colors.slice(0, 1)], 8, 7, 0, 260);
      mite.hit = 1;
      // A shake, stuck to it...
      await animate(380, g, t => {
        tool.wiggle = Math.round(Math.sin(t * Math.PI * 6) * 0.6);
        const tp = tool.tip();
        mite.x = tp.x + dir * mite.s; mite.y = tp.y + 2 * mite.s;
      });
      tool.wiggle = 0;
      mite.hit = 0;
      // ...and off it's flicked, onto its back (the other is flung back).
      const x0 = mite.x, y0 = mite.y, x1 = mite.foe ? x0 + dir * 18 * s : onSurfaceOf(mite, x0 + dir * 14 * s, 3 * s);
      await animate(420, g, t => { mite.x = lerp(x0, x1, t); mite.y = lerp(y0, ground, t) - 4 * 6 * s * t * (1 - t); });
      if (!mite.foe) killMite(mite);
      await wait(300, g);
    } finally {
      props.delete(tool);
      p.armL = p.armR = 'side';
      p.eyes = 'center';
    }
  },
};

// Closer: a tiny vacuum cleaner sucks it up.
const vacuum = {
  label: 'Vacuums it up',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 22 * s, 500);
    const tool = gadget(me, VACUUM, dir);
    try {
      await wait(220, g);
      // Whoosh: air streams into the nozzle; the pest holds on, then flies in, tumbling and shrinking.
      const from = { x: mite.x, y: mite.y }, s0 = mite.s, ground = groundOf(mite);
      mite.ledge = null;
      p.eyes = 'wide';
      await animate(1100, g, t => {
        const q = tool.tip(), k = clamp((t - 0.35) / 0.65, 0, 1) ** 2;
        tool.wiggle = Math.round(Math.sin(t * 60) * 0.4);
        mite.x = lerp(from.x, q.x, k) + (k === 0 ? Math.sin(t * 90) * 0.5 * s : 0);
        mite.y = lerp(from.y, q.y + mite.s, k) - Math.sin(Math.PI * k) * 3 * s;
        mite.s = Math.max(1, Math.round(s0 * (1 - 0.6 * k)));
        if (k > 0) mite.face = Math.floor(t * 20) % 2 ? 1 : -1;
        for (let i = 0; i < 2; i++) {
          const d = rand(4, 20) * s, x = q.x + dir * d, y = q.y + rand(-1, 1) * d * 0.4, life = rand(150, 240);
          fx.emit({ kind: 'square', x, y, vx: (q.x - x) / (life / 1000), vy: (q.y - y) / (life / 1000), life, size: rand(0.35, 0.55), color: pick(AIR), fade: 0.85 });
        }
      });
      // Thup: in it goes, and a puff of dust out of the back.
      tool.wiggle = 0;
      mite.alpha = 0;
      mite.alive = false;
      if (!mite.foe) props.delete(mite);
      pulse(me, 'squash');
      p.eyes = 'closed';
      await wait(300, g);
      const back = tool.at();
      fx.burst(back.x - dir * s, back.y, s, [...DUST, ...mite.colors.slice(0, 1)], 8, 5, -10, 520);
      p.eyes = 'center';
      if (mite.foe) {                               // in a duel (fights.js) the other is blown back out, in an arc
        const q = tool.tip();
        mite.alpha = 1;
        await animate(420, g, t => {
          mite.x = lerp(q.x, from.x + dir * 6 * s, t); mite.y = lerp(q.y, ground, t) - 4 * 5 * s * t * (1 - t);
          mite.s = Math.max(1, Math.round(lerp(s0 * 0.4, s0, t)));
        });
      }
      await wait(300, g);
    } finally {
      props.delete(tool);
      p.armL = p.armR = 'side';
      p.eyes = 'center';
    }
  },
};

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'zap', move: zap, near: 1, far: 4, duel: 2, reach: AFAR },
  { id: 'magnet', move: magnet, near: 3, far: 1, duel: 1.5, reach: 24 },
  { id: 'vacuum', move: vacuum, near: 3, far: 1, duel: 1.2, reach: 22 },
];

export default {
  label: 'Zaps, magnets or vacuums it',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};

