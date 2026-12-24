// Camera shy (the Wolpertinger): nobody has ever quite seen one, and this is why. It sits about,
// thinking nobody's looking, when a camera's viewfinder closes in on it: corners that hunt for the
// focus, a little red light. It freezes, eyes wide. Click! And in that very moment it's off, into a
// bush that has grown up beside it, a feather left hanging in the air. The picture develops: a brown
// blur and half an antler. In the bush two antlers come up that could be twigs, it peeks over the
// leaves, this way and that, hops back out, looks up at the picture and is very pleased with it.
//
// The bush needs room beside it (roombeside.js) with nobody standing there. Without that (on a line
// of text, a narrow edge) it's simply gone when the flash goes off, and after a while it's back.
// It wears its design's "leap" side look as it bolts (bunnyhop.js); the picture is in its skin's fur
// (palette letters F, L, f and C), wings (W, w) and antlers (A).

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse, spotPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import * as fx from '../particles.js';
import { hop, hopPose } from './bunnyhop.js';
import { feather } from './pegasusflight.js';
import { roomBeside } from './roombeside.js';

// ---------- the bush ----------
const BUSH = sprite(`
........g......g.........
...g...gGg....gGg....g...
..gGg..gGLGggGGLGg..gGg..
.gGLGggGLGGGGGGLGGggGLGg.
.GLGGGGGGGGdGGGGGGGGGGGGd
gGGGGdGGGLGGGGdGLGGGGGdGG
GGLGGGGGdGGGRGGGGGdGGLGGd
GGGGRGGGGGGLGGGLGGGGGGGGd
dGGGGGGLGGGGGGdGGGGRGGdGd
GdGLGdGGGGRGGGGGGLGGGGGdd
dGGGGGGGLGGGdGGGGdGGGLGdd
.ddGdGGdGGGdGGGdGGGdGddd.
`, { g: '#4C8F55', G: '#3F7F4B', L: '#74B765', d: '#2D5F3C', R: '#D9483F' }, -12, -12);
const BUSH_W = 25, BUSH_H = 12, LEAVES = ['#74B765', '#4C8F55', '#3F7F4B'];
const DUCKED = 0.42;             // how far it ducks behind the bush: nothing of it shows (me.sink)
const TIPTOE = 5;                // how far it stretches to look over the leaves, its pixels

// A bush at a place found by roomBeside: it grows up out of the ground (k 0..1) and rustles (shake).
function bushProp(me, at) {
  const geo = at.ledge.geom();
  const bush = { kind: 'bush', owner: me, ledge: at.ledge, dx: at.dx, x: at.x, y: geo.y, k: 0, shake: 0, alpha: 1, drawFront(now) {
    const low = Math.round(BUSH_H * (1 - bush.k)), dx = bush.shake ? Math.round(Math.sin(now / 28) * bush.shake * me.s) : 0;
    blit(BUSH.map(([c, r, t]) => [c, r + low, t]).filter(([, r]) => r < 0), bush.x + dx, bush.y, me.s, now, null);
  } };
  props.add(bush);
  return bush;
}

// Leaves flying up out of it.
function leaves(me, bush, n) {
  const s = me.s;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: bush.x + rand(-7, 7) * s, y: bush.y - rand(6, 11) * s, vx: rand(-9, 9) * s, vy: -rand(6, 15) * s, g: 38 * s,
    life: rand(420, 700), size: rand(0.6, 1), color: pick(LEAVES), fade: 1 });
}

// Room for the bush beside it with nobody in it, on either side; or null.
function placeForBush(me) {
  const empty = at => at && !cast.some(o => o !== me && o.alpha > 0 && Math.abs(o.x - at.x) < 18 * me.s && Math.abs(o.y - me.y) < 24 * me.s);
  const side = Math.random() < 0.5 ? 1 : -1;
  return [side, -side].map(prefer => roomBeside(me, BUSH_W, { gap: 4, prefer })).find(empty) || null;
}

// ---------- the camera ----------
const HALF = { w: 14, h: 11 };   // from the middle of the viewfinder to its corners, its pixels
const DARK = '#2B2B33', LIGHT = '#FFFFFF', RED = '#E5383B';

