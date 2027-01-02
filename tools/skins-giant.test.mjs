// The giant that fights (engine/abilities/playergiantfight.js), on a pretend clock and a stand-in screen: everybody it is for is struck
// once, wherever they stand and whatever the skin, and only then seen to be; it stays on its surface and under the top of the screen, where
// nobody else is; two giants never get into each other; and nothing of it stays behind, also when it is cut short.
//   node --test tools/skins-giant.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, crooked, props, cast, env, fx, hooks, FLOOR } from './lib/pretend-stage.mjs';
import { testDesign } from './skin/test-design.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const { default: giantfight, roomFor, roomForTwo, barred } = await import('../engine/abilities/playergiantfight.js');
await import('../engine/abilities/playerarmor.js');
const { default: joke } = await import('../engine/abilities/playergiant.js'), { drawStage, drawStageFront } = await import('../engine/stage.js');
const { wait } = await import('../engine/core.js'), { fallDown } = await import('../engine/travel.js'), { duelBegins, duelEnds } = await import('../engine/duel.js'), { floorY } = await import('../engine/world.js');
const { BLOCKS } = await import('../engine/abilities/playerblocks.js'), { PLANS } = await import('../engine/plans.js');
const design = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(['clawd', 'duck', 'zeus'].map(id => [id, design(id)])), skins = Object.fromEntries(Object.keys(TEST_SKINS).map(key => [key, testDesign(key)]));
const twin = design => ({ ...design, id: `${design.id}-2` }), ARMOR = Object.keys(PLANS.player.adds.clothes), giants = () => [...props].filter(p => p.kind === 'giant');

const { effectBehind } = hooks;            // (asked for every bit of fluff that flies, and where: some tests listen to that)

// Where the parts of a giant are on screen now: a turned box each, as they are painted ({ part, corners }).
function boxesOf(giant, now) {
  const real = env.ctx, found = [], stack = [];
  let m = [1, 0, 0, 1, 0, 0];
  const by = ([a, b, c, d, e, f]) => { const [A, B, C, D, E, F] = m; m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; };
  env.ctx = { save() { stack.push(m); }, restore() { m = stack.pop(); }, translate: (x, y) => by([1, 0, 0, 1, x, y]), scale: (x, y) => by([x, 0, 0, y, 0, 0]), rotate: t => by([Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]),
    beginPath() {}, rect() {}, clip() {}, drawImage(canvas, x, y, w, h) {
      const b = canvas.getContext('2d').bounds, k = w / canvas.width, l = x + b[0] * k, t = y + b[1] * k, r = x + b[2] * k, u = y + b[3] * k;
      if (b[2] <= b[0]) return;
      const box = [[l, t], [r, t], [r, u], [l, u]].map(([X, Y]) => ({ x: m[0] * X + m[2] * Y + m[4], y: m[1] * X + m[3] * Y + m[5] }));
      // (Coming to a stop, a part is painted twice in the same place: with soft edges, and with crisp ones over them.)
      if (!found.at(-1)?.every((q, i) => q.x === box[i].x && q.y === box[i].y)) found.push(box);
    } };
  try { giant.draw(now); } finally { env.ctx = real; }
  return found;
}
// The parts it still has: they are painted last, the body after the others. (What has come off it, or flies there still, doesn't count.)
function partsOf(giant, now) {
  const boxes = boxesOf(giant, now), mid = box => (box[0].x + box[2].x) / 2, has = ['armL', 'armR', 'legL', 'legR'].filter(name => giant.fist(name)).length;
  return boxes.slice(-1 - has).filter(box => Math.abs(mid(box) - mid(boxes.at(-1))) < 66 * giant.u);
}
// How deep two turned boxes are in each other, in screen pixels (0 or less: apart).
function depth(a, b) {
  let least = Infinity;
  for (const box of [a, b]) for (const i of [0, 1]) {
    const dx = box[i + 1].x - box[i].x, dy = box[i + 1].y - box[i].y, l = Math.hypot(dx, dy), on = p => (p.x * -dy + p.y * dx) / l;
    least = Math.min(least, Math.max(...a.map(on)) - Math.min(...b.map(on)), Math.max(...b.map(on)) - Math.min(...a.map(on)));
  }
  return least;
}

// How many giants are up whose builder does something else by now, is in a hand or gone. (`up`: whose they are, from the first time they are seen.)
function alone({ me, others, up }) {
  const all = giants();
  all.forEach((p, i) => { if (!up.has(p)) { const who = [me, others[0]][up.size && i]; up.set(p, { who, gen: who.gen }); } });
  return all.filter(p => { const { who, gen } = up.get(p); return ['builds', 'stands'].includes(p.phase) && (!cast.includes(who) || who.held || who.gen !== gen); }).length;
}

