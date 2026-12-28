// A hat that goes away with the rest of whoever wears it, and comes back with them: the Cheshire Cat's while there is only its grin, the
// Kitsune's while it looks like a friend. What was chosen stays chosen meanwhile, and a new action puts it back by itself
// (clearAction in runtime/index.js). Not an ability itself.
import { wearChosen, wearForNow } from '../settings.js';

export const hatOff = me => wearForNow(me, { head: 'none' });
export const hatBack = me => wearChosen(me);
