// Reading a map (Hannah): she unfolds one that's far too big for her, only her eyes showing over the
// top of it, and studies it. It's upside down. She turns it round, and round again. Then a dotted line
// runs across it, all the way to a golden cell of a honeycomb, and she knows where to go.

import { clockNow } from '../clock.js';
import { env, wait, animate } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { chirp } from './flitahead.js';

// p: paper, e: its edge, f: its folds, r: a river, g: trees.
const MAP = [
  'eeeeeeeeeeeeeeeee',
  'eppppfpppppfprrpe',
  'epggpfpppppfrrppe',
  'epgppfppggrrrpppe',
  'eppppfpprrrfppppe',
  'effffffrrffffffffe'.slice(0, 17),
  'epppprrpppgfppppe',
  'epprrfppgggfppppe',
  'errppfppppgfppppe',
  'eppppfpppppfppppe',
  'eeeeeeeeeeeeeeeee',
];
const COLORS = { p: '#F8EBC8', e: '#CFAE74', f: '#E8D3A0', r: '#8CC4E8', g: '#8DB85A' };
const TRAIL = [[2, 9], [3, 8], [5, 8], [6, 7], [6, 5], [7, 4], [9, 6], [11, 7], [12, 6]];   // its dots, from here to the honey
const CELL = [[13, 2], [14, 2], [12, 3], [13, 3], [14, 3], [15, 3], [13, 4], [14, 4]];
const W = MAP[0].length, H = MAP.length;

export default {
  label: 'Reads map',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(200, g);
    // The map in front of her: open (0..1) how far it's unfolded, turn (1 the right way up, -1 upside
    // down) how it's held, dots how many of the trail show, and lit when the honey does.
    const map = { kind: 'map', owner: me, open: 0, turn: -1, dots: 0, lit: 0, up: 0, alpha: 1 };
    map.drawFront = now => {
      const ctx = env.ctx, u = me.s, cy = me.y - me.jump - (4.5 + map.up) * u, half = map.open * W / 2, k = Math.abs(map.turn), flip = map.turn < 0;
      const cell = (c, r, color) => {
        const x = c - W / 2, y = (r - H / 2) * k;
        if (Math.abs(x + 0.5) > half) return;
        ctx.fillStyle = color;
        // Upside down it's the same map turned right round.
        ctx.fillRect(Math.round(me.x + (flip ? -x - 1 : x) * u), Math.round(cy + (flip ? -y - k : y) * u), u, Math.ceil(k * u));
      };
      MAP.forEach((row, r) => [...row].forEach((ch, c) => cell(c, r, COLORS[ch])));
      TRAIL.slice(0, map.dots).forEach(([c, r]) => cell(c, r, '#D9473A'));
      if (map.lit) CELL.forEach(([c, r], i) => cell(c, r, Math.floor(now / 130) % CELL.length === i ? '#FFF3B0' : '#F5A81C'));
    };
    try {
      // Out it comes, unfolding, held up at both ends.
      props.add(map);
      Object.assign(p, { armL: 1.35, armR: 1.35 });
      await animate(420, g, t => { map.open = t; });
      p.eyes = 'down';
      for (const e of ['left', 'right', 'down', 'center']) { p.eyes = e; await wait(380, g); }
      // Something's wrong with it. Round it goes, and round again.
      const around = async () => {
        const from = map.turn;
        await animate(260, g, t => { map.turn = from * Math.cos(Math.PI * t) || 0.05; });
        map.turn = -from;
      };
      await around();
      for (const e of ['left', 'right', 'down']) { p.eyes = e; await wait(300, g); }
      await around();
      p.eyes = 'left'; await wait(520, g);
      await around();
      p.eyes = 'down'; await wait(420, g);
      // There. The way shows itself, dot by dot.
      for (let k = 1; k <= TRAIL.length; k++) {
        map.dots = k;
        p.eyes = k < 4 ? 'left' : k < 7 ? 'down' : 'right';
        await wait(130, g);
      }
      map.lit = 1;
      p.eyes = 'wide';
      pulse(me, 'stretch');
      const t0 = clockNow();
      fx.star(me.x + 5 * s, me.y - 9 * s, 520);
      await say(g, 'Aha!', 900);
      await wait(Math.max(0, 1200 - (clockNow() - t0)), g);
      // She folds it up, and she's off that way, nearly.
      p.eyes = 'center';
      await animate(320, g, t => { map.open = 1 - t; });
      props.delete(map);
      Object.assign(p, { armL: 'side', armR: 'side' });
      setShape(me, 'side', 'side', 1);
      await wait(300, g);
      p.variant = 'call'; chirp(me, 2);
      await animate(320, g, t => { p.tail = 0.5 * Math.sin(2 * Math.PI * t); });
      await wait(260, g);
    } finally {
      props.delete(map);
      Object.assign(p, { armL: 'side', armR: 'side', variant: null, eyes: 'center', tail: 0 });
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
