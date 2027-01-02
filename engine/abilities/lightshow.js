// A rainbow light show (Giga): its little light starts cycling through the colors of the rainbow,
// red, orange, yellow, green, blue, violet, faster and faster, and its whole body lights up in each
// color like a gamer's gadget, while it bops to the beat; little sparkles in every color pop off it,
// and it ends in a white flash and a happy hop, its light back to green.

import { clockNow } from '../clock.js';
import { tick, wait, animate, rand, pick, may } from '../core.js';
import { pulse } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { glowProp, lightAs, lightOn, lightAt } from './usbparts.js';

// Its light's colors, letters of its drawing (so a skin could change them), and how they glow.
const COLORS = [['r', '#FF5A6E'], ['a', '#FFA94D'], ['y', '#FFE45C'], ['G', '#6CF29A'], ['A', '#5AD8FF'], ['V', '#B07CFF']];
const SHOW = 3600;               // ms

// Its little light takes a slow turn through the rainbow and comes back to green.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const eyes = p.eyes;
  if (!me.anchor) return;
  const color = key => me.look.color('@' + key, 0, 0, clockNow());
  const green = color('e'), glow = glowProp(me, green);
  try {
    p.eyes = 'right';
    await animate(700, g, t => { glow.level = t; });
    for (const key of [...COLORS.map(([key]) => key), 'e']) {
      const from = glow.color, to = color(key);
      await animate(1000, g, t => { glow.color = blendHex(from, to, t); });
    }
    await animate(700, g, t => { glow.level = 1 - t; });
  } finally {
    props.delete(glow);
    p.eyes = eyes;
  }
}

export default {
  label: 'Light show',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const glow = glowProp(me, COLORS[0][1]);
    // Its plastic lit up in the light's color (its metal plug, its face and cheeks stay as they are).
    const plastic = new Set(['B', 'L', 'H', 'D', 'd', 'S', 'C', 'c'].map(k => me.look.color('@' + k, 0, 0, clockNow())));
    let lit = null, level = 0;
    me.tint = c => (lit && plastic.has(c) ? blendHex(c, lit, level) : c);
    try {
      p.eyes = 'up';
      const t0 = clockNow();
      let beat = 0, last = -1, prev = t0;
      while (clockNow() - t0 < SHOW) {
        await tick(g);
        const now = clockNow(), t = (now - t0) / SHOW;
        beat += (3 + 9 * t * t) * (now - prev) / 1000;          // faster and faster: from three colors a second to twelve
        prev = now;
        const k = Math.floor(beat) % COLORS.length;
        if (k !== last) {
          last = k;
          lightAs(me, COLORS[k][0]);
          glow.color = lit = COLORS[k][1];
          glow.level = 0.6 + 0.4 * t;
          level = 0.6 + 0.25 * t;
          if (k % 2 === 0) pulse(me, 'squash');
          const at = lightAt(me);
          if (Math.random() < 0.3 + 0.6 * t) fx.emit({ kind: 'square', x: at.x, y: at.y, vx: rand(-8, 8) * s, vy: -rand(5, 12) * s, g: 20 * s,
            life: rand(400, 650), size: rand(0.5, 0.8), color: COLORS[(k + 3) % COLORS.length][1], fade: 1 });
        }
        p.eyes = Math.floor(beat / 3) % 2 ? 'up' : 'center';
      }
      // A white flash, and its light is green again.
      lightAs(me, 'E');
      glow.color = lit = '#FFFFFF'; glow.level = 1; level = 0.6;
      for (let i = 0; i < 2; i++) fx.star(me.x + rand(-6, 6) * s, me.y - rand(10, 18) * s, 420);
      fx.burst(lightAt(me).x, lightAt(me).y, s, COLORS.map(c => c[1]), 10, 9, 0, 380);
      await wait(200, g);
      props.delete(glow);
      me.tint = null;
      lightOn(me);
      p.eyes = 'center';
      await happyHop(g, 1);
      fx.emit({ kind: 'square', x: me.x, y: me.y - 18 * s, vy: -4 * s, life: 400, size: 0.6, color: pick(COLORS)[1], fade: 1 });
    } finally {
      props.delete(glow);
      me.tint = null;
      lightOn(me);
      p.eyes = 'center';
    }
  },
};
