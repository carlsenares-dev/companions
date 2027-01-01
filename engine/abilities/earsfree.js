import { animate, easeInOut, wait } from '../core.js';

const isHand = (cell, top) => cell[1] >= top + 6 && cell[1] <= top + 8 && /^@[Hh]$/.test(cell[2]);

function lowered(layers, rig, side, face, turn) {
  return layers.flatMap(layer => {
    const hands = layer.px?.filter(cell => isHand(cell, rig.top));
    if (!hands?.length) return [layer];
    const px = layer.px.flatMap(cell => {
      if (!isHand(cell, rig.top)) return [cell];
      const [c, r] = cell, row = r - rig.top;
      if (side) return [[c, r, row < 8 ? '@Y' : '@o']];
      if (Math.abs(c + 0.5) <= 4) return [[c, r, row === 8 ? '@S' : '@Y']];
      return [];
    });
    const limbs = (side ? [face] : [-1, 1]).map(dir => {
      const part = side ? hands : hands.filter(([c]) => Math.sign(c + 0.5) === dir);
      const left = Math.min(...part.map(([c]) => c)), top = rig.top + 6;
      const w = Math.max(...part.map(([c]) => c)) - left + 1;
      const pivot = [left + w / 2, top + 3];
      return { limb: { kind: 'arm', w, n: 3, pivot, ox: -w / 2, oy: -3, angle: -dir * turn,
        px: part.map(([c, r, tag, ink]) => [c - left, r - top, tag, ink]) } };
    });
    return [{ ...layer, px }, ...limbs];
  });
}

export default {
  label: 'Listens',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes, patch, pace } = p, { veil } = me;
    const body = (me.look.design || me.design).body, side = me.view === 'side';
    const art = side ? body.side : body;
    const calm = art.variants.calm.art;
    const mouth = art.art.map((row, r) => [...row].map((ch, c) => ch === 'M' ? calm[r][c] : undefined));
    let turn = 0;
    function settle(t) {
      const progress = easeInOut(t);
      turn = 1.65 * progress;
      p.patch = { col: 0, row: 0, rows: mouth.slice(0, 6 + Math.round(3 * progress)) };
    }
    try {
      p.pace = 0;
      me.veil = (rig, now) => {
        const layers = veil?.(rig, now) ?? rig.layers;
        return turn ? lowered(layers, rig, side, me.face, turn) : layers;
      };
      await wait(600, g);
      await animate(1650, g, settle);
      p.eyes = 'left';
      await wait(1150, g);
      p.eyes = 'right';
      await wait(1200, g);
      p.eyes = 'center';
      await wait(950, g);
      p.eyes = 'closed';
      await animate(1750, g, t => { turn = 1.65 + 0.21 * Math.sin(Math.PI * t); });
      p.eyes = eyes;
      await animate(2250, g, t => settle(1 - t));
      p.patch = patch;
      await wait(700, g);
    } finally {
      Object.assign(p, { eyes, patch, pace });
      me.veil = veil;
    }
  },
};