// One fight: who does it at `at` (companion pixels) and its targets [[design, x], ...]. each({ now, me, others, struck }): asked every frame, true
// ends the watching (the attack goes on); cut: what happens, after how many ms, and 600 ms after that. takes(o, ...): whether somebody takes the
// blow (a duel can say no). Struck, they go down with a run of their own, once they're on something.
async function fight({ who = skins.gardener, at = 120, foes = [[designs.clawd, 200]], s = 4, w = 480, h = 270, windows = [], rest = null, on = 'floor', dress = null, block, seed = 1, fps = 60, cut = null, each = null, takes = () => true }) {
  const stage = makeStage({ seed, s, w, h, windows, rest, fps }), me = stage.add(who, on, at, { block }), others = foes.map(([design, x, where = 'floor']) => stage.add(design, where, x)), struck = [], out = { stage, me, others, struck, up: new Map(), stood: 0 };
  const falling = new Set(), play = (ms, also) => stage.play(ms, () => {
    for (const o of falling) if (!cast.includes(o) || o.held || o.anchor) { falling.delete(o); if (o.anchor && !o.held) stage.run(o, async () => {}); }
    return also?.();
  });
  if (dress) me.outfit = { ...me.outfit, ...dress };
  try {
    await play(100);
    const t0 = stage.now();
    let over = null, cutAt = null;
    const strike = o => {
      if (!takes(o, out)) return false;
      struck.push({ who: o, at: stage.now() - t0, x: o.x, y: o.y, alpha: o.alpha });
      falling.add(o);
      return true;
    };
    stage.run(me, g => giantfight.ultra(g, others, strike)).then(() => { over ??= stage.now() - t0; });
    await play(12000, () => {
      const now = stage.now() - t0;
      if (cut && cutAt === null && now >= cut.at) { cutAt = now; cut.does(out); }
      const left = alone(out);
      if (cutAt !== null && now > cutAt + 60) out.stood += left;
      each?.({ ...out, now });
      return over !== null;
    });
    out.over = over;
    if (cut) { await play(60); out.stood += alone(out); }
    if (cut?.then) { await play(600); cut.then(out); }
    // (From up there it can be a while under a parachute.)
    await play(15000, () => [me, ...others].every(o => !cast.includes(o) || (o.anchor && !o.moving)));
    await play(5000);
    out.left = [...props].map(p => p.kind);
    return Object.assign(out, { errors: [...stage.errors], crooked: [me, ...others].filter(o => cast.includes(o)).map(o => [o.design.id, crooked(o)]).filter(([, off]) => off.length), high: [me, ...others].filter(o => cast.includes(o) && !o.held && !o.anchor) });
  } finally { stage.done(); }
}
const clean = (q, what) => {
  assert.deepEqual(q.errors.map(String), [], what);
  assert.deepEqual(q.left, [], `${what}: nothing of it is left`);
  assert.deepEqual(q.high.map(o => o.design.id), [], `${what}: everybody is on something`);
  assert.deepEqual(q.crooked, [], `${what}: everybody stands as before`);
};
const once = (q, what) => assert.deepEqual(q.struck.map(o => o.who.design.id).sort(), q.others.map(o => o.design.id).sort(), `${what}: everybody struck, once`);

test('everybody it is for is struck once, wherever they stand, and nothing is left of it', async () => {
  for (const [at, x] of [[120, 200], [200, 120], [20, 60], [460, 400], [30, 450], [240, 262], [470, 440]]) {
    const q = await fight({ at, foes: [[designs.clawd, x], [designs.duck, 240], [designs.zeus, 60]] }), what = `from ${at} at ${x}`;
    once(q, what); clean(q, what);
    assert.ok(q.over > 5000 && q.over < 7000, `${what}: over after ${q.over} ms`);
    const [first, ...rest] = q.struck;
    assert.equal(first.who, q.others[0], `${what}: its opponent first`);
    for (const o of rest) assert.ok(o.at - first.at >= 0 && o.at - first.at < 700, `${what}: the others with it`);
  }
});

test('every skin: slim arms and thick ones, hats, armor, each of its cushions, every size', async () => {
  const cases = Object.keys(skins).map((key, i) => ({ who: skins[key], block: BLOCKS[i % BLOCKS.length].id, dress: { body: ARMOR[i % ARMOR.length] } }));
  cases.push({ dress: { head: 'tophat' } }, { dress: { head: 'crown', body: ARMOR[0] } }, ...[1, 2, 3, 5, 6].map(s => ({ s, w: 1920 / s, h: 1080 / s, at: 960 / s, foes: [[designs.clawd, 960 / s + 60]] })));
  for (const one of cases) { const q = await fight(one), what = `${(one.who ?? skins.gardener).id}, ${JSON.stringify(one.dress ?? null)}, size ${one.s ?? 4}`; once(q, what); clean(q, what); }
});

