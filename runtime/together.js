// What companions play together (engine/together.js: parties, all their dancing, and file basketball) as the runtime has it.
// Most hosts have it from the start. A host can also bring it once a party or a game is due, as the website does, and nobody
// waits for it, as with the fights (fights.js): the runtime asks ready() then; only a Show me of a dance, a party or a game,
// and a host's command, wait for bring() (later.js, comesLater).
// Who has a party on can be asked at any time, here or not: partyOn() (engine/party.js).
// `code` is engine/together.js: while a party is on, dancing along can use it as it is, none begins without it.
import { comesLater } from './later.js';

// source: engine/together.js itself, or a function that brings it.
export const createTogether = source => comesLater(source, 'no parties and no games');
