// A nap in the old bed (a zombie): he lies down on his back, a small stone comes up behind his head
// with his z's cut into it, and he pulls a blanket of turf up to his chin. It rises and falls as he
// breathes, and one by one little daisies open on it. When he wakes he throws it off.
//
// The blanket and the stone are one prop, drawn over him (the stone behind), where he lies.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand, pick, clamp, easeOut, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { lieDown, getUp } from './snooze.js';

const TURF = { g: '#7DB865', G: '#5E9A4C', d: '#8A5A32', D: '#6A4122', w: '#FFFFFF', y: '#F6C445' };
const STONE = sprite(`
..sssssss..
.sSSSSSSSd.
sSSSSSSSSSd
sSzzzSSSSSd
sSSzSSSSSSd
sSzzzSzzzSd
sSSSSSSzSSd
sSSSSSzzzSd
sSSSSSSSSSd
gSSSSSSSSSd
gGgSSSSSGgG
`, { s: '#C9CDD6', S: '#A9AEBB', d: '#858B9B', z: '#5F6577', g: TURF.g, G: TURF.G }, -5, -11);
const DAISY = sprite('.w.\nwyw\n.w.', TURF, -1, -3);
const LONG = 10, FLOWERS = [3, 8, 5];                        // the blanket's length, and where its daisies open, in turn
const OPEN = 5200;                                           // ms from one daisy to the next
const HUMP = 9;                                              // how high it lies over him

// The blanket `n` of its pixels long from his feet, `h` high in the middle: turf on top, earth
// under it at its edge.
function turfPx(n, h) {
  const px = [];
  for (let c = 0; c < n; c++) {
    const up = Math.round(h * Math.min(1, 0.45 + 0.4 * Math.sqrt(c / 3), 0.5 + 0.4 * Math.sqrt(Math.max(0, LONG - c) / 3)));
    for (let r = 0; r < up; r++) {
      const top = up - 1 - r;
      px.push([c, -1 - r, r === 0 && up > 3 ? ((c * 3) % 5 ? TURF.d : TURF.D) : top === 0 || (c * 5 + r * 3) % 7 === 0 ? TURF.g : TURF.G]);
    }
    if (c % 3 === 1) px.push([c, -1 - up, TURF.g]);        // blades of grass
  }
  return px;
}

const beds = new WeakMap();
function makeBed(me) {
  const bed = { kind: 'gravebed', redraw: () => me.sleeping && 'calm', owner: me, stone: 0, cover: 0, t0: null };
  const face = me.face || 1, feet = () => me.x + face * me.shape.bh * 0.56 * me.s;     // his feet lie this way, his head the other
  bed.draw = now => {
    if (bed.stone <= 0) return;
    const ctx = env.ctx, s = me.s, x = me.x - face * 12 * s;
    ctx.save();
    ctx.beginPath(); ctx.rect(x - 9 * s, me.y - 14 * s, 18 * s, 14 * s); ctx.clip();
    blit(STONE, Math.round(x) - s / 2, me.y + (1 - bed.stone) * 11 * s, s, now, null);
    ctx.restore();
  };
  bed.drawFront = now => {
    const n = Math.round(bed.cover * LONG);
    if (n < 1) return;
    const s = me.s, h = HUMP + (me.sleeping && me.pose.breath ? 1 : 0), x = Math.round(feet());
    const px = turfPx(n, h);
    blit(face > 0 ? px.map(([c, r, t]) => [-1 - c, r, t]) : px, x + face * 2 * s, me.y, s, now, null);
    if (bed.t0 === null) return;
    FLOWERS.forEach((c, i) => {
      if (now - bed.t0 < (i + 1) * OPEN * 0.6) return;
      const sway = Math.floor(now / 700 + i) % 4 === 0 ? 1 : 0;
      blit(DAISY, x + face * (2 - c + (face > 0 ? -0.5 : 0.5)) * s + sway * s * 0.5, me.y - (h - 1) * s, s, now, null);
    });
  };
  props.add(bed);
  beds.set(me, bed);
  return bed;
}

function bits(me, x, n) {
  const s = me.s;
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + rand(-5, 5) * s, y: me.y - rand(1, 6) * s, vx: rand(-6, 6) * s, vy: -rand(4, 11) * s, g: 60 * s,
      life: rand(350, 560), size: rand(0.5, 0.9), color: pick([TURF.g, TURF.G, TURF.d]), fade: 1 });
  }
}

export default {
  label: 'Under a blanket of turf',
  sleep: {
    // The z's rise from his face.
    zeds: me => ({ x: me.x - me.face * 5 * me.s, y: me.y - 13 * me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s;
      await lieDown(g, 900);
      const bed = makeBed(me);
      bits(me, me.x - me.face * 10 * s, 5);
      await animate(420, g, t => { bed.stone = easeOut(t); });
      await wait(200, g);
      // Up to his chin.
      let next = 0;
      await animate(620, g, t => {
        bed.cover = easeInOut(t);
        if (clockNow() > next) { next = clockNow() + 90; bits(me, me.x + me.face * lerp(10, 0, t) * s, 1); }
      });
      bed.cover = 1; bed.t0 = clockNow();
    },
    async wakeUp(g) {
      const me = g.me, bed = beds.get(me);
      try {
        if (bed) {
          bits(me, me.x + me.face * 4 * me.s, 14);
          await animate(260, g, t => { bed.cover = 1 - easeOut(t); });
          bed.cover = 0;
          const stone = animate(420, g, t => { bed.stone = clamp(1 - t, 0, 1); });
          await stone;
        }
        await getUp(g);
      } finally {
        if (bed) { props.delete(bed); beds.delete(me); }
        Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
      }
    },
  },
};
