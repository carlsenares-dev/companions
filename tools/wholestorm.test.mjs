// Zeus and Frankenstein's Monster together (engine/abilities/wholestorm.js): the three bolts, the one blow with the whole storm, who comes for whom,
// and that everybody is himself and in his own place again, wherever it was cut short.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs, ids } from './lib/live.mjs';
import { feet, steps } from './lib/ultra-bystanders.mjs';
import { overlap } from './fights/squares.mjs';
import { ability, loadAbilities } from '../engine/abilities.js';
import { bigAttack, duelOn } from '../engine/duel.js';
import { togetherOnce } from '../engine/fights.js';
import { togetherOf } from '../engine/fight-help.js';
import { env, startRun, wait } from '../engine/core.js';
import { props } from '../engine/stage.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { lightningOf } from '../engine/abilities/lightning.js';
import { setLessFlashing } from '../engine/less-flashing.js';

await loadAbilities(designs);
const pair = ['frankenstein', 'zeus'], move = ability('wholestorm').together;
const scene = () => [...props].find(o => o.kind === 'wholestorm');
const HIT = 4100, END = 6600, BOLTS = [900, 1620, 2340];
// [width, height, size]: the smallest, where everything is big in it, and two ordinary ones.
const screens = [[760, 480, 5], [1920, 1080, 4], [2560, 1440, 5]];

// The Monster, Zeus and the others on the floor or on a window: { x1, x2, y }. at: where they are, from the left.
async function stage({ screen = screens[1], foes = ['ares'], reverse = false, window = null, at, options = {} }, run) {
  const [width, height, size] = screen, all = [...pair, ...foes];
  const world = await live(all, { width, height, size, layered: !!window, surfaces: window ? [{ id: 'shelf', kind: 'edge', ...window, ...(reverse && { x1: width - window.x2, x2: width - window.x1 }) }] : [],
    floor: { y: height - 20 }, options: { gatherings: 'never', ...options } });
  try {
    at ??= [0.5 * width - 2 * size, 0.5 * width - 46 * size, 0.5 * width + 40 * size];
    all.forEach((id, i) => world.place(id, window ? 'shelf' : 'floor', reverse ? width - (at[i] ?? 30 + 60 * i) : at[i] ?? 30 + 60 * i));
    await world.play(96);
    await run(world, ...all.map(world.me));
    assert.deepEqual(world.errors.map(String), []);
    assert.ok(!scene(), 'nothing of it is left');
  } finally { await world.close(); }
}

// What the scene paints: for every fill its color, how much of it is seen, and its edges. Nothing of it may be off the whole numbers.
function painted(front) {
  const { ctx } = env, real = { beginPath: ctx.beginPath, rect: ctx.rect, fill: ctx.fill, fillRect: ctx.fillRect }, fills = [];
  let box = null, n = 0;
  const grow = (x, y, w, h) => {
    assert.ok([x, y, w, h].every(Number.isInteger) && w > 0 && h > 0, `${[x, y, w, h]}`);
    assert.ok(ctx.globalAlpha >= 0 && ctx.globalAlpha <= 1);
    n++;
    box = box ? { l: Math.min(box.l, x), t: Math.min(box.t, y), r: Math.max(box.r, x + w), b: Math.max(box.b, y + h), n: box.n + 1 } : { l: x, t: y, r: x + w, b: y + h, n: 1 };
  };
  const put = () => { if (box) fills.push({ ...box, color: ctx.fillStyle, alpha: ctx.globalAlpha }); box = null; };
  Object.assign(ctx, { beginPath() { box = null; }, rect: grow, fill: put, fillRect(...q) { box = null; grow(...q); put(); } });
  try { for (const draw of front === undefined ? ['draw', 'drawFront'] : [front]) scene()?.[draw](0); } finally { for (const name of Object.keys(real)) delete ctx[name]; }
  assert.equal(ctx.globalAlpha, 1);
  return { fills, n };
}
const darkest = color => [1, 3, 5].reduce((sum, i) => sum + parseInt(color.slice(i, i + 2), 16), 0);

// The whole of it, without a duel. each(t, world) after every frame.
async function whole(options, each = () => {}, { takes = () => true } = {}) {
  let told;
  await stage(options, async (world, m, z, ...foes) => {
    const hits = [], claims = [];
    let done = false, failed = null;
    const strike = o => { hits.push([o.design.id, scene().t]); return takes(o); };
    strike.claim = o => claims.push([o.design.id, scene()?.t ?? 0, hits.length]);
    world.runtime.commands.runGroup([m, z, ...foes], async ([g, gF]) => {
      try { await move.play(g, gF, foes, strike); } catch (e) { failed = e; } finally { done = true; }
    });
    await world.until(scene, 2000);
    const from = world.now;
    assert.deepEqual([scene().owner, scene().aboveFloor], [m, true]);
    while (!done) {
      await world.frame();
      assert.ok(world.now - from < 9000);
      if (scene()) each(scene().t, { world, m, z, foes, hits, claims });
    }
    if (failed) throw failed;
    told = { hits, claims, ms: world.now - from, size: m.s };
  });
  return told;
}

