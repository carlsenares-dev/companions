import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { hatOn } from '../outfits.js';
import { shift } from '../pixels.js';

const BACK = { col: 0, row: 0, rows: [
  'GG........GG',
  'GGG......GGG',
  'GGGGGGGGGGGG',
  'GGGGGGGGGGGG',
  'GGGGGGGGGGGG',
  'GGGllGGllGGG',
  'GGGGGllGGGGG',
  'gGGggggggGGg',
] };

// Leave the wings, breast and feet facing us. Only the top eight rows turn.
function turned(me, rig, now, side) {
  const design = me.look.design || me.design, { body } = design;
  const rear = { ...design, body: { ...body, eyes: { ...body.eyes, at: [] } } };
  const head = buildCompanion(side ? design : rear, {
    ...me.pose, ...me.shapes[side ? 'side' : 'normal'], face: side || 1, view: side ? 'side' : 'front',
    patch: side ? null : BACK, eyeColors: me.look.eyes, extra: me.look.extra, outfit: { head: hatOn(me, me.look.wear) },
    armL: 'none', armR: 'none', legs: 'none', blink: false,
  }, now);
  const rows = 8;
  const px = shift(head.px.filter(([, r]) => r < head.top + rows), 0, rig.top - head.top);
  if (side) {
    // The bill projects past the cheek.
    const tip = side > 0 ? 5 : -6, c = tip - side, r = rig.top + 6;
    const edge = px.find(([col, row]) => col === c && row === r);
    px.push([tip, rig.top + 5, '@Y'], edge || [c, r, '@O']);
  }
  return [{ px }, ...rig.layers.map(layer => layer.of || layer.limb ? layer : {
    px: layer.px.filter(([, r]) => r >= rig.top + rows),
  })];
}

export default {
  label: 'Owl turn',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { face, target, view, veil } = me;
    const { sit, eyes, variant } = p;
    const profile = side => { me.veil = (rig, now) => turned(me, rig, now, side); };
    try {
      Object.assign(p, { sit: false, variant: null, eyes: 'up' });
      setShape(me, 'normal', 'front');
      await wait(800, g);
      p.eyes = face < 0 ? 'left' : 'right';
      await wait(900, g);
      p.eyes = 'center';
      profile(face);
      await wait(2000, g);
      profile(0);
      await wait(2300, g);
      profile(-face);
      await wait(2000, g);
      me.veil = veil;
      p.eyes = 'closed';
      await wait(900, g);
      p.eyes = eyes;
      await wait(650, g);
    } finally {
      Object.assign(me, { target, view, face, veil });
      Object.assign(p, { sit, eyes, variant });
    }
  },
};