test('it stays on the screen, and its opponent is seen in the blow', async () => {
  for (const [w, h, s] of [[760, 480, 3], [1440, 900, 4], [1920, 1080, 5]]) for (const [at, x] of [[0.1, 0.3], [0.6, 0.35], [0.9, 0.75]]) {
    let top = Infinity, left = Infinity, right = -Infinity;
    const q = await fight({ s, w: w / s, h: h / s, at: at * w / s, foes: [[designs.clawd, x * w / s]], each: ({ now, stage, me }) => {
      const [giant] = giants();
      if (giant?.phase !== 'stands') return;
      for (const c of boxesOf(giant, stage.now()).flat()) { top = Math.min(top, c.y); left = Math.min(left, c.x); right = Math.max(right, c.x); }
      if (now < 4900) top = Math.min(top, me.y - 8 * s);
    } }), what = `${w} by ${h} at size ${s}, from ${at}`;
    assert.ok(top > 0, `${what}: under the top of the screen (${Math.round(top)})`);
    assert.ok(left > -2 * s && right < w + 2 * s, `${what}: between its sides (${Math.round(left)} to ${Math.round(right)})`);
    once(q, what);
    assert.ok(q.struck[0].alpha === 1 && q.struck[0].x > 0 && q.struck[0].x < w, `${what}: it lies on the screen`);
  }
});

test('two giants stay on the screen, however far one leans back and the other is knocked over', async () => {
  for (const [w, h, s, u] of [[760, 480, 3, 2], [760, 480, 4, 2], [1024, 700, 4, 3], [1280, 800, 4, 3], [1440, 900, 4, 4]]) for (const [a, b, at, x] of [['keeper', 'courier', 0.4, 0.55], ['courier', 'keeper', 0.8, 0.6]]) {
    let left = Infinity, right = -Infinity, size = 0;
    const q = await fight({ who: skins[a], s, w: w / s, h: h / s, at: at * w / s, foes: [[skins[b], x * w / s]], each: ({ stage }) => {
      const up = giants().filter(p => p.phase === 'stands');
      if (up.length === 2) size = up[0].u;
      for (const c of up.flatMap(p => partsOf(p, stage.now())).flat()) { left = Math.min(left, c.x); right = Math.max(right, c.x); }
    } }), what = `${a} and ${b}, ${w} by ${h} at size ${s}`;
    assert.ok(left > -3 * s && right < w + 3 * s, `${what}: from ${Math.round(left)} to ${Math.round(right)}`);
    assert.equal(size, u, `${what}: as large as there is room for`);
    once(q, what); clean(q, what);
  }
});

test('whatever the small one does with its arms, the giant does in the same frame', async () => {
  let compared = 0, moved = new Set();
  await fight({ each: ({ me }) => {
    const [giant] = giants();
    if (giant?.phase !== 'stands' || me.moving === false || !giant.owner) return;
    const c = giant.crown();
    if (Math.abs(me.x - c.x) > 0.01 || Math.abs(me.y - c.y) > 0.01) return;   // (not up there any more)
    for (const arm of ['armL', 'armR']) { assert.ok(Math.abs(me.pose[arm] - Math.max(0, giant.pose[arm])) < 1e-9, `${arm}: ${me.pose[arm]} up there, ${giant.pose[arm]} below`); moved.add(Math.round(giant.pose[arm] * 10)); }
    assert.equal(me.pose.eyes, giant.pose.eyes);
    compared++;
  } });
  assert.ok(compared > 150 && moved.size > 15, `${compared} frames, ${moved.size} different positions`);
});

test('two skins: never one giant inside the other, also when they are the same skin', async () => {
  for (const [a, b] of [['gardener', 'keeper'], ['knight', 'knight'], ['courier', 'soot'], ['reefling', 'courier']]) for (const [at, x] of [[200, 262], [290, 170]]) {
    const foe = a === b ? twin(skins[b]) : skins[b], arms = new Set();
    let worst = 0, when = 0, struck = 0, then = 0, both = 0;
    const q = await fight({ who: skins[a], at, foes: [[foe, x], [designs.duck, 40]], each: ({ now, stage }) => {
      const up = giants().filter(p => p.phase === 'stands');
      if (up.length < 2) return;
      both++;
      const [one, other] = up.map(p => boxesOf(p, stage.now())), u = up[0].u;
      arms.add(`${one.length}/${other.length}`);
      // The last box painted is the body with its head.
      const bodies = depth(one.at(-1), other.at(-1)) / u, limbs = Math.max(...[[one.at(-1), other], [other.at(-1), one]].flatMap(([p, all]) => all.slice(0, -1).map(box => depth(p, box) / u)));
      if (bodies > worst) { worst = bodies; when = now; }
      if (limbs > struck) { struck = limbs; then = now; }
    } }), what = `${a} and ${b} from ${at}`;
    once(q, what); clean(q, what);
    assert.ok(both > 60, `${what}: both stand there for a while (${both} frames)`);
    assert.ok(worst < 3, `${what}: one body ${worst.toFixed(1)} of the giant's pixels deep in the other after ${Math.round(when)} ms`);
    assert.ok(struck < 18, `${what}: an arm or a leg ${struck.toFixed(1)} deep in the other's body after ${Math.round(then)} ms`);
    assert.ok(arms.has('5/5') && arms.has('4/5') && arms.has('4/4'), `${what}: one loses an arm, the other a leg (${[...arms]})`);
  }
});

