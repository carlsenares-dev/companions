// A big attack begun close to the other one, further off and far away, to either side, with one watching on each side of the two: as they are
// drawn nobody is over anybody else as long as it lasts, and nobody is put somewhere as it ends.
//   node --test tools/ultra-apart.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { feet, scene, steps, ultras } from './lib/ultra-bystanders.mjs';
import { overlap } from './fights/squares.mjs';

const { props } = await import('../engine/stage.js');

const FEW = 6;                             // frames in which two of them may touch: a landing, a push apart (a tenth of a second)
const FALL = 5;                            // the most a frame of a fall is here (its own pixels)
const LEAP = 8;                            // and of the winner's leap over to the one it helps up, from one end of the screen to the other
const RUN = 8;                             // and of a leap over somebody, for whoever runs from it by itself

// Where they stand: [how it is said, { screen, x: her, the one it is for, the one further off, and the one on the other side }]. For Aphrodite's, whom
// they run past: where there is little room on her side, and where one has to get past her.
const PLACES = {
  aphrodite: [['with little room on one side', { screen: [760, 480], x: [500, 590, 700, 310] }], ['with little room and one that passes her', { screen: [760, 480], x: [400, 490, 700, 210] }],
    ['near one end, with one that passes her', { x: [1200, 1290, 1490, 980] }]],
};

// (And once at one end of the screen, with one that watches from a window.)
const usual = [90, 200, 400].flatMap(gap => [1, -1].map(side => {
  const x = 800 - side * gap / 2;
  return [`${gap} px from the other one on the ${side > 0 ? 'right' : 'left'}`, { x: [x, x + side * gap, x + side * (gap + 170), x - side * 190] }];
})).concat([['360 px from the other one at one end', {}]]);
for (const { id, name } of ultras) for (const [where, { screen, x }] of [...usual, ...PLACES[id] ?? []]) {
  test(`${id}'s ${name}, ${where}, has nobody over anybody else`, async t => {
    let look = null;
    await scene(id, async ({ world, D, A, B, C, E }) => {
      const cast = [A, B, C, E], over = new Map(), jumps = [], last = new Map(), far = { most: 0 };
      let ended = 0;
      const stop = world.runtime.on('drawn', now => { if (!D.ultra.on) ended ||= now; });
      // As each of them has just been drawn: the attack may put it back right after that.
      look = now => {
        if (!D.ultra.on) return;
        for (const me of cast) {
          const at = me.alpha > .5 ? [me.x, feet(me)] : null, was = last.get(me), px = at && was ? Math.hypot(at[0] - was[0], at[1] - was[1]) / me.s : 0;
          last.set(me, at);
          if (px > far.most) Object.assign(far, { most: px, said: `${me.design.id} ${px.toFixed(1)} of its pixels at ${Math.round(now - D.at0)} ms` });
        }
        cast.forEach((a, i) => cast.slice(i + 1).forEach(b => {
          if (Math.min(a.alpha, b.alpha) < .5 || overlap(a, b, now).n < 3) return;
          const who = `${a.design.id} and ${b.design.id}`;
          over.set(who, [...(over.get(who) ?? []), Math.round(now - D.at0)]);
        }));
      };
      D.at0 = world.now;
      steps(world, cast, (me, far) => { if (ended && world.now - ended < 1500 && far > (me === D.result?.winner ? LEAP : FALL) * me.s) jumps.push(`${me.design.id} ${far.toFixed()} px, ${Math.round(world.now - ended)} ms after`); });
      await world.until(() => ended && world.now - ended > 1500, 20000);
      stop();
      const said = [...over].map(([who, l]) => `${who} ${l.length} frames, ${l[0]} to ${l.at(-1)} ms`);
      if (said.length) t.diagnostic(said.join('; '));
      t.diagnostic(`the furthest in a frame: ${far.said}`);
      assert.deepEqual([...over].filter(([, l]) => l.length > FEW).map(([who, l]) => `${who}: ${l.length} frames`), []);
      if (id === 'aphrodite') assert.ok(far.most <= RUN, far.said);
      assert.deepEqual(jumps, []);
      assert.deepEqual(world.errors.map(String), []);
    }, {
      name, screen,
      prepare() { props.add({ kind: 'look', drawFront: now => look?.(now) }); },
      during({ world, A, B, C, E }) { [A, B, E, C].forEach((me, i) => { if (x) world.place(me.design.id, 'floor', x[i]); }); },
    });
  });
}
