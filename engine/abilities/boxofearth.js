// Asleep in a box of earth (Dracula). The Count can only rest in the earth of his own country, so he had fifty boxes of
// it sent abroad, says the book, and he sleeps in them with his eyes open. One comes up round him, he goes down into it
// as stiff as a board, and the lid comes on. His moustache doesn't quite fit. Now and then the lid lifts, and somebody
// looks out.

import { env, wait, animate, isCurrent, easeOut, easeInOut, rand } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';

const EARTH = ['#5A3F2F', '#7A5A44', '#463024'];
const BREATH = 1900;                      // ms between two looks out

const rows = (art, r0) => art.flatMap((line, r) => [...line].flatMap((ch, c) => (ch === '.' ? [] : [[c - art[0].length / 2, r + r0, '@' + ch]])));
const CRATE = rows(['o', 'o', 'O', 'o', 'o', 'O', 'o'].map(ch => ch.repeat(16)), -7);
const HEAP = rows(['....qq..qqq.....', '..qqqqqqqqqqq...'], -9);
const LID = rows(['o', 'O'].map(ch => ch.repeat(18)), 0);

// The box round him: `up` (0..1) of it has come out of the ground, `heap` of its earth shows, and its lid is at x, y (its
// pixels, from where it lies on the box), turned.
function boxProp(me) {
  const B = { kind: 'earthbox', owner: me, up: 0, heap: 1, lid: { x: 0, y: 0, rot: 0, on: false }, drawFront(now) {
    const ctx = env.ctx, s = me.s, X = Math.round(me.x), y = Math.round(me.y), down = Math.round(10 * s * (1 - B.up));
    ctx.save();
    ctx.beginPath(); ctx.rect(X - 40 * s, y - 60 * s, 80 * s, 60 * s); ctx.clip();
    if (B.heap > 0) { ctx.save(); ctx.beginPath(); ctx.rect(X - 7 * s, y - 20 * s, 14 * s, 13 * s + down); ctx.clip(); blit(HEAP, X, y + down + Math.round(2 * (1 - B.heap)) * s, s, now, me.look); ctx.restore(); }
    blit(CRATE, X, y + down, s, now, me.look);
    const L = B.lid;
    if (L.on) {
      const lx = X + Math.round(L.x * s), ly = y + Math.round((L.y - 9) * s);
      if (L.rot) drawTurned(LID.map(([c, r, tag]) => [c, r - 1, tag]), lx, ly + s, s, L.rot, me.look, now); else blit(LID, lx, ly, s, now, me.look);
    }
    ctx.restore();
  } };
  props.add(B);
  return B;
}
const crumbs = (me, n = 5) => { for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * me.s, y: me.y - 9 * me.s, vx: rand(-5, 5) * me.s, vy: -rand(3, 9) * me.s, g: 34 * me.s, life: rand(380, 620), size: rand(0.6, 1), color: EARTH[k % 3] }); };

// In the box with the lid on: a look of its own, as large as it's drawn.
function shut(me, look) {
  const { art } = me.design.body.variants.box;
  me.pose.variant = look;
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: 1 };
  snapShape(me);
}
function out(me) { me.pose.variant = null; setShape(me, 'normal', 'front'); snapShape(me); }

export default {
  label: 'Sleeps in a box of earth',
  sleep: {
    zeds: me => ({ x: me.x + 9 * me.s, y: me.y - 10 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, box = boxProp(me);
      standHere(me);
      setShape(me, 'normal', 'front');
      try {
        p.eyes = 'down';
        await wait(260, g);
        crumbs(me, 4);
        await animate(620, g, t => { box.up = easeOut(t); });
        pulse(me, 'stretch');
        for (const eyes of ['left', 'right', 'center']) { p.eyes = eyes; await wait(300, g); }
        // Down he goes, looking straight ahead.
        await animate(900, g, t => { me.sink = easeInOut(t); box.heap = 1 - t; });
        crumbs(me);
        await wait(160, g);
        const L = box.lid;
        L.on = true;
        await animate(560, g, t => { const k = easeInOut(t); L.x = 22 * (1 - k); L.y = 7 * (1 - k) - 9 * Math.sin(Math.PI * k); L.rot = 1.5 * (1 - k); });
        L.rot = 0; L.x = 0; L.y = 0;
        fx.burst(me.x, me.y - 8 * me.s, me.s, EARTH, 6, 8, 24, 360);
        await wait(140, g);
      } finally {
        props.delete(box);
        me.sink = 0;
        if (isCurrent(g)) shut(me, 'box');
      }
    },
    sleeping(me, now) {
      me.pose.breath = false;
      me.pose.variant = now % (2 * BREATH) > 1.35 * BREATH ? 'box2' : 'box';
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      for (const [look, ms] of [['box2', 420], ['box', 160], ['box2', 520]]) { p.variant = look; await wait(ms, g); }
      const box = boxProp(me), L = box.lid;
      box.up = 1; box.heap = 0; L.on = true; L.y = -1;
      out(me); p.eyes = 'center'; me.sink = 1;
      try {
        await animate(520, g, t => { const k = easeInOut(t); L.x = -22 * k; L.y = -1 + 8 * k - 9 * Math.sin(Math.PI * k); L.rot = -1.5 * k; });
        crumbs(me);
        await animate(900, g, t => { me.sink = 1 - easeInOut(t); });
        me.sink = 0;
        for (let k = 0; k < 2; k++) { p.eyes = 'closed'; crumbs(me, 3); pulse(me, 'squash'); await wait(170, g); p.eyes = 'center'; await wait(170, g); }
        await animate(420, g, t => { box.up = 1 - easeInOut(t); L.y = 7 + 10 * t; });
      } finally {
        props.delete(box);
        me.sink = 0;
      }
    },
    cutShort(me) { out(me); me.sink = 0; },
  },
};