// In somebody's hand, which nobody else takes it out of.
let hand = null;
function hold({ stage }, o) { stage.pickUp(o); hand = { o, x: o.x, y: o.y }; }

test('cut short at any moment, nobody stays up there, turned or without a place, and the giant comes apart', async () => {
  const cuts = {
    picked: { does: o => hold(o, o.me), then: ({ stage, me }) => stage.letGo(me) },
    gone: { does: ({ stage, me }) => stage.leave(me) },
    told: { does: ({ stage, me }) => { stage.run(me, async () => {}); } },
    'other picked': { does: o => hold(o, o.others[0]), then: ({ stage, others: [foe] }) => stage.letGo(foe) },
    'other gone': { does: ({ stage, others: [foe] }) => stage.leave(foe) },
  };
  for (const foe of [designs.clawd, skins.keeper]) for (const [name, { does, then }] of Object.entries(cuts)) for (const at of [200, 330, 620, 1100, 1800, 2350, 2700, 3200, 3900, 4400, 5000, 5600]) {
    const what = `${foe.id}, ${name} after ${at} ms`;
    let pulled = 0;
    hand = null;
    const q = await fight({ foes: [[foe, 190], [designs.duck, 330]], seed: at, cut: { at, does, then }, each: () => { if (hand?.o.held) pulled = Math.max(pulled, Math.hypot(hand.o.x - hand.x, hand.o.y - hand.y)); } });
    assert.equal(q.stood, 0, `${what}: no giant stands there without its builder`);
    assert.equal(pulled, 0, `${what}: whoever is in a hand stays there`);
    clean(q, what);
  }
});

test('the window it all stands on goes away: the cushions still come down on whoever it was for', async () => {
  for (const foe of [designs.clawd, skins.keeper]) for (const at of [300, 900, 1500, 2300, 3100, 3700, 4600]) {
    const q = await fight({ on: 'w', at: 200, foes: [[foe, 280, 'w'], [designs.duck, 440]], h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }], cut: { at, does: ({ stage }) => stage.wins.splice(0) } }), what = `${foe.id}, gone after ${at} ms`;
    once(q, what); clean(q, what);
  }
  // Also whoever was running from it just then and doesn't take the blow: it falls, and has its feet together again.
  for (const at of [1700, 1900, 2100, 2300]) clean(await fight({ on: 'w', at: 200, foes: [[designs.clawd, 280, 'w']], h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }], takes: () => false, cut: { at, does: ({ stage }) => stage.wins.splice(0) } }), `gone after ${at} ms, and no blow taken`);
});

test('the window it all stands on is made too narrow for it: the giants come apart there and then, and the cushions come down', async () => {
  for (const foe of [designs.clawd, designs.duck, skins.keeper]) for (const at of [300, 1200, 1500, 1800, 2900]) {
    let big = 0;
    const up = () => giants().filter(p => ['builds', 'stands'].includes(p.phase)).length;
    const q = await fight({ on: 'w', at: 120, foes: [[foe, 190, 'w'], [designs.zeus, 440]], h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }], cut: { at, does: ({ stage }) => { stage.wins[0].x2 = 200; } },
      each: ({ now }) => { if (now > at + 700) big += up(); } }), what = `${foe.id}, after ${at} ms`;
    assert.equal(big, 0, `${what}: no giant there any more`);
    once(q, what); clean(q, what);
  }
});

test('the window it all stands on goes up so far that they would be over the top of the screen: the same', async () => {
  for (const foe of [designs.clawd, skins.keeper]) for (const at of [900, 1500, 2300, 3100]) {
    let big = 0, under = 0;
    const q = await fight({ on: 'w', at: 200, foes: [[foe, 280, 'w'], [designs.duck, 440]], h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }], cut: { at, does: ({ stage }) => { stage.wins[0].rise = 230; } },
      each: ({ now }) => { const up = giants().filter(p => ['builds', 'stands'].includes(p.phase)).length; if (now < at) under = up; else if (now > at + 700) big += up; } }), what = `${foe.id}, after ${at} ms`;
    assert.ok(at < 1000 || under, `${what}: they stood there`);
    assert.equal(big, 0, `${what}: no giant there any more`);
    once(q, what); clean(q, what);
  }
  // A little further up there is room enough for it.
  const q = await fight({ on: 'w', at: 200, foes: [[designs.clawd, 280, 'w']], h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }], cut: { at: 1500, does: ({ stage }) => { stage.wins[0].rise = 120; } } });
  assert.ok(q.over > 5000, `over after ${q.over} ms`);
  clean(q, 'a little further up');
});

