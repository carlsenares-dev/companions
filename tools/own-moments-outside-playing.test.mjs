import { marked, read, stand } from './lib/marked-plays.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ability } from '../engine/abilities.js';
import { actionsFor, can, readyTravel } from '../engine/catalog.js';
import { snapShape } from '../engine/companion.js';
import { duel, duelOn } from '../engine/fights.js';
import { count as particles } from '../engine/particles.js';
import { arrive, travelTo } from '../engine/travel.js';
import { discoverLedges, FLOOR } from '../engine/world.js';
import { leaningOf } from './lib/our-plays.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const BIT = 'bit', DESK = { id: 'desk', kind: 'edge', x1: 100, x2: 1100, y: 460, sit: false };
const MOMENTS = ['hop', 'travel', 'pointer', 'win', 'lose'];
const action = (id, play) => `${id}.${play.id}`;
const watch = promise => {
  const result = { over: false };
  promise.then(answer => Object.assign(result, { over: true, answer }), error => Object.assign(result, { over: true, error }));
  return result;
};
const timeOf = { hop: 25, travel: 80, pointer: 100, win: 75, lose: 50 };
function ready(id, as, n = 1, version = 1) {
  const file = leaningOf(read(id), as, { n, view: as === 'travel' ? 'side' : 'front' });
  assert.ok(file, `${id} can make a ${as} animation`);
  const [first, second] = file.play.pictures;
  return { for: id, ...marked({ ...file, play: {
    ...file.play, back: true, pictures: [
      { ...first, ms: 175 }, { ...second, ms: 225 }, { ...first, ms: 275 },
    ],
  } }, version) };
}
function choose(runtime, id, files) {
  runtime.setOwn(id, { animations: files });
  runtime.setCompanion(id, {
    plays: Object.fromEntries(files.filter(({ play }) => play.as !== 'travel').map(({ play }) => [play.as, play.id])),
    does: { pointer: true },
  });
}
const shows = (page, as) => page.seen().find(mark => mark.startsWith(as + ' ')) ?? null;
const begin = (page, id, file) => watch(page.runtime.showMe.play(id,
  file.play.as === 'travel' ? action(id, file.play) : file.play.as));
const bodySize = me => [me.s, { ...me.shape }];
const compressed = frames => frames.filter((frame, i) => i === 0 || frame !== frames[i - 1]);

test('Travel is a distinct catalog ability and leaves the ready defaults alone', () => stand([BIT, 'coffee'], async page => {
  for (const id of [BIT, 'coffee']) {
    const { runtime, all } = page, me = all[id], ways = readyTravel(me.design), before = ways.map(way => can(me, way)), file = ready(id, 'travel');
    assert.ok(before.includes(true));
    choose(runtime, id, [file]);
    const name = action(id, file.play), row = actionsFor(me.design).find(({ id }) => id === name);
    assert.ok(me.design.moves.travel.includes(name));
    assert.equal(row?.own, true);
    assert.equal(typeof ability(name)?.travel, 'function');
    assert.equal(typeof ability(name)?.goes, 'function');
    assert.deepEqual([readyTravel(me.design), ways.map(way => can(me, way))], [ways, before]);
    assert.equal(can(me, name), true);
    runtime.setCompanion(id, { does: { [name]: false } });
    assert.equal(can(me, name), false);
    assert.ok(runtime.showMe.list(id).some(move => move.key === name));
  }
}));

