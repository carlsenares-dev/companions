// The eagle of Zeus, the bird that carries his thunderbolts. Now and then it comes down out of the
// sky in a wide curve and lands on his outstretched arm, folds its wings, looks about, preens, eyes
// him, and is off again; he watches it all the way. Called against a pest, it swoops down to his
// raised hand and takes the thunderbolt from it in its talons, climbs high over the pest, folds its
// wings and dives, and lets the bolt go at the bottom of the dive: it strikes the pest as
// lightning, and the eagle sweeps up and away. A new bolt comes down out of the sky into his hand.
//
// The bird is shared with the moves that need it (eaglelift.js: it carries him down): eagleProp.
// It needs block arms and a thunderbolt it carries (weapons.js).

import { wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { EMPTY, weaponOf, itemPx, holdAt, carryAngle, drawTurned, groundOf } from './weapons.js';
import { lightningOf, bolt, flash, zap, scorch } from './lightning.js';
import { boltFromTheSky, boltTip } from './thunderbolt.js';

const COLORS = { D: '#2E1E12', B: '#4E3420', b: '#6E4B2D', L: '#9A6E40', l: '#B88A52', G: '#E8BC62', g: '#B98A3A', Y: '#FFD23F', y: '#C98A12',
  E: '#1A100A', W: '#F4EEE2', w: '#CFC5B4', T: '#F2C230' };
// Facing right, rows of letters; each look's middle (where it's placed and turns) and its feet.
const ART = {
  perch: [
    '....ggg..',
    '...gGGGg.',
    '...GGEGYY',
    '...gGGGy.',
    '..bBgGg..',
    '.bBBBBb..',
    'bBLLBBBb.',
    'bBLbLBBb.',
    'BBbLBBb..',
    'DBBBBb...',
    'DDBBb....',
    '.DD.TT...',
  ],
  glide: [
    '..............ggG..',
    '...DBBBBBbbbbgGGEYY',
    'DDBBBBBBBBLLLGGGGy.',
    'DwDBBBBBBBBb.......',
    '.....DBBb..........',
    '......TT...........',
  ],
  up: [
    'LbB................',
    '.LbBB..............',
    '..LbBBB.......ggG..',
    '...bBBBBbbbbbgGGEYY',
    'DDBBBBBBBBLLLGGGGy.',
    'DwDBBBBBBBBb.......',
    '......TT...........',
  ],
  down: [
    '..............ggG..',
    '...DBBBBbbbbbgGGEYY',
    'DDBBBBBBBBLLLGGGGy.',
    'DwDBBBBBBBBb.......',
    '....LbBBBB.........',
    '...LbBB....T.......',
    '..LbB..............',
  ],
  // Wings spread wide, seen from the front, its head turned: carrying him by the shoulders.
  spread: [
    '..............gGG..............',
    '.............gGGEYY............',
    '..............GGGy.............',
    'DD............gGg............DD',
    'BDDD..........gGg..........DDDB',
    '.BBbDD........gGg........DDbBB.',
    'DDBBbbLD......gGg......DLbbBBDD',
    '..DBBbbLlLD...gGg...DLlLbbBBD..',
    'DDDBBbbbLllL..gGg..LllLbbbBBDDD',
    '..DDBBbbbLLlLgGGGgLlLLbbbBBDD..',
    '....DDBBbbbLLlgGglLLbbbBBDD....',
    '......DDBBbbbLbGbLbbbBBDD......',
    '........DDBBbbbBbbbBBDD........',
    '..........DDBBBBBBBDD..........',
    '............DDBBBDD............',
    '..............DDD..............',
    '..............WWW..............',
    '..............T.T..............',
  ],
  // ...and the wings swept down.
  spreadDown: [
    '..............gGG..............',
    '.............gGGEYY............',
    '..............GGGy.............',
    '..............gGg..............',
    '..............gGg..............',
    '..............gGg..............',
    '..............gGg..............',
    '..........DLLlgGglLLD..........',
    '......DDBBbbLlbGblLbbBBDD......',
    'DDDBBBBbbbbLLlbBblLLbbbbBBBBDDD',
    '..DDBBBbbbbLLbBBBbLLbbbbBBBDD..',
    'DDDDBBbbbLLbBBBBBBBbLLbbbBBDDDD',
    '..DDDBBbbLbBBBBBBBBBbLbbBBDDD..',
    'DDD..DDBBbBBDDBBBDDBBbBBDD..DDD',
    '......DDDDD...DDD...DDDDD......',
    '...............................',
    '..............WWW..............',
    '..............T.T..............',
  ],
};
// Where its feet (talons) are in each look, from its top-left.
export const FEET = { perch: [4.5, 11.5], glide: [6.5, 5.5], up: [6.5, 6.5], down: [11.5, 5.5], spread: [15, 17.5], spreadDown: [15, 17.5] };
const FLAPS = { glide: ['up', 'glide', 'down', 'glide'], spread: ['spread', 'spreadDown'] };
const PX = Object.fromEntries(Object.entries(ART).map(([k, rows]) => {
  const [fx0, fy0] = FEET[k];
  return [k, rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - Math.floor(fx0), r - Math.floor(fy0), COLORS[ch]]])))];
}));
const MIRRORED = Object.fromEntries(Object.entries(PX).map(([k, px]) => [k, px.map(([c, r, t]) => [-c, r, t])]));
const FEATHERS = ['#4E3420', '#6E4B2D', '#E8BC62'];