// A viewfinder around (x, y): four corners (each a dark line with a light one inside it, so it shows
// on anything) at `zoom` times their place, a red light that blinks, and the flash (0..1) in it.
function finderProp(me, x, y) {
  const f = { kind: 'finder', owner: me, x, y, zoom: 1.5, flash: 0, corners: 0, alpha: 1, drawFront(now) {
    const ctx = env.ctx, s = me.s, a = ctx.globalAlpha, w = Math.round(HALF.w * f.zoom), h = Math.round(HALF.h * f.zoom), X = Math.round(f.x), Y = Math.round(f.y);
    const rect = (c, r, cw, ch, color) => { ctx.fillStyle = color; ctx.fillRect(X + c * s, Y + r * s, cw * s, ch * s); };
    if (f.flash > 0) { ctx.globalAlpha = a * f.flash; rect(-w, -h, 2 * w, 2 * h, '#FFFFFF'); }
    ctx.globalAlpha = a * f.corners;
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const c = i < 0 ? -w : w - 1, r = j < 0 ? -h : h - 1;
      rect(i < 0 ? c : c - 3, r, 4, 1, DARK); rect(c, j < 0 ? r : r - 3, 1, 4, DARK);
      rect(i < 0 ? c + 1 : c - 3, r - j, 3, 1, LIGHT); rect(c - i, j < 0 ? r + 1 : r - 3, 1, 3, LIGHT);
    }
    if (f.corners && Math.floor(now / 260) % 2) rect(-w + 3, -h + 3, 2, 2, RED);
    ctx.globalAlpha = a;
  } };
  props.add(f);
  return f;
}

// The picture it got: a blur of fur and wing tearing off to the right, and half an antler.
const SHOT = [
  'gggHggggggAgA',
  'gHggggggggAAg',
  'ggLLLLLgLLLAg',
  'LLLgFFFFFFFFF',
  'gLFFFFFffffFF',
  'wwwgwwwFFFFFC',
  'gWWWWwwwFFFFg',
  'LLLFFFgLLLFgg',
  'nnnnnnnnnnnnn',
];
const CARD = { w: SHOT[0].length + 2, h: SHOT.length + 4 };

// The picture on its white card, its middle at (x, y): `ready` (0..1) how far it has developed.
function photoProp(me, x, y, dir) {
  const photo = { kind: 'photo', owner: me, x, y, ready: 0, rot: 0, alpha: 1, drawFront(now) {
    const ctx = env.ctx, s = me.s, a = ctx.globalAlpha;
    const inks = { g: '#6E9B6A', H: '#8DB583', n: '#46704B' };
    ctx.save();
    ctx.translate(Math.round(photo.x), Math.round(photo.y));
    ctx.rotate(photo.rot);
    ctx.translate(-Math.round(CARD.w * s / 2), -Math.round(CARD.h * s / 2));
    const rect = (c, r, w, h, color, over = 0) => { ctx.fillStyle = color; ctx.fillRect(c * s, r * s, w * s + over, h * s + over); };
    rect(0, 0, CARD.w, CARD.h, '#CFC8BE');                                 // its edge, so it shows on white
    rect(0, 0, CARD.w - 0.5, CARD.h - 0.5, '#FFFFFF');
    rect(1, 1, CARD.w - 2, SHOT.length, '#55565E');
    ctx.globalAlpha = a * photo.ready;
    // Each a hair over the next one, so no seams show while it's tilted.
    SHOT.forEach((row, r) => [...row].forEach((_, c) => {
      const ch = row[dir > 0 ? c : row.length - 1 - c];
      rect(1 + c, 1 + r, 1, 1, inks[ch] || me.look.color('@' + ch, 0, 0, now), c < row.length - 1 && r < SHOT.length - 1 ? 0.6 : 0);
    }));
    ctx.restore();
  } };
  props.add(photo);
  return photo;
}

// Bits of it left behind in the air as it tears off, in the colors of its fur and wings.
function streak(me, dir) {
  const s = me.s;
  for (const k of ['F', 'L', 'W', 'w', 'e']) fx.emit({ kind: 'square', x: me.x - dir * rand(2, 10) * s, y: me.y - rand(3, 13) * s, vx: dir * rand(4, 16) * s,
    life: rand(160, 300), size: rand(0.7, 1.1), color: me.look.color('@' + k, 0, 0, clockNow()), shrink: true, fade: 0.9 });
}