test('Seeded far trips can choose the drawn way, and switching it off removes it from the choice', async t => {
  const file = ready(BIT, 'travel');
  await stand([BIT], async (page, me) => {
    const { runtime, step } = page;
    const upper = discoverLedges().find(edge => edge.id === DESK.id);
    assert.ok(upper, 'the fixture has a higher edge');
    choose(runtime, BIT, [file]);
    const times = [];
    for (const on of [true, false]) {
      runtime.setCompanion(BIT, { does: { [action(BIT, file.play)]: on } });
      let drawn = 0;
      for (let seed = 0; seed < 24; seed++) {
        const from = seed % 2 ? 960 : 240, target = 1200 - from;
        arrive(me, { ledge: FLOOR, dx: from, rest: 'stand' });
        snapShape(me);
        await step(3);
        Math.random = randomFrom(seedOf(`far travel ${seed}`));
        let arrived = false, picture = false;
        runtime.commands.run(me, async g => {
          await travelTo({ ledge: upper, dx: target - DESK.x1, rest: 'stand' }, g);
          arrived = true;
        });
        for (let frame = 0; frame < 400 && !arrived; frame++) {
          await step(1, 50);
          if (shows(page, 'travel')) picture = true;
        }
        assert.ok(arrived && Math.abs(me.x - target) < 1 && Math.abs(me.y - DESK.y) < 1,
          `seed ${seed}, travel ${on ? 'on' : 'off'}: the run ${arrived ? 'ended' : 'is still active'} at ${me.x}, target ${target}`);
        if (picture) drawn++;
      }
      times.push(drawn);
    }
    t.diagnostic(`48 trips, own pictures on ${times[0]} when chosen freely, ${times[1]} when switched off`);
    assert.ok(times[0] > 0 && times[0] < 24, 'a drawn trip shares the choice with ready ways');
    assert.equal(times[1], 0);
  }, { surfaces: [DESK] });
});

test('An ordinary fall does not take a drawn hop or travel action', () => stand([BIT], async (page, me) => {
  const ledge = discoverLedges().find(edge => edge.id === DESK.id);
  assert.ok(ledge, 'the fixture has a window ledge');
  choose(page.runtime, BIT, [ready(BIT, 'travel'), ready(BIT, 'hop', 2)]);
  arrive(me, { ledge, dx: 480, rest: 'stand' });
  snapShape(me);
  await page.step(2);
  const was = me.y;
  page.screen.surfaces.length = 0;
  for (let frame = 0; frame < 100; frame++) {
    await page.step(1, 33);
    assert.deepEqual(page.seen(), [], `fall frame ${frame}`);
  }
  assert.ok(me.y > was && me.anchor?.ledge === FLOOR, 'the closed window lets it fall to the floor');
}, { surfaces: [DESK] }));

test('Show me lists the keys for the available moments', () => stand([BIT], async page => {
  const { runtime } = page;
  const keys = () => runtime.showMe.list(BIT).map(({ key }) => key);
  const files = MOMENTS.map((as, i) => ready(BIT, as, i + 1));
  for (const as of ['hop', 'win', 'lose']) assert.ok(!keys().includes(as), as);
  choose(runtime, BIT, files);
  for (const key of ['hop', 'win', 'lose', 'far', 'pointer', action(BIT, files[1].play)]) assert.ok(keys().includes(key), key);
}));

test('Missing animation files keep four picks and one travel switch through a restart', async () => {
  const files = MOMENTS.map((as, i) => ready(BIT, as, i + 1));
  const travel = action(BIT, files[1].play);
  const saved = await stand([BIT], async page => {
    const { runtime, step } = page;
    choose(runtime, BIT, files);
    runtime.setCompanion(BIT, { does: { [travel]: false } });
    runtime.setOwn(BIT, { animations: [] });
    await step(45);
    const { plays, does } = runtime.getCompanion(BIT);
    assert.deepEqual(plays, Object.fromEntries(files.filter(({ play }) => play.as !== 'travel').map(({ play }) => [play.as, play.id])));
    assert.equal(does[travel], false);
    return Object.fromEntries(page.saved);
  });
  await stand([BIT], async (page, me) => {
    const { runtime } = page;
    const { plays, does } = runtime.getCompanion(BIT);
    assert.deepEqual(plays, Object.fromEntries(files.filter(({ play }) => play.as !== 'travel').map(({ play }) => [play.as, play.id])));
    assert.equal(does[travel], false);
    runtime.setOwn(BIT, { animations: files });
    assert.equal(can(me, travel), false);
    for (const as of ['hop', 'pointer', 'win', 'lose']) {
      assert.equal(me.design.plays.find(play => play.as === as)?.id, plays[as]);
    }
  }, { saved });
});

