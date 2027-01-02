// Saving itself with a splash (the player skins): dropped, or when the window under it goes, it
// lands in its paddling pool, just blown up in time (playerplunge.js). When it means to go down, it
// builds its way out over the place first, and hops off (playerbridge.js).

import { spotPoint } from '../companion.js';
import { upInstead } from '../travel.js';
import { DROP, cross, quietTrip } from './playerbridge.js';
import { plunge, duckOff } from './playerplunge.js';

const NEAR = 22;                 // of its pixels to the side at most for a hop into the little pool

export default {
  label: 'Pool landing',
  size: 'medium',
  down: true,
  needs: { down: DROP + 2 },
  smallTrip: (me, dx, dy) => dy >= 4 * me.s && Math.abs(dx) <= NEAR * me.s,
  async travel(spot, g, from) {
    const me = g.me;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    const near = Math.abs(end.x - me.x) <= NEAR * me.s, calm = quietTrip(me);
    if (from && calm && near) {
      await plunge(g, () => (end = spotPoint(me, spot) || end), { calm: true, little: true });
      return;
    }
    if (from) return cross(spot, g, from, { calm });
    const duck = await plunge(g, () => (end = spotPoint(me, spot) || end));
    return duckOff(g, duck);
  },
};
