// Final (Clack): it saves a page. "final". Out it comes again, one more little thing, and in with it. "final 2". Out
// it comes again. "final 2 new". "REALLY final". Its eyes fall shut, and out comes the page once more, by itself.

import { env, wait, animate, lerp, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import { openUp, snapShut, shutter, mouthOf } from './diskparts.js';

// File names stay as they are in every language.
const NAMES = ['final', 'final 2', 'final 2 new', 'REALLY final'];
const PAGE = ['WWWWWe.', 'WWWWWee', 'W-----W', 'WWWWWWW', 'W---WWW', 'WWWWWWW', 'W-----W', 'WWWWWWW', 'WWWWWWW'];
const INK = { W: '#FFFFFF', e: '#C9D3E0', '-': '#9AA7B8' };

// The page: x, y (its middle), k (its size, 0..1), marks: what has been added to it.
function page(me) {
  const prop = { kind: 'diskpage', owner: me, x: 0, y: 0, k: 0, marks: 0, done: () => props.delete(prop), drawFront() {
    const u = me.s * prop.k, ctx = env.ctx, w = PAGE[0].length, h = PAGE.length;
    if (u < 0.3) return;
    const L = Math.round(prop.x - w * u / 2), T = Math.round(prop.y - h * u / 2);
    const cell = (c, r, color) => { ctx.fillStyle = color; const x = Math.round(L + c * u), y = Math.round(T + r * u); ctx.fillRect(x, y, Math.round(L + (c + 1) * u) - x, Math.round(T + (r + 1) * u) - y); };
    PAGE.forEach((row, r) => [...row].forEach((ch, c) => { if (INK[ch]) cell(c, r, INK[ch]); }));
    // Red pencil, a little more every time.
    const red = [[1, 4], [2, 4], [3, 4], [5, 3], [5, 4], [1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [4, 1], [3, 1]];
    for (const [c, r] of red.slice(0, prop.marks * 3)) cell(c, r, '#E5483F');
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Saves it as final, and again',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const sheet = page(me), side = Math.random() < 0.5 ? -1 : 1, held = () => ({ x: me.x + side * 13 * s, y: me.y - 7 * s });
    const fly = (ms, out) => animate(ms, g, t => { const a = mouthOf(me), b = held(), k = out ? t : 1 - t; sheet.x = lerp(a.x, b.x, k); sheet.y = lerp(a.y, b.y, k) - Math.sin(k * Math.PI) * 5 * s; sheet.k = 0.2 + 0.8 * k; });
    const aside = side > 0 ? 'right' : 'left';
    try {
      p.eyes = aside;
      for (const [i, name] of NAMES.entries()) {
        const quick = 1 - i * 0.14;
        shutter(me, 3);
        await fly(420 * quick, true);
        shutter(me, 0);
        p.eyes = aside;
        await wait(480 * quick, g);
        // One more little thing.
        if (i) { for (let k = 0; k < 2; k++) { const y = sheet.y; sheet.marks = i - 1 + (k + 1) / 2; await animate(130, g, t => { sheet.y = y + Math.sin(t * Math.PI * 2) * s * 0.6; }); } sheet.marks = i; await wait(180 * quick, g); }
        await openUp(g, 120);
        await fly(300 * quick, false);
        sheet.k = 0;
        await snapShut(g);
        p.eyes = i === NAMES.length - 1 ? 'closed' : 'center';
        await say(g, name, i === NAMES.length - 1 ? 1100 : 760);
      }
      await wait(700, g);
      // By itself: its shutter opens, and there it is again.
      for (const n of [1, 0, 1, 2, 3]) { shutter(me, n); await wait(110, g); }
      p.eyes = 'wide';
      await fly(520, true);
      p.eyes = aside; await wait(620, g);
      p.eyes = 'up'; await wait(520, g);
      p.eyes = 'closed'; await wait(260, g);
      await fly(260, false);
      sheet.k = 0;
      await snapShut(g);
      await wait(520, g);
    } finally {
      sheet.done();
      if (isCurrent(g)) { shutter(me, 0); p.eyes = 'center'; }
    }
  },
};
