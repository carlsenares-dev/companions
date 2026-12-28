// Companions keep a snowman company (engine/weather/company.js, moments.js, nextto.js): when, whom and who, that it never is in the person's way, that every moment can be cut short in any frame and leaves nothing behind, and what each looks like in numbers.
// In the real runtime with the real snow, and with what a hand really does.
//   node --test tools/weather-company.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { stackDesk } from './lib/stack-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { activity as activityNow } from '../engine/activity.js';
import { holdIdle } from '../engine/companion.js';
import { hash } from '../engine/core.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { drawnRadius } from '../engine/weather/balllook.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const SECOND = 1000, MINUTE = 60 * SECOND, S = 4, TOP = 520, kind = SNOW_WEATHER, { company: own, building, stack: { wakes } } = kind, MOMENTS = ['greets', 'hugs', 'sits', 'dances'], often = Object.fromEntries(MOMENTS.map(what => [what, own[what].often])), share = own.later, pause = [...own.every];
const WINDOW = [200, 1400, TOP], OTHER = [20, 180, 200, 400];
let desk = null, start = 7e10;
const onlyThis = (...names) => { for (const what of MOMENTS) own[what].often = !names.length || names.includes(what) ? often[what] : 0; };
const closes = async () => { holdIdle(false); onlyThis(); own.later = share; own.every.splice(0, 2, ...pause); const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);

const near = (a, b, by) => Math.abs(a - b) <= by, seen = () => hooks.weather.company(), on = () => seen().on, men = () => hooks.weather.snowmen().men;
const isIdle = who => who.every(id => desk.me(id).idle);
const count = () => MOMENTS.reduce((sum, what) => sum + seen()[what], 0);
// One of the person's own stands there, awake, and these rest beside it on its edge, with nothing else on their minds; none of them brings it anything, and it gets no tiny one.
async function together({ who = ['bit'], rs = [10, 8, 6], x = 800, at = [560], hat = true, windows = [WINDOW, OTHER], what = null, rests = true, soon = false, ...more } = {}) {
  await closes();
  if (soon) own.every.splice(0, 2, 1, 1);                 // (then there is always a turn)
  desk = await stackDesk({ who, windows, start: start += 1e8, ...more });
  await desk.until(() => isIdle(who), 20 * SECOND);
  who.forEach((id, i) => desk.world.place(id, 'w1:top', 60 + 50 * i)); await desk.play(100);
  const man = await desk.stack(x, rs);
  desk.mouse.to({ x: 5, y: 5 });
  await desk.until(() => man.woke !== null, 3 * SECOND); await desk.play(wakes.lasts + 100);
  man.stack[0].had = true; man.gets = { what: 'top', color: hat ? '#3D86E0' : null, at: null }; if (hat) man.has.add('hat');
  who.forEach((id, i) => desk.world.place(id, 'w0:top', at[i] ?? 300 + 60 * i)); await desk.play(own.free);
  if (rests) for (const id of who) desk.rests(id);
  if (what) onlyThis(what);
  return man;
}
// So much time goes by, or less when that is over, with somebody there who does something now and then, far away from all of it (nobody comes while they are gone); and the time until the next one begins.
async function lasts(ms, over = () => false, every = 200) {
  const was = desk.every; desk.every = every;
  try { for (const end = desk.world.now + ms; desk.world.now < end && !over();) { desk.hears({ type: 'activity' }); for (const next = desk.world.now + 10 * SECOND; desk.world.now < next && !over();) await desk.world.frame(every); } } finally { desk.every = was; }
}
async function comes(most = 200 * SECOND, every = 500) { await lasts(most, on, every); if (!on()) throw new Error(`Nobody comes within ${most} ms`); return on(); }
const isOver = (most = 40 * SECOND) => desk.until(() => !on(), most);
const box = me => me.bbox, topBox = man => { const { x, y } = desk.top(man), R = man.balls.at(-1).across / 2 * man.s; return { l: x - R, t: y - R, r: x + R, b: y + R }; };
const meets = (a, b, by = 1) => a.l < b.r - by && a.r > b.l + by && a.t < b.b - by && a.b > b.t + by;
// Nothing of it is left on that one or on the snowman.
async function restsAgain(id, man, why) {
  await desk.until(() => desk.me(id).idle && !desk.me(id).moving, 20 * SECOND); await desk.play(50);
  // (A trail and pawprints fade by themselves.)
  assert.deepEqual([leftOn(desk.me(id)).filter(one => !/trail$|pawprints/.test(one)), desk.me(id).dancing, [...props].filter(({ kind }) => ['heart', 'specks', 'partyLight'].includes(kind)).length], [[], false, 0], why);
  if (man && men().includes(man)) assert.deepEqual([man.company, man.hop], [null, null], why);
}

