// Reading, as the goddess of wisdom does. She drives her spear into the ground behind her, turns
// side-on and holds up a scroll, which unrolls in her hand: lines of writing, or now and then a
// battle plan, arrows sweeping round a line of foes. She reads, nodding along, then it comes to
// her: her eyes go wide and a spark of light over her helmet; she rolls the scroll up again,
// pleased with herself, and takes up her spear.
//
// It needs block arms and a spear among its own items (weapons.js).

import { wait, animate, chance } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { plantSpear, pullSpear, holdAt, fist } from './weapons.js';
import { sparkle } from './starlight.js';

const COLORS = { R: '#B08A5E', r: '#7A5A38', P: '#F4E8C8', p: '#E2D2AA', i: '#4A3424', I: '#8A6A4A', a: '#C8322E', b: '#2F5FA8' };
// The scroll held up and open, facing you: its rollers at top and bottom, then what's on it.
const ROLLER = 'rRRRRRRr';
const PAGES = {
  text: ['.PPPPPP.', '.PiIiiP.', '.PPPPPP.', '.PiiIiP.', '.PPPPPP.', '.PIiiPP.', '.PPPPPP.'],
  plan: ['.PPPPPP.', '.PbPaaP.', '.PbaPPP.', '.PbPPaP.', '.PbPaaP.', '.PPPPPP.', '.PPPPPP.'],
};
const ROWS = PAGES.text.length;

// The scroll as a prop in front of her: in her hand (its top roller there), open `open` rows.
function scrollProp(me, page) {
  const s = me.s, sc = { kind: 'scroll', owner: me, alpha: 1, open: 0, x: 0, y: 0 };
  sc.drawFront = now => {
    const n = Math.round(sc.open), rows = [ROLLER, ...page.slice(0, n), ROLLER];
    const px = rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 4, r, COLORS[ch]]])));
    blit(px, sc.x, sc.y, s, now, null);
  };
  props.add(sc);
  return sc;
}

export default {
  label: 'Reads scroll',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    const dir = Math.random() < 0.5 ? 1 : -1;
    setShape(me, 'normal', 'front');
    await wait(200, g);
    let stuck = null, sc = null;
    try {
      stuck = await plantSpear(g, -dir * 9);
      // Side-on, the scroll up in front of her, and open it unrolls.
      setShape(me, 'side', 'side', dir);
      await wait(220, g);
      const hold = () => { const f = fist(me); return { x: f.x + dir * 3.5 * s, y: f.y - 4.5 * s }; };
      sc = scrollProp(me, chance(0.35) ? PAGES.plan : PAGES.text);
      await animate(260, g, t => { holdAt(me, 1.5 * t, Math.PI / 2); Object.assign(sc, hold()); });
      p.eyes = 'down';
      await animate(420, g, t => { sc.open = t * ROWS; Object.assign(sc, hold()); });
      // She reads, nodding along.
      await animate(2400, g, t => {
        me.rot = dir * 0.035 * Math.max(0, Math.sin(t * Math.PI * 6));
        Object.assign(sc, hold());
      });
      me.rot = 0;
      // Then it comes to her.
      p.eyes = 'wide';
      pulse(me, 'stretch');
      const top = me.bbox ? me.bbox.t : me.y - 15 * s;
      fx.star(me.x, top - 2 * s, 520);
      sparkle(me, me.x, top - 2 * s, 6, 3);
      await wait(600, g);
      // She rolls it up, pleased with herself.
      p.eyes = 'closed';
      await animate(320, g, t => { sc.open = (1 - t) * ROWS; Object.assign(sc, hold()); });
      await animate(220, g, t => { holdAt(me, 1.5 * (1 - t), Math.PI / 2); Object.assign(sc, hold()); sc.alpha = 1 - t; });
      props.delete(sc); sc = null;
      Object.assign(p, { armR: 'side', wrist: 0, eyes: 'center' });
      setShape(me, 'normal', 'front');
      await wait(250, g);
      await pullSpear(g, stuck); stuck = null;
    } finally {
      if (sc) props.delete(sc);
      if (stuck) props.delete(stuck);
      Object.assign(p, { armR: 'side', wrist: 0, grip: null, eyes: 'center' });
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