test('it is the Monster who fights and Zeus who comes for him, whoever asks', () => {
  const [m, z] = pair.map(id => ({ design: designs[id] }));
  for (const two of [[m, z], [z, m]]) {
    const { owner, stand, thrown } = togetherOf(...two);
    assert.deepEqual([owner, stand, thrown], [m, 'beside', true]);
  }
  assert.equal(designs.frankenstein.fight.with.zeus, 'wholestorm');
  assert.ok(!designs.zeus.fight.with?.frankenstein);
});

const WIDE = ids.map(id => [id, designs[id]]).filter(([id]) => ['cthulhu', 'octopus', 'nessie', 'cerberus'].includes(id)).map(([id]) => id);
const PLACES = {
  'in the middle': {},
  'the smallest screen': { screen: screens[0] },
  'a big screen': { screen: screens[2] },
  'the other one at the edge': { at: [1500, 1300, 1890] },
  'the other one at the edge of the smallest': { screen: screens[0], at: [520, 300, 725] },
  'Zeus at the edge of the smallest': { screen: screens[0], at: [235, 35, 440] },
  'a window right under the top': { window: { x1: 500, x2: 1400, y: 104 } },
  'a window under the top of the smallest': { screen: screens[0], window: { x1: 100, x2: 700, y: 99 }, at: [380, 160, 600] },
  'a narrow window': { screen: [1920, 1080, 3], window: { x1: 800, x2: 1050, y: 560 }, at: [925, 830, 1025] },
};
for (const [where, place] of Object.entries(PLACES)) for (const reverse of [false, true]) {
  test(`three bolts, one blow: ${where}${reverse ? ', from the other side' : ''}`, async t => {
    let most = 0, busiest = 0, dark = 0, top = Infinity, sizes = [], above = null, met = null, tossed = 0, first, away = 0;
    const flashes = new Set();
    const end = await whole({ ...place, reverse }, (ms, { world, m, z, foes: [foe], hits, claims }) => {
      const { fills, n } = painted(), W = env.W;
      first ??= { s: m.s, x: foe.x, y: foe.y, m: m.x };
      if (n > most) [most, busiest] = [n, ms];
      for (const q of fills) if (q.l === 0 && q.r === W) dark = Math.max(dark, q.alpha);
      // He is seen, all of him, for all of the way.
      const { l, r, t: up } = m.bbox;
      assert.ok(l >= -1 && r <= W + 1 && up >= -1, `the Monster leaves the picture at ${ms}: ${[l, r, up]}`);
      top = Math.min(top, feet(m));
      if (sizes.at(-1) !== m.s) sizes.push(m.s);
      for (const [i, at] of BOLTS.entries()) if (ms >= at + 60 && ms < at + 200 && fills.some(q => q.color === lightningOf(z)[0] && q.b > m.bbox.t && q.l < r && q.r > l)) flashes.add(i);
      if (!claims.length) assert.deepEqual([foe.x, foe.y, foe.rot, foe.moving], [first.x, first.y, 0, false], 'the other one is let alone before');
      if (ms < HIT) assert.equal(hits.length, 0);
      // The cloud: what is dark and round in front of everybody.
      const storm = ms > HIT - 60 && ms < HIT + 120 ? painted('drawFront').fills.filter(q => q.n > 8 && q.alpha === 1).sort((a, b) => darkest(a.color) - darkest(b.color))[0] : null;
      if (storm && !hits.length) { above = { cloud: storm.b, foe: foe.bbox.t, ms }; assert.ok(storm.b <= foe.bbox.t + 2 * env.S || storm.r < foe.bbox.l || storm.l > foe.bbox.r, `it touches before the blow: ${JSON.stringify(above)}`); }
      if (storm && hits.length && !met) met = { storm, x: foe.x, half: (foe.bbox.r - foe.bbox.l) / 2, y: foe.y };
      if (ms > HIT + 300) tossed = Math.max(tossed, first.y - feet(foe));
      if (ms > HIT) away = Math.max(away, Math.abs(foe.x - first.x));
    });
    assert.ok(end.ms >= 6000 && end.ms <= 9000, `${end.ms} ms`);
    assert.deepEqual(end.hits.map(([id]) => id), ['ares']);
    const [[, at]] = end.hits;
    assert.ok(at >= 0.6 * end.ms && at <= 0.7 * end.ms, `the blow at ${at} of ${end.ms}`);
    assert.equal(end.claims.length, 1);
    assert.ok(end.claims[0][1] > BOLTS[2] && end.claims[0][2] === 0);
    assert.deepEqual([...flashes], [0, 1, 2]);
    assert.ok(met && met.storm.l < met.x - 0.5 * met.half && met.storm.r > met.x + 0.5 * met.half && Math.abs(met.storm.b - met.y) <= 2 * env.S, `the storm is on it, ${JSON.stringify(met)}`);
    assert.ok(tossed > first.s, 'it is knocked off its feet');
    assert.deepEqual([sizes[0], sizes.at(-1), end.size], [first.s, first.s, first.s], `as big as before: ${sizes}`);
    assert.ok(dark > 0.2 && dark <= 1 / 3, `${dark}`);
    assert.ok(most < 1900, `${most} squares in a frame, at ${busiest}`);
    t.diagnostic(`up to ${most} squares at ${Math.round(busiest)}, sizes ${sizes.join(' ')}, up to ${Math.round(first.y - top)} px high, tossed ${Math.round(tossed)}, above ${JSON.stringify(above)}`);
  });
}

