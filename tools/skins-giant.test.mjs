// The two giants that fight (engine/abilities/playergiantfight.js), on a pretend clock and a stand-in screen: only one skin has one against
// another; everybody it is for is struck once, wherever they stand and whatever the skin, and only then seen to be; they stay on their surface
// and under the top of the screen, where nobody else is, and never get into each other; what a blow knocks out is closed again, by one of them
// in time and by the other one not; what it all stands on can go away, and before the last blow nobody is struck then; and nothing of it stays
// behind, also when it is cut short.
//   node --test tools/skins-giant.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, crooked, props, cast, env, fx, hooks, loadAbilities, FLOOR } from './lib/pretend-stage.mjs';
import { testDesign } from './skin/test-design.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const { default: giantfight, roomForTwo, barred } = await import('../engine/abilities/playergiantfight.js');
await import('../engine/abilities/playerarmor.js');
const { default: joke } = await import('../engine/abilities/playergiant.js'), { drawStage, drawStageFront } = await import('../engine/stage.js');
const { wait } = await import('../engine/core.js'), { fallDown } = await import('../engine/travel.js'), { duelBegins, duelEnds } = await import('../engine/duel.js'), { floorY } = await import('../engine/world.js');
const { duel } = await import('../engine/fights.js'), { duelOn } = await import('../engine/duel.js'), { BLOCKS } = await import('../engine/abilities/playerblocks.js'), { PLANS } = await import('../engine/plans.js');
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
async function fight({ who = skins.gardener, at = 120, foes = [[skins.keeper, 200]], s = 4, w = 480, h = 270, windows = [], rest = null, on = 'floor', dress = null, block, seed = 1, fps = 60, cut = null, each = null, takes = () => true }) {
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
    await play(5000, () => { if (over !== null && !giants().length) out.gone ??= stage.now() - t0 - over; });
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
const nobody = (q, what) => assert.deepEqual(q.struck.map(o => o.who.design.id), [], `${what}: nobody is struck`);
const once = (q, what) => assert.deepEqual(q.struck.map(o => o.who.design.id).sort(), q.others.map(o => o.design.id).sort(), `${what}: everybody struck, once`);

test('everybody it is for is struck once, wherever they stand, and nothing is left of it', async () => {
  for (const [at, x] of [[120, 200], [200, 120], [20, 60], [460, 400], [30, 450], [240, 262], [470, 440]]) {
    const q = await fight({ at, foes: [[skins.keeper, x], [designs.duck, 240], [designs.zeus, 60]] }), what = `from ${at} at ${x}`;
    once(q, what); clean(q, what);
    assert.ok(q.over > 6500 && q.over < 7900, `${what}: over after ${q.over} ms`);
    assert.ok(q.gone < 2900, `${what}: its last block is gone ${q.gone} ms later`);
    const [first, ...rest] = q.struck;
    assert.equal(first.who, q.others[0], `${what}: its opponent first`);
    for (const o of rest) assert.ok(o.at - first.at >= 0 && o.at - first.at < 700, `${what}: the others with it`);
  }
});

test('every skin: slim arms and thick ones, hats, armor, each of its cushions, every size', async () => {
  const cases = Object.keys(skins).map((key, i) => ({ who: skins[key], foes: [[key === 'keeper' ? skins.courier : skins.keeper, 200]], block: BLOCKS[i % BLOCKS.length].id, dress: { body: ARMOR[i % ARMOR.length] } }));
  cases.push({ dress: { head: 'tophat' } }, { dress: { head: 'crown', body: ARMOR[0] } }, ...[1, 2, 3, 5, 6].map(s => ({ s, w: 1920 / s, h: 1080 / s, at: 960 / s, foes: [[skins.keeper, 960 / s + 60]] })));
  for (const one of cases) { const q = await fight(one), what = `${(one.who ?? skins.gardener).id}, ${JSON.stringify(one.dress ?? null)}, size ${one.s ?? 4}`; once(q, what); clean(q, what); }
});

test('only one skin against another: nobody else has to do with a giant, in a duel or by itself', async () => {
  for (const foe of [designs.clawd, designs.duck, designs.zeus]) {
    const stage = makeStage({ s: 4, w: 480, h: 270 });
    try {
      const me = stage.add(skins.gardener, 'floor', 180), o = stage.add(foe, 'floor', 250);
      for (const fighters of [[me, o], [o, me]]) assert.deepEqual([barred({ fighters }, { me, stands: true }), barred({ fighters, alone: true }, { me, stands: true })], [true, false], foe.id);
      assert.equal(giantfight.rival(me, o), false, foe.id);
    } finally { stage.done(); }
    // (Let loose on one of them all the same, it's cushions out of its pockets.)
    let big = 0;
    const q = await fight({ foes: [[foe, 200], [designs.duck, 330]], each: () => { big += giants().filter(p => p.phase === 'stands' || (p.phase === 'builds' && p.up)).length; } });
    assert.equal(big, 0, `${foe.id}: no giant`);
    once(q, foe.id); clean(q, foe.id);
  }
  const stage = makeStage({ s: 4, w: 480, h: 270 });
  try { assert.equal(giantfight.rival(stage.add(skins.gardener, 'floor', 180), stage.add(skins.keeper, 'floor', 250)), true); } finally { stage.done(); }
});

test('two giants stay on the screen, however far one leans back and the other is pushed', async () => {
  for (const [w, h, s, u] of [[760, 480, 3, 2], [760, 480, 4, 2], [1024, 700, 4, 3], [1280, 800, 4, 3], [1440, 900, 4, 4], [1920, 1080, 5, 5]]) for (const [a, b, at, x] of [['keeper', 'courier', 0.4, 0.55], ['courier', 'keeper', 0.8, 0.6]]) {
    let left = Infinity, right = -Infinity, top = Infinity, size = 0;
    const q = await fight({ who: skins[a], s, w: w / s, h: h / s, at: at * w / s, foes: [[skins[b], x * w / s]], each: ({ stage }) => {
      const up = giants().filter(p => p.phase === 'stands');
      if (up.length === 2) size = up[0].u;
      for (const c of up.flatMap(p => partsOf(p, stage.now())).flat()) { left = Math.min(left, c.x); right = Math.max(right, c.x); top = Math.min(top, c.y); }
    } }), what = `${a} and ${b}, ${w} by ${h} at size ${s}`;
    assert.ok(left > -3 * s && right < w + 3 * s, `${what}: from ${Math.round(left)} to ${Math.round(right)}`);
    assert.ok(top > 0, `${what}: under the top of the screen (${Math.round(top)})`);
    assert.equal(size, u, `${what}: as large as there is room for`);
    assert.ok(q.struck[0].alpha === 1 && q.struck[0].x > 0 && q.struck[0].x < w, `${what}: the one that is struck is on the screen`);
    once(q, what); clean(q, what);
  }
});

test('with its hands free, whatever the small one does with its arms, the giant does in the same frame', async () => {
  let compared = 0, moved = new Set();
  await fight({ each: ({ me }) => {
    const giant = giants()[0];
    if (giant?.phase !== 'stands' || me.moving === false || giant.holes.length) return;
    const c = giant.crown();
    if (Math.hypot(me.x - c.x, me.y - c.y) > 0.01 || typeof me.pose.armL === 'string') return;   // (on its way to a hole, thrown about, or not up there any more)
    for (const arm of ['armL', 'armR']) { assert.ok(Math.abs(me.pose[arm] - Math.max(0, giant.pose[arm])) < 1e-9, `${arm}: ${me.pose[arm]} up there, ${giant.pose[arm]} below`); moved.add(Math.round(giant.pose[arm] * 10)); }
    assert.equal(me.pose.eyes, giant.pose.eyes);
    compared++;
  } });
  assert.ok(compared > 120 && moved.size > 15, `${compared} frames, ${moved.size} different positions`);
});

test('two skins: never one giant inside the other, also when they are the same skin', async () => {
  for (const [a, b] of [['gardener', 'keeper'], ['knight', 'knight'], ['courier', 'soot'], ['reefling', 'courier']]) for (const [at, x] of [[200, 262], [290, 170]]) for (const seed of [1, 2, 3]) {
    const foe = a === b ? twin(skins[b]) : skins[b];
    let worst = 0, when = 0, both = 0, inside = 0, touched = false;
    const q = await fight({ who: skins[a], at, seed, foes: [[foe, x], [designs.duck, 40]], each: ({ now, stage }) => {
      const up = giants().filter(p => p.phase === 'stands');
      if (up.length < 2) return;
      both++;
      const [one, other] = up.map(p => boxesOf(p, stage.now())), u = up[0].u;
      // The last box painted is the body with its head.
      const bodies = depth(one.at(-1), other.at(-1)) / u, limbs = Math.max(...[[one.at(-1), other], [other.at(-1), one]].flatMap(([p, all]) => all.slice(0, -1).map(box => depth(p, box) / u)));
      if (bodies > worst) { worst = bodies; when = now; }
      touched ||= bodies > -1;
      if (limbs > 18) inside++;
    } }), what = `${a} and ${b} from ${at}, ${seed}`;
    once(q, what); clean(q, what);
    assert.ok(both > 150, `${what}: both stand there for a while (${both} frames)`);
    assert.ok(touched && worst < 9, `${what}: one body ${worst.toFixed(1)} of the giant's pixels deep in the other after ${Math.round(when)} ms`);
    assert.ok(inside < 30, `${what}: an arm is deep in the other one only as it strikes (${inside} frames)`);
  }
});

// Follows one fight from blow to blow: how many holes each giant has in every frame, [its, the other one's], up to the last blow.
async function race(options) {
  const list = [], q = await fight({ ...options, each: out => {
    const [a, b] = giants();
    if (!out.struck.length && a?.phase === 'stands' && b?.phase === 'stands') list.push([out.now, a.holes.length, b.holes.length]);
  } });
  return { ...q, list };
}

test('what is knocked out is closed again, by the one that wins in time; the other one still has holes as the last blow comes', async () => {
  const first = new Set();
  for (let seed = 1; seed <= 12; seed++) for (const [who, foe] of [[skins.gardener, skins.keeper], [skins.courier, skins.knight]]) {
    const q = await race({ who, at: 200, seed, foes: [[foe, 262]] }), what = `${who.id}, ${seed}`, { list } = q, blows = [0, 0], closed = [0, 0];
    clean(q, what);
    for (let i = 1; i < list.length; i++) for (const k of [0, 1]) { const d = list[i][k + 1] - list[i - 1][k + 1]; if (d > 0) { blows[k]++; if (blows[0] + blows[1] === 1) first.add(k); } else closed[k] -= d; }
    const [, mine, its] = list.at(-1);
    assert.deepEqual(blows, [2, 3], `${what}: how often each of them was hit`);
    assert.ok(closed[0] >= 10 && closed[1] >= 6, `${what}: both close holes (${closed})`);
    assert.equal(mine, 0, `${what}: the winner is whole again`);
    assert.ok(its >= 6, `${what}: the other one isn't (${its})`);
    assert.ok(Math.max(...list.map(([, n]) => n)) >= 4 && Math.max(...list.map(([, , n]) => n)) >= 10, `${what}: they are large`);
  }
  assert.deepEqual([...first].sort(), [0, 1], 'who is hit first says nothing about who wins');
});

test('its builder goes to the hole, all the way down if it has to, and has a block in its hand', async () => {
  for (const seed of [1, 2, 3, 4]) {
    let deepest = 0, held = 0, near = 0, puts = 0, was = null;
    await fight({ at: 200, seed, foes: [[skins.keeper, 262]], each: out => {
      const [a, b] = giants();
      if (out.struck.length || a?.phase !== 'stands' || b?.phase !== 'stands') return;
      for (const [who, giant] of [[out.me, a], [out.others[0], b]]) { const c = giant.crown(); deepest = Math.max(deepest, (who.y - c.y) / giant.u); }
      held += [...props].filter(p => p.kind === 'block' && p.shown).length;
      // (Each new block leaves the hand of somebody who is beside that hole.)
      const holes = [a, b].map(p => [...p.holes]);
      if (was) [[out.me, a], [out.others[0], b]].forEach(([who, giant], k) => { for (const h of was[k]) if (!giant.holes.includes(h) && giant.holes.length < was[k].length) { puts++; const q = giant.holeAt(h); if (Math.hypot(q.x - who.x, q.y - who.y) < 62 * giant.u) near++; } });
      was = holes;
    } });
    assert.ok(deepest > 80, `${seed}: ${Math.round(deepest)} of the giant's pixels down from the head`);
    assert.ok(held > 30, `${seed}: a block in a hand in ${held} frames`);
    assert.ok(puts > 15 && near === puts, `${seed}: ${near} of ${puts} blocks from close by`);
  }
});

test('it falls apart only at the very end: until the last blow there is never more than a good tenth of it missing', async () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let most = 0, whole = true;
    const q = await fight({ at: 200, seed, foes: [[skins.keeper, 262]], each: out => {
      const all = giants();
      if (!out.struck.length) { for (const p of all) if (p) { most = Math.max(most, p.holes.length); whole &&= ['builds', 'stands'].includes(p.phase); } }
    } });
    assert.ok(whole && most <= 20, `${seed}: ${most} blocks`);
    // And then all of it, in a good second.
    assert.ok(q.over - q.struck[0].at < 2600, `${seed}: ${q.over - q.struck[0].at} ms after the last blow it is over`);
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
  for (const foe of [skins.keeper, skins.soot]) for (const [name, { does, then }] of Object.entries(cuts)) for (const at of [200, 330, 620, 1100, 1800, 2150, 2450, 2900, 3250, 3620, 3800, 4200, 4500, 5000, 5300, 5500, 5800, 6100, 6600, 7000, 7250]) {
    const what = `${foe.id}, ${name} after ${at} ms`;
    let pulled = 0;
    hand = null;
    const q = await fight({ foes: [[foe, 190], [designs.duck, 330]], seed: at, cut: { at, does, then }, each: () => { if (hand?.o.held) pulled = Math.max(pulled, Math.hypot(hand.o.x - hand.x, hand.o.y - hand.y)); } });
    assert.equal(q.stood, 0, `${what}: no giant stands there without its builder`);
    assert.equal(pulled, 0, `${what}: whoever is in a hand stays there`);
    clean(q, what);
  }
});

