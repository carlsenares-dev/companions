// The spot he missed (Nila, the blue jackal): the tip of his tail is still the color he was before he fell into
// the vat, and a king can't have that. He pulls up a little pot of dye and dips it in. Now he's blue all over,
// and very pleased. Then it itches. He shakes himself as jackals do, nose to tail, and all the dye flies off
// him, all but the tip of his tail. He looks down at himself. He looks at you. Then he jumps into the pot, all
// of him, though it's much too small, and comes out blue, but for the tip of his tail.

import { clockNow } from '../clock.js';
import { wait, animate, chance, lerp, clamp, isCurrent, easeInOut, easeOut, may, env } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { blendHex } from '../color.js';
import { inked } from '../ink.js';
import { dyed, redyed, undyed, onFours, drops, DYED, worn } from './bluedye.js';

const CLAY = { C: '#B5643C', c: '#D58A5A', d: '#8A4527', W: '#F1D9B0' };
// A small clay pot with a band of white dots; the letter q is the dye in it.
const POT = ['.qqqqq.', 'cCCCCCd', '.cCCCd.', 'cWCWCWd', 'cCCCCCd', '.ddddd.'];
const OFF = 14;                  // how far behind him it stands

export function potProp(me, x, at = null) {
  const pot = { kind: 'dyepot', owner: me, x, y: me.y, up: 0, tip: 0, drawFront(now) {
    if (at) Object.assign(pot, at());
    const s = me.s, n = Math.round(POT.length * pot.up), art = sprite(POT.slice(0, n).join('\n'), { ...CLAY, q: undyed(me).color('@i', 0, 0, now) }, -3, -n);
    blit(art, pot.x + pot.tip * s, pot.y, s, now, null);
  } };
  props.add(pot);
  return pot;
}
const splash = (me, x, n, power) => {
  const at = me.x; me.x = x;
  try { drops(me, n, power, 'Iih', 8); } finally { me.x = at; }
};

// Narrow enough for the pot, the more the further in he is (0..1): only his whole columns get fewer.
function thin(me, k) {
  const { bw, bh, leg } = me.shapes.normal;
  me.view = 'front';
  me.shape = { bw: Math.round(lerp(bw, 6, clamp((k - 0.4) * 2.4, 0, 1))), bh, leg };
  me.target = { ...me.shape, view: 'front', face: me.face };
}

// He inspects the pale tip, dips it once if the pot fits and admires the blue.
async function quiet(g) {
  standHere(g.me);
  const { me } = g, { pose: p, target } = me, { eyes, tail } = p;
  const room = roomBeside(me, 8, { gap: 2.5, height: 6 });
  const side = room?.side ?? (me.x < env.W / 2 ? 1 : -1);
  let pot, coat, blue = 0;
  const lift = k => { p.tail = 1.12 * k; };
  const raise = k => { pot.up = pot.alpha = k; };
  try {
    setShape(me, 'side', 'side', -side);
    await wait(800, g);
    p.eyes = side > 0 ? 'right' : 'left';
    await animate(1800, g, t => lift(easeInOut(t)));
    await wait(1000, g);
    if (!room) {
      await animate(2500, g, t => lift(1 - easeInOut(t)));
      return;
    }
    pot = potProp(me, me.x, () => ({ x: me.x + (side * 12 - 0.5) * me.s, y: me.y }));
    raise(0);
    await animate(1500, g, t => raise(easeInOut(t)));
    await animate(1500, g, t => lift(1 - 0.8 * easeInOut(t)));
    coat = dyed(me, own => (tag, c, r, now, ink) => {
      const color = own.color(tag, c, r, now, ink), to = tag[0] === '@' && DYED[tag.slice(1)];
      return to && blue ? blendHex(color, own.color('@' + to, c, r, now, inked(ink, false)), blue) + color.slice(7) : color;
    });
    await animate(950, g, t => { blue = easeInOut(t); });
    await animate(1600, g, t => lift(0.2 + 0.8 * easeInOut(t)));
    await wait(900, g);
    p.eyes = 'closed';
    await animate(1500, g, t => raise(1 - easeInOut(t)));
    await animate(1700, g, t => { blue = 1 - easeInOut(t); lift(blue); });
  } finally {
    if (pot) props.delete(pot);
    coat?.();
    Object.assign(p, { eyes, tail });
    me.target = target;
  }
}

