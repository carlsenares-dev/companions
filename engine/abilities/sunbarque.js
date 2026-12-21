// Sailing the barque of the sun (Bastet): Ra crosses the sky every day in his golden boat, and his
// daughter Bastet sails it too. She looks up, a glint high in the sky, and down out of it glides the
// solar barque, a golden papyrus boat with curled ends and a little lapis shrine with the sun disk
// blazing on it. She hops aboard and sits up in it like her statue, and it sails off in a long high
// arc through the sky, a wake of golden sparks behind it, rocking gently, and glides down to the
// spot. She steps off, and it sails up into the sky and is gone in a glint.
//
// The barque rides the curve of Ares's chariot (chariot.js: ride, roughLength), pitching with the
// climb and the glide. Its gold is her outfit's (sunlight.js).

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, wait, animate, easeOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { hopTo } from '../travel.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { ride, roughLength } from './chariot.js';
import { glint } from './moonlight.js';
import { strike, onFeet } from './catposes.js';
import { sunOf, rays } from './sunlight.js';

// The barque, facing right: a golden hull (G, g) with a band of lapis and turquoise (B, T), its
// ends curling up, a lapis shrine with the sun disk (R, Y, W) on it. She sits at SEAT, on the deck.
const ART = [
  '.......YRRY...................',
  '......YRWYRY..................',
  '......RYYYYR..................',
  '......RRYYRR..................',
  '.gG....RRRR................Gg.',
  'g..G....gg................G..g',
  '...Gg..BBBB.............gG....',
  '....GgGBTTBGGGGGGGGGGGGgG.....',
  '.....gGGGGGGGGGGGGGGGGGg......',
  '......BTBTBTBTBTBTBTBTB.......',
  '.......gGGGGGGGGGGGGGg........',
  '.........ggggggggggg..........',
];
const SEAT = [16, 7], DISK = [8.5, 2], STERN = [6, 9];
const LAPIS = ['#2B5FC4', '#3CC8B4'];
function barquePx(sun) {
  const color = { W: sun[0], Y: sun[1], G: sun[2], g: sun[3], R: sun[4], B: LAPIS[0], T: LAPIS[1] };
  return ART.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - SEAT[0], r - SEAT[1], color[ch]]])));
}

// The barque as a prop, behind everyone: her seat at (x, y), facing dir, pitched; it rocks gently on
// the air and the sun on it shines.
function barqueProp(me, x, y, dir) {
  const sun = sunOf(me), px = barquePx(sun), mirrored = px.map(([c, r, t]) => [-c, r, t]);
  const o = { kind: 'barque', owner: me, x, y, dir, pitch: 0, alpha: 0 };
  // Where a point of it ([col, row] of its drawing) is on screen now.
  o.at = ([c, r]) => {
    const X = o.dir * (c - SEAT[0]) * me.s, Y = (r - SEAT[1] + 0.5) * me.s, cos = Math.cos(o.pitch), sin = Math.sin(o.pitch);
    return { x: o.x + X * cos - Y * sin, y: o.y + X * sin + Y * cos };
  };
  o.draw = now => {
    const q = o.at(DISK);
    rays(me, q.x, q.y, 2.5, 0.6 + 0.4 * Math.sin(now / 300), sun, now);
    drawTurned(o.dir < 0 ? mirrored : px, o.x, o.y + me.s / 2, me.s, o.pitch, null, now);
  };
  props.add(o);
  return o;
}

// Its wake: golden sparks off its stern.
function wake(o, me) {
  const q = o.at(STERN), sun = sunOf(me), s = me.s;
  fx.emit({ kind: 'square', x: q.x + rand(-1, 1) * s, y: q.y + rand(-1, 1) * s, vx: -o.dir * rand(4, 10) * s, vy: rand(-1, 3) * s,
    life: rand(380, 640), size: rand(0.4, 0.75), color: pick(sun.slice(0, 3)), shrink: true, fade: 0.9 });
}

const SPEED = 52;  // her pixels per second through the sky, about

