// Hermes's sandal wings. The sandals themselves are rigid block legs in his design. In flight
// their little feathers open behind his ankles and beat at one joint, never bending his legs.
import { clockNow } from '../clock.js';
import { props } from '../stage.js';
import { env } from '../core.js';
import { standHere, chooseSpot } from '../acts.js';
import { travelTo } from '../travel.js';
import { drawTurned } from './weapons.js';
import { speck } from './twinkle.js';
import { roomBeside } from './roombeside.js';

const WING = [[0, 0, '@w'], [-1, -1, '@W'], [-2, -1, '@w'], [-2, -2, '@W'], [-3, -2, '@w'], [-3, -3, '@W'], [-4, -3, '@W']];

export function sandalWings(me, stepping = false) {
  const feathers = stepping ? [...WING.map(([x, y]) => [x, y + 1, '@v']), ...WING] : WING;
  const wing = { kind: 'sandalWings', owner: me, alpha: 1, drawFront(now) {
    if (me.alpha < 0.1) return;
    const s = me.s, beat = Math.sin(now / 65), side = me.view === 'side';
    // In profile the wings are on the back of the sandals; facing front they open outward.
    for (const dir of side ? [me.face] : [-1, 1]) {
      const x = me.x + (side ? -me.face : dir * 3) * s;
      const y = me.y - me.jump + me.bob - 1.7 * s;
      const facing = stepping && !side ? -dir : dir;
      const px = facing < 0 ? feathers.map(([c, r, k]) => [-c, r, k]) : feathers;
      drawTurned(px, x, y, s, facing * (0.15 + beat * 0.55), me.look, now);
    }
  } };
  props.add(wing);
  return wing;
}

// A restrained pastel-and-gold glint from the sandals, at most once per 65 ms.
export function sandalTrail(me) {
  if (clockNow() < (me.sandalSparkAt || 0)) return;
  me.sandalSparkAt = clockNow() + 65;
  speck(me, me.x - me.face * 4 * me.s, me.y - me.jump - me.s, { vx: -me.face * 7, vy: 1, star: 0.06 });
}

// A requested demonstration finds room for its little scene, including when it starts on text.
// Autonomous idles stay where they are and leave it for another time if there is no room.
export async function roomFor(g, width, gap = 3) {
  const me = g.me;
  let room = roomBeside(me, width, { gap });
  for (let i = 0; !room && !me.idle && i < 3; i++) {
    const spot = chooseSpot(me, { filter: l => {
      const q = l.geom();
      return ['edge', 'floor'].includes(l.kind) && q && !q.at && q.x2 - q.x1 > (me.shapes.normal.bw + width + gap * 2 + 8) * env.S;
    } });
    if (!spot) break;
    // (Skimming on his sandals is Hermes's way; anyone else borrowing this goes its own way.)
    await travelTo({ ...spot, rest: 'stand' }, g, me.design.moves?.travel?.includes('talaria') ? 'talaria' : undefined);
    standHere(me);
    room = roomBeside(me, width, { gap });
  }
  return room;
}