// ---------- when, whom and who ----------
// Whoever was hit by somebody's snowball meanwhile, or stepped aside, rests again as soon as that is over.
function restAgain(who, runs) { for (const id of who) { const me = desk.me(id); if (me.idle && !me.moving && runs.get(id) !== me.gen) { desk.rests(id); runs.set(id, me.gen); } } }
test('one clock for the whole page: the next one 45 to 120 seconds after the last one began, however many are there, times its activity', async () => {
  for (const [who, activity] of [[['bit'], 'normal'], [['bit', 'clawd', 'dog', 'ghost'], 'normal'], [['bit', 'clawd'], 'calm']]) {
    const man = await together({ who, at: [560, 460, 1060, 1200], what: 'greets' });
    desk.runtime.setOptions({ activity });
    const k = activityNow().together, times = [], runs = new Map();
    let last = null;
    for (let i = 0; i < 4; i++) { man.stack[0].waited = wakes.lasts + 1; await lasts(own.every[1] * k + 60 * SECOND, () => { restAgain(who, runs); return on(); }, 100); assert.ok(on(), `${who.length} at ${activity}: nobody comes`); if (last !== null) times.push(desk.world.now - last); last = desk.world.now; await isOver(); }
    assert.ok(times.every(ms => ms >= own.every[0] * k - 200 && ms <= 3 * (own.every[1] * k + own.waits + SECOND)), `${who.length} at ${activity}: ${times}`);
  }
});

test('a turn that nobody can take is over, and it isn\'t made up for', async () => {
  const man = await together({ what: 'greets' });
  desk.world.place('bit', 'w1:top', 100); await desk.play(100); desk.rests('bit');
  await lasts(5 * MINUTE);
  assert.equal(count(), 0);
  desk.world.place('bit', 'w0:top', 560); man.stack[0].waited = wakes.lasts + 1; await desk.play(300); desk.rests('bit'); await desk.play(SECOND);
  assert.equal(on(), null, 'at once');
  await comes();
});

test('one of the person\'s own three times as often as one of theirs, and half as often when it has stood there for five minutes', async () => {
  const man = await together({ x: 500, at: [980], rests: false, soon: true, what: 'greets' }), me = desk.me('bit');
  // One of theirs on the same edge, and somebody between the two.
  desk.world.pass(building.first); await desk.play(100); await desk.lie();
  const script = hooks.weather.builds(me, null, true); assert.ok(script);
  desk.runtime.commands.run(me, async g => { await script(g); });
  await desk.until(() => men().some(one => !one.own && !one.site), 90 * SECOND);
  const its = men().find(one => !one.own); its.awaits = false;
  await desk.until(() => me.idle, 10 * SECOND); desk.world.place('bit', 'w0:top', (man.x + its.x) / 2);
  own.waits = 0;
  try {
    // [which of the two are there, for how long, how many of all turns are for the person's, how many for the other]
    for (const [name, both, long, mine, other] of [['both', [1, 1], 0, 0.75, 0.25], ['both, long there', [1, 1], own.long + MINUTE, 0.5, 1 / 6], ['the person\'s', [1, 0], 0, 1, 0], ['the person\'s, long there', [1, 0], own.long + MINUTE, 0.5, 0], ['theirs', [0, 1], 0, 0, 1 / 3]]) {
      let a = 0, b = 0; const all = 500;
      for (let k = 0; k < all; k++) {
        man.stack[0].waited = both[0] ? wakes.lasts + 1 + long : 0; its.born = desk.world.now - (both[1] ? long : 0); if (both[1]) its.has.add('face'); else its.has.delete('face');
        await desk.world.frame(16);
        const { turn } = seen(); if (turn?.man === man) a++; else if (turn) b++;
      }
      assert.ok(near(a / all, mine, 0.09) && near(b / all, other, 0.09), `${name}: ${a} and ${b} of ${all}`);
    }
  } finally { own.waits = 4 * SECOND; }
});

