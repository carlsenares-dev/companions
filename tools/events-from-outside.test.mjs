// What is switched for everyone at once: parties, fights, bugs and turning evil. Written from what is promised, without a look at how
// it's done: the table for every companion, a companion's own choices beside it, saving and starting again, what was saved before
// there were such switches, broken values, and what has no switch any more.
//   node --test tools/events-from-outside.test.mjs          (SEEDS=40 STEPS=400 FIRST=100 for more, others)
import { app, browser, byChance, closeLeft, EVENT_OF, EVENTS, HABITS, open, should, SHOWN, usually } from './lib/events-outside.mjs';   // (first: it brings what the engine needs of a page)
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { design, startLive } from './live-runtime.mjs';
import { actionsFor, attackMoves, attacksOn, can, hasSwitch } from '../engine/catalog.js';
import { turn } from '../ui/turn.js';
import { asChosen } from '../engine/settings.js';
import { duelOn } from '../engine/duel.js';
import { partyOn } from '../engine/party.js';
import { markedMoments } from './lib/marked-plays.mjs';

const SEEDS = Number(process.env.SEEDS ?? 8), STEPS = Number(process.env.STEPS ?? 160), FIRST = Number(process.env.FIRST ?? 1);
const EVERYONE = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url)));
const THREE = [undefined, true, false], everyone = () => Object.fromEntries(EVERYONE.map(id => [id, design(id)]));
const given = own => Object.fromEntries(Object.entries(own).filter(([, on]) => on !== undefined));
const ownOf = (kept, id) => JSON.parse(kept.get(`companion.${id}`)).does;

afterEach(closeLeft);
async function live(options, run) {
  const its = await startLive({ ...options, options: { gatherings: 'never', companions: [], ...options.options } });
  try { await run(its); assert.deepEqual(its.errors, []); } finally { await its.stop(); }
}

// A press on the switch everybody shares, as a menu does it: off is false. On, the value goes, and it's true only if then still
// nobody on the screen would do it.
function pressForEveryone(runtime, event, on) {
  const { [event]: _, ...events } = runtime.getOptions().events, set = more => runtime.setOptions({ events: { ...events, ...more } });
  if (!on) return set({ [event]: false });
  set({});
  if (!showsOn(runtime, event)) set({ [event]: true });
}
const showsOn = (runtime, event) => runtime.getOptions().companions.some(id => runtime.isReady(id) && can(runtime.inspect.all[id], SHOWN[event]));

