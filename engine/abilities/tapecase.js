// Sleeping in its case (Mixtape): its song gets slower and slower, a note that hardly gets up, and
// clunk, that's the end of the side. A clear plastic case comes up around it, it steps in, and the
// lid swings shut like a book. In there it sleeps, dust-free. Awake, the lid swings open, it steps
// out and turns itself over: the other side.

import { env, wait, animate, easeInOut, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { runReels, note, flipOver } from './tapereels.js';

const W = 18, H = 14;            // the case, its pixels
const GLASS = 'rgba(196, 224, 238, 0.26)', RIM = 'rgba(158, 190, 208, 0.85)', SHINE = 'rgba(255, 255, 255, 0.6)', BACK = 'rgba(120, 140, 165, 0.3)';

// The case at (x, y), the middle of its foot: `up` 0..1 how far it has come up, `lid` from -1 (open
// flat to the left) over 0 (edge-on) to 1 (shut).
function caseProp(me) {
  const box = { kind: 'tapecase', redraw: 'still', owner: me, x: me.x, y: me.y, up: 0, lid: -1 };
  const rect = (c, r, w, h, color) => { const s = me.s; env.ctx.fillStyle = color; env.ctx.fillRect(Math.round(box.x) + c * s, Math.round(box.y) + r * s, w * s, h * s); };
  const pane = (c, w, h, fill) => {
    rect(c, -h, w, h, fill);
    rect(c, -h, w, 1, RIM); rect(c, -1, w, 1, RIM);
    if (h > 2) { rect(c, 1 - h, 1, h - 2, RIM); if (w > 1) rect(c + w - 1, 1 - h, 1, h - 2, RIM); }
  };
  const L = -W / 2;
  box.draw = () => {
    const h = Math.round(H * box.up);
    if (h < 1) return;
    pane(L, W, h, BACK);
  };
  box.drawFront = () => {
    const h = Math.round(H * box.up), w = Math.max(1, Math.round(W * Math.abs(box.lid)));
    if (h < 1) return;
    const left = box.lid < 0 ? L - w : L;
    pane(left, w, h, GLASS);
    // A streak of light across it.
    if (w > 8 && h > 10) for (let k = 0; k < 6; k++) { rect(left + 3 + k, -h + 8 - k, 1, 1, SHINE); if (w > 12) rect(left + 6 + k, -h + 8 - k, 1, 1, SHINE); }
  };
  props.add(box);
  return box;
}
const caseOf = me => { for (const p of props) if (p.owner === me && p.kind === 'tapecase') return p; return null; };

export default {
  label: 'Sleeps in its case',
  sleep: {
    zeds: me => ({ x: me.x + 6 * me.s, y: me.y - (H + 3) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s, reels = runReels(g, 8);
      try {
        setShape(me, 'normal', 'front');
        p.sit = false;
        // Slower... and slower...
        for (const [ms, rate] of [[420, 7], [640, 4], [950, 2]]) {
          reels.rate = rate;
          p.eyes = rate > 4 ? 'center' : 'down';
          note(me, { slow: rate < 7 });
          await animate(ms, g, t => { me.jump = rate * 0.22 * s * Math.sin(Math.PI * t); me.rot = 0.04 * Math.sin(2 * Math.PI * t); });
        }
        me.jump = 0; me.rot = 0;
        reels.rate = 0;
        // Clunk.
        p.eyes = 'closed';
        pulse(me, 'squash');
        await wait(420, g);
        const box = caseProp(me);
        Object.assign(p, { armL: 'none', armR: 'none' });
        await animate(420, g, t => { box.up = easeOut(t); me.jump = s * easeOut(t) + 2 * s * Math.sin(Math.PI * t); });
        me.jump = s;
        await wait(160, g);
        await animate(520, g, t => { box.lid = -Math.cos(Math.PI * easeInOut(t)); });
        pulse(me, 'squash');
        await wait(160, g);
      } finally { reels.stop(); }
    },
    sleeping(me) { me.jump = me.s; Object.assign(me.pose, { armL: 'none', armR: 'none' }); },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, box = caseOf(me);
      me.jump = s;
      p.eyes = 'center';
      await wait(260, g);
      if (box) {
        await animate(420, g, t => { box.lid = Math.cos(Math.PI * easeInOut(t)); });
        await animate(360, g, t => { box.up = 1 - easeInOut(t); me.jump = s * (1 - t) + 3 * s * Math.sin(Math.PI * t); });
        props.delete(box);
      }
      me.jump = 0;
      Object.assign(p, { armL: 'side', armR: 'side' });
      await animate(110, g, t => { me.jump = 2.5 * s * t; });
      await flipOver(g);
      await animate(110, g, t => { me.jump = 2.5 * s * (1 - t); });
      me.jump = 0;
      pulse(me, 'squash');
      await wait(200, g);
    },
  },
};