test('the storm comes down on the body of anybody, whatever he looks like', async t => {
  let n = 0;
  for (const [i, id] of ids.entries()) {
    if (pair.includes(id)) continue;
    await whole({ foes: [id], reverse: i % 2 === 1, screen: screens[i % 2] }, (ms, { world, m, foes: [foe], hits }) => {
      if (!hits.length || ms > HIT + 30) return;
      const storm = painted('drawFront').fills.filter(q => q.n > 8 && q.alpha === 1).sort((a, b) => darkest(a.color) - darkest(b.color))[0], { l, r, t: up, b } = foe.bbox;
      assert.ok(storm.l < (l + r) / 2 && storm.r > (l + r) / 2 && storm.t < b && storm.b > up, `${id}: ${JSON.stringify([storm, foe.bbox])}`);
      n++;
    });
  }
  assert.ok(n >= ids.length - 2);
  t.diagnostic(`${n} frames`);
});

// The shape of the lightning in the air, as all its squares a good way above the ground.
function crown(above, colors) {
  const { ctx } = env, real = { beginPath: ctx.beginPath, rect: ctx.rect, fill: ctx.fill }, seen = [];
  let path = [];
  Object.assign(ctx, {
    beginPath() { path = []; },
    rect(x, y, w, h) { if (y < above) path.push([x, y, w, h].join()); },
    fill() { if (colors.includes(ctx.fillStyle)) seen.push(...path); },
  });
  try { scene()?.draw(0); } finally { for (const name of Object.keys(real)) delete ctx[name]; }
  return new Set(seen);
}
test('what goes off at the blow is another shape three times a second at the most', async () => {
  for (const screen of screens) {
    const shapes = [];
    let above;
    await whole({ screen }, (ms, { z, foes: [foe] }) => {
      above ??= foe.y - 40 * screen[2];
      if (ms < HIT + 130 || ms > HIT + 700) return;
      const shape = crown(above, lightningOf(z));
      const same = shapes.length && [...shape].filter(q => shapes.at(-1).has(q)).length;
      if (shape.size && same < shape.size / 2) shapes.push(shape);       // (a spark of the cloud is no other shape)
    });
    assert.ok(shapes.length >= 1 && shapes.length <= 2, `${screen}: ${shapes.length} shapes in 0.6 s`);
  }
});

test('the lightning and the cloud are in the colors Zeus has on', async () => {
  const seen = new Map();
  for (const skin of skinsFor(designs.zeus)) await stage({}, async (world, m, z, foe) => {
    z.look = lookFor(z.design, skin);
    let done = false;
    world.runtime.commands.runGroup([m, z, foe], async ([g, gF]) => { try { await move.play(g, gF, [foe], () => true); } finally { done = true; } });
    await world.until(() => scene()?.t > BOLTS[1] + 100, 4000);
    const colors = new Set(painted().fills.map(q => q.color));
    for (const color of lightningOf(z).slice(0, 4)) assert.ok(colors.has(color), `${color}`);
    seen.set([...colors].sort().join(), skin);
    await world.until(() => done, 7000);
  });
  assert.ok(seen.size > 3);
});