export default {
  label: 'Never lets itself be photographed',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    standHere(me);
    setShape(me, 'normal', 'front');
    const place = placeForBush(me), dir = place?.side || (Math.random() < 0.5 ? 1 : -1);
    const bush = place && bushProp(me, place);
    const home = { ...me.anchor }, here = () => spotPoint(me, home) || { x: me.x, y: me.y };
    // Behind the bush, wherever its surface goes meanwhile.
    const hide = (ms, fn = () => {}) => animate(ms, g, t => { if (bush) { me.x = bush.x; me.y = bush.y; } fn(t); });
    let finder = null, photo = null;
    try {
      // A bush grows up beside it; it takes no notice, at peace with the world.
      if (bush) await animate(420, g, t => { bush.k = easeOut(t); bush.shake = t < 0.9 ? 0.6 : 0; });
      p.eyes = 'closed';
      await wait(650, g);
      // Someone's found it! The viewfinder closes in, hunts for the focus, and has it.
      finder = finderProp(me, me.x, me.y - 10 * s);
      const zooms = [1.5, 1.12, 1.24, 1];
      for (let k = 1; k < zooms.length; k++) {
        await animate(260, g, t => { finder.corners = Math.max(finder.corners, t); finder.zoom = lerp(zooms[k - 1], zooms[k], easeInOut(t)); });
        if (k === 1) p.eyes = dir > 0 ? 'left' : 'right';
      }
      // It freezes.
      p.eyes = 'wide';
      pulse(me, 'stretch');
      await wait(620, g);
      // Click, and it's gone.
      me.moving = true;
      hopPose(me, dir, 'leap');
      const x0 = me.x;
      finder.flash = 1;
      fx.star(finder.x, finder.y - 8 * s, 420);
      await animate(bush ? 170 : 110, g, t => {
        finder.flash = 1 - 0.25 * t;
        if (bush) me.x = lerp(x0, bush.x, t); else { me.x = x0 + dir * 7 * s * t; me.alpha = 1 - t; }
        streak(me, dir);
      });
      if (bush) { me.sink = DUCKED; leaves(me, bush, 12); }
      hopPose(me, 0, 'normal');
      p.eyes = 'center';
      feather(me, [4, 12]);
      photo = photoProp(me, finder.x, finder.y, dir);
      photo.alpha = 0;
      await hide(420, t => {
        finder.flash = 0.75 * (1 - t); finder.corners = 1 - t;
        photo.alpha = t;
        if (bush) bush.shake = 0.9 * (1 - t);
      });
      if (bush) bush.shake = 0;
      props.delete(finder); finder = null;
      // The picture develops: a blur.
      await hide(1100, t => { photo.ready = easeInOut(t); photo.rot = 0.06 * Math.sin(t * Math.PI * 2); });
      await hide(500);
      const up = photo.y, over = up - 16 * s;
      const lift = t => { photo.y = lerp(up, over, easeInOut(t)); };
      if (bush) {
        // Two antlers come up out of the leaves. Twigs, surely.
        await hide(700, t => { me.sink = DUCKED * (1 - easeInOut(t)); lift(t); });
        await hide(500);
        // Up on tiptoe: nobody there? Nor there?
        await hide(260, t => { me.jump = TIPTOE * s * easeOut(t); bush.shake = 0.4; });
        bush.shake = 0;
        for (const e of [dir > 0 ? 'left' : 'right', dir > 0 ? 'right' : 'left', 'center']) { p.eyes = e; await hide(420); }
        await hide(180, t => { me.jump = TIPTOE * s * (1 - t); });
        me.jump = 0;
        leaves(me, bush, 6);
        await hop(g, here, { over: 8, ms: 460, crouch: 90, land: 120 });
      } else {
        await hide(700, lift);
        const at = here();
        me.x = at.x;
        await animate(420, g, t => { me.alpha = t; });
      }
      me.alpha = 1;
      const at = here();
      me.x = at.x; me.y = at.y; me.moving = false;
      // It looks up at the picture. Nothing to see on it: perfect.
      p.eyes = 'up';
      await animate(900, g, t => { photo.rot = 0.05 * Math.sin(t * Math.PI * 2); if (bush) bush.k = 1 - easeInOut(clamp(t * 1.6, 0, 1)); });
      p.eyes = 'closed';
      fx.heart(me.x, me.y - 19 * s, s);
      await animate(300, g, t => { me.jump = 4 * 2 * s * t * (1 - t); });
      me.jump = 0;
      await animate(500, g, t => { photo.alpha = 1 - t; });
      await wait(250, g);
    } finally {
      for (const o of [bush, finder, photo]) if (o) props.delete(o);
      Object.assign(me, { alpha: 1, sink: 0, jump: 0, rot: 0, moving: false });
      Object.assign(p, { eyes: 'center', variant: null, legs: 'stand' });
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