// The eagle as a prop, drawn in front of everyone (behind, with `behind`: its wings spread behind
// its master's back): its talons at (x, y), facing dir, in a look (flap: its wings beating, at
// `beat` ms a stroke; spread or side-on), turned `angle` (a dive), and what it carries in its
// talons (carry: pixels, its handle at its talons; the bolt).
export function eagleProp(me) {
  const e = { kind: 'eagle', owner: me, x: 0, y: 0, dir: 1, look: 'glide', flap: false, beat: 95, angle: 0, alpha: 1, s: me.s, carry: null, carryLook: null, behind: false };
  const paint = now => {
    const frames = FLAPS[e.look.startsWith('spread') ? 'spread' : 'glide'], look = e.flap ? frames[Math.floor(now / e.beat) % frames.length] : e.look;
    if (e.carry) drawTurned(e.carry, e.x, e.y + e.s, e.s, e.carryAngle ?? 0, e.carryLook, now);
    drawTurned((e.dir > 0 ? PX : MIRRORED)[look], e.x, e.y, e.s, e.angle * e.dir, null, now);
  };
  e.draw = now => { if (e.behind) paint(now); };
  e.drawFront = now => { if (!e.behind) paint(now); };
  props.add(e);
  return e;
}

// A point on the curve from a to c, bent toward b, at t.
const curve = (a, b, c, t) => { const u = 1 - t; return { x: u * u * a.x + 2 * u * t * b.x + t * t * c.x, y: u * u * a.y + 2 * u * t * b.y + t * t * c.y }; };
// Its eyes follow the bird.
const watch = (me, e) => { me.pose.eyes = e.x < me.x - 6 * me.s ? 'left' : e.x > me.x + 6 * me.s ? 'right' : 'up'; };