const WINDOW = { on: 'w', h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }] };
test('the window it all stands on goes away before the last blow: nobody is struck, and everybody comes down whole', async () => {
  for (const foe of [skins.keeper, skins.soot]) for (const at of [300, 900, 1500, 2100, 2700, 3650, 4450, 5100]) {
    const q = await fight({ ...WINDOW, at: 200, foes: [[foe, 280, 'w'], [designs.duck, 440]], cut: { at, does: ({ stage }) => stage.wins.splice(0) } }), what = `${foe.id}, gone after ${at} ms`;
    nobody(q, what); clean(q, what);
  }
});

test('it goes away after the last blow: whoever took that is struck, and the cushions still come down on the others', async () => {
  for (const foe of [skins.keeper, skins.soot]) for (const after of [0, 120, 300, 520]) {
    let hit = null;
    const q = await fight({ ...WINDOW, at: 200, foes: [[foe, 280, 'w'], [designs.duck, 440]], each: ({ stage, now, struck }) => { if (struck.length && now >= (hit ??= now) + after) stage.wins.splice(0); } }), what = `${foe.id}, gone ${after} ms after it`;
    once(q, what); clean(q, what);
  }
  // Also whoever doesn't take the blow: it falls, and has its feet together again.
  for (const at of [1700, 2100, 3600, 4500, 5600]) clean(await fight({ ...WINDOW, at: 200, foes: [[skins.keeper, 280, 'w']], takes: () => false, cut: { at, does: ({ stage }) => stage.wins.splice(0) } }), `gone after ${at} ms, and no blow taken`);
});

