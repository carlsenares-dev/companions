import { animate, wait, easeInOut, lerp } from '../core.js';
import { standHere, setShape } from '../companion.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import { blit } from '../pixels.js';
import { roomierSide } from './endsof.js';

const note = NOTES[0].map(([i, j]) => [i, j, j >= 3 ? '#D47622' : '#FFA735']);
const shade = note.filter(([, j]) => j >= 3).map(([i, j]) => [i, j + 1, '#96531D']);

export default {
  label: 'Hums',
  size: 'small',
  idle: async g => {
    const { me } = g;
    standHere(me);
    const { pose: p, target } = me, { eyes, armL, armR, armsFront, pace, variant } = p;
    const side = roomierSide(me);
    const hum = { kind: 'hum', owner: me, alpha: 0, rise: 0, draw(now) {
      const { x, y, s } = me;
      const at = x + (side > 0 ? 5 : -8) * s;
      const top = y - (12 + Math.round(5 * hum.rise)) * s;
      blit(shade, at, top, s, now);
      blit(note, at, top, s, now);
    } };
    props.add(hum);
    const stroke = a => { p.armR = p.armL = a; };
    try {
      setShape(me, 'normal');
      p.eyes = 'down';
      p.pace = 0;
      p.armsFront = true;
      const rest = me.design.body.arms.rest;
      await animate(1300, g, t => stroke(lerp(rest, -2.1, easeInOut(t))));
      p.eyes = 'closed';
      for (let i = 0; i < 3; i++) {
        await animate(2500, g, t => {
          hum.rise = easeInOut(t);
          hum.alpha = Math.sin(Math.PI * t);
          stroke(lerp(-2.1, -0.55, easeInOut(Math.min(1, t * 1.4))));
          // The ends curl up again as soon as they're combed.
          p.variant = t > 0.62 ? 'sway' : null;
        });
        if (i < 2) await animate(900, g, t => stroke(lerp(-0.55, -2.1, easeInOut(t))));
      }
      await wait(600, g);
      p.eyes = 'down';
      await animate(850, g, t => stroke(lerp(-0.55, rest, easeInOut(t))));
    } finally {
      props.delete(hum);
      Object.assign(p, { eyes, armL, armR, armsFront, pace, variant });
      me.target = target;
    }
  },
};
