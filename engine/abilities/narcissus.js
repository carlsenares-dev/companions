// The narcissus (Persephone), her big one: the flower the earth grew to lure her, the day it opened
// under her. She kneels and touches the ground, a glimmer runs off along it, and just past the pest
// a wondrous narcissus springs up, taller than she is, its blossoms glowing. The pest is drawn to
// it, as she was. Then the ground shakes, the earth splits open under it with the glow of the
// underworld far below, and down it falls; the earth slams shut over it. The narcissus lets its
// petals go and sinks back into the ground.
//
// The flower is in her blooms' colors (blossoms.js). In a duel it comes up beside the other, the earth
// opens under that one, and it's stuck in there up to its eyes, until the earth slams shut and squeezes it
// out again. From afar.

import { env, wait, animate, lerp, clamp, rand, pick, paced, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { miteTo } from '../acts.js';
import { hopBack, pinned, onSurfaceOf } from './weapons.js';
import { bloomOf, petals, blitRaw } from './blossoms.js';
import { grab, homeOf, inside, sizeOf, throwOut, upToEyes } from './caught.js';

// The narcissus: three blossoms on a tall stem, white petals round a yellow cup, its foot at the
// bottom middle (column 6).
const FLOWER = [
  '.....I.I.....',
  '....IICII....',
  '.I.I.ICI.I.I.',
  'IICII.v.IICII',
  '.ICI..v..ICI.',
  '..v...v...v..',
  '...v..v..v...',
  '....v.v.v....',
  '.....vVv.....',
  '......Vv.....',
  '..VV..vV.....',
  '...VV.Vv..V..',
  '....VVvV.VV..',
  '......VvVV...',
  '......vV.....',
  '......Vv.....',
];
const CELLS = FLOWER.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 6, r - FLOWER.length, ch]])));
const HEADS = [[0, -15], [-4, -13], [4, -13]];          // its blossoms' middles
const DIRT = ['#8C7B6B', '#6E5F51', '#A89584'];
const DEEP = ['#0B0910', '#1A1020'], GLOW = ['#E0304A', '#8A1428', '#FF7A4A'];

// In a duel, the chasm open under the other one: down it goes and is stuck, only its eyes still out, looking about. The earth
// slams shut, once, twice, and squeezes it out. over(): the narcissus goes meanwhile. (Nobody in it: it shuts, and that's that.)
async function squeezed(g, mite, chasm, hole, over) {
  const me = g.me, s = me.s;
  let it = null;
  const slam = (ms, to) => animate(ms, g, t => { chasm.open = lerp(1, to, t * t); });
  try {
    if (grab(mite)) {
      const home = homeOf(mite), s0 = mite.s, F = mite.foe, { h } = sizeOf(F), far = upToEyes(F);
      let deep = 0, shake = 0;
      it = inside(me, mite, now => { const q = hole(); return { x: q.x + shake * s, y: q.y + (deep - h / 2) * s0, s: s0, rot: 0.07 * Math.sin(now / 60), clip: { l: -1e5, t: -1e5, r: 1e5, b: q.y }, pose: { eyes: Math.floor(now / 170) % 2 ? 'left' : 'right' } }; });
      await animate(260, g, t => { deep = far * t * t; });
      fx.burst(hole().x, hole().y, s, DIRT, 10, 10, 30, 360);
      const gone = over();
      gone.catch(() => {});
      for (let k = 0; k < 2; k++) {
        await slam(90, 0.62);
        for (const x of [1, -1, 0]) { shake = x; await wait(35, g); }
        await animate(90, g, t => { chasm.open = lerp(0.62, 1, t); deep = far - 2 * Math.sin(Math.PI * t); });
      }
      props.delete(it);
      const out = throwOut(g, mite, home, { from: { x: hole().x, y: hole().y + (far - h / 2) * s0, s: s0 }, s: s0, ms: 420, high: 11 });
      out.catch(() => {});
      await slam(120, 0);
      props.delete(chasm);
      fx.burst(hole().x, hole().y - s, s, DIRT, 14, 13, 40, 380);
      pulse(me, 'sideSquash');
      await out;
      mite.down();
      await gone;
    } else {
      await wait(160, g);
      await slam(160, 0);
      props.delete(chasm);
      await over();
    }
  } finally { if (it) props.delete(it); }
}

