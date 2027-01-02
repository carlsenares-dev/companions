// What a person changed about the modes, where it counts: when what was switched on comes, who takes part in it, and what a switch does to what is
// under way. (That it gets there at all, from what is saved: desktop/tests/modes-in-force.test.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// A frame of the director alone. Between two of them everybody rests, unless what has begun has taken them.
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (!url.endsWith('/runtime/index.js')) return result;
  const source = result.source.toString().replace('inspect: { all, cast,', `$&
    step(now) { alive = true; try { direct(now); } finally { alive = false; } },`);
  return { ...result, source };
} });
const { live } = await import('./lib/live.mjs');
const { order, screenMode, modeOf } = await import('../engine/modes.js');
const { row } = await import('../engine/mode-rules.js');
const { MODE_EVENTS, MODE_SIZES } = await import('../engine/mode-names.js');
const { why, doing, during } = await import('../engine/records.js');
const { can } = await import('../engine/catalog.js');
const { wait } = await import('../engine/core.js');
const { partyOn } = await import('../engine/party.js');

const minute = 60000, KIND = { parties: 'party', fights: 'duel', evil: 'evil' };
const switches = (...given) => Object.fromEntries(given.map(([mode, on]) => [mode, { on }]));
const allOff = Object.fromEntries([...MODE_EVENTS, ...MODE_SIZES].map(what => [what, false]));

// saved: what a person changed. Everybody rests on the floor, and nothing comes before advance().
async function desk(t, mode, saved = {}, { ids = ['clawd', 'explorer', 'bit'], ...extra } = {}) {
  const tell = next => w.runtime.setModes({ ...next, taken: true }, { inForce: true });
  const w = await live(ids, { surfaces: [], ...extra, options: { mode, ...extra.options }, host: { bind: runtime => runtime.setModes({ ...saved, taken: true }, { inForce: true }) } });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors.map(String), []); });
  assert.ok(screenMode.verdict, 'it counts');
  await w.until(() => w.runtime.inspect.cast.every(me => me.idle), 3000);
  ids.forEach((id, i) => w.place(id, 'floor', ids.length === 1 ? w.screen.width / 2 : 300 + i * 320));
  const { clocks, step } = w.runtime.inspect, { events } = screenMode;
  events.opening = null;                       // (Wild begins with something at once: here only what its clocks say)
  const advance = (ms = 1000) => { w.pass(ms); step(w.now); };
  advance(0);
  return {
    w, tell, advance, events, cast: w.runtime.inspect.cast, me: w.me, setMode: w.runtime.commands.setMode,
    clock: kind => clocks.find(timer => timer.kind === kind), kinds: () => clocks.map(timer => timer.kind),
    active: kind => [...events.active].find(h => h.record && (!kind || h.kind === kind)),
    // The director's time, a second a step, until something has begun. How long that took (ms), or null after `most`.
    async comes(kind, most) {
      for (let ms = 0; ms <= most; ms += 1000) { advance(); if (this.active(kind)) return ms; }
      return null;
    },
  };
}

for (const mode of order) for (const event of Object.keys(KIND)) {
  const kind = KIND[event];
  test(`${event} switched on in ${mode} come within ten minutes, with who takes part, and end when they are switched off`, async t => {
    const off = switches([mode, { ...allOff }]), d = await desk(t, mode, off);
    assert.ok(!d.clock(kind));
    assert.equal(await d.comes(kind, 30 * minute), null, 'off');
    d.tell(switches([mode, { ...allOff, [event]: true }]));
    const took = await d.comes(kind, 10 * minute);
    assert.ok(took !== null && took <= 10 * minute, String(took));
    const h = d.active(kind);
    await d.w.until(() => (kind === 'party' ? partyOn()?.on && h.members().length === 3 : kind === 'duel' ? h.duel : h.parent.evil), 90000);
    // The others are untouched by it, and so is another mode's switch.
    d.tell({ ...switches([mode, { ...allOff, [event]: true, snow: true }], [mode === 'wild' ? 'lively' : 'wild', allOff]) });
    await d.w.play(200);
    assert.ok(!h.over, 'another switch');
    d.tell(off);
    assert.ok(h.over && !d.clock(kind));
    await d.w.until(() => d.cast.every(me => me.idle && me.anchor && !me.evil), 20000);
    assert.equal(await d.comes(kind, 30 * minute), null, 'off again');
  });
}

test('only the clock of what was switched changes, and only in the mode the screen is in', async t => {
  const d = await desk(t, 'lively');
  for (let k = 0; k < 120; k++) d.advance();
  const were = ['party', 'duel', 'ball'].map(kind => ({ ...d.clock(kind) })), are = (...kinds) => kinds.map(kind => { const { elapsed, interval } = d.clock(kind) ?? {}; return [elapsed, interval]; });
  const [party, duel, ball] = were.map(({ elapsed, interval }) => [elapsed, interval]);
  assert.ok(party[0] >= 119000 && ball[0] >= 119000);
  d.tell(switches(['lively', { bugs: false, naps: false }], ['ambient', { parties: true }], ['wild', { fights: false }]));
  assert.deepEqual(are('party', 'duel', 'ball'), [party, duel, ball], 'other switches, other modes');
  d.tell({ ...switches(['lively', {}]), of: { clawd: { lively: { 'does:fight.duel': false } } } });
  assert.deepEqual(are('party', 'duel', 'ball'), [party, duel, ball], 'somebody’s own row');
  d.tell(switches(['lively', { parties: false }]));
  assert.deepEqual([d.kinds(), are('duel', 'ball')], [['duel', 'ball'], [duel, ball]]);
  d.tell({});
  assert.deepEqual([d.kinds(), are('duel', 'ball'), d.clock('party').elapsed], [['party', 'duel', 'ball'], [duel, ball], 0]);
  assert.ok(d.clock('party').interval >= 3 * minute && d.clock('party').interval <= 8 * minute, 'the first after it was switched on');
});

