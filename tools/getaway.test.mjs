// Out of the way of a big attack in the last moment (engine/getaway.js): every god, in each of the ways an attack can ask for. It waits until it is
// almost too late, is off its place at the blow, comes down on its feet where it was going, and leaves nothing of itself behind.
//   node --test tools/getaway.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { LoggedCanvas } from './lib/logged-canvas.mjs';
import { makeStage, crooked, props, fx, env, loadAbilities, spotPoint, FLOOR } from './lib/pretend-stage.mjs';
import { designs } from './lib/live.mjs';

globalThis.document = { createElement: () => new LoggedCanvas() };
await loadAbilities(designs);
const { findWay, getAway } = await import('../engine/getaway.js');
const { spanOf } = await import('../engine/companion.js');
const { room } = await import('../engine/abilities/miss.js');

const GODS = Object.keys(designs).filter(id => designs[id].fight?.god || designs[id].fight?.godmode);
const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s, tall = me => (me.shape.bh + me.shape.leg) * me.s;
// What an attack asks for, and so long before its blow (ms).
const WAYS = {
  'to the side': { ways: () => [{ side: 1 }], ms: 440 },
  'to the side, with time to spare': { ways: () => [{ side: 1 }], ms: 900 },
  'low to the side': { ways: () => [{ side: -1, low: true }], ms: 440 },
  'up and over it, early': { ways: () => [{ side: -1, over: 0.5 * env.H, early: 300 }], ms: 800 },
  'up and down again': { ways: () => [{ side: 0, over: 0.4 * env.H, after: 700 }], ms: 440 },
  'where nothing is asked for': { ways: () => [], ms: 440 },
};
const span = me => { const g = FLOOR.geom(); return { lo: g.x1 + half(me), hi: g.x2 - half(me), g }; };
const kit = { span: (me, ledge) => (ledge.id === FLOOR.id ? span(me) : null), crowded: () => false };

async function away(who, { ways, ms }, { at = 0.5, by = 0.3, crowded = kit.crowded } = {}) {
  const stage = makeStage({ seed: who, w: 384, h: 216, s: 5, canvas: new LoggedCanvas() });
  try {
    const me = stage.add(designs[who], 'floor', at * 384), other = stage.add(designs[who === 'zeus' ? 'ares' : 'zeus'], 'floor', by * 384);
    await stage.play(300);
    const place = { x: me.x, y: me.y }, way = findWay(me, other, place, ways(), { ...kit, crowded }), blow = stage.now() + ms, saw = { way, place, me, high: 0, left: null };
    let done = false;
    stage.run(me, async g => { await getAway(g, other, place, way, ms, { face: () => {}, drop: () => { throw new Error('it fell'); } }); done = true; });
    assert.ok(await stage.play(6000, () => {
      const t = stage.now(), off = Math.abs(me.x - place.x) > 1.6 * half(me) || me.jump > tall(me);
      if (me.jump > 0 || Math.abs(me.x - place.x) > me.s) saw.left ??= blow - t;
      if (off) saw.off ??= blow - t;
      if (t < blow) saw.atBlow = me.jump;
      if (t < blow - (way.early ?? 0)) saw.up = me.jump;
      saw.high = Math.max(saw.high, me.jump);
      if (saw.left != null && me.anchor && !me.moving) saw.lands ??= t - blow;
      return done;
    }), `${who} never came down`);
    saw.end = { x: me.x, y: me.y };
    await stage.play(700, () => !(props.size + fx.count()));
    Object.assign(saw, { errors: stage.errors.map(e => e.stack ?? String(e)), bent: crooked(me).filter(what => !what.startsWith('eyes')), rest: [...props].map(p => p.kind) });
    return saw;
  } finally { stage.done(); }
}

for (const [name, how] of Object.entries(WAYS)) test(`every god gets away: ${name}`, async t => {
  for (const who of GODS) {
    const saw = await away(who, how), { way, place, me } = saw, to = spotPoint(me, way.spot), early = way.early ?? 0;
    t.diagnostic(`${who}, ${name}: goes ${Math.round(saw.left)} ms before the blow, off its place ${Math.round(saw.off)} ms before it, down again ${Math.round(saw.lands)} ms after it, ${Math.round(saw.high / env.S)} pixels high`);
    assert.deepEqual([saw.errors, saw.bent, saw.rest], [[], [], []], who);
    assert.ok(saw.left - early > 200 && saw.left - early < 520, `${who} goes in the last moment: ${saw.left}`);
    assert.ok(saw.off - early > 40, `${who} is off its place in time: ${saw.off}`);
    assert.ok(Math.hypot(saw.end.x - to.x, saw.end.y - to.y) < 1, `${who} is where it was going`);
    if (way.over) assert.ok(saw.up > 0.93 * way.over && (!way.after || saw.atBlow > 0.5 * way.over), `${who} is up there: ${saw.up} and ${saw.atBlow} of ${way.over}`);
    else assert.ok(Math.abs(to.x - place.x) > room() && Math.sign(to.x - place.x) === how.ways()[0].side, `${who} goes to that side`);
    if (way.after) assert.ok(saw.lands >= way.after - 20, `${who} comes down when it may: ${saw.lands}`);
    if (way.low) assert.ok(saw.high <= 8 * env.S, `${who} stays low: ${saw.high}`);
  }
});

test('with no room on the near side it goes further, and past the other one', async () => {
  for (const who of GODS) {
    const { way, end, errors, me } = await away(who, WAYS['to the side'], { at: 0.6, by: 0.4 });
    assert.ok(end.x > 0.6 * env.W && !errors.length, who);
    // (At the right edge, with the other one where it would come down.)
    const edge = await away(who, { ways: () => [{ side: 1 }, { side: -1 }], ms: 440 }, { at: 0.95, by: 0.7 });
    assert.ok(edge.way.spot && !edge.way.over && edge.end.x < 0.7 * env.W - half(me), `${who} leaps over the other one: ${edge.end.x}`);
    assert.deepEqual([edge.errors, edge.bent], [[], []], who);
    assert.ok(way.spot, who);
  }
});

test('rather somewhere near, on whichever side that is, than far away; and rather far away than straight up', async () => {
  for (const who of GODS) {
    const near = await away(who, { ways: () => [{ side: -1 }, { side: 1 }], ms: 440 }, { at: 0.7, by: 0.6, crowded: (me, x) => x < 0.7 * env.W && x > 0.25 * env.W });
    assert.ok(near.end.x > 0.7 * env.W, `${who} goes to the near side: ${near.end.x}`);
    const far = await away(who, { ways: () => [{ side: -1 }], ms: 440 }, { at: 0.9, by: 0.8, crowded: (me, x) => x > 0.35 * env.W });
    assert.ok(!far.way.over && far.end.x <= 0.35 * env.W, `${who} goes as far as it has to: ${far.end.x}`);
    assert.deepEqual([near.errors, near.bent, far.errors, far.bent], [[], [], [], []], who);
  }
});
