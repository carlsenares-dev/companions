// The bee's honey jar: a glass jar with as much honey in it as she has put there. She fills it
// (honeyfill.js), and the raccoon tries to sneak off with it (honeyheist.js). Not an ability itself.

import { rand, pick } from '../core.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';

export const HONEY = { H: '#FFE58A', Y: '#F5BC2F', y: '#D9921A' };
const GLASS = { G: '#A9C6D2', g: '#E3EFF3' };
const JAR = ['.GGGGGGG.', '..GYYyG..', '.GHYYYyG.', 'GHYYYYYyG', 'GHYYYYYyG', 'GHYYYYYyG', 'GYYYYYyyG', '.GGGGGGG.'];
export const JAR_W = 9, JAR_H = JAR.length;           // its size, (0, 0) at the middle of its bottom
const ROWS = JAR_H - 2;                               // rows of it that hold honey
// The jar with honey up to each row, none to full.
const filled = glass => Array.from({ length: ROWS + 1 }, (_, n) =>
  sprite(JAR.map((row, r) => (r > ROWS - n ? row : row.replace(/[HYy]/g, 'g'))).join('\n'), { ...glass, ...HONEY }, 0, -JAR_H));
const FILLED = filled(GLASS), SHADED = filled({ ...GLASS, G: '#587889' });

// The jar as a prop, the middle of its bottom where `at()` says, in front of everyone unless
// `behind`: level (0..1) is how full it is. It's its owner's, so it goes when the owner's action is
// interrupted.
export function jarProp(me, at, { behind = false, level = 1, shaded = false } = {}) {
  const jar = { kind: 'honeyjar', owner: me, level, alpha: 1 };
  const paint = now => { const q = at(); blit((shaded ? SHADED : FILLED)[Math.round(jar.level * ROWS)], Math.round(q.x) - (shaded ? 4 * me.s : Math.round(JAR_W * me.s / 2)), q.y, me.s, now, null); };
  if (behind) jar.draw = paint; else jar.drawFront = paint;
  props.add(jar);
  return jar;
}

// Drops of honey falling from q.
export function drips(q, s, n = 2) {
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: q.x + rand(-1, 1) * s, y: q.y, vx: rand(-2, 2) * s, vy: rand(0, 3) * s, g: 70 * s,
      life: rand(380, 560), size: rand(0.45, 0.7), color: pick([HONEY.Y, HONEY.y]), fade: 1 });
  }
}
