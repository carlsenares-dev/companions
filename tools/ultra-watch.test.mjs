// Whoever watches a duel as a big attack is aimed at it: it ends what it was doing where it is seen, before the attack begins,
// and from then on only the attack moves it. Whoever it isn't aimed at goes on as ever.
import test from 'node:test';
import assert from 'node:assert/strict';
import { feet, scene, steps, ultras } from './lib/ultra-bystanders.mjs';

const { ability, readyUltras } = await import('../engine/abilities.js');
const { travelTo } = await import('../engine/travel.js');
const { animate, tick, wait } = await import('../engine/core.js');
const { clockNow } = await import('../engine/clock.js');
const { props } = await import('../engine/stage.js');
const { watch } = await import('../engine/fights.js');

const FALL = 5, CARRIED = 16;              // the most a frame of a fall is, and one of an attack that carries somebody or strikes it down (its own pixels)

// Another hop of its own for one of them, once, and the big attack's beginning heard of.
// (name: of which of its big attacks, its first one if not said.)
function staged({ name = null, hop = null, begins = () => {} }) {
  const undo = [];
  return {
    undo: () => { for (const back of undo.reverse()) back(); },
    prepare(cast) {
      const attack = ability(name ?? readyUltras(cast.A.design)[0]), play = attack.ultra;
      attack.ultra = (g, targets, strike) => { begins(targets); return play(g, targets, strike); };
      undo.push(() => { attack.ultra = play; });
      if (!hop) return;
      const own = ability(cast.C.design.moves.hop), normal = own.hop;
      let once = false;
      own.hop = (target, g, s) => {
        if (g.me !== cast.C || once) return normal(target, g, s);
        once = true;
        return hop(g, cast);
      };
      undo.push(() => { own.hop = normal; });
    },
  };
}
const TRIPS = ['hook', 'wormhole'];

for (const { id, name } of ultras) for (const move of ['walk', 'hook', 'wormhole', 'duck', 'byte']) {
  test(`${id}/${name} takes over a watcher during ${move}`, async () => {
    let began, at, run, size, me, unready;
    const stage = staged({
      name,
      hop: ['duck', 'byte'].includes(move) ? null : (g, { C, E }) => travelTo({ ...(move === 'hook' ? E.anchor : C.anchor), dx: 360 }, g, move),
      begins() {
        began = clockNow();
        const is = { 'without a place': !me.anchor, 'on its way': me.moving, turned: me.rot, 'in the air': me.jump, 'half seen': me.alpha < 1, 'in another size': me.s !== size,
          'holding on': [...props].some(p => p.owner === me && TRIPS.includes(p.kind)) };
        unready = Object.keys(is).filter(how => is[how]);
      },
    });
    try {
      await scene(id, async ({ world, C, E, D }) => {
        assert.deepEqual(unready, [], 'on its feet as it begins');
        assert.ok(began - at <= 550, `it began ${began - at} ms after`);
        assert.equal(D.watchRuns.get(C), run);
        assert.ok(D.ultra.targets.includes(C));
        let popped = false;
        await world.until(() => {
          popped ||= C.alpha < .1;
          return D.result && C.idle && E.idle;
        }, 35000);
        assert.ok(D.ultra.struck.has(C) && popped);
        assert.equal(C.s, size);
        assert.ok(C.anchor && C.alpha === 1 && !C.moving && !C.rot);
        assert.deepEqual(world.errors.map(String), []);
      }, {
        name,
        shelfId: move === 'byte' ? 'byte' : 'duck',
        prepare(cast) { me = cast.C; size = me.s; stage.prepare(cast); },
        async during({ world, D, C, E }) {
          run = D.watchRuns.get(C);
          await world.until(() => {
            if (move === 'wormhole') return C.alpha < .98 && C.rot;
            if (move === 'walk') return C.moving && C.x < 1090;
            if (move === 'hook') return C.moving && C.x < 1110 && feet(C) < 458;
            return C.jump > 4;
          }, 9500);
          at = world.now;
          steps(world, [C, E], (who, far) => {
            const most = (D.ultra && !began ? FALL : CARRIED) * who.s;
            assert.ok(far <= most, `${who.design.id} went ${far.toFixed()} px in a frame at ${world.now - at} ms`);
          });
        },
      });
    } finally { stage.undo(); }
  });
}

for (const { id, name } of ultras) test(`${id}/${name} begins in the frame it lets loose in when nobody has anything to end`, async () => {
  let loose, began;
  const stage = staged({ name, begins() { began = clockNow(); } });
  try {
    await scene(id, async ({ D }) => {
      assert.equal(D.ultra.targets.length, 3);
      assert.equal(began, loose);
    }, {
      name,
      prepare: stage.prepare,
      async during({ world, D, C, E }) {
        await world.until(() => [C, E].every(me => !me.jump && !me.moving && me.pose.armL !== 'up'));
        let U = null;
        Object.defineProperty(D, 'ultra', { configurable: true, get: () => U, set(v) { U = v; if (v) loose ??= clockNow(); } });
      },
    });
  } finally { stage.undo(); }
});