// ---------- the table ----------
test('for every companion and every habit: off for everyone wins, then its own switch, then on for everyone, then what it does anyway', () => live({ designs: everyone() }, ({ runtime, all }) => {
  const wrong = [];
  let looked = 0;
  for (const own of THREE) {
    for (const id of EVERYONE) runtime.setCompanion(id, { does: given(Object.fromEntries(HABITS.map(habit => [habit, own]))) });
    for (const event of THREE) {
      runtime.setOptions({ events: given(Object.fromEntries(EVENTS.map(name => [name, event]))) });
      for (const id of EVERYONE) for (const habit of HABITS) {
        const is = can(all[id], habit), expected = should(event, own, usually(design(id), habit));
        looked++;
        if (is !== expected) wrong.push(`${id} ${habit}: everyone ${event}, own ${own}: ${is}`);
        if (can(asChosen(all[id]), habit) !== expected) wrong.push(`${id} ${habit}: everyone ${event}, own ${own}: its page says otherwise`);
      }
    }
  }
  assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length} of ${looked}`);
}));

test('the four don’t touch each other, nor anything else that somebody does', () => live({ designs: everyone() }, ({ runtime, all }) => {
  const { one, random } = byChance('each its own'), others = Object.fromEntries(EVERYONE.map(id => [id, actionsFor(design(id)).map(action => action.id).filter(id => !Object.hasOwn(EVENT_OF, id))]));
  const before = Object.fromEntries(EVERYONE.map(id => [id, others[id].map(action => can(all[id], action))]));
  const own = Object.fromEntries(EVERYONE.map(id => [id, Object.fromEntries(HABITS.map(habit => [habit, one(THREE)]))]));
  for (const id of EVERYONE) runtime.setCompanion(id, { does: given(own[id]) });
  for (let round = 0; round < 25; round++) {
    const events = Object.fromEntries(EVENTS.map(event => [event, one(THREE)]));
    runtime.setOptions({ events: given(events) });
    for (const id of EVERYONE) {
      for (const habit of HABITS) assert.equal(can(all[id], habit), should(events[EVENT_OF[habit]], own[id][habit], usually(design(id), habit)), `${id} ${habit}, ${JSON.stringify({ events, own: own[id] })}`);
      if (random() < 0.2) assert.deepEqual(others[id].map(action => can(all[id], action)), before[id], `${id}, ${JSON.stringify(events)}`);
    }
  }
}));

test('only Clawd and Spotify throw a party by themselves, everybody joins one, and nobody turns evil by itself', () => live({ designs: everyone() }, ({ all }) => {
  const who = habit => EVERYONE.filter(id => can(all[id], habit));
  assert.deepEqual(who('party.host').sort(), ['clawd', 'spotify']);
  assert.deepEqual(who('fight.evil'), []);
  for (const habit of ['party.join', 'fight.duel', 'pests']) assert.deepEqual(who(habit), EVERYONE, habit);
}));

test('what a page wants of somebody for a while stands in the place of their own switch, and off for everyone wins over it, too', () => live({ designs: { bit: design('bit'), clawd: design('clawd') } }, ({ runtime, all }) => {
  for (const id of ['bit', 'clawd']) for (const habit of HABITS) for (const own of THREE) for (const event of THREE) for (const wish of THREE) {
    runtime.forNow(id, null);
    runtime.setCompanion(id, { does: given({ [habit]: own }) });
    runtime.setOptions({ events: given({ [EVENT_OF[habit]]: event }) });
    runtime.forNow(id, { does: given({ [habit]: wish }) });
    const said = `${id} ${habit}: everyone ${event}, own ${own}, the page ${wish}`;
    assert.equal(can(all[id], habit), should(event, wish ?? own, usually(design(id), habit)), said);
    assert.equal(can(asChosen(all[id]), habit), should(event, own, usually(design(id), habit)), `${said}: its page in the menu`);
  }
}));

// ---------- the option ----------
test('the option is replaced as a whole, takes only true and false of the four, and gives a copy', () => live({ designs: { bit: design('bit') } }, ({ runtime, all, saved }) => {
  const now = () => runtime.getOptions().events;
  assert.deepEqual(now(), {});
  runtime.setOptions({ events: { parties: false, evil: true } });
  runtime.setOptions({ size: 4 });
  assert.deepEqual(now(), { parties: false, evil: true }, 'another option leaves them');
  runtime.setOptions({ events: { bugs: false } });
  assert.deepEqual([now(), JSON.parse(saved.get('events'))], [{ bugs: false }, { bugs: false }]);
  const mine = { fights: false };
  runtime.setOptions({ events: mine });
  mine.fights = true; mine.bugs = false;
  now().evil = true;
  assert.deepEqual([now(), can(all.bit, 'fight.duel'), can(all.bit, 'pests'), can(all.bit, 'fight.evil')], [{ fights: false }, false, true, false]);
  runtime.setOptions({ events: { fights: 0, bugs: 'false', evil: null, parties: undefined, pests: false, 'fight.duel': false, naps: false } });
  assert.deepEqual([now(), HABITS.map(habit => can(all.bit, habit))], [{}, HABITS.map(habit => usually(design('bit'), habit))]);
  runtime.setOptions({ events: { fights: false } });
  runtime.setOptions({ events: {} });
  assert.deepEqual([now(), JSON.parse(saved.get('events'))], [{}, {}]);
}));

test('a host’s own events win at the start and aren’t saved', async () => {
  const saved = { events: '{"bugs":false}' };
  await live({ designs: { bit: design('bit') }, saved, options: { events: { fights: false } } }, ({ runtime, all, saved: kept }) => {
    assert.deepEqual([runtime.getOptions().events, can(all.bit, 'pests'), can(all.bit, 'fight.duel'), kept.get('events')], [{ fights: false }, true, false, saved.events]);
  });
});

test('one start leaves nothing for the next: another page with nothing saved has nobody switched off', async () => {
  await live({ designs: { bit: design('bit') } }, ({ runtime }) => { runtime.setOptions({ events: { parties: true, fights: false, bugs: false, evil: true } }); });
  await live({ designs: { bit: design('bit') } }, ({ runtime, all }) => { assert.deepEqual([runtime.getOptions().events, HABITS.map(habit => can(all.bit, habit))], [{}, HABITS.map(habit => usually(design('bit'), habit))]); });
});

// ---------- the switch for everyone ----------
test('parties and evil, pressed on: with Clawd there he throws them, without him anybody, also when he is back', () => live({ designs: { clawd: design('clawd'), bit: design('bit'), duck: design('duck') }, options: { companions: ['clawd', 'bit'] } }, async ({ runtime, all, step }) => {
  const hosts = () => ['clawd', 'bit', 'duck'].filter(id => can(all[id], 'party.host'));
  await step(2);
  assert.equal(showsOn(runtime, 'parties'), true);
  pressForEveryone(runtime, 'parties', false);
  assert.deepEqual([showsOn(runtime, 'parties'), hosts(), can(all.bit, 'party.join')], [false, [], false], 'off stops both, throwing one and joining');
  pressForEveryone(runtime, 'parties', true);
  assert.deepEqual([runtime.getOptions().events, hosts(), can(all.bit, 'party.join')], [{}, ['clawd'], true]);
  runtime.setOnScreen('clawd', false);
  await step(2);
  assert.equal(showsOn(runtime, 'parties'), false, 'nobody there throws one');
  pressForEveryone(runtime, 'parties', true);
  assert.deepEqual([runtime.getOptions().events, hosts()], [{ parties: true }, ['clawd', 'bit', 'duck']]);
  runtime.setOnScreen('clawd', true);
  await step(2);
  assert.deepEqual(hosts(), ['clawd', 'bit', 'duck']);
  // Nobody is evil by itself: the first press on is for everybody, unless somebody there was allowed to.
  assert.equal(showsOn(runtime, 'evil'), false);
  runtime.setCompanion('bit', { does: { 'fight.evil': true } });
  assert.equal(showsOn(runtime, 'evil'), true);
  pressForEveryone(runtime, 'evil', false);
  assert.equal(can(all.bit, 'fight.evil'), false);
  pressForEveryone(runtime, 'evil', true);
  assert.deepEqual([runtime.getOptions().events, ['clawd', 'bit', 'duck'].filter(id => can(all[id], 'fight.evil'))], [{ parties: true }, ['bit']]);
  runtime.setCompanion('bit', { does: {} });
  pressForEveryone(runtime, 'evil', true);
  assert.deepEqual([runtime.getOptions().events, ['clawd', 'bit', 'duck'].filter(id => can(all[id], 'fight.evil'))], [{ parties: true, evil: true }, ['clawd', 'bit', 'duck']]);
}));

test('fights and bugs, off and on and off with companions coming and going: always the one or the other for all', () => live({ designs: { ares: design('ares'), bit: design('bit'), tux: design('tux') }, options: { companions: ['bit'] } }, async ({ runtime, all, step }) => {
  const { one, yes } = byChance('coming and going');
  for (let i = 0; i < 60; i++) {
    const event = one(['fights', 'bugs']), on = yes(), who = one(['ares', 'tux']);
    pressForEveryone(runtime, event, on);
    assert.equal(showsOn(runtime, event), on);
    for (const me of Object.values(all)) assert.equal(can(me, SHOWN[event]), on, me.design.id);
    await runtime.setOnScreen(who, yes());
    await step(1);
  }
  assert.ok(['fights', 'bugs'].every(event => runtime.getOptions().events[event] !== true), 'they never need it');
}));

test('when everybody there has it off by their own choice, on for everyone changes nothing', () => live({ designs: { ares: design('ares'), bit: design('bit') }, options: { companions: ['ares', 'bit'] } }, async ({ runtime, all, step }) => {
  await step(2);
  for (const event of EVENTS) {
    const habit = SHOWN[event];
    for (const id of ['ares', 'bit']) runtime.setCompanion(id, { does: { [habit]: false } });
    pressForEveryone(runtime, event, true);
    assert.deepEqual([showsOn(runtime, event), can(all.ares, habit), can(all.bit, habit)], [false, false, false], event);
  }
}));

// ---------- a companion's own page ----------
test('a press on its own page: off stays off when everyone is switched on, and back to what it would do anyway the choice goes', () => live({ designs: everyone() }, ({ runtime, all }) => {
  const press = (id, habit, on) => { const does = { ...runtime.getCompanion(id).does }; turn(all[id].design, does, habit, on); runtime.setCompanion(id, { does }); return runtime.getCompanion(id).does; };
  for (const id of ['bit', 'clawd', 'spotify', 'ares', 'qubit']) for (const habit of HABITS) for (const event of [undefined, true]) {
    const usual = usually(design(id), habit), without = should(event, undefined, usual), said = `${id} ${habit}, everyone ${event}`;
    runtime.setCompanion(id, { does: {} });
    runtime.setOptions({ events: given({ [EVENT_OF[habit]]: event }) });
    assert.deepEqual([press(id, habit, !without), can(all[id], habit)], [{ [habit]: !without }, !without], said);
    for (const other of THREE) {
      runtime.setOptions({ events: given({ [EVENT_OF[habit]]: other }) });
      assert.equal(can(all[id], habit), other === false ? false : !without, `${said}, then everyone ${other}`);
    }
    runtime.setOptions({ events: given({ [EVENT_OF[habit]]: event }) });
    assert.deepEqual([press(id, habit, without), can(all[id], habit)], [{}, without], `${said}, pressed back`);
  }
}));

// ---------- starting again ----------
for (const host of [browser, app]) test(`what somebody has off that is off anyway is kept, over many starts, and stays off when everyone goes on (${host().name})`, async () => {
  const its = host(), all = ['bit', 'clawd', 'duck'], off = Object.fromEntries(HABITS.map(habit => [habit, false]));
  let page = await open(its, { all, screen: ['bit'] });
  page.runtime.setCompanion('bit', { does: off });
  assert.deepEqual(page.runtime.getCompanion('bit').does, off);
  for (let start = 0; start < 5; start++) {
    await page.close();
    assert.deepEqual(ownOf(its.kept, 'bit'), off, `saved before start ${start + 1}`);
    page = await open(its, { all, screen: ['bit', 'duck'] });
    assert.deepEqual(page.runtime.getOptions().events, start ? { parties: true, fights: true, bugs: true, evil: true } : {});
    assert.deepEqual(page.runtime.getCompanion('bit').does, off, `after start ${start + 1}`);
    page.runtime.setOptions({ events: { parties: true, fights: true, bugs: true, evil: true } });
    for (const habit of HABITS) assert.deepEqual([can(page.me('bit'), habit), can(page.me('duck'), habit)], [false, true], habit);
    page.runtime.setCompanion('bit', { skin: start % 2 ? 'gold' : 'original', size: start % 3 - 1 });      // (something else, which saves all of it)
  }
  await page.close();
});

test('in the app: what another window switches counts here at once and isn’t lost at the next start', async () => {
  const its = app(), all = ['bit', 'clawd'];
  let page = await open(its, { all, screen: all });
  for (const events of [{ bugs: false }, { bugs: false, evil: true }, { parties: false, evil: true }, {}, { fights: false }]) {
    page.hears('events', JSON.stringify(events));
    assert.deepEqual(page.runtime.getOptions().events, events);
    for (const id of all) for (const habit of HABITS) assert.equal(can(page.me(id), habit), should(events[EVENT_OF[habit]], undefined, usually(design(id), habit)), `${id} ${habit}`);
    await page.close();
    assert.equal(its.kept.get('events'), JSON.stringify(events), 'nothing else came back');
    page = await open(its, { all, screen: all });
    assert.deepEqual(page.runtime.getOptions().events, events);
  }
  await page.close();
});

// ---------- all of it by chance ----------
// Presses on the switches for everyone and on companions' own pages, companions coming and going, designs that arrive before their
// moves, other settings, other windows, and a new start every now and then, against what should be so by the table. After each:
// every companion that is here does just that, and what is saved says it.
const CAST = ['clawd', 'spotify', 'bit', 'ares', 'raccoon', 'hermes', 'tux'];

async function chances(host, seed) {
  const its = host(), { one, yes, some } = byChance(`${its.name} ${seed}`), trail = [], designs = Object.fromEntries(CAST.map(id => [id, design(id)]));
  const own = Object.fromEntries(CAST.map(id => [id, {}])), attacksOff = Object.fromEntries(CAST.map(id => [id, new Set()])), chosen = new Set();       // (chosen: something of theirs was saved)
  const attacks = {};                                         // a companion's id -> its attacks, once they were here
  let events = {}, screen = some(CAST, 0.4), page = null;
  const begin = async () => { page = await open(its, { all: CAST, screen, here: CAST.filter(id => screen.includes(id) || yes(0.3)), seed: `${seed} ${trail.length}` }); };
  const here = () => CAST.filter(id => page.runtime.isReady(id, { moves: false })), ready = () => CAST.filter(id => page.runtime.isReady(id));
  const change = (id, does) => { page.runtime.setCompanion(id, { does }); chosen.add(id); };
  const does = id => ({ ...page.runtime.getCompanion(id).does });
  const set = (id, habit, on) => { if (on === undefined) delete own[id][habit]; else own[id][habit] = on; };
  const written = (id, habit, on) => { const now = does(id); if (on === undefined) delete now[habit]; else now[habit] = on; return now; };

  const ways = {
    'for everyone': () => {
      const event = one(EVENTS), there = page.runtime.getOptions().companions.filter(id => page.runtime.isReady(id));
      if (!there.length) return null;
      const on = !there.some(id => should(events[event], own[id][SHOWN[event]], usually(designs[id], SHOWN[event])));
      pressForEveryone(page.runtime, event, on);
      const { [event]: _, ...rest } = events;
      events = !on ? { ...rest, [event]: false } : there.some(id => should(undefined, own[id][SHOWN[event]], usually(designs[id], SHOWN[event]))) ? rest : { ...rest, [event]: true };
      return `${event} ${on ? 'on' : 'off'}`;
    },
    'its own page': () => {
      const id = one(ready()), habit = one(HABITS), event = events[EVENT_OF[habit]];
      if (!id || event === false) return null;                 // (locked then)
      const usual = usually(designs[id], habit), on = !should(event, own[id][habit], usual), now = does(id);
      turn(page.me(id).design, now, habit, on);
      change(id, now);
      set(id, habit, on === should(event, undefined, usual) ? undefined : on);
      return `${id} ${habit} ${on}`;
    },
    'its settings, all of them': () => { const id = one(here()), habit = one(HABITS), on = one(THREE); if (!id) return null; change(id, written(id, habit, on)); set(id, habit, on); return `${id} ${habit} ${on}`; },
    'an attack': () => {
      const id = one(ready().filter(id => attackMoves(page.me(id).design).length));
      if (!id) return null;
      const attack = one(attackMoves(page.me(id).design)).id, on = attacksOff[id].has(attack), now = does(id);
      turn(page.me(id).design, now, attack, on);
      change(id, now);
      if (on) attacksOff[id].delete(attack); else attacksOff[id].add(attack);
      return `${id} ${attack} ${on}`;
    },
    'something else of it': () => { const id = one(here()); if (!id) return null; const skin = one(['gold', 'original']); page.runtime.setCompanion(id, { skin, size: one([-1, 0, 1]) }); chosen.add(id); return `${id} ${skin}`; },
    'on or off the screen': () => { const id = one(CAST), on = !screen.includes(id); screen = on ? [...screen, id] : screen.filter(other => other !== id); Promise.resolve(page.runtime.setOnScreen(id, on)).catch(() => {}); return `${id} ${on}`; },
    'is asked for': () => { const id = one(CAST), moves = yes(); page.runtime.ready([id], { moves }).catch(() => {}); return `${id}${moves ? '' : ', without its moves'}`; },
    'arrives': () => { if (!page.waiting.length) return null; const [it] = page.waiting.splice(Math.floor(page.waiting.length * (yes() ? 0 : 0.99)), 1); it.arrive(); return `${it.ids}${it.moves ? '' : ', without its moves'}`; },
    'another window': () => {
      if (!page.hears) return null;
      if (yes()) { events = given(Object.fromEntries(EVENTS.map(event => [event, one(THREE)]))); page.hears('events', JSON.stringify(events)); return JSON.stringify(events); }
      const id = one(here().filter(id => its.kept.has(`companion.${id}`))), habit = one(HABITS), on = one([true, false]);
      if (!id) return null;
      const saved = JSON.parse(its.kept.get(`companion.${id}`));
      page.hears(`companion.${id}`, JSON.stringify({ ...saved, does: { ...saved.does, [habit]: on } }));
      set(id, habit, on);
      return `${id} ${habit} ${on}`;
    },
    'time goes by': async () => { await page.step(6); return ''; },
    'starts again': async () => { if (yes(0.4)) return null; await page.close(); await begin(); return `with ${ready()}`; },
  };

  const look = async () => {
    assert.deepEqual(page.runtime.getOptions().events, events, 'the events');
    for (const id of here()) {
      const me = page.me(id), now = does(id);
      for (const habit of HABITS) {
        assert.equal(can(me, habit), should(events[EVENT_OF[habit]], own[id][habit], usually(designs[id], habit)), `${id} ${habit}`);
        if (own[id][habit] === false) assert.equal(now[habit], false, `${id}: its own off for ${habit}`);
      }
      for (const attack of attacksOff[id]) assert.equal(now[attack], attackMoves(me.design).length ? false : undefined, `${id}: its own off for ${attack}`);
      assert.deepEqual(Object.keys(now).filter(key => key.startsWith('attack.') && !attacksOff[id].has(key)), [], `${id}: attacks nobody switched off`);
      if (!page.runtime.isReady(id)) continue;
      attacks[id] ??= attackMoves(me.design).map(attack => attack.id);
      if (attacks[id].length && attacksOff[id].size < attacks[id].length) for (const attack of attacks[id]) assert.equal(can(me, attack), !attacksOff[id].has(attack), `${id} ${attack}`);
    }
    await page.sent();
    if (Object.keys(events).length || its.kept.has('events')) assert.deepEqual(JSON.parse(its.kept.get('events')), events, 'what is saved of the events');
    for (const id of chosen) {
      const saved = ownOf(its.kept, id), off = [...HABITS.filter(habit => own[id][habit] === false), ...attacksOff[id]].sort();
      assert.deepEqual(Object.keys(saved).filter(key => saved[key] === false).sort(), off, `${id}: what is saved as off`);
    }
  };

  await begin();
  try {
    for (let i = 0; i < STEPS; i++) {
      const way = one(Object.keys(ways)), what = await ways[way]();
      if (what === null) continue;
      trail.push(`${way}: ${what}`);
      await page.step(1);
      await look();
      assert.deepEqual(page.errors, []);
    }
    for (const way of ['starts again', 'its settings, all of them', 'for everyone']) assert.ok(STEPS < 100 || trail.some(line => line.startsWith(way)), `never: ${way}`);
  } catch (error) {
    throw new Error(`seed ${seed}, after ${trail.length} steps: ${error.message}\n  ${trail.slice(-12).join('\n  ')}`, { cause: error });
  } finally { await page.close(); }
}
for (const host of [browser, app]) test(`by chance, against the table (${host().name})`, async () => { for (let seed = FIRST; seed < FIRST + SEEDS; seed++) await chances(host, seed); });

// ---------- what was saved before ----------
test('switches that were saved before there was one for everyone count as they did, for every companion', async () => {
  const { one, yes } = byChance('saved before'), usual = {}, own = {};
  await live({ designs: everyone() }, ({ all }) => { for (const id of EVERYONE) usual[id] = Object.fromEntries(actionsFor(all[id].design).map(action => [action.id, can(all[id], action.id)])); });
  for (const id of EVERYONE) own[id] = Object.fromEntries(Object.keys(usual[id]).filter(() => yes(0.6)).map(action => [action, one([true, false])]));
  const saved = Object.fromEntries(EVERYONE.map(id => [`companion.${id}`, JSON.stringify({ skin: 'original', size: 0, activity: null, does: own[id] })]));
  await live({ designs: everyone(), saved }, ({ runtime, all }) => {
    const wrong = [];
    assert.deepEqual(runtime.getOptions().events, {});
    for (const id of EVERYONE) for (const [action, was] of Object.entries(usual[id])) {
      const expected = hasSwitch(action) ? own[id][action] ?? was : was;
      if (can(all[id], action) !== expected) wrong.push(`${id} ${action}: saved ${own[id][action]}, usually ${was}, now ${!expected}`);
    }
    assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length} in all`);
  });
});

