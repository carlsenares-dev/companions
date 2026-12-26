// Behind windows. Where a host's windows lie over each other (engine/cover.js) nobody who is wholly covered begins anything in the snow, and nobody does anything to them there: a person would only see a ball that comes out of a
// window, or somebody who has something with a window. And whoever a window is put in front of, in the middle of something, has that end like one whose own window closes: every script here has tokens that say so (whileSeen).
// Whatever cleans up after it does so, and the runtime sees to the rest: they are back in their own life at once, and nobody waits for them.
import { thingBehind, unseen, without } from '../cover.js';
import { FLOOR, windowList } from '../world.js';
import { asLongAs } from '../abilities/footing.js';

const NONE = [];

// Nothing of it shows where it is. (On its way somewhere it only goes past behind a window.)
export const isHidden = me => unseen(me) && !me.moving;
// The run tokens of those who do something together, for as long as each of them can be seen; and a script that has these, for one (it keeps its name, by which a list of plays tells them apart) or for several.
export const allSeen = gs => asLongAs(gs, () => !gs.some(({ me }) => isHidden(me)));
export const whileSeen = script => ({ [script.name]: g => script(allSeen([g])[0]) })[script.name];
export const whileAllSeen = script => gs => script(allSeen(gs));

// What isn't somebody's own (a snowman, a ball that lies there) is behind the windows in front of what it is on, by their ids; when its own window closes, behind the same ones as until then (`was`).
export const inFrontOf = (ledge, was = NONE) => (ledge === FLOOR || windowList().some(w => w.id === ledge.ownerId) ? thingBehind({ ledge }) : was);
// Of a box { l, t, r, b } of it, whether one of those windows reaches into it, and whether they cover all of it.
const holes = ids => windowList().filter(w => ids.includes(w.id)).map(w => w.ahead ?? w);
export const reachInto = (ids, { l, t, r, b }) => !!ids.length && holes(ids).some(h => h.l < r && h.r > l && h.t < b && h.b > t);
export const coverAll = (ids, box) => !!ids.length && !without(box, holes(ids)).length;
