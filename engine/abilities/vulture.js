// Its sacred vulture (Ares's bird in the myths) pays it a visit: it comes gliding down out of the
// sky in a wide curve, flapping, lands on the tip of its spear with a little ruffle, looks about,
// preens, eyes its master, and flies off again. It looks up at it the whole time.
//
// It needs a spear it carries upright (its arms' "grip", see weapons.js): the bird lands on its tip.

import { lerp, rand, pick, wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { weaponOf, itemPx, reachOf, fist, along } from './weapons.js';

const COLORS = { B: '#2B211D', b: '#4A3A31', d: '#1A1412', W: '#E9E1CF', w: '#B9AE98', h: '#D98A7A', H: '#F0B0A0', e: '#14100E', k: '#E6D7B0', t: '#9C9282' };
const FEATHERS = ['#2B211D', '#4A3A31'];
const sprite = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, COLORS[ch]]])));
// Facing right; (0, 0) is its top-left. Perched its feet are on row 8, at columns 2 and 4.
const LOOKS = {
  perched: sprite([
    '.....hH.',
    '....hHek',
    '...WWh..',
    '..BWWw..',
    '.BBBBBb.',
    'BBbBBBb.',
    'BbbbBb..',
    '.dbBB...',
    '..t.t...',
  ]),
  preen: sprite([
    '........',
    '........',
    '...WWw..',
    '..BWWhH.',
    '.BBBBhek',
    'BBbBBBb.',
    'BbbbBb..',
    '.dbBB...',
    '..t.t...',
  ]),
  ruffle: sprite([
    '.....hH.',
    '....hHek',
    'b..WWh..',
    'bBBWWw.b',
    '.BBBBBbb',
    'BBbBBBb.',
    'BbbbBb..',
    '.dbBB...',
    '..t.t...',
  ]),
  up: sprite([
    'bb...........',
    '.bBB.........',
    '..bBBB....hH.',
    '...bBBBWWhHek',
    '..dBBBBBWw...',
    '.d..BBBB.....',
    '.....t.......',
  ]),
  glide: sprite([
    '..........hH.',
    '...bBBBWWhHek',
    'bbBBBBBBWw...',
    '.dBBBBBB.....',
    '.....t.......',
  ]),
  down: sprite([
    '..........hH.',
    '....BBBWWhHek',
    '..dBBBBBWw...',
    '.d.bBBBB.....',
    '...bBB.t.....',
    '..bB.........',
    '.bb..........',
  ]),
};
const FEET = [3, 8];              // where its feet are in the perched look (its pixels from the top-left)
const FLAPS = ['up', 'glide', 'down', 'glide'];

// The bird as a prop: at (x, y) (its feet), facing dir, in a look; flapping cycles its wings.
function bird(me) {
  const v = { kind: 'vulture', owner: me, x: 0, y: 0, dir: 1, look: 'glide', flap: false, alpha: 1, s: me.s };
  v.drawFront = now => {
    const look = v.flap ? FLAPS[Math.floor(now / 90) % FLAPS.length] : v.look, px = LOOKS[look], s = v.s;
    const W = Math.max(...px.map(q => q[0])) + 1, H = Math.max(...px.map(q => q[1])) + 1;
    const fx0 = look === 'perched' || look === 'preen' || look === 'ruffle' ? FEET[0] : 5, fy0 = H;
    const flipped = v.dir > 0 ? px : px.map(([c, r, t]) => [W - 1 - c, r, t]), ox = v.dir > 0 ? fx0 : W - 1 - fx0;
    blit(flipped, v.x - (ox + 0.5) * s, v.y - fy0 * s, s, now, null);
  };
  props.add(v);
  return v;
}

export default {
  label: 'Vulture visit',
  size: 'big',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, reach = reachOf(itemPx(me, weaponOf(me)));
    if (!reach) return;
    setShape(me, 'normal', 'front');
    await wait(120, g);
    const perch = () => { const t = along(me, fist(me), 0, reach); return { x: t.x, y: t.y - 0.5 * s }; };   // the spear's tip
    const side = Math.random() < 0.5 ? 1 : -1;            // it comes in from that side
    const v = bird(me);
    try {
      // Down out of the sky in a wide curve, flapping, then a glide in to land.
      const sky = { x: me.x + side * 90 * s, y: Math.max(-20 * s, me.y - 90 * s) };
      v.dir = -side; v.flap = true;
      p.eyes = 'up';
      await animate(1700, g, t => {
        const q = perch(), k = easeInOut(t);
        v.x = lerp(sky.x, q.x, k) + Math.sin(Math.PI * k) * side * 18 * s;
        v.y = lerp(sky.y, q.y, easeOut(t));
        if (t > 0.8) { v.flap = false; v.look = t > 0.93 ? 'down' : 'glide'; }
        p.eyes = v.x < me.x - 6 * s ? 'left' : v.x > me.x + 6 * s ? 'right' : 'up';
      });
      Object.assign(v, perch(), { look: 'ruffle' });
      fx.emit({ kind: 'square', x: v.x, y: v.y - 3 * v.s, vx: rand(-4, 4) * s, vy: -rand(2, 5) * s, g: 20 * s, life: 600, size: 0.5, color: pick(FEATHERS), fade: 1 });
      await wait(260, g);
      // Perched: a look around, a preen, a look down at its master.
      v.look = 'perched'; p.eyes = 'up';
      await wait(700, g);
      v.dir = -v.dir; await wait(600, g);
      v.look = 'preen'; await wait(500, g);
      v.look = 'perched'; await wait(300, g);
      v.look = 'preen'; await wait(400, g);
      v.look = 'perched'; v.dir = me.x < v.x ? -1 : 1;
      await wait(800, g);
      v.look = 'ruffle'; await wait(220, g);
      // Off again, up and away.
      const from = { x: v.x, y: v.y }, away = Math.random() < 0.5 ? 1 : -1;
      v.dir = away; v.flap = true;
      await animate(1300, g, t => {
        v.x = from.x + away * 80 * s * t * t;
        v.y = from.y - 70 * s * t + Math.sin(t * 12) * s;
        v.alpha = t > 0.75 ? (1 - t) / 0.25 : 1;
        p.eyes = 'up';
      });
    } finally {
      props.delete(v);
      p.eyes = 'center';
    }
    await wait(200, g);
  },
};
