// Why a companion doesn't do something by itself, asked without playing it (runtime/why-not.js): the same answer as the
// rules give when the time comes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, ids, live, WINDOW } from './lib/live.mjs';
import { PaintedCanvas, startLive } from './live-runtime.mjs';
import { testDesign } from './skin/test-design.mjs';
import { withRound } from './lib/hostile-designs.mjs';
import { cleanDesign } from '../engine/design-check.js';
import { withPlays } from '../engine/plays.js';
import { createRuntime } from '../runtime/index.js';
import { refusal } from '../engine/records.js';
import { order } from '../engine/modes.js';
import { trips } from '../engine/mode-trips.js';
import { louder, sizeOf } from '../engine/mode-rules.js';
import { attackMoves, can, ownIdle, possible, readyTravel } from '../engine/catalog.js';
import { ability } from '../engine/abilities.js';
import { smallWay } from '../engine/mode-steps.js';
import { arrive, wayDown } from '../engine/travel.js';
import { discoverLedges } from '../engine/world.js';
import { movesOf } from '../ui/menu/pages/moves-list.js';

const said = answer => answer && answer.map(({ why, mode }) => (mode ? `${why} ${mode}` : why));
const theWeather = () => import('../engine/weather/index.js');

// A runtime that never starts, with everybody and nobody on its screen: the settings window's.
async function menu(t, { saved = {}, options = {}, catalog, ...rest } = {}) {
  const store = new Map(Object.entries(saved));
  const runtime = await createRuntime({ canvas: new PaintedCanvas(), designs: { ...designs, 'skin-gardener': testDesign('gardener') }, weather: theWeather, ...rest,
    world: { snapshot: () => ({ viewport: { width: 320, height: 200 }, surfaces: [], occluders: [] }) },
    storage: { get: key => store.get(key) ?? null, set: (key, value) => store.set(key, value) },
    options: { mode: 'lively', snowByMode: true, companions: [], ...options } });
  t.after(() => runtime.destroy());
  return { runtime, all: runtime.inspect.all, ask: (...what) => said(runtime.inspect.whyNot(...what)) };
}

test('everybody, in each mode of its own on each screen: as the rules decide', async t => {
  const { runtime, all, ask } = await menu(t, { saved: { 'pointer.calm': 'on' } });
  let asked = 0;
  const given = [];                                             // what it says when it is told the modes, asked before they are on
  const things = me => [...ownIdle(me.design), 'think', 'chair', 'pests', 'pointer', 'party.host', 'party.join', 'fight.duel', 'fight.evil', 'babies'].filter(id => possible(me.design, id));
  for (const screen of order) for (const own of [null, ...order]) for (const id of ids) for (const what of things(all[id]))
    given.push([id, what, screen, own, ask(id, what, { mode: own, screen })]);
  let now = null;
  for (const [id, what, screen, own, before] of given) {
    if (screen !== now) runtime.commands.setMode(now = screen);
    const me = all[id];
    me.mode = own ?? undefined;
    const rule = refusal(me, what === 'pests' ? 'bug' : what), answer = ask(id, what), where = [id, what, own, 'on', screen].join(' ');
    assert.deepEqual(answer, before, where);
    const [first = null] = answer;
    if (rule === 'mode') assert.ok([`mode ${own ?? screen}`, `mode ${screen}`].includes(first), `${where}: ${answer}`);
    else assert.equal(first, rule === 'all' ? 'everyone' : rule, where);
    asked++;
  }
  assert.ok(asked > 20000, String(asked));
});

test('every row of the menu has an answer, for everybody, and a mode named in it is one of the two asked about', async t => {
  const { runtime, all } = await menu(t);
  for (const id of ids) for (const { rows } of movesOf(runtime, all[id])) for (const { id: what, on } of rows) for (const screen of order) {
    const answer = runtime.inspect.whyNot(id, what, { mode: 'relaxed', screen });
    assert.ok(Array.isArray(answer), `${id} ${what}`);
    for (const { why, mode } of answer) assert.ok(why === 'mode' ? ['relaxed', screen].includes(mode) : (why === 'everyone' || why === 'one' && !on) && mode === undefined, `${id} ${what} ${why} ${mode}`);
  }
});

