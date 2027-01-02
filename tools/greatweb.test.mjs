// Bobbin and Anansi together (engine/abilities/greatweb.js): the web that grows round the other one, the moment it shuts, what is left where
// it gets hold of nobody, and that everybody is himself and in a place of his own again, wherever it was cut short.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs, ids } from './lib/live.mjs';
import { feet, steps } from './lib/ultra-bystanders.mjs';
import { overlap, squares } from './fights/squares.mjs';
import { ability, loadAbilities } from '../engine/abilities.js';
import { bigAttack, duelOn } from '../engine/duel.js';
import { togetherOnce } from '../engine/fights.js';
import { togetherOf } from '../engine/fight-help.js';
import { env, startRun, wait } from '../engine/core.js';
import { props } from '../engine/stage.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { allColors } from '../engine/abilities/wool.js';
import { crownOf } from '../engine/abilities/wearawhile.js';
import { setLessFlashing } from '../engine/less-flashing.js';

await loadAbilities(designs);
const pair = ['spider', 'anansi'], move = ability('greatweb').together;
const scene = () => [...props].find(o => o.kind === 'greatweb');
const LAID = 3000, SNAP = 3640, HIT = 3800, TOSS = 3960, REST = 5000;
// [width, height, size]: the smallest, where everything is big in it, and two ordinary ones.
const screens = [[760, 480, 5], [1920, 1080, 4], [2560, 1440, 5]];

// Bobbin, Anansi and the others on the floor or on a window: { x1, x2, y }. at: where they are, from the left.
async function stage({ screen = screens[1], foes = ['ares'], reverse = false, window = null, at, options = {} }, run) {
  const [width, height, size] = screen, all = [...pair, ...foes];
  const world = await live(all, { width, height, size, layered: !!window, surfaces: window ? [{ id: 'shelf', kind: 'edge', ...window, ...(reverse && { x1: width - window.x2, x2: width - window.x1 }) }] : [],
    floor: { y: height - 20 }, options: { gatherings: 'never', ...options } });
  try {
    at ??= [0.5 * width - 52 * size, 0.5 * width + 50 * size, 0.5 * width];
    all.forEach((id, i) => world.place(id, window ? 'shelf' : 'floor', reverse ? width - (at[i] ?? 30 + 60 * i) : at[i] ?? 30 + 60 * i));
    await world.play(96);
    await run(world, ...all.map(world.me));
    assert.deepEqual(world.errors.map(String), []);
    assert.ok(!scene(), 'nothing of it is left');
  } finally { await world.close(); }
}

// What the scene paints: for every fill its color, how much of it is seen, and its edges. Nothing of it may be off the whole numbers, but for
// what is turned with whoever is in it (turned: true).
function painted(front) {
  const { ctx } = env, names = ['beginPath', 'rect', 'fill', 'fillRect', 'save', 'restore', 'translate', 'rotate', 'drawImage'], own = names.filter(name => Object.hasOwn(ctx, name)), real = Object.fromEntries(names.map(name => [name, ctx[name]])), fills = [], kept = [];
  let box = null, squares_ = null, n = 0, off = { x: 0, y: 0, turned: false };
  const grow = (x, y, w, h) => {
    if (!off.turned) assert.ok([x, y, w, h].every(Number.isInteger), `${[x, y, w, h]}`);
    assert.ok(w > 0 && h > 0 && ctx.globalAlpha >= 0 && ctx.globalAlpha <= 1);
    n++;
    [x, y] = [x + off.x, y + off.y];
    box = box ? { l: Math.min(box.l, x), t: Math.min(box.t, y), r: Math.max(box.r, x + w), b: Math.max(box.b, y + h), n: box.n + 1 } : { l: x, t: y, r: x + w, b: y + h, n: 1 };
    (squares_ ??= []).push([x, y, x + w, y + h]);
  };
  const put = () => { if (box) fills.push({ ...box, squares: squares_, color: ctx.fillStyle, alpha: ctx.globalAlpha, turned: off.turned }); box = squares_ = null; };
  Object.assign(ctx, {
    beginPath() { box = squares_ = null; }, rect: grow, fill: put, fillRect(...q) { box = squares_ = null; grow(...q); put(); },
    save() { kept.push(off); }, restore() { off = kept.pop(); }, translate(x, y) { off = { ...off, x: off.x + x, y: off.y + y }; }, rotate() { off = { ...off, turned: true }; },
    drawImage(from, x, y, w, h) { assert.ok([x, y, w, h].every(Number.isInteger)); fills.push({ l: x, t: y, r: x + w, b: y + h, n: 1, color: 'picture', alpha: ctx.globalAlpha }); },
  });
  try { for (const draw of front === undefined ? ['draw', 'drawFront'] : [front]) scene()?.[draw](0); } finally { for (const name of names) if (own.includes(name)) ctx[name] = real[name]; else delete ctx[name]; }
  assert.equal(ctx.globalAlpha, 1);
  assert.equal(kept.length, 0);
  return { fills, n };
}