function savedMap(text, field) {
  try {
    const saved = JSON.parse(text), map = field ? saved?.[field] : saved;
    if (map && typeof map === 'object' && !Array.isArray(map)) return map;
  } catch { /* not JSON */ }
  return {};
}

test('the events, saved broken: what is true or false counts, the rest is as if nobody had pressed it, and the next press saves it whole', async () => {
  const cases = [['', {}], ['{', {}], ['null', {}], ['true', {}], ['false', {}], ['0', {}], ['"bugs"', {}], ['[]', {}], ['[false,false,false,false]', {}], ['undefined', {}], ['[object Object]', {}],
    ['{"bugs":"no"}', {}], ['{"bugs":0,"fights":null,"evil":1,"parties":"true"}', {}], ['{"bugs":{"on":false}}', {}], ['{"fights":false,"bugs":"false","dances":false}', { fights: false }],
    ['{"pests":false,"fight.duel":false}', {}], ['{"__proto__":{"bugs":false},"evil":true}', { evil: true }], ['{"constructor":false,"toString":true}', {}], [' {"parties" : false}\n', { parties: false }], ['x'.repeat(20000), {}]];
  for (const host of [browser, app]) for (const [text, events] of cases) {
    const its = host({ events: text }), page = await open(its, { all: ['bit', 'clawd'], screen: ['bit'] }), said = `${its.name}: ${text.slice(0, 60)}`;
    assert.deepEqual({ ...page.runtime.getOptions().events }, events, said);
    for (const id of ['bit', 'clawd']) for (const habit of HABITS) assert.equal(can(page.me(id), habit), should(events[EVENT_OF[habit]], undefined, usually(design(id), habit)), `${said}: ${id} ${habit}`);
    pressForEveryone(page.runtime, 'bugs', false);
    await page.step(2);
    await page.close();
    assert.deepEqual(JSON.parse(its.kept.get('events')), { ...savedMap(text), bugs: false }, said);
  }
});

