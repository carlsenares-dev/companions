// A time of its own for something long or loud: once it has done it, it leaves it for a while. Asked to
// (a Show me: me.idle is false then), it does it whenever it's asked. Not an ability itself.

import { rand } from '../core.js';
import { clockNow } from '../clock.js';

const turns = new WeakMap();          // companion -> { what: from when on it's due again }

// Whether it's `what`'s turn, and if so, that was it for between `lo` and `hi` minutes.
export function itsTurn(me, what, lo, hi) {
  const now = clockNow(), mine = turns.get(me) || {};
  if (me.idle && now < (mine[what] ?? 0)) return false;
  turns.set(me, { ...mine, [what]: now + rand(lo, hi) * 60000 });
  return true;
}
