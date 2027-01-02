// Coming down on a sunbeam (Apollo, the god of light): Artemis's moonbeam (moonbeam.js), in his
// light. A shaft of sunlight falls from the sky onto the spot below him and he sinks down it softly,
// upright, golden motes drifting up past him, and touches down in the pool of light at its foot.
// The light is his outfit's: the moonlight helpers take their colors from letters I, Q, A, C and Z,
// which are gold in his palette.

import moonbeam from './moonbeam.js';
import { moonOf, flare, motes } from './moonlight.js';

export default { ...moonbeam, label: 'Sunbeam', size: 'big',
  // (It leaps out of the way of a big attack, or comes down: getaway.js.)
  leaves(me, x, y, lands) { const light = moonOf(me); flare(me, x, y - (lands ? 1 : 7) * me.s, light, { n: lands ? 8 : 16, speed: lands ? 10 : 18 }); motes(me, x, y - 6 * me.s, light, { n: 8, spread: 6 }); } };
