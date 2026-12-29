// Coming down under a rose (Aphrodite). Stepping off an edge, she holds her rose up over her head and
// it opens into a great rose, its petals spread over her like a parasol; she floats down under it,
// swaying gently, drifting across to the spot, a petal coming loose now and then and fluttering
// down after her. She touches down on tiptoe, and the rose folds up and shrinks back into her hand.
// Falling (dropped, or the window under her gone), she opens it at once. A short drop is only a
// flutter of petals and a soft landing.
//
// It's only a way down ("down": true), so it also catches her when she's dropped; asked to go up,
// she takes the general way up she uses most, or jumps. The rose is her roses' colors (hearts.js).

import { wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { spotPoint, setShape, pulse, resetPose, handPoint } from '../companion.js';
import { upInstead } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { EMPTY } from './weapons.js';
import { petalsOf, petals } from './hearts.js';

const SHORT = 16;            // a drop shorter than this (her pixels) is only a flutter of petals
const SPEED = 30;            // how fast she floats down, her pixels per second
const STEM = '#3C8046', LEAF = '#62B565';
// The rose opening, from a bud to the great rose over her (rows of letters: Q its light, R its
// color, r its shade, L its green; the bottom middle is where its stem starts).
const STAGES = [
  ['.r.', 'rRr', 'RrR', '.L.'],
  ['..rRr..', '.rRQRr.', 'rRRrRRr', 'RrR.RrR', '...L...'],
  ['......LlL......', '....rRRRRRr....', '..rRQRRRRRQRr..', '.rRRRrRRRrRRRr.', 'rRQRrRRRRRrRQRr', 'RRrRRrRRRrRRrRR', '.rr.Rr.r.rR.rr.'],
].map(rows => ({ w: rows[0].length, h: rows.length, cells: rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - (rows[0].length - 1) / 2, r - rows.length, ch]]))) }));
const FULL = STAGES.length - 1;
// How far down she is at t of the way: a gentle start, then steadily.
const fall = t => (t < 0.15 ? (t * t) / 0.3 : t - 0.075 + 0.075 * easeOut((t - 0.15) / 0.85));

// The rose as a prop, drawn in front of everyone: open to `stage`, its bottom middle `lift` of her
// pixels above her raised hand, on a stem down to it.
function roseProp(me) {
  const roses = petalsOf(me), colors = { Q: roses[0], R: roses[1], r: roses[2], L: LEAF, l: STEM };
  const prop = { kind: 'rose', owner: me, alpha: 1, stage: 0, lift: 3 };
  prop.top = () => { const h = handPoint(me, 'R'); return { x: h.x, y: h.y - prop.lift * me.s }; };
  prop.drawFront = now => {
    const s = me.s, q = prop.top(), x = Math.round(q.x - s / 2), y = Math.round(q.y);
    blit(Array.from({ length: prop.lift }, (_, k) => [0, k, STEM]), x, y, s, now, null);
    blit(STAGES[prop.stage].cells.map(([c, r, ch]) => [c, r, colors[ch]]), x, y, s, now, null);
  };
  props.add(prop);
  return prop;
}

// A flutter of petals lets her down lightly.
async function flutter(g, spot, end) {
  const me = g.me, s = me.s, p = me.pose;
  Object.assign(p, { legs: 'stand', armL: 'up', armR: 'up', eyes: 'down' });
  const y0 = me.y, x0 = me.x, ms = clamp((end.y - y0) / (40 * s), 0.25, 0.6) * 1000;
  await animate(ms, g, t => {
    end = spotPoint(me, spot) || end;
    me.y = lerp(y0, end.y, easeInOut(t)); me.x = lerp(x0, end.x, easeInOut(t));
    if (Math.random() < 0.3) petals(me, me.x, me.y - 6 * s, 1, 4);
  });
  petals(me, me.x, me.y - 2 * s, 4, 5);
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  pulse(me, 'squash');
  await wait(200, g);
}

// The great rose.
async function underRose(g, spot, end, from) {
  const me = g.me, s = me.s, p = me.pose;
  let rose = null;
  try {
    setShape(me, 'normal', 'front');
    // Her rose held up over her head, and it opens.
    Object.assign(p, { grip: EMPTY, armR: 'up', armL: from ? 'side' : 'up', eyes: 'up', legs: from ? 'stand' : 'kick' });
    rose = roseProp(me);
    for (let k = 1; k <= FULL; k++) {
      await wait(from ? 160 : 70, g);
      rose.stage = k;
      petals(me, rose.top().x, rose.top().y - 3 * s, 2 + k, 3 + 3 * k);
    }
    rose.lift = 4;
    Object.assign(p, { legs: 'stand', armL: 'side', eyes: 'down' });
    // She floats down under it, swaying, drifting across to the spot.
    const x0 = me.x, y0 = me.y, ms = clamp(Math.abs(end.y - y0) / s / SPEED, 1.2, 3.2) * 1000;
    me.rotAround = 'top';
    await animate(ms, g, t => {
      end = spotPoint(me, spot) || end;
      me.x = lerp(x0, end.x, easeInOut(t)); me.y = lerp(y0, end.y, fall(t));
      me.rot = Math.sin(t * Math.PI * 3) * 0.07 * (1 - t);
      if (Math.random() < 0.05) petals(me, rose.top().x, rose.top().y - 2 * s, 1, 6);
    });
    me.x = end.x; me.y = end.y; me.rot = 0; me.rotAround = 'feet';
    // On tiptoe, and the rose folds up back into her hand.
    pulse(me, 'stretch');
    p.eyes = 'center';
    await wait(160, g);
    for (let k = FULL - 1; k >= 0; k--) { rose.stage = k; rose.lift = 3; await wait(110, g); }
    props.delete(rose); rose = null;
    Object.assign(p, { grip: null, armR: 'side' });
    pulse(me, 'squash');
    await wait(160, g);
  } finally {
    if (rose) props.delete(rose);
    me.rot = 0; me.rotAround = 'feet';
    Object.assign(p, { grip: null });
  }
}

export default {
  label: 'Rose parachute',
  size: 'medium',
  // (It leaps out of the way of a big attack, or comes down: getaway.js.)
  leaves(me, x, y, lands) { petals(me, x, y - (lands ? 2 : 8) * me.s, lands ? 7 : 16, lands ? 5 : 7); },
  down: true,
  async travel(spot, g, from) {
    const me = g.me;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    resetPose(me);                                              // (dropped: it was kicking)
    if (end.y - me.y < SHORT * me.s) await flutter(g, spot, end);
    else await underRose(g, spot, end, from);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