export default {
  label: 'Magic flower',
  range: 'far',
  async attack(g0, mite) {
    const duel = !!mite.foe, g = duel ? paced(g0, 0.6) : g0;
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, colors = bloomOf(me);
    const wide = duel ? Math.ceil(sizeOf(mite.foe).w / 2 * mite.s / s) : 0;       // (the other one: half of it, her pixels)
    const at = pinned(mite, onSurfaceOf(mite, duel ? mite.foe.x + dir * ((wide + 6) * s + hopBack(mite)) : mite.x + dir * 8 * s, 4 * s));      // where the narcissus comes up, past the pest
    let hole = null;                                                                 // where the earth opens: under the pest, once it's come
    const flower = { kind: 'narcissus', owner: me, alpha: 1, grow: 0, shed: false, draw(now) {
      const q = at(), shown = Math.ceil(FLOWER.length * flower.grow), sway = Math.round(Math.sin(now / 400) * 0.6 * flower.grow);
      const px = CELLS.filter(([, r, ch]) => r >= -shown && !(flower.shed && ch !== 'V'))       // (shed: only its stem is left)
        .map(([c, r, ch]) => [c + (r < -9 ? sway : 0), r, colors[ch]]);
      blitRaw(px, q.x - s / 2, q.y, s, now);
    } };
    const chasm = { kind: 'chasm', owner: me, alpha: 1, open: 0, drawFront(now) {
      const k = chasm.open;
      if (k <= 0.02) return;
      const q = hole(), w = Math.round(Math.max(6, wide + 1) * k), px = [];
      for (let c = -w - 1; c <= w + 1; c++) {
        if (Math.abs(c) > w) { px.push([c, -1, DIRT[Math.abs(c) % 3]]); continue; }      // its lips, pushed up
        const d = Math.min(9, Math.max(1, Math.round((w - Math.abs(c) + 1) * 1.2 * k)));
        for (let r = 0; r < d; r++) px.push([c, r, r === d - 1 && d > 2 ? GLOW[Math.floor(now / 90 + c) % 2] : DEEP[r % 2]]);
      }
      blitRaw(px, q.x - s / 2, q.y, s, now);
      // The glow of the underworld welling up out of it, fading as it rises.
      const ctx = env.ctx, a = ctx.globalAlpha;
      for (let r = 1; r <= 9; r++) {
        ctx.globalAlpha = a * 0.45 * k * (1 - r / 10);
        ctx.fillStyle = GLOW[r % 2];
        const half = Math.max(1, w - Math.floor(r / 3));
        ctx.fillRect(Math.round(q.x - (half - 0.5) * s), Math.round(q.y - r * s), (2 * half - 1) * s, s);
      }
      ctx.globalAlpha = a;
      if (Math.random() < 0.4 * k) fx.emit({ kind: 'square', x: q.x + rand(-w, w) * s, y: q.y, vx: rand(-2, 2) * s, vy: -rand(6, 14) * s, life: rand(250, 450), size: rand(0.35, 0.6), color: pick(GLOW), shrink: true, fade: 0.9 });
    } };
    try {
      // She kneels and lays her hand on the ground; a glimmer runs off along it.
      setShape(me, 'side', 'side', dir);
      await wait(200, g);
      p.eyes = dir > 0 ? 'right' : 'left';
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      await animate(260, g, t => { p.armR = lerp(0, 1.2, easeOut(t)); });
      const h = handPoint(me, 'R'), y0 = me.y;
      await animate(clamp(Math.abs(at().x - h.x) / (110 * s), 0.2, 0.6) * 1000, g, t => {
        const x = lerp(h.x, at().x, t), y = lerp(y0, at().y, t);
        fx.emit({ kind: 'square', x, y: y - s, vy: -rand(2, 6) * s, life: rand(260, 420), size: rand(0.4, 0.7), color: pick([colors.I, colors.C, colors.V]), shrink: true, fade: 0.95 });
      });
      // The narcissus springs up, its blossoms glowing.
      props.add(flower);
      fx.burst(at().x, at().y, s, DIRT, 8, 8, 30, 340);
      await animate(700, g, t => { flower.grow = easeOut(t); });
      for (const [c, r] of HEADS) fx.star(at().x + c * s, at().y + r * s, 520);
      setShape(me, 'side', 'side', dir);
      p.armR = 'side';
      // The pest is drawn to it.
      const lure = miteTo(g, mite, at().x - dir * 3 * s, 900);      // (nobody walks in a duel)
      lure.catch(() => {});
      await animate(duel ? 300 : 900, g, t => {
        if (Math.random() < 0.35) { const [c, r] = pick(HEADS); fx.emit({ kind: 'square', x: at().x + (c + rand(-1.5, 1.5)) * s, y: at().y + (r + rand(-1.5, 1.5)) * s, vy: -rand(2, 5) * s, life: 500, size: 0.4, color: pick([colors.C, '#FFFFFF']), fade: 0.9 }); }
      });
      await lure;
      // The ground shakes, and the earth splits open under it.
      hole = pinned(mite, duel ? mite.foe.x : mite.x);
      const q0 = hole();
      fx.burst(q0.x, q0.y, s, DIRT, 12, 12, 40, 420);
      props.add(chasm);
      await animate(260, g, t => { chasm.open = easeOut(t); me.bob = Math.round(Math.sin(t * 40) * 0.5 * s); });
      me.bob = 0;
      // The narcissus lets its petals go and sinks away.
      const over = async () => {
        flower.shed = true;
        for (const [c, r] of HEADS) petals(me, at().x + c * s, at().y + r * s, { n: 5, vx: dir * 4, vy: -3, spread: 6, fall: 8, colors: [colors.I, colors.C] });
        await animate(500, g, t => { flower.grow = 1 - easeInOut(t); });
      };
      if (duel) { await squeezed(g0, mite, chasm, hole, over); return; }
      mite.hit = 1;
      // Down it falls.
      mite.ledge = null;
      const my = mite.y;
      await animate(520, g, t => {
        mite.y = my + 5 * s * t * t;
        mite.alpha = 1 - clamp((t - 0.3) / 0.6, 0, 1);
      });
      mite.alive = false;
      props.delete(mite);
      // The earth slams shut over it.
      await animate(200, g, t => { chasm.open = 1 - t * t; });
      props.delete(chasm);
      fx.burst(q0.x, q0.y - s, s, DIRT, 10, 10, 40, 380);
      pulse(me, 'sideSquash');
      await wait(300, g);
      await over();
    } finally {
      props.delete(flower); props.delete(chasm);
      me.bob = 0;
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