export default {
  label: 'Sails the barque of the sun',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, W = env.W, dir = Math.sign(end.x - me.x) || (me.x > W / 2 ? -1 : 1);
    const quick = !!g.duel, k = quick ? 0.5 : 1;          // in a fight, in a hurry
    // She looks up: a glint high in the sky, and down out of it glides the barque of the sun.
    p.eyes = 'up';
    await wait(380 * k, g);
    // (It comes down from high above the place beside her, so it never sails through her.)
    const beside = () => ({ x: me.x + dir * 18 * s, y: me.y - 2 * s });
    const sky = { x: clamp(beside().x + dir * 20 * s, 20 * s, W - 20 * s), y: Math.max(-30 * s, me.y - 80 * s) };
    glint(me, sky.x, Math.max(6 * s, sky.y + 20 * s), { color: '#FFFFFF', arm: 3, life: 700 });
    let boat = barqueProp(me, sky.x, sky.y, dir);
    const bob = () => Math.sin(clockNow() / 420) * 0.6 * s;
    try {
      await ride(g, boat, () => [sky, { x: sky.x - dir * 8 * s, y: lerp(sky.y, beside().y, 0.5) }, { x: beside().x + dir * 6 * s, y: beside().y - 10 * s }, beside()], 1600 * k,
        { ease: easeOut, fn: t => { boat.alpha = Math.min(1, t * 3); if (Math.random() < 0.5) wake(boat, me); } });
      await animate(220, g, t => { boat.pitch = lerp(boat.pitch, 0, t); });
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(200 * k, g);
      // She hops aboard and sits up in it like her statue.
      onFeet(me, dir);
      await hopTo(() => ({ x: boat.x, y: boat.y }), g);
      strike(me, 'sit', dir);
      me.moving = true;
      p.eyes = 'center';
      await wait(300 * k, g);
      // Off it sails in a long high arc through the sky, rocking gently, a wake of gold behind it.
      const goal = () => { end = spotPoint(me, spot) || end; return { x: end.x - dir * 12 * s, y: end.y - 2 * s }; };
      const from = { x: boat.x, y: boat.y }, b0 = goal();
      const peak = Math.max(26 * s, Math.min(from.y, b0.y) - clamp(Math.abs(b0.x - from.x) * 0.3 + 14 * s, 24 * s, 60 * s));
      const arc = () => { const b = goal(); return [from, { x: lerp(from.x, b.x, 0.25), y: peak }, { x: lerp(from.x, b.x, 0.75), y: peak }, b]; };
      const ms = clamp(roughLength(arc()) / (SPEED * s), 1.8, 4.2) * 1000 * (quick ? 0.6 : 1);
      await ride(g, boat, arc, ms, { rider: me, fn: () => {
        const b = bob();
        boat.y += b; me.y += b;
        if (Math.random() < 0.6) wake(boat, me);
      } });
      await animate(220, g, t => { boat.pitch = lerp(boat.pitch, 0, t); me.rot = boat.pitch; });
      me.rot = 0;
      // She steps off onto the spot...
      onFeet(me, dir);
      await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
      setShape(me, 'side', 'side', -dir);
      // ...and it sails up into the sky and is gone in a glint.
      const gone = boat, off = { x: gone.x, y: gone.y };
      boat = null;
      const away = ride(g, gone, () => [off, { x: off.x + dir * 20 * s, y: off.y - 6 * s }, { x: off.x + dir * 44 * s, y: off.y - 30 * s }, { x: off.x + dir * 64 * s, y: off.y - 64 * s }], 1500,
        { ease: t => t * t, fn: t => { gone.alpha = 1 - Math.max(0, (t - 0.6) / 0.4); if (Math.random() < 0.5) wake(gone, me); } })
        .then(() => glint(me, gone.x, gone.y, { color: '#FFFFFF', arm: 3, life: 600 }))
        .finally(() => props.delete(gone));
      if (quick) away.catch(() => {});
      else await away;
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
      await wait(150, g);
    } finally {
      if (boat) props.delete(boat);
      Object.assign(p, { variant: null, legs: 'stand' });
      me.rot = 0;
    }
  },
};
