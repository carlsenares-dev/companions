// The woodpecker that comes for Pinocchio's nose. (In the book it takes a thousand of them, on his window sill.) Not an
// ability itself.

import { lerp, wait, animate, easeInOut, easeOut } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { chips } from './longnose.js';

// It looks to the right, its feet on row 0: K its back, W its cheek and breast, R its cap, B its beak, E its eye.
const LOOKS = {
  sit: ['..RRR...', '.RKKKK..', '.KWWEWBB', '.KWWWW..', 'KKKWWW..', 'KKKWW...', 'K..f.f..'],
  peck: ['........', '........', '..RRR...', '.KRKKKK.', 'KKKWWEWB', 'KKWWWW.B', 'K.f.f...'],
  up: ['K.......', 'KK.RRR..', '.KKKKKK.', 'KKKWWEWB', '.WWWWW..', '........', '........'],
  down: ['........', '...RRR..', '.KKKKKK.', 'KKKWWEWB', '.KKWWW..', '.KK.....', '.K......'],
};
const COLORS = { K: '#2B2A33', W: '#FFFFFF', R: '#E5484D', B: '#8A8F9C', E: '#1A1410', f: '#8A8F9C' };
const PX = Object.fromEntries(Object.entries(LOOKS).map(([k, rows]) => [k, rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 3, r - rows.length + 1, COLORS[ch]]])))]));
const REACH = 4;                 // from its feet to the point of its beak

// The bird as a prop at x, y (its feet), looking `dir`.
export function woodpecker(me) {
  const o = { kind: 'woodpecker', owner: me, x: me.x, y: -40 * me.s, dir: 1, look: 'fly', perch: null, alpha: 1 };
  o.drawFront = now => {
    const at = o.perch?.() || o, look = o.look === 'fly' ? (Math.floor(now / 75) % 2 ? 'up' : 'down') : o.look;
    blit(PX[look].map(([c, r, ch]) => [o.dir > 0 ? c : -c, r, ch]), at.x, at.y, me.s, now, null);
  };
  props.add(o);
  return o;
}

// It flies to at() from the side it's on, or off to there.
async function flyTo(g, bird, at, ms) {
  const a = { x: bird.x, y: bird.y };
  bird.look = 'fly';
  await animate(ms, g, t => {
    const q = at(), k = easeInOut(t), s = g.me.s;
    bird.x = lerp(a.x, q.x, k); bird.y = lerp(a.y, q.y, k) + Math.sin(Math.PI * t) * 5 * s;
  });
}

// It comes, sits down near the tip of his nose and drums it off bit by bit, until there is only `left` of it.
// each() runs whenever a bit is gone.
export async function drumOff(g, nose, bird, { left = 0, each = () => {} } = {}) {
  const me = g.me, s = me.s, dir = me.face, spot = () => nose.at(Math.max(0, nose.len - REACH - 1));
  bird.x = spot().x + dir * 46 * s; bird.y = spot().y - 34 * s; bird.dir = -dir;
  await flyTo(g, bird, spot, 950);
  bird.look = 'sit'; bird.perch = spot;
  nose.shake(0.05);
  await wait(420, g);
  bird.dir = dir;
  await wait(300, g);
  while (nose.len > left + 0.01) {
    for (let k = 0; k < 4; k++) {
      bird.look = 'peck';
      chips(me, nose.tip(), 2, dir);
      nose.shake(0.03);
      await wait(55, g);
      bird.look = 'sit';
      await wait(50, g);
    }
    nose.len = Math.max(left, nose.len - 3);
    chips(me, nose.tip(), 5, dir);
    each();
    await wait(230, g);
  }
}

// And off it goes, up and away.
export async function flyOff(g, bird) {
  const me = g.me, s = me.s, at = bird.perch?.() || bird, dir = bird.dir;
  Object.assign(bird, { x: at.x, y: at.y, perch: null, look: 'fly' });
  const a = { ...at };
  await animate(900, g, t => { bird.x = a.x + dir * 60 * s * t * t; bird.y = a.y - 46 * s * easeOut(t); });
  props.delete(bird);
}
