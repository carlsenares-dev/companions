import { env, animate, wait, easeInOut } from '../core.js';
import { standHere, setShape, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { drawTape, turnReels } from './tapereels.js';
import { drawTurned } from './weapons.js';
import { pencil } from './doodle.js';

const crank = pencil(3).map(([c, r, color]) => [c, r + 3, color]);

export default {
  label: 'Pencil wind',
  size: 'small',
  idle: async g => {
    const { me } = g;
    standHere(me);
    const { pose: p, target, reelTurn, jump } = me, { eyes, swap } = p;
    const tape = { kind: 'slack', owner: me, out: 0, alpha: 0, drawFront() {
      const { s, x, y } = me, { ctx } = env;
      const slot = pointOf(me, [4, 9]);
      const row = Math.round((slot.y - y) / s - 0.5);
      const points = [];
      for (let i = 0; i <= 20; i++) {
        const a = i * Math.PI / 20;
        points.push([Math.round(-0.5 - 3.5 * Math.cos(a)) * s,
          Math.round(row - (1 + row) * tape.out * Math.sin(a)) * s]);
      }
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      drawTape(me, points, 0);
      drawTape(me, points.map(([c, r]) => [c, r - s]), 270);
      ctx.restore();
    } };
    const tool = { kind: 'pencil', owner: me, alpha: 0, turns: 0, drawFront(now) {
      const q = pointOf(me, [11, 6]);
      drawTurned(crank, q.x, q.y + me.s / 2, me.s, tool.turns * Math.PI * 2, null, now);
    } };
    props.add(tape);
    props.add(tool);
    try {
      setShape(me, 'normal');
      p.eyes = 'down';
      // The loop props it up just enough for the eraser to clear the ground.
      await animate(1600, g, t => { tape.alpha = tape.out = easeInOut(t); me.jump = Math.round(3 * tape.out * me.s); });
      await wait(600, g);
      await animate(1000, g, t => { tool.alpha = easeInOut(t); });
      for (let i = 0; i < 3; i++) {
        await animate(2050, g, t => {
          const turns = i + easeInOut(t);
          turnReels(me, (turns - tool.turns) * 4);
          tool.turns = turns;
          tape.out = 1 - turns / 3;
          tape.alpha = Math.min(1, tape.out * 3);
          me.jump = Math.round((1 + 2 * tape.out) * me.s);
        });
        await wait(400, g);
      }
      p.eyes = 'closed';
      await animate(1200, g, t => { tool.alpha = 1 - easeInOut(t); });
      await animate(750, g, t => { me.jump = me.s * (1 - easeInOut(t)); });
    } finally {
      props.delete(tool);
      props.delete(tape);
      Object.assign(p, { eyes, swap });
      Object.assign(me, { target, reelTurn, jump });
    }
  },
};
