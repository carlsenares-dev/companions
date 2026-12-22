// A window can close under a companion at any moment. Standing or under way, its move ends there and it falls
// (follow in runtime/index.js): a move never goes on to read where a closed window is.
// The moves here are made up ones, put in the place of a companion's own thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, trial, soak } from './soak/interrupt.mjs';

const E = await open();
await E.loadAbilities(E.designs);
const { wait, animate, tick } = await import('../engine/core.js');
const { travelTo, baseOf } = await import('../engine/travel.js');
const { discoverLedges } = await import('../engine/world.js');
const [mover, key] = E.ids.map(id => [id, E.catalog.ownIdle(E.designs[id]).find(k => E.ability(k)?.idle && !E.ability(k).partners)]).find(([, k]) => k);
const company = ['duck'];

// Plays `idle` for as long as `job` takes.
async function made(idle, job) {
  const move = E.ability(key), was = move.idle;
  move.idle = idle;
  try { return await job(); } finally { move.idle = was; }
}
const spotOn = (id, at) => { const ledge = discoverLedges().find(l => l.id === `${id}:top`), q = ledge.geom(); return { ledge, dx: (q.x2 - q.x1) * at, rest: 'stand' }; };
const WAYS = { walk: ['mid', 0.9], hop: ['left', 0.5], jetpack: ['right', 0.5], hook: ['right', 0.5], wormhole: ['left', 0.5], skywindows: ['right', 0.5], parachute: ['left', 0.5], undefined: ['left', 0.5] };

for (const [way, goal] of Object.entries(WAYS)) {
  test(`${way === 'undefined' ? 'the way it picks itself' : way}: where it is going closes`, async () => {
    let went = 0;
    const go = async g => {
      const spot = spotOn(...goal);
      went = 0;
      await travelTo(spot, g, way === 'undefined' ? undefined : way);
      went = spot.ledge.geom().x1;                              // (as moves do: it's there, or this isn't reached)
      await wait(400, g);
    };
    await made(go, async () => {
      const whole = await trial(E, mover, key, { company, seed: 1 });
      assert.deepEqual([whole.left, whole.errors, went > 0], [[], [], true], 'the whole trip');
      const [from, to] = [whole.walks[0][0], whole.walks.at(-1)[1]];
      for (const part of [0.02, 0.3, 0.6, 0.9, 0.98]) {
        const got = await trial(E, mover, key, { kind: 'window', when: 1, length: Math.min(from + (to - from) * part, to - 75), company, seed: 1 });
        assert.deepEqual([got.tested, got.left, got.errors, went], [true, [], [], 0], `at ${part} of the way: ${got.note}`);
      }
    });
  });
}

test('one that moves about by hand is cut short when its own window closes', async () => {
  let read = null;
  const about = async g => {
    const me = g.me, base = baseOf(me.anchor), x0 = me.x;
    read = null;
    me.moving = true;
    try { await animate(3000, g, t => { me.x = x0 + 60 * Math.sin(t * 6); }); read = base.geom().x1; } finally { me.moving = false; }
    await tick(g);
  };
  await made(about, async () => {
    const got = await trial(E, mover, key, { kind: 'window', when: 1, length: 1500, company, seed: 1 });
    assert.deepEqual([got.tested, got.left, got.errors, read], [true, [], [], null]);
  });
});

test('the long random run closes windows under whoever walks, and sees a move that can\'t take it', async () => {
  // (It remembers a window it isn't on any more, which the rule can't know.)
  const breaks = async g => {
    const start = baseOf(g.me.anchor);
    await travelTo(spotOn('left', 0.5), g, 'jetpack');
    await wait(500, g);
    return start.geom().x1;
  };
  const lines = [];
  await made(breaks, async () => {
    const fine = await soak(E, { names: [mover], moves: [key], kinds: ['walking'], times: 3, with: company }, line => lines.push(line));
    assert.deepEqual([fine.bad, fine.cuts], [0, 3], lines.join('\n'));
    const bad = await soak(E, { names: [mover], moves: [key], kinds: ['startwindow'], times: 3, with: company }, line => lines.push(line));
    assert.ok(bad.bad > 0, lines.join('\n'));
  });
});
