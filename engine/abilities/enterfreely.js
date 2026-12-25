// "Welcome to my house." (Dracula): there's a pest, and he is a polite host. The door of his castle comes up out of the
// ground, he bows, and the pest goes in, of its own accord. "Come freely. Go safely; and leave something of the
// happiness you bring!" says he in the book. The door shuts. He goes in after it. What the door does then is its own
// affair, and he comes out again and dabs his moustache.
//
// In a duel nobody comes in by themselves: there the door comes up behind the other one, takes it in and shuts. It rattles, a hatch
// opens in it and two eyes look out, and then the guest leaves, faster than it came. He bows.

import { env, wait, animate, lerp, clamp, isCurrent, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { miteTo, standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { footing } from './footing.js';
import { ledgeOf } from './weapons.js';
import { asideOf, eyeRows, grab, homeOf, peeking, put, sizeOf, throwOut } from './caught.js';

const INK = { a: '#9A97A6', A: '#7B7889', d: '#5F5C6E', k: '#121016', w: '#6B4630', W: '#855A3E', i: '#33303D', g: '#D9A92E', R: '#E2333F' };
const FRAME = sprite([
  '.....aAaAa.....',
  '...aAaaaaaAa...',
  '..Aakkkkkkkaa..',
  '.aAkkkkkkkkkAa.',
  '.akkkkkkkkkkkA.',
  'aAkkkkkkkkkkkaa',
  'AakkkkkkkkkkkAa',
  'aakkkkkkkkkkkaA',
  'aAkkkkkkkkkkkaa',
  'AakkkkkkkkkkkAa',
  'aakkkkkkkkkkkaA',
  'aAkkkkkkkkkkkAa',
  'AakkkkkkkkkkkaA',
  'aakkkkkkkkkkkaa',
  'aAkkkkkkkkkkkAa',
  'AakkkkkkkkkkkaA',
  'ddddddddddddddd',
].join('\n'), INK, -7, -17);
// Its leaf, hinged on the side away from him; `shut` 0 (open) to 1.
const LEAF = [
  '..wWwwWww..',
  '.wwWwwWwww.',
  'wwwWwwWwwWw',
  'iiiiiiiiiiw',
  'wwwWwwWwwWw',
  'wwwWwwWwwWw',
  'wwwWwwWwwWw',
  'wgwWwwWwwWw',
  'wgwWwwWwwWw',
  'wwwWwwWwwWw',
  'wwwWwwWwwWw',
  'iiiiiiiiiiw',
  'wwwWwwWwwWw',
  'wwwWwwWwwWw',
];
const TOP = -15;                 // the leaf's first row
export const WIDE = 15;          // the door's width

// The door, standing where at() says; `up` (0..1) of it has come up out of the ground, `side` is where its hinge is.
export function doorProp(me, at, side) {
  const s = me.s, D = { kind: 'castledoor', owner: me, layer: -1, up: 0, shut: 0, shake: 0, eyes: false };
  const inside = fn => {
    const { x, y } = at(), ctx = env.ctx, X = Math.round(x + D.shake * s), Y = Math.round(y + 17 * s * (1 - D.up));
    ctx.save();
    ctx.beginPath(); ctx.rect(X - 10 * s, y - 30 * s, 20 * s, 30 * s); ctx.clip();
    fn(X, Y);
    ctx.restore();
  };
  D.draw = now => inside((X, Y) => {
    blit(FRAME, X, Y, s, now, me.look);
    if (D.eyes) blit([[-2, -10, INK.R], [2, -10, INK.R]], X, Y, s, now, me.look);
  });
  D.drawFront = now => {
    const w = Math.round(11 * D.shut);
    if (!w) return;
    const px = [];
    for (let r = 0; r < LEAF.length; r++) for (let k = 0; k < w; k++) {
      const ch = LEAF[r][10 - Math.floor((k + 0.5) * 11 / w)];       // (from its hinge on, narrower the further it's open)
      if (ch !== '.') px.push([side * (5 - k), r + TOP, INK[ch]]);
    }
    inside((X, Y) => blit(px, X, Y, s, now, me.look));
  };
  props.add(D);
  return D;
}

export default {
  label: 'Castle trap',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, to = dir > 0 ? 'right' : 'left';
    setShape(me, 'normal', 'front');
    p.eyes = to;
    if (mite.foe) {
      const base = ledgeOf(mite), F = mite.foe;
      p.variant = 'bow';
      const spot = { x: F.x, y: base?.geom()?.y ?? F.y }, door = doorProp(me, () => spot, dir);
      let hatch = null, eyes = null;
      try {
        await animate(260, g, t => { door.up = easeOut(t); });
        p.variant = null;
        await wait(90, g);
        if (!grab(mite)) {                                 // (it shuts on nobody)
          await animate(110, g, t => { door.shut = t * t; });
          await animate(220, g, t => { door.up = 1 - easeInOut(t); });
          return;
        }
        // In it goes, a step back into the dark, as small as it has to be for that.
        const home = homeOf(mite), s0 = mite.s, { w, h } = sizeOf(F), small = clamp(Math.floor(Math.min(10 * s / w, 13 * s / h)), 1, s0), x0 = F.x;
        const stand = k => put(mite, { x: lerp(x0, spot.x, k) + door.shake * s, y: spot.y - s * k, s: Math.round(lerp(s0, small, k)) });
        await animate(130, g, stand);
        await animate(90, g, t => { door.shut = t * t; });
        fx.burst(spot.x, spot.y - 8 * s, s, [INK.w, INK.W, INK.a], 8, 10, 20, 320);
        // The hatch, and who is behind it.
        const [from, to] = eyeRows(F);
        hatch = { kind: 'hatch', owner: me, drawFront() {
          const ctx = env.ctx, half = Math.max(3 * s, (w / 2) * small), top = F.y + from * small - s, high = (to - from + 1) * small + 2 * s;
          for (const [fill, m] of [[INK.i, 0], [INK.k, Math.round(s / 2)]]) { ctx.fillStyle = fill; ctx.fillRect(Math.round(F.x - half + m), Math.round(top + m), Math.round(2 * half - 2 * m), Math.round(high - 2 * m)); }
        } };
        props.add(hatch);
        eyes = peeking(me, mite);
        for (const k of [1, -1, 1, -1, 0, 0, 1, -1, 1, 0]) { door.shake = k; stand(1); await wait(50, g); }
        // Out again, and the house is gone.
        props.delete(eyes); props.delete(hatch);
        p.variant = 'bow';
        door.shut = 0;
        fx.burst(spot.x, spot.y - 8 * s, s, [INK.a, '#FFFFFF', ...mite.colors.slice(0, 2)], 12, 12, 20, 340);
        const gone = wait(160, g).then(() => animate(260, g, t => { door.up = 1 - easeInOut(t); }));
        gone.catch(() => {});
        await throwOut(g, mite, asideOf(mite, home, dir * (w / 2 * s0 + 9 * s)), { s: s0, ms: 440, high: 8 });
        mite.down();
        await gone;
      } finally { for (const prop of [door, hatch, eyes]) if (prop) props.delete(prop); if (isCurrent(g)) { p.variant = null; p.eyes = 'center'; } }
      return;
    }
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), q0 = base?.geom();
    if (!q0) return;
    const off = clamp(me.x + dir * 14.5 * s, q0.x1 + 3 * s, q0.x2 - 3 * s) - q0.x1;
    let last = { x: q0.x1 + off, y: q0.y };
    const door = doorProp(me, () => { const q = base.geom(); return q ? (last = { x: q.x1 + off, y: q.y }) : last; }, dir);
    let napkin = null;
    try {
      await Promise.all([animate(620, g, t => { door.up = easeOut(t); }), miteTo(g, mite, me.x + dir * 26 * s, 620)]);
      pulse(me, 'stretch');
      await wait(200, g);
      p.variant = 'bow'; p.eyes = 'closed';
      await say(g, 'Welcome to my house.', 1100);
      p.variant = null; p.eyes = to;
      await say(g, 'Come freely. Go safely;', 900);
      await miteTo(g, mite, last.x, 1100);
      await wait(360, g);
      await animate(170, g, t => { door.shut = t * t; });
      mite.ledge = null; mite.alive = false; props.delete(mite);
      door.shake = 1; await wait(50, g); door.shake = 0;
      p.eyes = 'center'; await wait(240, g);
      await say(g, 'and leave something of the happiness you bring!', 1700);
      // The napkin, and in.
      napkin = { kind: 'napkin', owner: me, stain: false, drawFront(now) {
        if (me.alpha < 0.5) return;
        const px = [[-2, -5], [-1, -5], [0, -5], [1, -5], [-1, -4], [0, -4], [-2, -4], [1, -4], [-1, -3], [0, -3]].map(([c, r]) => [c, r, '#FFFFFF']);
        if (napkin.stain) px.push([0, -4, mite.colors[0]], [-2, -5, mite.colors[1 % mite.colors.length]]);
        blit(px, me.x, me.y - me.jump, s, now, me.look);
      } };
      props.add(napkin);
      props.delete(door); props.add(door);         // (its leaf is in front of that, too)
      pulse(me, 'squash');
      await wait(420, g);
      const stand = footing(me), way = last.x - me.x;
      p.eyes = to;
      await animate(220, g, t => { door.shut = 1 - t; });
      await animate(620, g, t => { stand.by(way * easeInOut(t)); });
      await animate(170, g, t => { door.shut = t * t; me.alpha = 1 - t; });      // (his collar is as wide as its frame: into the dark with it)
      me.alpha = 0;
      await wait(420, g);
      door.eyes = true;                            // (somebody else lives there, too)
      for (const [k, ms] of [[1, 60], [-1, 60], [1, 60], [0, 380], [-1, 60], [1, 60], [0, 620]]) {
        door.shake = k;
        if (k) fx.emit({ kind: 'square', x: last.x + k * 6 * s, y: last.y - 13 * s, vx: k * 5 * s, vy: -4 * s, g: 30 * s, life: 420, size: 0.8, color: INK.a, shrink: true });
        await wait(ms, g);
      }
      napkin.stain = true;
      await animate(260, g, t => { door.shut = 1 - t; me.alpha = t; });
      me.alpha = 1;
      p.eyes = dir > 0 ? 'left' : 'right';
      await animate(620, g, t => { stand.by(way * (1 - easeInOut(t))); });
      p.eyes = 'closed'; pulse(me, 'squash');
      await wait(300, g);
      props.delete(napkin);
      door.eyes = false; await wait(140, g);
      door.eyes = true; await wait(260, g);
      await animate(420, g, t => { door.up = 1 - easeInOut(t); });
      p.eyes = 'center';
      await wait(200, g);
    } finally {
      props.delete(door);
      if (napkin) props.delete(napkin);
      if (isCurrent(g)) { me.alpha = 1; p.variant = null; p.eyes = 'center'; }
    }
  },
};