// The whole of it, without a duel. each(t, world) after every frame.
async function whole(options, each = () => {}, { takes = () => true, before = () => {} } = {}) {
  let told;
  await stage(options, async (world, m, n, ...foes) => {
    before(...foes);
    const hits = [], claims = [], veils = foes.map(o => o.veil);
    let done = false, failed = null;
    const strike = o => { hits.push([o.design.id, scene().t]); return takes(o); };
    strike.claim = o => claims.push([o.design.id, scene()?.t ?? 0, hits.length]);
    world.runtime.commands.runGroup([m, n, ...foes], async ([g, gF]) => {
      try { await move.play(g, gF, foes, strike); } catch (e) { failed = e; } finally { done = true; }
    });
    await world.until(() => scene() || done, 2000);
    if (failed) throw failed;
    const from = world.now;
    assert.deepEqual([scene().owner, scene().aboveFloor], [m, true]);
    while (!done) {
      await world.frame();
      assert.ok(world.now - from < 9000);
      if (scene()) each(scene().t, { world, m, n, foes, hits, claims });
    }
    if (failed) throw failed;
    assert.deepEqual(foes.map(o => o.veil), veils, 'it has nothing on any more');
    told = { hits, claims, ms: world.now - from };
  });
  return told;
}

test('the web is Bobbin’s and Anansi’s, whoever of them asks', () => {
  const [m, n] = pair.map(id => ({ design: designs[id] }));
  for (const two of [[m, n], [n, m]]) {
    const { owner, stand, thrown } = togetherOf(...two);
    assert.deepEqual([owner, stand, thrown], [m, 'across', true]);
  }
  assert.ok(!designs.anansi.fight?.with?.spider);
});

