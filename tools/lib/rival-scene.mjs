// Something two rivals have with each other, made for the tests (tools/duel-doors.test.mjs): the one that names it jumps over to the other one, turning and
// growing on the way, and is late; then both hop. It leaves nearly everything for the duel to put back, as a scene that is cut short does.
import { animate, wait } from '../../engine/core.js';
import { props } from '../../engine/stage.js';

export const rivalName = 'atlast';
export const asRivalOf = (design, other) => ({ ...design, fight: { ...design.fight, rivals: { [other]: rivalName } } });
export const green = () => '#33AA44';

// strikes: whom it hits, once over there ('owner', 'rival', or null). tidy: false, and it leaves both of them where and how they are at its end.
// began(g, gFoe), struck(cost), frame(g, gFoe, t), done(): what the test wants to know of it. hits(hit, me, foe): it strikes as the test says.
export const rivalScene = ({ ms = 1600, strikes = 'rival', apart, room, tidy = true, goesOn = 0, fails = false, began, hits, struck, frame, done } = {}) => ({
  label: 'At last',
  rivalry: {
    ms, apart, room,
    async play(g, gFoe, hit) {
      const { me } = g, foe = gFoe.me, from = me.x, { s } = me, thing = { owner: me, x: me.x, y: me.y, drawFront() {} };
      began?.(g, gFoe);
      props.add(thing);
      me.moving = foe.moving = true;
      me.pose.form = 'other';
      me.tint = foe.tint = green;
      await animate(ms / 2, g, t => {
        Object.assign(me, { x: from + (foe.x - from) * t, jump: 30 * me.s * Math.sin(Math.PI * t / 2), rot: 3 * t, rotAround: 'center', s: Math.round(s * (1 + t / 2)), alpha: 1 - 0.3 * t });
        foe.jump = 8 * foe.s * t;
        frame?.(g, gFoe, t / 2);
      });
      if (fails) throw new Error('It has gone wrong');
      const who = { owner: me, rival: foe }[strikes];
      if (hits) hits(hit, me, foe);
      else if (who) struck?.(hit(who));
      await wait(goesOn, g);
      await animate(ms / 2, gFoe, t => {
        if (tidy) Object.assign(me, { x: foe.x + (from - foe.x) * t, jump: 30 * me.s * Math.cos(Math.PI * t / 2), rot: 3 * (1 - t) });
        foe.jump = 8 * foe.s * (1 - t);
        frame?.(g, gFoe, 0.5 + t / 2);
      });
      done?.();
    },
  },
});