test('whoever watches and does something else by then is left alone when the window goes away', async () => {
  let there = null, moved = 0, bursts = 0;
  hooks.effectBehind = (x, y) => { if (there && Math.hypot(x - there.x, y - there.y + 5 * 4) < 12 * 4) bursts++; return []; };
  try {
    const q = await fight({ on: 'w', at: 200, foes: [[designs.clawd, 280, 'w'], [designs.duck, 440]], h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }], takes: (o, { others }) => o === others[0],
      // (It has just begun to fly somewhere.)
      cut: { at: 1500, does: ({ stage, others: [, o] }) => { stage.wins.splice(0); stage.run(o, async g => { Object.assign(o, { anchor: null, moving: true, y: 300 }); there = { x: o.x, y: o.y }; await wait(1500, g); there = null; await fallDown(g); }); } },
      each: ({ others: [, o] }) => { if (there) moved = Math.max(moved, Math.abs(o.x - there.x), Math.abs(o.y - there.y)); } });
    assert.equal(moved, 0, 'it stays where it is');
    assert.equal(bursts, 0, 'nothing comes down on it');
    clean(q, 'a watcher on its way');
  } finally { hooks.effectBehind = effectBehind; }
});

test('only somebody who took the blow is seen to be struck: else the fist opens, and it comes down softly', async () => {
  for (const s of [3, 4]) {
    let crashes = 0, atOnce = 0, at = null, was = null, fastest = 0, flat = 0;
    const count = () => [...props].filter(p => ['crash', 'feathers'].includes(p.kind)).length;
    const q = await fight({ s, takes: (o, { stage }) => { atOnce = count(); at = stage.now(); return false; }, each: ({ others: [o] }) => {
      if (!at) return;
      crashes = Math.max(crashes, count()); flat = Math.max(flat, o.shapes.normal.bh - o.shape.bh);
      if (was !== null) fastest = Math.max(fastest, Math.abs(o.y - o.jump - was) / s);
      was = o.y - o.jump;
    } }), what = `size ${s}`;
    assert.ok(at, `${what}: it was asked`);
    assert.deepEqual([atOnce, crashes], [0, 0], `${what}: dust, and nothing else`);
    assert.ok(fastest < 4 && flat <= 1.5, `${what}: it comes down softly (${fastest.toFixed(1)} of its pixels in a frame) and isn't flattened (${flat.toFixed(1)})`);
    assert.equal(q.others[0].anchor.ledge, FLOOR);
    clean(q, what);
  }
});

test('two giants, and the last blow does not take: nobody is thrown, both come down with their cushions', async () => {
  let before = 0, crashes = 0, at = null, highest = Infinity, last = null, up = 0;
  const count = () => [...props].filter(p => p.kind === 'crash').length;
  const q = await fight({ at: 200, foes: [[skins.keeper, 262]], takes: (o, { stage }) => { before = count(); at = stage.now(); highest = last = o.y; return false; }, each: ({ others: [o] }) => {
    if (!at) return;
    crashes = Math.max(crashes, count()); highest = Math.min(highest, o.y); up = Math.max(up, last - o.y); last = o.y;
  } });
  assert.ok(at, 'it was asked');
  assert.ok(crashes <= before, 'nothing crashes any more');
  assert.ok(up <= 1, `it only goes down from there (${up.toFixed(1)} up)`);
  clean(q, 'not struck');
});

test('cushions thrown at somebody who does something else by then fall down where they are', async () => {
  for (const foe of [designs.clawd, skins.keeper]) {
    let there = null, near = 0, thrown = null;
    hooks.effectBehind = (x, y) => { if (there && Math.hypot(x - there.x, y - there.y + 5 * 4) < 14 * 4) near++; return []; };
    try {
      const q = await fight({ at: 200, foes: [[foe, 262], [designs.duck, 60]], takes: (o, { stage, others }) => { if (o === others[0]) thrown = stage.now(); return o === others[0]; }, each: ({ stage, others: [, duck] }) => {
        // (With the cushions on their way it flies off somewhere.)
        if (!thrown || stage.now() < thrown + 120) return;
        thrown = null;
        stage.run(duck, async g => { Object.assign(duck, { anchor: null, moving: true, y: 200 }); there = { x: duck.x, y: duck.y }; await wait(1200, g); there = null; await fallDown(g); });
      } });
      assert.ok(thrown === null, foe.id);
      assert.equal(near, 0, `${foe.id}: nothing bursts on it`);
      clean(q, foe.id);
    } finally { hooks.effectBehind = effectBehind; }
  }
});

