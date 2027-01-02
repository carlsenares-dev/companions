// Little birds that come to a companion: a round sparrow, a green white-eye, a bluebird with an
// orange breast or a yellow chick. A visit is a prop that runs on its own clock: the bird flies in
// on quick wingbeats, lands on a point that moves (perch: a function giving it every frame, like a
// spot on a capybara's back: ontop.js), sits there a while hopping about, turning round, pecking
// and chirping, and flies off again. So it goes on by itself while the companion sleeps or soaks.
// Not an ability itself.

import { clockNow } from '../clock.js';
import { lerp, hash, pick, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';

// A bird facing right, its feet on row 0: h its head and back, E its eye, B its beak, b its breast,
// w its wing, t its tail, f its feet. Sitting, pecking (head down), and flying with its wings up
// and down.
const LOOKS = {
  sit: ['..hhh..', '.hhhEB.', 'twbbbbb', '.wwbbb.', '..f.f..'],
  peck: ['.......', '..hhh..', 'twhhhEB', '.wwbbbb', '..f.f..'],
  up: ['.ww....', '..whh..', '.hwhhEB', 'tbbbbbb', '..bbbb.'],
  down: ['.......', '..hhh..', '.hhhhEB', 'twwbbbb', '.ww.bb.'],
};
const PX = Object.fromEntries(Object.entries(LOOKS).map(([k, rows]) => [k, rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 3, r - rows.length + 1, ch]])))]));
export const KINDS = {
  sparrow: { h: '#8C5E3C', b: '#E3CDA8', w: '#6A4429', t: '#6A4429', E: '#1A1410', B: '#3A2A20', f: '#C9A27A' },
  whiteeye: { h: '#93B83A', b: '#D8E59A', w: '#6C8C26', t: '#6C8C26', E: '#1A1410', B: '#3A3A2A', f: '#9A8A6A' },
  bluebird: { h: '#4C88DA', b: '#F2A35C', w: '#2E5FA6', t: '#2E5FA6', E: '#141820', B: '#2A2A2A', f: '#9A8A6A' },
  chick: { h: '#F8D43C', b: '#FCE68A', w: '#E5B21A', t: '#E5B21A', E: '#1A1410', B: '#F28C28', f: '#F28C28' },
};
const IN = 1100, OUT = 900;           // ms flying in and off
const BEAT = 90;                      // ms per wingbeat frame

// A bird's pixels in a look, facing dir, in its colors.
export const birdPx = (look, dir, colors, head = dir) => PX[look].map(([c, r, ch]) => [(r <= -3 ? head : dir) > 0 ? c : -c - 1, r, colors[ch]]);

// A bird's visit to perch() (a point on screen, or null when there's nowhere to sit any more: it
// flies off). from: the side it comes from (1 right, -1 left); stay: ms it sits there. The prop's
// gone is true once it has flown off. With perched it just sits there, and its head can turn.
export function birdVisit(me, perch, { delay = 0, stay = 4000, kind = pick(Object.keys(KINDS)), from = 1, perched = false, seed = perched ? 0 : Math.floor(Math.random() * 1e5) } = {}) {
  const colors = KINDS[kind], t0 = clockNow() + delay;
  const o = { kind: 'bird', owner: me, alpha: 1, gone: false, x: 0, y: 0, dir: -from, seg: -1, left: null };
  if (perched) {
    o.drawFront = now => {
      const at = perch();
      if (!at) return;
      blit(birdPx('sit', o.dir, colors, o.head), at.x, at.y, me.s, now, null);
    };
    props.add(o);
    return o;
  }
  let start = null, leaveAt = null;
  o.drawFront = now => {
    const t = now - t0, s = me.s;
    if (t < 0) return;
    const at = perch();
    if (at && leaveAt === null) o.left = { ...at };   // (where it flies in to, and off from, once that is gone)
    if (!start) start = at ? { x: at.x + from * 36 * s, y: at.y - 26 * s } : null;
    if (!start) { done(); return; }
    if (leaveAt === null && (t > IN + stay || (!at && t >= IN))) leaveAt = t;
    const flap = Math.floor(now / BEAT) % 2 ? 'up' : 'down';
    let look = 'sit';
    if (t < IN) {                                   // flying in, slowing as it lands
      const k = easeInOut(t / IN), q = at || o.left;
      o.x = lerp(start.x, q.x, k); o.y = lerp(start.y, q.y, k) - Math.sin(Math.PI * k) * 6 * s;
      o.dir = -from; look = t < IN - 120 ? flap : 'sit';
    } else if (leaveAt === null) {                  // sitting there, doing a little something now and then
      const seg = Math.floor((t - IN) / 650), r = hash(seed, seg, 3), u = ((t - IN) % 650) / 650;
      o.x = at.x; o.y = at.y;
      if (r < 0.22) o.y -= Math.sin(Math.PI * Math.min(1, u * 2.5)) * 1.5 * s;   // a hop
      else if (r < 0.4 && seg !== o.seg) o.dir = -o.dir;                         // it turns round
      else if (r < 0.58 && u < 0.4) look = 'peck';
      else if (r < 0.75 && seg !== o.seg) chirp(o, colors, s);
      o.seg = seg;
    } else {                                        // and off it goes, up and away
      const k = Math.min(1, (t - leaveAt) / OUT), q = o.left;
      o.dir = from; look = flap;
      o.x = q.x + from * 40 * s * k * k; o.y = q.y - 34 * s * k;
      o.alpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      if (k >= 1) { done(); return; }
    }
    blit(birdPx(look, o.dir, colors), o.x, o.y, s, now, null);
  };
  function done() { o.gone = true; props.delete(o); }
  props.add(o);
  return o;
}

// A little chirp: a note rising from its beak, in the colors of its breast.
function chirp(o, colors, s) {
  const art = pick(NOTES).map(([c, r]) => [c, r, colors.b === '#FCE68A' ? '#F28C28' : colors.h]);
  fx.emit({ kind: 'sprite', art, x: o.x + o.dir * 3 * s, y: o.y - 7 * s, vx: o.dir * 2 * s, vy: -6 * s, life: 800, scale: Math.max(1, Math.round(s * 0.45)) });
}
