import { animate } from '../../engine/core.js';

export const name = 'hopwithfriend';
export const withAttack = (design, friend) => ({
  ...design, fight: { ...design.fight, with: { [friend]: name } },
});

export function hopWithFriend({ stand = 'beside', before = 640, after = 320, began, blows, frame, automatic = false, thrown, also } = {}) {
  return { together: {
    stand, thrown, also,
    async play(g, gF, targets, strike, others) {
      began?.(g, gF, targets, strike, others);
      const hop = (t, part) => {
        g.me.jump = 16 * g.me.s * Math.sin(Math.PI * t);
        gF.me.jump = 13 * gF.me.s * Math.sin(Math.PI * t);
        frame?.(g, gF, part, t, others);
      };
      try {
        await animate(before, g, t => hop(t, 'before'));
        if (!automatic) {
          const hit = targets.map(o => strike(o));
          blows?.(hit, strike(targets[0]));
        }
        await animate(after, g, t => hop(t, 'after'));
      } finally {
        g.me.jump = gF.me.jump = 0;
      }
    },
  } };
}
