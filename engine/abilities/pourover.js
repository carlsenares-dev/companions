// Pouring itself over (a slime): it melts into a puddle, and the puddle pours itself through the air in
// one thick, shining stream, eyes first, whatever it's carrying swept along in the middle, into
// a new puddle over there, and wells up out of it.

import { wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { melt, wellUp, drops, findOf, FINDS } from './goo.js';

const LENGTH = 0.5;              // how much of the way the stream is long
const THICK = 2.6;               // its radius at its thickest (its pixels)
const EYES = [[-1, -1], [1, 0]];
const PUDDLE = [16, 4], LIFT = 2;   // a whole puddle's size, and how far over the ground the stream starts and ends

// The stream along at(u), from u0 (its tail) to u1 (its head): cells covered by discs, thicker toward
// the head, light on top and dark below, as its body is.
function streamProp(me, at) {
  const flow = { kind: 'goostream', owner: me, u0: 0, u1: 0, left: 1, come: 0, drawFront(now) {
    const s = me.s, cells = new Set(), n = 46, key = (c, r) => c + ',' + r;
    const O = at(0), cell = q => [Math.round((q.x - O.x) / s), Math.round((q.y - O.y) / s)];
    // What's left of the puddle it comes out of, and the one it runs into, on the ground under them.
    for (const [u, k] of [[0, flow.left], [1, flow.come]]) {
      const [c0, r0] = cell(at(u)), half = PUDDLE[0] / 2 * Math.sqrt(k);
      for (let c = Math.ceil(-half); c < half; c++) {
        const high = Math.max(1, Math.round(PUDDLE[1] * Math.sqrt(k) * Math.sqrt(1 - (c / half) ** 2)));
        for (let r = 0; r < high; r++) cells.add(key(c0 + c, r0 + LIFT - 1 - r));
      }
    }
    const flowing = flow.u1 > flow.u0;
    for (let i = 0; flowing && i <= n; i++) {
      const k = i / n, [c0, r0] = cell(at(lerp(flow.u0, flow.u1, k))), R = THICK * (0.35 + 0.65 * k) * clamp((flow.u1 - flow.u0) * 6, 0.4, 1);
      for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) if (Math.hypot(c, r) <= R) cells.add(key(c0 + c, r0 + r));
    }
    const px = [...cells].map(k => k.split(',').map(Number)).map(([c, r]) => [c, r, !cells.has(key(c, r - 1)) ? '@h' : !cells.has(key(c, r + 1)) ? '@g' : '@G']);
    // Its find in the middle of it, its eyes at the head.
    const art = FINDS[findOf(me)];
    if (art && flow.u1 - flow.u0 > 0.2) {
      const [c0, r0] = cell(at(lerp(flow.u0, flow.u1, 0.6)));
      art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') px.push([c0 + c - 3, r0 + r - 2, '@' + ch]); }));
    }
    const [c1, r1] = cell(at(flow.u1)), dark = me.look.eyes?.iris || me.design.body.eyes.iris, white = me.look.eyes?.white || '#FFFFFF';
    for (const [c, r] of EYES) for (let k = 0; k < 2; k++) px.push([c1 + c, r1 + r + k, k ? dark : white]);
    blit(px, O.x, O.y, s, now, me.look);
  } };
  props.add(flow);
  return flow;
}

export default {
  label: 'Pours over',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    if (!spotPoint(me, spot)) return;
    let flow = null;
    try {
      p.eyes = 'up';
      await melt(g, 420);
      await wait(90, g);
      const from = { x: me.x, y: me.y - LIFT * me.s }, s0 = me.s, end = () => { const q = spotPoint(me, spot) || me; return { x: q.x, y: q.y - LIFT * s0 }; };
      const to = end(), far = Math.hypot(to.x - from.x, to.y - from.y) / s0;
      const top = Math.min(from.y, to.y) - clamp(far * 0.22, 8, 20) * s0;
      // Up out of the puddle, over and down into the new one.
      const at = u => {
        const e = end(), c = { x: lerp(from.x, e.x, 0.5), y: 2 * top - (from.y + e.y) / 2 }, v = 1 - u;
        return { x: v * v * from.x + 2 * u * v * c.x + u * u * e.x, y: v * v * from.y + 2 * u * v * c.y + u * u * e.y };
      };
      flow = streamProp(me, at);
      drops(me, from.x, from.y, 4);
      me.alpha = 0;
      let splashed = false;
      await animate(clamp(520 + far * 6, 620, 1150), g, t => {
        const head = easeInOut(clamp(t * (1 + LENGTH * 0.6), 0, 1));
        flow.u1 = head; flow.u0 = easeInOut(clamp(t * (1 + LENGTH) - LENGTH, 0, 1));
        flow.left = 1 - clamp(t / 0.55, 0, 1); flow.come = clamp((t - 0.6) / 0.4, 0, 1);
        if (head >= 1 && !splashed) { splashed = true; const e = end(); drops(me, e.x, e.y, 6, { spread: 9 }); }
      });
      const q = spotPoint(me, spot) || { x: to.x, y: to.y + LIFT * s0 };
      props.delete(flow); flow = null;
      me.x = q.x; me.y = q.y; me.s = spotScale(me, spot);
      me.alpha = 1;
      p.variant = 'puddle'; p.eyes = 'center';
      drops(me, me.x, me.y - 2 * me.s, 3);
      await wellUp(g, 460);
    } finally {
      if (flow) props.delete(flow);
      me.alpha = 1;
      p.variant = null; p.eyes = 'center';
      me.shape = { ...me.shapes.normal }; me.target = { ...me.shape, view: 'front', face: me.face }; me.view = 'front';
    }
  },
};
