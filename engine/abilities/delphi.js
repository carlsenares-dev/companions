// The oracle of Delphi, where Apollo's priestess breathed the vapours that rose from a cleft in the
// rock and spoke his answers: a little cleft opens in the ground beside him and a pale vapour curls
// up out of it. He leans over it and breathes it in, his eyes shut, the vapour drifting into his
// face; then his eyes open wide, golden light glimmers round his head, and he speaks a riddle in
// the old oracle's way (the sayings carved at Delphi, the answer given to King Croesus, the one
// given to Athens before Salamis). The vapour thins away and the cleft closes.
//
// The light is his outfit's (apollosun.js).

import { wait, animate, rand, pick } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say, saying } from '../speech.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { motes, sparkle } from './sunlight.js';

const RIDDLES = [
  saying('Know thyself.'),
  saying('Nothing in excess.'),
  saying('A great empire will fall.'),
  saying('Trust the wooden walls.'),
];
const VAPOUR = ['#FFFFFF', '#F1ECF6', '#E0D8EA', '#D2CADF'];
// The cleft, around its middle on the ground: dark rock parting, lighter lips at its ends.
const CLEFT = [[-3, -1, '#A39684'], [-2, -1, '#5E5246'], [-1, -1, '#2E2620'], [0, -1, '#1E1914'], [1, -1, '#2E2620'], [2, -1, '#5E5246'], [3, -1, '#A39684'],
  [-1, -2, '#5E5246'], [0, -2, '#2E2620'], [1, -2, '#5E5246']];

// A wisp of vapour rising from (x, y), drifting toward `to` (a point, or null: straight up).
function wisp(me, x, y, to = null) {
  const s = me.s, vx = to ? (to.x - x) / 0.9 : rand(-2, 2) * s, vy = to ? (to.y - y) / 0.9 : -rand(5, 9) * s;
  fx.emit({ kind: 'square', x: x + rand(-1.5, 1.5) * s, y: y - s, vx, vy, life: to ? 900 : rand(1100, 1600), size: rand(0.8, 1.5), color: pick(VAPOUR), shrink: true, fade: 0.8 });
}

export default {
  label: 'Tells future',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    const room = roomBeside(me, 7, { gap: 2 }), side = room ? room.side : 1, x = room ? room.x : me.x + 8 * s;
    const cleft = { kind: 'delphiCleft', owner: me, alpha: 1, open: 0, draw(now) {
      const n = Math.round(cleft.open * 3);
      blit(CLEFT.filter(([c, r]) => Math.abs(c) <= n && (r === -1 || n >= 2)), x - s / 2, me.y, s, now, null);
    } };
    props.add(cleft);
    const face = () => ({ x: me.x + side * 2 * s, y: me.y - 8.5 * s });
    try {
      // The cleft opens, and vapour curls up out of it.
      p.eyes = side > 0 ? 'right' : 'left';
      await animate(320, g, t => { cleft.open = t; });
      fx.burst(x, me.y - s, s, ['#B9AE9E', '#8C7B6B'], 5, 6, 30, 260);
      await animate(1300, g, () => { if (Math.random() < 0.45) wisp(me, x, me.y); });
      // He leans over it and breathes it in.
      p.eyes = 'closed'; p.armL = p.armR = 'hold';
      await animate(1100, g, () => { if (Math.random() < 0.6) wisp(me, x, me.y, face()); });
      // His eyes open wide, light glimmers round his head, and he speaks.
      p.armL = p.armR = 'side'; p.eyes = 'wide';
      sparkle(me, me.x, me.y - 13 * s, 10, 8);
      motes(me, me.x, me.y - 12 * s, { n: 8, spread: 7 });
      await say(g, pick(RIDDLES), 2400);
      // The vapour thins away and the cleft closes.
      p.eyes = 'center';
      await animate(700, g, t => { if (Math.random() < 0.3 * (1 - t)) wisp(me, x, me.y); });
      await animate(300, g, t => { cleft.open = 1 - t; });
      await wait(200, g);
    } finally {
      props.delete(cleft);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
