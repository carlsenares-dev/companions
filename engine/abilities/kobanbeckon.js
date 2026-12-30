// A single porcelain hinge. The hand curls in, holds, then returns more slowly.
import { animate, clockNow, easeInOut, env, lerp, wait, stoppable } from '../core.js';
import { handPoint, setShape } from '../companion.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { calm, clearOf } from '../pointer.js';
import { target } from '../pointer-moves.js';
import { GOLD, glints } from './gilded.js';

const REST = 2.55, CURL = 2.22;
const COIN = sprite(['..hgg..', '.hgggo.', 'hggnggo', 'hgnhggo', 'gggngoo', '.ggooo.', '..ooo..'].join('\n'),
  { h: GOLD[4], g: GOLD[3], n: GOLD[2], o: GOLD[1] }, -3, -3);
const RIM = sprite(['.h.', 'hgo', 'hgo', 'hgo', 'hgo', 'hgo', '.o.'].join('\n'),
  { h: GOLD[4], g: GOLD[3], o: GOLD[1] }, -1, -3);
const FLAT = sprite(['.hhhgg.', 'ogggggo', '.ooooo.'].join('\n'),
  { h: GOLD[4], g: GOLD[3], o: GOLD[1] }, -3, 0);
const napAt = new WeakMap();

export function coin(me, whole = false) {
  const o = { kind: 'kobanCoin', owner: me, x: me.x, y: me.y, size: 1, turn: 0, alpha: 0, drawFront(now) {
    const s = Math.max(1, Math.round(o.size * me.s)), { x, y } = o.at?.() ?? o;
    const art = o.flat ? FLAT : Math.abs(Math.cos(o.turn)) < 0.48 ? RIM : COIN;
    if (o.roll) {
      const { ctx } = env;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y));
      ctx.rotate(o.roll);
      blit(art, -s / 2, -s / 2, s, now, null);
      ctx.restore();
    } else blit(art, whole ? x : x - s / 2, y - (o.flat ? 1 : 0.5) * s, s, now, null);
  } };
  props.add(o);
  return o;
}

export const curl = t => REST - (REST - CURL) * easeInOut(t);
export function paw(me, angle) {
  me.pose.armL = me.pose.armR = angle ?? 'side';
}
export const pawTip = me => handPoint(me, me.view === 'side' ? 'R' : 'L');
export async function beckon(g, beat = 1) {
  try {
    await animate(160 * beat, g, t => paw(g.me, curl(t)));
    await wait(110 * beat, g);
    await animate(300 * beat, g, t => paw(g.me, curl(1 - t)));
  } finally { paw(g.me); }
}

export default {
  label: 'Beckons',
  sleep: {
    async fallAsleep(g) {
      setShape(g.me, 'normal', 'front');
      await beckon(g, 1.6);
      await beckon(g, 2.2);
      await wait(220, g);
      napAt.set(g.me, clockNow());
    },
    sleeping(me, now) {
      me.pose.breath = false;
      const t = (now - (napAt.get(me) ?? now)) % 2350;
      const k = t < 340 ? t / 340 : t < 530 ? 1 : Math.max(0, 1 - (t - 530) / 480);
      paw(me, curl(k * 0.7));
    },
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - 17 * me.s }),
    async wakeUp(g) {
      napAt.delete(g.me);
      paw(g.me);
      await wait(220, g);
      await beckon(g, 0.8);
    },
  },
  pointer: {
    size: 'medium',
    again: [45, 70],
    async play(g, { shown }) {
      const me = g.me, at = target(me, shown);
      if (!at) return;
      const s = me.s, dx = at.x - me.x, dy = at.y - me.y + 10 * s;
      const d = Math.hypot(dx, dy), clear = clearOf(me) + 2 * s;
      if (d < clear * 2) return;
      const reach = Math.min(d - clear, 22 * s) / d;
      const run = stoppable(g, () => !shown && (!calm() || !target(me)));
      const token = coin(me);
      try {
        await beckon(run);
        const tip = pawTip(me);
        token.size = 0.45;
        token.x = me.x + dx * reach;
        token.y = me.y - 10 * s + dy * reach;
        glints(token.x, token.y, s, 2, 1);
        const { x, y } = token;
        await animate(740, run, t => {
          paw(me, curl(Math.sin(Math.PI * t)));
          token.alpha = Math.min(1, t * 5);
          token.x = lerp(x, tip.x, easeInOut(t));
          token.y = lerp(y, tip.y, t) - 4 * s * Math.sin(Math.PI * t);
          token.turn = t * Math.PI * 3;
        });
        glints(tip.x, tip.y, s, 3, 1);
        token.alpha = 0;
        await wait(300, run);
      } finally {
        paw(me);
        props.delete(token);
      }
    },
  },
};
