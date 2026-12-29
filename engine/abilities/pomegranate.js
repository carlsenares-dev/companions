// A pomegranate, for Persephone: in a swirl of petals a pomegranate appears in its hand, and it
// looks at it fondly (a heart rises: it's thinking of her). It breaks it open and eats six of the
// seeds, one by one, as she did (which is why she spends part of every year with him). Contented,
// it closes its eyes; at its feet a little flower blooms for a moment, spring in the underworld.
// Then the rest of the fruit goes up in a puff of its fire.
//
// For any companion with a hand to hold it in; the puff is its fire's (fire.js).

import { wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, pointOf, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { fireOf } from './fire.js';

const RED = { R: '#C8243C', r: '#8A1428', H: '#FF8A9A', c: '#6E1020', S: '#FF3355', P: '#F2E2C8', g: '#3E9A4A', G: '#6CC46A', Y: '#FFD54A', f: '#E8402A', F: '#FF7A4A' };
const art = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, RED[ch]]])));
export const FRUIT = art(['..c..', '.cRc.', 'RHRRR', 'RRRRr', '.rRr.']);   // (also brought by Cerberus: fetch.js)
const OPEN = art(['RSSR.RSSR', 'RSPR.RPSR', '.RR...RR.']);
// A pomegranate flower on its stem, growing: rows from the top, shown from the bottom up.
const FLOWER = ['.f.', 'fYf', 'FfF', '.g.', 'Gg.', '.g.'];
const PETALS = ['#FFB3C6', '#FFFFFF', '#FF8AA8'];
const SEEDS = 6;

export default {
  label: 'Eats fruit',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, fire = fireOf(me);
    if (!me.anchor || me.anchor.rest === 'lean') return;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    const k = Math.max(1, Math.round(s * 0.7));
    const fruit = { kind: 'pomegranate', owner: me, alpha: 1, look: null, drawFront(now) {
      if (!fruit.look) return;
      const h = handPoint(me, 'L'), px = fruit.look === 'open' ? OPEN : FRUIT, w = fruit.look === 'open' ? 9 : 5;
      blit(px, h.x - (w / 2) * k, h.y - (fruit.look === 'open' ? 3 : 5) * k - s / 2, k, now, null);
    } };
    const flower = { kind: 'flower', owner: me, alpha: 1, grow: 0, x: me.x - 8 * s, drawFront(now) {
      const rows = Math.round(FLOWER.length * flower.grow);
      if (!rows) return;
      const px = FLOWER.slice(FLOWER.length - rows).flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 1, r - rows, RED[ch]]])));
      blit(px, flower.x - k / 2, me.y, k, now, null);
    } };
    props.add(fruit); props.add(flower);
    try {
      // In a swirl of petals, a pomegranate in its hand.
      p.armL = 'hold'; p.eyes = 'left';
      await wait(250, g);
      const h0 = handPoint(me, 'L');
      await animate(500, g, t => {
        const a = t * 10, r = (1 - t) * 8 * s;
        fx.emit({ kind: 'square', x: h0.x + Math.cos(a) * r, y: h0.y - 3 * s + Math.sin(a) * r * 0.6, life: 260, size: rand(0.4, 0.7), color: pick(PETALS), fade: 0.9 });
      });
      fruit.look = 'whole';
      fx.burst(h0.x, h0.y - 3 * s, s, PETALS, 8, 6, 0, 360);
      fx.star(h0.x + s, h0.y - 5 * s, 420);
      await wait(400, g);
      // A fond look: it's thinking of her.
      fx.heart(me.x, me.bbox ? me.bbox.t : me.y - 17 * s, s);
      await wait(700, g);
      // It breaks it open.
      pulse(me, 'squash');
      fruit.look = 'open';
      const h = () => handPoint(me, 'L');
      fx.burst(h().x, h().y - 3 * s, s, [RED.S, RED.R, RED.P], 8, 7, 30, 340);
      await wait(350, g);
      // Six seeds, one by one.
      const mouth = () => pointOf(me, [5, 8]);
      for (let i = 0; i < SEEDS; i++) {
        const from = { x: h().x + rand(-3, 3) * s, y: h().y - 3 * s };
        p.eyes = 'left';
        await animate(260, g, t => {
          const m = mouth(), x = lerp(from.x, m.x, t), y = lerp(from.y, m.y, t) - Math.sin(Math.PI * t) * 6 * s;
          fx.emit({ kind: 'square', x, y, life: 20, size: 0.55, color: RED.S, fade: 1 });
        });
        p.eyes = 'center';
        pulse(me, 'stretch');
        await wait(i === SEEDS - 1 ? 300 : 160, g);
      }
      // Contented. Spring comes to the underworld for a moment.
      p.eyes = 'closed';
      await animate(700, g, t => { flower.grow = easeOut(t); });
      fx.burst(flower.x, me.y - 5 * s, s, PETALS, 6, 5, -4, 420);
      fx.heart(me.x, me.bbox ? me.bbox.t : me.y - 17 * s, s);
      await wait(1100, g);
      p.eyes = 'center';
      await animate(500, g, t => { flower.grow = 1 - easeInOut(t); });
      // The rest of the fruit goes up in a puff of its fire.
      const q = h();
      fruit.look = null;
      fx.burst(q.x, q.y - 3 * s, s, fire.slice(0, 4), 12, 9, -10, 420);
      p.armL = 'side';
      await wait(300, g);
    } finally {
      props.delete(fruit); props.delete(flower);
      Object.assign(p, { armL: 'side', eyes: 'center' });
    }
  },
};
