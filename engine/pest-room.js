// Where a pest of a kind turns up beside a companion on what it stands on: for what brings one (pestkinds.js), and for a Show me, which goes
// to where one can (runtime/showme-play.js). A file of its own, so that the website has it without the pests.
import { baseOf } from './companion.js';

// { ledge, dx, x, y, face }: that surface, how far along it, where that is, and which way the pest looks. Null where there's no room for one.
// A bug on a line of text comes out of the end of the text when there's room.
export function pestPlace(me, spot, type) {
  const { s } = me, ledge = baseOf(spot), geo = ledge.geom();
  if (!geo) return null;
  if (type === 'bug' && ledge.kind === 'text' && me.x - geo.x1 >= 18 * s) return { ledge, dx: 4 * s, x: geo.x1 + 4 * s, y: geo.y, face: 1 };
  const side = me.x + 26 * s < geo.x2 - 4 * s ? 1 : me.x - 26 * s > geo.x1 + 4 * s ? -1 : 0;
  if (!side) return null;
  const x = me.x + side * 24 * s;
  return { ledge, dx: x - geo.x1, x, y: geo.y, face: -side };
}