test('cushions that come down on somebody after the blow stay where that was, also when it does something else at once', async () => {
  for (const foe of [designs.clawd, skins.keeper]) {
    let there = null, near = 0, landed = 0, was = null, struck = null;
    const close = (x, y, o) => o && Math.hypot(x - o.x, y - o.y + 5 * 4) < 14 * 4;
    hooks.effectBehind = (x, y) => { if (close(x, y, there)) near++; if (close(x, y, was)) landed++; return []; };
    try {
      const q = await fight({ at: 200, foes: [[foe, 262], [designs.duck, 60]], takes: (o, { stage, others }) => { if (o === others[1]) { struck = stage.now(); was = { x: o.x, y: o.y }; } return true; }, each: ({ stage, others: [, duck] }) => {
        // (It has taken the blow, and more of them are on their way as it is taken somewhere else.)
        if (!struck || stage.now() < struck + 30) return;
        struck = null;
        stage.run(duck, async g => { Object.assign(duck, { anchor: null, moving: true, y: 200 }); there = { x: duck.x, y: duck.y }; await wait(900, g); there = null; await fallDown(g); });
      } });
      assert.equal(near, 0, `${foe.id}: nothing bursts on it any more`);
      assert.ok(landed > 5, `${foe.id}: ${landed} bits where it was`);
      clean(q, foe.id);
    } finally { hooks.effectBehind = effectBehind; }
  }
});

test('its opponent has something else to do by now, and walks as it likes', async () => {
  let other = 0, seen = 0;
  const q = await fight({ takes: () => false, cut: { at: 2050, does: ({ stage, others: [o] }) => { stage.run(o, async g => { o.pose.stride = 1.7; await wait(6000, g); o.pose.stride = 0; }); } },
    each: ({ now, others: [o] }) => { if (now > 2100) { seen++; if (o.pose.stride !== 1.7) other++; } } });
  assert.ok(q.over > 3000 && q.over < 7500 && seen > 60, `over after ${q.over} ms`);
  assert.equal(other, 0, 'its legs are its own');
  clean(q, 'on its own way');
});

test('nothing of it is seen below the line of the floor', async () => {
  for (const foe of [designs.clawd, skins.keeper]) {
    let low = -Infinity;
    await fight({ foes: [[foe, 190], [designs.duck, 330]], each: ({ stage }) => {
      const t = stage.now();
      env.ctx.reset();
      drawStage(t); drawStageFront(t); fx.draw(t);
      low = Math.max(low, env.ctx.bounds[3] - floorY());
    } });
    assert.ok(low > -40 && low <= 0, `${foe.id}: ${low} pixels below it`);
  }
});

// (The desktop stops drawing a second after the last one left: whatever is still there then would stay.)
test('when the last one on the screen is sent away, all of it is gone a moment later', async () => {
  // (After the joke they are fond of each other: a heart is seen for a good second, and it's no part of the giant.)
  const cases = { alone: [designs.clawd, 5600, 720], two: [skins.keeper, 5700, 720], joke: [designs.clawd, 11000, 1150] };
  for (const [name, [foe, long, soon]] of Object.entries(cases)) for (let k = 0; k < 20; k++) {
    const at = 80 + k * long / 20, what = `${name}, after ${Math.round(at)} ms`, stage = makeStage({ s: 4, w: 480, h: 270, seed: k }), me = stage.add(skins.gardener, 'floor', 200), o = stage.add(foe, 'floor', 262);
    try {
      await stage.play(100);
      stage.run(me, g => (name === 'joke' ? joke.idle(g) : giantfight.ultra(g, [o], () => true)));
      await stage.play(at);
      stage.leave(k % 2 ? me : o);
      if (k % 4 > 1) await stage.play(250);
      stage.leave(k % 2 ? o : me);
      await stage.play(720);
      assert.deepEqual([...props].map(p => p.kind), [], `${what}: the giant`);
      await stage.play(soon - 720);
      assert.deepEqual([[...props].map(p => p.kind), fx.count(), env.ctx.bounds[0]], [[], 0, Infinity], what);
      assert.deepEqual(stage.errors.map(String), [], what);
    } finally { stage.done(); }
  }
});

test('where there is room for it, and where not', () => {
  const at = (w, h, s, x, y, foe = designs.clawd, windows = []) => { const stage = makeStage({ s, w: w / s, h: h / s, windows }), me = stage.add(skins.gardener, 'floor', x * w / s); return [stage, me, stage.add(foe, 'floor', y * w / s)]; };
  for (const [w, h, s, u] of [[1920, 1080, 5, 5], [1440, 900, 4, 4], [760, 480, 4, 3], [760, 480, 5, 3], [1920, 400, 4, 2], [1920, 300, 4, null], [300, 900, 4, null]]) {
    const [stage, me, foe] = at(w, h, s, 0.3, 0.6);
    try {
      const room = roomFor(me, foe);
      assert.equal(room?.u ?? null, u, `${w} by ${h}, size ${s}`);
      assert.equal(!barred({ fighters: [me, foe] }, { me }), !!u);
      if (room) assert.ok(room.u >= s * 0.5 && room.u <= s);
    } finally { stage.done(); }
  }
  // Nothing over it: under a window that hangs low there is none.
  const stage = makeStage({ s: 4, w: 480, h: 270, windows: [{ id: 'w', x1: 0, x2: 480, rise: 90, foot: 0 }] });
  try {
    const me = stage.add(skins.gardener, 'floor', 150), foe = stage.add(designs.clawd, 'floor', 240);
    assert.equal(roomFor(me, foe)?.ledge === FLOOR, false, 'not behind a window');
  } finally { stage.done(); }
});

