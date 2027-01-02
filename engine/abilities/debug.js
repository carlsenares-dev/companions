// Rubber duck debugging: now and then it goes over to where you write (the end of a line in the
// writing app, else any text on screen) and sits there listening while you explain your code to it.
// It thinks along (a thought bubble), nods slowly now and then, a question mark pops up... until
// the lightbulb goes on: a bulb flickers on over its head in a burst of light, and it jumps for joy,
// squeaking. With no text on screen it listens right where it is.
//
// Its nod is its design's look "nod" (its head bowed a little).

import { env, wait, animate, rand, pick, may, easeInOut } from '../core.js';
import { aboveHead, fits } from '../companion.js';
import { CARET, happyHop } from '../acts.js';
import { travelTo } from '../travel.js';
import { discoverLedges, visibleOn, windowList } from '../world.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { squeak } from './squeak.js';

const drawing = (rows, colors) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 3, r - rows.length, colors[ch]]])));
// The lightbulb, off and on, standing on (0, 0): the glass with a glint, the screw base.
const BULB = ['..yyy..', '.yYYYy.', 'yYWYYYy', 'yYYYYYy', 'yYYYYYy', '.yYYYy.', '..yYy..', '..ggg..', '..GGG..', '...g...'];
const BASE = { g: '#9AA3AD', G: '#6B737C', W: '#FFFFFF' };
const OFF = drawing(BULB, { ...BASE, y: '#BFC5CC', Y: '#E4E8EC' }), ON = drawing(BULB, { ...BASE, y: '#FFC93C', Y: '#FFF3A0' });
const QUESTION = [[0, 0], [1, 0], [2, 1], [1, 2], [1, 4]];   // a "?", 3 by 5
const LIGHT = ['#FFF3A0', '#FFE066', '#FFFFFF'];

// A place right after the end of a line of text, with nothing written above it as high as it is
// tall: in the writing app if there is one, else in any app.
function besideText(me) {
  const wins = windowList(), lines = discoverLedges().filter(l => l.kind === 'text'), art = me.design.body.art;
  for (const app of [CARET.ownerId, null]) {
    const spots = [];
    for (const l of lines.filter(o => !app || o.ownerId === app)) {
      const g = l.geom();
      if (!g || !fits(me, l)) continue;            // no room above the line (a web page's text)
      const s = Math.min(env.S, g.s ?? env.S), half = (art[0].length / 2 + 1) * s, tall = (art.length + 2) * s;
      let lo = g.x1 + half;
      for (const o of lines) {                     // the lines just above it end before it
        const q = o !== l && o.ownerId === l.ownerId && o.geom();
        if (q && q.y < g.y && q.y > g.y - tall) lo = Math.max(lo, q.x1 + half);
      }
      const hi = Math.min(g.x2 - half, lo + 12 * s), x = rand(lo, hi);
      if (hi >= lo && visibleOn(l, x, g.y, s, wins)) spots.push({ ledge: l, dx: x - g.x1, rest: 'sit' });
    }
    if (spots.length) return pick(spots);
  }
  return null;
}

// Two slow nods, as if to say "go on".
async function nod(g) {
  const p = g.me.pose, has = !!g.me.design.body.variants?.nod;
  for (let k = 0; k < 2; k++) {
    if (has) p.variant = 'nod';
    await wait(260, g);
    if (p.variant === 'nod') p.variant = null;
    await wait(300, g);
  }
}

// A question mark popping up over its head and floating off.
function wonder(me) {
  const top = aboveHead(me) || { x: me.x, y: me.y - 14 * me.s }, k = Math.max(1, Math.round(me.s * 0.7));
  fx.emit({ kind: 'sprite', art: QUESTION.map(([c, r]) => [c, r, '#5B5BD6']), x: top.x + rand(2, 6) * me.s, y: top.y - 4 * me.s, vy: -5 * me.s, life: 900, scale: k, wobble: true });
}

// The lightbulb over its head: off, a flicker, then on in a burst of light, shining a while.
async function eureka(g) {
  const me = g.me, s = me.s, k = Math.max(1, Math.round(s * 0.7));
  const bulb = { kind: 'bulb', owner: me, on: false, alpha: 1 };
  const at = () => { const top = aboveHead(me) || { x: me.x, y: me.y - 14 * s }; return { x: top.x, y: top.y - 2 * s }; };
  bulb.drawFront = now => {
    const p = at(), ctx = env.ctx;
    if (bulb.on) {                                  // its rays, flickering
      ctx.fillStyle = '#FFE066';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 2 * Math.PI, long = (i + Math.floor(now / 140)) % 2 ? 2 : 1;
        for (let j = 0; j < long; j++) {
          const d = 6 + j;
          ctx.fillRect(Math.round(p.x + Math.cos(a) * d * k - k / 2), Math.round(p.y - 6 * k + Math.sin(a) * d * k - k / 2), k, k);
        }
      }
    }
    blit(bulb.on ? ON : OFF, p.x - k / 2, p.y, k, now, null);
  };
  props.add(bulb);
  try {
    me.pose.eyes = 'wide';
    for (const on of [false, true, false, true]) { bulb.on = on; await wait(on ? 90 : 160, g); }   // it flickers on
    const p = at();
    fx.burst(p.x, p.y - 6 * k, s, LIGHT, 16, 12, 0, 500);
    for (let i = 0; i < 3; i++) fx.star(p.x + rand(-8, 8) * s, p.y - rand(4, 12) * s, 500 + i * 120);
    squeak(me, 1.5);
    await happyHop(g, 2);
    await wait(500, g);
    await animate(400, g, t => { bulb.alpha = 1 - t; });
  } finally { props.delete(bulb); }
  me.pose.eyes = 'center';
}

// It leans in to listen until the bulb lights up over its head.
async function quiet(g) {
  const { me } = g, { rot, steady } = me;
  const bulb = { kind: 'bulb', owner: me, alpha: 0, drawFront(now) {
    const s = me.s, k = Math.max(1, Math.round(s * 0.7)), top = aboveHead(me);
    blit(ON, (top?.x ?? me.x) - k / 2, (top?.y ?? me.y - 14 * s) - 2 * s, k, now, null);
  } };
  try {
    me.steady = true;
    await animate(1300, g, t => { me.rot = rot + 0.1 * easeInOut(t); });
    await wait(2300, g);
    await animate(1100, g, t => { me.rot = rot + 0.1 * (1 - easeInOut(t)); });
    props.add(bulb);
    await animate(1400, g, t => { bulb.alpha = easeInOut(t); });
    await wait(1800, g);
    await animate(1300, g, t => { bulb.alpha = 1 - easeInOut(t); });
  } finally {
    props.delete(bulb);
    me.rot = rot; me.steady = steady;
  }
}

export default {
  label: 'Listens to you',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    const spot = besideText(me);
    if (spot) await travelTo(spot, g);
    await wait(400, g);
    // It listens, thinking along, nodding now and then.
    me.think = true;
    try {
      for (let k = 0; k < 3; k++) {
        await wait(rand(900, 1500), g);
        if (k === 1 || Math.random() < 0.4) wonder(me);
        await nod(g);
      }
    } finally { me.think = false; }
    await eureka(g);
    await wait(300, g);
  },
};
