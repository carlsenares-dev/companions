// Whoever sits in a snowball of the person's, stuck in it or rolling along, and everybody else: nobody throws at them, sends them aside or takes them along until they are out of it and stand there again, somebody who was asked to play
// with them waits for that, those who come out of one ball together don't stay over each other, and no snow comes or goes with it. In the real runtime with the real snow, a mouse that throws the ball, and companions that throw theirs.
//   node --test tools/weather-in-the-ball.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { block } from './lib/plain-blocks.mjs';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { wait } from '../engine/core.js';
import { hooks } from '../engine/hooks.js';
import { seenBox } from '../engine/companion.js';
import { clockNow } from '../engine/clock.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const { ball: own, throws, teases, hits, lumps, building } = SNOW_WEATHER, HAD = { throws: { ...throws }, teases: { ...teases }, hits: { ...hits }, lumps: { ...lumps } }, S = 4, TOP = 520, SECOND = 1000, MINUTE = 60 * SECOND;
const PLAYED = { played: true, reason: null };
building.late = 0;
// (So large, whatever size any of ours has.)
const LARGE = block('large', 14, 14), SMALL = block('small', 9, 8), SQUARE = block('square', 14, 13, { legs: 0 }), WIDE = block('wide', 18, 9), LOW = block('low', 8, 7), FLAT = block('flat', 9, 6);
let desk = null;
const closes = async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(async () => { await closes(); Object.assign(throws, HAD.throws); Object.assign(teases, HAD.teases); Object.assign(hits, HAD.hits); Object.assign(lumps, HAD.lumps); });
const me = id => desk.me(id), ball = () => desk.ball(), inBall = id => hooks.weather.inBall(me(id));

// These stand there, { id: [on, x] }, in enough snow, and nobody is at the computer but for the mouse that has a ball now and then: no ball is for the person.
async function page(who, { windows = [[80, 1000, TOP]], lies = 4, ...more } = {}) {
  await closes();
  teases.most = 0;                                         // (nobody throws one at the pointer)
  desk = await snowballDesk(Object.keys(who), { every: 32, windows, lies, options: { activity: 'background', gatherings: 'normal' }, ...more, host: { idle: () => Infinity, ...more.host } });
  await stand(who);
  desk.mouse.out(); await desk.play(200);
}
async function stand(who) { for (const [id, [on, x]] of Object.entries(who)) desk.world.place(id, on, x); await desk.play(50); }
// A ball of the person's in the hand, rubbed together there, high up and so large.
async function takesOne(x) { await desk.another(x); await desk.mouse.moves([{ x: desk.mouse.at.x, y: 180, ms: 160 }]); await desk.play(160); }
// Lets it go right over somebody, or throws it at them, so fast (units a second), from their left.
async function drops(id, r = 7) {
  const { x, bbox } = me(id), y = Math.max(20, bbox.t - r * S - 40);
  await desk.mouse.moves([{ x, y: Math.min(180, y), ms: 300 }, { x, y, ms: 200 }]); await desk.play(160);
  ball().r = r; desk.mouse.up();
}
async function rolls(id, r = 7, speed = 200) {
  const { x, bbox } = me(id), y = Math.min((bbox.t + bbox.b) / 2, TOP - r * S - 40), x0 = x - 160;
  await desk.mouse.moves([{ x: x0, y: 180, ms: 300 }, { x: x0, y, ms: 200 }]); await desk.play(160);
  ball().r = r;
  await desk.mouse.moves([{ x: x0 + speed * own.throws.over / SECOND * S, y, ms: own.throws.over }]); desk.mouse.up();
}
// Until it has touched somebody: what became of it.
async function touches() { await desk.until(() => !ball() || ball().shell || ball().riders.length, 4 * SECOND); return ball() ? (ball().state === 'stuck' ? 'stuck' : 'rolls') : null; }
const HOW = { stuck: drops, rolls };
async function isIn(id, how, more) { await takesOne(me(id).x + (me(id).x < 500 ? 300 : -300)); await HOW[how](id, ...more ?? []); assert.equal(await touches(), how); assert.equal(inBall(id), true); desk.mouse.out(); }