test('all that is against it, in the same order; Still alone', async t => {
  const { runtime, ask } = await menu(t, { options: { mode: 'ambient' } });
  assert.deepEqual(ask('ares', 'fight.duel'), ['mode ambient']);
  runtime.setCompanion('ares', { does: { 'fight.duel': false, warcry: false } });
  runtime.setOptions({ events: { fights: false } });
  assert.deepEqual(ask('ares', 'fight.duel'), ['one', 'everyone', 'mode ambient']);
  assert.deepEqual(ask('ares', 'fight.duel', { screen: 'lively' }), ['one', 'everyone']);
  assert.deepEqual(ask('ares', 'warcry'), ['one', 'mode ambient']);
  assert.deepEqual(ask('ares', 'warcry', { mode: 'lively' }), ['one']);
  assert.deepEqual(ask('ares', 'warcry', { mode: 'still' }), ['still']);
  runtime.commands.setModeOf('ares', 'still');
  assert.deepEqual([ask('ares', 'warcry'), ask('ares', 'walk'), ask('ares', 'whet')], [['still'], ['still'], ['still']]);
  assert.deepEqual(ask('ares', 'whet', { mode: null }), [], 'about to be like everyone');
});

test('of two modes the one that decides is named: the screen has a say in what they do together, not in the rest', async t => {
  const { ask } = await menu(t);
  const both = (what, mode, screen) => ask('ares', what, { mode, screen });
  assert.deepEqual(both('fight.duel', 'lively', 'ambient'), ['mode ambient']);
  assert.deepEqual(both('fight.duel', 'ambient', 'relaxed'), ['mode relaxed']);
  assert.deepEqual(both('fight.duel', 'relaxed', 'wild'), ['mode relaxed']);
  assert.deepEqual(both('fight.evil', 'lively', 'wild'), ['mode lively']);
  assert.deepEqual(both('warcry', 'lively', 'ambient'), []);
  assert.deepEqual(both('warcry', 'ambient', 'relaxed'), ['mode ambient']);
  for (const what of ['basketball', 'basketball.catch']) assert.deepEqual([ask('recycle-bin', what, { mode: 'lively', screen: 'ambient' }), ask('recycle-bin', what, { screen: 'relaxed' })], [['mode ambient'], []], what);
});

test('what comes only with something else is out when all of that is', async t => {
  const { runtime, all, ask } = await menu(t);
  const [first, second] = attackMoves(all.ares.design).map(one => one.id);
  assert.deepEqual([ask('ares', first), ask('ares', 'ultra')], [[], []]);
  runtime.setOptions({ events: { fights: false } });
  assert.deepEqual([ask('ares', first), ask('ares', 'ultra')], [[], ['everyone']], 'bugs are left to attack');
  runtime.setOptions({ events: { fights: false, bugs: false } });
  assert.deepEqual([ask('ares', first), ask('ares', first, { screen: 'wild' })], [['everyone'], ['everyone']], 'an evil one fights nobody either');
  runtime.setOptions({ events: {} });
  runtime.setCompanion('ares', { does: { [first]: false } });
  assert.deepEqual([ask('ares', first), ask('ares', second), ask('ares', 'attack')], [['one'], [], []]);
  // What a player skin has only for duels comes for a bug when nothing else is on.
  const skin = 'skin-gardener', its = attackMoves(all[skin].design), mace = 'attack.playerfight.mace';
  runtime.setOptions({ events: { fights: false } });
  assert.deepEqual([ask(skin, mace), ask(skin, 'attack.playerfight.sword')], [['everyone'], []]);
  runtime.setCompanion(skin, { does: Object.fromEntries(its.map(({ id }) => [id, id === mace])) });
  assert.deepEqual(ask(skin, mace), []);
  runtime.setOptions({ events: {} });
  // Nobody naps in Wild, so nobody goes to bed.
  assert.deepEqual([ask('cat', 'sleep', { screen: 'wild' }), ask('clawd', 'bed', { screen: 'wild' }), ask('cat', 'sleep', { mode: 'lively', screen: 'wild' })], [['mode wild'], ['mode wild'], []]);
});

test('snow and pointer play in Ambient are a choice there, and off until it is made', async t => {
  for (const [saved, there] of [[{}, ['everyone']], [{ 'pointer.calm': 'on', 'weather.calm': 'snow' }, []]]) {
    const { runtime, ask } = await menu(t, { saved });
    for (const what of ['pointer', 'weather']) {
      assert.deepEqual([ask(null, what, { screen: 'ambient' }), ask('bit', what, { screen: 'ambient' })], [there, there], what);
      assert.deepEqual([ask(null, what), ask('bit', what)], [[], []], what);
    }
    // One in Ambient on another screen goes by Ambient, whose choice isn't in the menu then.
    assert.deepEqual(ask('bit', 'pointer', { mode: 'ambient' }), there.length ? ['mode ambient'] : []);
    assert.deepEqual(ask('cursor', 'pointer', { screen: 'ambient' }), [...there, 'mode ambient'], 'its own play is too big in any case');
    await runtime.destroy();
  }
});

