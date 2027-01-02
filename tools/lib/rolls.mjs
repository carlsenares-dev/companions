// What a fighter draws as a duel begins, looked for so that it is settled like this: wants has what atTheBow (engine/who-wins.js) is to give
// ({ big: true, help: false }), count the wins of the gods in a row before it. With Math.random giving this number at the bow nothing else has to be set.
import { atTheBow } from '../../engine/who-wins.js';

const as = design => ({ design });
export function rollFor(wants, { wins = 0, god = 'zeus', bigLast = [] } = {}) {
  const pair = [as({ id: god, fight: { god: true } }), as({ id: 'somebody' })];
  for (let k = 1; k < 20000; k++) {
    const roll = 0.5 + k / 50000, favor = atTheBow(pair, [roll, roll], { wins, bigLast });
    if (Object.entries(wants).every(([key, value]) => favor[key] === value)) return roll;
  }
  throw new Error(`nothing settles it like this: ${JSON.stringify({ wants, wins, god, bigLast })}`);
}