const PLACES = {
  'in the middle': {},
  'the smallest screen': { screen: screens[0] },
  'a big screen': { screen: screens[2] },
  'the other one near the edge': { at: [1500, 1870, 1690] },
  'the other one near the edge of the smallest': { screen: screens[0], at: [300, 695, 490] },
  'a window right under the top': { window: { x1: 500, x2: 1400, y: 104 } },
  'a window under the top of the smallest': { screen: screens[0], window: { x1: 40, x2: 720, y: 99 }, at: [170, 590, 380] },
  'a narrow window': { screen: [1920, 1080, 3], window: { x1: 800, x2: 1050, y: 560 }, at: [835, 1005, 925] },
  'a window': { window: { x1: 500, x2: 1400, y: 620 } },
};
// The edges of what is drawn of somebody, turned as it is.
const drawnBox = (me, now) => {
  const cells = [...squares(me, now)], S = env.S, xs = cells.map(k => Math.round(k / 10000)), ys = cells.map((k, i) => k - 10000 * xs[i]);
  return { l: Math.min(...xs) * S, r: (Math.max(...xs) + 1) * S, t: Math.min(...ys) * S, b: (Math.max(...ys) + 1) * S };
};
for (const [where, place] of Object.entries(PLACES)) for (const reverse of [false, true]) {
  test(`a web, and it shuts: ${where}${reverse ? ', from the other side' : ''}`, async t => {
    let most = 0, busiest = 0, calm = 0, dark = 0, first, tossed = 0, met = null, burst = null, web = null, top = 0, crossed = 0, was = null;
    const colors = new Set();
    const end = await whole({ ...place, reverse }, (ms, { world, m, n, foes: [foe], hits, claims }) => {
      const { fills, n: count } = painted(), W = env.W, edge = place.window ? { l: world.runtime.inspect.cast && foe.anchor?.ledge.geom()?.x1 } : null;
      first ??= { x: foe.x, y: foe.y, s: foe.s };
      if (count > most) [most, busiest] = [count, ms];
      if (ms < SNAP) calm = Math.max(calm, count);
      for (const q of fills) if (q.l === 0 && q.r === W && q.n === 1 && q.color !== 'picture') dark = Math.max(dark, q.alpha);
      // All three are seen, all of each of them, for all of the way.
      for (const o of [m, n, foe]) {
        const q = drawnBox(o, world.now), slack = env.S;
        assert.ok(q.l >= -slack && q.r <= W + slack && q.t >= -slack, `${o.design.id} leaves the picture at ${Math.round(ms)}: ${JSON.stringify(q)}`);
        if (o !== foe) top = Math.max(top, first.y - q.t);
      }
      // (Whoever is on the ground has ground under it.)
      if (edge?.l !== undefined && edge) { const geo = foe.anchor.ledge.geom(); for (const o of [m, n]) if (o.y - o.jump > geo.y - 1) assert.ok(o.x >= geo.x1 && o.x <= geo.x2, `${o.design.id} is beside the window at ${Math.round(ms)}`); }
      assert.equal(claims.length, 1);
      const on = Math.sign(m.x - foe.x);
      if (was && on && was !== on && ms < LAID) crossed++;
      was = on || was;
      if (ms > LAID && ms < SNAP) {
        const pic = fills.find(q => q.color === 'picture');
        web = { l: pic.l, r: pic.r, t: pic.t, both: (m.x - foe.x) * (n.x - foe.x) < 0 };
        assert.ok(pic && web.both);
      }
      if (ms < HIT) assert.equal(hits.length, 0);
      if (ms < SNAP) assert.ok(Math.abs(foe.x - first.x) < 30 * foe.s, 'it stays in the middle of it');
      if (ms >= HIT && ms < TOSS - 20 && !met) {
        const ball = fills.filter(q => q.turned), { l, r, t: up, b } = foe.bbox;
        met = { l: Math.min(...ball.map(q => q.l)), r: Math.max(...ball.map(q => q.r)), x: foe.x, body: { l, r, up, b }, cells: ball.length };
      }
      if (ms >= HIT && ms < HIT + 400) for (const q of fills) if (!q.turned && q.color !== 'picture' && q.n > 4 && (!burst || q.r - q.l > burst.w)) burst = { w: q.r - q.l, h: q.b - q.t, ms };
      if (ms > HIT) tossed = Math.max(tossed, first.y - feet(foe));
      if (ms < LAID) for (const q of fills) colors.add(q.color);
      if (ms > REST) for (const [a, b] of [[m, foe], [n, foe], [m, n]]) assert.equal(overlap(a, b, world.now).n, 0, `${a.design.id} in ${b.design.id} at ${Math.round(ms)}`);
    });
    assert.ok(end.ms >= 6000 && end.ms <= 9000, `${end.ms} ms`);
    assert.deepEqual(end.hits.map(([id]) => id), ['ares']);
    const [[, at]] = end.hits;
    assert.ok(at >= 0.6 * end.ms && at <= 0.7 * end.ms && LAID < 0.5 * end.ms, `the blow at ${at} of ${end.ms}`);
    assert.ok(crossed >= 4 && crossed % 2 === 0, `Bobbin leaps over it ${crossed} times`);
    assert.ok(met?.cells && met.l < met.x - 3 * first.s && met.r > met.x + 3 * first.s, `the wool is round it: ${JSON.stringify(met)}`);
    assert.ok(burst.w > 0.9 * (web.r - web.l - 12 * first.s), `the blow is bigger than the web: ${JSON.stringify([burst, web])}`);
    assert.ok(tossed > first.s, 'it is knocked off its feet');
    assert.ok(dark > 0.2 && dark <= 1 / 3, `${dark}`);
    assert.ok(calm < 2000 && most < 5200, `${calm} squares while it grows, ${most} at ${Math.round(busiest)}`);
    t.diagnostic(`up to ${calm} squares while it grows, ${most} at ${Math.round(busiest)}; web ${web.r - web.l} wide, blow ${burst.w} by ${burst.h} at ${Math.round(burst.ms)}; ${crossed} leaps, up to ${Math.round(top)} px high, tossed ${Math.round(tossed)}`);
  });
}

