// A little hut (the hut on chicken legs broods): it sits down like a hen, wiggles, waits... and gets
// up to have a look. An egg! It rocks, it cracks, and out comes a tiny hut on chicken legs of its
// own, window lit and all. It patters off, once this way ("Peep!"), once that way, until the big one
// lowers itself again and the little one runs under it, where it's warm.

import { clockNow } from '../clock.js';
import { wait, animate, clamp } from '../core.js';
import { cast, setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { bubbleOf, saying } from '../speech.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { settle, getUp, wiggle, puff, legsTo } from './hutparts.js';

const EGG = ['..w..', '.www.', '.wwwv', 'wRwRv', 'wwwwv', '.vvv.'];
const CRACK = [[2, 0], [2, 1], [1, 2], [2, 3]];
const CHICK = ['....k..', '..SSK..', '.YYyYY.', 'YyYYyYY', '.LGGGL.', '.LgggL.', '.xxxxx.'];
const EYES = [[2, 4], [4, 4]];
const LEAVE = 17;                // how far it runs to either side (its pixels)

// The egg, then the little hut, its feet at (dx, 0) from the big one's middle, in the big one's colors.
function broodProp(me) {
  const it = { kind: 'littlehut', owner: me, what: 'egg', dx: 0, up: 0, rock: 0, crack: false, steps: 0, face: 1, blink: false };
  it.drawFront = now => {
    const s = me.s, color = (k, c, r) => me.look.color('@' + k, c, r, now), px = [];
    if (it.what === 'egg') {
      EGG.forEach((row, r) => [...row].forEach((k, c) => { if (k !== '.') px.push([c - 2 + (r < 3 ? it.rock : 0), r - 6, color(k, c, r)]); }));
      if (it.crack) for (const [c, r] of CRACK) px.push([c - 2 + (r < 3 ? it.rock : 0), r - 6, color('x', c, r)]);
    } else {
      const flip = c => (it.face < 0 ? 3 - c : c - 3), k2 = Math.floor(it.steps) % 2;
      CHICK.forEach((row, r) => [...row].forEach((k, c) => { if (k !== '.') px.push([flip(c), r - 9 - k2, color(k, c, r)]); }));
      if (!it.blink) for (const [c, r] of EYES) px.push([flip(c), r - 9 - k2, color('x', c, r)]);
      // Two thin legs, one up when it runs.
      for (const [c, up] of [[-1, k2], [1, 1 - k2]]) {
        px.push([c, -2 - k2, color('Z', 0, 0)]);
        if (!up || !it.steps) px.push([c, -1, color('z', 0, 0)]);
      }
    }
    blit(px, me.x + it.dx * s, me.y - it.up * s, s, now, null);
  };
  props.add(it);
  return it;
}

// It runs to dx (the big one's pixels from its middle), feet pattering.
async function run(g, it, dx, ms) {
  const from = it.dx;
  it.face = Math.sign(dx - from) || it.face;
  await animate(ms, g, t => { it.dx = from + (dx - from) * t; it.steps = 1 + t * ms / 70; });
  it.steps = 0;
}

// The little one says it itself: the bubble sits over its own roof.
async function peep(g, it) {
  const me = g.me, s = me.s;
  const bubble = bubbleOf({ alpha: 1, get bbox() { const x = me.x + it.dx * s; return { l: x - 3 * s, r: x + 4 * s, t: me.y - 10 * s, b: me.y }; } }, saying('Peep!'));
  bubble.owner = me;                                       // gone with the rest of it when it's interrupted
  props.add(bubble);
  await animate(140, g, t => { bubble.alpha = t; });
  await wait(750, g);
  await animate(160, g, t => { bubble.alpha = 1 - t; });
  props.delete(bubble);
}

export default {
  label: 'Baby house',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    // How far it can run to either side: on its surface, and not into anyone.
    const q = baseOf(me.anchor).geom();
    if (!q) return;
    const room = dir => {
      let to = Math.min(LEAVE, ((dir > 0 ? q.x2 - me.x : me.x - q.x1) / s) - 4);
      for (const o of cast) if (o !== me && o.alpha > 0 && Math.abs(o.y - me.y) < 12 * s && Math.sign(o.x - me.x) === dir) to = Math.min(to, Math.abs(o.x - me.x) / s - 11);
      return clamp(to, 0, LEAVE);
    };
    let it = null;
    try {
      await settle(g, 460);
      p.eyes = 'closed';
      await wiggle(g, 800);
      await wait(500, g);
      p.eyes = 'wide';
      me.jump = s;
      await wait(120, g);
      me.jump = 0;
      await wait(420, g);
      // Up, on its toes: an egg.
      it = broodProp(me);
      p.eyes = 'down';
      await getUp(g);
      for (const n of [5, 6, 7, 8]) { legsTo(me, n); await wait(60, g); }
      await wait(520, g);
      for (const [k, crack] of [[3, false], [3, true]]) {
        for (let i = 0; i < k; i++) { it.rock = i % 2 ? 1 : -1; await wait(90, g); it.rock = 0; await wait(70, g); }
        it.crack = true;
        if (crack) break;
        await wait(380, g);
      }
      // Out it comes.
      const shell = [me.look.color('@w', 0, 0, clockNow()), me.look.color('@v', 0, 0, clockNow())];
      fx.burst(me.x, me.y - 3 * s, s, shell, 14, 12, 50, 520);
      it.what = 'hut';
      p.eyes = 'wide';
      await animate(260, g, t => { it.up = 4 * 3 * t * (1 - t); });
      it.up = 0;
      it.blink = true; await wait(110, g); it.blink = false;
      const [first, second] = room(1) >= room(-1) ? [1, -1] : [-1, 1];
      for (const dir of [first, second]) {
        const to = room(dir) * dir;
        if (Math.abs(to) < 4) continue;
        p.eyes = dir > 0 ? 'right' : 'left';
        await run(g, it, to, 80 + Math.abs(to - it.dx) * 34);
        await animate(220, g, t => { it.up = 4 * 2 * t * (1 - t); });
        it.up = 0;
        if (dir === first) await peep(g, it);
        await wait(160, g);
      }
      // Under it, where it's warm.
      p.eyes = 'down';
      await run(g, it, 0, 80 + Math.abs(it.dx) * 34);
      await wait(200, g);
      const down = settle(g, 420);
      down.catch(() => {});
      await wait(300, g);
      props.delete(it); it = null;
      await down;
      p.eyes = 'closed';
      await wiggle(g, 500, 0.04);
      const top = me.bbox?.t ?? me.y - 17 * s;
      fx.heart(me.x, top - 2 * s, s);
      puff(me, { n: 4 });
      await wait(700, g);
      await getUp(g);
    } finally {
      if (it) props.delete(it);
      me.jump = 0; me.rot = 0;
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
    }
    await wait(250, g);
  },
};
