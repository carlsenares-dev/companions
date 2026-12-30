// A person's own animations (engine/plays.js), played by the real engine on a small bird made for it: one of each kind
// of body, with pictures of even and odd widths, from the front and the side. Each must show its pictures in their order
// and size, and however it ends, cut off at any frame too, leave nothing behind.
//   node --test tools/plays.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, crooked, env, props, FLOOR } from './lib/pretend-stage.mjs';

const { startRun } = await import('../engine/core.js');
const { abilityNames, ability, registerAbilities } = await import('../engine/abilities.js');
const { lookFor } = await import('../engine/skins.js');
const { fits, holdIdle, landsOn, makeCompanion, marginOn, reachOf, spotPoint } = await import('../engine/companion.js');
const { travelTo, fallDown } = await import('../engine/travel.js');
const { sleep, pestFight, findSpots, think } = await import('../engine/acts.js');
const { duel, duelOn, rangeOf } = await import('../engine/fights.js');
const { actionsFor, can } = await import('../engine/catalog.js');
const { idleFitsRoom } = await import('../engine/idle-room.js');
const { pictureAt, roundMs, startOf } = await import('../engine/play-pictures.js');
const { attackIn, flying, playNow, playOf, roomOf, walkIn, withPlays } = await import('../engine/plays.js');
const { buildCompanion } = await import('../engine/rig.js');
const { MADE_DEFAULTS } = await import('../engine/made-moves.js');
const { importMoves } = await import('../engine/abilities.js');
const { setMode } = await import('../engine/modes.js');
const { sizeOf: actionSize, MODES } = await import('../engine/mode-rules.js');
const { trips } = await import('../engine/mode-trips.js');
const { admit, during, refusal } = await import('../engine/records.js');
const { playsFor } = await import('../engine/plays-here.js');
const { MOMENTS: PLAY_MOMENTS, isSwitched } = await import('../engine/play-moments.js');
const { setLessFlashing } = await import('../engine/less-flashing.js');
const { setOpened } = await import('../engine/opened.js');
await importMoves(Object.values(MADE_DEFAULTS).map(moves => ({ moves: { ...moves, travel: ['fly', 'waft'] } })));

// ---------- the bird ----------
// A figure `w` wide and `h` high (its beak on the right), `mark` in its middle tells the pictures apart.
const figure = (w, h, mark = 'a') => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => (
  (r === 0 || r === h - 1) && (c === 0 || c === w - 1) ? '.' : r === 1 && c === w - 1 ? 'o' : r > 1 && c > 1 && c < w - 2 ? mark : 'a')).join(''));
const KINDS = { legs: { cols: [2, 5], color: '#E08020' }, noLegs: { style: 'none', length: 0 }, floats: { style: 'none', length: 3 } };
const LOOK = { arms: false, legs: [], hanging: false, eyes: [] };
let made = 0;
// kind: its body. odd: one square wider. plays: { as, view, size: [w, h], ms: [...], ... }, their looks are added here.
function bird(kind, plays, { odd = false, skins, moves, body = {} } = {}) {
  const w = odd ? 9 : 8, front = {}, side = {}, id = `my-bird${String(++made).padStart(8, '0')}`;
  const all = plays.map(({ as, view = 'front', size: [pw, ph] = [w + 4, 10], ms = [130, 130, 130], ...more }, k) => {
    const own = `my-play${String(k).padStart(8, '0')}`;
    ms.forEach((_, i) => { (view === 'side' ? side : front)[`${own}-${i}`] = { art: figure(pw, ph, 'abckm'[i % 5]), ...LOOK, ...(view === 'side' && { tail: false }) }; });
    return { id: own, label: `Play ${k}`, as, view, steps: ms.map((t, i) => [`${own}-${i}`, t]), ...{ walk: { stride: 6 }, idle: { times: 2 }, attack: { hit: ms.length - 1 } }[as], ...more };
  });
  return { id, name: 'Bird', group: 'Yours', about: '', outfits: ['head'], ...(skins && { skins }), ...(plays.length && { plays: all }),
    moves: moves ?? { ...MADE_DEFAULTS[kind], idle: [] },
    body: { kind: 'art', art: figure(w, 7), palette: { a: '#3F8F6B', b: '#FF5FA2', c: '#F0E0A0', k: '#1C2B24', m: '#8050C0', o: '#E08020' }, eyes: { style: 'none', at: [] }, legs: KINDS[kind],
      variants: front, side: { art: figure(w, 7), eyes: [], legs: kind === 'legs' ? [2, 5] : [], variants: side }, ...body } };
}

// ---------- playing ----------
const MOMENTS = {
  walk: (me, stage) => g => travelTo({ ledge: stage.ledge('w'), dx: 100 * stage.s, rest: 'stand' }, g, 'walk'),
  idle: me => g => ability(me.design.moves.idle.at(-1)).idle(g),
  sleep: (me, stage) => g => { const until = stage.now() + 2600; return sleep(g, () => stage.now() > until, { minMs: 0 }); },
  attack: me => g => pestFight(g, me.anchor, 'bug'),
};
const WINDOW = { id: 'w', x1: 40, x2: 200, rise: 60, foot: 0 };
function scene(design, { x = 70, fps = 60, seed = 'a', window = {}, ...more } = {}) {
  const stage = makeStage({ seed, fps, w: 300, windows: [{ ...WINDOW, ...window }] });
  const me = stage.add(withPlays(design), 'w', x, more);
  me.seen = [];                                                // the looks it had, each once for as long as it had it
  return { stage, me };
}
const own = me => { const { bw, bh, leg } = me.shapes[me.view === 'side' ? 'side' : 'normal']; return { bw, bh, leg }; };
const sizeOf = me => ({ bw: me.shape.bw, bh: me.shape.bh, leg: me.shape.leg });
const watch = me => () => { if (me.seen.at(-1) !== me.pose.variant) me.seen.push(me.pose.variant); };
// Plays a moment to its end and gives how many frames it took.
async function whole(stage, me, as, each) {
  let frames = 0;
  stage.run(me, MOMENTS[as](me, stage));
  await stage.play(30000, () => { frames++; watch(me)(); each?.(); return !me.busy; });
  assert.ok(!me.busy, `${as} never ends`);
  assert.deepEqual(stage.errors, []);
  return frames;
}
const CASES = [];
for (const kind of Object.keys(KINDS)) for (const as of ['walk', 'idle', 'sleep', 'attack']) for (const view of ['front', 'side']) {
  if (kind !== 'floats' || as !== 'walk') CASES.push({ kind, as, view, odd: kind === 'noLegs', back: view === 'side' });
}
const nameOf = ({ kind, as, view }) => `${as}, ${view}, ${kind}`;
const birdOf = ({ kind, as, view, odd, back }, more) => bird(kind, [{ as, view, back, size: [odd ? 15 : 14, 11] }], { odd, ...more });