// ---------- nobody else has anything to do with them ----------
test('a middle one that a companion throws catches nobody, and doesn\'t count for whose turn it is: the person\'s next one catches it, the one after that bowls it over', async () => {
  Object.assign(throws, { again: [300, 300], turns: 0, free: 500, more: [0, 0], looksFor: 100, same: 0, middle: 1, back: 0 });
  await page({ [LARGE]: ['w0:top', 340], [SMALL]: ['w1:top', 760] }, { windows: [[80, 560, 460, 760], [640, 1040, 320, 640]] });
  const it = me(SMALL), seen = () => hooks.weather.throws(), got = [];
  // (Asked in every frame, as anybody who rests is.)
  async function another() {
    const { hits: before } = seen();
    let r = 0, caught = false, over = 0;
    await desk.until(() => {
      const script = me(LARGE).idle && hooks.weather.notice(me(LARGE));
      if (script) desk.runtime.commands.run(me(LARGE), async g => { await script(g); });
      for (const o of desk.left()) r = Math.max(r, o.r ?? 0);
      return seen().hits > before;
    }, MINUTE);
    assert.ok(r * S / it.s >= hits.middle && r * S / it.s < hits.large, `a middle one: ${r} units`);
    for (let k = 0; k < 50; k++) { await desk.play(32); caught ||= inBall(SMALL) || !!ball(); over = Math.max(over, Math.abs(it.rot)); }
    assert.ok(over > 1.2, `it is bowled over: ${over}`);
    return caught ? 'caught' : 'theirs';
  }
  const mine = async () => { await takesOne(150); await drops(SMALL); const how = await touches(); desk.mouse.out(); return how ?? 'bowled over'; };      // (no pointer in anybody's way afterwards)
  const rests = async () => { await desk.until(() => !ball() && it.idle && me(LARGE).idle, MINUTE); await desk.lie(); await desk.play(hits.again + SECOND); };
  for (const one of [another, mine, another, another, mine, another, mine]) { got.push(await one()); await rests(); }
  assert.deepEqual(got, ['theirs', 'stuck', 'theirs', 'theirs', 'bowled over', 'theirs', 'stuck']);
});

for (const how of ['stuck', 'rolls']) test(`whoever is in a ball (${how}) is let alone until they stand there again: nobody throws at them, sends them aside or takes them along`, async () => {
  // (Else for so long after it nobody is hit again; here only for that.)
  Object.assign(throws, { again: [0, 0], turns: 0, free: 0, more: [0, 0], looksFor: 0, same: 0, back: 0 }); hits.again = 0;
  await page({ [SMALL]: ['w0:top', 500], [LARGE]: ['w1:top', 900] }, { windows: [[80, 760, TOP], [820, 1500, 400]] });
  const it = me(SMALL), other = me(LARGE), throwsNow = () => !!hooks.weather.notice(other);
  await desk.until(throwsNow, SECOND);                     // (it can be thrown at)
  await isIn(SMALL, how);
  const { gen } = it;
  let out = 0, frames = 0;
  while (inBall(SMALL)) {
    hooks.makeRoom([{ x: it.x + 1, y: it.y }], 60 * S);
    const asked = [throwsNow(), hooks.joins(it, other), hooks.playWith(other, [it], async () => {}), hooks.takeAlong(other, [it], async () => {}), it.idle, it.aside, it.gen === gen];
    assert.deepEqual(asked, [false, false, false, false, false, false, true], `after ${frames} frames`);
    if (!ball()) out++;                                    // (out of it, but not on its feet or still shaking itself)
    frames++; await desk.world.frame(16);
  }
  assert.ok(out > 15 && frames > out + 40, `${out} of ${frames} frames after the ball was gone`);
  await desk.until(() => it.idle, 5 * SECOND); await stand({ [SMALL]: ['w0:top', 500] });
  await desk.until(throwsNow, SECOND);
  assert.deepEqual([hooks.joins(it, other), leftOn(it)], [true, []]);
});