for (const as of MOMENTS) test(`Show me plays ${as} alone and clears its pictures`, () => stand([BIT], async page => {
    const { runtime, step } = page, file = ready(BIT, as);
    choose(runtime, BIT, [file]);
    const job = begin(page, BIT, file), marks = [];
    for (let frame = 0; frame < (as === 'travel' ? 800 : 250) && !job.over; frame++) {
      await step(1, 25);
      assert.ok(!duelOn(), `${as} runs alone`);
      if (shows(page, as)) marks.push(shows(page, as));
    }
    assert.equal(job.answer?.played, true, `${as}: ${JSON.stringify(job)}`);
    const sequence = compressed(marks).map(mark => Number(mark.at(-1)));
    assert.deepEqual(sequence.slice(0, 3), [0, 1, 2], as);
    if (as === 'hop') assert.ok(marks.length * 25 >= 305 && marks.length * 25 <= 745, `${marks.length} hop frames`);
    if (as === 'pointer') {
      assert.ok(marks.length * 25 >= 4475 && marks.length * 25 <= 4525, `${marks.length} pointer frames for five whole 900 ms rounds`);
      assert.deepEqual(sequence, Array.from({ length: 5 }, () => [0, 1, 2, 1]).flat());
    }
    if (as === 'win') assert.deepEqual(sequence, [0, 1, 2, 1, 0, 1, 2, 1], 'two whole rounds to reach 1.5 s');
    if (as === 'lose') assert.deepEqual(sequence, [0, 1, 2, 1], 'one whole round');
    await step(2);
    assert.equal(shows(page, as), null);
}));

test('An invited pointer play respects the global setting and stops on work', () => stand([BIT], async (page, me) => {
  const { runtime, input, step } = page, file = ready(BIT, 'pointer');
  choose(runtime, BIT, [file]);
  const invite = direction => {
    input({ type: 'move', x: me.x + direction * 60, y: me.y - 16, pointerType: 'mouse' });
    input({ type: 'idle', ms: 10000, worked: 10000 });
  };
  runtime.setOptions({ alive: true, events: { pointer: false } });
  invite(1);
  for (let i = 0; i < 80; i++) {
    await step(1, 50);
    assert.equal(shows(page, 'pointer'), null);
  }
  runtime.setOptions({ events: { pointer: true } });
  invite(-1);
  assert.ok(await page.until(() => shows(page, 'pointer'), 500), 'invitation works when turned back on');
  input({ type: 'activity', wheel: true, x: me.x + 60, y: me.y - 16 });
  await step(2);
  assert.equal(shows(page, 'pointer'), null, 'work cuts the invited round');
}));

test('Show me plays pointer pictures while pointer play is off for everyone and the person works', () => stand([BIT], async page => {
  const file = ready(BIT, 'pointer');
  choose(page.runtime, BIT, [file]);
  page.runtime.setOptions({ events: { pointer: false } });
  const running = begin(page, BIT, file);
  assert.ok(await page.until(() => shows(page, 'pointer')), 'Show me runs with the global switch off');
  page.input({ type: 'key' });
  await page.step(2);
  assert.ok(shows(page, 'pointer'), 'the requested pictures keep playing');
  assert.ok(await page.until(() => running.over) && running.answer?.played);
}));