// (A bolt that ends at this one.)
const leaping = o => painted('drawFront').fills.some(q => q.l < o.x + 4 * o.s && q.r > o.x + 60 * o.s || q.r > o.x - 4 * o.s && q.l < o.x - 60 * o.s);
test('a blow that isn’t taken knocks nobody over, and whoever looks on is only hit where he takes it', async () => {
  for (const taken of [[], ['duck'], ['ares', 'duck']]) {
    let tossed = false, lit = false;
    const end = await whole({ foes: ['ares', 'duck', 'cat'], at: [958, 776, 1120, 500, 1500] }, (ms, { foes: [foe, duck, cat] }) => {
      if (ms > HIT + 40) tossed ||= Math.abs(foe.rot) > 1;
      if (ms < HIT + 130 || ms > HIT + 220) return;
      lit ||= leaping(duck);
      assert.ok(!leaping(cat));
      assert.deepEqual([cat.rot, duck.rot], [0, 0]);
    }, { takes: o => taken.includes(o.design.id) });
    assert.deepEqual(end.hits.map(([id]) => id), ['ares', 'duck', 'cat']);
    assert.equal(tossed, taken.includes('ares'));
    assert.equal(lit, taken.includes('duck'), 'a bolt leaps over to the duck');
  }
});

test('an onlooker who does something else by then is let alone', async () => {
  await stage({ foes: ['ares', 'duck'], at: [958, 776, 1120, 500] }, async (world, m, z, foe, duck) => {
    let done = false;
    world.runtime.commands.runGroup([m, z, foe], async ([g, gF]) => { try { await move.play(g, gF, [foe, duck], () => true); } finally { done = true; } });
    await world.until(() => scene()?.t > HIT + 130, 6000);
    assert.ok(leaping(duck));
    startRun(duck);
    assert.ok(!leaping(duck));
    await world.until(() => done, 4000);
  });
});

// ---------- in a duel, and cut short ----------
const size = new Map();
async function duel({ cut, who, how, ...options }) {
  let high = 0;
  await stage(options, async (world, m, z, foe) => {
    const { commands } = world.runtime, all = [m, z, foe], faults = [];
    let done = false, ended, sat = false;
    const ground = feet(foe);
    for (const me of all) size.set(me, me.s);
    commands.run(z, async gF => {
      commands.runPair(m, foe, async (g, gO) => { try { ended = await togetherOnce(g, gF, gO); } finally { done = true; } });
      while (!done) await wait(16, gF);
    });
    await world.until(scene, 3000);
    const D = duelOn();
    assert.ok(all.every(me => bigAttack().includes(me)));
    if (who) {
      const me = world.me(who);
      if (cut > 48) await world.frame(cut - 48);
      // (Cut in his flight he can still be seen one frame farther on, and then where the duel has last seen him: each as far as
      // he goes in a frame of it. Nobody else goes farther than 32 pixels in a frame, and he doesn't either after that.)
      let over = null;
      const leaping = cut > 2970 && cut < HIT + 10;
      steps(world, all, (o, px) => { if (over && px > (o === m && leaping && world.now - over < 50 ? 130 : 32)) faults.push(`${how} ${who} at ${cut}: ${o.design.id} ${Math.round(px)} px`); });
      await world.play(48);
      assert.ok(scene());
      over = world.now;
      high = ground - feet(me);
      if (how === 'leaves') world.runtime.setOnScreen(who, false);
      else if (how === 'hand') { const release = world.pickUp(who); await world.frame(); assert.ok(!scene(), 'gone in the next frame'); await world.play(300); release(); }
      else if (how === 'click') {
        const { l, r, t, b } = me.bbox, at = { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 };
        world.send({ type: 'down', ...at }); world.send({ type: 'up', ...at });
      } else commands.run(me, async () => {});
      await world.frame();
      assert.ok(!scene(), `nothing of it in the first frame after ${how} ${who} at ${cut}`);
    }
    await world.until(() => { sat ||= !!foe.pose.sit; return done; }, 20000);
    await world.until(() => world.runtime.inspect.cast.every(me => me.idle), 12000);
    await world.frame();
    assert.deepEqual(faults, []);
    const here = world.runtime.inspect.cast;
    for (const me of here) {
      const what = `${me.design.id} after ${how ?? 'all of it'} ${who ?? ''} at ${cut ?? 'the end'}`;
      assert.deepEqual([me.s, me.alpha, me.rot, me.jump, me.sink, !!me.tint, !!me.moving, !!me.anchor], [size.get(me), 1, 0, 0, 0, false, false, true], what);
    }
    for (const a of here) for (const b of here) if (a !== b && how !== 'hand') assert.equal(overlap(a, b, world.now).n, 0, `${a.design.id} in ${b.design.id} after ${how} ${who} at ${cut}`);
    if (!who) assert.ok(ended && sat && D.result.winner === m && !D.bowed && D.ultra.struck.has(foe), 'the Monster has won it');
  });
  return high;
}

