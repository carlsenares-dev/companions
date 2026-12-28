// Out of the way of a big attack in the last moment (engine/getaway.js): every god, in each of the ways an attack can ask for. It waits until it is
// almost too late, is off its place at the blow, comes down on its feet where it was going, and leaves nothing of itself behind.
//   node --test tools/getaway.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { LoggedCanvas } from './lib/logged-canvas.mjs';
import { makeStage, crooked, props, fx, env, loadAbilities, spotPoint, FLOOR } from './lib/pretend-stage.mjs';
import { designs } from './lib/live.mjs';
import { ATTACKS } from './lib/attack-frames.mjs';
import { ability } from '../engine/abilities.js';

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
};
const span = (me, ledge) => { const g = ledge.geom(); return g && { lo: g.x1 + half(me), hi: g.x2 - half(me), g }; };
const kit = { span, crowded: () => false };

async function away(who, { ways, ms }, { at = 0.5, by = 0.3, crowded = kit.crowded } = {}) {
  const stage = makeStage({ seed: who, w: 384, h: 216, s: 5, canvas: new LoggedCanvas() });
  try {
    const me = stage.add(designs[who], 'floor', at * 384), other = stage.add(designs[who === 'zeus' ? 'ares' : 'zeus'], 'floor', by * 384);
    await stage.play(300);
    const place = { x: me.x, y: me.y }, way = findWay(me, other, place, ways(), { ...kit, crowded }), blow = stage.now() + ms, saw = { way, place, me, high: 0, low: Infinity, left: null };
    let done = false;
    stage.run(me, async g => { await getAway(g, other, place, way, ms, { face: () => {}, drop: () => { throw new Error('it fell'); } }); done = true; });
    assert.ok(await stage.play(6000, () => {
      const t = stage.now(), off = Math.abs(me.x - place.x) > 1.6 * half(me) || me.jump > tall(me);
      if (me.jump > 0 || Math.abs(me.x - place.x) > me.s) saw.left ??= blow - t;
      if (off) saw.off ??= blow - t;
      if (t < blow) saw.atBlow = me.jump;
      if (way && t >= blow - way.early && t <= blow + way.after) saw.low = Math.min(saw.low, me.jump);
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
    if (way.over) assert.ok(saw.low > way.over - 1, `${who} is up there all the while: ${saw.low} of ${way.over}`);
    else assert.ok(Math.abs(to.x - place.x) > room() && Math.sign(to.x - place.x) === how.ways()[0].side, `${who} goes to that side`);
    if (way.after) assert.ok(saw.lands >= way.after - 20, `${who} comes down when it may: ${saw.lands}`);
    if (way.low) assert.ok(saw.high <= 8 * env.S, `${who} stays low: ${saw.high}`);
  }
});

// The leap out of the way of one of the big attacks, as it is drawn, with companions `s` large: whoever it is for stands at `at` (of the screen's width)
// and `up` (of its height), and gets away by that attack's way number `which`. { ways: how many it has, way: undefined where that is none here, ... }.
async function over(who, [W, H], s, [at, up], which) {
  const w = W / s, h = H / s, said = `${ATTACKS[who]}, ${W} by ${H}, size ${s}, at ${at}${up ? ', on a window' : ''}`;
  const stage = makeStage({ seed: said, w, h, s, canvas: new LoggedCanvas(), windows: up ? [{ id: 'shelf', x1: (at - 0.25) * w, x2: (at + 0.25) * w, rise: up * h }] : [] });
  try {
    const me = stage.add(designs[who === 'zeus' ? 'ares' : 'zeus'], up ? 'shelf' : 'floor', at * w), by = stage.add(designs[who], 'floor', (at < 0.5 ? 0.9 : 0.1) * w);
    await stage.play(100);
    const place = { x: me.x, y: me.y }, all = ability(ATTACKS[who]).clear(by, me), way = findWay(me, by, place, [all[which]], kit);
    if (!way) return { ways: all.length };
    const ms = way.early + 480, saw = { ways: all.length, way, said, low: Infinity, near: Infinity, top: Infinity };
    let blow = Infinity;
    stage.run(me, g => { blow = stage.now() + ms; return getAway(g, by, place, way, ms, { ...kit, face: () => {}, drop: () => { throw new Error('it fell'); } }); });
    assert.ok(await stage.play(6000, () => {
      const t = stage.now(), feet = me.y - me.jump;
      saw.top = Math.min(saw.top, feet - tall(me));
      if ((t >= blow - way.early && t <= blow + way.after) || Math.abs(t - blow) < 9) { saw.low = Math.min(saw.low, place.y - feet); saw.near = Math.min(saw.near, Math.abs(me.x - place.x)); }
      return t > blow && me.anchor && !me.moving;
    }), `${said}: it never came down`);
    assert.deepEqual(stage.errors.map(e => e.stack ?? String(e)), [], said);
    return saw;
  } finally { stage.done(); }
}
for (const [who, name] of Object.entries(ATTACKS)) test(`${name}: as long as it goes by, whoever gets away is over it or beside it, on every screen; or there is no way`, async t => {
  const tried = [], wrong = [];
  for (const size of [[760, 480], [1280, 720], [1920, 1080]]) for (const s of [3, 4, 5, 6]) for (const at of [[0.3, 0], [0.5, 0], [0.93, 0], [0.6, 0.35]]) for (let i = 0, ways = 1; i < ways; i++) {
    const { way, said, low, near, top, ...saw } = await over(who, size, s, at, i);
    ways = saw.ways;
    tried[i] ??= 0;
    if (!way) continue;
    tried[i]++;
    if (way.over ? low < way.over - 1 : near < 0.8 * room()) wrong.push(`${said}, way ${i}: ${Math.round(way.over ? low : near)} of ${Math.round(way.over || room())} pixels`);
    if (way.over && top < 0) wrong.push(`${said}, way ${i}: ${Math.round(-top)} pixels off the screen`);
  }
  t.diagnostic(`${name}: ${tried.map((n, i) => `way ${i} ${n} times`).join(', ')}, of 48`);
  assert.deepEqual(wrong, []);
  assert.ok(tried.every(n => n > 0), 'each of its ways is one somewhere');
});

test('the sun rolls through under whoever leaps over it, and never touches them', async t => {
  let least = Infinity;
  for (const [W, H] of [[760, 480], [1920, 1080]]) for (const s of [3, 5]) for (const at of [0.2, 0.5, 0.93]) for (const which of [0, 1]) {
    const w = W / s, stage = makeStage({ seed: `${W}, ${s}, ${at}, ${which}`, w, h: H / s, s, canvas: new LoggedCanvas() }), said = `${W} by ${H}, size ${s}, at ${at}, ${which ? 'straight up' : 'over it'}`;
    try {
      const me = stage.add(designs.zeus, 'floor', at * w), by = stage.add(designs.apollo, 'floor', (at < 0.5 ? 0.9 : 0.1) * w), home = { x: by.x, y: by.y };
      await stage.play(100);
      let gone = false, over = false, gap = Infinity;
      stage.run(by, async g => {
        await ability('sunwheel').ultra(g, [me], () => true, (target, ms) => {
          const place = { x: me.x, y: me.y }, blow = stage.now() + ms, way = findWay(me, by, place, [ability('sunwheel').clear(by, me)[which]], { ...kit, home });
          if (!way) return null;
          gone = true;
          stage.run(me, g => getAway(g, by, place, way, blow - stage.now(), { ...kit, home, face: () => {}, drop: () => { throw new Error('it fell'); } }));
          return place;
        });
        over = true;
      });
      assert.ok(await stage.play(16000, () => {
        const { wheel } = [...props].find(p => p.wheel) ?? {};
        if (gone && wheel) {
          // (From its middle to the nearest of the body.)
          const feet = me.y - me.jump, half = me.shape.bw * me.s / 2, x = Math.max(me.x - half, Math.min(wheel.x, me.x + half)), y = Math.max(feet - tall(me), Math.min(wheel.y, feet));
          gap = Math.min(gap, (Math.hypot(wheel.x - x, wheel.y - y) - wheel.r) / s);
        }
        return over;
      }), said);
      assert.deepEqual(stage.errors.map(e => e.stack ?? String(e)), [], said);
      if (gone) { least = Math.min(least, gap); assert.ok(gap > 0, `${said}: ${gap.toFixed(1)} of its pixels between them`); }
    } finally { stage.done(); }
  }
  t.diagnostic(`at the nearest ${least.toFixed(1)} of its pixels between them`);
  assert.ok(least < Infinity);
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

test('with less room above it than an attack asks for that is no way: nobody goes up through it', async () => {
  // (Up on a window in a small picture, with the sun rolling along as high as the screen.)
  const stage = makeStage({ seed: 'low', w: 152, h: 96, s: 5, canvas: new LoggedCanvas(), windows: [{ id: 'top', x1: 40, x2: 130, rise: 36 }] });
  try {
    const me = stage.add(designs.zeus, 'top', 90), apollo = stage.add(designs.apollo, 'floor', 20);
    await stage.play(300);
    const place = { x: me.x, y: me.y }, ways = ability('sunwheel').clear(apollo, me), above = place.y - tall(me);
    assert.ok(ways.every(way => way.over > above), `${ways.map(way => Math.round(way.over))} pixels up, with ${Math.round(above)} above it`);
    assert.equal(findWay(me, apollo, place, ways, kit), null);
    assert.equal(findWay(me, apollo, place, [], kit), null, 'an attack without a way');
    assert.ok(findWay(me, apollo, place, [{ side: 0, over: above - 10 * env.S, after: 500 }], kit), 'as high as there is room for');
  } finally { stage.done(); }
});

test('with its way gone in the last moment it goes up, as high as it can, and comes down where it stood', async () => {
  for (const who of GODS) {
    const saw = await away(who, { ways: () => [], ms: 440 });
    assert.equal(saw.way, null);
    assert.deepEqual([saw.errors, saw.bent, saw.rest], [[], [], []], who);
    assert.ok(saw.atBlow > tall(saw.me) && saw.high <= saw.place.y - tall(saw.me), `${who} is up there, and on the screen: ${saw.atBlow}, ${saw.high}`);
    assert.ok(Math.abs(saw.end.x - saw.place.x) < 1 && saw.lands > 500, `${who} comes down where it stood`);
  }
});

// On a window, to the right of an attack that comes 900 ms later, while `happens(stage)` changes the world: every frame between two times (ms).
async function meanwhile(who, { happens = () => {}, from = 0, till = 0, taken = null }) {
  const stage = makeStage({ seed: who, w: 384, h: 216, s: 5, canvas: new LoggedCanvas(), windows: [{ id: 'desk', x1: 60, x2: 384, rise: 60 }] }), fell = [];
  try {
    const me = stage.add(designs[who], 'desk', 150), other = stage.add(designs[who === 'zeus' ? 'ares' : 'zeus'], 'desk', 80);
    await stage.play(300);
    let busy = false;
    const place = { x: me.x, y: me.y }, all = { ...kit, crowded: (o, x) => busy && taken(x), face: () => {}, drop: async ({ me }) => { fell.push(me); Object.assign(me, { moving: false, anchor: { ledge: FLOOR, dx: me.x, rest: 'stand' } }); } };
    const way = findWay(me, other, place, [{ side: 1 }], all), to = spotPoint(me, way.spot).x, t0 = stage.now();
    if (taken) { const here = taken; taken = x => here(x, to); busy = true; }
    let done = false;
    stage.run(me, async g => { await getAway(g, other, place, way, 900, all); done = true; });
    assert.ok(await stage.play(6000, () => { const t = stage.now() - t0; if (t > from && t < till) happens(stage); return done; }), `${who} never came down`);
    return { me, place, to, fell, errors: stage.errors.map(e => e.stack ?? String(e)) };
  } finally { stage.done(); }
}

test('where it comes down is looked at once more: the nearest free place when somebody stands there by now', async () => {
  for (const who of GODS) {
    const { me, place, to, fell, errors } = await meanwhile(who, { taken: (x, to) => Math.abs(x - to) < 60 });
    assert.deepEqual([errors, fell], [[], []], who);
    assert.ok(Math.abs(me.x - to) > 59.9 && Math.abs(me.x - to) < 60 + 6 * env.S, `${who} comes down beside that one: ${me.x - to}`);
    assert.ok(me.x - place.x > room() && me.anchor.ledge.id === 'desk', `${who} is clear of the attack, on the same window`);
  }
});

test('and when its window has been dragged away meanwhile it comes down where it was going, not under the attack', async () => {
  for (const who of GODS) {
    const drag = ({ wins }) => { wins[0].x1 -= 3; wins[0].x2 -= 3; };
    const { me, place, to, fell, errors } = await meanwhile(who, { happens: drag, from: 100, till: 350 });
    assert.deepEqual([errors, fell], [[], []], who);
    assert.ok(Math.abs(me.x - to) <= 2 * half(me) + 3 * env.S, `${who} comes down ${me.x - to} pixels from there`);
    assert.ok(me.x - place.x > room() && me.anchor.ledge.id === 'desk', `${who} is clear of the attack, on the window`);
  }
});

test('and when the window has gone it falls, as ever', async () => {
  for (const who of GODS) {
    const { fell, errors } = await meanwhile(who, { happens: ({ wins }) => { wins.length = 0; }, from: 600, till: 700 });       // (in the middle of the leap)
    assert.deepEqual([errors, fell.length], [[], 1], who);
  }
});
