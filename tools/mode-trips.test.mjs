// Lose the goal at the same four points for each kind of continuation.
// Replace only the way and its target. The caller, frame loop, tokens and cleanup are real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

let intercept, looks, meetings;
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (!url.startsWith(new URL('../engine/', import.meta.url).href)) return result;
  let source = result.source.toString();
  if (url.endsWith('/companion.js')) source = source.replace('function arrive(me, spot) {', '$& globalThis.landed(spot);');
  if (url.endsWith('/travel.js')) source = source.replace(/function travelTo\([^\n]*?\) \{/, '$& [spot, how] = globalThis.aim(spot, g, how);');
  if (url.endsWith('/acts.js')) source = source.replace('function lookAround(g) {', '$& globalThis.looked();');
  if (url.endsWith('/goingup.js')) source = source.replace('things, plays,', 'things, plays, meet,')
    .replace('await gather(gs, spots); areThere(gs);', '$& globalThis.met();');
  return { ...result, source };
} });
globalThis.aim = (spot, g, how) => intercept?.(spot, g, how) ?? [spot, how];
globalThis.looked = () => looks++;
globalThis.met = () => meetings++;
globalThis.landed = () => {};

const { live, WINDOW } = await import('./lib/live.mjs');
const { travelTo, WAYS, arrive } = await import('../engine/travel.js');
const { spotPoint } = await import('../engine/companion.js');
const { FLOOR } = await import('../engine/world.js');
const { tick, isCurrent, Cancelled, stoppable } = await import('../engine/core.js');
const { doing } = await import('../engine/records.js');
const { aliveLoop, chairBreak, goNear, sleep, hooks, toFloorWithRoom } = await import('../engine/acts.js');
const { airSpot } = await import('../engine/wander.js');
const { asOne, ledBy } = await import('../engine/pointer.js');
const { company } = await import('../engine/abilities/company.js');
const { default: hide } = await import('../engine/abilities/hideintext.js');
const { voyage } = await import('../engine/abilities/landahoy.js');
const { createGoingUp } = await import('../engine/weather/goingup.js');
const { SNOW_WEATHER } = await import('../engine/weather/snow.js');

const floor = dx => ({ ledge: FLOOR, dx, rest: 'stand' });
async function desk(t, mode = 'relaxed', ids = ['clawd', 'bit', 'chrome']) {
  const w = await live(ids, { options: { mode }, surfaces: [WINDOW, { ...WINDOW, kind: 'text', id: 'seat', at: 'x1', y: 300 },
    { ...WINDOW, kind: 'text', id: 'line', y: 600 }] });
  t.after(async () => {
    intercept = null;
    globalThis.landed = () => {};
    delete WAYS.probe;
    await w.close();
    assert.deepEqual(w.errors, []);
  });
  const people = ids.map(w.me);
  await w.until(() => people.every(me => me.idle));
  ids.forEach((id, i) => w.place(id, i === 2 ? 'seat' : 'floor', 400 + i * 300));
  looks = meetings = 0;
  return { w, people, ...w.runtime.commands };
}

function supported(me) {
  assert.ok(me.idle && !doing(me) && !me.moving && !me.dest && !me.held, me.design.id + ' still busy');
  const pt = me.anchor && spotPoint(me, me.anchor);
  assert.ok(pt && Math.hypot(me.x - pt.x, me.y - pt.y) <= 2 && !me.jump, me.design.id + ' off its spot');
}

test('only quiet modes answer, before any movement and after a real hop', async t => {
  const { w, people: [a, b, c], run } = await desk(t);
  const answers = [];
  run(a, async g => {
    for (const mode of ['lively', 'wild', 'ambient', 'relaxed']) {
      a.mode = mode;
      const before = [a.anchor, a.x, a.y, a.dest, { ...a.pose }];
      const refused = await travelTo(c.anchor, g, undefined, false, 'floor');
      answers.push([refused, before, [a.anchor, a.x, a.y, a.dest, { ...a.pose }],
        await travelTo(floor(a.x + 30), g, 'hop')]);
    }
  });
  await w.until(() => a.idle, 10000);
  assert.equal(answers.length, 4);
  answers.forEach(([no, before, after, yes], i) => {
    assert.deepEqual(before, after);
    assert.deepEqual([no, yes], i < 2 ? [undefined, undefined] : ['refused', 'there']);
  });
  supported(a);
});