test('a companion, saved broken: it is here, only true and false are choices, and the next change saves it whole', async () => {
  const cases = [['{', {}], ['null', {}], ['[]', {}], ['7', {}], ['{"does":null}', {}], ['{"does":[false]}', {}], ['{"does":"no"}', {}], ['{"does":7}', {}],
    ['{"does":{"pests":"no","fight.duel":0,"fight.evil":1,"party.host":null,"party.join":{}}}', {}], ['{"does":{"pests":false,"fight.duel":"false"}}', { pests: false }],
    ['{"does":{"attack.hoplite.thrust":"no","attack.hoplite.labrys":0,"attack.hoplite.warcry":null}}', {}], ['{"does":{"attack.hoplite.thrust":false,"attack.hoplite.labrys":0}}', { 'attack.hoplite.thrust': false }],
    ['{"does":{"attack.hoplite":false,"attack.":false,"attack":false,"attack.gorgon.tailslam":false,"attack.hoplite.nothing":false,"attack..thrust":false}}', {}]];
  for (const host of [browser, app]) for (const [text, own] of cases) {
    const its = host({ 'companion.ares': text }), page = await open(its, { all: ['ares', 'bit'], screen: ['ares'] }), said = `${its.name}: ${text}`, me = page.me('ares');
    for (const habit of HABITS) assert.equal(can(me, habit), own[habit] ?? usually(design('ares'), habit), `${said}: ${habit}`);
    for (const { id } of attackMoves(me.design)) assert.equal(can(me, id), own[id] ?? true, `${said}: ${id}`);
    assert.equal(attacksOn(me).length, attackMoves(me.design).length - Object.keys(own).filter(key => key.startsWith('attack.')).length, said);
    page.runtime.setCompanion('ares', { does: { ...page.runtime.getCompanion('ares').does, 'fight.evil': false } });
    await page.step(2);
    await page.close();
    assert.deepEqual(ownOf(its.kept, 'ares'), { ...savedMap(text, 'does'), 'fight.evil': false }, said);
  }
});

