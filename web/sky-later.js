// What the website's script has in the place of engine/skywindows.js (web/build.mjs puts it there): many visits end before
// anybody goes by sky windows. The first who would sends for them and goes another way that once (engine/travel.js);
// a Show me of them waits (runtime/showme.js). Where they can't be had, everybody goes by the other ways.
import { clockNow } from '../engine/clock.js';
import { bringer } from '../runtime/later.js';
import { loadPart } from './designs.js';

const AGAIN = 10 * 60000;                   // ms until a trip asks again after they couldn't be had
let sky = null, failedAt = null;
const load = bringer(async () => (sky ??= await loadPart('sky')), 'no sky windows');
export async function bringSky() {
  const here = !!sky || await load();
  failedAt = here ? null : clockNow();
  return here;
}
export function skyReady() {
  if (!sky && (failedAt === null || clockNow() - failedAt >= AGAIN)) bringSky();
  return !!sky;
}
// (Without them nobody is on such a trip. One that has no other way, or was told to go by them, hops there.)
export const skyBusy = me => !!sky && sky.skyBusy(me);
export const skyWindowsFit = (me, spot) => !!sky && sky.skyWindowsFit(me, spot);
export const skyWindowsTo = async (...trip) => skyReady() && sky.skyWindowsTo(...trip);