test('where another snowman stands in the way to one of them, the turn goes to that one instead', async () => {
  const man = await together({ x: 500, at: [980], rests: false, soon: true, what: 'greets' }), me = desk.me('bit');
  desk.world.pass(building.first); await desk.play(100); await desk.lie();
  const script = hooks.weather.builds(me, null, true); assert.ok(script);
  desk.runtime.commands.run(me, async g => { await script(g); });
  await desk.until(() => men().some(one => !one.own && !one.site), 90 * SECOND);
  const its = men().find(one => !one.own); its.awaits = false;
  await desk.until(() => me.idle, 10 * SECOND);
  assert.ok(its.x > man.x, 'the companion\'s is on the side it came from');
  own.waits = 0;
  try {
    const { near: far } = own; own.near = 400;             // (both near enough, so that only the way counts)
    try {
      desk.world.place('bit', 'w0:top', its.x + 40 * S); await desk.play(100);
      let there = 0; const all = 60;
      for (let k = 0; k < all; k++) {
        man.stack[0].waited = wakes.lasts + 1; its.born = desk.world.now; its.has.add('face');
        await desk.world.frame(16);
        const { turn } = seen(); assert.notEqual(turn?.man, man, 'nobody walks through a snowman'); if (turn?.man === its) there++;
      }
      assert.ok(there >= all - 2, `${there} of ${all} turns`);
    } finally { own.near = far; }
  } finally { own.waits = 4 * SECOND; }
});

test('nobody who does something else, is Still, evil, elsewhere or may not play in the snow; nor while nobody is there, or everybody is held still', async () => {
  for (const [why, does] of Object.entries({
    'it may not play in the snow': () => desk.runtime.setCompanion('bit', { does: { weather: false } }),
    'it is Still': () => desk.runtime.setCompanion('bit', { activity: 'still' }),
    // (Where nobody lives by itself the runtime lets nobody be evil.)
    'it is evil': () => Object.defineProperty(desk.me('bit'), 'evil', { get: () => true, set() {}, configurable: true }),
    'it is on another edge': () => { desk.world.place('bit', 'w1:top', 100); },
    'everybody is held still': () => holdIdle(true),
    'nobody has been there for long': async () => { onlyThis('nothing'); desk.every = 200; await desk.play(kind.noticing.there); desk.every = 16; onlyThis('greets'); desk.hears = () => {}; },
    'the pointer is there while they work': man => { desk.mouse.to({ x: man.x - 40, y: man.y - 60 }); },
  })) {
    const man = await together({ what: 'greets' });
    await does(man); await desk.play(50);
    if (why === 'it is on another edge') desk.rests('bit');
    await lasts(4 * MINUTE, () => { if (why.startsWith('the pointer') && desk.world.now % 2000 < 200) desk.hears({ type: 'key' }); return false; });
    assert.equal(count(), 0, why);
    if (why === 'it is evil') Object.defineProperty(desk.me('bit'), 'evil', { value: null, writable: true, configurable: true });
  }
});

