// The Scarecrow's way to somewhere far. He has only to stretch out his arms: three little birds come, take him by the sleeves and the tip
// of his hat, and carry him over. They let go a little too early. He lands in a heap, and sorts himself out.

import { animate, clamp, clockNow, easeInOut, easeOut, env, isCurrent, lerp, wait } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { KINDS, birdPx } from './birds.js';
import { onSpot, placeOn, settingOff } from './footing.js';
import { cheers, inOrder, puts, sheds, sortsHimself } from './strawparts.js';

const DROP = 11, TALL = 24;                      // how high over the place they let go of him, and how high he and the birds are (his pixels)
const HELD = [[-8.5, -7.5], [8.5, -7.5], [1.5, 0]];       // where they have hold of him: both hands (his pixels from his feet, arms up) and the top of his hat
const BEAT = 80;

// A place on him, turned with him.
function on(me, [c, r]) {
  r ||= me.rig?.hatTop ?? -17;
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot), s = me.s;
  return { x: me.x + (c * cos - r * sin) * s, y: me.y - me.jump + (c * sin + r * cos) * s };
}

// The three of them: coming (k 0 to 1), holding on, or off again (k 0 to 1), each to its own side.
function flock(me) {
  const kinds = ['bluebird', 'sparrow', 'chick'].map(k => KINDS[k]), ways = [-1, 1, 1];
  const o = { kind: 'flock', owner: me, k: 0, phase: 'comes', left: null,
    // They stay in the air where they let go of him.
    letsGo() { o.left = HELD.map(at => on(me, at)); o.phase = 'goes'; o.k = 0; },
    drawFront(now) {
      const s = me.s;
      for (let i = 0; i < 3; i++) {
        const way = ways[i], q = o.left?.[i] ?? on(me, HELD[i]), away = o.phase === 'holds' ? 0 : o.phase === 'comes' ? 1 - easeOut(clamp(o.k * 1.3 - i * 0.15, 0, 1)) : clamp(o.k * 1.2 - i * 0.1, 0, 1) ** 2;
        if (away >= 1) continue;
        const x = q.x + way * away * (38 + 5 * i) * s, y = q.y - away * (26 - 6 * i) * s, face = o.phase === 'comes' ? -way : o.phase === 'goes' ? way : me.face;
        env.ctx.globalAlpha = away > 0.75 ? (1 - away) * 4 : 1;
        blit(birdPx(Math.floor(now / BEAT + i * 0.6) % 2 ? 'up' : 'down', face, kinds[i]), x, y, s, now, null);
      }
      env.ctx.globalAlpha = 1;
    } };
  props.add(o);
  return o;
}

export default {
  label: 'Birds carry him',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || me.face || 1, stood = placeOn(from, me.x, me.y);
    let birds = null;
    try {
      await settingOff(g, from, stood, async onIt => {
        setShape(me, 'normal', 'front');
        p.eyes = 'up';
        me.face = dir;
        birds = flock(me);
        await animate(820, onIt, t => { birds.k = t; const k = easeInOut(clamp(t * 1.6, 0, 1)); p.armL = p.armR = lerp(1.57, 2.1, k); });
        birds.phase = 'holds';
        sheds(me, me.x - 8 * s0, me.y - 9 * s0, 2, 8); sheds(me, me.x + 8 * s0, me.y - 9 * s0, 2, 8);
        // They pull. He gets longer, and then he is off the ground.
        setShape(me, 'stretch', 'front');
        p.eyes = 'wide';
        await wait(300, onIt);
      });
      me.moving = true;
      setShape(me, 'normal', 'front');
      const a = { x: me.x, y: me.y }, far = Math.hypot(end.x - a.x, end.y - a.y), arch = clamp(far * 0.16, 7 * s0, 24 * s0), start = clockNow();
      const limp = k => {
        const t = (clockNow() - start) / 1000;
        me.rot = 0.09 * Math.sin(t * 3.1) + dir * 0.1 * Math.sin(Math.PI * k);
        p.legTurns = [0.4 * Math.sin(t * 4.3), 0.4 * Math.sin(t * 4.3 - 0.9)];
        p.nod = 0.7 * Math.sin(t * 2.3);
        p.armL = 2.1 + 0.12 * Math.sin(t * 6); p.armR = 2.1 + 0.12 * Math.sin(t * 6 + 2);
      };
      await animate(clamp(750 + far / s0 * 9, 1000, 2400), g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t), over = end.y - DROP * s1, y = lerp(a.y, over, k) - arch * 4 * k * (1 - k);
        me.x = lerp(a.x, end.x, k);
        // (Never higher than all of them show, unless the place itself is.)
        me.y = Math.max(y, Math.min(TALL * s1, a.y, over));
        me.s = t > 0.5 ? s1 : s0;
        limp(t);
        p.eyes = t < 0.25 ? 'wide' : t < 0.8 ? 'center' : 'down';
      });
      // There. Well, nearly.
      birds.letsGo();
      const x0 = me.x, high = me.y - end.y, gone = animate(1000, g, t => { birds.k = t; });
      gone.catch(() => {});
      const r0 = me.rot;
      p.eyes = 'wide'; p.legs = 'kick';
      await animate(clamp(Math.sqrt(Math.abs(high) / s1) * 75, 160, 300), g, t => { end = spotPoint(me, spot) || end; me.x = lerp(x0, end.x, t); me.y = end.y + high * (1 - t * t); me.rot = lerp(r0, dir * 0.5, t); });
      Object.assign(me, { x: end.x, y: end.y, rot: 0, s: s1 });
      Object.assign(p, { armL: 'side', armR: 'side', legTurns: null, nod: 0 });
      const there = onSpot(g, spot);
      await sortsHimself(there);
      p.eyes = 'closed';
      await animate(460, there, t => { cheers(me, t); me.jump = 2.5 * s1 * 4 * t * (1 - t); });
      me.jump = 0;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      await gone;
      await wait(140, there);
    } finally {
      props.delete(birds);
      if (p.variant) puts(me, null);
      inOrder(g);
      if (isCurrent(g)) me.jump = 0;
    }
  },
};
