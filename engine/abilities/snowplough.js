// A dog in the snow: nose down, rump up, and through it like a plough, with more and more of it before its nose and its tail
// going. It comes up with a white beard, very pleased with itself, until the beard tickles: ah... ah... CHOO, and it's gone.

import { wait, animate, clamp, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { strike, onFeet } from './catposes.js';
import { cellPoint } from './heads.js';
import { wagFront } from './headtilt.js';
import { lumpPx, snowOn, snowUnder } from './insnow.js';
import { settleDown, shake, snowBurst } from './snowdive.js';

const FAR = 34, NEAR = 14;       // how far it goes, and the least that is worth it, its pixels
const NOSE = 10;                 // how far before its middle its nose is, down in front
const PUSHES = 4;                // so often it pushes with its hind legs
const MOST = 14;                 // how wide what it pushes along gets; its middle is so much of that before its nose
const BEFORE = 0.3;
const BEARD = 9;                 // units of snow that stay on its face

const art = (rows, colors, c0, r0) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c + c0, r + r0, colors[ch]]])));
const WHITE = { W: '#FFFFFF', w: '#E6EFFA', b: '#C6D8EE' };
// Around the tip of its nose at (0, 0): from the front a moustache, a beard down to its chest and two brows; side-on what of it shows.
const FRONT = art(['.WW.....WW.', '...........', '...........', '...........', '...........', '.WWW...WWW.', 'WWWWW.WWWWW', 'wWWWWWWWWWw', '.WWWWWWWWW.', '.wWWWWWWWw.', '..wWWWWWw..', '...bwWwb...'], WHITE, -5, -5);
const SIDE = art(['...WW', '.....', '.....', 'WWWWW', 'WWWWW', 'wWWWW', '.wWW.', '..bw.'], WHITE, -3, -1);

function beard(me) {
  const body = (me.look.design || me.design).body, side = me.view === 'side', { x, y } = cellPoint(me, (side ? body.side : body).nose);
  return [[side ? SIDE : FRONT, x - me.s / 2, y - me.s / 2]];
}

export default {
  label: 'Ploughs through the snow',
  async snow(g) {
    const { me } = g, { s, pose: p } = me, snow = snowUnder(g), face = me.face || 1, room = d => snow.room(d, FAR * s, NOSE + MOST * (BEFORE + 0.5) + 1);
    const dir = snow && [face, -face].find(d => room(d) >= NEAR * s);
    if (!dir) return false;
    // The snow of a Show me without any reaches from its nose to a little past where it stops: `way` of that is behind it.
    const far = room(dir), whole = far / s + 9, heap = snow.heap(me.x), rest = way => { heap.w = whole - way / s; heap.off = dir * (NOSE * s + way + heap.w * s / 2); };
    let on = null, units = 0, gone = 0;
    const nose = () => me.x + dir * NOSE * s;
    // What it pushes along lies on top of the snow that is still before it.
    const load = { kind: 'load', owner: me, w: 0, get x() { return nose() + dir * load.w * s * BEFORE; }, get y() { return me.y - (heap ? 2 * s : snow.above(load.x + dir * 3 * s)); }, drawFront(now) {
      if (load.w >= 3) blit(lumpPx(Math.round(load.w), load.w > 7 ? 4 : 3), load.x, load.y, s, now, null);
    } };
    try {
      // Oh, all that snow!
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      if (heap) animate(420, g, t => { rest(0); heap.w *= easeInOut(t); }).catch(() => {});
      await wagFront(g, 650);
      p.eyes = 'center';
      onFeet(me, dir);
      await wait(120, g);
      strike(me, 'bow', dir);
      await animate(380, g, t => { p.tail = 0.4 * Math.sin(t * 13); });
      // And off it goes.
      props.add(load);
      snow.wades(3);
      const start = snow.at(nose());
      let next = 0;
      const ms = 700 + far / s * 28;
      await animate(ms, g, t => {
        const push = Math.sin(2 * Math.PI * PUSHES * t), way = far * clamp(t - 0.5 * push / (2 * Math.PI * PUSHES), 0, 1);
        snow.foot.by(dir * way);
        units += snow.dig(start().x + dir * gone, start().x + dir * way, { to: 1.2 });
        gone = way;
        me.rot = dir * 0.03 * push;
        p.tail = 0.5 * Math.sin(t * ms / 45);
        load.w = 3 + (MOST - 3) * Math.min(1, way / (18 * s));
        if (heap) rest(way);
        if (t * ms > next) {
          next += 90;
          snowBurst(nose() + dir * 3 * s, me.y - 4 * s, s, 3, 0.75);
          const over = Math.max(0, units - 16);
          if (over > 0) { units -= over; snow.fling(over, nose(), { dir, far: [2, 10], high: [5, 10], n: 4, y: me.y - 4 * s }); }
        }
      });
      me.rot = 0;
      await animate(260, g, t => { p.tail = 0.5 * Math.sin(t * 6); });
      // Up again. What a beard!
      snow.wades(1);
      const kept = Math.min(BEARD, units), left = heap?.w;
      if (heap) animate(500, g, t => { heap.w = left * (1 - t); }).catch(() => {});
      snow.strew(units - kept, nose() - 3 * s, nose() + 5 * s);
      on = snowOn(me, () => beard(me));
      props.delete(load);
      onFeet(me, dir);
      snowBurst(nose(), me.y - 4 * s, s, 8, 0.7);
      await wait(280, g);
      setShape(me, 'normal', 'front');
      await wagFront(g, 1050);
      // It tickles. Ah... ah...
      p.eyes = 'up';
      await wait(300, g);
      p.eyes = 'closed';
      for (const [up, down] of [[260, 170], [300, 0]]) { setShape(me, 'stretch'); await wait(up, g); if (down) { setShape(me, 'normal'); await wait(down, g); } }
      // ... choo!
      const { x, y } = cellPoint(me, me.design.body.nose);
      setShape(me, 'normal');
      pulse(me, 'squash');
      props.delete(on);
      snow.fling(kept, x, { y: y + 2 * s, n: 22, far: [3, 20], high: [1, 9], size: [0.6, 1.3] });
      await animate(160, g, t => { me.jump = -0.6 * s * (1 - t); });
      me.jump = 0;
      p.eyes = 'wide';
      await wait(420, g);
      p.eyes = 'center';
      await shake(g, 460);
    } finally {
      settleDown(me);
      p.variant = null;
      props.delete(load);
      if (heap) props.delete(heap);
      if (on) props.delete(on);
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