export default {
  label: 'Paints tail',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const room = roomBeside(me, 10, { gap: 5, prefer: chance(0.5) ? 1 : -1 });
    if (!room) return;
    const dir = -room.side, x0 = me.x;                    // (the way he faces: the pot is behind him)
    let pot = null, coat = null;
    try {
      // There. That spot.
      setShape(me, 'side', 'side', dir);
      await wait(380, g);
      await animate(500, g, t => { p.tail = 0.5 * Math.sin(t * Math.PI * 3); });
      p.tail = 0;
      p.eyes = dir > 0 ? 'left' : 'right';
      await wait(650, g);
      p.eyes = 'wide'; await wait(420, g);
      // A pot of dye, and in with it.
      pot = potProp(me, x0 - dir * OFF * s);
      fx.puff(pot.x, me.y - 3 * s, s);
      await animate(200, g, t => { pot.up = t; });
      p.eyes = dir > 0 ? 'left' : 'right';
      await animate(420, g, t => { p.tail = 0.7 * Math.sin(Math.PI * Math.min(1, t * 1.1)); me.jump = 4 * 3 * s * t * (1 - t); });
      me.jump = 0;
      await animate(260, g, t => { p.tail = -0.35 * easeInOut(t); });
      splash(me, pot.x, 8, 13);
      coat = redyed(me, letter => DYED[letter] || letter);
      await animate(800, g, t => { p.tail = -0.35 + 0.12 * Math.sin(t * Math.PI * 6); });
      await animate(260, g, t => { p.tail = lerp(-0.35, 0.35, t); });
      splash(me, x0 - dir * 11 * s, 4, 5);
      await wait(300, g);
      // Blue all over. A king!
      p.eyes = 'closed'; p.tail = 0;
      for (const k of [0, 1, 2]) { fx.star(me.x + (k * 5 - 5) * s, me.y - (10 + k * 3) * s, 460); await wait(190, g); }
      onFours(me); p.eyes = 'center';
      await wait(650, g);
      // It itches.
      p.eyes = 'left'; await wait(260, g); p.eyes = 'right'; await wait(260, g); p.eyes = 'up'; await wait(300, g);
      onFours(me, 'side', dir); p.eyes = 'closed'; me.rotAround = 'feet';
      coat(); let gone = 0;
      coat = redyed(me, (letter, c, r) => DYED[letter] || worn(gone)(letter, c, r));
      let next = 0;
      await animate(1150, g, t => {
        const w = Math.sin(Math.PI * t);
        me.rot = 0.13 * w * Math.sin(clockNow() / 26);
        p.tail = 0.6 * w * Math.sin(clockNow() / 30);
        gone = t * 1.1;
        if (clockNow() > next) { next = clockNow() + 45; drops(me, 5, 24, 'IIih', 13); }
      });
      me.rot = 0; p.tail = 0; gone = 1.1;
      // Hm?
      await wait(350, g);
      onFours(me); p.eyes = 'center';
      await wait(700, g);
      p.eyes = 'down'; await wait(700, g);
      p.eyes = 'wide'; await wait(900, g);
      p.eyes = room.side > 0 ? 'right' : 'left'; await wait(260, g);
      // Into the pot, all of him.
      onFours(me, 'side', room.side);
      const x1 = pot.x;
      me.moving = true;
      await animate(520, g, t => { me.x = lerp(x0, x1, easeOut(Math.min(1, t / 0.6))); me.jump = 4 * 12 * s * t * (1 - t) + 4 * s * t; me.sink = t > 0.66 ? (t - 0.66) / 0.34 : 0; if (t > 0.45) thin(me, t); });
      me.sink = 1; me.jump = 0;
      splash(me, x1, 22, 26);
      coat(); coat = null;
      let k = 0;
      await animate(1000, g, t => { pot.tip = Math.round(1.4 * Math.sin(t * Math.PI * 8) * (1 - t)); if (t * 5 > k) { k++; splash(me, x1, 2, 9); } });
      pot.tip = 0;
      await wait(300, g);
      // And out again, blue as ever.
      p.eyes = 'center';
      splash(me, x1, 16, 22);
      await animate(520, g, t => { me.x = lerp(x1, x0, clamp((t - 0.35) / 0.65, 0, 1)); me.sink = t < 0.3 ? 1 - t / 0.3 : 0; me.jump = 4 * 12 * s * t * (1 - t); if (t < 0.6) thin(me, 1 - t); else onFours(me, 'side', dir); });
      Object.assign(me, { x: x0, sink: 0, jump: 0, moving: false });
      pulse(me, 'sideSquash'); drops(me, 6, 8);
      await wait(350, g);
      const out = animate(300, g, t => { pot.up = 1 - t; });
      p.eyes = 'closed';
      await out;
      await wait(250, g);
      // All but one spot.
      p.eyes = 'center';
      await animate(500, g, t => { p.tail = 0.5 * Math.sin(t * Math.PI * 3); });
      p.tail = 0; p.eyes = dir > 0 ? 'left' : 'right';
      await wait(800, g);
      p.eyes = 'closed'; await wait(500, g);
    } finally {
      if (pot) props.delete(pot);
      coat?.();
      if (isCurrent(g)) { Object.assign(me, { x: x0, sink: 0, jump: 0, rot: 0, moving: false }); p.tail = 0; p.eyes = 'center'; onFours(me, 'side', dir); setShape(me, 'normal', 'front'); }
    }
    await wait(200, g);
  },
};