test('the last horizontal sample counts, even when arrive could snap to the goal', async t => {
  const { w, people: [a], run } = await desk(t);
  const answers = [];
  WAYS.probe = async (spot, g) => { a.x = spot.dx + 2; };
  run(a, async g => {
    answers.push(await travelTo(floor(500), g, 'probe'));
    WAYS.probe = async () => { a.x = 503; };
    try { await travelTo(floor(500), g, 'probe'); } finally { answers.push(isCurrent(g)); }
  });
  await w.until(() => a.idle);
  assert.deepEqual(answers, ['there', false]);
  assert.equal(a.x, 503);
  supported(a);
});

test('a parachute caught by a different window cannot continue at the old goal', async t => {
  const { w, people: [a], run } = await desk(t, 'ambient');
  w.place('clawd', 'window', 600);
  let continued = false, cut = false;
  run(a, async g => {
    try { await travelTo(floor(600), g, 'parachute'); continued = true; }
    finally { cut = !isCurrent(g); }
  });
  await w.until(() => a.fall);
  w.screen.surfaces.push({ ...WINDOW, id: 'caught', ownerId: 'other', y: 740 });
  await w.until(() => a.idle, 10000);
  assert.equal(a.anchor.ledge.id, 'caught');
  assert.ok(cut && !continued);
  supported(a);
});

test('a renamed line is still the goal, but a seat claimed at touchdown is lost', async t => {
  const { w, people: [a, b, c], run } = await desk(t);
  const seat = c.anchor;
  w.place('chrome', 'floor', 980);
  w.screen.surfaces[0].ownerId = 'editor';
  w.place('bit', 'window', 670);
  let first, renamed, cut;
  run(a, async g => {
    first = await travelTo({ ...b.anchor }, g, 'hop');
    renamed = a.anchor.ledge.id;
    try { await travelTo(seat, g, 'hop'); } finally { cut = !isCurrent(g); }
  });
  await w.until(() => a.dest?.ledge.id === 'window');
  w.screen.surfaces[0].id = 'replacement';
  await w.until(() => a.dest?.ledge.id === 'seat', 3000);
  w.place('chrome', 'seat', 115);
  await w.until(() => a.idle);
  assert.deepEqual([first, renamed, cut], ['there', 'replacement', true]);
  assert.notEqual(a.anchor.ledge.id, 'seat');
  supported(a);
});

test('a stopped local token and a stale hook leave the current run alone', async t => {
  const { w, people: [a], run } = await desk(t);
  let stopped = false, caught = false, survived = false;
  WAYS.probe = async (_, g) => { stopped = true; await tick(g); };
  run(a, async g => {
    try { await travelTo(floor(500), stoppable(g, () => stopped), 'probe'); }
    catch (e) { caught = e instanceof Cancelled; }
    hooks.lostTrip({ me: a, n: g.n - 1 });
    await tick(g);
    survived = isCurrent(g);
    arrive(a, floor(500));
  });
  await w.play(500);
  assert.ok(caught && survived);
  supported(a);
});

test('room disappears on the way to an initially unrestricted floor', async t => {
  const { w, people: [a], run } = await desk(t);
  w.place('clawd', 'window', 600);
  await w.frame();
  let result;
  run(a, async g => { result = await toFloorWithRoom(g, 16); });
  await w.until(() => a.dest?.ledge === FLOOR);
  w.screen.floor.rest = [];
  await w.until(() => a.idle);
  assert.equal(result, null);
});

for (const key of ['chair', 'bed']) test('a refused hop off the ' + key + ' comes down before folding', async t => {
  const { w, people: [a, b, c], run } = await desk(t);
  let exit = false, done = false, onGround = false;
  intercept = (spot, g, how) => {
    if (a.anchor?.ledge.kind !== key) return;
    exit = true;
    return [{ ...spot, dx: -200 }, how];
  };
  const set = w.runtime.inspect.props, remove = set.delete;
  set.delete = function (p) {
    if (p.kind === key) onGround = a.anchor?.ledge === FLOOR;
    return remove.call(this, p);
  };
  t.after(() => { delete set.delete; });
  run(a, async g => {
    if (key === 'chair') await chairBreak(g);
    else await sleep(g, () => true, { minMs: 0, bed: true });
    done = true;
  });
  await w.until(() => a.idle);
  assert.ok(exit && done && onGround);
  supported(a);
});