test('the whole screen: what each mode has', async t => {
  const { runtime, ask } = await menu(t, { options: { mode: 'relaxed' } });
  const all = screen => Object.fromEntries(['parties', 'fights', 'bugs', 'evil', 'basketball'].map(what => [what, ask(null, what, { screen })]));
  const no = mode => [`mode ${mode}`];
  assert.deepEqual(all('ambient'), { parties: no('ambient'), fights: no('ambient'), bugs: no('ambient'), evil: no('ambient'), basketball: no('ambient') });
  assert.deepEqual(all(), { parties: no('relaxed'), fights: no('relaxed'), bugs: no('relaxed'), evil: no('relaxed'), basketball: [] });
  assert.deepEqual(all('lively'), { parties: [], fights: [], bugs: [], evil: no('lively'), basketball: [] });
  assert.deepEqual(all('wild'), { parties: [], fights: [], bugs: [], evil: [], basketball: [] });
  runtime.setOptions({ events: { parties: false } });
  assert.deepEqual([ask(null, 'parties'), ask(null, 'parties', { screen: 'wild' })], [['everyone', 'mode relaxed'], ['everyone']]);
  await runtime.destroy();
  // A host can say that they never get together.
  const alone = await menu(t, { options: { mode: 'wild', gatherings: 'never' } });
  assert.deepEqual(['parties', 'fights', 'evil', 'basketball', 'bugs'].map(what => alone.ask(null, what)), [['everyone'], ['everyone'], ['everyone'], ['everyone'], []]);
});

test('no answer for what can\'t be said', async t => {
  const { ask } = await menu(t);
  for (const what of [['nobody', 'walk'], ['bit', 'warcry'], ['bit', 'nothing'], [null, 'warcry'], ['ghost', 'bed'], ['bit', 'basketball'], ['bit', null], ['bit'], [null], ['bit', 'walk', { screen: 'loud' }], ['bit', 'walk', { mode: 'loud' }]]) assert.equal(ask(...what), null, String(what));
});

test('without a mode only the switches count, and one whose moves aren\'t here has no answer', async t => {
  const catalog = [{ id: 'cat', name: 'Cat' }, { id: 'bit', name: 'Bit' }];
  const runtime = await createRuntime({ canvas: new PaintedCanvas(), designs: { bit: designs.bit }, catalog, load: async list => Object.fromEntries(list.map(id => [id, designs[id]])),
    world: { snapshot: () => ({ viewport: { width: 320, height: 200 }, surfaces: [], occluders: [] }) }, options: { companions: [], events: { fights: false } } });
  t.after(() => runtime.destroy());
  const ask = (...what) => said(runtime.inspect.whyNot(...what));
  assert.deepEqual([ask('bit', 'fight.duel'), ask('bit', 'party.join'), ask('bit', 'fight.evil', { mode: 'ambient', screen: 'ambient' }), ask('bit', 'weather')], [['everyone'], [], ['one'], null]);
  assert.deepEqual([ask('bit', 'walk', { mode: 'still' }), ask('bit', 'walk', { mode: 'wild' }), ask('bit', 'walk')], [['still'], [], []]);
  runtime.setCompanion('bit', { activity: 'still' });
  assert.deepEqual([ask('bit', 'walk'), ask('bit', 'walk', { mode: 'wild' }), ask('bit', 'walk', { mode: null })], [['still'], ['still'], []]);
  await runtime.ready(['cat'], { moves: false });
  assert.equal(ask('cat', 'walk'), null);
  await runtime.ready(['cat']);
  assert.deepEqual(ask('cat', 'walk'), []);
});

