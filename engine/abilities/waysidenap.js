// A traveller's nap: his bag down, his staff leaning beside him, and his short cloak drawn
// round his knees. His ankle wings rest. Waking, he folds it back and picks up his gear.
import { wait, animate } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { EMPTY, itemProp, onSurface } from './weapons.js';

const naps = new WeakMap();
const CLOAK = ['..PPPPP..', '.PPPPPPp.', 'PPpPPPPpd', 'PpPPpPPpd', '.pppddpp.'];
export default {
  label: 'Naps wrapped in his traveller\'s cloak',
  sleep: {
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - 19 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      me.rot = 0;
      setShape(me, 'normal', 'front');
      await wait(180, g);
      const gear = [];
      try {
        p.grip = EMPTY;
        const staff = itemProp(me, 'caduceus', { x: onSurface(me, me.x + 9 * s), y: me.y - 3.5 * s, angle: 0.15 });
        const bag = itemProp(me, 'bag', { x: onSurface(me, me.x - 6 * s), y: me.y - s });
        // His sleeping place may move with its window; his travel gear stays beside him.
        for (const [item, dx, dy] of [[staff, 9, -3.5], [bag, -6, -1]]) {
          const draw = item.draw;
          item.draw = now => {
            item.x = onSurface(me, me.x + dx * me.s); item.y = me.y + dy * me.s; item.s = me.s;
            draw(now);
          };
        }
        gear.push(staff, bag);
        await wait(260, g);
        Object.assign(p, { armL: 'crossed', armR: 'crossed', legs: 'none', sit: false });
        me.target = { ...me.shapes.normal, leg: 1, view: 'front', face: me.face };
        await wait(260, g); snapShape(me);
        const blanket = { kind: 'travellerCloak', redraw: 'calm', owner: me, open: 0, alpha: 1, drawFront(now) {
          const n = Math.round(blanket.open * CLOAK.length);
          const px = CLOAK.flatMap((row, r) => [...row].flatMap((ch, c) => ch === '.' || r >= n ? [] : [[c - 4, r - 5, '@' + ch]]));
          blit(px, me.x, me.y - (me.pose.breath ? 0.25 : 0) * me.s, me.s, now, me.look);
        } };
        props.add(blanket); gear.push(blanket);
        await animate(320, g, t => { blanket.open = t; });
        p.eyes = 'closed';
        naps.set(me, gear);
      } catch (e) {
        for (const item of gear) props.delete(item);
        p.grip = null;
        throw e;
      }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, gear = naps.get(me) || [], blanket = gear[2];
      try {
        p.eyes = 'wide';
        if (blanket) await animate(240, g, t => { blanket.open = 1 - t; });
        for (const item of gear) props.delete(item);
        Object.assign(p, { legs: 'stand', armL: 'side', armR: 'hold', grip: null });
        setShape(me, 'normal', 'front');
        await wait(280, g);
        p.armL = 'head';
        await wait(250, g);
      } finally {
        for (const item of gear) props.delete(item);
        naps.delete(me);
        Object.assign(p, { grip: null, armL: 'side', armR: 'side' });
      }
    },
  },
};
