import { animate, easeInOut, wait } from '../core.js';
import { setShape, snapShape, standHere } from '../companion.js';
import { inkAt } from '../ink.js';

function openMouth(body) {
  const key = 'front.talk', mouth = body.variants.talk.art[7];
  return {
    col: 5, row: 7,
    rows: [mouth[5] + 'mmm', 'm' + mouth[6] + 't' + mouth[7]],
    inks: [[inkAt(body, key, 5, 7), '.', '.', '.'], [undefined, inkAt(body, key, 6, 7), undefined, inkAt(body, key, 7, 7)]],
  };
}

export default {
  label: 'Late yawn',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    const { target } = me, { eyes, variant, patch } = p;
    try {
      setShape(me, 'normal', 'front');
      const normal = me.target;
      const stretch = t => {
        me.target = { ...normal, bw: normal.bw - Math.round(t), bh: normal.bh + Math.round(3 * t) };
      };
      p.eyes = 'up';
      await animate(1700, g, t => stretch(Math.sin(Math.PI * t / 2)));
      await animate(1150, g, t => stretch(1 - easeInOut(t)));
      p.eyes = 'center';
      await wait(2400, g);
      // The mouth gets the message late.
      p.eyes = 'sleep';
      p.variant = 'talk';
      await wait(720, g);
      p.patch = openMouth((me.look.design || me.design).body);
      await animate(2500, g, t => stretch(0.52 * Math.sin(Math.PI * t)));
      p.patch = patch;
      await wait(650, g);
      p.variant = variant;
      await wait(750, g);
    } finally {
      Object.assign(p, { eyes, variant, patch });
      me.target = target;
      snapShape(me);
    }
  },
};