// ---------- which snowman, and what comes first ----------
test('only one that stands there whole and awake with its face to be seen, and has nothing else going on', async () => {
  for (const [why, does] of Object.entries({
    'it has only just come to life': man => { man.stack[0].waited = 0; },
    'it melts': man => { man.stage = 1; },
    'it is brought something': man => { man.gift = { me: null, things: [] }; },
    'a window is before its face': man => desk.let([WINDOW, OTHER, [man.x - 60, man.x + 60, TOP - 200, TOP - 40]]),
  })) {
    const man = await together({ what: 'greets', rests: false, soon: true });
    try {
      await desk.play(100); assert.ok(seen().turn, `${why}: as it is`);
      does(man); await desk.world.frame(16);
      let had = 0;
      // (Asked, it says no to the turn that it had; and there is none after that.)
      for (let k = 0; k < 40; k++) { if (why === 'it is brought something') man.gift = { me: null, things: [] }; hooks.weather.notice(desk.me('bit')); if (seen().turn) had++; await desk.world.frame(16); }
      assert.equal(had, 0, why);
    } finally { man.gift = null; }
  }
});

test('a tiny one that is being built beside it comes first', async () => {
  const man = await together({ who: ['bit', 'clawd'], at: [560, 1060], what: 'greets', rests: false, soon: true }), low = man.stack[0], { beside } = building;
  let seed = 0.01; while (hash(Math.floor(seed * 2 ** 30), 1, 5) >= beside.own.share) seed += 0.137;
  Object.assign(low, { seed, had: false, waited: beside.own.after[1] });
  const script = hooks.weather.builds(desk.me('clawd'), null, false); assert.ok(script);
  desk.runtime.commands.run(desk.me('clawd'), async g => { await script(g); });
  const isOn = () => men().some(one => one.site && one.beside === man);
  await desk.until(isOn);
  let had = 0, frames = 0;
  while (isOn()) { hooks.weather.notice(desk.me('bit')); await desk.world.frame(16); if (isOn()) { frames++; if (seen().turn) had++; } }
  assert.deepEqual([had, frames > 60, low.had], [0, true, true]);
  await desk.until(() => seen().turn, 20 * SECOND);
});

test('nobody who sits in a snowball or is about to, and while it is at it nobody else takes it for anything', async () => {
  const { again } = kind.hits;
  kind.hits.again = 0;
  try {
    let active = false;
    const man = await together({ what: 'sits', soon: true, rests: false, host: { idle: () => active ? 0 : Infinity } }), me = desk.me('bit'), { weather } = hooks;
    const ball = await desk.aBall(), r = 8 * me.s / S, y = me.bbox.t - drawnRadius(r) - 4;
    Object.assign(ball, { state: 'flying', let: 'dropped', x: me.x, y, top: y, r, vx: 0, vy: 500, met: new Set(), on: null });
    await desk.until(() => ball.riders.some(({ rider, since }) => rider.me === me && since !== null), SECOND);
    assert.deepEqual([ball.state, weather.inBall(me)], ['stuck', true]);
    active = true;
    await desk.until(() => {
      assert.equal(seen().turn, null);
      return me.anchor && !me.moving;
    }, 10 * SECOND);
    assert.equal(weather.inBall(me), true);
    // Let the settling rider be considered alongside companions at rest.
    me.idle = true;
    assert.deepEqual([hooks.joins(me, null), desk.given.hittable(me)], [true, 'yes']);
    await desk.world.frame(16);
    assert.deepEqual([seen().turn, on()], [null, null]);

    await desk.until(() => !weather.inBall(me) && me.idle, 10 * SECOND);
    desk.rests('bit'); await desk.until(on, 5 * SECOND);
    assert.deepEqual([weather.apart(me), weather.midst(me), !!man.company], [true, true, true]);
    await isOver();
    assert.deepEqual([weather.midst(me), man.company], [false, null]);
  } finally { kind.hits.again = again; }
});

