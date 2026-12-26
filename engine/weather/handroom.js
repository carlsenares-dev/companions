// What a snowman of the person's own (stacks.js) keeps free for their hand, whoever builds beside it (parents.js) or keeps it company: its uppermost ball, where that takes a press; the place of one more like that on top of it, if
// there is one; and a side from which that gets there, one that was free before. All in page pixels.
import { env } from '../core.js';
import * as world from '../world.js';
import { boxesOn } from './balllook.js';
import { isFree } from './room.js';

const WAY = 4;                                            // how far to a side a ball has to have a free way, in its radii
export const meet = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const around = (x, y, R) => ({ l: x - R, t: y - R, r: x + R, b: y + R });

// topOf(man): the middle of its uppermost ball, where that is drawn, how large it is (units) and its radius there: { x, y, r, R }. placeOn(man, r): where one of r units would be on it, or null. ledgeOf(man): what it stands on.
export function createHandRoom({ men, topOf, placeOn, ledgeOf }) {
  function roomOf(man) {
    const { x, y, r, R } = topOf(man), place = placeOn(man, r), sky = world.ceiling() ?? 0;
    const presses = boxesOn(r, x, y, Math.max(sky, y - R)).map(box => ({ l: box.x, t: box.y, r: box.x + box.width, b: box.y + box.height }));
    if (!place) return { presses, sets: null, ways: [] };
    const sets = around(place.x, place.y, R), stands = men.all.filter(one => one !== man && one.shown).map(men.boxOf);
    const ways = [-1, 1].map(dir => ({ l: Math.min(place.x, place.x + dir * WAY * R), r: Math.max(place.x, place.x + dir * WAY * R), t: sets.t, b: sets.b }))
      .filter(way => way.l >= 0 && way.r <= env.W && isFree(ledgeOf(man), way) && !stands.some(one => meet(one, way)));
    return { presses, sets, ways };
  }
  // Whether these boxes ({ l, t, r, b }) leave all of that free.
  return function leaves(man, boxes) {
    const { presses, sets, ways } = roomOf(man), clear = one => !boxes.some(box => meet(box, one));
    return presses.every(clear) && (!sets || clear(sets)) && (!ways.length || ways.some(clear));
  };
}
