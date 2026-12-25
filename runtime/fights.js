// The fights (engine/fights.js: duels, and turning evil) as the runtime has them. Most hosts have them from the start. A
// host can also bring them when there's something to fight, as the website does: many kilobytes for what happens once an
// hour. Then nobody waits for them. The runtime asks ready() when a duel or an evil spell is due, and goes on without one
// while they aren't here; only a Show me of a fight, and a host's command, wait for bring() (later.js, comesLater).
// Who duels and who is evil can be asked at any time, here or not: duelOn() (engine/duel.js) and me.evil.
// `code` is engine/fights.js: whatever a duel or an evil one calls for (watching, hunting, running away) can use it as it
// is, neither begins without it.
import { comesLater } from './later.js';

// source: engine/fights.js itself, or a function that brings it.
export const createFights = source => comesLater(source, 'no fights');