// ---------- somebody chose them ----------
const asks = (id, options) => { const it = { answer: null }; desk.runtime.showMe.play(id, 'weather', options).then(answer => { it.answer = answer; }, error => { it.answer = error; }); return it; };
for (const what of ['fight', 'snowman']) for (const how of ['stuck', 'rolls']) test(`a ${what} that somebody chose waits for the friend who is in a ball (${how}), and then it is that`, async () => {
  await page({ [SMALL]: ['w0:top', 500], [LARGE]: ['w0:top', 1100] }, { windows: [[80, 1500, TOP]] });
  await isIn(SMALL, how);
  const it = me(SMALL), { gen } = it, show = asks(LARGE, { with: SMALL, what });
  let frames = 0;
  while (inBall(SMALL)) { assert.deepEqual([it.gen, show.answer], [gen, null], `after ${frames} frames`); frames++; await desk.world.frame(16); }
  assert.ok(frames > 60, `${frames} frames`);
  const from = desk.world.now;
  if (what === 'fight') await desk.until(() => hooks.weather.thrower(), 20 * SECOND); else await desk.until(() => hooks.weather.snowmen().men.length, 20 * SECOND);
  // (It doesn't throw one back first, nor anything else of its own.)
  assert.ok(desk.world.now - from < 10 * SECOND, `${desk.world.now - from} ms later`);
  await desk.until(() => show.answer, 2 * MINUTE);
  assert.deepEqual(show.answer, PLAYED);
  await desk.until(() => it.idle && me(LARGE).idle, MINUTE);
  assert.deepEqual([leftOn(it), leftOn(me(LARGE))], [[], []]);
});

test('it waits no longer than for anybody else: then the friend is called out of the ball', async () => {
  await page({ [SMALL]: ['w0:top', 500], [LARGE]: ['w0:top', 1100] }, { windows: [[80, 1500, TOP]] });
  await isIn(SMALL, 'rolls');
  const it = me(SMALL), { gen } = it, show = asks(LARGE, { with: SMALL, what: 'snowman' }), from = desk.world.now;
  // (Held there on its way, so that it goes on for as long as such a ride can.)
  while (it.gen === gen) { if (ball()) Object.assign(ball(), { x: 700, vx: 200 }); assert.ok(desk.world.now - from < 7 * SECOND, 'it waits on'); await desk.world.frame(16); }
  assert.ok(desk.world.now - from > 5.9 * SECOND, `${desk.world.now - from} ms`);
  await desk.until(() => show.answer, 2 * MINUTE);
  assert.deepEqual([show.answer, it.rot, leftOn(it)], [PLAYED, 0, []]);
});

test('the one it is asked of comes out of the ball at once', async () => {
  await page({ [SMALL]: ['w0:top', 500], [LARGE]: ['w0:top', 1100] }, { windows: [[80, 1500, TOP]] });
  await isIn(SMALL, 'stuck');
  const show = asks(SMALL, { with: LARGE, what: 'snowman' });
  await desk.play(100);
  assert.equal(inBall(SMALL), false);
  await desk.until(() => show.answer, 2 * MINUTE);
  assert.deepEqual(show.answer, PLAYED);
});

test('a friend that is picked up out of the ball meanwhile stays in that hand, and nothing comes of it', async () => {
  await page({ [SMALL]: ['w0:top', 500], [LARGE]: ['w0:top', 1100] }, { windows: [[80, 1500, TOP]] });
  await isIn(SMALL, 'stuck');
  const show = asks(LARGE, { with: SMALL, what: 'fight' });
  await desk.play(300);
  const { l, r, t, b } = me(SMALL).bbox, at = { x: (l + r) / 2, y: (t + b) / 2 };
  desk.mouse.press(at); await desk.mouse.moves([{ x: at.x, y: at.y - 80, ms: 200 }]);
  const { gen } = me(SMALL);
  assert.deepEqual([me(SMALL).held, inBall(SMALL)], [true, false]);
  await desk.until(() => { assert.deepEqual([me(SMALL).held, me(SMALL).gen], [true, gen]); return show.answer; }, 20 * SECOND);
  assert.deepEqual(show.answer, { played: false, reason: 'partner' });
  desk.mouse.up(); await desk.until(() => me(SMALL).idle && me(LARGE).idle, 20 * SECOND);
  assert.deepEqual([leftOn(me(SMALL)), leftOn(me(LARGE))], [[], []]);
});