test('which picture shows: in a round, there and back, repeating', () => {
  const steps = [['x-0', 100], ['x-1', 200], ['x-2', 300]], at = play => ms => pictureAt(play, ms);
  assert.equal(roundMs({ steps }), 600);
  assert.deepEqual([0, 99, 100, 299, 300, 599, 600, 700].map(at({ steps })), [0, 0, 1, 1, 2, 2, 0, 1]);
  assert.equal(roundMs({ steps, back: true }), 800);
  assert.deepEqual([0, 599, 600, 799, 800].map(at({ steps, back: true })), [0, 2, 1, 1, 0]);
  assert.equal(roundMs({ steps: steps.slice(0, 2), back: true }), 300);
  assert.deepEqual([0, 500].map(at({ steps: steps.slice(0, 1), back: true })), [0, 0]);
  assert.equal(startOf({ steps }, 2), 300);
});

test('each moment shows its pictures in their order, at their own size, and ends as itself', async () => {
  for (const c of CASES) {
    const { stage, me } = scene(birdOf(c)), play = me.design.plays[0], looks = play.steps.map(([look]) => look), floats = c.kind === 'floats';
    await whole(stage, me, c.as, () => {
      if (!me.pose.variant) return;
      assert.deepEqual(sizeOf(me), { bw: c.odd ? 15 : 14, bh: 11, leg: floats ? 3 : 0 }, nameOf(c));
      assert.equal(me.view, c.view, nameOf(c));
      assert.equal(me.rig.bottom, floats ? -4 : -1, `${nameOf(c)}: it stands, or hovers as high as ever`);
      assert.equal(me.pose.breath, false, nameOf(c));
    });
    const round = c.back ? [...looks, looks[1]] : looks, seen = me.seen.filter(Boolean);
    assert.ok(seen.length >= round.length, `${nameOf(c)}: ${seen}`);
    seen.forEach((look, i) => assert.equal(look, round[i % round.length], `${nameOf(c)}: picture ${i}`));
    assert.equal(me.seen.at(-1), null, nameOf(c));
    if (c.as === 'idle') assert.equal(seen.length, 2 * round.length, 'its two rounds');
    if (c.as === 'attack') assert.equal(seen.length, round.length, 'once');
    await stage.play(400);
    assert.deepEqual([crooked(me), [...props].length], [[], 0], nameOf(c));
    stage.done();
  }
});

test('one that is to begin at another picture does that once, for as long as that shows', async () => {
  for (const c of CASES) {
    const { stage, me } = scene(birdOf(c)), { steps, times } = me.design.plays[0], looks = steps.map(([look]) => look), round = c.back ? [...looks, looks[1]] : looks;
    const first = 2, count = [];
    me.playFrom = 2;
    await whole(stage, me, c.as, () => { if (me.pose.variant) { if (me.seen.at(-2) !== undefined && count.length === me.seen.filter(Boolean).length) count[count.length - 1]++; else count.push(1); } });
    const seen = me.seen.filter(Boolean);
    seen.forEach((look, i) => assert.equal(look, round[(first + i) % round.length], `${nameOf(c)}: picture ${i}`));
    if (c.as === 'idle' || c.as === 'attack') assert.equal(seen.length, (times ?? 1) * round.length - first, `${nameOf(c)}: the rest of its rounds`);
    if (c.as !== 'attack') assert.ok(seen.length > 2 && Math.abs(count[0] - count[1]) <= 2, `${nameOf(c)}: as long as the next, ${count}`);
    // The next one begins with the first again.
    me.seen.length = 0;
    await stage.play(400);
    stage.run(me, c.as === 'walk' ? g => travelTo({ ledge: stage.ledge('w'), dx: 30 * stage.s, rest: 'stand' }, g, 'walk') : MOMENTS[c.as](me, stage));
    await stage.play(30000, () => { watch(me)(); return !me.busy; });
    assert.equal(me.seen.find(Boolean), looks[0], `${nameOf(c)}: the next time`);
    assert.deepEqual([crooked(me), stage.errors], [[], []], nameOf(c));
    stage.done();
  }
  // In the air it goes by the clock.
  const { stage, me } = scene(bird('floats', [{ as: 'fly', view: 'side', size: [8, 7], ms: [100, 300, 100] }])), looks = me.design.plays[0].steps.map(([look]) => look), trips = [];
  const trip = async () => { const seen = []; for (const end = stage.now() + 450; stage.now() < end;) { seen.push(looks.indexOf(me.pose.fly(0, 'side'))); await stage.play(1000 / 60); } trips.push(seen.filter((look, i) => look !== seen[i - 1])); };
  me.playFrom = 1;
  for (let i = 0; i < 2; i++) await flying(me, trip);
  assert.deepEqual(trips, [[1, 2, 0], [0, 1, 2]]);
  stage.done();
});

test('cut off at any frame, its look is off and it has its own size at once', async () => {
  for (const c of CASES) {
    const fps = c.as === 'sleep' ? 15 : 30, design = birdOf(c), first = scene(design, { fps }), frames = await whole(first.stage, first.me, c.as);
    first.stage.done();
    let on = 0;
    for (let cut = 1; cut <= frames; cut++) {
      const { stage, me } = scene(design, { fps });
      let frame = 0;
      stage.run(me, MOMENTS[c.as](me, stage));
      await stage.play(30000, () => ++frame === cut);
      const was = me.pose.variant;
      if (was) on++;
      // (Nobody tidies up after it here, as the runtime does once the next run begins.)
      startRun(me);
      await stage.play(1000 / fps);
      assert.equal(me.pose.variant, null, `${nameOf(c)}: cut at frame ${cut}`);
      if (was) assert.deepEqual(sizeOf(me), own(me), `${nameOf(c)}: its size after a cut at frame ${cut}`);
      stage.run(me, async () => {});
      await stage.play(200);
      assert.deepEqual([crooked(me), [...props].length, stage.errors], [[], 0, []], `${nameOf(c)}: after frame ${cut}`);
      stage.done();
    }
    assert.ok(on > 3, `${nameOf(c)}: hardly any of ${frames} frames had a picture`);
  }
});