// A whole duel in which one of them has its giant right away. goes(now, D): whether the window goes away in this frame (ms from the first giant).
async function dueled(seed, goes) {
  const stage = makeStage({ seed, s: 4, w: 480, h: 330, windows: WINDOW.windows }), a = stage.add(skins.gardener, 'w', 130), b = stage.add(skins.keeper, 'w', 270);
  try {
    let D = null, t0 = null, over = false, before = null;
    hooks.playWith(a, [b], ([gA, gB]) => duel(gA, gB, { beds: false }).finally(() => { over = true; }));
    await stage.play(5000, () => (D = duelOn()));
    const me = [a, b].find(o => !barred(D, { me: o })), foe = me === a ? b : a, f = D.f.get(foe);
    Object.assign(D.f.get(me), { stands: true, hp: 1 });
    f.hp = 3;
    await stage.play(40000, () => {
      if (giants().length) t0 ??= stage.now();
      if (t0 && !before) before = { hits: D.hits, left: [D.f.get(me).hp, f.hp] };
      if (t0 && goes(stage.now() - t0, f)) stage.wins.splice(0);
      return over;
    });
    assert.ok(over && t0, `${seed}: a duel with giants, to its end`);
    const after = { hits: D.hits, left: [D.f.get(me).hp, f.hp] };
    await stage.play(12000, () => [a, b].every(o => o.anchor && !o.moving) && !props.size);
    return { result: D.result, me, struck: f.struck, before, after, errors: stage.errors.map(String), left: [...props].map(p => p.kind), crooked: [a, b].flatMap(crooked), gone: [a, b].filter(o => !o.anchor || o.alpha < 1).length };
  } finally { stage.done(); }
}
test('a duel: the window goes away before the last blow and it is off, with nobody struck; after that blow it is won', async () => {
  await loadAbilities(skins);
  (await import('../engine/abilities/playerextras.js')).DRAWN.id = null;      // (a charm would keep the one that is struck on its feet)
  for (const at of [100, 1000, 2600, 4000, 4650]) {
    const q = await dueled(`off ${at}`, now => now >= at), what = `after ${at} ms`;
    assert.deepEqual([Object.keys(q.result), q.struck, q.after], [['off'], false, q.before], what);
    assert.deepEqual([q.errors, q.left, q.crooked, q.gone], [[], [], [], 0], what);
  }
  for (const after of [0, 250, 700]) {
    let hit = null;
    const q = await dueled(`won ${after}`, (now, f) => f.struck && now >= (hit ??= now) + after), what = `${after} ms after the last blow`;
    assert.deepEqual([q.result.winner === q.me, q.struck], [true, true], what);
    assert.deepEqual([q.errors, q.left, q.gone], [[], [], 0], what);
  }
});