// ---------- the four ----------
const BODIES = ['bit', 'clawd', 'dog', 'snail', 'bee', 'jellyfish', 'snake', 'cthulhu', 'unicorn'];
for (const what of MOMENTS) test(`${what}: whatever body it has it gets to its end, never before the uppermost ball or the place of a third one, and nothing of it is left`, async () => {
  let done = 0;
  for (const id of BODIES) for (const [rs, at] of [[[10, 8, 6], 560], [[9, 7], 1040]]) {
    const man = await together({ who: [id], at: [at], what, rs, seed: `${what} ${id}` });
    let its = null;
    try { its = await comes(5 * MINUTE); } catch { continue; }                            // (rather none, where there is no room for its body)
    const { me } = its, place = man.stack.length < 3 ? desk.place(man, rs.at(-1)) : null, R = drawnRadius(rs.at(-1)), began = desk.world.now;
    let winks = 0, hops = 0, looked = 0, before = 0, frames = 0, faces = 0;
    while (on()) {
      await desk.world.frame(16); frames++;
      if (man.winks !== null) winks++; if (man.hop) hops++; if (man.company && man.face.eyes[0] * (me.x - man.x) > 0) looked++;
      if (on()) faces = me.face * (man.x - me.x);
      if (on()) { if (desk.regionOf(man) === null || meets(box(me), topBox(man), 6)) before++; if (place && meets(box(me), { l: place.x - R, t: place.y - R, r: place.x + R, b: place.y + R }, 6)) before++; }
    }
    const ms = desk.world.now - began;
    assert.ok(ms > 2 * SECOND && ms < 26 * SECOND, `${id}: ${ms} ms`);
    assert.equal(before, 0, `${id}, ${rs}: in ${before} of ${frames} pictures it is in the hand's way`);
    assert.ok(winks > 0 && looked > 0, `${id}: the snowman says nothing to it`);
    if (me.design.body.faces === 'right') assert.ok(faces > 0, `${id}: it stands there with its back to it in the end`);
    if (['greets', 'dances'].includes(what)) assert.ok(hops > 0, `${id}: its hat stays where it is`);
    await restsAgain(id, man, id);
    done++;
  }
  assert.ok(done >= 1.4 * BODIES.length, `only ${done} of ${2 * BODIES.length}`);
});

test('hugged, it has snow on its front for a moment, and a heart goes up', async () => {
  await together({ what: 'hugs' });
  await comes();
  let hearts = 0, snow = 0, shut = 0;
  while (on()) { await desk.world.frame(16); for (const { kind } of props) { if (kind === 'heart') hearts++; if (kind === 'specks') snow++; } if (desk.me('bit').pose.eyes === 'closed') shut++; }
  assert.ok(hearts > 60 && snow > 20 && shut > 60, `${hearts}, ${snow}, ${shut}`);
});

test('sitting there it looks where the snowman looks, a little later', async () => {
  const man = await together({ what: 'sits' });
  await comes();
  const me = desk.me('bit'), way = () => { const [x, y] = man.face.eyes; return y < -0.55 ? 'up' : Math.abs(x) > 0.35 ? (x > 0 ? 'right' : 'left') : 'center'; };
  let same = 0, all = 0, late = [], was = null;
  while (on()) { await desk.world.frame(16); if (!me.pose.sit) continue; const its = way(); late.push(its); if (late.length > 60) { all++; if (late.at(-60) === its && me.pose.eyes === its) same++; } was = its; }
  assert.ok(all > 300 && same / all > 0.45, `${same} of ${all}`);
  assert.ok(was);
});

test('it dances without the lights of a party, and none does while the code for it isn\'t there or with less motion', async () => {
  await together({ what: 'dances' });
  await comes();
  let lights = 0, danced = 0;
  while (on()) { await desk.world.frame(16); if ([...props].some(({ kind }) => kind === 'partyLight')) lights++; if (desk.me('bit').dancing) danced++; }
  assert.deepEqual([lights, danced > 300], [0, true]);
  for (const more of [{ host: { dances: () => null } }, { hat: false }]) {
    await together({ what: 'dances', ...more });
    await lasts(4 * MINUTE);
    assert.equal(count(), 0, JSON.stringify(more));
  }
});

