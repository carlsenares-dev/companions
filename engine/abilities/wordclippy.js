// Office's old friends write a letter together. Only Clippy joins this meeting;
// friendNow waits for his Show me visitor, wherever he is on screen.
import { clockNow } from '../clock.js';
import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, lookAround, happyHop } from '../acts.js';
import { travelTo } from '../travel.js';
import { hooks } from '../hooks.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { friendNow } from './bitride.js';
import { beside, sameSurface } from './company.js';
import { raiseBrows } from './brows.js';
import { pageProp, openPage, closePage, typePage, ALL } from './wordpage.js';

const AGAIN = 3 * 60000;
export async function writeWithClippy(gW, gC) {
  const W = gW.me, C = gC.me;
  standHere(W); standHere(C);
  if (!W.anchor) return;
  await travelTo(beside(W, Math.sign(C.x - W.x) || 1), gC);
  if (!sameSurface(W, C)) return;
  setShape(W, 'normal', 'front'); setShape(C, 'normal', 'front');
  const side = Math.sign(C.x - W.x) || 1;
  W.pose.eyes = side > 0 ? 'right' : 'left'; C.pose.eyes = side > 0 ? 'left' : 'right';
  const page = pageProp(W, { at: () => ({ x: W.x - side * 4 * W.s, y: W.y - 13 * W.s }) });
  try {
    await openPage(gW, page);
    await typePage(gW, page, 0, 12, 650);
    await raiseBrows(gC, 350);
    await say(gC, 'It looks like you\'re writing a letter.', 2400);
    await happyHop(gW, 1);
    C.pose.eyes = W.pose.eyes = 'up';
    // Clippy watches the next line. Word carries on typing.
    await raiseBrows(gC, 450);
    await typePage(gW, page, 12, ALL, 1800);
    fx.heart((W.x + C.x) / 2, page.point().y - 2 * W.s, W.s);
    await Promise.all([happyHop(gW, 1), happyHop(gC, 1)]);
    await wait(750, gW);
    await closePage(gW, page);
  } finally { props.delete(page); W.pose.eyes = C.pose.eyes = 'center'; W.pose.armL = W.pose.armR = 'side'; }
}

export default {
  label: 'Clippy helps',
  size: [null, 'medium'],
  partners: ['clippy'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.wordClippyAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due ? await friendNow(g, 'clippy') : null;
    if (friend && hooks.playWith?.(me, [friend], ([a, b]) => writeWithClippy(a, b))) { me.wordClippyAt = clockNow(); return; }
    await lookAround(g);
  },
};