// How long the heap is there from `after` ms after the other one came down in it, when something happens (ms).
async function heapAfter(s, after, happens, seed) {
  const stage = makeStage({ seed, s, w: 1920 / s, h: 1320 / s, windows: [{ id: 'w', x1: 60, x2: 1920 / s - 60, rise: 60 }] });
  try {
    const me = stage.add(skins.gardener, 'w', 760 / s), foe = stage.add(skins.keeper, 'w', 1120 / s), o = { stage, me, others: [foe] };
    let heap = null, landed = null, at = null, gone = null, up = false;
    hand = null;
    stage.run(me, g => giantfight.ultra(g, [foe], () => true));
    await stage.play(15000, () => {
      heap ??= giants().find(p => p.phase === 'heap');
      if (heap && foe.anchor) landed ??= stage.now();
      if (landed && at === null && stage.now() >= landed + after) { at = stage.now(); happens(o); }
      if (at !== null && !props.has(heap)) gone ??= stage.now() - at;
      if (gone === null || up) return;
      // (Whoever sat in it gets up again with a run of its own.)
      up = true;
      if (hand) stage.letGo(hand.o);
      if (cast.includes(foe) && hand?.o !== foe) stage.run(foe, async () => {});
    });
    assert.deepEqual([stage.errors.map(String), [...props].map(p => p.kind), [...cast].flatMap(crooked), cast.filter(o => !o.anchor).length], [[], [], [], 0], seed);
    return gone;
  } finally { stage.done(); }
}
test('cut short with one of them in the heap already, or that one taken out of it: it is gone in little more than half a second, and at once with its window', async () => {
  const SOON = 620, AT_ONCE = 260, all = [0, 300, 700], also = [...all, 1300, 1700];         // (also: when the attack itself is over by then)
  for (const [name, most, when, happens] of [
    ['its builder picked up', SOON, all, o => hold(o, o.me)], ['its builder sent off', SOON, all, ({ stage, me }) => stage.leave(me)], ['told to do something else', SOON, all, ({ stage, me }) => { stage.run(me, async () => {}); }],
    ['picked up out of it', SOON, also, o => hold(o, o.others[0])], ['sent off out of it', SOON, also, ({ stage, others: [foe] }) => stage.leave(foe)],
    ['too narrow', SOON, all, ({ stage, others: [foe] }) => { stage.wins[0].x1 = foe.x / env.S - 30; }], ['its window gone', AT_ONCE, also, ({ stage }) => stage.wins.splice(0)],
  ]) for (const s of [2, 4]) for (const after of when) {
    const what = `size ${s}, ${name} after ${after} ms`, ms = await heapAfter(s, after, happens, what);
    assert.ok(ms !== null && ms <= most, `${what}: gone ${ms} ms later`);
  }
  // Left alone it lies there as long as ever.
  for (const s of [2, 4]) { const ms = await heapAfter(s, 0, () => {}, `size ${s}, left alone`); assert.ok(ms > 2100 && ms < 3500, `size ${s}: gone after ${ms} ms`); }
});

