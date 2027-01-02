// Riding her swan, as Aphrodite rides one through the air on the old Greek cups (the white-ground
// cup of the Pistoxenos Painter). She looks up and calls, and a great white swan comes gliding down
// out of the sky and settles beside her, wings folding. She steps up and sits on its back, side-
// saddle, and with slow, wide wingbeats it lifts off and carries her up in a long arc through the
// air, a feather drifting down now and then, gliding the last stretch down to the spot. There it
// settles, she slips off, and the swan bows its long neck to her and flies off up into the sky.
//
// The swan rides the curve of Ares's chariot (chariot.js: ride, roughLength), pitching with the
// climb and the glide.

import { env, clamp, lerp, rand, pick, wait, animate, easeOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { hopTo } from '../travel.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { ride, roughLength } from './chariot.js';

const COLORS = { W: '#FFFFFF', w: '#E3E6EE', v: '#C2C8D6', k: '#1E1E24', o: '#F08A2C', O: '#C9601A' };
const FAR = { W: '#DCE1EA', w: '#C2C8D6', v: '#A3ABBE' };
export const FEATHERS = ['#FFFFFF', '#E3E6EE', '#F4F1EA'];
// The swan, facing right: its body, neck and head (and the same bowing its head), the point on its
// back where its rider sits at [11, 6]. Its near wing joins at the shoulder [15, 6], raised, spread
// or lowered, with the far one a little behind; resting, it's folded on its back.
const SEAT = [11, 6], SHOULDER = [15, 6];
const NECK = [
  '........................WWW...',
  '.......................WWWWkoo',
  '.......................WWW...O',
  '......................WWW.....',
  '.....................WWW......',
  '....................WWW.......',
];
const TRUNK = [
  '........wwWWWWWWWWWWWWw.......',
  'wwW..wWWWWWWWWWWWWWWWWw.......',
  '.wWWWWWWWWWWWWWWWWWWWWw.......',
  '..wwWWWWWWWWWWWWWWWWWw........',
  '....wwvWWWWWWWWWWWWwv.........',
  '.......vvvvwwwwwwvv...........',
];
const BOWED = [
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '........wwWWWWWWWWWWWWWW......',
  'wwW..wWWWWWWWWWWWWWWWWWWW.....',
  '.wWWWWWWWWWWWWWWWWWWWWw.WW....',
  '..wwWWWWWWWWWWWWWWWWWw...WWW..',
  '....wwvWWWWWWWWWWWWwv....WWWkoo',
  '.......vvvvwwwwwwvv.......WW..O',
];
const BODY = [...NECK, ...TRUNK];
const FOLDED = ['...wwwwwwwwwww', '..wWWWWWWWWWWWw', '.wvwwvwwvwwvw..'];
const WINGS = {
  up: [['W..............', 'wW.............', '.wWW...........', '..wWWW.........', '...wWWWW.......', '....wvWWWW.....', '.....wvWWWWW...', '......wvWWWWW..', '.......wvWWWWWW'], [14, 8]],
  mid: [['WWWW............', 'wWWWWWWW........', '.wvwWWWWWWWWW...', '..wwvvwWWWWWWWWW', '.....wwwvvWWWW..'], [15, 3]],
  down: [['.......wvWWWWWW', '......wvWWWWW..', '.....wvWWWW....', '....wvWWW......', '...wvWW........', '..wWW..........', '.wW............', 'W..............'], [14, 0]],
};
const FLAPS = ['up', 'mid', 'down', 'mid'];
const cells = (rows, [c0, r0], colors) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - c0, r - r0, colors[ch] || COLORS[ch]]])));
// Its pixels for a look, around its seat: the far wing, the body, the near wing.
const LOOKS = {};
for (const [k, [rows, at]] of Object.entries(WINGS)) {
  const near = [at[0] - SHOULDER[0] + SEAT[0], at[1] - SHOULDER[1] + SEAT[1]];
  LOOKS[k] = [...cells(rows, [near[0] - 2, near[1] + 1], FAR), ...cells(BODY, SEAT, {}), ...cells(rows, near, {})];
}
const FOLD_AT = [6, 0];                 // (its first row on its back, from 6 pixels behind the seat)
LOOKS.rest = [...cells(BODY, SEAT, {}), ...cells(FOLDED, FOLD_AT, {})];
LOOKS.bow = [...cells(BOWED, SEAT, {}), ...cells(FOLDED, FOLD_AT, {})];

// The swan as a prop, drawn behind the companions: its seat at (x, y), facing dir, pitched, in a
// look; flapping (beat: ms a wingbeat) unless it rests.
export function swanProp(me, x, y, dir) {
  const o = { kind: 'swan', owner: me, x, y, dir, pitch: 0, look: 'rest', flap: false, beat: 120, alpha: 1 };
  o.draw = now => {
    const look = o.flap ? FLAPS[Math.floor(now / o.beat) % FLAPS.length] : o.look, s = me.s;
    const px = o.dir < 0 ? LOOKS[look].map(([c, r, t]) => [-c, r, t]) : LOOKS[look];
    drawTurned(px, o.x, o.y + s / 2, s, o.pitch, null, now);
  };
  props.add(o);
  return o;
}