const CUTS = {
  'picked up': async (page, me, id) => {
    const pointerId = 9;
    page.runtime.commands.hold(id, { x: me.x, y: me.y - 10, pointerId });
    await page.step();
    assert.ok(me.held, 'the companion is in the hand');
    page.input({ type: 'up', x: me.x, y: me.y, pointerId });
  },
  'window closed': page => { page.screen.surfaces.length = 0; },
  'skin changed': (page, me, id) => page.runtime.setCompanion(id, { skin: 'gold' }),
  'switched off': (page, me, id, { play }) => page.runtime.setCompanion(id,
    play.as === 'travel' ? { does: { [action(id, play)]: false } }
      : { plays: {}, ...(play.as === 'pointer' && { does: { pointer: false } }) }),
  'deleted': (page, me, id) => page.runtime.setOwn(id, { animations: [] }),
  'sent off': (page, me, id) => { void page.runtime.setOnScreen(id, false); },
};
async function cutAt(as, cut, at, control) {
  const file = ready(BIT, as);
  return stand([BIT], async (page, me) => {
    const { runtime, step } = page;
    const fromWindow = cut === 'window closed' || cut === 'window stays';
    if (fromWindow) {
      const ledge = discoverLedges().find(edge => edge.id === DESK.id);
      assert.ok(ledge, 'the fixture has a window ledge');
      arrive(me, { ledge, dx: 480, rest: 'stand' });
      snapShape(me);
      await step(2);
    }
    const size = bodySize(me);
    choose(runtime, BIT, [file]);
    const job = begin(page, BIT, file);
    const frames = [];
    let cutDone = false, after = null;
    for (let frame = 0; frame < 250 && !job.over; frame++) {
      await step(1, timeOf[as]);
      const mark = shows(page, as);
      if (!mark) continue;
      if (frames.length === at) {
        await CUTS[cut](page, me, BIT, file);
        cutDone = true;
        await step(fromWindow ? 2 : 1, timeOf[as]);
        after = shows(page, as);
        break;
      }
      frames.push(mark);
    }
    if (at !== undefined) assert.ok(cutDone, 'the selected frame was reached');
    assert.ok(await page.until(() => job.over, 360), 'the action settles');
    if (cut === 'sent off') assert.ok(await page.until(() => !page.cast.includes(me), 360));
    await step(6);
    assert.equal(shows(page, as), null, 'no late picture');
    assert.equal(job.error, undefined);
    assert.deepEqual(page.failed(), []);
    if (cut !== 'sent off') {
      assert.ok(await page.until(() => runtime.inspect.free(me), 360), 'the companion is free again');
      assert.deepEqual(bodySize(me), size, 'its size is restored');
      assert.ok(page.cast.includes(me) && me.anchor && !me.moving && !me.held);
      assert.ok(await page.until(() => !runtime.inspect.props.size && !particles(), 240), 'all effects settle');
      const next = watch(runtime.showMe.play(BIT, 'near'));
      assert.ok(await page.until(() => next.over, 400) && next.answer?.played,
        `can start and finish another trip: ${JSON.stringify(next.answer)}`);
    }
    const expected = cut === 'window closed' && as === 'travel' ? control[at + 2] ?? null : null;
    assert.equal(after, expected, as === 'travel' && fromWindow
      ? 'the travel pictures keep their timing when the departure window closes'
      : 'the interrupted picture clears after the runtime sees the change');
    return frames;
  }, { surfaces: [DESK] });
}

for (const as of MOMENTS) test(`${as}: interruptions at every displayed test-clock frame settle and clear the picture`, async t => {
  const frames = await cutAt(as);
  assert.ok(frames.length > 2, 'the uncut action shows its animation');
  for (const cut of Object.keys(CUTS)) await t.test(cut, async () => {
    const control = cut === 'window closed' ? await cutAt(as, 'window stays') : frames;
    const failures = [];
    for (let at = 0; at < control.length; at++) {
      try { await cutAt(as, cut, at, control); } catch (error) { failures.push(`frame ${at} (${control[at]}): ${error.message}`); }
    }
    assert.equal(failures.length, 0, `${failures.length} of ${control.length} cuts failed. ${failures.slice(0, 3).join(' | ')}`);
  });
});

for (const as of MOMENTS) test(`${as}: a picture that throws comes off and the companion can travel again`, () => stand([BIT], async (page, me) => {
  const file = ready(BIT, as), { runtime, step } = page, before = bodySize(me);
  choose(runtime, BIT, [file]);
  const running = begin(page, BIT, file);
  assert.ok(await page.until(() => shows(page, as)), 'the animation starts');
  const repair = page.broken(BIT, file.play.id, 'drawn');
  try {
    assert.ok(await page.until(() => page.errors.length, 100), 'the error is reported');
    await step(2);
    assert.equal(shows(page, as), null, 'the failed picture clears');
    assert.ok(await page.until(() => running.over && runtime.inspect.free(me), 600), 'the original action settles');
    const later = watch(runtime.showMe.play(BIT, 'near'));
    assert.ok(await page.until(() => later.over, 400) && later.answer?.played, 'another trip finishes');
    assert.equal(page.errors.length, 1, 'the failed picture is reported once');
    assert.equal(page.rests(BIT)[file.play.id], 'wrong');
    assert.deepEqual(page.failed(), []);
    assert.deepEqual(bodySize(me), before);
  } finally {
    repair();
  }
}, { throws: true }));