test('the window it all stands on is made too narrow for it: the giants come apart there and then, and nobody is struck', async () => {
  for (const foe of [skins.knight, skins.keeper]) for (const at of [300, 1200, 1500, 1800, 2900, 4400]) {
    let big = 0;
    const up = () => giants().filter(p => ['builds', 'stands'].includes(p.phase)).length;
    const q = await fight({ on: 'w', at: 120, foes: [[foe, 190, 'w'], [designs.zeus, 440]], h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }], cut: { at, does: ({ stage }) => { stage.wins[0].x2 = 200; } },
      each: ({ now }) => { if (now > at + 700) big += up(); } }), what = `${foe.id}, after ${at} ms`;
    assert.equal(big, 0, `${what}: no giant there any more`);
    nobody(q, what); clean(q, what);
  }
});

test('the window it all stands on goes up so far that they would be over the top of the screen: the same', async () => {
  for (const foe of [skins.keeper, skins.soot]) for (const at of [900, 1500, 2300, 3100]) {
    let big = 0, under = 0;
    const q = await fight({ on: 'w', at: 200, foes: [[foe, 280, 'w'], [designs.duck, 440]], h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }], cut: { at, does: ({ stage }) => { stage.wins[0].rise = 230; } },
      each: ({ now }) => { const up = giants().filter(p => ['builds', 'stands'].includes(p.phase)).length; if (now < at) under = up; else if (now > at + 700) big += up; } }), what = `${foe.id}, after ${at} ms`;
    assert.ok(at < 1000 || under, `${what}: they stood there`);
    assert.equal(big, 0, `${what}: no giant there any more`);
    nobody(q, what); clean(q, what);
  }
  // A little further up there is room enough for it.
  const q = await fight({ on: 'w', at: 200, foes: [[skins.keeper, 280, 'w']], h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }], cut: { at: 1500, does: ({ stage }) => { stage.wins[0].rise = 120; } } });
  assert.ok(q.over > 5000, `over after ${q.over} ms`);
  clean(q, 'a little further up');
});

