// Return to sender, Mail's way with a pest: an open envelope in its own colors drops over
// the pest, which wriggles inside; the flap folds shut, the companion reaches over and slaps
// a stamp on it (thunk), and the envelope folds itself into a paper plane and flies off, up and
// away out of sight.

import { wait, animate, lerp, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit, mirror, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { miteTo } from '../acts.js';

// The envelope around (0, 0) at the middle of its bottom: open (flap up), half shut, shut, and
// a paper plane facing right. It's drawn in the design's own letters (B body, L flap, V seams,
// D inside, like Mail's), so it comes in the companion's skin.
const art = (rows, left, top) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c + left, r + top, '@' + ch]])));
const ENVELOPE = {
  open: art(['....LL....', '..LLLLLL..', 'LLLLLLLLLL', 'DDDDDDDDDD', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB'], -5, -8),
  half: art(['LLLLLLLLLL', 'DDDDDDDDDD', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB'], -5, -6),
  shut: art(['LLLLLLLLLL', 'VLLLLLLLLV', 'BVLLLLLLVB', 'BBVLLLLVBB', 'BBBVLLVBBB', 'BBBBVVBBBB'], -5, -6),
  plane: art(['LLLLLLLLLLLL.', '.VBBBBBBBBBLL', '...VBBBBBB...', '.....VBB.....'], -6, -4),
};
// A postage stamp: a white frame with a red middle.
const STAMP = sprite(`
WWW
WRW
WWW
`, { W: '#FFFFFF', R: '#E5484D' });

export default {
  label: 'Mails it away',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 20 * s, 600);
    const envelope = { kind: 'envelope', owner: me, x: mite.x, y: mite.y - 30 * s, look: 'open', stamp: false, alpha: 1, drawFront(now) {
      const k = me.s, px = envelope.look === 'plane' && dir < 0 ? mirror(ENVELOPE.plane) : ENVELOPE[envelope.look];
      blit(px, envelope.x, envelope.y, k, now, me.look);
      if (envelope.stamp && envelope.look !== 'plane') blit(STAMP, envelope.x + 1 * k, envelope.y - 5 * k, k, now, null);
    } };
    try {
      // An open envelope drops over it.
      p[key] = 'up';
      props.add(envelope);
      fx.puff(envelope.x, envelope.y - 4 * s, s);
      await animate(380, g, t => { envelope.y = lerp(mite.y - 30 * s, mite.y, t * t); });
      pulse(me, 'squash');
      fx.burst(envelope.x, envelope.y, s, ['#E9E2D8', '#D8CFC2'], 6, 6, 0, 300);
      p[key] = 'side';
      // It wriggles in there...
      const y1 = envelope.y;
      await animate(700, g, t => { envelope.y = y1 - (Math.floor(t * 10) % 3 === 0 ? s : 0); envelope.x = mite.x + (Math.floor(t * 14) % 2 ? 0.5 : -0.5) * s; });
      envelope.y = y1; envelope.x = mite.x;
      // ...the flap shuts on it...
      envelope.look = 'half'; await wait(120, g);
      envelope.look = 'shut';
      mite.alive = false; props.delete(mite);
      fx.puff(envelope.x, envelope.y - 6 * s, s);
      await wait(300, g);
      // ...a stamp, thunk...
      p[key] = 'reach';
      await wait(160, g);
      envelope.stamp = true;
      fx.star(envelope.x + 2.5 * s, envelope.y - 4 * s, 450);
      await animate(150, g, t => { envelope.y = y1 + Math.sin(t * Math.PI) * 0.5 * s; });
      p[key] = 'side';
      await wait(400, g);
      // ...and off it flies, folded into a paper plane, out of sight.
      envelope.look = 'plane';
      fx.burst(envelope.x, envelope.y - 2 * s, s, ['#FFFFFF', me.look.main], 6, 6, 0, 280);
      p.eyes = 'up';
      await wait(200, g);
      const x0 = envelope.x, y0 = envelope.y;
      await animate(1300, g, t => {
        envelope.x = x0 + dir * easeOut(t) * 50 * s;
        envelope.y = y0 - (t * t * 40 + Math.sin(t * Math.PI) * 6) * s;
        envelope.alpha = t < 0.7 ? 1 : (1 - t) / 0.3;
      });
      p[key] = 'up'; await wait(200, g);                 // bye
      p[key] = 'side';
    } finally {
      props.delete(envelope);
      p[key] = 'side';
    }
    if (mite.alive) { mite.alive = false; props.delete(mite); }
    p.eyes = 'center';
  },
};
