// The Trojan Horse, Athena's stratagem: the Greeks built it at her prompting, a gift that was an
// ambush. Side-on, she raises her spear to give the sign, and a great wooden horse on wheels comes
// rumbling up past the pest and stops behind it. A "!" over the pest: the hatch in the horse's
// belly drops open and three little Greek soldiers jump out, one after another, and fall on it from
// behind, their spears jabbing in turn. They raise their spears in triumph, scramble back up into
// the horse, the hatch shuts, and away it rolls.
//
// Its soldiers carry their own spears: it only needs block arms and a spear for her sign (weapons.js).

import { wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, holdAt, carryAngle, fist, along, gripAngle, itemPx, reachOf, onSurfaceOf, groundOf } from './weapons.js';
import { sparkle } from './starlight.js';
import { farSide } from './water.js';
import { missed } from './heavyblow.js';

const COLORS = { H: '#C99A5E', h: '#9C7240', j: '#E2BC86', d: '#3E2A18', m: '#5E3E22', k: '#2A1C10', b: '#7A5530', B: '#94683C',
  o: '#3A2A1E', O: '#6E5A46', r: '#C8322E', g: '#E2A33A', G: '#F2C76A', S: '#F0C49A', T: '#C9B8A0', t: '#8E7A60', w: '#E8E2D6', l: '#7A4E22' };
const DUST = ['#E9E2D8', '#D8CFC2', '#C4B9AA'];
const sprite = (rows, ax, ay) => ({ w: rows[0].length, ax, ay, px: rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, COLORS[ch]]]))) });
// The horse, facing right, the middle of its platform's bottom at (9, 19); its wheels turn.
const BODY = [
  '...........mmh....',
  '..........mhHHh...',
  '.........mhHkHHh..',
  '.........mHHHHHHj.',
  '........mhHHh.hh..',
  '.......mhHHh......',
  '.......mhHHh......',
  '......mhHHHj......',
  '.hhhhhhHHHHHhhhh..',
  'hHjjjjjjjjjjjjjHh.',
  'hHHhHHHhHHHHhHHHh.',
  'hHHhHHHhHHHHhHHHh.',
];
const BELLY = { shut: ['hHHHHHHHHHHHHHHHh.', '.hhhhhhhhhhhhhhh..'], open: ['hHHHddddddHHHHHHh.', '.hhhddddddhhhhhh..'] };
const LEGS = ['..hH.hH....hH.hH..', '..hH.hH....hH.hH..', '..hH.hH....hH.hH..', 'bBBBBBBBBBBBBBBBBb'];
const WHEELS = ['.oOo.oOo..oOo.oOo.', '.OoO.OoO..OoO.OoO.'];
const HORSE = Object.fromEntries(['shut', 'open'].flatMap(belly => WHEELS.map((w, i) => [`${belly}${i}`, sprite([...BODY, ...BELLY[belly], ...LEGS, w], 9, 19)])));
const HATCH = [-2, -6];                      // the hatch's middle, from the horse's (x, y), facing right (its pixels)
// A little soldier, facing right, its feet's middle at (2, 7).
const SOLDIER = {
  stand: sprite(['..rr..', '.rgGg.', '..SSg.', 't.TTww', 't.TTww', 't.TT..', 't.l.l.'], 2.5, 7),
  step: sprite(['..rr..', '.rgGg.', '..SSg.', 't.TTww', 't.TTww', 't.TT..', 'tl...l'], 2.5, 7),
  jab: sprite(['..rr....', '.rgGg...', '..SSg...', '..TTwwtt', 'ttTTww..', '..TT....', '.l..l...'], 2.5, 7),
  cheer: sprite(['.....t', '..rr.t', '.rgGgt', '..SSgt', '..TTww', '..TTww', '..TT..', '..l.l.'], 2.5, 8),
};

// Draws a sprite facing dir with its anchor at (x, y), at pixel size s.
function put(sp, x, y, dir, s, now) {
  const px = dir < 0 ? sp.px.map(([c, r, t]) => [2 * sp.ax - 1 - c, r, t]) : sp.px;
  blit(px, x - sp.ax * s, y - sp.ay * s, s, now, null);
}

