// Her sacred cats (Bastet): the temple of Bubastis kept cats by the thousand, and hers come when
// she calls. She sits up and calls with a ring of gold, and three kittens (ginger, black, white,
// grey or golden) come running in and pile onto the pest in a tumbling cloud of dust, paws and tails
// poking out of it and stars flying. The dust clears, there they sit, proud of themselves, and off
// they trot the way they came. In a duel they pile onto the other.
//
// The kittens are for her cat court too (catcourt.js): kittenProp, runTo.

import { wait, animate, lerp, rand, hash, paced, easeOut } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { sitDown, standUp } from './sitdown.js';
import { groundOf } from './weapons.js';
import { sparkle } from './sunlight.js';
import { soundRings } from './sistrum.js';

// A kitten facing right, its feet on the ground (row 0 is the bottom), F its coat, d its darker
// markings (ears, tail tip), e its eye, n its nose, W its paws. Running (two frames), sitting.
const LOOKS = {
  run1: [
    '......d.d',
    'd.....FFF',
    '.F...FFeF',
    '..FFFFFFn',
    '..FFFFFF.',
    '..W.W..WW',
  ],
  run2: [
    '......d.d',
    'd.....FFF',
    'F....FFeF',
    '.FFFFFFFn',
    '..FFFFFF.',
    '...WW.WW.',
  ],
  sit: [
    '....d.d',
    '....FFF',
    '....FeF',
    '...FFFn',
    'd.FFFF.',
    'FFFFWW.',
  ],
};
const PX = Object.fromEntries(Object.entries(LOOKS).map(([k, rows]) => [k, rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r - rows.length + 1, ch]])))]));
// Their coats: [coat, markings, eye].
export const COATS = [
  ['#E89A4A', '#B5652A', '#8FD14F'],          // ginger
  ['#2E2A36', '#17141C', '#F2D24A'],          // black, gold eyes
  ['#F4F0E8', '#C9C0B2', '#6FB8E8'],          // white, blue eyes
  ['#A39A90', '#6A625B', '#8FD14F'],          // grey tabby
  ['#E7B964', '#8E5A2B', '#8FD14F'],          // golden, like her
];

// A kitten as a prop, behind everyone: its feet at (x, y), facing dir, running (its legs going),
// sitting or hopping (jump: its pixels off the ground). Fade it with alpha.
export function kittenProp(me, { x, y, dir = 1, coat = COATS[0] } = {}) {
  const [F, d, e] = coat, colors = { F, d, e, n: '#E2717F', W: '#FFF4DE' };
  const o = { kind: 'kitten', owner: me, x, y, dir, coat, look: 'sit', jump: 0, alpha: 1, phase: rand(0, 200) };
  o.draw = now => {
    const s = me.s, look = o.look === 'run' ? (Math.floor((now + o.phase) / 110) % 2 ? 'run1' : 'run2') : o.look;
    const px = PX[look], w = LOOKS[look][0].length;
    blit(px.map(([c, r, ch]) => [o.dir > 0 ? c - Math.floor(w / 2) : Math.floor(w / 2) - c, r, colors[ch]]), o.x, o.y - s - o.jump * s, s, now, null);
  };
  props.add(o);
  return o;
}

// The kittens run to where to(k) says (a point on the ground, read every frame) over ms, bouncing
// along; they arrive facing the way they ran. fn(t) runs alongside.
export async function runTo(g, kits, to, ms, fn = () => {}) {
  const from = kits.map(o => ({ x: o.x, y: o.y }));
  kits.forEach((o, k) => { o.look = 'run'; o.dir = Math.sign(to(k).x - o.x) || o.dir; });
  await animate(ms, g, t => {
    kits.forEach((o, k) => {
      const q = to(k), u = easeOut(Math.min(1, t * 1.15 - k * 0.05));
      o.x = lerp(from[k].x, q.x, Math.max(0, u)); o.y = lerp(from[k].y, q.y, Math.max(0, u));
      o.jump = Math.abs(Math.sin((t * ms) / 140 + k)) * 1.2;
    });
    fn(t);
  });
  kits.forEach(o => { o.jump = 0; });
}

// Three coats, never the same twice in a row of kittens.
export const threeCoats = () => [...COATS].sort(() => Math.random() - 0.5).slice(0, 3);

