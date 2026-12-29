// You're on mute: a forgotten microphone for itself; a mute button sent at pests from afar.
import { wait, animate, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, killMite } from '../acts.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { mark, MIC, MUTED, above } from './teamsui.js';

export default {
  label: 'Mute button',
  size: 'small',
  range: 'far',
  async idle(g) {
    const me = g.me;
    standHere(me); setShape(me, 'normal', 'front');
    const mic = mark(me, MUTED);
    try {
      me.pose.armL = 'reach'; me.pose.armR = 'reach'; await wait(700, g);
      await say(g, "You're on mute!", 1500);
      me.pose.eyes = 'up'; me.pose.armR = 'up'; await wait(300, g);
      mic.art = MIC;
      fx.star(me.x, above(me).y, 350);
      await say(g, 'Hi!', 850);
    } finally { props.delete(mic); Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' }); }
  },
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    // A duel stand-in already puts y near the opponent's middle.
    const from = above(me, 4), aim = { x: mite.x, y: mite.y - 2 * s };
    const at = { ...from }, mic = mark(me, MIC, () => at);
    try {
      me.pose.eyes = dir > 0 ? 'right' : 'left'; me.pose[dir > 0 ? 'armR' : 'armL'] = 'reach';
      await wait(380, g);
      mic.art = MUTED;
      await animate(480, g, t => { at.x = lerp(from.x, aim.x, t); at.y = lerp(from.y, aim.y, t) - Math.sin(t * Math.PI) * 4 * s; });
      // Only this blow takes hold of a duellist; an opponent may dodge the aimed shot.
      mite.hit = 1;
      fx.burst(aim.x, aim.y, s, ['#C8BCFF', '#FFFFFF', '#D94A64'], 10, 8, 0, 350);
      await wait(250, g);
      if (!mite.foe) killMite(mite);
      await animate(200, g, t => { mic.k = 1 - t; });
    } finally { props.delete(mic); Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' }); }
  },
};