test('a moved window carries a moment with it and the exit stays beside the snowman', async () => {
  for (const what of ['greets', 'hugs', 'sits']) for (const blocked of [false, true]) {
    const man = await together({ what }), { me } = await comes();
    await desk.until(() => me.anchor && !me.moving && (what === 'sits' ? me.pose.sit : man.hop || [...props].some(({ kind }) => kind === 'heart')), 8 * SECOND);
    const shift = -180, moved = [WINDOW[0] + shift, WINDOW[1] + shift, TOP], x = me.x + shift, snowmanX = man.x + shift;
    const cover = [x - 130, x - 12, TOP - 140, TOP + 100];
    desk.let(blocked ? [moved, OTHER, cover] : [moved, OTHER]);
    await desk.world.frame(16);
    assert.ok(on() && near(man.x, snowmanX, S), `${what}: it stays with the window`);
    await desk.until(() => {
      assert.ok(me.x < man.x, `${what}: it stays on the side it came from`);
      return !on();
    }, 26 * SECOND);
    const end = blocked ? x : x - (what === 'hugs' ? own.hugs.back : own.back) * me.s;
    assert.ok(near(me.x, end, 2), `${what}, blocked ${blocked}: ${me.x} instead of ${end}`);
  }
});

test('a snowball ends every snowman moment and starts a hit reaction, while an ordinary dance stays on', async () => {
  for (const what of [...MOMENTS, 'ordinary dance']) {
    const ordinary = what === 'ordinary dance';
    const man = await together({ what: ordinary ? 'nothing' : what, rests: !ordinary }), me = desk.me('bit'), ball = await desk.aBall();
    ball.r = 3;
    if (ordinary) {
      const code = desk.given.dances(), music = { plain: true, beatMs: 500, beat: () => ({ n: 0, f: 0.25 }), live: () => true };
      desk.runtime.commands.run(me, async g => { me.dancing = true; try { await code.dance(g, music, Infinity, 'wave'); } finally { me.dancing = false; } });
    } else await comes();
    await desk.until(() => me.anchor && !me.moving && (what === 'sits' ? me.pose.sit : what === 'hugs' ? [...props].some(({ kind }) => kind === 'heart') : what === 'greets' ? man.hop : me.dancing), 8 * SECOND);
    const { gen } = me, { l, t, b } = me.bbox, y = (t + b) / 2;
    Object.assign(ball, { state: 'flying', let: 'thrown', x: l - drawnRadius(ball.r) / 2, y, top: y, vx: 560, vy: 0, met: new Set(), on: null });
    await desk.until(() => ball.met.has(me), SECOND);
    assert.equal(on(), null, what);
    assert.deepEqual([me.gen !== gen, me.dancing, man.company], [!ordinary, ordinary, null], what);
    if (!ordinary) await desk.until(() => me.jump > 0 && me.pose.eyes === 'closed', 500);
  }
});

test('cutting short a sideways dance step restores its place on the edge', async () => {
  const man = await together({ what: 'dances' }), me = desk.me('bit');
  desk.runtime.setCompanion('bit', { does: Object.fromEntries(['bounce', 'wave', 'sway', 'turn', 'jumpy', 'spin', 'chomp', 'pulse'].map(move => [`dance.${move}`, false])) });
  await comes(); await desk.until(() => me.dancing, 8 * SECOND);
  const dx = me.anchor.dx;
  await desk.until(() => Math.abs(me.anchor.dx - dx) > 3, 6 * SECOND);
  desk.choose({ kind: 'off' }); await isOver();
  await restsAgain('bit', man, 'during a step');
  assert.ok(near(me.anchor.dx, dx, 1), `${me.anchor.dx} instead of ${dx}`);
});

