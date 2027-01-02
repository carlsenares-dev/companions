// What made Don Quixote a knight: a thick old book. He sits down with it, only his eyes and the basin show over its edge. On the cover a
// golden knight rides at a golden windmill, is thrown back, gets up and rides again, and his eyes go round. Then he looks at the
// nearest window. Back into the book. And at the window once more, in another way.

import { animate, clamp, easeInOut, isCurrent, lerp, wait } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { windowList } from '../world.js';
import { besideHim, lanceProp, shoulder } from './quixoteparts.js';

const WIDE = 7, HIGH = 7;                        // half the open book, and how high it is (his pixels)
const GOLD = '#FFC83D', PALE = '#FFE79A', SKIN = '@S';
const KNIGHT = [[1, -3], [0, -2], [1, -2], [-1, -1], [0, -1], [1, -1], [2, -2], [-1, 0], [1, 0]];      // on his horse, riding right
const TOSSED = [[0, -1], [1, -1], [0, 0], [1, 0], [-1, -2], [2, 1]];
const TOWER = [[4, -3], [4, -2], [3, -1], [4, -1], [5, -1]], SAILS = [[-1, -1], [1, 1], [0, 0], [1, -1], [-1, 1]];
const TURNS = 640;                               // how long the light stays on two of the sails

// The book, its lower edge's middle at x, y (his pixels, from him). open: from shut (0) to open (1); ride: where the golden knight is (0 to 1, the
// mill), up: how high he flies just now; page: how far a page has turned.
function bookProp(me) {
  const o = { kind: 'book', owner: me, x: 0, y: -3, open: 0, ride: 0, up: 0, page: 0, hands: false, behind: true, since: clockNow(),
    draw(now) { if (o.behind) o.paint(now); }, drawFront(now) { if (!o.behind) o.paint(now); },
    paint(now) {
      const px = [], w = Math.round(lerp(3, WIDE, o.open)), put = (c, r, t) => px.push([c, r, t]), open = o.open > 0.5;
      for (let r = -HIGH; r < 0; r++) for (let c = -w; c <= w; c++) put(c, r, r === -HIGH ? (c === 0 && open ? '#CDB98F' : '#F4E8C8') : r === -1 || (c === 0 && open) ? '#5B2434' : c === -w || c === w ? '#6C2C3E' : '#85384A');
      if (open) {
        const turned = Math.floor((now - o.since) / TURNS) % 2, x = Math.round(lerp(-4, 1, o.ride));
        for (const [c, r] of TOWER) put(c, r, GOLD);
        SAILS.forEach(([c, r], i) => put(4 + c, -5 + r, i === 2 || (i < 2) === !turned ? PALE : GOLD));
        for (const [c, r] of o.up ? TOSSED : KNIGHT) put(x + c - 1, clamp(-2 + r - Math.round(o.up), -HIGH + 1, -1), GOLD);
      } else for (const [c, r] of SAILS) put(c, -4 + r, GOLD);
      // (A page goes over, from his left to his right.)
      if (o.page > 0 && o.page < 1) {
        const a = Math.PI * o.page, end = Math.round((WIDE - 1) * Math.cos(a));
        for (let k = 1; k <= Math.abs(end); k++) put(Math.sign(end) * k, -HIGH - (k > Math.abs(end) / 2 && Math.sin(a) > 0.4 ? 1 : 0), '#FFF8E4');
        if (!end) put(0, -HIGH - 1, '#FFF8E4');
      }
      if (o.hands) for (const c of [-w, w]) for (const r of [-4, -3]) put(c, r, SKIN);
      blit(px, me.x + o.x * me.s, me.y + o.y * me.s, me.s, now, me.look);
    } };
  props.add(o);
  return o;
}
// Which way the nearest window is.
function nearest(me) {
  const middle = w => (w.l + w.r) / 2, near = windowList().filter(w => Number.isFinite(middle(w))).sort((a, b) => Math.abs(middle(a) - me.x) - Math.abs(middle(b) - me.x))[0];
  return (near ? Math.sign(middle(near) - me.x) : 0) || me.face || 1;
}

export default {
  label: 'A big book',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, side = besideHim(me);
    standHere(me);
    const there = nearest(me) > 0 ? 'right' : 'left';
    let lance = null, book = null;
    try {
      // The lance aside, and down he sits.
      setShape(me, 'normal', 'front');
      await wait(200, g);
      lance = lanceProp(me, side);
      await animate(420, g, t => lance.stands(easeInOut(t)));
      me.target = { bw: 13, bh: 14, leg: 0, view: 'front', face: me.face };
      Object.assign(p, { variant: 'seated', legs: 'none', eyes: 'down' });
      await wait(360, g);
      book = bookProp(me);
      // The book comes out from behind his back, and opens.
      await animate(520, g, t => { const k = easeInOut(t); book.x = -side * 9 * k; });
      book.behind = false;
      await animate(480, g, t => { const k = easeInOut(t); book.x = -side * 9 * (1 - k); book.y = -3 * (1 - k); });
      book.x = 0; book.y = 0;
      await animate(360, g, t => { book.open = t; });
      book.open = 1; book.hands = true;
      await wait(260, g);
      for (let round = 0; round < 2; round++) {
        // Line by line, and on the cover he rides.
        await animate(1500, g, t => {
          p.eyes = t < 0.3 ? 'left' : t < 0.5 ? 'down' : t < 0.8 ? 'right' : 'left';
          book.ride = t;
        });
        p.eyes = 'wide';
        await animate(620, g, t => { book.ride = 1 - t; book.up = 2.4 * Math.sin(Math.PI * t); });
        book.ride = 0; book.up = 0;
        await wait(round ? 520 : 220, g);
        if (!round) { p.eyes = 'down'; await animate(520, g, t => { book.page = t; }); book.page = 0; }
      }
      // That one over there.
      p.eyes = there;
      await wait(950, g);
      p.eyes = 'down';
      await wait(800, g);
      p.eyes = there;
      await wait(620, g);
      p.eyes = 'wide';
      await wait(700, g);
      // Well, then. The book away, and up.
      p.eyes = 'center';
      book.hands = false;
      await animate(300, g, t => { book.open = 1 - t; });
      await animate(380, g, t => { const k = easeInOut(t); book.x = -side * 9 * k; book.y = -3 * k; });
      book.behind = true;
      await animate(380, g, t => { book.x = -side * 9 * (1 - easeInOut(t)); });
      props.delete(book);
      Object.assign(p, { variant: null, legs: 'stand' });
      setShape(me, 'normal', 'front');
      await wait(260, g);
      await animate(360, g, t => lance.stands(1 - easeInOut(t)));
      props.delete(lance); shoulder(me);
      await wait(240, g);
    } finally {
      props.delete(book); props.delete(lance);
      shoulder(me);
      if (isCurrent(g)) { Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' }); setShape(me, 'normal', 'front'); } else p.variant = null;
    }
  },
};