test('one that is too high up to be down in time is left out, comes down by itself and goes on watching', async () => {
  const targets = [];
  let at, began;
  const stage = staged({ hop: (g, { C }) => animate(3000, g, t => { C.jump = 400 * Math.sin(Math.PI * t); }), begins: list => { began = clockNow(); targets.push(...list); } });
  try {
    await scene('ares', async ({ world, D, B, C, E }) => {
      assert.ok(began - at <= 550, `it began ${began - at} ms after`);
      assert.deepEqual(new Set(targets), new Set([B, E]));
      const run = D.watchRuns.get(C);
      let seen = true;
      world.runtime.on('drawn', () => { seen &&= C.alpha === 1; });
      await world.until(() => C.anchor && !C.jump && feet(C) === 460, 3000);
      assert.ok(D.ultra.on, 'down again long before it is over');
      await world.until(() => !D.ultra.on, 20000);
      assert.equal(D.watchRuns.get(C), run, 'it still watches');
      await world.until(() => D.result && [B, C, E].every(me => me.idle), 35000);
      assert.ok(seen && !D.ultra.struck.has(C) && D.ultra.struck.has(E));
      assert.deepEqual(world.errors.map(String), []);
    }, {
      aims: 2,
      prepare: stage.prepare,
      async during({ world, C }) {
        await world.until(() => C.jump > 300, 9500);
        at = world.now;
        steps(world, [C], (who, far) => assert.ok(far <= FALL * who.s, `${far.toFixed()} px in a frame at ${world.now - at} ms`));
      },
    });
  } finally { stage.undo(); }
});

// An attack that takes its time, and does nothing to anybody until the blow.
const slow = async (g, targets, strike) => { await wait(7000, g); targets.forEach(strike); };
const beside = (world, me, o, off) => world.place(me.design.id, 'floor', o.x + off);

test('whoever has been struck and does something else by now is not pushed aside for the one that goes down there', async () => {
  await scene('ares', async ({ world, D, B, E }) => {
    await world.until(() => D.ultra.struck.has(E), 3000);
    world.runtime.commands.run(E, g => wait(4000, g));
    await world.play(50);
    beside(world, E, B, 12);
    const x = E.x;
    let moved = 0, together = 0;
    world.runtime.on('drawn', () => { if (B.alpha === 1 && D.ultra.on) { together++; moved = Math.max(moved, Math.abs(E.x - x)); } });
    await world.play(400);
    assert.ok(together > 10 && moved < 0.01, `${moved} pixels, in ${together} frames`);
    assert.deepEqual(world.errors.map(String), []);
  }, { ultra: async (g, targets, strike) => { await wait(300, g); targets.forEach(strike); await wait(2500, g); } });
});

test('whoever it is aimed at starts nothing of its own until it is struck', async () => {
  await scene('ares', async ({ world, D, B, C, E }) => {
    await world.play(100);
    beside(world, E, B, 110);
    const x = E.x;
    let moved = 0, struck = false;
    world.runtime.on('drawn', () => {
      struck ||= D.ultra.struck.size > 0;
      if (!struck) moved = Math.max(moved, C.jump, E.jump, Math.abs(E.x - x) - 1, C.moving || E.moving ? 100 : 0);
    });
    await world.until(() => !D.ultra.on, 9000);
    assert.equal(moved, 0);
    assert.ok(D.ultra.struck.has(C) && D.ultra.struck.has(E));
  }, { ultra: slow });
});

test('whoever it is not aimed at ends its hop, cheers on and steps aside as ever', async () => {
  let left = 0;
  await scene('ares', async ({ world, D, B, C, E }) => {
    assert.deepEqual(D.ultra.targets, [B]);
    assert.ok(C.jump > 0, 'still in the air');
    let ground = 0, hops = 0;
    world.runtime.on('drawn', () => { if (!C.jump) ground = 1; else if (ground) { ground = 0; hops++; } });
    await world.play(100);
    beside(world, E, B, 110);
    const x = E.x;
    await world.play(1500);
    left = Math.abs(E.x - x);
    await world.until(() => !D.ultra.on, 9000);
    assert.ok(hops > 0 && left > 40, `${hops} more hops, ${left.toFixed()} px aside`);
    assert.deepEqual([...D.ultra.struck], [B]);
  }, { all: false, ultra: slow, during: ({ world, C }) => world.until(() => C.jump > 4, 9500) });
});

test('whoever comes to watch once it has begun goes on as ever, and is not struck', async () => {
  await scene('ares', async ({ world, D, C, E }) => {
    await world.play(200);
    world.runtime.commands.run(E, g => watch(g, D));
    let hop = 0;
    world.runtime.on('drawn', () => { if (D.ultra.on) hop = Math.max(hop, E.jump); });
    await world.until(() => !D.ultra.on, 9000);
    assert.ok(hop > 4);
    assert.ok(D.ultra.struck.has(C) && !D.ultra.struck.has(E));
  }, { ultra: slow });
});

test('a claim stops both awe and the watcher through the last frame', async () => {
  let done = false;
  await scene('ares', async ({ world, D, B, C }) => {
    const kept = [];
    world.runtime.on('drawn', () => {
      if (!done) for (const me of [B, C]) kept.push([me.rot, me.pose.eyes, me.pose.armL, me.jump].join());
    });
    await world.play(3100);
    assert.ok(kept.length > 300);
    assert.deepEqual(new Set(kept.slice(4)), new Set(['0.34,closed,hold,28']));
    done = true;
    await world.until(() => !D.ultra.on);
  }, { ultra: async (g, targets, strike) => {
    await tick(g);
    for (const o of targets) {
      strike.claim?.(o);
      Object.assign(o, { rot: .34, jump: 28 });
      Object.assign(o.pose, { eyes: 'closed', armL: 'hold' });
    }
    while (!done) await tick(g);
    targets.forEach(strike);
  } });
});