// ---------- afterwards ----------
test('those who come out of one ball together don\'t stay over each other', async () => {
  const who = [SMALL, LOW, FLAT];
  await page({ [SMALL]: ['w0:top', 400], [LOW]: ['w0:top', 470], [FLAT]: ['w0:top', 540] }, { windows: [[80, 1500, TOP]], alive: true });
  await takesOne(1000);
  // (They live as they do anywhere, and may be on their way by now: here they stay until the ball comes.)
  for (const id of who) desk.runtime.commands.run(me(id), async g => { for (;;) await wait(SECOND, g); });
  await stand({ [SMALL]: ['w0:top', 400], [LOW]: ['w0:top', 470], [FLAT]: ['w0:top', 540] });
  await rolls(SMALL, 14, 260);
  let most = 0;
  await desk.until(() => { most = Math.max(most, ball()?.riders.length ?? 0); return most && !ball(); }, 20 * SECOND);
  assert.equal(most, 3, `${most} of them are in it`);
  const over = () => who.flatMap((a, i) => who.slice(i + 1).map(b => [me(a), me(b)])).filter(([a, b]) => {
    const [p, q] = [a, b].map(one => { const box = seenBox(one.rig.px, one.look, clockNow()); return { l: one.x + box.c0 * one.s, r: one.x + (box.c1 + 1) * one.s, t: one.y + box.r0 * one.s, b: one.y + (box.r1 + 1) * one.s }; });
    const wide = Math.min(p.r, q.r) - Math.max(p.l, q.l), tall = Math.min(p.b, q.b) - Math.max(p.t, q.t);
    return wide > 0.4 * Math.min(p.r - p.l, q.r - q.l) && tall > 0.4 * Math.min(p.b - p.t, q.b - q.t);
  });
  await desk.until(() => who.every(id => !inBall(id)), 10 * SECOND);
  let first = over().length, since = desk.world.now, longest = 0;
  for (const end = desk.world.now + 30 * SECOND; desk.world.now < end; await desk.play(200)) { if (!over().length) since = desk.world.now; longest = Math.max(longest, desk.world.now - since); }
  assert.ok(first > 0, 'they land over each other');
  assert.ok(longest < 12 * SECOND, `over each other for ${longest} ms`);
});

// ---------- the snow ----------
const lying = ({ h, trod }) => h.reduce((a, b) => a + b, 0) + trod.reduce((a, b) => a + b, 0), took = shell => shell.took.reduce((a, b) => a + b, 0);
for (const lies of ['as full as an edge can be', 'as it fell']) test(`while no snow falls there is just as much through a catch, the time in it and the break: ${lies}`, async () => {
  for (const [id, r, paused = 0] of [[SMALL, 6.2], [LARGE, 7], [SQUARE, 7], [WIDE, 6.2], [WIDE, 6.2, 5 * MINUTE]]) for (const leaves of [0, HAD.lumps.leaves]) {
    const full = lies !== 'as it fell';
    await page({ [id]: ['w0:top', 500] }, full ? { lies: 4 } : { lies: null, snow: false });
    if (!full) { desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - 4 * MINUTE, bottom: true }); await desk.until(() => hooks.weather?.depthAt); }
    await desk.world.play(6 * MINUTE, 200);
    assert.equal(hooks.weather.snows(), false);
    lumps.leaves = leaves;                                 // (none of the ball's own snow, which the person rubbed together before; and as it is)
    await takesOne(200); await drops(id, r);
    assert.equal(await touches(), 'stuck');
    const { shell, on: { heap } } = ball(), was = lying(heap) + took(shell), its = own.holds * r * r * leaves;
    // (Paused for so long the snow beside it settles into the groove it made.)
    if (paused) { await desk.until(() => ball().shell.part === 1, SECOND); desk.runtime.pause(); desk.world.pass(paused); desk.runtime.resume(); }
    while (ball()) { assert.ok(Math.abs(lying(heap) + took(shell) - was) < 0.001, `${id}: ${lying(heap) + took(shell) - was} more, in the ball`); await desk.world.frame(16); }
    await desk.until(() => me(id).idle, 20 * SECOND); await desk.play(SECOND);
    const more = lying(heap) - was;
    assert.ok(more > -0.001 && more < its + 0.001, `${id}: ${more} more afterwards, and ${its} in the ball itself`);
  }
});

