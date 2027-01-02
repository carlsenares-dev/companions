// A jack-o'-lantern's candle (not an ability itself): the light in its carved face. The light is
// letters of its drawing: Y its hot middle, y the rest, E the tops of its eyes, and Z x z, the light
// a little brighter or lower, which its design's own "flicker" shows now and then (rig.js). Its
// moves turn the light down, out and up again (light), puff smoke out of its top where the candle
// burns (smoke), and light a soft glow round it when it flares up (flare). The light's colors
// follow its skin.

import { clockNow } from '../clock.js';
import { animate, hash, rand, pick } from '../core.js';
import { blendHex } from '../color.js';
import { props } from '../stage.js';
import { evilLook } from '../skins.js';
import * as fx from '../particles.js';
import { glowProp } from './headglow.js';
import { bodyPoint } from './snooze.js';

// How bright it burns: its letters drawn as others (pose.swap). r is an ember's red glow, k the
// carved face dark.
const LEVELS = {
  full: null,
  steady: { y: 'Y', E: 'Y', Z: 'Y', x: 'Y', z: 'Y' },
  bright: { Z: 'Y', y: 'Y', E: 'Y', x: 'Y', z: 'y' },                // flaring up: white-hot all through
  low: { Y: 'y', Z: 'y', y: 'z', E: 'z', x: 'z' },                   // burning low
  ember: { Y: 'z', Z: 'z', y: 'r', E: 'r', x: 'r', z: 'r' },         // nearly out: a red glow
  out: { Y: 'k', Z: 'k', y: 'k', E: 'k', x: 'k', z: 'k' },           // out: its carved face dark
};
const SMOKE = ['#C9C3BC', '#A8A19A', '#E2DDD7'];

// Its light while one of its moves holds it: { level }, a level's name, or a function giving one
// as it's drawn (a sputter). It's a prop of its own, so it goes with the move: a move that's cut
// short leaves its candle burning as always. done() hands the light back.
export function light(me, level = 'full') {
  const hold = { kind: 'candle', redraw: () => me.sleeping && hold.level === 'out' && 'calm', owner: me, level };
  props.add(hold);
  const swap = () => {
    if (!props.has(hold)) return null;
    return LEVELS[typeof hold.level === 'function' ? hold.level() : hold.level] || null;
  };
  me.pose.swap = swap;
  hold.done = () => { props.delete(hold); if (me.pose.swap === swap) me.pose.swap = null; };
  return hold;
}

// A steady flame dimmed toward the carved face's unlit color.
export function candleDim(amount, { steady = false } = {}) {
  return { make(under, design) {
    const shown = under.design || design;
    const look = Object.assign(Object.create(under), { moves: true, color(tag, c, r, now, ink) {
      if (steady && ink && ink !== '.') return under.color(tag, c, r, now, ink);
      const letter = steady && tag[0] === '@' && LEVELS.steady[tag.slice(1)];
      const flame = letter ? '@' + letter : tag;
      const color = under.color(flame, c, r, now, ink);
      return flame === '@Y' ? blendHex(color, under.color('@k', c, r, now), typeof amount === 'function' ? amount() : amount) + color.slice(7) : color;
    } });
    if (steady) look.design = { ...shown, body: { ...shown.body, flicker: null } };
    return look;
  } };
}

// A sputter between two levels: `a` about `share` of the time, `b` the rest, changing every `every` ms.
export const sputter = (a, b, share = 0.5, every = 70) => () => (hash(Math.floor(clockNow() / every), 41, 3) < share ? a : b);

// Its light's colors now, in its skin (and red when it's evil): [hot middle, the rest].
export function lightColors(me) {
  const look = me.evil ? evilLook(me.design, me.look) : me.look, now = clockNow();
  return [look.color('@Y', 0, 0, now), look.color('@y', 0, 0, now)];
}

// Where its face is (the middle of its mouth) and where its candle's smoke comes out (by its stem),
// on screen, front or side and turned with it.
const pointIn = (me, key) => bodyPoint(me, (me.view === 'side' && me.design.body.side?.[key]) || me.design.body[key] || [7, 7]);
export const faceOf = me => pointIn(me, 'mouth');
export const wickOf = me => pointIn(me, 'wick');

// A puff of smoke from its top, curling up as it rises.
export function smoke(me, strength = 1) {
  const s = me.s, q = wickOf(me);
  fx.emit({ kind: 'square', x: q.x + rand(-1, 1) * s, y: q.y - s, vx: rand(-1.5, 1.5) * s, vy: -rand(7, 11) * s * strength,
    life: rand(800, 1200), size: rand(0.5, 0.85), color: pick(SMOKE), fade: 0.75, wobble: true });
}

// It flares up: a warm glow round it that swells to `power` and fades again over ms, and sparks
// flying up out of its top.
export async function flare(g, ms = 900, power = 1) {
  const me = g.me, s = me.s, [hot, warm] = lightColors(me);
  const glow = glowProp(me, { power: 0, r: 9, pulse: 0.08, at: () => faceOf(me), colors: [hot, warm] });
  for (let k = 0; k < 7; k++) {
    const q = wickOf(me);
    fx.emit({ kind: 'square', x: q.x + rand(-3, 3) * s, y: q.y, vx: rand(-6, 6) * s, vy: -rand(12, 24) * s, g: 18 * s,
      life: rand(380, 620), size: rand(0.35, 0.6), color: k % 2 ? hot : warm, shrink: true, fade: 1 });
  }
  try {
    await animate(ms, g, t => { glow.power = power * (t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75); });
  } finally { props.delete(glow); }
}