test('the web gets hold of anybody, whatever it looks like', async t => {
  let n = 0;
  for (const [i, id] of ids.entries()) {
    if (pair.includes(id)) continue;
    await whole({ foes: [id], reverse: i % 2 === 1, screen: screens[i % 2] }, (ms, { world, m, n: a, foes: [foe], hits }) => {
      if (ms > HIT + 60 && ms < TOSS) {
        const ball = painted('draw').fills.filter(q => q.turned);
        assert.ok(ball.length > 4 && ball.some(q => q.l < foe.x && q.r > foe.x), `${id}: ${ball.length}`);
        n++;
      }
      if (ms > REST) for (const o of [m, a]) assert.equal(overlap(o, foe, world.now).n, 0, `${o.design.id} in ${id} at ${Math.round(ms)}`);
    });
  }
  assert.ok(n >= ids.length - 2);
  t.diagnostic(`${n} frames`);
});

test('a web that gets hold of nobody goes past it, small, and nobody is glad', async () => {
  for (const [where, place] of Object.entries(PLACES)) for (const foe_ of ['ares', 'cthulhu', 'duck']) {
    const all = [];
    await whole({ ...place, foes: [foe_] }, (ms, { m, foes: [foe] }) => {
      if (ms < HIT + 17) return;
      const { fills } = painted(), { l, r, t: up, b } = foe.bbox, k = env.S;
      assert.deepEqual([foe.rot, foe.jump, foe.y, !!foe.tint], [0, 0, all[0]?.y ?? foe.y, false]);
      all.push({ y: foe.y });
      for (const q of fills) {
        if (q.l === 0 && q.r === env.W) continue;                          // (the dark)
        assert.ok(!q.turned && q.r - q.l < 0.5 * env.W);
        const on = (q.squares ?? []).find(([l1, t1, r1, b1]) => r1 > l + k && l1 < r - k && b1 > up + k && t1 < b);
        assert.ok(!on, `${where}, ${foe_}: something of it lies over it at ${Math.round(ms)}: ${JSON.stringify([on, q.color, foe.bbox])}`);
      }
      assert.ok(m.pose.eyes !== 'closed');
    }, { takes: () => false });
    assert.ok(all.length > 60);
  }
});

