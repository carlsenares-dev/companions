// What the website's script has in the place of engine/skywindows.js (web/build.mjs puts it there): many visits end before
// anybody goes by sky windows. The first who would sends for them and goes another way that once (engine/travel.js);
// a Show me of them waits (runtime/showme.js). Where they can't be had, everybody goes by the other ways, and a trip asks
// again ten minutes later at the earliest.
import { comesLater } from '../runtime/later.js';
import { loadPart } from './designs.js';

const sky = comesLater(() => loadPart('sky'), 'no sky windows');
export const bringSky = sky.bring, skyReady = sky.ready;
// (Without them nobody is on such a trip. One that has no other way, or was told to go by them, hops there.)
export const skyBusy = me => !!sky.code && sky.code.skyBusy(me);
export const skyWindowsFit = (me, spot) => !!sky.code && sky.code.skyWindowsFit(me, spot);
export const skyWindowsTo = async (...trip) => skyReady() && sky.code.skyWindowsTo(...trip);