// ---------- cut short ----------
const isPlain = (id, man, why) => {
  const { rot, jump, pose, moving, anchor, dancing } = desk.me(id);
  assert.deepEqual([man.company, [...props].filter(({ kind }) => ['heart', 'specks', 'partyLight'].includes(kind)).length, !!dancing], [null, 0, false], why);
  // (On an edge one can sit as anybody does.)
  if (!moving && anchor) assert.deepEqual([Math.abs(rot) < 0.01, jump, !!pose.sit, pose.eyes === 'closed'], [true, 0, ['sit', 'lounge'].includes(anchor.rest), anchor.rest === 'lounge'], why);
};
for (const what of MOMENTS) test(`${what}: something else to do comes at any moment of it, and at once nothing is left on either`, async () => {
  for (const id of ['bit', 'dog', 'snail']) {
    const man = await together({ who: [id], what, seed: `${what} ${id}` }), { x } = desk.me(id);
    own.every.splice(0, 2, 1, 1);                          // (one after the other)
    await comes();
    let whole = 0, cuts = 0;
    for (let ms = 60; !whole || ms < whole; ms += Math.max(300, whole / 14)) {
      desk.runtime.commands.run(desk.me(id), async () => {}); await desk.play(40);
      desk.world.place(id, 'w0:top', x); await desk.play(40); desk.rests(id);
      await desk.until(on, 5 * SECOND); const began = desk.world.now;
      if (!whole) { await isOver(); whole = desk.world.now - began; continue; }
      await desk.play(ms);
      if (!on()) break;
      desk.runtime.commands.run(desk.me(id), async () => {});
      await desk.play(32); cuts++;
      assert.equal(on(), null, `${id} after ${ms} ms`);
      isPlain(id, man, `${id} after ${ms} ms`);
    }
    assert.ok(cuts >= 8, `${id}: only ${cuts} in ${whole} ms`);
  }
});
const WAYS = {
  'it is picked up': { async does(id) { const { l, t, r, b } = desk.me(id).bbox; assert.equal(desk.mouse.press({ x: (l + r) / 2, y: (t + b) / 2 }), id); await desk.mouse.moves([{ x: desk.mouse.at.x + 20, y: TOP - 120, ms: 60 }]); return () => { desk.mouse.up(); }; } },
  'the snowman is hit': { does: (_, man) => { man.turns++; } },
  'the uppermost ball is taken': { does: (_, man) => { desk.mouse.press(desk.top(man)); desk.mouse.to({ x: desk.mouse.at.x + 20, y: desk.mouse.at.y - 20 }); }, after: () => desk.mouse.up() },
  'the weather is switched off': { does: () => desk.choose({ kind: 'off' }) },
  'it may not play in the snow any more': { does: id => desk.runtime.setCompanion(id, { does: { weather: false } }) },
  'its window is closed': { does: () => desk.let([[], OTHER]), after: () => desk.let([WINDOW, OTHER]) },
  'another window is put before them': { does: () => desk.let([WINDOW, OTHER, [180, 1420, 200, 800]]), after: () => desk.let([WINDOW, OTHER]) },
  'everything stands still for long': { does: () => { desk.world.pass(20 * SECOND); }, goesOn: true },
};
for (const [n, what] of MOMENTS.entries()) test(`${what}: ended in any other way nothing is left on either`, async () => {
  for (const [k, [why, { does, after, goesOn }]] of Object.entries(WAYS).entries()) {
    const id = ['bit', 'dog', 'snail'][(k + n) % 3], part = [0.12, 0.35, 0.6, 0.8][(k + 3 * n) % 4], man = await together({ who: [id], what, rs: [10, 8], seed: `${what} ${k}` });
    await comes(); await desk.play({ greets: 6000, hugs: 6500, sits: 13000, dances: 10000 }[what] * part);
    assert.ok(on(), `${why}, ${part}: over already`);
    const drop = await does(id, man);
    await desk.play(32);
    if (goesOn) { if (on()) await isOver(); } else assert.equal(on(), null, `${why}, ${part}`);
    if (typeof drop === 'function') await drop();
    await desk.play(100); after?.();
    await desk.play(3 * SECOND);
    isPlain(id, man, `${why}, ${part}`);
  }
});

