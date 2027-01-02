// A sealed dispatch from Olympus, delivered by hand. The recipient opens and reads it, then
// hops with delight. Maili's envelope has Hermes's wax seal; the opened dispatch has a gold
// herald's mark and lines of ink. The visit follows the shared group rules.
import { clockNow } from '../clock.js';
import { wait, animate, lerp } from '../core.js';
import { cast, handPoint, setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { LETTER } from './letters.js';
import { free, beside, sameSurface } from './company.js';

const AGAIN = 3 * 60000;
const ink = { W: '#FFFFFF', w: '#AAB8C3', R: '#C34236', G: '#D9AB43' };
const DISPATCH = {
  sealed: [...LETTER.sealed, ...sprite('.R.\nRGR\n.R.', ink, -1, 0)],
  open: sprite('WWWGWWW\nWWGGGWW\nWWWGWWW\nWwwwwwW\nWWWWWWW\nWwwwwWW\nWWWWWWW', ink, -3, -3),
};
function dispatch(me) {
  const letter = { kind: 'olympianLetter', owner: me, look: 'sealed', alpha: 1, at: () => handPoint(me, 'L'), drawFront(now) {
    const q = letter.at(), s = Math.max(1, Math.round(me.s * 0.75));
    blit(DISPATCH[letter.look], q.x, q.y - 2 * s, s, now, null);
  } };
  props.add(letter);
  return letter;
}

// Hermes first, the recipient second. Exported so the gallery can show the actual handover.
export async function deliverDispatch(gH, gF) {
  const H = gH.me, F = gF.me;
  standHere(H); standHere(F);
  let letter = null;
  try {
    if (!H.anchor || !F.anchor) return;
    const spot = beside(F, Math.sign(H.x - F.x) || -1);
    if (!spot) return;
    await travelTo(spot, gH, 'talaria');
    if (!sameSurface(H, F)) return;
    setShape(H, 'normal', 'front'); setShape(F, 'normal', 'front');
    const dir = Math.sign(F.x - H.x) || 1, hand = dir > 0 ? 'L' : 'R', arm = 'arm' + hand;
    H.pose.eyes = dir > 0 ? 'right' : 'left'; F.pose.eyes = dir > 0 ? 'left' : 'right';
    H.pose.armL = 'hold';
    letter = dispatch(H);
    await say(gH, 'From Olympus!', 850);
    if (!sameSurface(H, F)) return;
    F.pose[arm] = 'hold';
    const a = letter.at();
    let t = 0;
    letter.at = () => { const b = handPoint(F, hand); return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) - Math.sin(t * Math.PI) * 3 * H.s }; };
    await animate(400, gH, k => { t = k; });
    H.pose.armL = 'side';
    letter.at = () => handPoint(F, hand);
    letter.look = 'open';
    F.pose.eyes = 'down';
    fx.star(letter.at().x, letter.at().y - 5 * H.s, 420);
    await wait(1100, gF);
    await happyHop(gF, 1);
    fx.star(F.x, (F.bbox?.t ?? F.y - 15 * F.s) - F.s, 420);
    await say(gF, 'Thank you!', 800);
    H.pose.armL = 'head'; H.pose.eyes = 'closed';
    await wait(400, gH);
    await animate(240, gH, t => { letter.alpha = 1 - t; });
  } finally {
    if (letter) props.delete(letter);
    Object.assign(H.pose, { armL: 'side', armR: 'side', eyes: 'center' });
    Object.assign(F.pose, { armL: 'side', armR: 'side', eyes: 'center' });
  }
}

export default {
  label: 'Brings letters',
  size: ['small', 'medium'],
  partners: ['zeus', 'athena', 'clawd', 'mail'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.dispatchAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due ? cast.filter(o => free(me, o) && o.idle !== false).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)) : [];
    if (!g.together) for (const friend of friends) {
      if (hooks.playWith?.(me, [friend], ([a, b]) => deliverDispatch(a, b))) {
        me.dispatchAt = clockNow();
        return;
      }
    }
    // Alone, he checks the seal and puts the dispatch away for the next stop.
    const letter = dispatch(me);
    try {
      me.pose.armL = 'hold'; me.pose.eyes = 'down';
      await wait(700, g);
      fx.star(letter.at().x, letter.at().y - 3 * me.s, 380);
      await say(g, 'Next stop: Olympus.', 1100);
      await animate(240, g, t => { letter.alpha = 1 - t; });
    } finally {
      props.delete(letter);
      Object.assign(me.pose, { armL: 'side', eyes: 'center' });
    }
  },
};