test('an animation that somebody drew goes by its size, or by its moment', async t => {
  for (const [as, wide, want] of [
    ['idle', 0, [[], []]], ['idle', 36, [['mode ambient'], []]], ['travel', 0, [[], []]],
    ['dance', 0, [['mode ambient'], ['mode relaxed']]], ['fight', 0, [['mode ambient'], ['mode relaxed']]],
  ]) {
    const id = 'my-robin0000001', drawn = structuredClone(withRound(as, 200)), what = `${id}.${drawn.plays[0].id}`;
    Object.assign(drawn.plays[0], as === 'fight' && { hit: 1 }, as === 'idle' && { times: 1 });
    if (wide) for (const [look, one] of Object.entries(drawn.body.variants)) if (look.startsWith('my-')) one.art = one.art.map(row => row[0].repeat(wide / 2) + row + row[0].repeat(wide / 2));
    const { design } = cleanDesign(drawn);
    assert.equal(design.plays?.length, 1, as);
    const made = await startLive({ designs: { bit: designs.bit, [id]: withPlays({ ...design, id }) }, options: { alive: false, companions: ['bit'], mode: 'lively' } });
    try {
      const ask = screen => said(made.runtime.inspect.whyNot(id, what, { screen }));
      assert.deepEqual([ask('ambient'), ask('relaxed')], want, `${as} ${wide}`);
      assert.deepEqual(ask('lively'), []);
      made.runtime.setCompanion(id, { does: { [what]: false } });
      assert.deepEqual(ask('lively'), ['one']);
      // With a skin that its pictures don't go with it can't be measured.
      const { look } = made.all[id], own = made.all[id].design;
      made.all[id].look = { ...look, design: { ...own, body: { ...own.body, variants: {} } } };
      assert.deepEqual(ask('lively'), null);
      made.all[id].look = look;
    } finally { await made.stop(); }
  }
});

test('ways to travel: short trips and falls count too', async t => {
  const { runtime, all, ask } = await menu(t, { options: { mode: 'ambient' } });
  // Who has no legs goes its own way also when it isn't far, and so does a player skin that needs only a block or two.
  for (const [id, way] of [['ghost', 'waft'], ['spark', 'shootingstar'], ['skin-gardener', 'playerbridge']]) {
    assert.ok(louder(sizeOf(all[id], { id: way }), 'small') && wayDown(all[id]) !== way && readyTravel(all[id].design).includes(way), `${id} ${way} is what this is about`);
    assert.deepEqual(ask(id, way), [], `${id} ${way}`);
  }

  await runtime.destroy();
  // General ones, for one that somebody made. The parachute is for falls, and those come in every mode; in Relaxed the jetpack
  // brings it back up when it was on the floor for long, and with that switched off the hook does. In Ambient it goes up in steps, with neither.
  const id = 'my-robin0000001', { plays, does, ...drawn } = withRound('dance', 200);
  const made = { ...drawn, id, moves: { ...drawn.moves, travel: [] } };
  const w = await startLive({ designs: { [id]: made }, surfaces: [{ ...WINDOW, y: 200 }], options: { companions: [id], mode: 'ambient' } });
  try {
    const its = (way, screen) => said(w.runtime.inspect.whyNot(id, way, { screen }));
    assert.deepEqual(['jetpack', 'hook', 'parachute'].map(way => its(way)), [['mode ambient'], ['mode ambient'], []]);
    assert.deepEqual(['jetpack', 'hook'].map(way => its(way, 'relaxed')), [[], ['mode relaxed']]);
    w.runtime.setCompanion(id, { does: { jetpack: false, wormhole: false } });
    assert.deepEqual(['jetpack', 'hook'].map(way => its(way, 'relaxed')), [['one'], []]);
    const me = w.all[id];
    assert.ok(await w.until(() => me.idle && me.anchor));
    arrive(me, { ledge: discoverLedges().find(ledge => ledge.id === WINDOW.id), dx: 400, rest: 'stand' });
    await w.step();
    w.screen.surfaces = [];
    assert.ok(await w.until(() => me.chute > 0), 'it comes down under its parachute');
    assert.deepEqual(w.errors, []);
  } finally { await w.stop(); }
});

test('the way everybody takes back up from the floor counts as there in Ambient (a step of its own) and Relaxed', async () => {
  const seen = new Set();
  for (let i = 0; i < ids.length; i += 5) {
    const group = ids.slice(i, i + 5), w = await live(group, { size: 3, options: { mode: 'ambient' }, surfaces: [{ ...WINDOW, y: 300 }] });
    try {
      await w.until(() => group.every(id => w.me(id).idle));
      group.forEach((id, k) => w.place(id, 'floor', 200 + k * 260));
      await w.frame();
      for (const id of group) for (const mode of ['ambient', 'relaxed']) {
        w.me(id).mode = mode;
        const name = mode === 'relaxed' ? trips.compare(w.me(id), 'back').best.name
          : readyTravel(w.me(id).design).find(way => can(w.me(id), way) && ability(way)?.travel && !ability(way).down && smallWay(way));
        if (!name) continue;
        const answer = said(w.runtime.inspect.whyNot(id, name));
        if (answer) { assert.deepEqual(answer, [], `${id} ${name} ${mode}`); seen.add(`${id} ${name}`); }
      }
      assert.deepEqual(w.errors, []);
    } finally { await w.close(); }
  }
  assert.ok(seen.size > 30, `${seen.size} go a way of their own`);
});
