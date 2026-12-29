// Night falls over Dino now and then, as in its game when the score climbs: pixel by pixel it
// turns to its night colors (its "night" skin, a light dino), a
// crescent moon comes up over it and stars twinkle around it. It looks up at them for a while,
// blinking, and then day comes back the same way and the sky fades. Already in its night skin,
// it's a spell of day that comes over it instead; in a skin drawn its own way (Fossil, Cactus)
// only the sky changes.
//
// The night is only how it's drawn for a while: its skin and settings stay as they are, and a new
// skin chosen meanwhile simply ends it.

import { clockNow } from '../clock.js';
import { wait, animate, rand, hash } from '../core.js';
import { setShape } from '../companion.js';
import { lookFor } from '../skins.js';
import { layOver, liesOn, takeOff } from '../look-over.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';

const TURN = 900;                 // ms the night (or the day) takes to come over it
const STAY = 5200;                // ms it stays
const MOON = '#E9C94F', STAR = ['#FFF2B0', '#F2D46A'];

// The crescent moon, its middle at (0, 0).
const MOON_PX = ['..MM', '.MM.', 'MM..', 'MM..', 'MM..', 'MM..', '.MM.', '..MM']
  .flatMap((row, r) => [...row].flatMap((ch, c) => (ch === 'M' ? [[c - 2, r - 4, MOON]] : [])));
// A star twinkling: a little cross at its brightest, a dot in between, now and then gone.
function starPx(k, now) {
  const phase = (now / 900 + k * 0.37) % 1, color = STAR[k % 2];
  if (phase < 0.15) return [];
  return phase < 0.55 ? [[0, -1, color], [-1, 0, color], [0, 0, color], [1, 0, color], [0, 1, color]] : [[0, 0, color]];
}

// The sky over it: the moon rising and the stars around it, `alpha` to fade it.
function sky(me) {
  const s = me.s, back = -me.face, stars = Array.from({ length: 6 }, (_, k) => ({ dx: rand(-20, 20), dy: rand(-32, -18), k }));
  const o = { kind: 'nightsky', owner: me, alpha: 0, rise: 0 };
  o.draw = now => {
    blit(MOON_PX, me.x + back * 11 * s, me.y - (18 + 9 * o.rise) * s, s, now, null);
    for (const st of stars) blit(starPx(st.k, now), me.x + st.dx * s, me.y + st.dy * s, s, now, null);
  };
  props.add(o);
  return o;
}

export default {
  label: 'Night falls',
  size: 'medium',
  async idle(g) {
    const me = g.me;
    let k = 0;
    // Drawn in the other colors where the change has reached (each pixel at a moment of its own);
    // what an outfit adds in colors of its own (a birthday cake) stays as it is.
    const night = { make(own, design) {
      const { palette, art } = design.body, drawn = !!own.design?.body && own.design.body.art !== art;
      const other = drawn ? own : lookFor(design, own.key === 'night' ? 'original' : 'night');
      const known = tag => tag[0] !== '@' || tag === '@main' || tag.slice(1) in palette, look = Object.create(own);
      look.color = (tag, c, r, now, ink) => (hash(c + 90, r + 90, 7) < k && known(tag) ? other : own).color(tag, c, r, now, ink);
      return look;
    } };
    layOver(me, night);
    const o = sky(me);
    try {
      await animate(TURN, g, t => { k = t; o.alpha = t; o.rise = t; });
      // It looks up at the sky (turned toward the moon), and blinks now and then.
      setShape(me, 'side', 'side', -me.face);
      const t0 = clockNow();
      while (clockNow() - t0 < STAY && liesOn(me, night)) {
        await wait(rand(900, 1600), g);
        me.pose.blink = true; await wait(130, g); me.pose.blink = false;
      }
      await animate(TURN, g, t => { k = 1 - t; o.alpha = 1 - t; });
    } finally {
      props.delete(o);
      me.pose.blink = false;
      takeOff(me, night);
    }
    setShape(me, 'normal', 'front');
  },
};
