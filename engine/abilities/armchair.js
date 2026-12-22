// Dozing in an armchair, his hat for a nightcap: a big green wingback armchair rises up behind him in
// a twinkle, he hops up into it, folds his hands on his belly and nods off, his head bobbing slowly as
// he breathes. Waking, he hops down and the armchair sinks away again. For one larger than he is the
// chair is larger too: its arms beside it, its back above it.

import { env, wait, animate, rand, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, fitArt } from '../pixels.js';
import * as fx from '../particles.js';
import { EMPTY, designOf } from './weapons.js';

// The armchair from the front, its bottom middle at (0, 0): green velvet (G, its shade g and sheen
// h), gold piping (Y) and wooden feet (W, w). Its seat is SEAT of its pixels up.
const ART = [
  '......gGGGGGGGGGGGGGg......',
  '.....gGGhGGGGGGGGGGhGg.....',
  '....gGGhGGGGGGGGGGGGhGg....',
  '..ggGGhGGGGGGGGGGGGGGhGgg..',
  '.gGGGGhGGGGGGGGGGGGGGhGGGg.',
  '.gGGGGhGGGGGGGGGGGGGGGGGGg.',
  '.gGGGGGGGGGGGGGGGGGGGGGGGg.',
  '.gGGGgGGGGGGGGGGGGGGGgGGGg.',
  '.gGGGgGGGGGGGGGGGGGGGgGGGg.',
  '.gGGGgGGGGGGGGGGGGGGGgGGGg.',
  '.gGGGgGGGGGGGGGGGGGGGgGGGg.',
  'YYYYYgGGGGGGGGGGGGGGGgYYYYY',
  'GGGGGYgGGGGGGGGGGGGGgYGGGGG',
  'GhGGGYgGGGGGGGGGGGGGgYGGhGG',
  'GhGGGYYYYYYYYYYYYYYYYYGGhGG',
  'GhGGGYGGGGGGGGGGGGGGGYGGhGG',
  'GhGGGYGGGGGGGGGGGGGGGYGGhGG',
  'gGGGGYYYYYYYYYYYYYYYYYGGGGg',
  'ggggggggggggggggggggggggggg',
  '.WW.....................WW.',
  '.ww.....................ww.',
];
const COLORS = { G: '#2E6B45', g: '#1E4A30', h: '#3F8A5C', Y: '#E8B84A', W: '#7A4A26', w: '#5A3418' };
const SEAT = 6;                  // how high he sits (his pixels)
const SITTER = 20;               // up to this wide and tall it's the chair as it's drawn
// Its size for `me`, and its pixels at that size.
function sizeFor(me) {
  const { bw, bh } = me.shapes.normal;
  return { w: ART[0].length + Math.round(Math.max(0, bw - SITTER) * 1.5), h: ART.length + Math.round(Math.max(0, bh - SITTER) * 2.5) };
}
const pxOf = ({ w, h }) => fitArt(ART, w, h, { row: 8 }).flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - (w >> 1), r - h, COLORS[ch]]])));
const FOLD = -0.55;              // his hands folded on his belly (an arm's angle in from hanging down)
const SPARKLE = ['#FFFFFF', '#FFF3B0', '#FFE27A'];
const chairs = new WeakMap();    // his armchair, while he dozes in it

// The armchair behind him as a prop, risen `up` (0..1) out of the ground.
function chairProp(me, x, y) {
  const size = sizeFor(me), px = pxOf(size), c = { kind: 'armchair', owner: me, x, y, up: 0, alpha: 1, size };
  c.draw = now => {
    const s = me.s, ctx = env.ctx;
    ctx.save();
    ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, c.y + 1e5); ctx.clip();
    blit(px, c.x - s / 2, c.y + (1 - c.up) * size.h * s, s, now, null);
    ctx.restore();
  };
  props.add(c);
  return c;
}

// A hop straight up or down from h0 to h1 (his pixels over his feet).
async function hop(g, h0, h1) {
  const me = g.me, s = me.s;
  await animate(320, g, t => { me.jump = (h0 + (h1 - h0) * t) * s + Math.sin(Math.PI * t) * 3 * s; });
  me.jump = h1 * s;
}

export default {
  label: 'Dozes in an armchair',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      standHere(me);
      setShape(me, 'normal', 'front');
      await wait(200, g);
      // Up rises his armchair behind him, in a twinkle.
      const chair = chairProp(me, me.x, me.y);
      chairs.set(me, chair);
      for (let k = 0; k < 3; k++) fx.star(me.x + rand(-1, 1) * (chair.size.w / 2 - 1.5) * s, me.y - rand(4, chair.size.h - 1) * s, 480);
      await animate(900, g, t => { chair.up = easeOut(t); });
      chair.up = 1;
      // Up into it, and he settles down, hands folded on his belly.
      await hop(g, 0, SEAT);
      p.sit = true;
      snapShape(me);
      await wait(250, g);
      Object.assign(p, { armsFront: true, grip: designOf(me).body.arms?.grip ? EMPTY : null });   // (whatever he carries, put away)
      await animate(400, g, t => { p.armL = p.armR = FOLD * easeOut(t); });
      p.eyes = 'closed';
      await wait(400, g);
    },
    // His head bobs slowly as he breathes.
    sleeping(me, now) { me.bob = Math.round((1 + Math.sin(now / 800)) * 0.5 * me.s); },
    // His z's rise beside his hat.
    zeds: me => ({ x: me.x + 7 * me.s, y: (me.bbox ? me.bbox.t : me.y - 30 * me.s) + 4 * me.s }),
    async wakeUp(g) {
      const me = g.me, p = me.pose, chair = chairs.get(me);
      me.bob = 0;
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', sit: false, grip: null });
      await hop(g, me.jump / me.s, 0);
      me.jump = 0;
      setShape(me, 'normal', 'front');
      if (chair) {
        await animate(800, g, t => { chair.up = 1 - easeInOut(t); });
        props.delete(chair);
      }
      chairs.delete(me);
    },
  },
};
