// Who's inside (Matryoshka): there's a knock from inside, up goes its lid and out jumps a smaller one, and out of
// that one a smaller one, and out of that one Pip. They stand in a row by size and hop, one after the other. On
// the big one's belly there's a pear, on the next one's a bitten one, then a core, and Pip has the pip. Then they
// climb back in, clop, clop, clop, all of them. All of them? Pip has been looking the other way. Pip knocks. Up go
// all the lids at once, one over the other, and in goes Pip from high up.
//
// Where there's no room for a row, all the lids go up and Pip jumps up in the middle, has a look, and drops back.

import { may, easeInOut, wait, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { dollsOf, score, PIP, SPOT, ROW } from './dolls.js';

// All the lids up at once, each over the next smaller one's, and down again, the smallest first.
const TOWER = [28, 19, 11];
export const allUp = (set, t = 0) => TOWER.map((high, i) => set.lidUp(i, t + 70 * i, high, 260));
export const allDown = (set, t = 0) => [2, 1, 0].map((i, k) => set.lidDown(i, t + 170 * k, 170));

// Which side of it has room for the row, or 0.
export function sideForRow(me) {
  const room = roomBeside(me, ROW, { gap: 0 });
  return room ? room.side : 0;
}
// A knock or two from inside.
export async function knocked(g, set, n = 2) {
  const big = set.list[0];
  for (let k = 0; k < n; k++) {
    await score(g, [set.rattle(0, 0, 240)]);
    big.eyes = 'down';
    await wait(k ? 260 : 420, g);
  }
}

async function onTheSpot(g, set) {
  const [big, , , pip] = set.list;
  await score(g, allUp(set));
  big.eyes = 'up';
  await score(g, [[0, 1, () => { Object.assign(pip, { home: false, behind: 0, x: 0, y: -3 }); }], set.leap(PIP, 10, 0, -10, { high: 1, ms: 300 })]);
  // Between the lids and the rest, on nothing at all, it has a look round.
  for (const eyes of ['left', 'right', 'center']) { pip.eyes = eyes; await wait(330, g); }
  await score(g, [set.eyes(PIP, 0, 'down'), set.into(PIP, 2, 260, { high: 2, ms: 420 }), ...allDown(set, 640)]);
}

// Three lids lift just far enough for Pip to peer out, then settle back, smallest first.
async function quiet(g) {
  const me = g.me, set = dollsOf(me, true), [big, , , pip] = set.list;
  const heights = [15, 9, 4];
  const lids = up => heights.map((h, i) => [(up ? i : 2 - i) * 650, 1700, t => {
    set.list[i].lid = Math.round(h * easeInOut(up ? t : 1 - t));
  }]);
  const peek = t => { pip.y = -3 - Math.round(2 * easeInOut(t)); };
  try {
    big.eyes = 'down';
    Object.assign(pip, { home: false, behind: 2, y: -3 });
    await score(g, [...lids(true), [2300, 1000, peek]]);
    for (const eyes of ['left', 'right', 'center']) {
      pip.eyes = eyes;
      await wait(1150, g);
    }
    await score(g, [[0, 1000, t => peek(1 - t)], ...lids(false)]);
    big.eyes = 'center';
    await wait(400, g);
  } finally { set.done(); }
}

export default {
  label: 'Opens up',
  size: 'small',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const rowFits = roomBeside(me, ROW, { gap: 0, prefer: 1 });
    const bigEnough = rowFits && may(g, 'big');
    if (!bigEnough && !may(g, 'medium')) return quiet(g);
    const side = sideForRow(me), away = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right';
    const set = dollsOf(me), [big, one, two, pip] = set.list;
    try {
      await knocked(g, set);
      if (!side || !bigEnough) { await onTheSpot(g, set); await wait(200, g); return; }
      big.eyes = away;
      await score(g, set.allOut(side));
      await wait(260, g);
      // One after the other, up and down the row like a scale.
      set.look('center');
      const row = [0, 1, 2, 3, 2, 1, 0];
      await score(g, row.map((i, k) => set.hops(i, k * 150, 1, 3 + i, 260)));
      await wait(320, g);
      // Pip likes it out here, and sees something over there.
      pip.eyes = away;
      await score(g, [set.leap(PIP, 0, side * (SPOT[PIP] + 5), 0, { high: 4, ms: 260 }), set.leap(PIP, 330, side * (SPOT[PIP] + 9), 0, { high: 3, ms: 240 })]);
      // The next one opens and waits, and shuts again. (It can't see from in there.)
      two.eyes = 'up';
      await score(g, [set.lidUp(2, 0, 11), set.lidDown(2, 620, 190), set.eyes(2, 640, 'closed'), set.eyes(2, 840, 'center')]);
      big.eyes = away;
      await score(g, [...set.in(2, 0), ...set.in(1, 700)]);
      big.eyes = 'closed';
      await score(g, [set.hops(0, 0, 2, 1, 170)]);
      big.eyes = 'center';
      await wait(420, g);
      // Hello?
      for (const eyes of [back, away, back]) { pip.eyes = eyes; await wait(300, g); }
      const step = 9.5;
      await score(g, [0, 1, 2, 3].map(k => set.leap(PIP, k * 210, side * Math.max(10, SPOT[PIP] + 9 - step * (k + 1)), 0, { high: 3, ms: 190 })));
      // Knock, knock.
      const x = pip.x;
      for (let k = 0; k < 3; k++) await score(g, [[0, 170, u => { pip.x = x - side * 1.6 * Math.sin(Math.PI * u); }], set.rattle(0, 80, 160, 0.03)]);
      big.eyes = away; await wait(240, g);
      big.eyes = 'down'; await wait(330, g);
      big.eyes = 'wide';
      pip.eyes = 'up';
      await wait(420, g);
      await score(g, allUp(set));
      await score(g, [set.hops(PIP, 0, 2, 1.5, 130), set.into(PIP, 2, 330, { high: 5, ms: 560 }), ...allDown(set, 900)]);
      big.eyes = 'closed';
      await score(g, [set.hops(0, 0, 1, 2, 240)]);
      fx.heart(me.x, me.y - 17 * me.s, me.s);
      await wait(500, g);
      big.eyes = 'center';
      // It isn't quite quiet in there yet.
      await score(g, [set.rattle(0, 200, 200, 0.03)]);
      big.eyes = 'down'; await wait(360, g);
      big.eyes = 'center'; await wait(150, g);
    } finally {
      set.done();
      if (isCurrent(g)) me.pose.eyes = 'center';
    }
  },
};