function lose(moment, who, seat) {
  const seen = { calls: 0, happened: false, dead: false };
  globalThis.landed = spot => { if (spot.ledge.id === 'goal' && !spot.ledge.geom()) seen.dead = true; };
  intercept = (spot, g) => {
    if (g.me !== who || seen.calls++) return;
    if (moment === 'taken') { seen.happened = true; return [{ ...seat }, 'probe']; }
    let gone = moment === 'before';
    seen.happened = gone;
    const geo = spot.ledge.geom();
    const ledge = { id: 'goal', kind: 'edge', geom: () => gone ? null : geo };
    WAYS.probe = async (goal, token) => {
      const me = token.me, pt = spotPoint(me, goal);
      await tick(token);
      if (moment === 'during') {
        // Behind a window until the way ends. follow cannot see the loss yet.
        me.alpha = 0; me.y -= 90;
        gone = true;
        await tick(token);
        me.alpha = 1;
      } else {
        Object.assign(me, pt);
        gone = true;      // after the last sample, before arrive
      }
      seen.happened = true;
    };
    return [{ ...spot, ledge }, 'probe'];
  };
  return seen;
}

const kinds = ['life', 'chair', 'bed', 'down', 'prop', 'pair', 'group', 'company', 'landahoy', 'snow'];
for (const kind of kinds) for (const moment of ['taken', 'before', 'during', 'last']) {
  test(kind + ' with goal ' + moment, async t => {
    const { w, people: [a, b, c], run, runGroup } = await desk(t, 'relaxed',
      [({ landahoy: 'docker', down: 'spark', prop: 'glyph' })[kind] ?? 'clawd', 'bit', 'chrome']);
    const solo = kinds.indexOf(kind) < 5, who = solo ? a : b;
    const refused = moment === 'taken' || moment === 'before';
    const seen = lose(moment, who, c.anchor);
    const opened = [], props = w.runtime.inspect.props;
    const add = props.add;
    props.add = function (p) { opened.push(p.kind); return add.call(this, p); };
    t.after(() => { delete props.add; });
    let continued = false, others = false, cut = false, asleep = false, resting = false;
    const target = floor(560);
    const work = async g => {
      const { me } = g;
      try {
        if (kind === 'life') await goNear(g);
        if (kind === 'chair' || kind === 'bed') {
          w.place('clawd', 'window', 600);
          if (kind === 'bed') await sleep(g, () => true, { minMs: 2600, bed: true });
          else await chairBreak(g);
        }
        if (kind === 'down') {
          arrive(me, airSpot(me, 600, 390));
          const start = w.now;
          await aliveLoop(g, { alive: () => w.now < start + 3000, idleFor: () => 600000,
            wakeUp: () => true });
        }
        if (kind === 'prop') await hide.idle(g);
        continued = true;
      } catch (e) { cut = e instanceof Cancelled && !isCurrent(g); throw e; }
    };
    const game = async gs => {
      const [first, friend, third] = gs;
      try {
        if (kind === 'company') await company(gs);
        else if (kind === 'landahoy') await voyage(gs);
        else if (kind === 'snow') {
          const up = createGoingUp({ kind: SNOW_WEATHER });
          await up.meet(gs, [a.anchor, target], false);
        } else {
          await Promise.allSettled([travelTo(target, friend)]);
          others = isCurrent(first) && (!third || isCurrent(third));
          continued = isCurrent(friend);
        }
      } finally { cut = !isCurrent(friend); }
    };
    if (solo) run(a, work);
    else if (kind === 'group') runGroup([a, b, c], ledBy(game));
    else runGroup([a, b], asOne(game));
    for (let i = 0; i < 500; i++) {
      await w.frame(50);
      asleep ||= a.sleeping;
      if (kind === 'down' && refused && i === 20) {
        // Inspect the next rest, then interrupt it before a new turn of life.
        resting = !!a.idle && !a.napping && a.napLater - w.now > 58000;
        run(a, () => {});
      }
      if (a.idle && b.idle && !doing(a) && !doing(b) && (!solo || continued || cut)) break;
    }
    assert.ok(seen.happened, 'missed ' + moment);
    assert.equal(seen.dead, false, 'installed a dead anchor');
    assert.equal(seen.calls, 1, 'another trip');
    if (kind === 'down' && refused) assert.ok(resting, 'did not rest for the next turn');
    else if (solo && kind !== 'prop' && refused) {
      assert.ok(continued && !cut, 'caller did not handle refusal');
      if (kind === 'life') assert.equal(looks, 1);
      if (kind === 'bed') assert.ok(asleep, 'did not sleep in place');
    } else assert.ok(cut && !continued, 'lost trip left a live token');
    assert.equal(others, kind === 'group', 'wrong group members continued');
    assert.equal(meetings, 0);
    assert.ok(!opened.some(k => ['smallLetter', 'chair', 'bed', 'paperhat'].includes(k)), opened.join(','));
    if (kind === 'down') assert.ok(!asleep && (!refused || a.napLater > w.now), 'nap retried or slept in the air');
    supported(a); supported(b); supported(c);
    assert.equal(props.size, 0);
  });
}