test('a knitted hat comes down on whoever has a bare head and the room for it, and goes again with the wool', async () => {
  const KNOT = '#FFF6E6', cases = [['bit', {}, true], ['bit', { screen: screens[2], reverse: true }, true], ['bit', PLACES['a window right under the top'], true], ['ares', PLACES['a window under the top of the smallest'], false], ['bit', {}, false, 'crown']];
  for (const [id, place, gets, wears] of cases) {
    let on = 0, late = 0, seen = 0;
    await whole({ ...place, foes: [id] }, (ms, { foes: [foe] }) => {
      if (ms < TOSS) return;
      const brims = painted('drawFront').fills.filter(q => q.color === KNOT), crown = crownOf(foe);
      const l = Math.min(...brims.map(q => q.l)), r = Math.max(...brims.map(q => q.r));
      if (brims.length) assert.ok(brims[0].t >= 7 * foe.s && Math.abs((l + r) / 2 - crown.x) < 3 * foe.s, `${id} at ${Math.round(ms)}: ${JSON.stringify([l, r, crown])}`);
      seen += brims.length;
      if (ms > REST + 140 && ms < 5500) { if (brims.length) { on++; assert.ok(Math.abs(brims[0].b - crown.y) <= 2 * foe.s, `on its head: ${brims[0].b}, ${crown.y}`); } else late++; }
      if (ms >= 6000) assert.equal(brims.length, 0);
    }, { before: foe => { if (wears) foe.outfit.head = wears; } });
    if (gets) assert.ok(on > 15 && late === 0, `${id}: ${on}, ${late}`); else assert.equal(seen, 0, `${id} ${wears ?? ''}`);
  }
});

test('the wool is in the colors of Bobbin’s socks, and the silk in Anansi’s gold, in every skin', async () => {
  const seen = new Set();
  for (const who of pair) for (const skin of skinsFor(designs[who])) await stage({}, async (world, m, n, foe) => {
    const me = world.me(who);
    me.look = lookFor(me.design, skin);
    let done = false;
    world.runtime.commands.runGroup([m, n, foe], async ([g, gF]) => { try { await move.play(g, gF, [foe], () => true); } finally { done = true; } });
    await world.until(() => scene()?.t > SNAP + 20, 5000);
    const colors = new Set(painted('drawFront').fills.map(q => q.color)), socks = allColors(m);
    assert.ok(socks.filter(c => colors.has(c)).length >= Math.min(4, new Set(socks).size - 1), `${who} ${skin}: ${[...colors]}`);
    if (who === 'anansi') seen.add([...colors].filter(c => !socks.includes(c)).sort().join());
    await world.until(() => done, 7000);
  });
  assert.ok(seen.size > 3, `${[...seen]}`);
});

test('whoever looks on has wool round him only where he takes it, and one who does something else by then is let alone', async () => {
  const at = [750, 1160, 960, 400, 1550];
  const looped = o => painted('drawFront').fills.some(q => q.l < o.x && q.r > o.x && q.t < o.y && q.b > o.y - 12 * o.s && q.n > 4);
  for (const taken of [[], ['duck'], ['ares', 'duck']]) {
    let turned = false, lit = false;
    const end = await whole({ foes: ['ares', 'duck', 'cat'], at }, (ms, { foes: [foe, duck, cat] }) => {
      if (ms > HIT + 40) turned ||= Math.abs(foe.rot) > 1;
      if (ms < HIT + 140 || ms > HIT + 300) return;
      lit ||= looped(duck);
      assert.ok(!looped(cat));
      assert.deepEqual([cat.rot, duck.rot], [0, 0]);
    }, { takes: o => taken.includes(o.design.id) });
    assert.deepEqual(end.hits.map(([id]) => id), ['ares', 'duck', 'cat']);
    assert.equal(turned, taken.includes('ares'));
    assert.equal(lit, taken.includes('duck'), 'a strand goes over to the duck');
  }
  await stage({ foes: ['ares', 'duck'], at }, async (world, m, n, foe, duck) => {
    let done = false;
    world.runtime.commands.runGroup([m, n, foe], async ([g, gF]) => { try { await move.play(g, gF, [foe, duck], () => true); } finally { done = true; } });
    await world.until(() => scene()?.t > HIT + 140, 6000);
    assert.ok(looped(duck));
    startRun(duck);
    assert.ok(!looped(duck));
    await world.until(() => done, 4000);
  });
});

