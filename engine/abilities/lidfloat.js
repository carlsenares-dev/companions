// A loose lid skitters under him. On arrival he kicks it back onto the bin.
import { animate, env, easeOut } from '../core.js';
import { props } from '../stage.js';
import { LID, CAN_H, canProp, lidOn, clatter } from './trashcan.js';
import { everyFrame } from './footing.js';
import { drawTurned } from './weapons.js';
import { letDown } from './letdown.js';

export default {
  label: 'Loose lid',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let roll = 1, can;
    const lid = { owner: me, kind: 'lid', draw(now) {
      const ctx = env.ctx, s = me.s;
      ctx.save();
      ctx.translate(Math.round(me.x + roll * 14 * s), Math.round(me.y - me.jump));
      ctx.rotate(me.rot + roll * 4);
      drawTurned(LID, 0, 3.5 * s, s, 0, null, now);   // (in one piece: square by square its seams would show)
      ctx.restore();
    } };
    return letDown(spot, g, from, {
      opens: 300, sink: 26, sway: [9, 1550],
      frame({ t, open, swing, fell, left }) {
        if (!open) return;
        props.add(lid);
        roll = 1 - easeOut(fell ? open : Math.min(1, t / 300));
        me.rotAround = 'feet';
        me.rot = -0.34 * swing;
        me.jump = (3 + 2 * swing ** 2) * me.s;
        p.armL = 1.1 + swing; p.armR = 1.1 - swing;
        p.eyes = left < 14 ? 'down' : swing > 0 ? 'left' : 'right';
      },
      async lands(g) {
        if (!props.delete(lid)) return;
        const s = me.s, side = -me.face;
        can = canProp(me, null, me.x + side * 15 * s);
        me.jump = 3 * s;
        Object.assign(can.lid, { dx: -side * 15, dy: CAN_H });
        const follow = everyFrame(g, () => { can.x = me.x + side * 15 * s; can.y = me.y; });
        p.eyes = side > 0 ? 'right' : 'left';
        await animate(340, follow, t => {
          me.jump = (3 * (1 - t) + 5 * Math.sin(Math.PI * t)) * s;
          can.lid.dx = -side * 15 * (1 - easeOut(t));
          can.lid.dy = CAN_H * (1 - t) - 6 * Math.sin(t * Math.PI / 2);
          can.lid.angle = side * 5 * t * t;
        });
        can.lid.angle -= side * 2 * Math.PI;
        await lidOn(follow, can);
        await clatter(follow, can, false);
      },
      clean() { props.delete(lid); props.delete(can); },
    });
  },
};
