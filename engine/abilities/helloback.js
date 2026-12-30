// How somebody answers a player skin that crouches at them (playerbows.js). Most crouch back, just as fast. The gods
// don't bend their knees to anyone, and a few others wouldn't either: each of them has a way of its own that suits it.
// Not an ability itself.

import { may, animate, wait, lerp, rand, easeInOut, easeOut } from '../core.js';
import { armOf, differ } from '../arms.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { glowProp } from './headglow.js';

// Who doesn't crouch, by what it does instead:
//   bless   a god: one slow nod in a light of its own, and a few sparks of that come down on whoever greeted it
//   salute  upright, it raises an arm and lowers it again
//   nod     upright, one slow nod with its eyes closed
//   hop     too stiff to bend, it hops, twice
//   dip     one that floats sinks a little, twice, and comes up again
//   wink    a picture can't do more than close its eyes for a moment
//   late    it crouches too, only a good while after
const WAYS = {
  bless: ['ares', 'athena', 'poseidon', 'zeus', 'hades', 'artemis', 'hermes', 'apollo', 'aphrodite', 'persephone', 'anubis', 'bastet'],
  salute: ['nutcracker', 'frankenstein', 'santa', 'robin-hood'],
  nod: ['anansi', 'medusa', 'midas', 'phoenix', 'cthulhu', 'dracula', 'krampus', 'sherlock', 'humpty-dumpty', 'unicorn', 'pegasus', 'kitsune', 'blue-jackal', 'scream'],
  hop: ['jiangshi', 'kasa-obake', 'cactus', 'matryoshka', 'chicken-hut', 'mine', 'goldfish', 'lull'],
  dip: ['cupid'],
  wink: ['mona-lisa'],
  late: ['lag'],
};
const BY = new Map(Object.entries(WAYS).flatMap(([way, ids]) => ids.map(id => [id, way])));

// The light of each god: its middle, and around it.
const LIGHT = {
  ares: ['#FFC46B', '#E2572B'], athena: ['#F2F8FF', '#8FB8F0'], poseidon: ['#C9F6FF', '#3FB8E8'], zeus: ['#FFF6B8', '#FFD23F'], hades: ['#B8FFF0', '#2FD6B5'], artemis: ['#F4F7FF', '#AFC0E6'],
  hermes: ['#FFF3C4', '#F2C14E'], apollo: ['#FFF3B0', '#FFC02E'], aphrodite: ['#FFE3EE', '#FF8FB8'], persephone: ['#FBEBFF', '#C58BE0'], anubis: ['#FFE9A8', '#E5A93A'], bastet: ['#FFE9A8', '#E5A93A'],
};

// By its design: one of the ways above, or 'crouch'.
export const answerOf = design => BY.get(design.id) || (design.body?.bob ? 'dip' : 'crouch');
export const crouches = design => ['crouch', 'late'].includes(answerOf(design));

// The arm it raises: the one on the far side of the other one (to: where that one is, 1 right, -1 left).
function raises({ design: { body: { arms } } }, to) {
  if (!arms || arms.style === 'none') return null;
  const [far, near] = to > 0 ? ['L', 'R'] : ['R', 'L'];
  return differ(arms) && armOf(arms, far)?.missing ? near : far;
}

// Each of them, facing you, with an eye on the one it answers (to: where that one is).
const DOES = {
  async nod(g, to) {
    const me = g.me, p = me.pose, r0 = me.rot;
    await animate(430, g, t => { me.rot = lerp(r0, to * 0.11, easeInOut(t)); p.eyes = t > 0.55 ? 'closed' : to > 0 ? 'right' : 'left'; });
    await wait(330, g);
    await animate(400, g, t => { me.rot = to * 0.11 * (1 - easeInOut(t)); if (t > 0.35) p.eyes = to > 0 ? 'right' : 'left'; });
    me.rot = 0;
  },
  async bless(g, to, other) {
    const me = g.me, colors = LIGHT[me.design.id], most = may(g, 'medium') ? 1 : 0.6, high = () => (me.shape.bh / 2 + me.shape.leg) * me.s;
    const glow = glowProp(me, { power: 0, r: 15, pulse: 0.05, at: () => ({ x: me.x, y: me.y - me.jump - high() }), colors });
    let come = 0;
    try {
      await Promise.all([DOES.nod(g, to), animate(1500, g, t => {
        glow.power = most * (t < 0.35 ? easeOut(t / 0.35) : t < 0.7 ? 1 : 1 - easeInOut((t - 0.7) / 0.3));
        for (; other && come < (t - 0.2) * 24 && come < 14 * most; come++) {
          const top = other.bbox?.t ?? other.y - 17 * other.s, s = other.s;
          fx.emit({ kind: 'square', x: other.x + rand(-8, 8) * s, y: top - rand(0, 6) * s, vx: rand(-1, 1) * s, vy: rand(7, 12) * s, g: 7 * s, life: rand(850, 1200), size: rand(0.8, 1.2), color: colors[come % 3 ? 1 : 0], fade: 0.7 });
        }
      })]);
    } finally { props.delete(glow); }
  },
  async salute(g, to) {
    const me = g.me, p = me.pose, arm = raises(me, to);
    if (!arm) return DOES.nod(g, to);
    const key = `arm${arm}`;
    await animate(300, g, t => { p[key] = 2.35 * easeOut(t); });
    p.eyes = 'closed';
    await wait(560, g);
    p.eyes = to > 0 ? 'right' : 'left';
    await animate(360, g, t => { p[key] = 2.35 * (1 - easeInOut(t)); });
    p[key] = 'side';
  },
  async hop(g) {
    const me = g.me;
    for (let k = 0; k < 2; k++) {
      await animate(250, g, t => { me.jump = 14 * me.s * t * (1 - t); });
      me.jump = 0;
      await wait(70, g);
    }
  },
  async dip(g) {
    const me = g.me, b0 = me.bob, god = me.design.id === 'cupid';
    for (let k = 0; k < 2; k++) await animate(400, g, t => { me.bob = b0 + Math.round(2.4 * Math.sin(t * Math.PI)) * me.s; });
    me.bob = b0;
    if (god) fx.heart(me.x, (me.bbox?.t ?? me.y - 16 * me.s) - 2 * me.s, me.s);
  },
  async wink(g, to) {
    const p = g.me.pose;
    await wait(260, g);
    p.eyes = 'closed'; await wait(420, g);
    p.eyes = to > 0 ? 'right' : 'left'; await wait(200, g);
  },
};

// It answers the other one, on its side `to`. bobs(times): how it crouches, if it does; again: that is the second time (once is
// enough for the proud ones).
export async function answers(g, { to, other, bobs, times = 2, again = false }) {
  const way = answerOf(g.me.design);
  if (way === 'late') { await wait(again ? 500 : 950, g); return bobs(times); }
  if (way === 'crouch') return bobs(times);
  return DOES[again && ['bless', 'salute'].includes(way) ? 'nod' : way](g, to, other);
}
