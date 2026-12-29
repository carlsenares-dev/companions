// A left sock alone in front of a mirror: there, right beside it, is a right sock, with the very same
// stripes. Righty! It can't believe it, hops for joy, and the other one hops too, just as high. They
// step up to each other, and it goes "tok" on the glass. Oh. It's only a mirror. Well: nice stripes.
//
// The mirror needs a little room beside it. The other one is only a drawing of it, turned round
// (drawCopy in superposition.js), so it wears what it wears and does what it does.

import { env, wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { happyHop, standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { drawCopy } from './superposition.js';
import { roomBeside } from './roombeside.js';
import { painted } from './anybody.js';

const MORE = 8;                        // how much wider and higher than it the mirror with its frame is (its pixels; closer round somebody painted)
const GOLD = ['#F0CE68', '#D9A92E', '#FFF5CC'], GLASS = ['#D6ECF5', '#EAF6FB'];

// The mirror standing at x, W by H of its pixels: `up` (0..1) of it has come up from the ground.
function mirrorProp(me, x, W, H) {
  const M = { kind: 'mirror', owner: me, x, from: me.x, up: 0, shine: 0, draw(now) {
    const ctx = env.ctx, s = me.s, X = Math.round(x - W * s / 2), Y = Math.round(me.y - H * s * M.up);
    if (M.up <= 0) return;
    const rect = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(X + c * s, Y + r * s, w * s, h * s); };
    ctx.save();
    ctx.beginPath(); ctx.rect(X - s, Y - 3 * s, (W + 2) * s, me.y - Y + 3 * s); ctx.clip();
    // The frame: gold, its corners cut, a little crown on top.
    rect(1, 0, W - 2, H, GOLD[1]); rect(0, 1, W, H - 1, GOLD[1]);
    rect(1, 1, W - 2, 1, GOLD[2]); rect(1, 1, 1, H - 2, GOLD[0]);
    const mid = Math.floor(W / 2);
    rect(mid - 2, -1, 5, 1, GOLD[0]); rect(mid, -2, 1, 1, GOLD[2]);
    // The glass, and who's in it: it steps closer when the other one does.
    ctx.beginPath(); ctx.rect(X + 2 * s, Y + 2 * s, (W - 4) * s, (H - 3) * s); ctx.clip();
    rect(2, 2, W - 4, H - 3, GLASS[0]);
    for (let r = 0; r < H; r++) { const c = W - 7 - r + M.shine * 30; rect(c, r + 2, 4, 1, GLASS[1]); rect(c + 6, r + 2, 1, 1, GLASS[1]); }
    const feet = Y + (H - 1) * s;
    const look = { left: 'right', right: 'left' }[me.pose.eyes] || me.pose.eyes;
    drawCopy(me, now, { x: Math.round(x - (me.x - M.from)), y: Math.round(feet - me.jump), pose: { eyes: look }, shape: { ...me.shape, view: me.view, face: -me.face } });
    ctx.restore();
  } };
  props.add(M);
  return M;
}

export default {
  label: 'Mirror twin',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, { bw, bh, leg } = me.shapes.normal, more = painted(me) ? 6 : MORE, W = bw + more, H = bh + leg + more;
    standHere(me);
    const room = roomBeside(me, W, { gap: 1 });
    if (!room) return;
    const dir = room.side;
    setShape(me, 'normal', 'front', dir);
    await wait(300, g);
    const mirror = mirrorProp(me, room.x, W, H);
    try {
      await animate(480, g, t => { mirror.up = easeOut(t); });
      fx.star(room.x + (W / 2 - 3.5) * s, me.y - (H - 2) * s, 420);
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(420, g);
      // There it is!
      p.eyes = 'wide';
      pulse(me, 'stretch');
      if (painted(me)) await say(g, 'A twin?!', 800); else await say(g, 'Righty?!', 800);
      p.eyes = 'closed';
      await happyHop(g);
      await happyHop(g);
      fx.heart(me.x + dir * (bw / 2 + 1.5) * s, me.y - (bh + leg + 2) * s, s);
      // They step up to each other, and tok: glass.
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(200, g);
      const x0 = me.x;
      await animate(420, g, t => { me.x = x0 + dir * Math.round(3 * easeInOut(t)) * s; });
      fx.burst(me.x + dir * (bw / 2 + 0.5) * s, me.y - Math.round(H * 0.56) * s, s, ['#FFFFFF', GLASS[0]], 5, 6, 0, 280);
      pulse(me, 'squash');
      p.eyes = 'wide';
      await say(g, 'Tok?', 500);
      await animate(300, g, t => { me.x = x0 + dir * Math.round(3 * (1 - t)) * s; });
      p.eyes = 'down';
      pulse(me, 'squash');
      await say(g, 'Oh. A mirror.', 1000);
      p.eyes = dir > 0 ? 'right' : 'left';
      const glint = animate(900, g, t => { mirror.shine = t; });
      glint.catch(() => {});
      if (painted(me)) await say(g, 'Nice to meet me.', 1100); else await say(g, 'Nice stripes, though.', 1100);
      await glint;
      await animate(360, g, t => { mirror.up = 1 - easeInOut(t); });
    } finally {
      props.delete(mirror);
      p.eyes = 'center';
    }
    await wait(200, g);
  },
};