test('whoever watches and does something else by then is left alone when the window goes away, before the last blow and after it', async () => {
  for (const late of [false, true]) {
    let there = null, moved = 0, bursts = 0, done = false;
    hooks.effectBehind = (x, y) => { if (there && Math.hypot(x - there.x, y - there.y + 5 * 4) < 12 * 4) bursts++; return []; };
    try {
      const q = await fight({ ...WINDOW, at: 200, foes: [[skins.keeper, 280, 'w'], [designs.duck, 440]], takes: (o, { others }) => o === others[0], each: ({ stage, now, struck, others: [, o] }) => {
        if (there) moved = Math.max(moved, Math.abs(o.x - there.x), Math.abs(o.y - there.y));
        if (done || (late ? !struck.length : now < 1500)) return;
        // (It has just begun to fly somewhere.)
        done = true;
        stage.wins.splice(0);
        stage.run(o, async g => { Object.assign(o, { anchor: null, moving: true, y: 300 }); there = { x: o.x, y: o.y }; await wait(1500, g); there = null; await fallDown(g); });
      } }), what = late ? 'after the last blow' : 'before it';
      assert.ok(done, what);
      assert.equal(moved, 0, `${what}: it stays where it is`);
      assert.equal(bursts, 0, `${what}: nothing comes down on it`);
      clean(q, `${what}: a watcher on its way`);
    } finally { hooks.effectBehind = effectBehind; }
  }
});