test('its surface goes away at any moment: it falls as itself', async () => {
  for (const c of CASES) {
    const fps = 15, design = birdOf(c), first = scene(design, { fps }), frames = await whole(first.stage, first.me, c.as);
    first.stage.done();
    for (let cut = 1; cut <= frames; cut += 3) {
      const { stage, me } = scene(design, { fps });
      let frame = 0;
      stage.run(me, MOMENTS[c.as](me, stage));
      await stage.play(30000, () => ++frame === cut);
      stage.wins.length = 0;
      await stage.play(6000, () => !me.busy && me.anchor?.ledge === FLOOR);
      await stage.play(400);
      assert.equal(me.anchor?.ledge, FLOOR, `${nameOf(c)}: gone at frame ${cut}`);
      assert.deepEqual([me.pose.variant, crooked(me), stage.errors], [null, [], []], `${nameOf(c)}: gone at frame ${cut}`);
      stage.done();
    }
  }
});

test('taken out, or its skin put on, while it plays: the look is off at the next frame, and what it was at still ends well', async () => {
  const skins = { rests: { label: 'Rests', colors: { a: '#406080' } }, mine: { label: 'Mine', from: 'rests', colors: { a: '#604080' } } };
  const ways = {
    'taken out': me => { me.design.plays = []; },
    'its skin': me => { me.look = lookFor(me.design, 'rests'); },
    'a skin made of that one': me => { me.look = lookFor(me.design, 'mine'); },
  };
  for (const c of CASES) for (const [how, change] of Object.entries(ways)) for (const after of [1, 5, 10]) {
    const design = birdOf(c, { skins });
    design.plays[0].notIn = ['rests'];
    const { stage, me } = scene(design, { fps: 30 }), text = `${nameOf(c)}: ${how}, ${after} frames in`;
    let on = 0, bug = null, blows = 0;
    const found = () => { if (bug) return; bug = [...props].find(p => p.kind === 'pest'); if (bug) bug.die = () => { blows++; }; };
    stage.run(me, MOMENTS[c.as](me, stage));
    await stage.play(30000, () => { found(); return me.pose.variant && ++on === after; });
    assert.equal(on, after, text);
    const blown = blows;
    change(me);
    await stage.play(1000 / 30);
    assert.equal(me.pose.variant, null, text);
    assert.deepEqual(sizeOf(me), own(me), text);
    const back = await stage.play(30000, () => { assert.equal(me.pose.variant, null, text); return !me.busy; });
    assert.ok(back, `${text}: it ends`);
    if (c.as === 'walk') assert.ok(Math.abs(me.x - (stage.ledge('w').geom().x1 + 100 * stage.s)) < 1, `${text}: it arrives`);
    if (c.as === 'attack') assert.deepEqual([bug.alive, props.has(bug), blows], [false, false, blown ? 1 : 0], `${text}: the bug goes, and dies only of the hit`);
    assert.equal(playNow(me, c.as), null, `${text}: from now on what it does by itself`);
    await stage.play(400);
    assert.deepEqual([crooked(me), stage.errors], [[], []], text);
    stage.done();
  }
});

test('a walk arrives where it was sent, also when the window moves, and at once when it is there', async () => {
  for (const view of ['front', 'side']) for (const [from, to] of [[70, 100], [120, 60]]) for (const moves of [0, 0.4, -0.4]) {
    const { stage, me } = scene(bird('legs', [{ as: 'walk', view }]), { x: from }), ledge = stage.ledge('w'), geo = ledge.geom(), done = [];
    me.anchor = null; me.moving = true;
    stage.run(me, async g => { me.anchor = null; me.moving = true; done.push(await walkIn(playNow(me, 'walk'), ledge, geo.x1 + (to - 40) * stage.s, g)); done.push(me.x - ledge.geom().x1); });
    let facing = null;
    await stage.play(20000, () => { stage.wins[0].x1 += moves; stage.wins[0].x2 += moves; if (me.pose.variant) facing = [me.view, view === 'side' ? me.face : me.pose.eyes]; return done.length; });
    assert.equal(done[0], true);
    assert.ok(Math.abs(done[1] - (to - 40) * stage.s) < 1, `${view}, ${from} to ${to}, moving ${moves}: ${done[1] / stage.s}`);
    assert.deepEqual(facing, view === 'side' ? ['side', Math.sign(to - from)] : ['front', to > from ? 'right' : 'left']);
    stage.done();
  }
  const { stage, me } = scene(bird('legs', [{ as: 'walk', view: 'side' }])), ledge = stage.ledge('w'), said = [];
  stage.run(me, async g => { said.push(await walkIn(playNow(me, 'walk'), ledge, me.x, g), me.view, me.pose.variant); });
  await stage.play(20);
  assert.deepEqual(said, [true, 'front', null]);
  // Without its surface it says so.
  stage.run(me, async g => { said.push(await walkIn(playNow(me, 'walk'), { geom: () => null }, me.x + 40, g)); });
  await stage.play(20);
  assert.equal(said.at(-1), false);
  stage.done();
});

test('the pictures of a walk go by the way it has gone, in a hurry too', async () => {
  const paces = [];
  for (const hurry of [false, true]) {
    const { stage, me } = scene(bird('legs', [{ as: 'walk', view: 'side', stride: 8, ms: [100, 300] }])), first = [];
    const ledge = stage.ledge('w'), from = me.x, to = me.x + 80 * stage.s, t0 = stage.now();
    let began = null;
    stage.run(me, async g => { me.anchor = null; me.moving = true; me.hurry = hurry; await walkIn(playNow(me, 'walk'), ledge, to, g, { stayTurned: true }); });
    await stage.play(20000, () => {
      if (!me.pose.variant) return Math.abs(me.x - to) < 1;
      began ??= stage.now();
      if (first.at(-1)?.look !== me.pose.variant) first.push({ look: me.pose.variant, at: (me.x - from) / stage.s });
      return false;
    });
    assert.deepEqual([me.view, me.pose.variant], ['side', null], 'it stays turned');
    // A quarter of the eight squares for the first, the rest for the second.
    first.forEach(({ at }, i) => assert.ok(Math.abs(at - (Math.floor(i / 2) * 8 + (i % 2) * 2)) < (hurry ? 0.8 : 0.4), `picture ${i} at ${at}`));
    assert.equal(first.length, 20);
    paces.push(80 / ((stage.now() - began) / 1000));
    assert.ok(began - t0 < 1200);
    stage.done();
  }
  assert.ok(Math.abs(paces[0] - 11) < 0.4 && Math.abs(paces[1] - 22) < 1.2, `${paces}`);
});