test('switched off and on again before the next frame it is over, and so it is for the snowman', async () => {
  const man = await together({ what: 'sits' });
  await comes(); await desk.play(4 * SECOND);
  const answered = man.company;
  desk.choose({ kind: 'off' }); desk.snows();
  await desk.world.frame(16);
  assert.deepEqual([on(), man.company, !!answered], [null, null, true]);
  await desk.play(200);
  assert.equal(on(), null);
  // The snowballs' switch is about balls only.
  await together({ what: 'sits' }); await comes(); await desk.play(3 * SECOND);
  desk.choose({ balls: false }); await desk.play(SECOND);
  assert.ok(on());
});

// ---------- the person's hand ----------
test('as soon as the person\'s hand is at it whoever is there goes aside, quickly, and stays out of its way', async () => {
  for (const what of ['hugs', 'sits', 'dances']) for (const rs of [[10, 8, 6], [10, 8]]) {
    const man = await together({ what, rs });
    await comes(); await desk.play(4 * SECOND);
    if (!on()) throw new Error('over already');
    const me = desk.me('bit');
    // It goes there and presses.
    desk.mouse.press(desk.top(man)); await desk.play(32);
    assert.equal(on(), null, what);
    await desk.play(1300); desk.mouse.up();
    await desk.play(200);
    const apart = Math.abs(me.x - man.x) - man.balls[0].across / 2 * man.s - (me.bbox.r - me.bbox.l) / 2;
    assert.ok(apart >= (own.aside - 1) * S, `${what}: ${apart / S} units`);
    await restsAgain('bit', man, what);
  }
});

test('with a ball in the hand, too, wherever that is; and none begins with one there', async () => {
  const man = await together({ what: 'sits', rs: [10, 8] });
  await comes(); await desk.play(3 * SECOND);
  await desk.holds(1300, 200, 6);
  assert.deepEqual([on(), desk.ball().state], [null, 'inHand']);
  await desk.play(1500); await desk.over(man); desk.mouse.up(); await desk.play(500);
  assert.equal(man.stack.length, 3);
  await desk.until(() => desk.me('bit').idle, 10 * SECOND); desk.rests('bit');
  desk.world.place('bit', 'w0:top', 560); await desk.play(100); desk.rests('bit');
  await desk.holds(1300, 200, 6);
  const had = count(); await lasts(4 * MINUTE);
  assert.equal(count(), had);
});

// ---------- paused, and what wins over it ----------
test('paused, over a gap and while everybody is held still its clock stands still', async () => {
  await together({ what: 'greets' });
  for (let k = 0; k < 12; k++) { desk.world.pass(30 * SECOND); await desk.play(32); }
  assert.equal(count(), 0, 'gaps');
  desk.runtime.pause(); desk.world.pass(4 * MINUTE); desk.runtime.resume(); await desk.play(500);
  assert.equal(count(), 0, 'paused');
  holdIdle(true); await lasts(4 * MINUTE); holdIdle(false); await desk.play(500);
  assert.equal(count(), 0, 'held still');
  await comes();
});

test('a play that somebody chose comes first: it ends one that is on, and none begins until that is over', async () => {
  await together({ who: ['bit', 'clawd'], at: [560, 460], what: 'sits' });
  const { me } = await comes(); await desk.play(3 * SECOND);
  const other = me.design.id === 'bit' ? 'clawd' : 'bit', was = count(); let answer = null;
  desk.runtime.showMe.play(other, 'weather', { what: 'snowman' }).then(did => { answer = did; }, error => { answer = error; });
  await desk.until(() => !on() || answer, 5 * SECOND);
  assert.equal(on(), null);
  desk.every = 100;
  await desk.until(() => answer !== null || count() > was, 4 * MINUTE);
  assert.equal(count(), was);
  assert.ok(!(answer instanceof Error), String(answer));
});
