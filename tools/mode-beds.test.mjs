import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Give the director one turn at a time. Watch the drawing passes even
// for pictures outside the duel's ownership and tools drawn on a body.
const drawn = new Set(), bodies = new Set();
globalThis.bedPaint = { drawn, bodies };
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (url.endsWith('/runtime/index.js'))
    return { ...result, source: result.source.toString().replace('inspect: { all, cast,', `$&
      step(now) { alive = true; try { direct(now); } finally { alive = false; } },`) };
  if (!/\/engine\/(stage|companion|particles)\.js$/.test(url)) return result;
  const source = result.source.toString()
    .replace(/function (drawBack|drawInFront|paint)\(p,[^{]+\{/g, '$& globalThis.bedPaint.drawn.add(p);')
    .replace(/function drawCompanion\(me, now[^{]*\) \{/, '$& globalThis.bedPaint.bodies.add(me);');
  return { ...result, source };
} });

const { live } = await import('./lib/live.mjs');
const { skins, RULES, FLOOR, WINDOW, duelOn, props, ours, all, ready, beats, heldAt } = await import('./lib/bedfights.mjs');
const { screenMode } = await import('../engine/modes.js');
const { doing, refusal } = await import('../engine/records.js');
const { bigAttack } = await import('../engine/duel.js');

async function scene(t, on, mode, brings) {
  const usual = structuredClone(RULES);
  Object.assign(RULES, { brings: brings ? [brings] : [], kinds: ['stone', 'wool'], answers: [0, 0, 0], rush: 0 });
  const ids = [skins[0].id, skins[5].id];
  const w = await live(ids, { ...(on === 'window' ? WINDOW : FLOOR), seed: 'beds:' + on, options: { mode } });
  t.after(async () => {
    Object.assign(RULES, usual);
    await w.close();
    assert.deepEqual(w.errors.map(String), []);
  });
  await w.until(() => w.runtime.inspect.cast.every(me => me.idle), 3000);
  ids.forEach((id, i) => w.place(id, on, 550 + i * 500));
  await w.frame();
  drawn.clear();
  return w;
}

const picture = kind => [...props].some(p => p.kind === kind && drawn.has(p));
const stages = {
  'running to the bed': { early: true, when: ({ D }) => D.beds.sides.some(q => !q.cover && q.b.go && q.b.vx) },
  'building the cover': { early: true, when: ({ left, D }) =>
    left.hand?.block && left.cover.blocks.filter(b => b.there).length > 6 && !all(D, 'built').length },
  'first fight': { when: ({ D }) => D.hits > 0 && !D.decided && all(D, 'built').length === 2 },
  'burning fuse': { brings: 'dynamite', beat: true, when: ({ D }) => D.beds.live()?.burnt > 100 && picture('dynamite') },
  'riding up': { brings: 'jump', beat: true, when: ({ D, left }) => left.b.flung && D.ground.feet(left.me) > 20 * left.s },
  'fireball in flight': { brings: 'fireball', beat: true, when: ({ D }) => D.beds.live()?.kind === 'fireball' && picture('fireball') },
  'burning wool and fighter': { brings: 'fireball', prepare({ world, right }) {
    const wool = right.cover.block(0, right.cover.room, 0);
    assert.ok(wool.there && wool.of === 'wool');
    Object.assign(wool, { lit: world.now, burns: world.now + 2000, litBy: right.foe });
  }, when: ({ D, right, world }) => {
    if (!right.fire) heldAt(D, right, right, 4.5);
    return right.cover.block(0, right.cover.room, 0).burns > world.now && right.fire && picture('burning');
  } },
  'light on its way home': { beat: true, when: it => {
    const light = [...props].find(p => p.kind === 'light');
    if (!light || !drawn.has(light)) return false;
    it.startY ??= light.y;
    return light.y !== it.startY && !it.right.me.alpha;
  } },
  'bed bursting': { prepare: ({ D, right, left }) => D.beds.breaks(right, left),
    when: ({ D }) => all(D, 'broken').length && picture('bedbreaks') },
  'past the window edge': { brings: 'fall', when: ({ D }) => D.beds.live()?.out && D.beds.live().on.b.off },
  'last life': { beat: true, when: ({ D, right, left }) => {
    if (right.forming > 0 && right.cover.bed) D.beds.breaks(right, left);
    return !right.cover.bed && right.state === 'up' && all(D, 'back').some(e => e.lastLife);
  } },
  'winner jumping': { beat: true, prepare: ({ right, world }) => right.cover.breaks(world.now),
    when: ({ D, left }) => D.result?.winner === left.me && left.me.jump > 7 * left.s },
};

async function begin(w) {
  const { step, clocks } = w.runtime.inspect;
  const timer = clocks.find(c => c.kind === 'duel');
  let spends = 0, last = timer.last;
  Object.defineProperty(timer, 'last', { get: () => last, set(now) { last = now; spends++; } });
  timer.elapsed = timer.interval;
  step(w.now);
  await w.until(() => duelOn()?.beds?.sides, 9000);
  const D = duelOn(), [left, right] = D.beds.sides;
  const [h] = screenMode.events.active;
  assert.ok(h.duel === D && h.kind === 'duel' && !h.asked && h.tokens.size === 2);
  return { world: w, D, left, right, h, spends: () => spends };
}

const pose = me => [me.s, me.pose.armL, me.pose.armR, me.pose.hold, me.pose.grip, me.pose.variant, me.pose.form];
async function check(t, on, stage, from, to, { gently = false, back = false } = {}) {
  const w = await scene(t, on, from, stage.brings);
  const { cast } = w.runtime.inspect, before = cast.map(pose);
  const { setMode } = w.runtime.commands;
  const it = await begin(w), { D, h, left, right } = it;
  assert.equal(D.beds.place.base.id, on);
  if (!stage.early) {
    await w.until(() => D.endAt < Infinity, 15000);
    if (stage.beat || stage.prepare) await ready(it);
    stage.prepare?.(it);
    if (stage.beat) {
      if (stage.brings) left.has[stage.brings === 'dynamite' ? 'dynamite' : 'fireball'] = 1;
      beats(D, right);
    }
  }
  await w.until(() => stage.when(it), 15000);
  assert.ok(stage.when(it) && h.visible && !h.over);
  assert.equal(screenMode.events.active.size, 1);
  assert.equal(it.spends(), 1);
  assert.ok(setMode(to, { gently }));
  if (back) assert.ok(setMode('wild'));
  if (gently) {
    assert.ok(!h.over && duelOn() === D);
    await w.until(() => h.over, 90000);
    assert.ok(D.result && !D.cancelled);
  } else assert.ok(h.over && D.cancelled);
  assert.ok(!duelOn() && !bigAttack());

  await w.play(960, 40);
  drawn.clear();
  for (const ms of [1000, 3000]) {
    if (ms === 3000) await w.play(1960, 40);
    bodies.clear();
    await w.frame(40);
    assert.deepEqual([...drawn].map(p => p.kind), [], 'still painting at ' + ms);
    assert.deepEqual(ours(), []);
    for (const me of cast) {
      assert.ok(bodies.has(me) && !me.pose.hold && !me.pose.grip);
      if (ms === 1000) continue;
      assert.ok(me.idle && !doing(me) && !me.moving && !me.veil && !me.held && !me.carrier);
      assert.deepEqual([me.alpha, me.rot, me.jump, me.sink, me.tint], [1, 0, 0, 0, null]);
      const ledge = me.anchor.ledge, g = ledge.geom();
      assert.ok(['floor', on].includes(ledge.id) && me.x >= g.x1 && me.x <= g.x2 && Math.abs(me.y - g.y) <= 2);
    }
  }
  assert.deepEqual(cast.map(pose), before);
  assert.equal(it.spends(), 1);
  if (!back) setMode('wild');
  const next = await begin(w);
  assert.ok(next.D !== D && next.h !== h);
  setMode('ambient');
}

for (const on of ['floor', 'window']) {
  const [from, to] = on === 'floor' ? ['wild', 'ambient'] : ['lively', 'relaxed'];
  for (const [name, stage] of Object.entries(stages)) {
    if (stage.brings === 'fall' && on === 'floor') continue;
    test(`${on}, ${from} to ${to}, ${name}`, t => check(t, on, stage, from, to));
  }
  test(on + ', gently through the finish', t => check(t, on, stages['first fight'], from, to, { gently: true }));
  test(on + ', straight back to wild', t => check(t, on, stages['burning wool and fighter'], 'wild', to, { back: true }));
}

for (const mode of ['ambient', 'relaxed']) test(mode + ' never schedules a bed duel', async t => {
  const w = await scene(t, 'floor', mode);
  const { clocks, step, cast: [a, b] } = w.runtime.inspect;
  assert.ok(!clocks.some(c => c.kind === 'duel'));
  assert.equal(refusal(a, 'fight.duel', [b], null), 'mode');
  w.pass(3600000);
  step(w.now);
  await w.frame();
  assert.ok(!duelOn() && ![...screenMode.events.active].some(h => h.kind === 'duel'));
});