test('in a duel the Monster wins by it, and everybody has his own place after it', async () => {
  for (const [where, place] of Object.entries(PLACES)) for (const reverse of [false, true]) {
    if (place.screen?.[0] === 760 || where === 'a narrow window') continue;       // (a duel has no room for three there)
    await duel({ ...place, reverse }).catch(e => { throw new Error(`${where}: ${e.message}`, { cause: e }); });
  }
  for (const id of WIDE) await duel({ foes: [id] });
});

for (const who of [...pair, 'ares']) for (const how of ['leaves', 'hand', 'click', 'run']) {
  test(`cut short, ${who}: ${how}`, async () => {
    let high = 0;
    const moments = [...Array.from({ length: 44 }, (_, i) => 60 + 150 * i), 2990, 3010, 3030, 3090, 3125, 3135, 3530, 3990, 4060, 4090, 4105, 4125, 4215, 4225, 4385, 5125, 5145];
    for (const [i, cut] of moments.entries()) {
      const window = i % 2 ? { x1: 500, x2: 1400, y: 620 } : null;
      high = Math.max(high, await duel({ who, how, cut, reverse: i % 4 > 1, window }));
    }
    if (who !== 'zeus') assert.ok(high > 60, `also up in the air: ${high}`);
  });
}

// ---------- as the runtime starts them ----------
// A duel of two with a third one there. pair, help: what was settled at the bow about those.
async function fight(fighter, other, third, { pair: becomes = null, help = false } = {}) {
  const storage = new Map([['gods.wins', '4']]), world = await live([fighter, other, third], { storage, options: { gatherings: 'never' } });
  const told = { came: null, together: false };
  try {
    for (const [id, x] of [[other, 740], [fighter, 930], [third, 310]]) world.place(id, 'floor', x);
    await world.play(250);
    world.runtime.commands.startDuel(world.me(other), world.me(fighter));
    await world.until(duelOn, 3000);
    const D = duelOn();
    Object.assign(D.favor, { pair: becomes, help, together: false });
    await world.until(() => Number.isFinite(D.endAt), 6000);
    for (const f of D.f.values()) f.hp = 3;
    D.endAt = world.now;
    await world.until(() => {
      told.came ??= D.help?.me?.design.id ?? null;
      told.together ||= !!scene();
      return D.result && !duelOn() && world.runtime.inspect.cast.every(me => me.idle);
    }, 60000);
    assert.deepEqual(world.errors.map(String), []);
    for (const me of world.runtime.inspect.cast) assert.deepEqual([me.s, me.alpha, me.rot, !!me.tint, !!me.anchor], [4, 1, 0, false, true], me.design.id);
    return { ...told, winner: D.result.winner?.design.id ?? null, wins: storage.get('gods.wins') };
  } finally { await world.close(); }
}

test('Zeus comes for the Monster against a god, and with that the god is beaten', async () => {
  for (const god of ['ares', 'hades', 'poseidon']) assert.deepEqual(await fight('frankenstein', god, 'zeus', { pair: 'hits' }), { came: 'zeus', together: true, winner: 'frankenstein', wins: '0' });
});
test('where that isn’t to hit, or nothing of it was settled, Zeus doesn’t merely help, and the god ends it', async () => {
  for (const settled of [{ pair: 'dodged' }, { help: true }, {}]) {
    const { came, together, winner } = await fight('frankenstein', 'ares', 'zeus', settled);
    assert.deepEqual([came, together, winner], [null, false, 'ares'], JSON.stringify(settled));
  }
});
test('with less flashing there is none of it', async () => {
  setLessFlashing(true);
  try {
    const { together, winner } = await fight('frankenstein', 'ares', 'zeus', { pair: 'hits' });
    assert.deepEqual([together, winner], [false, 'ares']);
  } finally { setLessFlashing(false); }
});
test('the Monster never comes for Zeus', async () => {
  for (const settled of [{ pair: 'hits' }, { help: true }]) {
    const { came, together } = await fight('bit', 'zeus', 'frankenstein', settled), two = await fight('zeus', 'ares', 'frankenstein', settled).catch(e => ({ failed: e }));
    assert.ok(!together && !two.together && two.came !== 'frankenstein', JSON.stringify({ came, two: String(two.failed ?? two.came) }));
  }
});