test('a bug is hit exactly once, when that picture shows first, whatever the frames', async () => {
  for (const back of [false, true]) for (const hit of [0, 1, 2]) for (const fps of [60, 9, 2]) {
    const { stage, me } = scene(bird('legs', [{ as: 'attack', view: 'side', back, hit }]), { fps }), blows = [];
    const mite = { kind: 'trial', x: me.x - 80, y: me.y, s: me.s, ledge: null, dx: 0, die: () => blows.push(me.pose.variant), set hit(v) { blows.push('hit'); }, get alive() { return !blows.length; }, set alive(v) {} };
    stage.run(me, g => attackIn(playNow(me, 'attack'))(g, mite));
    await stage.play(10000, () => { if (me.pose.variant) assert.equal(me.face, -1); return !me.busy; });
    assert.equal(blows.length, 1, `picture ${hit}, ${fps} frames a second: ${blows}`);
    if (fps === 60) assert.equal(blows[0], me.design.plays[0].steps[hit][0]);
    // The stand-in for the other one in a duel goes on after a blow that missed: still only one.
    let tries = 0;
    const foe = { kind: 'trial', x: me.x + 80, y: me.y, s: me.s, ledge: null, get alive() { return true; }, set alive(v) { tries++; }, die() {} };
    stage.run(me, g => attackIn(playNow(me, 'attack'))(g, foe));
    await stage.play(10000, () => !me.busy);
    assert.equal(tries, 1, `picture ${hit}, ${fps} frames a second`);
    assert.deepEqual(stage.errors, []);
    stage.done();
  }
});

test('the bug comes to where the widest picture reaches it', async () => {
  const { stage, me } = scene(bird('legs', [{ as: 'attack', view: 'side', size: [22, 9] }]));
  let bug = null, at = null;
  stage.run(me, MOMENTS.attack(me, stage));
  await stage.play(20000, () => { bug ??= [...props].find(p => p.kind === 'pest'); if (me.pose.variant) at ??= Math.abs(bug.x - me.x) / me.s; return !me.busy; });
  assert.equal(at, 12);                                        // (eleven squares from its middle to the beak, and one)
  stage.done();
});

test('one that floats keeps its height on a trip, and its pictures only show in their view', async () => {
  const { stage, me } = scene(bird('floats', [{ as: 'fly', view: 'side', size: [8, 7], ms: [100, 100] }]));
  const names = me.design.plays[0].steps.map(([look]) => look);
  let inside = null;
  const trip = async g => { inside = me.pose.fly; for (const end = stage.now() + 500; stage.now() < end;) await new Promise(r => { stage.play(1).then(r); }); };
  await flying(me, () => trip()).catch(e => { throw e; });
  assert.equal(inside(stage.now(), 'front'), null);
  assert.ok(names.includes(inside(stage.now(), 'side')));
  assert.equal(me.pose.fly, null, 'gone after the trip');
  await assert.rejects(flying(me, async () => { throw new Error('cut'); }));
  assert.equal(me.pose.fly, null, 'and after one that was cut off');
  let fly = null;
  await flying(me, async () => { fly = me.pose.fly; me.design.plays = []; assert.equal(fly(stage.now(), 'side'), null, 'taken out on the way'); });
  assert.equal(await flying(me, async () => 'as ever'), 'as ever');
  stage.done();
});

test('its own way through the air shows the pictures, on the same way as without them', async () => {
  const lettersOf = me => new Set(me.rig.px.map(([, , tag]) => tag));
  for (const way of ['fly', 'waft']) {
    const plays = [{ as: 'fly', view: 'side', size: [8, 7], ms: [90, 90] }, { as: 'fly', view: 'front', size: [8, 7], ms: [90, 90] }], moves = { ...MADE_DEFAULTS.floats, travel: [way], idle: [] };
    const trips = [];
    for (const [k, own] of [[0, []], [1, [plays[0]]], [2, [plays[1]]]]) {
      const design = bird('floats', own, { moves }), { stage, me } = scene(design, { x: 60, fps: 50 }), path = [];
      let shown = 0, wrong = 0;
      stage.run(me, g => travelTo({ ledge: stage.ledge('w'), dx: 150 * stage.s, rest: 'stand' }, g, 'walk'));
      await stage.play(30000, () => {
        path.push([me.x, me.y, me.jump, me.view, me.face].join());       // (it bobs by the clock, which goes on from stage to stage)
        // (Its main drawing has none of the letters that tell the pictures apart: a is in both.)
        if (lettersOf(me).has('@b')) { shown++; if (!own.length || me.view !== own[0].view || !me.pose.fly) wrong++; }
        return !me.busy;
      });
      assert.deepEqual([me.pose.fly ?? null, me.pose.variant, stage.errors, wrong], [null, null, [], 0], `${way} ${k}`);
      await stage.play(400);
      assert.deepEqual(crooked(me), [], way);
      trips.push({ path, shown });
      // Cut off anywhere on the way nothing stays.
      if (k) for (let cut = 1; cut < path.length; cut += 9) {
        const { stage, me } = scene(design, { x: 60, fps: 50 });
        let frame = 0;
        stage.run(me, g => travelTo({ ledge: stage.ledge('w'), dx: 150 * stage.s, rest: 'stand' }, g, 'walk'));
        await stage.play(30000, () => ++frame === cut);
        startRun(me);
        await stage.play(20);
        assert.equal(me.pose.fly ?? null, null, `${way}, cut at frame ${cut}`);
        stage.done();
      }
      stage.done();
    }
    assert.ok(trips[1].shown > 10, `${way}: its pictures from the side show`);
    assert.deepEqual([trips[1].path, trips[2].path], [trips[0].path, trips[0].path], `${way}: the way stays as it is`);
  }
  // With reduced motion too, where everything is drawn for one and the same time.
  holdIdle(true);
  try {
    const { stage, me } = scene(bird('floats', [{ as: 'fly', view: 'side', size: [8, 7], ms: [90, 90] }], { moves: { ...MADE_DEFAULTS.floats, travel: ['fly'], idle: [] } }), { x: 60 }), seen = [];
    stage.run(me, g => travelTo({ ledge: stage.ledge('w'), dx: 150 * stage.s, rest: 'stand' }, g, 'walk'));
    await stage.play(30000, () => { if (me.pose.fly && me.view === 'side') { const second = lettersOf(me).has('@b'); if (seen.at(-1) !== second) seen.push(second); } return !me.busy; });
    assert.ok(seen.length > 4, `the pictures go on: ${seen}`);
    stage.done();
  } finally { holdIdle(false); }
  // Falling, too, goes by its own way.
  const { stage, me } = scene(bird('floats', [{ as: 'fly', view: 'side', size: [8, 7] }]), { x: 120 });
  let shown = 0;
  stage.wins.length = 0;
  stage.run(me, g => fallDown(g));
  await stage.play(20000, () => { if (me.pose.fly) shown++; return !me.busy; });
  assert.ok(shown > 5 && !me.pose.fly);
  stage.done();
});