// A feather drifting down from it.
const feather = (o, s) => fx.emit({ kind: 'square', x: o.x + rand(-6, 2) * o.dir * s, y: o.y + rand(-1, 3) * s, vx: rand(-3, 3) * s, vy: rand(-2, 2) * s, g: 6 * s,
  life: rand(1000, 1500), size: 0.6, color: pick(FEATHERS), wobble: true, fade: 1 });

const SPEED = 50;  // its pixels per second through the air, about

export default {
  label: 'Swan ride',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, W = env.W, dir = Math.sign(end.x - me.x) || (me.x > W / 2 ? -1 : 1);
    const quick = !!g.duel, k = quick ? 0.5 : 1;          // in a fight, in a hurry
    // She looks up and calls; down it glides out of the sky and settles beside her.
    Object.assign(p, { eyes: 'up', armR: 'up' });
    await wait(360 * k, g);
    const sky = { x: clamp(me.x - dir * 70 * s, 20 * s, W - 20 * s), y: Math.max(-30 * s, me.y - 80 * s) };
    const beside = () => ({ x: me.x + dir * 9 * s, y: me.y - 5 * s });
    let swan = swanProp(me, sky.x, sky.y, dir);
    try {
      swan.flap = true; swan.beat = 140;
      await ride(g, swan, () => [sky, { x: sky.x + dir * 10 * s, y: beside().y - 30 * s }, { x: beside().x - dir * 30 * s, y: beside().y - 4 * s }, beside()], 1500 * k,
        { ease: easeOut, fn: t => { swan.alpha = Math.min(1, t * 3); if (t > 0.7) { swan.flap = false; swan.look = 'mid'; } } });
      await animate(200, g, t => { swan.pitch = lerp(swan.pitch, 0, t); });
      swan.look = 'rest';
      for (let k = 0; k < 3; k++) feather(swan, s);
      Object.assign(p, { armR: 'side', eyes: dir > 0 ? 'right' : 'left' });
      await wait(250 * k, g);
      // She steps up and sits on its back, side-saddle.
      setShape(me, 'side', 'side', dir);
      await hopTo(() => ({ x: swan.x, y: swan.y }), g);
      setShape(me, 'side', 'side', dir);
      me.moving = true;
      Object.assign(p, { sit: true, eyes: dir > 0 ? 'right' : 'left', armR: 'side' });
      await wait(260 * k, g);
      // Up it lifts with slow, wide wingbeats, in a long arc, and glides the last stretch down.
      const goal = () => { end = spotPoint(me, spot) || end; return { x: end.x - dir * 9 * s, y: end.y - 5 * s }; };
      const from = { x: swan.x, y: swan.y }, b0 = goal();
      const peak = Math.max(26 * s, Math.min(from.y, b0.y) - clamp(Math.abs(b0.x - from.x) * 0.3 + 14 * s, 24 * s, 60 * s));
      const arc = () => { const b = goal(); return [from, { x: lerp(from.x, b.x, 0.25), y: peak }, { x: lerp(from.x, b.x, 0.7), y: peak }, b]; };
      const ms = clamp(roughLength(arc()) / (SPEED * s), 1.8, 4) * 1000 * (quick ? 0.6 : 1);
      swan.flap = true; swan.beat = 130;
      await ride(g, swan, arc, ms, { rider: me, fn: t => {
        if (t > 0.6) { swan.flap = false; swan.look = 'mid'; }
        if (Math.random() < 0.02) feather(swan, s);
      } });
      await animate(220, g, t => { swan.pitch = lerp(swan.pitch, 0, t); me.rot = swan.pitch; });
      me.rot = 0;
      swan.look = 'rest';
      // It settles; she slips off onto the spot.
      p.sit = false;
      await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
      setShape(me, 'side', 'side', -dir);
      // It bows its long neck to her, and flies off up into the sky while she waves (in a fight,
      // it's off at once and she's straight back to it).
      if (!quick) {
        swan.look = 'bow';
        await wait(500, g);
        swan.look = 'rest';
        await wait(150, g);
      }
      const gone = swan, off = { x: gone.x, y: gone.y };
      gone.flap = true; gone.beat = 120;
      swan = null;
      const away = ride(g, gone, () => [off, { x: off.x + dir * 20 * s, y: off.y - 6 * s }, { x: off.x + dir * 44 * s, y: off.y - 30 * s }, { x: off.x + dir * 64 * s, y: off.y - 64 * s }], 1500,
        { ease: t => t * t, fn: t => { gone.alpha = 1 - Math.max(0, (t - 0.6) / 0.4); if (!quick) p.armR = t < 0.7 && Math.sin(t * Math.PI * 8) < 0 ? 'reach' : 'up'; } })
        .finally(() => props.delete(gone));
      if (quick) away.catch(() => {});
      else await away;
      setShape(me, 'normal', 'front');
      Object.assign(p, { armR: 'side', eyes: 'center' });
      await wait(150, g);
    } finally {
      if (swan) props.delete(swan);
      Object.assign(p, { sit: false });
      me.rot = 0;
    }
  },
};
