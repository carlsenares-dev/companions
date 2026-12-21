// Gumdrops and icing, the Gingerbread Man's way with pests, never the same move twice running. He
// plucks the gumdrop button off the top of his front and throws it: bonk, the pest's down, and the
// gumdrop bounces back into his hand and he presses it back on. Or out comes his piping bag and he
// squirts a line of icing at it, and it's buried under a dollop of icing. Both reach from afar, so
// in a duel he keeps his distance ("range": "far"), and icing that lands frosts the other white for
// a moment (coat(): paintover.js).

import { wait, animate, clamp, weighted } from '../core.js';
import { setShape, pulse, handPoint, pointOf } from '../companion.js';
import { killMite, standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { arc } from './pebble.js';
import { bagProp, aimAt, dollopProp, splatter } from './pipingbag.js';
import { coat } from './paintover.js';

const BUTTON = [5.5, 10];          // the top gumdrop on his front (its middle, in his front drawing)
const CHEST = -2.3;                // his arm turned in across his front, his hand at the gumdrop
// A gumdrop, its middle at (0, 0), in his skin's gumdrop colors: rounded on top, darker below.
const GUM = [[0, -1, '@R'], [-1, 0, '@R'], [0, 0, '@R'], [-1, 1, '@r'], [0, 1, '@r']];

// The gumdrop as a prop: in his hand (held: where), or flying (x, y).
function gumProp(me, held) {
  const gum = { kind: 'gumdrop', owner: me, held, x: me.x, y: me.y, alpha: 1 };
  gum.drawFront = now => {
    const q = gum.held ? gum.held() : gum, s = me.s;
    blit(GUM, q.x - s / 2, q.y - s / 2, s, now, me.look);
  };
  props.add(gum);
  return gum;
}

// Its hand on the side of dir (-1, 1): the arm's pose key and the hand's name.
const sideOf = dir => (dir > 0 ? ['armR', 'R'] : ['armL', 'L']);

const gumdrop = {
  label: 'Throws a gumdrop',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, [arm, hand] = sideOf(dir);
    let gum = null;
    try {
      setShape(me, 'normal', 'front');
      // He plucks the gumdrop off his front...
      Object.assign(p, { eyes: 'down', armsFront: true, [arm]: CHEST });
      await wait(260, g);
      p.variant = 'plucked';
      gum = gumProp(me, () => handPoint(me, hand));
      await wait(160, g);
      // ...winds up and throws it in an arc.
      Object.assign(p, { armsFront: false, [arm]: 'up', eyes: dir > 0 ? 'right' : 'left' });
      await wait(240, g);
      p[arm] = 'hold';
      pulse(me, 'stretch');
      const from = handPoint(me, hand), to = { x: mite.x, y: mite.y - 2 * s }, far = Math.abs(to.x - from.x) / s;
      await arc(g, gum, from, to, clamp(far * 14, 280, 700), clamp(far * 0.22, 4, 14));
      // Bonk!
      mite.hit = 1;
      fx.burst(gum.x, gum.y, s, [me.look.color('@R', 0, 0, 0), '#FFFFFF'], 7, 9, 0, 320);
      fx.star(gum.x, gum.y - 3 * s, 380);
      killMite(mite);
      // It bounces back to him, and he catches it...
      p[arm] = 'hold';
      await arc(g, gum, { x: gum.x, y: gum.y }, () => handPoint(me, hand), clamp(far * 11, 260, 560), clamp(far * 0.3, 5, 16));
      gum.held = () => handPoint(me, hand);
      await wait(180, g);
      // ...and presses it back on.
      Object.assign(p, { armsFront: true, [arm]: CHEST, eyes: 'down' });
      await wait(220, g);
      props.delete(gum); gum = null;
      p.variant = null;
      const at = pointOf(me, BUTTON);
      fx.star(at.x, at.y, 360);
      await wait(260, g);
    } finally {
      if (gum) props.delete(gum);
      Object.assign(p, { variant: null, armsFront: false, armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};

const icing = {
  label: 'Squirts icing',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, [arm, hand] = sideOf(dir);
    const target = () => ({ x: mite.x, y: mite.y - 2 * s });
    let bag = null, blob = null;
    try {
      setShape(me, 'normal', 'front');
      // Out comes his piping bag, pointed at it...
      Object.assign(p, { eyes: dir > 0 ? 'right' : 'left', [arm]: 'hold' });
      await wait(120, g);
      bag = bagProp(me, hand, aimAt(me, hand, target));
      const h = handPoint(me, hand);
      fx.star(h.x, h.y - 2 * s, 320);
      await wait(380, g);
      // ...and he squeezes: a line of icing shoots out at it.
      pulse(me, 'squash');
      bag.stream = { to: target, t: 0 };
      const far = Math.hypot(target().x - h.x, target().y - h.y) / s;
      await animate(clamp(far * 8, 220, 520), g, t => { bag.stream.t = t; });
      // Splat: it's buried under a dollop of icing and gone (in a duel the other is frosted white
      // for a moment instead).
      mite.hit = 1;
      const q = target();
      splatter(q.x, q.y, s, 9);
      bag.stream = null;
      if (mite.foe) {
        if (mite.connected) { const c = coat(mite.foe, 'white', 1400); animate(320, g, t => { c.progress = t; }).catch(() => {}); }
        killMite(mite);
      } else {
        blob = dollopProp(me, mite.x, mite.y);
        await animate(300, g, t => { blob.size = t; });
        mite.alive = false;
        props.delete(mite);
      }
      await wait(420, g);
      // The bag goes away in a twinkle, and the icing melts away.
      props.delete(bag); bag = null;
      fx.star(h.x, h.y - 2 * s, 320);
      p[arm] = 'side';
      if (blob) await animate(420, g, t => { blob.alpha = 1 - t; });
    } finally {
      if (bag) props.delete(bag);
      if (blob) props.delete(blob);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};

// Each move: how likely it is on a pest, and in a duel.
export const MOVES = [
  { id: 'gumdrop', move: gumdrop, pest: 3, duel: 1.3 },
  { id: 'icing', move: icing, pest: 2, duel: 1.5 },
];

export default {
  label: 'Gumdrops and icing',
  range: 'far',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me;
    standHere(me);                                         // (up off an edge it sat on)
    const m = weighted(MOVES, ({ id, pest }) => (id === me.lastMove ? 0 : pest));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};

