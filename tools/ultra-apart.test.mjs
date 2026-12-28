// A big attack begun close to the other one, further off and far away, to either side, with one watching on each side of the two: as they are
// drawn nobody is over anybody else as long as it lasts, and nobody is put somewhere as it ends.
//   node --test tools/ultra-apart.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene, steps, ultras } from './lib/ultra-bystanders.mjs';
import { overlap } from './fights/squares.mjs';

const FEW = 6;                             // frames in which two of them may touch: a landing, a push apart (a tenth of a second)
const FALL = 5;                            // the most a frame of a fall is here (its own pixels)

// (And once at one end of the screen, with one that watches from a window.)
for (const { id, name } of ultras) for (const [gap, side] of [90, 200, 400].flatMap(gap => [[gap, 1], [gap, -1]]).concat([[360, 0]])) {
  test(`${id}/${name}, ${gap} px from the other one ${side ? `on the ${side > 0 ? 'right' : 'left'}` : 'at one end'}, has nobody over anybody else`, async t => {
    await scene(id, async ({ world, D, A, B, C, E }) => {
      const cast = [A, B, C, E], over = new Map(), jumps = [];
      let ended = 0;
      const stop = world.runtime.on('drawn', now => {
        if (!D.ultra.on) ended ||= now;
        cast.forEach((a, i) => cast.slice(i + 1).forEach(b => {
          if (!D.ultra.on || Math.min(a.alpha, b.alpha) < .5 || overlap(a, b, now).n < 3) return;
          const who = `${a.design.id} and ${b.design.id}`;
          over.set(who, [...(over.get(who) ?? []), Math.round(now - D.at0)]);
        }));
      });
      D.at0 = world.now;
      steps(world, cast, (me, far) => { if (ended && world.now - ended < 1500 && far > FALL * me.s) jumps.push(`${me.design.id} ${far.toFixed()} px, ${Math.round(world.now - ended)} ms after`); });
      await world.until(() => ended && world.now - ended > 1500, 20000);
      stop();
      const said = [...over].map(([who, l]) => `${who} ${l.length} frames, ${l[0]} to ${l.at(-1)} ms`);
      if (said.length) t.diagnostic(said.join('; '));
      assert.deepEqual([...over].filter(([, l]) => l.length > FEW).map(([who, l]) => `${who}: ${l.length} frames`), []);
      assert.deepEqual(jumps, []);
      assert.deepEqual(world.errors.map(String), []);
    }, {
      name,
      during({ world, A, B, C, E }) {
        if (!side) return;
        const x = 800 - side * gap / 2, at = { [A.design.id]: x, [B.design.id]: x + side * gap, [E.design.id]: x + side * (gap + 170), [C.design.id]: x - side * 190 };
        for (const who in at) world.place(who, 'floor', at[who]);
      },
    });
  });
}