test('nothing but the picture is drawn while it shows: no limbs, no tail, nothing that hangs or lies behind', async () => {
  const more = { arms: { style: 'block', row: 3, color: '#3F8F6B', hand: '#E08020' }, behind: [[-2, 1, ['cc']]], hanging: { parts: [{ at: [2, 4], art: ['m', 'm', 'm'] }] } };
  const painted = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [`${c},${r},@${ch}`]))).sort();
  for (const kind of Object.keys(KINDS)) for (const view of ['front', 'side']) for (const face of [1, -1]) {
    const design = bird(kind, [{ as: 'idle', view, size: [12, 9] }], { body: more }), { side } = design.body;
    Object.assign(side, { tail: { at: [0, 4], art: ['mm', 'mm'], angle: 100 }, behind: [[-2, 2, ['cc']]], left: { art: figure(8, 7, 'b') } });
    const { stage, me } = scene(design);
    me.target.face = me.face = face;
    let seen = 0;
    stage.run(me, async g => { await ability(me.design.moves.idle[0]).idle(g); });
    await stage.play(20000, () => {
      if (!me.pose.variant) return !me.busy;
      seen++;
      const { px, limbs, L0, top } = me.rig, { art } = (view === 'side' ? side : design.body).variants[me.pose.variant], mirrored = view === 'side' && me.face < 0;
      const at = px.map(([c, r, tag]) => `${mirrored ? 11 - (c - Math.min(...px.map(q => q[0]))) : c - L0},${r - top},${tag}`).sort();
      assert.deepEqual(at, painted(art), `${kind}, ${view}, facing ${face}`);
      return false;
    });
    assert.ok(seen > 10);
    stage.done();
  }
  // Any other look keeps what hangs, unless it says so.
  const design = bird('legs', [], { body: more }), pose = { ...scene(design).me.pose, bw: 8, bh: 7, leg: 1, view: 'front', face: 1 }, count = variant => buildCompanion(design, { ...pose, variant }, 0).px.filter(([, , tag]) => tag === '@m' || tag === '@c').length;
  design.body.variants = { same: { eyes: [] }, bare: { hanging: false } };
  assert.ok(count(null) >= 5);
  assert.deepEqual([count('same'), count('bare')], [count(null), 0]);
});

test('the room it asks for has in it what its skin adds to a picture, where that goes with the head', () => {
  const badge = { label: 'Badge', extra: { front: [[6, 0, ['aaaa']]] } }, design = bird('legs', [{ as: 'idle', view: 'front', size: [8, 8] }], { body: { head: { cols: [2, 4], top: 0 } }, skins: { badge } });
  for (const [look] of design.plays[0].steps) design.body.variants[look].head = { cols: [5, 7], top: 0 };
  const { stage, me } = scene(design), s = stage.s, [name] = me.design.moves.idle, at = { x1: me.x - 40 * s, y: me.y, room: 40 * s };
  // Its picture ends 4 squares beside its middle. The badge goes to 6 there, and 3 further with the head.
  for (const [skin, right] of [['original', 4], ['badge', 9]]) {
    me.look = lookFor(me.design, skin);
    for (const [more, room] of [[0, true], [-1, false]]) {
      me.anchor = { ledge: { geom: () => ({ ...at, x2: me.x + right * s + more }) }, dx: 40 * s, rest: 'stand' };
      assert.equal(idleFitsRoom(me, name), room, `${skin}, ${right} squares ${more}`);
    }
  }
  stage.done();
});