export default {
  label: 'Its eagle lands on its arm',
  range: 'far',
  // Lands on its outstretched arm (its left), looks about and preens, and flies off again.
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    const perch = () => { const h = handPoint(me, 'L'); return { x: h.x - s, y: h.y - 0.5 * s }; };   // on its fist
    const e = eagleProp(me);
    try {
      // Down out of the sky in a wide curve, flapping, then a glide in to land on the arm it holds out.
      const side = -1, sky = { x: me.x + side * 80 * s, y: Math.max(-16 * s, me.y - 80 * s) };
      Object.assign(e, { x: sky.x, y: sky.y, dir: -side, flap: true });
      p.eyes = 'up';
      await animate(1800, g, t => {
        if (t > 0.45) p.armL = 'hold';
        const q = perch(), k = easeInOut(t), bend = { x: lerp(sky.x, q.x, 0.2) - side * 30 * s, y: lerp(sky.y, q.y, 0.6) };
        Object.assign(e, curve(sky, bend, q, k));
        e.dir = t < 0.55 ? -side : side;
        if (t > 0.8) { e.flap = false; e.look = t > 0.93 ? 'down' : 'glide'; }
        watch(me, e);
      });
      Object.assign(e, perch(), { look: 'perch', dir: 1, flap: false });
      fx.emit({ kind: 'square', x: e.x, y: e.y - 6 * s, vx: rand(-4, 4) * s, vy: -rand(2, 5) * s, g: 20 * s, life: 600, size: 0.5, color: pick(FEATHERS), fade: 1 });
      // Perched: a look around, a preen, a look at its master.
      p.eyes = 'left';
      const sit = ms => animate(ms, g, () => Object.assign(e, perch()));
      await sit(800);
      e.dir = -1; await sit(700);
      e.dir = 1; e.angle = 0.25; await sit(380);
      e.angle = 0; await sit(300);
      e.angle = 0.25; await sit(380);
      e.angle = 0; p.eyes = 'center'; await sit(900);
      // Off again, up and away.
      e.look = 'up';
      await sit(160);
      p.armL = 'up';
      const from = { x: e.x, y: e.y }, away = Math.random() < 0.5 ? 1 : -1;
      Object.assign(e, { dir: away, flap: true });
      await animate(1300, g, t => {
        e.x = from.x + away * 80 * s * t * t; e.y = from.y - 70 * s * t + Math.sin(t * 12) * s;
        e.alpha = t > 0.75 ? (1 - t) / 0.25 : 1;
        watch(me, e);
      });
    } finally {
      props.delete(e);
      Object.assign(p, { eyes: 'center', armL: 'side' });
    }
    await wait(200, g);
  },
  // It takes the bolt from its raised hand, dives at the pest and lets it go.
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, colors = lightningOf(me), tempo = g.tempo ?? 1, a0 = carryAngle(me), weapon = weaponOf(me);
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 1.5 * s) });
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    const e = eagleProp(me);
    e.alpha = 0;
    try {
      // The bolt raised high, and it calls.
      p.grip = weapon; p.eyes = 'up';
      await animate(360, g, t => { const k = easeOut(t); holdAt(me, lerp(0, 3.0, k), lerp(a0, 0, k)); });
      // Down out of the sky it comes, to its hand, and takes the bolt.
      const hand = () => { const q = boltTip(me, 0.3); return { x: q.x, y: q.y - 2 * s }; };
      const sky = { x: me.x - dir * 70 * s, y: Math.max(-16 * s, me.y - 75 * s) };
      Object.assign(e, { x: sky.x, y: sky.y, dir, flap: true, alpha: 1 });
      await animate(1100, g, t => {
        const q = hand(), bend = { x: lerp(sky.x, q.x, 0.5) - dir * 10 * s, y: q.y - 20 * s };
        Object.assign(e, curve(sky, bend, q, easeInOut(t)));
        if (t > 0.85) { e.flap = false; e.look = 'down'; }
      });
      p.grip = EMPTY;
      Object.assign(e, { carry: itemPx(me, weapon), carryLook: me.look, carryAngle: dir * Math.PI / 2, flap: true });
      zap(me, e.x, e.y, 8, 12, colors);
      p.eyes = dir > 0 ? 'right' : 'left';
      // Up and over the pest...
      const from = { x: e.x, y: e.y }, over = () => ({ x: mite.x - dir * 14 * s, y: Math.max(8 * s, ground() - 40 * s) });
      await animate(clamp(Math.abs(over().x - from.x) / (70 * s), 0.7, 1.3) * 1000, g, t => {
        const q = over(), bend = { x: lerp(from.x, q.x, 0.5), y: Math.min(from.y, q.y) - 12 * s };
        Object.assign(e, curve(from, bend, q, easeInOut(t)));
        holdAt(me, lerp(3.0, 2.2, t), lerp(0, 0.5, t));
      });
      // ...wings folded, a dive, and it lets the bolt go.
      const top = { x: e.x, y: e.y };
      e.flap = false; e.look = 'glide';
      await animate(320, g, t => {
        const q = target(), k = t * t, end = { x: q.x - dir * 5 * s, y: q.y - 9 * s };
        e.x = lerp(top.x, end.x, k); e.y = lerp(top.y, end.y, k);
        e.angle = lerp(0.2, 0.9, Math.min(1, t * 2));
        if (Math.random() < 0.6) fx.emit({ kind: 'square', x: e.x - dir * rand(2, 6) * s, y: e.y - rand(2, 6) * s, life: 200, size: 0.45, color: '#FFFFFF', fade: 0.6 });
      });
      const drop = { x: e.x, y: e.y + s };
      e.carry = null;
      bolt(me, () => drop, target, { grow: 50, hold: 260, fade: 220, forks: 2, width: 2, jag: 2, step: 3, colors, tempo });
      await wait(50, g);
      const hit = target();
      flash(me, hit.x, hit.y, 11, 320, colors);
      zap(me, hit.x, hit.y, 16, 22, colors);
      fx.burst(hit.x, hit.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 10, 30, 360);
      fx.star(hit.x, hit.y - 3 * s, 420);
      scorch(me, hit.x, ground(), { wide: 4 });
      mite.hit = 1;
      killMite(mite);
      // It sweeps up and away.
      const low = { x: e.x, y: e.y };
      e.flap = true;
      animate(1100, g, t => {
        e.x = low.x + dir * 90 * s * t; e.y = low.y - 70 * s * t * t + 6 * s * Math.sin(Math.PI * t);
        e.angle = lerp(0.9, -0.4, Math.min(1, t * 3));
        e.alpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      }).catch(() => {});
      await wait(500, g);
      // A new bolt comes down into its hand.
      await boltFromTheSky(g);
      await wait(300, g);
      await animate(280, g, t => holdAt(me, lerp(3.1, 0, easeInOut(t)), lerp(0, a0, easeInOut(t))));
    } finally {
      props.delete(e);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
