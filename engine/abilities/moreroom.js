// Somewhere with room for what it's about to put up (Hannah's stump): where it is, if
// that fits, else down on the floor. Not an ability itself.

import { chooseSpot } from '../acts.js';
import { travelTo } from '../travel.js';

// fits(): is there room where it stands? Resolves to whether there is in the end.
export async function moreRoom(g, fits) {
  if (fits()) return true;
  const spot = chooseSpot(g.me, { only: 'floor' });
  if (spot) await travelTo(spot, g);
  return !!g.me.anchor && fits();
}