test('rolling along with somebody it takes and leaves no more than that either', async () => {
  for (const leaves of [0, HAD.lumps.leaves]) {
    await page({ [SMALL]: ['w0:top', 400] }, { windows: [[80, 1500, TOP]] });
    await desk.world.play(6 * MINUTE, 200);
    lumps.leaves = leaves;
    await takesOne(1200); await rolls(SMALL);
    assert.equal(await touches(), 'rolls');
    const { shell } = ball(), { heap } = shell, was = lying(heap) + took(shell), r = ball().r;
    // (It takes the snow in its way, as any ball does: that is in it then.)
    let its = r * r;
    while (ball()) { its = ball().r ** 2 - shell.added; assert.ok(Math.abs(lying(heap) + took(shell) + (its - r * r) / own.gains - was) < 0.001, `${lying(heap) + took(shell) + (its - r * r) / own.gains - was} more`); await desk.world.frame(16); }
    // (Afterwards it may take some for a ball of its own.)
    await desk.until(() => !inBall(SMALL), 20 * SECOND);
    const more = lying(heap) + (its - r * r) / own.gains - was;
    assert.ok(its > r * r && more > -0.001 && more < own.holds * its * leaves + 0.001, `${more} more afterwards, and ${own.holds * its * leaves} in the ball itself`);
  }
});

// ---------- a snowman in its way ----------
test('one with somebody in it that comes to a snowman does what a large one does, however large it is: the snowman comes apart, and it goes on with them', async () => {
  await page({ [LARGE]: ['w0:top', 900], [SMALL]: ['w0:top', 1100] }, { windows: [[80, 1500, TOP]] });
  const show = asks(LARGE, { with: SMALL, what: 'snowman' });
  await desk.until(() => show.answer, 2 * MINUTE);
  assert.deepEqual(show.answer, PLAYED);
  await desk.until(() => me(LARGE).idle && me(SMALL).idle, MINUTE); await desk.lie();
  const { men } = hooks.weather.snowmen(), [man] = men;
  await stand({ [SMALL]: ['w0:top', man.x - 200], [LARGE]: ['w0:top', 1400] });
  await takesOne(200); await rolls(SMALL, 7, 300);
  assert.equal(await touches(), 'rolls');
  let was = null;
  await desk.until(() => { if (hooks.weather.snowmen().men.length) was = { r: ball()?.r, vx: ball()?.vx, there: !!ball() }; return !hooks.weather.snowmen().men.length || !ball(); }, 6 * SECOND);
  assert.deepEqual([was.there, hooks.weather.snowmen().men.length, !!ball(), inBall(SMALL)], [true, 0, true, true], 'it goes on');
  assert.ok(was.r * S / man.u < hits.large, `${was.r * S / man.u} of its pixels is no large one`);
  assert.ok(ball().vx > 0.4 * was.vx && ball().vx < was.vx, `from ${was.vx} to ${ball().vx}`);
  assert.ok(ball().riders.length === 1 && hooks.weather.snowmen().air.length > 1);
  await desk.until(() => !inBall(SMALL) && !hooks.weather.snowmen().air.length, 30 * SECOND);
  desk.choose({ balls: false });                           // (it may have one for the person by now)
  await desk.until(() => me(SMALL).idle, 5 * SECOND);
  assert.deepEqual(leftOn(me(SMALL)), []);
});