// ---------- what has no switch any more ----------
const READY = ['dance.bounce', 'dance.wave', 'dance.sway', 'dance.step', 'dance.turn', 'dance.jumpy'];

test('only naps, the ready dances and basketball have no switch; everything else keeps the one it had', () => {
  const without = new Set(), left = [];
  for (const id of EVERYONE) for (const action of actionsFor(design(id))) if (!hasSwitch(action.id)) { without.add(action.id); if (!/^(nap|dance\.\w+|basketball\.\w+)$/.test(action.id)) left.push(`${id} ${action.id}`); }
  assert.deepEqual(left, []);
  for (const action of ['nap', ...READY]) assert.ok(without.has(action), action);
  for (const action of [...HABITS, 'jetpack', 'hook', 'wormhole', 'skywindows', 'parachute', 'bed', 'pointer', 'think', 'attack.hoplite.thrust']) assert.equal(hasSwitch(action), true, action);
});

test('what was saved for naps and ready dances counts for nothing and stays saved; a page can still do without them for a while, whatever the person changes', async () => {
  const off = Object.fromEntries(['nap', ...READY].map(action => [action, false])), its = browser({ 'companion.bit': JSON.stringify({ does: { ...off, think: false } }) });
  for (let start = 0; start < 3; start++) {
    const page = await open(its, { all: ['bit'], screen: ['bit'] }), me = page.me('bit'), { runtime } = page, can7 = () => ['nap', ...READY].map(action => can(me, action));
    assert.deepEqual([can7(), can(me, 'think')], [Array(7).fill(true), false], `start ${start + 1}`);
    runtime.forNow('bit', { does: { nap: false, 'dance.wave': false } });
    const wished = ['nap', ...READY].map(action => !['nap', 'dance.wave'].includes(action));
    assert.deepEqual(can7(), wished);
    assert.equal(can(asChosen(me), 'nap'), true, 'the menu knows nothing of it');
    runtime.setCompanion('bit', { skin: 'gold' });
    runtime.setCompanion('bit', { does: { ...runtime.getCompanion('bit').does, chair: start % 2 === 0 } });
    runtime.setCompanion('bit', { does: { ...runtime.getCompanion('bit').does, nap: true } });
    runtime.setCompanion('bit', { does: { ...runtime.getCompanion('bit').does, nap: false } });
    assert.deepEqual(can7(), wished, 'and nothing the person changes ends it');
    runtime.setOptions({ events: { parties: true, bugs: true } });
    assert.deepEqual(can7(), wished);
    runtime.forNow('bit', null);
    assert.deepEqual(can7(), Array(7).fill(true));
    await page.step(3);
    await page.close();
    const saved = ownOf(its.kept, 'bit');
    for (const action of Object.keys(off)) assert.equal(saved[action], false, `${action} is still what was saved`);
  }
});