test('only somebody who took the blow is seen to be struck: else nobody is thrown, and both come down with their cushions', async () => {
  for (const s of [3, 4]) {
    let before = 0, crashes = 0, at = null, highest = Infinity, last = null, up = 0, heaps = 0;
    const count = () => [...props].filter(p => p.kind === 'crash').length;
    const q = await fight({ s, w: 1920 / s, h: 1080 / s, at: 200, foes: [[skins.keeper, 262]], takes: (o, { stage }) => { before = count(); at = stage.now(); highest = last = o.y; return false; }, each: ({ others: [o] }) => {
      if (!at) return;
      crashes = Math.max(crashes, count()); highest = Math.min(highest, o.y); up = Math.max(up, last - o.y); last = o.y; heaps += giants().filter(p => p.phase === 'heap').length;
    } }), what = `size ${s}`;
    assert.ok(at, `${what}: it was asked`);
    assert.ok(crashes <= before && !heaps, `${what}: nothing crashes any more`);
    assert.ok(up <= 1, `${what}: it only goes down from there (${up.toFixed(1)} up)`);
    assert.equal(q.others[0].anchor.ledge, FLOOR);
    clean(q, what);
  }
});

test('cushions thrown at somebody who does something else by then fall down where they are', async () => {
  for (const foe of [skins.keeper, skins.soot]) {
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
  for (const foe of [skins.keeper, skins.soot]) {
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
  for (const [foe, at] of [[designs.clawd, 150], [skins.keeper, 300], [skins.keeper, 2200], [skins.keeper, 4600]]) {
    // (The attack can go on for longer than it walks: its builder comes down from up there, now and then under a parachute.)
    let other = 0, seen = 0, walks = false;
    const q = await fight({ takes: () => false, foes: [[foe, 200]], cut: { at, does: ({ stage, others: [o] }) => { stage.run(o, async g => { o.pose.stride = 1.7; walks = true; await wait(3000, g); walks = false; o.pose.stride = 0; }); } },
      each: ({ others: [o] }) => { if (walks) { seen++; if (o.pose.stride !== 1.7) other++; } } });
    assert.ok(seen > 4, `${foe.id}, ${at}: over after ${q.over} ms`);
    assert.equal(other, 0, `${foe.id}, ${at}: its legs are its own`);
    clean(q, `${foe.id}, ${at}: on its own way`);
  }
});

test('nothing of it is seen below the line of the floor', async () => {
  for (const foe of [skins.keeper, skins.soot]) {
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
  const cases = { two: [skins.keeper, 7200, 720], joke: [designs.clawd, 11000, 1150] };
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

test('where there is room for both, and where not', () => {
  const at = (w, h, s, x, y, foe = skins.keeper, windows = []) => { const stage = makeStage({ s, w: w / s, h: h / s, windows }), me = stage.add(skins.gardener, 'floor', x * w / s); return [stage, me, stage.add(foe, 'floor', y * w / s)]; };
  for (const [w, h, s, u] of [[1920, 1080, 5, 5], [1440, 900, 4, 4], [760, 480, 4, 2], [760, 480, 5, null], [1920, 420, 4, 2], [1920, 300, 4, null], [480, 900, 4, null]]) {
    const [stage, me, foe] = at(w, h, s, 0.3, 0.6);
    try {
      const room = roomForTwo(me, foe), D = { fighters: [me, foe] };
      assert.equal(room?.u ?? null, u, `${w} by ${h}, size ${s}`);
      assert.equal(!barred(D, { me }) || !barred(D, { me: foe }), !!u);
      if (room) assert.ok(room.u >= s * 0.5 && room.u <= s);
    } finally { stage.done(); }
  }
  // Nothing over it: under a window that hangs low there is none.
  const stage = makeStage({ s: 4, w: 480, h: 270, windows: [{ id: 'w', x1: 0, x2: 480, rise: 90, foot: 0 }] });
  try {
    const me = stage.add(skins.gardener, 'floor', 150), foe = stage.add(skins.keeper, 'floor', 240);
    assert.equal(roomForTwo(me, foe)?.ledge === FLOOR, false, 'not behind a window');
  } finally { stage.done(); }
});

test('no room for both anywhere: shown by itself they are as small as it takes, or it is cushions out of its pockets', async () => {
  for (const [w, big] of [[110, true], [60, false]]) {
    let most = 0, size = 0;
    const q = await fight({ w, h: 100, at: 24, foes: [[skins.keeper, 36]], each: () => { const up = giants().filter(p => p.phase === 'stands'); most = Math.max(most, up.length); size ||= up[0]?.u ?? 0; } }), what = `${w} wide`;
    assert.equal(size, big ? 1 : 0, `${what}: smaller than it would be in a duel`);
    once(q, what); clean(q, what);
    assert.equal(most, big ? 2 : 0, what);
  }
});

test('a giant in a duel has all of its room to itself; without a free place there is none', () => {
  const half = o => o.shapes.normal.bw / 2 * 4;
  for (const side of [1, -1]) for (const gap of [24, 60, 100]) for (const near of [22, 60, 110, 170]) {
    const stage = makeStage({ s: 4, w: 480, h: 270 }), what = `${gap} apart, others ${near} away, from ${side > 0 ? 'the left' : 'the right'}`;
    try {
      const x = 240 - side * gap / 2, me = stage.add(skins.gardener, 'floor', x), foe = stage.add(skins.keeper, 'floor', x + side * gap);
      const others = [stage.add(designs.duck, 'floor', x - side * near), stage.add(designs.zeus, 'floor', x + side * (gap + near))], room = roomForTwo(me, foe);
      assert.ok(room, `${what}: smaller, or further off, there is a free place`);
      const left = room.ledge.geom().x1, [l, r] = room.zone.map(v => left + v);
      for (const o of others) assert.ok(o.x + half(o) < l || o.x - half(o) > r, `${what}: ${o.design.id} at ${Math.round(o.x / 4)}, all of it from ${Math.round(l / 4)} to ${Math.round(r / 4)}`);
      for (const at of room.dx) assert.ok(left + at > l && left + at < r, what);
    } finally { stage.done(); }
  }
  // So many of them that there is no free place anywhere: shown by itself it comes where the fewest stand.
  const stage = makeStage({ s: 4, w: 480, h: 270 });
  try {
    const me = stage.add(skins.gardener, 'floor', 200), foe = stage.add(skins.keeper, 'floor', 232);
    const others = [20, 40, 60, 100, 140, 180, 252, 310, 380, 440].map(x => stage.add(designs.duck, 'floor', x)), D = { fighters: [me, foe] };
    assert.deepEqual([roomForTwo(me, foe), barred(D, { me }), barred(D, { me: foe })], [null, true, true]);
    const shown = roomForTwo(me, foe, undefined, undefined, true);
    assert.ok(shown.covers > 0 && shown.covers < others.length, `over ${shown.covers}`);
  } finally { stage.done(); }
});

test('on a page all of it, arms and all, stays where nothing passes under it', async () => {
  for (const [foe, rest] of [[skins.keeper, [[0, 100], [112, 480]]], [skins.soot, [[0, 90], [100, 480]]], [skins.keeper, [[0, 370], [385, 480]]]]) {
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
    for (const foe of [skins.keeper, skins.soot]) {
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
  // Without room for two nobody has one.
  const small = makeStage({ s: 4, w: 150, h: 100 });
  try {
    const me = small.add(skins.gardener, 'floor', 60), foe = small.add(skins.keeper, 'floor', 130);
    assert.equal(roomForTwo(me, foe), null);
    for (const one of [me, foe]) assert.equal(barred({ fighters: [me, foe] }, { me: one }), true);
  } finally { small.done(); }
});