test('no room anywhere, on a ledge narrower than a giant: a small one on the floor', async () => {
  for (const [at, x] of [[34, 46], [48, 36], [8, 41]]) {
    const q = await fight({ s: 2, w: 80, h: 160, on: at === 8 ? 'floor' : 'a', at, foes: [[designs.duck, x, 'a']], windows: [{ id: 'a', x1: 30, x2: 52, rise: 50 }] }), what = `from ${at} at ${x}`;
    once(q, what); clean(q, what);
    assert.equal(q.others[0].anchor.ledge, FLOOR, `${what}: struck on the floor`);
  }
});

// (Try it on the website, 1280 by 680: 32 of the companions' pixels over the window, and on the floor only the dock to stay on.)
test('no room anywhere, on a ledge close under the top of the screen: a small one on the floor, its builder in full sight', async () => {
  for (const [at, on, x] of [[210, 'floor', 88], [150, 'a', 88], [60, 'a', 130]]) {
    let top = Infinity;
    const q = await fight({ w: 320, h: 170, on, at, foes: [[designs.duck, x, 'a']], rest: [[130, 190]], windows: [{ id: 'a', x1: 40, x2: 170, rise: 132, foot: 40 }],
      each: ({ me }) => { top = Math.min(top, me.y - (me.shape.bh + me.shape.leg) * me.s); } }), what = `from ${at} at ${x}`;
    once(q, what); clean(q, what);
    assert.equal(q.others[0].anchor.ledge, FLOOR, `${what}: struck on the floor`);
    assert.ok(top >= 0, `${what}: its builder is ${Math.round(-top)} pixels over the top`);
  }
});

test('a giant in a duel has all of its room to itself; without a free place there is none', () => {
  const half = o => o.shapes.normal.bw / 2 * 4;
  let free = 0, none = 0;
  for (const two of [false, true]) for (const side of [1, -1]) for (const gap of [24, 60, 100]) for (const near of [22, 60, 110, 170]) {
    const stage = makeStage({ s: 4, w: 480, h: 270 }), what = `${two ? 'two giants' : 'one'}, ${gap} apart, others ${near} away, from ${side > 0 ? 'the left' : 'the right'}`;
    try {
      const x = 240 - side * gap / 2, me = stage.add(skins.gardener, 'floor', x), foe = stage.add(two ? skins.keeper : designs.clawd, 'floor', x + side * gap), ask = two ? roomForTwo : roomFor;
      const others = [stage.add(designs.duck, 'floor', x - side * near), stage.add(designs.zeus, 'floor', x + side * (gap + near))], room = ask(me, foe), D = { fighters: [me, foe] };
      const one = roomFor(me, foe), its = roomFor(foe, me);
      if (!room) {
        none++;
        if (!one && !its) assert.deepEqual([barred(D, { me }), barred(D, { me: foe })], [true, true], `${what}: none in a duel`);
        const shown = two ? ask(me, foe, undefined, undefined, true) : ask(me, foe, undefined, undefined, true);
        assert.ok(shown.covers >= 1 && shown.covers <= 2, `${what}: shown by itself it comes all the same`);
        assert.equal(barred({ ...D, alone: true }, { me, stands: true }), false);
        continue;
      }
      free++;
      const left = room.ledge.geom().x1, [l, r] = room.zone.map(v => left + v);
      for (const o of others) assert.ok(o.x + half(o) < l || o.x - half(o) > r, `${what}: ${o.design.id} at ${Math.round(o.x / 4)}, all of it from ${Math.round(l / 4)} to ${Math.round(r / 4)}`);
      for (const at of two ? room.dx : [room.dx, room.mark]) assert.ok(left + at > l && left + at < r, what);
    } finally { stage.done(); }
  }
  assert.ok(free > 20 && none > 3, `${free} with room, ${none} without`);
  // So many of them that there is no free place anywhere: shown by itself it comes where the fewest stand.
  for (const two of [false, true]) {
    const stage = makeStage({ s: 4, w: 480, h: 270 }), what = two ? 'two giants' : 'one';
    try {
      const me = stage.add(skins.gardener, 'floor', 200), foe = stage.add(two ? skins.keeper : designs.clawd, 'floor', 232);
      const others = [20, 40, 60, 100, 140, 180, 252, 310, 380, 440].map(x => stage.add(designs.duck, 'floor', x)), D = { fighters: [me, foe] };
      assert.deepEqual([roomFor(me, foe), roomForTwo(me, foe), barred(D, { me }), barred(D, { me: foe })], [null, null, true, true], what);
      const shown = (two ? roomForTwo : roomFor)(me, foe, undefined, undefined, true);
      assert.ok(shown.covers > 0 && shown.covers < others.length / 2, `${what}: over ${shown.covers}`);
    } finally { stage.done(); }
  }
});

