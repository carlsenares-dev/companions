// A little lantern (Mallow): with a puff a tiny lantern hangs from its hand, a spark, and the flame
// catches, glowing warm in a flickering circle of light. It holds it up and peers about by it, this
// way and that. A moth flutters in out of nowhere, circles the light, and it watches it go round
// and round until it flutters off; then it blows the flame out, a curl of smoke, and the lantern
// goes away with a puff.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, hash, rand, chance, easeInOut } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

// The lantern, hanging from its ring at (0, 0): k its iron, g the glass, f and F the flame.
const LANTERN = ['..k..', '.kkk.', 'kgfgk', 'kgFgk', '.kkk.'];
const UNLIT = { k: '#4A3F5C', g: '#8E86A3', f: '#8E86A3', F: '#8E86A3' };
const LIT = { k: '#4A3F5C', g: '#FFF2C2', f: '#FFC24A', F: '#FF8A2E' };
const LIGHT = '#FFE7A0';
const SMOKE = ['#C9C3D3', '#A9A2B5', '#E2DDEA'];
// The moth, its wings up and down: w wings, b its body.
const MOTH = [['w.w', '.b.'], ['...', 'wbw']];
const MOTH_COLORS = { w: '#A8998A', b: '#5E4F44' };

const art = (rows, colors, dx) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - dx, r, colors[ch]]])));

// A lantern in its hand (lit: 0 dark .. 1 burning) and maybe a moth about it, drawn in front.
function lanternProp(me) {
  const L = { kind: 'lantern', owner: me, lit: 0, moth: null, x: 0, y: 0, drawFront(now) {
    const s = me.s, h = handPoint(me, 'R');
    L.x = h.x; L.y = h.y + s / 2;
    const ctx = env.ctx, glass = { x: L.x, y: L.y + 3 * s };
    if (L.lit > 0) {                                          // its circle of light, flickering
      const flick = 0.85 + 0.15 * hash(7, Math.floor(now / 110), 3);
      for (const [r, a] of [[6.5, 0.1], [4.5, 0.12]]) disc(ctx, glass.x, glass.y, r * s * L.lit * flick, s, a * L.lit);
    }
    const flame = hash(3, Math.floor(now / 120), 9) < 0.5;
    const colors = L.lit > 0.5 ? { ...LIT, f: flame ? LIT.f : LIT.F, F: flame ? LIT.F : LIT.f } : UNLIT;
    blit(art(LANTERN, colors, 2), L.x - s / 2, L.y, s, now, null);
    if (L.moth) blit(art(MOTH[Math.floor(now / 70) % 2], MOTH_COLORS, 1), L.moth.x - s / 2, L.moth.y, s, now, null);
  } };
  props.add(L);
  return L;
}

// A disc of light of radius r, in rows of s pixels, a little see-through.
function disc(ctx, x, y, r, s, alpha) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = LIGHT;
  for (let dy = -r; dy <= r; dy += s) {
    const w = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)) / s) * s;
    if (w > 0) ctx.fillRect(Math.round(x - w), Math.round(y + dy), 2 * w, s);
  }
  ctx.globalAlpha = 1;
}

export default {
  label: 'Holds lantern',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    standHere(me);
    setShape(me, 'normal', 'front');
    let L = null;
    try {
      // Out comes the lantern, and the flame catches.
      p.armR = 'hold';
      await wait(250, g);
      L = lanternProp(me);
      const h0 = handPoint(me, 'R');
      fx.puff(h0.x, h0.y + 2 * s, s * 0.6, '#E9E4F2');
      p.eyes = 'right';
      await wait(450, g);
      fx.sparks(L.x, L.y + 3 * s, s * 0.6, 0, -0.5);
      await animate(500, g, t => { L.lit = t; });
      // Up it holds it, peering about.
      p.armR = 'reach';
      for (const e of chance(0.5) ? ['left', 'up', 'right'] : ['right', 'up', 'left']) { p.eyes = e; await wait(rand(550, 800), g); }
      p.eyes = 'center';
      // A moth comes to the light and circles it; it watches it go round.
      const from = { x: L.x + (chance(0.5) ? 1 : -1) * 34 * s, y: L.y - 14 * s }, t0 = clockNow();
      const orbit = () => { const a = (clockNow() - t0) / 230; return { x: L.x + Math.cos(a) * 6 * s, y: L.y + 2 * s + Math.sin(a) * 3 * s }; };
      L.moth = { ...from };
      await animate(900, g, t => { const o = orbit(); L.moth.x = lerp(from.x, o.x, easeInOut(t)); L.moth.y = lerp(from.y, o.y, easeInOut(t)); });
      await animate(2600, g, () => {
        Object.assign(L.moth, orbit());
        p.eyes = L.moth.x < me.x - 2 * s ? 'left' : L.moth.x > me.x + 6 * s ? 'right' : 'up';
      });
      // Off it flutters.
      const m0 = { ...L.moth }, off = chance(0.5) ? 1 : -1;
      await animate(900, g, t => { L.moth.x = m0.x + off * 40 * s * t; L.moth.y = m0.y - 26 * s * t + Math.sin(t * 18) * s; p.eyes = 'up'; });
      L.moth = null;
      // It blows the flame out: a curl of smoke, and the lantern's gone.
      p.armR = 'hold';
      Object.assign(p, { eyes: 'right', variant: 'boo' });
      await wait(250, g);
      await animate(300, g, t => { L.lit = 1 - t; });
      p.variant = null;
      for (let k = 0; k < 5; k++) fx.emit({ kind: 'square', x: L.x + rand(-1, 1) * s, y: L.y + 2 * s, vx: rand(-2, 2) * s, vy: -rand(5, 9) * s, life: rand(600, 900), size: rand(0.5, 0.8), color: SMOKE[k % 3], shrink: true, fade: 0.8 });
      await wait(600, g);
      fx.puff(L.x, L.y + 2 * s, s * 0.6, '#E9E4F2');
      props.delete(L); L = null;
      p.eyes = 'center';
    } finally {
      if (L) props.delete(L);
      Object.assign(p, { armR: 'side', variant: null });
    }
    await wait(300, g);
  },
};