test('A glider has no hop Show me', () => stand(['jellyfish'], async ({ runtime }) => {
  assert.ok(!runtime.showMe.list('jellyfish').some(move => move.key === 'hop'));
}));

test('A travel file for a glider stays out of its catalog and trip up', () => stand(['jellyfish'], async (page, me) => {
  const id = 'jellyfish', old = leaningOf(read(id), 'fly', { n: 1 });
  assert.ok(old, 'the fixture can begin an animation of a flying body');
  const file = { for: id, ...marked({ ...old, play: { ...old.play, as: 'travel' } }) };
  const { runtime, step } = page, name = action(id, file.play);
  choose(runtime, id, [file]);
  assert.equal(runtime.getOwn(id).rests.find(rest => rest.id === file.play.id)?.why, 'kind');
  assert.ok(!actionsFor(me.design).some(row => row.id === name));
  assert.ok(!runtime.showMe.list(id).some(move => move.key === name));
  arrive(me, { ledge: FLOOR, dx: 480, rest: 'stand' });
  snapShape(me);
  await step(2);
  const y = me.y, trip = watch(runtime.showMe.play(id, 'far'));
  let rose = false;
  for (let frame = 0; frame < 500 && !trip.over; frame++) {
    await step(1, 50);
    rose ||= me.y < y - 10;
    assert.equal(shows(page, 'travel'), null);
  }
  assert.ok(rose && trip.answer?.played, 'the ready far action takes it up');
}, { surfaces: [DESK] }));

const plainHopBit = read(BIT);
delete plainHopBit.moves.hop;
test('A selected hop keeps the regular arc on a short trip between edges', () => stand([BIT], async (page, me) => {
  const { runtime, step } = page, file = ready(BIT, 'hop');
  const [from, to] = ['left', 'right'].map(id => discoverLedges().find(edge => edge.id === id));
  assert.ok(from && to, 'the fixture has both edges');
  const route = async () => {
    arrive(me, { ledge: from, dx: 270, rest: 'stand' });
    snapShape(me);
    await step(2);
    let done = false;
    runtime.commands.run(me, async g => {
      try { await travelTo({ ledge: to, dx: 34, rest: 'stand' }, g, 'hop', { ownHop: true }); }
      finally { done = true; }
    });
    const frames = [];
    for (let frame = 0; frame < 400 && !done; frame++) {
      await step(1, 25);
      frames.push([me.x, me.y, me.jump, me.s, shows(page, 'hop')]);
    }
    assert.ok(done, 'the trip ends');
    assert.ok(Math.abs(me.x - 524) < 1, 'lands at the target');
    return frames;
  };
  const usual = await route();
  choose(runtime, BIT, [file]);
  const drawn = await route();
  assert.ok(drawn.some(frame => frame.at(-1)), 'the trip shows the new pictures');
  assert.deepEqual(drawn.map(frame => frame.slice(0, -1)), usual.map(frame => frame.slice(0, -1)));
}, { designs: { [BIT]: plainHopBit }, surfaces: [
  { ...DESK, id: 'left', x1: 150, x2: 465 },
  { ...DESK, id: 'right', x1: 490, y: DESK.y + 20 },
] }));