export default {
  label: 'Trojan horse',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, a0 = carryAngle(me), duel = !!mite.foe;
    const ground = () => groundOf(mite), behind = () => farSide(mite, dir);
    setShape(me, 'side', 'side', dir);
    await wait(duel ? 80 : 180, g);
    // The horse comes from beyond the pest (facing her), and stops just behind it.
    const stop = () => onSurfaceOf(mite, behind() + dir * 13 * s, 9 * s), start = onSurfaceOf(mite, behind() + dir * 60 * s, 9 * s);
    const horse = { kind: 'trojan', owner: me, alpha: 1, x: start, y: ground(), dir: -dir, open: false, roll: 0 };
    // (Whoever hops back bumps into it, and back it rolls; and the men stay behind that one.)
    const o = mite.foe, past = () => (missed(mite, o) && o.bbox ? dir * Math.max(dir * behind(), dir * (dir > 0 ? o.bbox.r : o.bbox.l) + 2 * s) : behind());
    const bumped = () => {
      const x = onSurfaceOf(mite, past() + dir * 10 * s, 9 * s);
      if (horse.alpha === 1 && missed(mite, o) && dir * (x - horse.x) > 0) { horse.roll += Math.abs(x - horse.x); horse.x = x; }
    };
    horse.draw = now => { bumped(); put(HORSE[`${horse.open ? 'open' : 'shut'}${Math.floor(horse.roll / (2 * s)) % 2}`], horse.x, horse.y, horse.dir, s, now); };
    const men = [];
    const army = { kind: 'achaeans', owner: me, alpha: 1, drawFront: now => men.forEach(m => m.alpha > 0 && put(SOLDIER[m.look], m.x, m.y, m.dir, s, now)) };
    const roll = async (to, ms, ease) => {
      const x0 = horse.x;
      await animate(ms, g, t => {
        const x = lerp(x0, to(), ease(t));
        horse.roll += Math.abs(x - horse.x); horse.x = x; horse.y = ground();
        if (Math.random() < 0.3) fx.emit({ kind: 'square', x: horse.x + Math.sign(x0 - to()) * rand(4, 9) * s, y: horse.y - rand(0, 1) * s, vx: rand(-3, 3) * s, vy: -rand(2, 5) * s,
          life: rand(300, 500), size: rand(0.5, 0.9), color: pick(DUST), shrink: true, fade: 0.8 });
      });
    };
    try {
      // Her sign: the spear raised high, a glint at its tip.
      p.grip = weaponOf(me); p.eyes = dir > 0 ? 'right' : 'left';
      await animate(duel ? 180 : 280, g, t => holdAt(me, lerp(0, 2.7, easeOut(t)), lerp(a0, 0.25, easeOut(t))));
      const tip = along(me, fist(me), gripAngle(me), reachOf(itemPx(me, weaponOf(me))));
      sparkle(me, tip.x, tip.y, 6, 3);
      props.add(horse); props.add(army);
      // Up it rumbles, and stops behind the pest.
      await roll(stop, duel ? 720 : 1300, easeOut);
      const lowers = animate(240, g, t => holdAt(me, lerp(2.7, 0, easeInOut(t)), lerp(0.25, a0, easeInOut(t)))).then(() => Object.assign(p, { grip: null, wrist: 0, armR: 'side' }));
      lowers.catch(() => {});
      if (!duel) { await lowers; await wait(280, g); }
      // The hatch drops open, and out they jump.
      fx.emit({ kind: 'sprite', art: BANG, x: mite.x, y: ground() - 9 * s, vy: -3 * s, life: 650, scale: Math.max(1, Math.round(s * 0.8)) });
      horse.open = true;
      const hatch = () => ({ x: horse.x + horse.dir * HATCH[0] * s, y: horse.y + HATCH[1] * s });
      for (let i = 0; i < 3; i++) {
        const m = { x: hatch().x, y: hatch().y, dir: -dir, look: 'stand', alpha: 1, slot: [4, 9, 14][i] };
        men.push(m);
        const from = { ...m }, land = () => onSurfaceOf(mite, horse.x - dir * (2 + 3 * i) * s, 2 * s);
        const fall = animate(duel ? 200 : 300, g, t => { m.x = lerp(from.x, land(), t); m.y = lerp(from.y, ground(), t * t); });
        fall.then(() => fx.burst(m.x, ground(), s, DUST, 3, 4, 10, 220)).catch(() => {});
        await wait(duel ? 90 : 170, g);
      }
      await wait(duel ? 130 : 260, g);
      // At it from behind, and their spears jab in turn.
      const spot = m => onSurfaceOf(mite, past() + dir * m.slot * s * 0.75, 2 * s);
      const xs = men.map(m => m.x);
      await animate(duel ? 160 : 380, g, t => men.forEach((m, i) => { m.x = lerp(xs[i], spot(m), easeOut(t)); m.y = ground(); m.look = Math.floor(t * 8) % 2 ? 'step' : 'stand'; }));
      for (const [i, m] of men.entries()) {
        m.look = 'jab';
        const at = { x: m.x - dir * 4 * s, y: ground() - 3.5 * s };
        fx.burst(at.x, at.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 6, 7, 30, 260);
        mite.hit = 1;
        if (i === men.length - 1) killMite(mite);
        await wait(duel ? 120 : 170, g);
        m.look = 'stand'; mite.hit = 0;
        await wait(duel ? 20 : 90, g);
      }
      if (mite.alive) killMite(mite);
      // Spears up in triumph, a hop, and back into the horse.
      for (const m of men) m.look = 'cheer';
      await animate(duel ? 150 : 320, g, t => men.forEach((m, i) => { m.y = ground() - Math.max(0, Math.sin(Math.PI * (t * 2 - i * 0.25))) * 2 * s; }));
      for (const m of men) m.dir = dir;
      const back = men.map(m => ({ x: m.x }));
      await animate(duel ? 160 : 420, g, t => men.forEach((m, i) => { m.x = lerp(back[i].x, hatch().x, easeInOut(t)); m.y = ground(); m.look = Math.floor(t * 8) % 2 ? 'step' : 'stand'; }));
      for (const m of men) {
        const from = { x: m.x, y: m.y };
        await animate(duel ? 50 : 160, g, t => { m.y = lerp(from.y, hatch().y, t) - Math.sin(Math.PI * t) * 3 * s; m.alpha = t < 0.85 ? 1 : 0; });
        m.alpha = 0;
      }
      horse.open = false;
      if (!duel) await wait(240, g);
      // And away it rolls.
      const away = onSurfaceOf(mite, horse.x + dir * (duel ? 26 : 50) * s, 9 * s), leaves = duel ? 340 : 1100;
      const going = roll(() => away, leaves, t => t * t);
      going.catch(() => {});                                    // (cut short, it stops with the rest)
      await animate(leaves, g, t => { horse.alpha = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1; });
      await going;
    } finally {
      props.delete(horse); props.delete(army);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(duel ? 60 : 180, g);
  },
};