// The dust-up: a churning cloud of dust round (x, y) on the ground, paws, ears and tails of the
// kittens poking out of it, stars flying. Drawn in front of everyone.
function scuffle(me, at, coats) {
  const DUST = ['#F4EEE4', '#E6DCCB', '#D2C5B0'];
  const prop = { kind: 'scuffle', owner: me, alpha: 1 };
  prop.drawFront = now => {
    const s = me.s, q = at(), f = Math.floor(now / 90), px = [];
    for (let y = -7; y <= 0; y++) for (let x = -7; x <= 7; x++) {
      const d = Math.hypot(x / 7, (y + 3.5) / 4);
      if (d > 1 - 0.25 * hash(x + 9, y + 9, f) + 0.05) continue;
      px.push([x, y, DUST[Math.floor(hash(x + 20, y + 20, f) * 3)]]);
    }
    // Bits of kitten flailing out of it: a paw, an ear, a tail, each in a kitten's coat.
    for (let k = 0; k < 3; k++) {
      const a = (f * 0.9 + k * 2.1) % (Math.PI * 2), r = 6.5, c = Math.round(Math.cos(a) * r), rr = Math.round(Math.sin(a) * 3.6 - 3.5);
      const coat = coats[k % coats.length];
      px.push([c, rr, coat[0]], [c + Math.sign(c || 1), rr, k === 1 ? coat[1] : '#FFF4DE']);
    }
    blit(px, q.x, q.y - s, s, now, null);
    if (Math.random() < 0.25) fx.star(q.x + rand(-7, 7) * s, q.y - rand(3, 9) * s, 360);
  };
  props.add(prop);
  return prop;
}

export default {
  label: 'Calls kittens',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe, quick = duel ? paced(g, 0.5) : g;
    const kits = [];
    let call = null, cloud = null;
    try {
      // She sits up and calls them, a ring of gold going out from her.
      await sitDown(quick, dir);
      p.eyes = 'closed';
      call = soundRings(me, () => ({ x: me.x, y: me.y - 9 * s }), { n: 2, every: 200, speed: 40, reach: 18 });
      sparkle(me, me.x, me.y - 12 * s, 6, 6);
      await wait(duel ? 260 : 450, g);
      p.eyes = 'center';
      // In they come running, from behind her, on the pest's ground.
      const ground = () => ({ x: mite.x, y: groundOf(mite) });
      const coats = threeCoats();
      coats.forEach((coat, k) => {
        const kit = kittenProp(me, { x: ground().x - dir * (30 + 9 * k) * s, y: ground().y, dir, coat });
        kit.alpha = 0;
        kits.push(kit);
      });
      await runTo(g, kits, k => ({ x: ground().x - dir * (9 - 4 * k) * s, y: ground().y }), duel ? 720 : 900, t => kits.forEach(o => { o.alpha = Math.min(1, t * 4); }));
      // They pile on in a tumbling cloud of dust.
      kits.forEach(o => { o.alpha = 0; });
      cloud = scuffle(me, ground, coats);
      fx.puff(ground().x, ground().y - 2 * s, s);
      mite.hit = 1;
      for (let k = 0; k < (duel ? 3 : 5); k++) { await wait(duel ? 140 : 170, g); if (!duel) mite.dx += (k % 2 ? 1 : -1) * s; }
      mite.hit = 0;
      killMite(mite);
      props.delete(cloud); cloud = null;
      fx.puff(ground().x, ground().y - 2 * s, s);
      // The dust clears: there they sit, proud of themselves...
      kits.forEach((o, k) => { o.alpha = 1; o.look = 'sit'; o.x = ground().x + (k - 1) * 6 * s; o.dir = k === 2 ? 1 : -1; });
      await wait(duel ? 240 : 500, g);
      // ...and off they trot the way they came, one looking back at her. (In a duel she is up again by the time they are gone.)
      const back = kits.map(o => ({ x: o.x - dir * (duel ? 26 : 40) * s, y: o.y }));
      const gone = runTo(g, kits, k => back[k], duel ? 560 : 1100, t => kits.forEach(o => { o.alpha = 1 - Math.max(0, (t - 0.6) / 0.4); }));
      gone.catch(() => {});
      if (duel) { await wait(200, g); await standUp(quick); }
      await gone;
    } finally {
      for (const o of kits) props.delete(o);
      if (call) props.delete(call);
      if (cloud) props.delete(cloud);
    }
    if (!duel) await standUp(g);
  },
};
