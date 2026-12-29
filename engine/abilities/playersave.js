// Saving itself with a splash (the player skins): dropped, or when the window under it goes, it
// lands in its paddling pool, just blown up in time (playerplunge.js). When it means to go down, it
// builds its way out over the place first, and hops off (playerbridge.js).

import { spotPoint } from '../companion.js';
import { upInstead } from '../travel.js';
import { cross, quietTrip } from './playerbridge.js';
import { plunge, duckOff } from './playerplunge.js';

export default {
  label: 'Pool landing',
  size: 'medium',
  down: true,
  smallTrip: (me, dx, dy) => dy >= 4 * me.s && Math.abs(dx) <= 22 * me.s,
  async travel(spot, g, from) {
    const me = g.me;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    if (from && quietTrip(me)) {
      await plunge(g, () => (end = spotPoint(me, spot) || end), { calm: true, little: true });
      return;
    }
    if (from) return cross(spot, g, from);
    const duck = await plunge(g, () => (end = spotPoint(me, spot) || end));
    return duckOff(g, duck);
  },
};