test('on a page all of it, arms and all, stays where nothing passes under it', async () => {
  for (const [foe, rest] of [[designs.clawd, [[0, 150], [165, 480]]], [skins.keeper, [[0, 100], [112, 480]]], [designs.clawd, [[0, 330], [345, 480]]], [skins.keeper, [[0, 370], [385, 480]]]]) {
    let l = Infinity, r = -Infinity;
    const q = await fight({ at: 200, foes: [[foe, 262]], rest, each: ({ stage, others: [o] }) => {
      const up = giants().filter(p => p.phase === 'stands' || p.phase === 'builds');
      if (!up.length) return;
      for (const c of up.flatMap(p => partsOf(p, stage.now())).flat()) { l = Math.min(l, c.x / 4); r = Math.max(r, c.x / 4); }
      if (o.anchor) { l = Math.min(l, o.x / 4 - o.shapes.normal.bw / 2); r = Math.max(r, o.x / 4 + o.shapes.normal.bw / 2); }
    } }), what = `${foe.id} on ${JSON.stringify(rest)}`;
    clean(q, what);
    assert.ok(rest.some(([a, b]) => l > a - 1 && r < b + 1), `${what}: from ${l.toFixed(1)} to ${r.toFixed(1)}`);
  }
  // No stretch that is long enough: none in a duel.
  const stage = makeStage({ s: 4, w: 480, h: 270, rest: [[0, 100], [110, 210], [220, 330], [340, 480]] });
  try {
    const me = stage.add(skins.gardener, 'floor', 200), foe = stage.add(skins.keeper, 'floor', 262);
    assert.equal(roomForTwo(me, foe), null);
  } finally { stage.done(); }
});

test('the room is gone by the time it begins: no small giant instead, only cushions', async () => {
  const D = { fighters: [], live: () => true, f: new Map() };
  let big = 0;
  const windows = [{ id: 'a', x1: 20, x2: 52, rise: 50 }];
  duelBegins(D);
  try {
    for (const foe of [designs.clawd, skins.keeper]) {
      const q = await fight({ s: 4, w: 78, h: 200, on: 'a', at: 28, foes: [[foe, 44, 'a']], windows, each: ({ me, others: [o] }) => { D.fighters = [me, o]; big += giants().filter(p => p.phase === 'stands' || (p.phase === 'builds' && p.up)).length; } });
      once(q, foe.id); clean(q, foe.id);
    }
    assert.equal(big, 0);
  } finally { duelEnds(D); }
});

// Many duels of these two (each as the duel asks: fights.js), at other places each time.
function duels(me, foe, each) {
  const x = [me.x, foe.x];
  for (let k = 0; k < 400; k++) { me.x = x[0] + k % 71; foe.x = x[1] + k % 97; each({ fighters: k % 2 ? [me, foe] : [foe, me] }); }
}

test('two skins: whose giant wins is drawn evenly from the two alone, and only that one lets them loose', () => {
  const stage = makeStage({ s: 4, w: 480, h: 270 });
  try {
    const me = stage.add(skins.gardener, 'floor', 180), foe = stage.add(skins.keeper, 'floor', 250);
    assert.ok(roomForTwo(me, foe));
    let mine = 0, first = 0;
    const read = new Set();
    duels(me, foe, duel => {
      // (Who attacks first is drawn in the duel itself, and kept there: here nothing is looked at but the two and whether it's shown by itself.)
      const D = new Proxy(duel, { get: (o, k) => { read.add(k); return o[k]; } }), no = barred(D, { me });
      if (!no) mine++;
      if (no === (D.fighters[0] !== me)) first++;
      for (let k = 0; k < 2; k++) assert.deepEqual([barred(D, { me }), barred(D, { me: foe })], [no, !no], 'the same whoever asks, and whenever');
      assert.deepEqual([...read].sort(), ['alone', 'fighters']);
      assert.deepEqual([barred({ ...duel, alone: true }, { me, stands: true }), barred({ ...duel, alone: true }, { me: foe, stands: false })], [false, true], 'shown by itself: whoever was asked');
    });
    assert.ok(mine > 150 && mine < 250, `${mine} of 400`);
    assert.ok(first > 150 && first < 250, `${first} of 400 for the first of the two`);
  } finally { stage.done(); }
  // Without room for two, whoever began has a giant if there is room for that.
  const small = makeStage({ s: 4, w: 190, h: 100 });
  try {
    const me = small.add(skins.gardener, 'floor', 60), foe = small.add(skins.keeper, 'floor', 130);
    if (!roomForTwo(me, foe)) for (const one of [me, foe]) assert.equal(barred({ fighters: [me, foe] }, { me: one }), !roomFor(one, one === me ? foe : me));
  } finally { small.done(); }
});