test('what was queued for an event goes with its switch, the others’ stays', async t => {
  const d = await desk(t, 'lively');
  d.w.runtime.commands.run(d.me('bit'), g => during(g, 'bug', () => wait(600000, g)));
  await d.w.until(() => doing(d.me('bit'))?.id === 'bug');
  for (const kind of ['party', 'duel']) d.clock(kind).elapsed = d.clock(kind).interval;
  d.advance();
  const [party, duel] = ['party', 'duel'].map(kind => d.clock(kind).pending);
  assert.ok(party && duel && !party.over && !duel.over && d.events.reserved);
  d.tell(switches(['lively', { parties: false }]));
  assert.deepEqual([party.over, duel.over, d.clock('duel').pending === duel, d.clock('party')], [true, false, true, undefined]);
});

test('with another mode on the screen the share of the time stays where an event is on in both, and its first time counts where it wasn’t', async t => {
  const d = await desk(t, 'ambient', switches(['ambient', { parties: true }], ['lively', { evil: true }]));
  assert.deepEqual(d.kinds(), ['party', 'ball']);
  assert.ok(d.clock('party').interval >= 150 * minute, 'on from the start it comes as it always does');
  d.clock('party').elapsed = d.clock('party').interval / 2;
  d.setMode('lively');
  const { elapsed, interval } = d.clock('party');
  assert.ok(Math.abs(elapsed / interval - .5) < .001 && interval <= 30 * minute);
  assert.deepEqual([d.kinds(), d.clock('evil').elapsed], [['party', 'duel', 'ball', 'evil'], 0]);
  assert.ok(d.clock('evil').interval >= 110 * minute);
});

test('the time of an event counts only while somebody could take part, and a long gap is one step', async t => {
  const off = name => ({ ...switches(['lively', { evil: true }]), of: Object.fromEntries(['clawd', 'explorer', 'bit'].map(id => [id, { lively: { [name]: false } }])) });
  const d = await desk(t, 'lively', off('does:fight.duel')), at = kind => d.clock(kind).elapsed;
  const before = [at('duel'), at('party')];
  for (let k = 0; k < 10; k++) d.advance();
  assert.deepEqual([at('duel'), at('party')], [before[0], before[1] + 10000], 'nobody fights');
  for (const me of d.cast) me.sleeping = true;
  d.advance();
  assert.equal(at('party'), before[1] + 11000, 'asleep is no reason');
  d.advance(8 * 60 * minute);
  assert.equal(at('party'), before[1] + 12000, 'the computer was asleep');
});

test('after bugs are switched on there is one, once, in the next turn of somebody who chases them', async t => {
  const d = await desk(t, 'ambient', {}), { events } = d, [clawd, explorer] = [d.me('clawd'), d.me('explorer')];
  assert.ok(!events.bugIsDue(clawd));
  d.tell({ ...switches(['ambient', { bugs: true }]), of: { explorer: { ambient: { 'does:pests': false } } } });
  let ms = 0;
  for (; !events.bugIsDue(clawd); ms += 1000) { assert.ok(ms <= 10 * minute); d.advance(); }
  assert.ok(ms >= 2 * minute && can(clawd, 'pests') && !can(explorer, 'pests'));
  events.bugCame(clawd);
  for (let k = 0; k < 1200; k++) d.advance();
  assert.ok(!events.bugIsDue(clawd));
  d.tell(switches(['ambient', { bugs: true, snow: true }]));
  for (let k = 0; k < 1200; k++) d.advance();
  assert.ok(!events.bugIsDue(clawd), 'another switch');
});

// ---------- who takes part ----------
for (const [screen, own] of [['lively', 'ambient'], ['ambient', 'lively']]) test(`one in ${own} on a screen in ${screen}: both have to have an event on`, async t => {
  const ids = ['clawd', 'explorer', 'bit'], looks = { bit: { mode: own } };
  const d = await desk(t, screen, switches([screen, { parties: true, fights: true, evil: true }], [own, { parties: false, fights: false, evil: false }]), { ids, options: { looks } });
  const bit = d.me('bit'), clawd = d.me('clawd');
  assert.equal(modeOf(bit), own);
  const says = me => ['party.join', 'party.host', 'fight.duel', 'fight.evil'].map(id => can(me, id));
  assert.deepEqual([says(clawd), says(bit)], [Array(4).fill(true), Array(4).fill(false)]);
  assert.ok(!why(clawd, 'fight.duel', [bit], null) && why(clawd, 'fight.duel', [d.me('explorer')], null));
  assert.ok(!why(clawd, 'hunt', [bit], null) && why(clawd, 'hunt', [d.me('explorer')], null));
  d.clock('party').elapsed = d.clock('party').interval;
  assert.equal(await d.comes('party', 5000), 0);
  const h = d.active('party');
  await d.w.until(() => h.members().length === 2, 60000);
  await d.w.play(3000);
  assert.ok(!h.members().includes(bit));
  // On in its own as well it comes along, late, and off again it leaves, without an end to the party.
  const all = { parties: true, fights: true, evil: true };
  d.tell(switches([screen, all], [own, all]));
  await d.w.until(() => { d.w.runtime.inspect.step(d.w.now); return h.members().includes(bit); }, 60000);
  d.tell(switches([screen, all], [own, { ...all, parties: false }]));
  assert.ok(!h.over && !h.members().includes(bit));
  // And off on the screen it's over, whatever anybody's own says.
  d.tell(switches([screen, { ...all, parties: false }], [own, all]));
  assert.ok(h.over);
  assert.deepEqual(says(bit).slice(0, 2), [false, false]);
});
