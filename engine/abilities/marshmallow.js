// Roasting a marshmallow: it pulls out a little stick with a marshmallow on the end, holds it out in
// front of its snout, side-on, and breathes on it very gently, the tiniest flame. The marshmallow
// toasts golden, turning on its stick... and now and then catches fire: eyes wide, it blows and
// blows until it's out, a little charred. Then in it goes, one bite, and it munches with its eyes
// shut, happy (a charred one makes it cough a puff of smoke first).

import { clockNow } from '../clock.js';
import { may, rand, chance, pick, wait, animate } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, linePx } from '../pixels.js';
import * as fx from '../particles.js';
import { fireOf, flame } from './fire.js';
import { mouthOf } from './firebreath.js';
import { pawsOf } from './pebble.js';
import { turnTo } from './jump.js';
import { noseOf, wisp } from './smokering.js';

const STICK = '#9A6B3E';
// The marshmallow, 3 by 3, as it toasts: white, golden, toasty, and charred. Each [light, shade].
const TOASTS = [['#FFFDF6', '#E9E1D3'], ['#F7DC9C', '#E2B565'], ['#D9944E', '#B06C30'], ['#4A3A30', '#2E241E']];
const AIR = ['#FFFFFF', '#E6F3FA'];

// The stick in its paws with the marshmallow on the end, out in front of its snout: its toast (0
// to 3, in between too), whether it's burning, and where it is (`at`, live, while it's eaten).
function stickProp(me) {
  const fire = fireOf(me);
  const o = { kind: 'marshmallow', owner: me, toast: 0, burning: 0, eaten: false, at: null, turn: 0 };
  o.end = () => {
    const m = mouthOf(me), dir = me.view === 'side' ? me.face : 1;
    return o.at || { x: m.x + dir * 5 * me.s, y: m.y - me.s };
  };
  o.drawFront = now => {
    const s = me.s, paw = pawsOf(me), end = o.end(), u = s;
    const dc = Math.round((end.x - paw.x) / u), dr = Math.round((end.y - paw.y) / u);
    blit(linePx(0, 0, dc, dr, STICK), paw.x - s / 2, paw.y - s / 2, u, now, null);
    if (o.eaten) return;
    const k = Math.min(TOASTS.length - 1, Math.floor(o.toast)), [hi, lo] = TOASTS[k];
    const px = [];
    for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) {
      if (Math.abs(r) + Math.abs(c) === 2 && (c + r + o.turn) % 2) continue;      // its corners, turning
      px.push([c, r, r + (o.turn % 2 ? c : -c) > 0 ? lo : hi]);
    }
    if (o.burning > 0) {                                     // flames dancing on top
      const h = Math.round(1 + 2.5 * o.burning);
      for (let c = -1; c <= 1; c++) for (let r = 0; r < h - Math.abs(c); r++) px.push([c, -2 - r, flame(fire, c, r, now, 0.6 + r)]);
    }
    blit(px, end.x - s / 2, end.y - s / 2, s, now, null);
  };
  props.add(o);
  return o;
}

export default {
  label: 'Marshmallow',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, fire = fireOf(me);
    if (!me.anchor) return;
    standHere(me);
    const dir = chance(0.5) ? 1 : -1;
    turnTo(me, dir);
    await wait(250, g);
    let stick = null;
    try {
      // Out comes the stick.
      stick = stickProp(me);
      fx.puff(stick.end().x, stick.end().y, s);
      await wait(500, g);
      // The gentlest little flame, and it toasts, turning.
      p.variant = 'breath';
      let next = 0;
      await animate(2200, g, t => {
        const now = clockNow(), m = mouthOf(me), e = stick.end();
        stick.toast = 1.7 * t;
        stick.turn = Math.floor(t * 6);
        if (now < next) return;
        next = now + 45;
        const T = rand(0.18, 0.26);
        fx.emit({ kind: 'square', x: m.x, y: m.y, vx: (e.x - m.x) / T, vy: (e.y + s - m.y) / T, life: T * 1000, size: rand(0.35, 0.6), color: pick(fire.slice(0, 4)), shrink: true, fade: 0.95 });
      });
      p.variant = null;
      await wait(300, g);
      const burnt = chance(0.35) && may(g, 'medium');
      if (burnt) {
        // It catches fire! Eyes wide, it blows and blows until it's out.
        await animate(500, g, t => { stick.burning = t; stick.toast = 1.7 + 1.3 * t; });
        p.eyes = 'wide';
        await wait(350, g);
        p.eyes = 'center';
        for (let k = 0; k < 3; k++) {
          p.variant = 'breath'; pulse(me, 'sideSquash');
          const m = mouthOf(me), e = stick.end();
          for (let i = 0; i < 6; i++) fx.emit({ kind: 'square', x: m.x, y: m.y, vx: (e.x - m.x) / 0.2 + rand(-6, 6) * s, vy: (e.y - m.y) / 0.2 + rand(-6, 6) * s, life: 260, size: rand(0.4, 0.7), color: pick(AIR), shrink: true, fade: 0.8 });
          stick.burning = Math.max(0, stick.burning - 0.4);
          await wait(260, g);
          p.variant = null;
          await wait(160, g);
        }
        stick.burning = 0; stick.toast = 3;
        for (let i = 0; i < 3; i++) wisp(me, stick.end(), 2);
        await wait(500, g);
      }
      // In it goes, one bite, and it munches, eyes shut.
      setShape(me, 'normal', 'front');
      await wait(200, g);
      const from = stick.end();
      p.variant = 'nom';
      await animate(260, g, t => { const m = mouthOf(me); stick.at = { x: from.x + (m.x - from.x) * t, y: from.y + (m.y - from.y) * t }; });
      stick.eaten = true;
      props.delete(stick); stick = null;
      p.eyes = 'closed';
      for (let k = 0; k < 4; k++) {
        p.variant = k % 2 ? 'nom' : null; pulse(me, 'squash');
        await wait(200, g);
      }
      p.variant = null;
      if (burnt) { wisp(me, noseOf(me), 4); await wait(300, g); }
      fx.heart(me.x, me.y - 13 * s, s);
      await wait(700, g);
    } finally {
      if (stick) props.delete(stick);
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