test('what a skin adds, a hat and sunglasses go with the picture\'s head, or stay where they are over its feet', () => {
  const duck = JSON.parse(readFileSync(new URL('../companions/duck/design.json', import.meta.url), 'utf8')), { body } = duck, { extra } = lookFor(duck, 'pirate');
  const HIGH = 2, WIDE = 4, first = 'my-duck00000001-0', wider = (row, n) => '.'.repeat(n / 2) + row + '.'.repeat(n / 2);
  // Its own drawing with its neck two rows longer, in a picture that is wider too.
  const longer = ({ art }, n) => [...art.slice(0, 7), art[6], art[6], ...art.slice(7)].map(row => wider(row, n));
  const at = (view, more, size, pose = {}) => {
    const rig = buildCompanion(duck, { ...makeCompanion(duck, 1).pose, view, face: 1, extra, outfit: { head: 'none', body: 'none' }, ...size, ...more, ...pose }, 0);
    // Where its feet are is 0, 0.
    return { adds: rig.px.filter(([, , tag]) => tag === '@P' || tag === '@S').map(([c, r, tag]) => [c, r, tag].join()).sort(), hat: rig.hatTop, glasses: rig.px.filter(([, , tag]) => /^#/.test(tag)).map(([c, r]) => [c, r].join()).sort() };
  };
  const up = (list, n) => list.map(q => { const [c, r, ...tag] = q.split(','); return [c, r - n, ...tag].join(); }).sort();
  for (const view of ['front', 'side']) for (const wide of [0, WIDE]) {
    const main = view === 'side' ? body.side : body, art = longer(main, wide), leg = body.legs.length, own = { bw: main.art[0].length, bh: main.art.length, leg }, size = { bw: art[0].length, bh: art.length, leg };
    const head = { cols: main.head.cols.map(c => c + wide / 2), top: 0 }, look = { art, arms: false, legs: [], hanging: false, ...(view === 'side' && { tail: false }) };
    for (const pose of [{}, { outfit: { head: 'tophat', body: 'none' } }, { glasses: true }]) {
      const before = at(view, {}, own, pose);
      assert.ok(before.adds.length > 10);
      for (const [more, rows] of [[{ head }, HIGH], [{}, 0]]) {
        main.variants = { ...main.variants, [first]: { ...look, ...more } };
        const now = at(view, { variant: first }, size, pose), say = `${view}, ${wide} wider, ${JSON.stringify(more)}, ${JSON.stringify(pose)}`;
        assert.deepEqual(now.adds, up(before.adds, rows), say);
        assert.deepEqual(now.glasses, up(before.glasses, rows), say);
        if (pose.outfit) assert.equal(now.hat, before.hat - rows, say);
      }
    }
  }
  assert.ok(at('front', {}, { bw: 12, bh: 13, leg: 1 }, { glasses: true }).glasses.length > 4, 'the glasses are seen');
  // One that stands: its legs are in the picture.
  const cat = bird('legs', [{ as: 'idle', view: 'front', size: [6, 12] }], { body: { head: { cols: [2, 5], top: 0 } } }), pose = { ...makeCompanion(cat, 1).pose, view: 'front', face: 1, outfit: { head: 'none', body: 'none' }, extra: { front: [[1, -1, ['z']], [7, 3, ['z']]] } };
  const dots = more => buildCompanion(cat, { ...pose, ...more }, 0).px.filter(([, , tag]) => tag === '@z');
  assert.deepEqual(dots({ variant: cat.plays[0].steps[0][0], bw: 6, bh: 12, leg: 0 }), dots({ bw: 8, bh: 7, leg: 1 }), 'in a narrower picture too');
});

test('an attack somebody drew fights up close, unless its own has several moves for a duel', () => {
  const far = { ...MADE_DEFAULTS.legs, attack: 'farshot', idle: [] };
  registerAbilities({ farshot: { attack: async () => {}, range: 'far' }, farshots: { attack: async () => {}, range: 'far', moves: [{ id: 'one', move: { attack: async () => {} } }] } });
  const { stage, me } = scene(bird('legs', [{ as: 'attack', notIn: ['red'] }], { moves: far })), other = stage.add(bird('legs', [], { moves: far }), 'w', 150);
  assert.deepEqual([rangeOf(me), rangeOf(other)], ['near', 'far']);
  me.look = lookFor(me.design, 'red');
  assert.equal(rangeOf(me), 'far', 'and its own again where that one rests');
  const several = stage.add(bird('legs', [{ as: 'attack' }], { moves: { ...far, attack: 'farshots' } }), 'w', 250);
  assert.equal(rangeOf(several), 'far', 'it keeps those');
  stage.done();
});

test('asked for its bed, it goes to bed', async () => {
  const { stage, me } = scene(bird('legs', [{ as: 'sleep', view: 'front' }], { moves: { ...MADE_DEFAULTS.legs, sleep: 'bed', idle: [] } }));
  const until = stage.now() + 6000, seen = new Set();
  stage.run(me, g => sleep(g, () => stage.now() > until, { minMs: 0, bed: true }));
  await stage.play(20000, () => { seen.add(me.pose.variant); if (me.bed) seen.add('bed'); return !me.busy; });
  assert.deepEqual([[...seen], stage.errors], [[null, 'bed'], []]);
  stage.done();
});

test('a wide picture keeps it away from the ends, and what it does now and then asks for its room', async () => {
  const design = bird('legs', [{ as: 'idle', view: 'side', size: [30, 14] }]), plain = bird('legs', []);
  const { stage, me } = scene(design, { x: 120 }), ledge = stage.ledge('w'), g = ledge.geom(), s = stage.s, [name] = me.design.moves.idle;
  const other = stage.add(plain, 'w', 60);
  assert.equal(reachOf(me), 15);
  assert.deepEqual([marginOn(me, g, s), marginOn(other, g, s)], [15 * s, 9 * s]);
  assert.equal(marginOn(me, { ...g, inside: true }, s), 16 * s);
  other.alpha = 0;
  for (let i = 0; i < 200; i++) for (const { spot } of findSpots(me, { only: 'edge' })) {
    const { x } = spotPoint(me, spot);
    assert.ok(x - 15 * s >= g.x1 && x + 15 * s <= g.x2, `it stands at ${x / s}`);
  }
  assert.equal(landsOn(me, { ...ledge, geom: () => ({ ...g, x2: g.x1 + 29 * s }) }), false);
  assert.deepEqual(roomOf(me.design.plays[0], me.design), { local: true, up: 14, left: 15, right: 15 });
  // On a surface that names no room it always fits, on one that does only with room for all of it.
  assert.equal(idleFitsRoom(me, name), true);
  const at = { x1: me.x - 15 * s, x2: me.x + 15 * s, y: me.y, room: 14 * s };
  me.anchor = { ledge: { geom: () => at }, dx: 15 * s, rest: 'stand' };
  assert.equal(idleFitsRoom(me, name), true);
  for (const less of [{ room: 14 * s - 1 }, { x1: at.x1 + 1 }, { x2: at.x2 - 1 }]) {
    me.anchor.ledge.geom = () => ({ ...at, ...less });
    assert.equal(idleFitsRoom(me, name), false, JSON.stringify(less));
  }
  assert.ok(!fits(me, { geom: () => ({ ...at, room: 13 * s }) }), 'nor does it go where its tallest picture has no room');
  // From the front its two sides count for themselves; one that floats has its height under it.
  const front = bird('floats', [{ as: 'idle', view: 'front', size: [12, 10] }], { body: { bob: [1, 2000] } });
  front.body.variants[front.plays[0].steps[0][0]].art = figure(12, 10).map(row => `...${row.slice(3)}`);
  for (const [look] of front.plays[0].steps.slice(1)) front.body.variants[look].art = figure(12, 10).map(row => `...${row.slice(3)}`);
  assert.deepEqual(roomOf(front.plays[0], front), { local: true, up: 14, left: 3, right: 6 });
  stage.done();
});

test('it rests in the skins it is told to, by their key and by the one a skin was made of', () => {
  const skins = { red2: { label: 'Red', colors: { a: '#C03020' } }, 'my-000000000001': { label: 'Mine', from: 'red2', colors: {} }, blue2: { label: 'Blue', colors: { a: '#2030C0' } },
    bare: { label: 'Its own drawings', body: { variants: {} } } };
  const design = bird('legs', [{ as: 'walk', notIn: ['red2'] }, { as: 'idle', notIn: ['red2'] }], { skins });
  const { stage, me } = scene(design), [name] = me.design.moves.idle;
  const now = skin => { me.look = lookFor(me.design, skin); return [!!playNow(me, 'walk'), !!playOf(me, name), idleFitsRoom(me, name)]; };
  assert.deepEqual(now('original'), [true, true, true]);
  assert.deepEqual(now('red2'), [false, false, false]);
  assert.deepEqual(now('my-000000000001'), [false, false, false]);
  assert.deepEqual(now('blue2'), [true, true, true]);
  assert.deepEqual(now('bare'), [false, false, false], 'a skin without its pictures');
  assert.equal(playNow(me, 'sleep'), null);
  stage.done();
});

test('one from an opened file is left out in every moment while Less flashing is on, and one of their own plays, on the same companion', async t => {
  t.after(() => { setLessFlashing(false); setOpened(null); });
  const [OPENED, OWN] = [0, 1], every = PLAY_MOMENTS.flatMap(as => [{ as }, { as }]), design = bird('legs', every), { stage, me } = scene(design);
  const ids = as => me.design.plays.filter(play => play.as === as).map(({ id }) => id), namesOf = as => ids(as).map(id => `${design.id}.${id}`);
  const plays = as => (isSwitched(as) ? namesOf(as).filter(name => playOf(me, name)).map(name => name.split('.')[1]) : [playNow(me, as)?.id]);
  setOpened(JSON.stringify(PLAY_MOMENTS.map(as => ids(as)[OPENED])));
  for (const as of PLAY_MOMENTS) assert.deepEqual(plays(as), isSwitched(as) ? ids(as) : [ids(as)[OPENED]], `${as}, off`);
  setLessFlashing(true);
  for (const as of PLAY_MOMENTS) assert.deepEqual(plays(as), [ids(as)[OWN]], `${as}, on`);
  setOpened(JSON.stringify(me.design.plays.map(({ id }) => `${design.id}.${id}`)));
  for (const as of PLAY_MOMENTS) assert.deepEqual(plays(as).filter(Boolean), [], `${as}, on: those that were in the file of a companion`);
  setLessFlashing(false);
  for (const as of PLAY_MOMENTS) assert.deepEqual(plays(as), isSwitched(as) ? ids(as) : [ids(as)[OPENED]], `${as}, off again`);
  stage.done();
});

test('Less flashing: a companion walks, sleeps and fights a bug by itself in the place of an animation from a file, also when it is switched on while that plays', async t => {
  t.after(() => { setLessFlashing(false); setOpened(null); });
  for (const as of ['walk', 'sleep', 'attack']) for (const halfway of [false, true]) {
    const design = bird('legs', [{ as }]), { stage, me } = scene(design), its = design.plays[0].id;
    setOpened(JSON.stringify([its]));
    setLessFlashing(!halfway);
    let at = 0, after = 0;
    stage.run(me, MOMENTS[as](me, stage));
    await stage.play(30000, () => {
      if (me.pose.variant?.startsWith(its)) { at++; if (halfway && at === 5) setLessFlashing(true); else if (at > 5 || !halfway) after++; }
      return !me.busy;
    });
    assert.ok(!me.busy, `${as} comes to its end`);
    assert.deepEqual([at > 0, after <= 1, stage.errors], [halfway, true, []], `${as}, ${halfway ? 'switched on while it plays' : 'on from the beginning'}`);
    stage.done();
  }
});

test('as moves of the companion: names, label and switch, and nothing done when it isn\'t there', async () => {
  const design = bird('legs', [{ as: 'idle', label: 'Wing dance' }, { as: 'walk' }, { as: 'idle' }, { as: 'dance', view: 'side', label: 'Sway' }, { as: 'dance' }], { moves: { idle: ['peekaboo'] } }), before = JSON.stringify(design);
  const whole = withPlays(design), names = design.plays.filter(p => p.as === 'idle').map(p => `${design.id}.${p.id}`);
  assert.deepEqual(whole.moves.idle, ['peekaboo', ...names]);
  // The dances have a list of their own, and there is none when it has none.
  const dances = design.plays.filter(p => p.as === 'dance').map(p => `${design.id}.${p.id}`);
  assert.deepEqual(whole.moves.dance, dances);
  assert.ok(!('dance' in withPlays(bird('legs', [{ as: 'idle' }])).moves));
  assert.deepEqual(withPlays(bird('legs', [{ as: 'dance' }], { moves: { idle: ['peekaboo'] } })).moves.idle, ['peekaboo']);
  assert.equal(JSON.stringify(design), before, 'the design it was given stays as it is');
  assert.deepEqual(withPlays(whole).moves, whole.moves);
  const none = bird('legs', []);
  assert.equal(withPlays(none), none);
  assert.deepEqual(abilityNames(whole), ['peekaboo'], 'no file is looked for');
  assert.deepEqual([ability(names[0]).label, ability(dances[0]).label], ['Wing dance', 'Sway']);
  const { stage, me } = scene(design);
  assert.ok(can(me, names[0]) && can(me, dances[0]) && !can(me, design.plays[1].id));
  assert.deepEqual(actionsFor(me.design).slice(-4).map(it => [it.id, it.group, it.label, it.own]), [[names[0], 'idle', 'Wing dance', true], [names[1], 'idle', 'Play 2', true], [dances[0], 'dance', 'Sway', true], [dances[1], 'dance', 'Play 4', true]]);
  assert.deepEqual([...names, ...dances].map(name => playOf(me, name)?.id), [0, 2, 3, 4].map(i => design.plays[i].id));
  // Called as something for now and then, a dance does nothing, and doesn't turn for it either.
  const seen = [];
  stage.run(me, async g => { await ability(dances[0]).idle(g); seen.push('over'); });
  await stage.play(1000, () => { if (me.pose.variant || me.view !== 'front') seen.push([me.pose.variant, me.view]); return false; });
  assert.deepEqual([seen, me.busy], [['over'], false]);
  me.anchor.rest = 'sit'; me.pose.sit = true;
  me.design.plays = me.design.plays.filter(p => p.as !== 'idle');
  let steps = 0;
  stage.run(me, async g => { me.anchor.rest = 'sit'; me.pose.sit = true; await ability(names[0]).idle(g); steps = [me.anchor.rest, me.pose.sit, me.pose.variant]; });
  await stage.play(20);
  assert.deepEqual(steps, ['sit', true, null]);
  stage.done();
});

test('without plays, or with one that rests, it does everything as before, with the same chance', async () => {
  const trace = async (design, as) => {
    const { stage, me } = scene(design, { fps: 50 }), { random } = Math, out = [];   // (whole ms a frame: no rounding between two stages)
    let asked = 0;
    Math.random = () => { asked++; return random(); };
    stage.run(me, MOMENTS[as](me, stage));
    await stage.play(30000, () => { out.push([me.x, me.y, me.view, me.face, ...Object.values(sizeOf(me)), me.pose.variant, me.pose.legs, me.pose.eyes, me.pose.breath, me.pose.hold, me.jump, asked].join()); return !me.busy; });
    Math.random = random;
    stage.done();
    return out;
  };
  for (const kind of ['legs', 'floats']) for (const as of kind === 'legs' ? ['walk', 'sleep', 'attack'] : ['sleep', 'attack']) {
    const moves = { ...MADE_DEFAULTS[kind], idle: ['peekaboo'] }, size = [8, 7];
    const plain = bird(kind, [], { moves }), resting = bird(kind, [{ as, size, notIn: ['original'] }], { moves }), others = bird(kind, [{ as: as === 'sleep' ? 'attack' : 'sleep', size }], { moves });
    others.id = resting.id = plain.id;
    const before = await trace(plain, as);
    assert.ok(before.length > 20);
    assert.deepEqual(await trace(resting, as), before, `${as}, ${kind}: one that rests`);
    assert.deepEqual(await trace(others, as), before, `${as}, ${kind}: one for something else`);
  }
});

test('in a duel an attack of pictures takes one hit at most', async () => {
  let hits = 0, attacks = 0, pictures = 0;
  for (const seed of ['a', 'b', 'c', 'd']) {
    const { stage, me } = scene(bird('legs', [{ as: 'attack', view: 'side', hit: 1 }]), { seed, x: 90 });
    const foe = stage.add(bird('legs', []), 'w', 120), left = new Map();
    let over = false;
    stage.run(me, async g => { me.idle = foe.idle = false; const gB = startRun(foe); await duel(g, gB, { hits: [9, 9] }).finally(() => { over = true; }); });
    await stage.play(60000, () => {
      const D = duelOn(), S = D?.f.get(me).attack;
      if (S) {
        const { hp } = D.f.get(foe);
        if (!left.has(S)) left.set(S, hp);
        assert.ok(left.get(S) - hp <= S.power, 'one hit for one attack');       // (its own is worth more than a plain blow)
        if (S.connected && !S.told) { S.told = true; hits++; }
        if (me.pose.variant && !S.shown) { S.shown = true; pictures++; }
      }
      return over;
    });
    attacks += left.size;
    assert.deepEqual(stage.errors, []);
    assert.equal(me.pose.variant, null);
    stage.done();
  }
  assert.ok(attacks > 5 && hits > 2 && pictures >= 4, `${hits} hits in ${attacks} attacks, ${pictures} of them in pictures`);
});

function modeScene(t, mode, design) {
  const { stage, me } = scene(design, { fps: 25 });
  setMode(mode, [me]);
  t.after(() => { setMode(null); stage.done(); assert.deepEqual(stage.errors, []); });
  return { stage, me };
}

for (const mode of ['ambient', 'relaxed', 'lively']) test(`drawn idle sizes in ${mode}`, async t => {
  const { stage, me } = modeScene(t, mode, bird('legs', [
    { as: 'idle', size: [8, 8] },
    { as: 'idle', size: [30, 8] },
    { as: 'idle', size: [8, 8], ms: [3000, 3500, 3500], back: true },
    { as: 'fight', size: [8, 8] },
  ]));
  for (const [i, id] of me.design.moves.idle.entries()) {
    const size = i ? 'medium' : 'small', blocked = i > 0 && mode === 'ambient';
    assert.equal(actionSize(me, { id }), size);
    assert.equal(refusal(me, id), blocked ? 'mode' : null);
    const seen = new Set();
    stage.run(me, g => during(g, id, ability(id).idle));
    await stage.play(30000, () => { if (me.pose.variant) seen.add(me.pose.variant); return !me.busy; });
    assert.ok(!me.busy);
    assert.deepEqual([...seen], blocked ? [] : me.design.plays[i].steps.map(([look]) => look));
  }
  assert.equal(actionSize(me, { id: me.design.moves.fight[0] }), 'big');
  assert.equal(actionSize(me, { id: 'basketball.throw' }), 'medium');
});

test('a skin can extend the same picture past the small limit', t => {
  const badge = { label: 'Badge', extra: { front: [[6, 0, ['aaaaaaaaaaaa']]] } };
  const design = bird('legs', [{ as: 'idle', size: [8, 8] }], { body: { head: { cols: [2, 4], top: 0 } }, skins: { badge } });
  for (const [look] of design.plays[0].steps) design.body.variants[look].head = { cols: [5, 7], top: 0 };
  const { me } = modeScene(t, 'ambient', design);
  const [id] = me.design.moves.idle;
  assert.equal(admit(me, id)?.size, 'small');
  me.look = lookFor(me.design, 'badge');
  assert.equal(actionSize(me, { id }), 'medium');
  assert.equal(refusal(me, id), 'mode');
  me.look = lookFor(me.design);
  assert.equal(admit(me, id)?.size, 'small');
});

test('drawn travel checks the pictures and the length of the trip', async t => {
  const { stage, me } = modeScene(t, 'ambient', bird('legs', [
    { as: 'travel', size: [8, 8] }, { as: 'travel', size: [30, 8] },
  ], { moves: { walk: 'none', travel: [], idle: [] } }));
  const [close, wide] = me.design.moves.travel, from = me.anchor;
  const near = { ...from, dx: from.dx + 80 }, far = { ...from, dx: from.dx + 150 };
  const plan = (mode, how, spot, roll) => {
    const row = MODES[mode], check = { me, how, row, limit: row.largest, life: true, far: roll };
    return trips.plan(check, spot, from) ? [check.choice.size, check.choice.near] : null;
  };
  assert.deepEqual(plan('ambient', close, near), ['small', true]);
  assert.equal(plan('ambient', wide, near), null);
  assert.equal(plan('ambient', close, far), null);
  assert.equal(plan('relaxed', wide, far, false), null);
  assert.deepEqual(plan('relaxed', wide, far, true), ['medium', false]);
  let answer;
  stage.run(me, async g => { answer = await travelTo(near, g, close, false, 'life'); });
  const seen = new Set();
  await stage.play(5000, () => { if (me.pose.variant) seen.add(me.pose.variant); return !me.busy; });
  assert.equal(answer, 'there');
  assert.deepEqual([...seen], me.design.plays[0].steps.map(([look]) => look));
  assert.equal(me.anchor.dx, near.dx);
});

test('thinking is a small habit in Ambient', async t => {
  const { stage, me } = modeScene(t, 'ambient', bird('legs', []));
  assert.equal(admit(me, 'think')?.size, 'small');
  stage.run(me, g => during(g, 'think', think));
  assert.ok(await stage.play(500, () => me.think));
  assert.ok(await stage.play(3000, () => !me.busy));
  assert.equal(me.think, false);
  assert.equal(actionSize(me, { id: 'jetpackOld' }), 'medium');
  assert.equal(actionSize(me, { id: 'game' }), 'big');
});

test('without a mode the drawn idle plays the same pictures without sizing or drawing lots', async t => {
  const { stage, me } = modeScene(t, null, bird('legs', [{ as: 'idle', back: true, size: [30, 8], times: 1 }]));
  const [id] = me.design.moves.idle, seen = [];
  t.mock.method(playsFor(me.design), 'roundMs', () => assert.fail('asked for the size without a mode'));
  stage.run(me, async g => {
    const random = Math.random;
    Math.random = () => assert.fail('unexpected draw');
    try { await during(g, id, ability(id).idle); }
    finally { Math.random = random; }
  });
  assert.ok(await stage.play(3000, () => {
    if (me.pose.variant && seen.at(-1) !== me.pose.variant) seen.push(me.pose.variant);
    return !me.busy;
  }));
  assert.deepEqual(seen, [0, 1, 2, 1].map(i => me.design.plays[0].steps[i][0]));
});
