// Almost too late. One bell takes the weight while the little wings beat furiously.
import { animate, clamp, easeInOut, lerp, wait } from '../core.js';
import { pointOf } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { birds, DOORS } from './latecuckoo.js';
import { letDown, fallen, fallTime } from './letdown.js';

export default {
  label: 'Cuckoo catch',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let out = 0, perched = false;
    const bird = { owner: me, kind: 'cuckoo', drawFront(now) {
      const door = pointOf(me, [6, 10]), bell = pointOf(me, [9, 0]), s = me.s;
      if (out < 0.8) blit(DOORS[Math.min(2, Math.floor(12 * out))], door.x - s / 2, door.y - s / 2, s, now, null);
      const u = clamp((out - 0.16) / 0.84, 0, 1);
      if (!u) return;
      const x = lerp(door.x, bell.x, u) + 10 * s * Math.sin(Math.PI * u);
      const top = Math.min(bell.y - s / 2, me.y + me.rig.hatTop * s);
      const y = lerp(door.y + 3 * s, top, easeInOut(u));
      const wings = Math.floor(now / 70) % 2 ? birds.up : birds.down;
      if (u === 1) {
        const grip = [];
        for (let r = -2; r * s < bell.y - top; r++) {
          for (const c of [-1, 1]) grip.push([c, r, r <= 0 ? '#C9741A' : '@H']);
        }
        blit(grip, x, y, s, now, me.look);
      }
      blit(perched ? birds.messy : wings, x, y, s, now, null);
    } };
    return letDown(spot, g, from, {
      flight({ height, pace }) {
        const last = Math.min(6, height / 3), catchAt = fallTime(height - last, pace);
        return { duration: catchAt + 0.86, at(t) {
          const age = t - catchAt;
          if (age > -0.5) {
            out = Math.min(1, 1 + age * 2);
            props.add(bird);
          }
          if (age < 0) return { down: fallen(t, pace), open: 0 };
          const dip = Math.sin(Math.PI * Math.min(1, age / 0.36));
          const down = height - last + last * (0.62 * dip + Math.max(0, age - 0.36) / 0.5);
          return { down, open: 1 };
        } };
      },
      frame({ open }) {
        p.eyes = open ? 'up' : 'wide';
        p.armL = p.armR = open ? 'side' : 'up';
        p.legs = open ? 'stand' : 'spread';
      },
      async lands(g) {
        if (out < 1) return;
        perched = true;
        p.eyes = 'up';
        await wait(340, g);
        perched = false;
        await animate(470, g, t => { out = 1 - t; });
        await wait(90, g);
      },
      clean: () => props.delete(bird),
    });
  },
};
