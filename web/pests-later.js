// What the website's script has in the place of engine/pestkinds.js (web/build.mjs puts it there): most visits are over before the first
// bug or glitch turns up. The first one that is due sends for them and comes once they are here, after the rest its companion takes
// meanwhile (aliveLoop in engine/acts.js); a Show me of one, or of an attack on one, waits (runtime/showme.js). Where they can't be had
// there are none, and one that is due asks again ten minutes later at the earliest.
import { comesLater } from '../runtime/later.js';
import { loadPart } from './designs.js';

const pests = comesLater(() => loadPart('pests'), 'no bugs');
export const bringPests = pests.bring, pestsReady = pests.ready;
// (Nobody asks for one before they are here.)
export const spawnPest = (...where) => pests.code.spawnPest(...where);
export const pestAppears = (...one) => pests.code.pestAppears(...one);
