// Boots off. He stretches his toes, takes one of the boots and polishes it, until there are two eyes in it. He lifts his hat to
// them. They have such good manners in there.

import { wait, animate, easeInOut, easeOut, isCurrent, lerp } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { lookAround, standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, square } from '../pixels.js';
import * as fx from '../particles.js';
import { designOf } from './weapons.js';
import { nowhereToPut, roomierSide, tight } from './endsof.js';
import { bootsProp, hatProp, ownHat, DUST, SHINE } from './pussparts.js';

const ASIDE = [12, 17];          // how far beside him his boots stand meanwhile (his pixels)
const BOOT = ['LLLLLL', '.RRRr.', '.RRRr.', '.RRRr.', '.RRRRR', '.RRRRR'];
const HELD = [8, -9];            // where the one he polishes is, from his feet (col, row)

// He sits there (look: sit, or toes with them stretched).
function sits(me, look) {
  const { art } = designOf(me).body.variants[look];
  Object.assign(me.pose, { variant: look, legs: 'none' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: me.face };
  snapShape(me);
}
function stands(me) {
  Object.assign(me.pose, { variant: null, legs: 'stand' });
  setShape(me, 'normal', 'front');
  snapShape(me);
}
// The boot he holds out beside him, and his paw that goes `rub` of the way across it. shine: how much it shines by now (0 to 3);
// face: whether there is somebody in it ('open' or 'closed': the eyes). arm: how far his other one is up at his hat.
function heldBoot(me, dir) {
  const o = { kind: 'puss-held', owner: me, up: 0, rub: null, shine: 0, face: null, arm: 0, alpha: 1, drawFront(now) {
    const px = [], put = (c, r, t) => px.push(square(dir > 0 ? HELD[0] + c : -1 - HELD[0] - c, HELD[1] + r - Math.round(o.up), t));
    BOOT.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') put(c, r, '@' + ch); }));
    if (o.shine > 0 && !o.face) put(1, 1, '@q');
    if (o.shine > 1 && !o.face) { put(1, 2, '#FFFFFF'); put(3, 4, '@q'); }
    if (o.shine > 2 && !o.face) put(2, 1, '#FFFFFF');
    if (o.face) { for (const c of [1, 3]) put(c, 2, o.face === 'open' ? '#E4F06A' : '@k'); put(2, 3, '@W'); }
    // The paw under it, and the one that rubs (its arm comes from behind the other).
    for (const [c, r, t] of [[-2, 5, 'F'], [-1, 5, 'F'], [0, 5, 'W'], [0, 6, 'W'], [1, 6, 'W'], [-1, 6, 'F']]) put(c, r, '@' + t);
    if (o.rub !== null) {
      const at = Math.round(3 * o.rub), r = 2 + Math.round(o.rub);
      for (let c = -1; c < at; c++) { put(c, r, '@F'); put(c, r + 1, '@f'); }
      for (const c of [at, at + 1]) { put(c, r, '@W'); put(c, r + 1, '@W'); }
    }
    // His other arm, up at his hat.
    for (let r = 0; r < Math.round(4 * o.arm); r++) for (const c of [-8, -7]) px.push(square(c, -8 - r, r > 1 ? '@W' : '@F'));
    blit(px, me.x, me.y - me.jump, me.s, now, me.look);
  } };
  props.add(o);
  return o;
}

export default {
  label: 'Shines a boot',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, { s } = me;
    standHere(me);
    if (!me.anchor) return;
    if (nowhereToPut(me) || tight(me, ASIDE[1] + 3)) return lookAround(g);
    const dir = roomierSide(me), look = dir > 0 ? 'right' : 'left';
    let boots = null, held = null, hat = null;
    // Where each boot is: 0 under him, 1 beside him. They walk there, one after the other.
    const aside = [0, 0], place = (lift = [0, 0]) => boots.boots.forEach((b, i) => Object.assign(b, { x: me.x + lerp((i ? 3 : -3) * dir, ASIDE[i] * dir, aside[i]) * s, y: me.y - lift[i] * s, rot: 0 }));
    const walk = async to => {
      for (const i of to ? [1, 0] : [0, 1]) await animate(330, g, t => { aside[i] = to ? easeInOut(t) : 1 - easeInOut(t); const lift = [0, 0]; lift[i] = 2.5 * Math.sin(Math.PI * t); place(lift); });
      place();
    };
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'down';
      await wait(350, g);
      boots = bootsProp(me, dir);
      place();
      sits(me, 'sit');
      await animate(330, g, t => { me.jump = (4 * (1 - t) + 12 * t * (1 - t)) * s; });
      me.jump = 0;
      fx.burst(me.x, me.y, s, DUST, 4, 5, 8, 280);
      p.eyes = look;
      await walk(true);
      // Ah.
      for (const ms of [900, 700]) {
        p.eyes = 'closed';
        sits(me, 'toes'); await wait(ms, g);
        sits(me, 'sit'); await wait(420, g);
      }
      // He takes one of them.
      p.eyes = look;
      await wait(250, g);
      const b = boots.boots[0], from = { x: b.x, y: b.y };
      await animate(380, g, t => { b.x = lerp(from.x, me.x + dir * 10 * s, easeInOut(t)); b.y = lerp(from.y, me.y - 4 * s, easeInOut(t)); });
      b.y = 1e5;                                                 // (it is the one he holds now)
      held = heldBoot(me, dir);
      await wait(300, g);
      await animate(3300, g, t => {
        held.rub = 0.5 - 0.5 * Math.cos(t * 11 * Math.PI);
        held.shine = Math.floor(t * 3.6);
        if (Math.random() < 0.03 * (1 + 2 * t)) fx.burst(me.x + dir * 11 * s, me.y - 7 * s, s, SHINE, 1, 4, 0, 380);
      });
      held.rub = null;
      // He holds it up. Somebody is in there.
      await animate(300, g, t => { held.up = easeOut(t); });
      fx.star(me.x + dir * 13 * s, me.y - 10 * s, 420);
      await wait(350, g);
      held.face = 'open'; p.eyes = 'wide';
      await wait(750, g);
      p.eyes = look;
      await wait(450, g);
      // How do you do.
      const lifts = k => { if (hat) Object.assign(hat, { x: me.x + (7 - k) * s, y: me.y - (11.5 + 5 * k) * s, rot: -0.35 * k }); held.arm = k; };
      if (ownHat(me)) { hat = hatProp(me, 1); sits(me, 'sitbare'); lifts(0); }
      await animate(260, g, t => lifts(easeOut(t)));
      p.eyes = held.face = 'closed';
      await wait(750, g);
      await animate(260, g, t => lifts(1 - easeInOut(t)));
      held.arm = 0;
      if (hat) { props.delete(hat); hat = null; sits(me, 'sit'); }
      p.eyes = 'center'; held.face = 'open';
      await wait(700, g);
      // And on with them.
      held.face = null;
      await animate(200, g, t => { held.up = 1 - t; });
      props.delete(held); held = null;
      await animate(330, g, t => { b.x = lerp(me.x + dir * 10 * s, me.x + dir * ASIDE[0] * s, easeInOut(t)); b.y = lerp(me.y - 4 * s, me.y, easeInOut(t)); });
      p.eyes = look;
      await walk(false);
      p.eyes = 'center';
      await animate(300, g, t => { me.jump = (4 * t + 14 * t * (1 - t)) * s; });
      props.delete(boots); boots = null;
      me.jump = 0;
      stands(me);
      fx.burst(me.x, me.y, s, DUST, 4, 5, 8, 280);
      await wait(350, g);
    } finally {
      if (boots) props.delete(boots);
      if (held) props.delete(held);
      if (hat) props.delete(hat);
      if (isCurrent(g)) {
        me.jump = 0; p.eyes = 'center';
        if (p.variant) stands(me);
      }
    }
  },
};