// ---------- in a duel, and cut short ----------
const size = new Map();
async function duel({ cut, who, how, wins = 'spider', ...options }) {
  let high = 0;
  await stage(options, async (world, m, n, foe) => {
    const { commands } = world.runtime, all = [m, n, foe], faults = [], [winner, friend] = wins === 'spider' ? [m, n] : [n, m], veil = foe.veil;
    let done = false, ended, sat = false;
    const ground = feet(foe);
    for (const me of all) size.set(me, me.s);
    commands.run(friend, async gF => {
      commands.runPair(winner, foe, async (g, gO) => { try { ended = await togetherOnce(g, gF, gO); } finally { done = true; } });
      while (!done) await wait(16, gF);
    });
    await world.until(() => scene() || done, 3000);
    assert.ok(scene(), 'they begin it');
    const D = duelOn();
    assert.ok(all.every(me => bigAttack().includes(me)));
    if (who) {
      const me = world.me(who);
      if (cut > 48) await world.frame(cut - 48);
      // (Each leap of it may take one as far as it goes in a frame; nobody goes farther than that from the cut on.)
      let over = null;
      steps(world, all, (o, px) => { if (over && px > (world.now - over < 50 && cut < LAID ? 90 : 34)) faults.push(`${how} ${who} at ${cut}: ${o.design.id} ${Math.round(px)} px`); });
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
      assert.equal(foe.veil, veil, `and it has nothing on after ${how} ${who} at ${cut}`);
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
    if (!who) assert.ok(ended && sat && D.result.winner === winner && !D.bowed && D.ultra.struck.has(foe), `${wins} has won it`);
  });
  return high;
}

const WIDE = ['cthulhu', 'octopus', 'nessie', 'cerberus'].filter(id => ids.includes(id));
test('in a duel whoever of them fights wins by it, and everybody has his own place after it', async () => {
  for (const wins of pair) {
    for (const [where, place] of Object.entries(PLACES)) for (const reverse of [false, true]) {
      if (place.screen?.[0] === 760 || where === 'a narrow window') continue;       // (a duel has no room for three there)
      await duel({ ...place, wins, reverse }).catch(e => { throw new Error(`${where}: ${e.message}`, { cause: e }); });
    }
    for (const id of WIDE) await duel({ foes: [id], wins });
  }
});

for (const who of [...pair, 'ares']) for (const how of ['leaves', 'hand', 'click', 'run']) {
  test(`cut short, ${who}: ${how}`, async () => {
    let high = 0;
    const moments = [...Array.from({ length: 41 }, (_, i) => 60 + 150 * i), 470, 485, 2990, 3010, 3630, 3650, 3720, 3790, 3805, 3825, 3955, 3965, 4755, 4765, 5005, 5545];
    for (const [i, cut] of moments.entries()) {
      const window = i % 2 ? { x1: 500, x2: 1400, y: 620 } : null;
      high = Math.max(high, await duel({ who, how, cut, wins: pair[Math.floor(i / 2) % 2], reverse: i % 4 > 1, window }));
    }
    assert.ok(high > 60, `also up in the air: ${high}`);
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

test('each of them comes for the other against a god, and with that the god is beaten', async () => {
  for (const [me, friend] of [pair, [...pair].reverse()]) for (const god of ['ares', 'hades']) {
    assert.deepEqual(await fight(me, god, friend, { pair: 'hits' }), { came: friend, together: true, winner: me, wins: '0' });
  }
});
test('where that isn’t to hit there is no web, and the god ends it', async () => {
  const { together, winner } = await fight('spider', 'ares', 'anansi', { pair: 'dodged' });
  assert.deepEqual([together, winner], [false, 'ares']);
});
test('with less flashing there is none of it', async () => {
  setLessFlashing(true);
  try {
    const { together, winner } = await fight('spider', 'ares', 'anansi', { pair: 'hits' });
    assert.deepEqual([together, winner], [false, 'ares']);
  } finally { setLessFlashing(false); }
});