test('a dance somebody made keeps its switch, over a start as well', async () => {
  const { play, ...file } = markedMoments(design('bit')).dance, its = browser(), dance = `bit.${play.id}`;
  for (let start = 0; start < 3; start++) {
    const page = await open(its, { all: ['bit'], screen: ['bit'] });
    page.runtime.setOwn('bit', { animations: [{ ...file, play }] });
    await page.step(3);
    const me = page.me('bit');
    assert.equal(hasSwitch(dance), true);
    assert.equal(can(me, dance), start === 0, `start ${start + 1}`);
    assert.equal(can(me, 'dance.wave'), true);
    page.runtime.setCompanion('bit', { does: { [dance]: false, 'dance.wave': false } });
    assert.deepEqual([can(me, dance), can(me, 'dance.wave')], [false, true]);
    await page.close();
  }
});

// ---------- what they do by themselves ----------
// Four of them by chance, who may do everything by their own choice, for a minute; then the next four. A duel, a party and an
// evil spell are due all the time. Bugs come when they like, which is rare: in about one of five such groups. The number of the first
// group in which it happened, or null.
const DUE = { parties: 'playDue', fights: 'fightDue', evil: 'evilDue' };
const HAPPENS = { parties: () => partyOn(), fights: () => duelOn(), evil: its => its.cast.some(me => me.evil), bugs: its => [...its.runtime.inspect.props].some(prop => prop.kind === 'pest') };
async function happens(event, events, groups) {
  const may = JSON.stringify({ does: { 'fight.evil': true, 'party.host': true, 'party.join': true, pests: true } });
  for (let group = 1; group <= groups; group++) {
    const { one } = byChance(`group ${group}`), ids = new Set();
    while (ids.size < 4) ids.add(one(EVERYONE));
    const its = await startLive({ designs: Object.fromEntries([...ids].map(id => [id, design(id)])), saved: { ...Object.fromEntries([...ids].map(id => [`companion.${id}`, may])), events: JSON.stringify(events) },
      options: { companions: [...ids], activity: 'lively', gatherings: 'often' } });
    try {
      for (let frame = 0; frame < 1000; frame++) {
        if (DUE[event] && frame % 100 === 0) its.runtime.inspect.clocks[DUE[event]] = 0;
        await its.step(1, 60);
        if (HAPPENS[event](its)) return group;
      }
      assert.deepEqual(its.errors, [], [...ids].join());
    } finally { await its.stop(); }
  }
  return null;
}
for (const event of EVENTS) test(`by themselves, whatever each of them may do: ${event} while nobody has switched them off for everyone, and none once they are`, async () => {
  const first = await happens(event, {}, 40);
  assert.notEqual(first, null, 'they never came');
  assert.equal(await happens(event, { [event]: false }, Math.max(10, first * 2)), null);
});

test('a duel that is under way goes on to its end when fights are switched off, and Show me asks nobody', () => live({ designs: { bit: design('bit'), duck: design('duck') }, options: { companions: ['bit', 'duck'] } }, async ({ runtime, all, step, until }) => {
  await step(60);
  runtime.commands.startDuel(all.bit, all.duck);
  assert.ok(await until(() => duelOn()));
  await step(30);
  runtime.setOptions({ events: { fights: false, bugs: false } });
  await step(30);
  assert.ok(duelOn(), 'it isn’t cut off');
  assert.ok(await until(() => !duelOn(), 4000));
  assert.ok(await until(() => runtime.inspect.free(all.bit), 2000));
  let answer = null;
  runtime.showMe.play('bit', 'pests:bug').then(said => { answer = said; });
  assert.ok(await until(() => answer, 3000));
  assert.equal(answer.played, true);
}));
