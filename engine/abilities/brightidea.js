// The Scarecrow thinks. He is sure he can't, having no brain. He scratches his head until straw falls out, and nothing comes. And then it
// does come, it shines right over his hat, and he looks up. Fire! There is nothing in the world he is afraid of but that. So he blows
// it out. Phew. Thus he never finds out.

import { animate, clockNow, easeInOut, env, isCurrent, lerp, wait } from '../core.js';
import { pulse, setShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { trickles } from './tinparts.js';
import { inOrder, strawOf } from './strawparts.js';

const ART = `
.OOO.
OYYOo
OYOOo
OOOoo
.Ooo.
.gGg.
..g..`;
const GLASS = { O: '#FFD23F', Y: '#FFF6C4', o: '#EFA21F', G: '#9AA5B5', g: '#6B7688' }, COLD = { ...GLASS, O: '#A9B4C2', Y: '#D5DCE4', o: '#808C9C' };
const LIT = sprite(ART, GLASS, -2, -6), OUT = sprite(ART, COLD, -2, -6);
// Its rays: short ones all round, every one of them two squares.
const RAYS = [[-5, -4, 1, 0], [5, -4, -1, 0], [-4, -8, 1, 1], [4, -8, -1, 1], [0, -10, 0, 1]];

// It hangs over the top of his hat, whatever that is. k: how much of it is there (0 to 1), shines: how far its rays go (0 to 1).
function bulb(me) {
  const o = { kind: 'bulb', owner: me, k: 0, shines: 0, lit: true, lifts: 0,
    at: () => ({ x: me.x + me.s / 2, y: me.y - me.jump + me.bob + ((me.rig?.hatTop ?? -17) - 2 - o.lifts) * me.s }),
    drawFront(now) {
      if (o.k <= 0) return;
      const { ctx } = env, s = me.s, q = o.at(), rows = Math.round(7 * o.k);
      // (It comes up from behind his hat, row by row.)
      ctx.save();
      ctx.beginPath(); ctx.rect(q.x - 9 * s, q.y - 14 * s, 18 * s, 15 * s); ctx.clip();
      blit(o.lit ? LIT : OUT, q.x - s / 2, q.y + (7 - rows) * s, s, now, null);
      ctx.restore();
      if (!o.lit || o.shines <= 0) return;
      ctx.fillStyle = GLASS.o;
      const far = o.shines > 0.5 ? 1 : 0;
      for (const [c, r, dc, dr] of RAYS) for (let i = 0; i < 2; i++) ctx.fillRect(Math.round(q.x - s / 2) + (c - dc * (far + i)) * s, Math.round(q.y) + (r - dr * (far + i)) * s, s, s);
    } };
  props.add(o);
  return o;
}

export default {
  label: 'Bright idea',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    let idea = null;
    try {
      standHere(me);
      setShape(me, 'normal', 'front');
      // He thinks as hard as he can.
      p.eyes = 'up';
      me.think = true;
      let shed = 0;
      await animate(1900, g, t => {
        p.armR = 2.45 + 0.22 * Math.sin(t * 15 * Math.PI) * Math.min(1, t * 8);
        if (clockNow() - shed > 260) { shed = clockNow(); trickles(me, () => ({ x: me.x + 6 * s, y: me.y - 11 * s }), 1, strawOf(me)); }
      });
      me.think = false;
      // Nothing. Of course.
      await animate(300, g, t => { p.armR = lerp(2.45, 1.57, easeInOut(t)); });
      p.armR = 'side'; p.eyes = 'down';
      pulse(me, 'squash');
      await wait(560, g);
      p.eyes = 'left';
      // Now it comes.
      idea = bulb(me);
      await animate(240, g, t => { idea.k = t; });
      const q = idea.at();
      fx.star(q.x, q.y - 4 * s, 420, { color: GLASS.O });
      const glows = (ms, from) => animate(ms, g, t => { idea.shines = 0.5 - 0.5 * Math.cos(from + t * ms / 420 * Math.PI); });
      await glows(620, 0);
      p.eyes = 'right';
      await glows(620, 620 / 420 * Math.PI);
      p.eyes = 'up';
      await glows(340, 0);
      // Fire!
      p.variant = 'boo'; p.eyes = 'wide';
      pulse(me, 'stretch');
      idea.shines = 1;
      p.legs = 'kick';
      await animate(780, g, t => { me.rot = 0.07 * Math.sin(t * 8 * Math.PI); p.armL = 2.2 + 0.3 * Math.sin(t * 10 * Math.PI); p.armR = 2.2 - 0.3 * Math.sin(t * 10 * Math.PI); me.jump = Math.abs(Math.sin(t * 3 * Math.PI)) * 2 * s; });
      Object.assign(me, { rot: 0, jump: 0 });
      p.legs = 'stand'; p.armL = p.armR = 'side';
      // One deep breath, and out with it.
      p.variant = null; p.eyes = 'up';
      setShape(me, 'stretch', 'front');
      await wait(260, g);
      setShape(me, 'normal', 'front');
      p.variant = 'boo';
      let puffed = 0;
      await animate(420, g, t => {
        if (clockNow() - puffed > 45) {
          puffed = clockNow();
          const to = idea.at(), x = me.x + 0.5 * s, y = me.y - 7 * s, side = (Math.round(t * 9) % 3 - 1) * 3 * s;
          fx.emit({ kind: 'square', x: x + side, y, vx: (to.x - x - side) / 0.3, vy: (to.y - 3 * s - y) / 0.3, life: 300, size: 0.8, color: '#A9C4DC', fade: 0.9 });
        }
        if (t > 0.62) idea.lit = false;
      });
      idea.lit = false;
      p.variant = null;
      const smoke = idea.at();
      for (let i = 0; i < 4; i++) fx.emit({ kind: 'square', x: smoke.x + (i % 2 ? 1 : -1) * s, y: smoke.y - (7 + i) * s, vy: -5 * s, life: 800 + 130 * i, size: 0.9, color: '#8C95A3', fade: 0.7, wobble: true });
      await wait(520, g);
      p.eyes = 'center';
      await animate(260, g, t => { idea.k = 1 - t; });
      props.delete(idea);
      p.eyes = 'closed';
      p.armR = 2.5;
      await say(g, 'Phew!', 900);
      p.armR = 'side'; p.eyes = 'center';
      await wait(240, g);
    } finally {
      props.delete(idea);
      me.think = false;
      inOrder(g);
      if (isCurrent(g)) me.jump = 0;
    }
  },
};