const ENDINGS = [
  { name: 'friendly', ids: [BIT, 'duck'], hits: [1, 1], stays: true },
  { name: 'evil', ids: [BIT, 'duck'], hits: [1, 9], evil: true, pops: true },
  { name: 'big attack', ids: ['ares', BIT], ultra: true, stays: true },
  { name: 'watcher', ids: ['ares', 'duck', BIT], seed: 4, pops: true },
  { name: 'time up', ids: [BIT, 'duck'], hits: [99, 98], wait: true },
  { name: 'two gods', ids: ['ares', 'zeus'], hits: [3, 3], clash: true },
];
// This fight uses Wrath in an ordinary matchup so a watcher can be caught in it.
const ordinaryAres = read('ares');
delete ordinaryAres.fight.god;
async function ending(rule, cut, { plain = false } = {}) {
  const { ids, hits, evil, ultra, wait, clash, seed } = rule;
  return stand(ids, async (page, A, B, watcher) => {
    const { runtime, step } = page, fighters = watcher ? [A, B, watcher] : [A, B];
    let serial = 1;
    for (const [i, id] of ids.entries()) {
      const files = [ready(id, 'win', serial++, i + 1), ready(id, 'lose', serial++, i + 1)];
      if (rule.name === 'friendly') files.push(ready(id, 'hop', serial++));
      if (!plain) choose(runtime, id, files);
    }
    for (const [i, me] of fighters.entries()) {
      arrive(me, { ledge: FLOOR, dx: [500, 575, 535][i], rest: 'stand' });
      snapShape(me);
    }
    await step(3);
    if (seed !== undefined) Math.random = randomFrom(seedOf(`watcher ${seed}`));
    const sizes = fighters.map(bodySize);
    let done = false, fight;
    const job = ultra || evil
      ? watch(ultra ? runtime.showMe.play(ids[0], 'fight.ultra', { with: ids[1] })
        : runtime.showMe.play(ids[0], 'fight.evil'))
      : null;
    if (!job) {
      if (watcher) {
        runtime.setOptions({ alive: true, events: { parties: false, bugs: false, evil: false } });
        runtime.commands.startDuel(A, B);
      } else {
        runtime.commands.runPair(A, B, async (a, b) => {
          try { await duel(a, b, { hits }); } finally { done = true; }
        });
      }
      assert.ok(await page.until(() => duelOn()), 'the duel begins');
      fight = duelOn();
      if (watcher) {
        arrive(watcher, { ledge: FLOOR, dx: (A.x + B.x) / 2, rest: 'stand' });
        snapShape(watcher);
      }
      if (wait) for (const me of [A, B]) fight.f.get(me).calm = true;
    }
    const marks = { win: [], lose: [] }, loss = [], clashFrames = [];
    let injured, winner, cutCompanion, clashSeen = false, evilSeen = false, afterDuel = 0;
    const showing = (as, cast = fighters) => cast.find(me => me.pose.variant?.startsWith(me.design.plays?.find(play => play.as === as)?.id));
    const lossPicture = me => {
      const play = me?.design.plays?.find(play => play.as === 'lose');
      return play?.steps.findIndex(([pose]) => pose === me.pose.variant);
    };
    const sendOff = async (as, me) => {
      assert.ok(me, `a companion displayed the ${as} picture`);
      cutCompanion = me;
      void runtime.setOnScreen(me.design.id, false);
      await step(1, 50);
      const marker = `${as} ${ids.indexOf(me.design.id) + 1}.`;
      assert.ok(!page.seen().some(picture => picture.startsWith(marker)), 'the departing companion clears its picture on the next frame');
    };
    for (let frame = 0; frame < 3000 && !(job?.over || done); frame++) {
      await step(1, 50);
      if (rule.name === 'friendly') assert.equal(shows(page, 'hop'), null, 'a duel hop uses its ready pictures');
      if (evil && A.evil) evilSeen = true;
      if (clash) {
        clashSeen ||= fighters.every(me => fight.f.get(me)?.attack);
        clashFrames.push(fighters.map(me => JSON.parse(page.looksLike(me)).pose));
      }
      const losing = showing('lose', watcher ? [watcher] : fighters);
      // The final blow's light can cover the loser's pixels while its pose is already playing.
      const win = watcher ? null : shows(page, 'win');
      const lose = evil || watcher ? (losing && `lose ${lossPicture(losing)}`) : shows(page, 'lose');
      if (win) {
        marks.win.push(win);
        winner = showing('win') ?? winner;
        if (cut?.as === 'win' && marks.win.length === cut.at + 1) await sendOff('win', winner);
      }
      if (lose) {
        marks.lose.push(lose);
        injured = losing ?? injured;
        if (injured) loss.push([injured.y, injured.jump, injured.pose.variant]);
        if (cut?.as === 'lose' && marks.lose.length === cut.at + 1) await sendOff('lose', injured);
      }
      if (watcher && !duelOn() && ++afterDuel >= 100) done = true;
    }
    assert.ok(job?.over || done, 'the fight settles');
    if (job && !cut) assert.equal(job.answer?.played, true, `Show me finishes the fight: ${JSON.stringify(job.answer)}`);
    if (evil) assert.ok(evilSeen, 'the fight includes an evil companion');
    if (watcher && !cut) assert.equal(injured?.design.id, watcher.design.id, 'the loss round belongs to the watcher caught in the big attack');
    if (watcher) runtime.setOptions({ alive: false });
    await step(12);
    if (evil && cut) assert.ok(await page.until(() => !shows(page, 'lose'), 120), 'the remaining loss round finishes');
    assert.equal(shows(page, 'lose'), null);
    assert.equal(shows(page, 'win'), null);
    if (cutCompanion) {
      const id = cutCompanion.design.id;
      assert.ok(await page.until(() => !page.cast.includes(cutCompanion)), 'the companion leaves the screen');
      runtime.setOnScreen(id, true);
      assert.ok(await page.until(() => page.cast.includes(page.all[id]) && runtime.inspect.free(page.all[id])), 'the companion comes back and is free');
    }
    for (const i of fighters.keys()) {
      const current = page.all[ids[i]];
      assert.ok(page.cast.includes(current) && current.anchor && !current.moving && !current.held, ids[i]);
      assert.deepEqual(bodySize(current), sizes[i], ids[i]);
    }
    if (cut) {
      assert.ok(cutCompanion, 'the planned cut was reached');
      return marks;
    }
    const sequence = as => compressed(marks[as]).map(mark => Number(mark.at(-1)));
    if (clash) {
      // The current clash ends in the ready finish. The owned result poses belong to regular duels.
      assert.ok(clashSeen, 'the gods attack simultaneously');
      assert.deepEqual(marks, { win: [], lose: [] }, 'the clash keeps its ready finish');
      return clashFrames;
    }
    assert.deepEqual(sequence('lose'), [0, 1, 2, 1], 'the loser plays one whole round');
    if (!ultra && !watcher) assert.deepEqual(sequence('win'), [0, 1, 2, 1, 0, 1, 2, 1], 'the winner plays two whole rounds');
    if (rule.stays) assert.ok(marks.lose.length * 50 > 900, 'the last loss picture stays through the wait for help');
    if (rule.pops || wait) assert.ok(Math.abs(marks.lose.length * 50 - 900) <= 100, 'the loss picture only stays for the round');
    if (wait || rule.stays) assert.ok(loss.length && loss.every(([y, jump]) => y === loss[0][0] && !jump), 'the losing pictures start on the ground');
    return marks;
  }, rule.name === 'watcher' ? { designs: { ares: ordinaryAres } } : {});
}

for (const rule of ENDINGS) test(`Duel result: ${rule.name} clears the win and loss pictures and returns the fighters to life`, async t => {
  if (rule.clash) {
    const ready = await ending(rule, null, { plain: true });
    assert.deepEqual(await ending(rule), ready, 'the clash retains its ready poses');
    return;
  }
  const marks = await ending(rule);
  if (rule.seed !== undefined) t.diagnostic(`watcher seed ${rule.seed}`);
  for (const as of Object.keys(marks).filter(as => marks[as].length)) await t.test(`breaking off during ${as} settles both sides`, async () => {
    const failed = [];
    const atPicture = marks[as].flatMap((mark, frame, seen) => mark !== seen[frame - 1] ? [frame] : []);
    const frames = rule.name === 'friendly' ? Array.from(marks[as].keys()) : atPicture;
    for (const at of frames) {
      try { await ending(rule, { as, at }); }
      catch (error) { failed.push(`${as} frame ${at}: ${error.message}`); }
    }
    t.diagnostic(`${frames.length} duel cuts during ${as}`);
    assert.equal(failed.length, 0, failed.slice(0, 3).join(' | '));
  });
});
