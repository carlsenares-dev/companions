// Going down as in its game: Dino stops dead with its stare (its "dead" look), GAME OVER comes up
// over its head with the restart arrow under it, the arrow is clicked, and it's gone as the game starts over. Beaten in a duel
// it goes down this way ("fall": "gameover" in its design's "fight": fights.js), and a little later
// it's back as usual.

import { wait } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { textPx, RESTART, overlay } from './runnergame.js';

export async function gameOver(g) {
  const me = g.me, p = me.pose, s = me.s;
  Object.assign(p, { variant: 'dead', armL: 'side', armR: 'side' });
  me.jump = 0;
  await wait(400, g);
  const over = () => ({ x: me.x, y: (me.bbox ? me.bbox.t : me.y - 22 * s) - 16 * s });
  const words = overlay(me, over, () => textPx('GAME OVER', { gap: 2 }));
  const button = overlay(me, () => ({ x: me.x, y: over().y + 8 * s }), () => RESTART);
  try {
    await wait(1300, g);
    for (let k = 0; k < 2; k++) { button.alpha = 0.3; await wait(110, g); button.alpha = 1; await wait(110, g); }   // the arrow, clicked
    props.delete(words); props.delete(button);
    fx.puff(me.x, me.y - 10 * s, s);
    me.alpha = 0;
    await wait(200, g);
  } finally {
    props.delete(words); props.delete(button);
    p.variant = null;
  }
}

export default {
  label: 'GAME OVER',
  fall: g => gameOver(g),
};
