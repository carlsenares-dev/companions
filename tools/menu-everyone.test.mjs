// The page Everyone (ui/menu/pages/everyone.js), read as the plain tree it is, with the real runtime behind it: what the switches of the
// events show and do, the size, the weather, the rows only a host has, and what is left when nobody is on the screen.
//   node --test tools/menu-everyone.test.mjs
import { designs, live } from './lib/live.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { makeCompanion } = await import('../engine/companion.js'), { can, canByDefault, possible } = await import('../engine/catalog.js'), { forAll } = await import('../engine/activity.js'), { applySettings, asChosen, goBy } = await import('../engine/settings.js');
const { SNOW_WEATHER } = await import('../engine/weather/snow.js'), { nextSnow } = await import('../engine/weather/showers.js'), { STRINGS } = await import('../ui/strings.js');
const { createChanges } = await import('../ui/menu/changes.js'), { createHistory } = await import('../ui/menu/history.js'), { createPlace } = await import('../ui/menu/place.js');
const { everyone } = await import('../ui/menu/pages/everyone.js'), { HABITS, eventNow, pressedTo, withEvent } = await import('../ui/menu/pages/everyone-events.js');
const { everySteps, inWords, lastsSteps, timesOf, withEvery, withLasts } = await import('../ui/menu/pages/everyone-snow.js'), { isAlways, ownTimes } = await import('../engine/weather-options.js'), { setLanguage } = await import('../engine/i18n.js');

// ---------- the events, without the page ----------
const make = (design, own = {}) => { const me = makeCompanion(typeof design === 'string' ? designs[design] : design, 4); applySettings(me, { does: own }); return me; };
const switched = (events, run) => { forAll.events = events; try { return run(); } finally { forAll.events = {}; } };
const press = (event, them, events) => withEvent(events, event, switched(events, () => pressedTo(event, them, events))), shows = (event, them, events) => switched(events, () => eventNow(event, them, events));

test('parties: Clawd’s own are on by themselves, off for everyone and on again; without him they are everybody’s', () => {
  const clawd = make('clawd'), bit = make('bit'), tux = make('tux');
  assert.deepEqual([canByDefault(clawd.design, HABITS.parties), canByDefault(bit.design, HABITS.parties)], [true, false], 'what this test starts from');
  let events = {};
  assert.deepEqual([shows('parties', [clawd, bit], events).on, shows('parties', [clawd, bit], events).who], [true, [clawd]]);
  events = press('parties', [clawd, bit], events);
  assert.deepEqual([events, shows('parties', [clawd, bit], events).on], [{ parties: false }, false]);
  events = press('parties', [clawd, bit], events);
  assert.deepEqual([events, shows('parties', [clawd, bit], events).who], [{}, [clawd]], 'nothing stands there any more, so nobody else throws any');
  events = press('parties', [bit, tux], events);
  assert.deepEqual([events, shows('parties', [bit, tux], events).who], [{ parties: true }, [bit, tux]]);
});

test('whoever has it switched off on its own page keeps that: when that is all of them, the switch says so and is locked', () => {
  const off = { 'fight.duel': false }, bit = make('bit', off), clawd = make('clawd', off), tux = make('tux');
  assert.deepEqual(shows('fights', [bit, clawd, tux], {}), { on: true, who: [tux], all: false, why: null });
  for (const events of [{}, { fights: true }]) assert.deepEqual([shows('fights', [bit, clawd], events).on, shows('fights', [bit, clawd], events).why], [false, 'own']);
  // Off for everyone as well, their own switches are locked, too. So that one can go, and is not turned into a true nobody asked for.
  assert.equal(shows('fights', [bit, clawd], { fights: false }).why, null);
  assert.deepEqual(press('fights', [bit, clawd], { fights: false, bugs: false }), { bugs: false });
});

test('nobody there who can: locked, also with nobody there at all', () => {
  const never = make({ ...designs.bit, moves: { ...designs.bit.moves, no: ['fight.duel'] } });
  for (const them of [[], [never]]) for (const events of [{}, { fights: true }, { fights: false }]) assert.deepEqual([shows('fights', them, events).on, shows('fights', them, events).why], [false, 'nobody']);
  assert.equal(shows('fights', [never, make('bit')], {}).why, null);
});

test('what a page wants of them for now is not what was chosen: the switch shows and turns what was', () => {
  const bit = make('bit'), tux = make('tux', { 'fight.duel': false });
  goBy(bit, { does: { 'fight.duel': false, 'fight.evil': true } });
  goBy(tux, { does: { 'fight.duel': true } });
  assert.deepEqual([can(bit, HABITS.fights), can(bit, HABITS.evil), can(tux, HABITS.fights)], [false, true, true], 'what this test starts from');
  assert.deepEqual([shows('fights', [bit, tux], {}).who, shows('evil', [bit, tux], {}).on, shows('fights', [tux], {}).why], [[bit], false, 'own']);
  assert.deepEqual([press('fights', [bit, tux], {}), press('evil', [bit, tux], {})], [{ fights: false }, { evil: true }]);
});

test('for any few on the screen, whatever is set: a press turns what is shown, changes nobody’s own switch and no other event', () => {
  const ids = Object.keys(designs), states = [undefined, true, false], seen = new Set();
  for (const [event, habit] of Object.entries(HABITS)) for (let i = 0; i < ids.length; i += 4) for (const a of states) for (const b of states) for (const forThem of states) {
    const them = [[ids[i], a], [ids[(i + 7) % ids.length], b]].map(([id, own]) => make(id, own === undefined ? {} : { [habit]: own })), others = Object.fromEntries(Object.keys(HABITS).filter(one => one !== event).map(one => [one, false]));
    const events = forThem === undefined ? others : { ...others, [event]: forThem }, now = shows(event, them, events), own = JSON.stringify(them.map(me => me.chosen.does)), said = `${event}, ${them.map(me => me.design.id)}: own ${[a, b]}, for everyone ${forThem}`;
    assert.equal(now.on, switched(events, () => them.some(me => can(asChosen(me), habit))), said);
    if (now.why) { assert.equal(now.on, false, said); seen.add(now.why); continue; }
    const next = press(event, them, events), after = shows(event, them, next), isOwn = them.filter(me => possible(me.design, habit)).every(me => me.chosen.does[habit] === false);
    assert.equal(after.on, isOwn ? false : !now.on, said);
    assert.deepEqual(withEvent(next, event, null), others, said);
    if (next[event] === true) assert.equal(shows(event, them, others).on, false, `${said}: true only where nobody would do it otherwise`);
    assert.equal(JSON.stringify(them.map(me => me.chosen.does)), own, said);
    seen.add(`${now.on} ${next[event]}`);
  }
  assert.deepEqual([...seen].sort(), ['false true', 'false undefined', 'own', 'true false']);
});

// ---------- the page ----------
async function begin(t, { ids = ['bit', 'clawd', 'tux'], hidden = false, snow = true, together = true, weather = () => import('../engine/weather/index.js'), settings = {}, lives = true, options = {} } = {}) {
  const saved = new Map(), world = await live(ids, { weather, options, storage: { get: key => saved.get(key) ?? null, set: (key, value) => { saved.set(key, String(value)); } } }), { runtime } = world, place = createPlace();
  t.after(() => world.close());
  const at = { hidden, stopped: [], played: [], snows: [], said: [], focused: [], shown: null, now: null, answer: { played: true, reason: null }, drawn: 0, revealed: [] }, laid = [], history = createHistory();
  const around = { onScreen: me => ({ on: runtime.inspect.cast.includes(me) || at.stopped.includes(me.design.id), waits: at.stopped.includes(me.design.id) }), notices: () => [] };
  const does = { place, runtime, around, has: { snow, together, animations: true }, host: { settings }, lives, isHidden: () => at.hidden, isNarrow: () => false, notices: () => [], unfinished: () => new Set(), redraw: () => { at.drawn++; }, say: text => at.said.push(text),
    onScreen: () => [...runtime.getOptions().companions, ...at.stopped], shows: what => { at.shown = what; }, snow: on => at.snows.push(on), goTo: key => at.focused.push(key), fold: key => place.fold(key), reveal: node => at.revealed.push(node), pop: key => { place.pop = key; }, lay: tree => laid.push(tree),
    play: async (id, key) => { at.played.push([id, key]); return at.answer; }, isPlaying: (id, key) => at.now?.[0] === id && at.now[1] === key };
  Object.assign(does, createChanges({ runtime, around, everyone: null, history, say: does.say, redraw: does.redraw }));
  place.go('everyone');
  const tree = () => { laid.length = 0; return everyone(place, does); }, on = key => every(tree(), props => props['data-focus'] === key)[0]?.props;
  // What a small menu has, and a pick from it, as a person does it.
  const menu = key => { on(key).onclick(); tree(); const items = every(laid[0], props => 'role' in props && props.role.startsWith('menuitem')); place.pop = null; return items; };
  const choose = (key, name) => { const item = menu(key).find(one => textOf(one.children[1]) === name); if (!item) throw new Error(`${key} has no ${name}`); item.props.onclick(); };
  return { world, runtime, does, place, at, tree, on, history, saved, now: () => runtime.getOptions(),
    row: key => every(tree(), props => props['data-line'] === key)[0], line: event => textOf(every(tree(), props => props['data-line'] === event)[0]),
    menu, choose,
    press(key) { const { onclick } = on(key); onclick?.({ stopPropagation() {}, currentTarget: { parentElement: { querySelectorAll: () => [] }, dataset: { section: key } } }); } };
}
function* inside(tree) { yield tree; for (const child of tree.children ?? []) yield* inside(child); }
const every = (tree, fits) => [...inside(tree)].filter(node => node.props && fits(node.props, node)), textOf = tree => (typeof tree === 'string' ? tree : (tree?.children ?? []).map(textOf).join(' ').trim());
const isOn = props => props['aria-checked'] === 'true';

test('pointer play can be stopped for everyone without changing the saved switch', async t => {
  const { runtime, press, now, does, on } = await begin(t, { ids: ['bit'] });
  runtime.setCompanion('bit', { does: { pointer: true } });
  press('event:pointer');
  assert.equal(now().events.pointer, false);
  assert.equal(runtime.getCompanion('bit').does.pointer, true);
  await does.undo();
  assert.equal(now().events.pointer, undefined);
  does.has.animations = false;
  assert.equal(on('event:pointer'), undefined);
});

test('an event’s switch is one Undo, and what somebody switched since stays', async t => {
  const { on, press, now, does, runtime, at } = await begin(t);
  assert.ok(isOn(on('event:fights')));
  press('event:fights');
  assert.deepEqual([now().events, isOn(on('event:fights'))], [{ fights: false }, false]);
  runtime.setOptions({ events: { ...now().events, bugs: false } });            // (another window)
  await does.undo();
  assert.deepEqual([now().events, at.said.at(-1)], [{ bugs: false }, 'Undone: Fights']);
  press('event:evil');
  assert.deepEqual(now().events, { bugs: false, evil: true });
  await does.undo();
  assert.deepEqual(now().events, { bugs: false });
});

test('the line beside a switch says what it is, or whose, when not all of them do it', async t => {
  const { line, press, runtime } = await begin(t);
  assert.match(line('parties'), /^Parties Thrown by Clawd$/);
  assert.match(line('fights'), /^Fights Two fight for fun$/);
  press('event:evil');
  assert.match(line('evil'), /One chases the others$/);
  runtime.setCompanion('tux', { does: { 'fight.evil': false } });
  assert.match(line('evil'), /Only Bit and Clawd$/);
  press('event:parties');
  assert.match(line('parties'), /They dance together$/, 'off, it says what it is');
});

for (const [together, first] of [[true, ['size', 'level', 'together', 'weather']], [false, ['size', 'level', 'weather']]]) test(`how often they get together ${together ? 'is set here' : 'has no line where the host says it itself'}`, async t => {
  const { tree } = await begin(t, { together });
  assert.deepEqual(every(tree(), props => props['data-focus']).slice(0, first.length).map(({ props }) => props['data-focus']), first);
});

test('with less motion asked everybody keeps still and the page says so, until they are let move or a level is chosen', async t => {
  const { choose, menu, press, line, runtime, saved, does, at, on, row } = await begin(t, { ids: ['bit', 'tux'], options: { reducedMotion: true } }), levels = () => ['bit', 'tux'].map(id => runtime.inspect.all[id].activity);
  runtime.setCompanion('tux', { activity: 'calm' });
  const now = () => [levels(), on('level')['aria-label'], isOn(on('letMove')), saved.get('activity') || null], still = [['still', 'calm'], 'Activity: Still', false, null];
  assert.deepEqual([...now(), saved.has('activity')], [...still, false]);
  assert.match(textOf(row('letMove')), /^Let them move Your device asks for less motion/);
  press('letMove');
  assert.deepEqual(now(), [[null, 'calm'], 'Activity: Normal', true, 'normal']);
  assert.ok(menu('level').every(one => textOf(one.children[1]) !== 'Still'), 'which is no level to choose for everybody');
  await does.undo();
  assert.deepEqual([now(), at.said.at(-1)], [still, 'Undone: Let them move']);
  choose('level', 'Normal');
  assert.deepEqual(now(), [[null, 'calm'], 'Activity: Normal', true, 'normal'], 'Normal is a choice, too');
  choose('level', 'Chill');
  press('letMove');
  assert.deepEqual(now(), still);
  await does.undo();
  assert.deepEqual(now(), [[null, 'calm'], 'Activity: Chill', true, 'chill'], 'the level there was, not just any');
  runtime.setOptions({ reducedMotion: false });
  assert.deepEqual([on('letMove'), on('level')['aria-label']], [undefined, 'Activity: Chill']);
});

test('undo of the first level anybody chooses leads back to no choice', async t => {
  const { choose, runtime, does, on } = await begin(t, { ids: ['bit'] });
  assert.equal(on('letMove'), undefined, 'nobody asked for less motion');
  choose('level', 'Calm');
  await does.undo();
  assert.deepEqual([runtime.getOptions().activity, runtime.getOptions().activityChosen], ['normal', false]);
  runtime.setOptions({ reducedMotion: true });
  assert.equal(on('level')['aria-label'], 'Activity: Still');
});

test('of many it says how many', async t => {
  const { line, runtime } = await begin(t, { ids: ['bit', 'clawd', 'tux', 'duck'] });
  runtime.setCompanion('duck', { does: { 'fight.duel': false } });
  assert.match(line('fights'), /Only 3 of them$/);
});

test('a switch that can’t be used says why, there and on the button that plays it', async t => {
  const { runtime, on, line, press, now, at } = await begin(t, { ids: ['bit'] });
  runtime.setCompanion('bit', { does: { 'fight.duel': false } });
  assert.deepEqual([on('event:fights').title, on('event:fights')['aria-disabled']], [STRINGS['everyone.ownOff'], 'true']);
  assert.match(line('fights'), /Off on their own pages$/);
  press('event:fights');
  assert.deepEqual(now().events, {});
  assert.equal(typeof on('show:fights').onclick, 'function', 'what it is can be seen all the same');
  runtime.setOptions({ events: { fights: false } });
  press('event:fights');
  assert.deepEqual([now().events, at.said.at(-1)], [{}, STRINGS['everyone.ownOff']], 'the press has a use, and it is said why it stays off');
});

test('nobody on the screen: the page is there, everything that needs somebody is locked and says why', async t => {
  const { runtime, on, tree, at, place, now, press } = await begin(t, { ids: ['bit'] });
  runtime.setOptions({ companions: [], weather: { kind: 'snow' } });
  place.fold('weather.fold', true);
  tree();
  assert.equal(at.shown, null);
  for (const event of Object.keys(HABITS)) {
    assert.deepEqual([on(`event:${event}`).title, on(`show:${event}`).title, on(`show:${event}`).onclick], [STRINGS['everyone.nobodyCan'], STRINGS['everyone.nobodyCan'], null], event);
    press(`event:${event}`);
  }
  assert.deepEqual(now().events, {});
  assert.deepEqual([on('weather.now').title, on('weather.now').onclick], [STRINGS['weather.nobody'], null]);
  on('size').oninput({ currentTarget: { value: '0' } });
  assert.equal(now().size, 2, 'the size can be set for whoever comes');
});

test('one that has stopped isn’t there to do anything', async t => {
  const { runtime, on, at } = await begin(t, { ids: ['bit', 'clawd'] });
  runtime.setOptions({ companions: [], weather: { kind: 'snow' } });
  at.stopped = ['bit', 'clawd'];
  assert.equal(on('event:fights').title, STRINGS['everyone.nobodyCan']);
});

test('Stop still asks the same host after parties are switched off', async t => {
  const { press, at, on } = await begin(t, { lives: false });
  press('show:parties');
  at.now = at.played[0];
  press('event:parties');
  assert.equal(on('show:parties')['aria-pressed'], 'true');
  press('show:parties');
  assert.deepEqual(at.played, [['clawd', 'party.host'], ['clawd', 'party.host']]);
});

test('the button beside its switch plays an event: in the picture all of them, on the screen one that does it', async t => {
  const { press, at, does, on, runtime } = await begin(t);
  assert.deepEqual([on('show:bugs').title, on('show:bugs')['aria-label'].startsWith(`${STRINGS.showMe}: `)], [STRINGS.showMe, true]);
  press('show:bugs');
  does.lives = false;
  press('show:bugs'); press('show:parties'); press('show:evil');
  assert.deepEqual(at.played, [['everyone', 'bugs'], ['bit', 'pests:bug'], ['clawd', 'party.host'], ['bit', 'fight.evil']]);
  for (const now of [['everyone', 'fights'], ['tux', 'fight.duel']]) { at.now = now; assert.equal(on('show:fights')['aria-pressed'], 'true', String(now)); }
  assert.equal(on('show:bugs')['aria-pressed'], 'false');
  const keys = new Set(['bit', 'clawd'].flatMap(id => runtime.showMe.list(id).map(({ key }) => key)));
  for (const [, key] of at.played.slice(1)) assert.ok(keys.has(key), `${key} is something to show`);
  // What came of it is said, except that something else was asked for.
  at.now = null;
  at.said.length = 0;
  for (const reason of ['replaced', 'room', 'paused', 'failed']) { at.answer = { played: false, reason }; press('show:fights'); await null; await null; }
  assert.deepEqual(at.said, [STRINGS['reason.room'], STRINGS['reason.paused'], STRINGS.showFailed]);
});

test('the size goes in halves below 4 where the screen has the pixels for it, and in whole ones elsewhere', async t => {
  const { on, now, does } = await begin(t), was = globalThis.devicePixelRatio, steps = () => { const all = []; for (let i = 0; i <= Number(on('size').max); i++) { on('size').oninput({ currentTarget: { value: String(i) } }); all.push(now().size); } return all; };
  t.after(() => { globalThis.devicePixelRatio = was; });
  globalThis.devicePixelRatio = 1;
  assert.deepEqual(steps(), [2, 3, 4, 5, 6, 7, 8]);
  await does.undo();
  assert.equal(now().size, 4, 'the whole pull is one Undo');
  globalThis.devicePixelRatio = 2;
  assert.deepEqual(steps(), [2, 2.5, 3, 3.5, 4, 5, 6, 7, 8]);
});

test('how active: five levels, and one that has its own keeps it', async t => {
  const { menu, choose, now, runtime, does } = await begin(t);
  runtime.setCompanion('tux', { activity: 'lively' });
  assert.deepEqual(menu('level').map(textOf), ['Lively Almost never rests', 'Normal Short breaks', 'Calm Longer breaks', 'Chill Mostly sits', 'Background Almost always sits']);
  choose('level', 'Calm');
  assert.deepEqual([now().activity, runtime.getCompanion('tux').activity], ['calm', 'lively']);
  await does.undo();
  assert.equal(now().activity, 'normal');
});

test('Activity names only those on screen with a level of their own, also for the keyboard', async t => {
  const ids = ['cat', 'bit', 'clawd', 'tux', 'duck', 'spark'], { runtime, tree, on, choose, row } = await begin(t, { ids });
  const says = expected => {
    const hint = every(row('Activity'), (_, node) => node.tag === 'small'), id = on('level')['aria-describedby'];
    assert.deepEqual(hint.map(textOf), expected ? [expected] : []);
    assert.deepEqual(id ? every(tree(), props => props.id === id).map(textOf) : [], expected ? [expected] : []);
  };
  says(null);
  runtime.setCompanion('cat', { activity: 'normal' });
  says('All but Pudding');
  choose('level', 'Background');
  runtime.setCompanion('bit', { activity: 'still' });
  says('All but Pudding and Bit');
  for (const id of ids.slice(2, 5)) runtime.setCompanion(id, { activity: 'calm' });
  says('1 of 6');
  runtime.setOptions({ companions: ['bit', 'spark'] });
  says('All but Bit');
  runtime.setCompanion('bit', { activity: null });
  says(null);
});

test('how often they get together: four levels with an Undo; “Never” is only there where a host said so', async t => {
  const { menu, choose, now, does } = await begin(t);
  assert.deepEqual(menu('together').map(textOf), ['Rarely', 'Sometimes', 'Normal', 'Often']);
  choose('together', 'Rarely');
  assert.equal(now().gatherings, 'rarely');
  await does.undo();
  assert.equal(now().gatherings, 'normal');
});
test('a host’s own “Never” is said', async t => {
  const { menu, on } = await begin(t, { options: { gatherings: 'never' } });
  assert.equal(on('together')['aria-label'], 'Getting together: Never');
  assert.deepEqual(menu('together').map(textOf), ['Never', 'Rarely', 'Sometimes', 'Normal', 'Often']);
});

// ---------- the weather ----------
test('no snow where the host has none', async t => {
  const { on, row, tree } = await begin(t, { snow: false, weather: null });
  assert.deepEqual([row('snow'), on('weather')], [undefined, undefined]);
  assert.ok(!every(tree(), props => props['data-part'] === STRINGS['weather.title']).length);
});

test('More of the weather comes into view, and in the end what was pressed is in view, too', async t => {
  const { choose, on, at, place } = await begin(t), last = {}, button = { parentElement: { lastElementChild: last } };
  choose('weather', 'Often');
  on('weather.fold').onclick({ currentTarget: button });
  assert.ok(place.isOpen('weather.fold'));
  assert.deepEqual(at.revealed, [last, button]);
});

test('unknown weather shows no translation key and no choice that was never made', async t => {
  const { runtime, does, menu, on, tree } = await begin(t);
  const weather = { ...runtime.getOptions().weather, kind: 'hail', often: 'blizzard' };
  does.runtime = { ...runtime, getOptions: () => ({ ...runtime.getOptions(), weather }) };
  assert.equal(on('weather.fold'), undefined);
  assert.equal(menu('weather')[0].props['aria-checked'], 'true');
  weather.kind = 'snow';
  assert.ok(menu('weather').every(item => item.props['aria-checked'] === 'false'));
  assert.doesNotMatch(textOf(tree()), /weather\./);
});

test('always and own times each have a name in the menu, and nothing is written over them', async t => {
  const { runtime, does, menu, on, choose, press, now, saved, place } = await begin(t);
  choose('weather', 'Often');
  for (const [often, name] of [['always', 'Always'], ['30/5', 'Custom']]) {
    runtime.setOptions({ weather: { often } });
    assert.equal(on('weather')['aria-label'], `Snow: ${name}`);
    assert.deepEqual(menu('weather').filter(item => item.props['aria-checked'] === 'true').map(textOf), [name]);
    if (!place.isOpen('weather.fold')) place.fold('weather.fold');
    press(`weather.piles:${now().weather.piles === 'fast' ? 'slowly' : 'fast'}`);
    assert.deepEqual([now().weather.often, saved.get('weather.often')], [often, often]);
    choose('weather', 'Rarely');
    assert.equal(now().weather.often, 'rarely');
    await does.undo();
    assert.deepEqual([now().weather.often, saved.get('weather.often')], [often, often]);
  }
});

const ALL_EVERY = [10, 15, 30, 60, 120, 240, 480, 720];
test('own times: all there is to choose from can be saved, and is over before it snows again', () => {
  assert.deepEqual([everySteps({ every: 30, lasts: 5 }), lastsSteps({ every: 30, lasts: 5 })], [ALL_EVERY, [1, 2, 5, 10, 15]]);
  for (const every of ALL_EVERY) for (const lasts of lastsSteps({ every, lasts: 1 })) {
    const often = withLasts({ every, lasts: 1 }, lasts);
    assert.deepEqual([ownTimes(often), isAlways(often)], [{ every, lasts }, false]);
  }
  // What is saved and is no step stands among them, also where it lasts until the next one.
  assert.deepEqual([everySteps({ every: 45, lasts: 7 }), lastsSteps({ every: 45, lasts: 7 })], [[10, 15, 30, 45, 60, 120, 240, 480, 720], [1, 2, 5, 7, 10, 15, 30]]);
  assert.deepEqual(lastsSteps({ every: 60, lasts: 60 }), [1, 2, 5, 10, 15, 30, 60]);
});

test('when it snows again sooner than the snow would be over, the snow gets shorter, and else it stays as long as it was', () => {
  for (const [often, every, then] of [['30/5', 10, '10/5'], ['30/5', 720, '720/5'], ['30/7', 10, '10/7'], ['60/30', 15, '15/10'], ['30/10', 10, '10/5'], ['60/60', 30, '30/15'], ['60/60', 120, '120/60']]) assert.equal(withEvery(ownTimes(often), every), then, `${often}, every ${every}`);
  for (const every of ALL_EVERY) for (const lasts of lastsSteps({ every, lasts: every })) for (const next of ALL_EVERY) {
    const its = ownTimes(withEvery({ every, lasts }, next));
    assert.ok(its.every === next && its.lasts < next && its.lasts <= lasts, `${every}/${lasts}, every ${next}`);
  }
});

test('a time has its unit as the language writes it, and whole hours are hours', t => {
  t.after(() => setLanguage('en'));
  const said = () => [30, 60, 120, 90].map(n => inWords(n).replace(/\s/g, ' '));
  assert.deepEqual(said(), ['30 min', '1 hr', '2 hr', '90 min']);
  setLanguage('de');
  assert.deepEqual(said(), ['30 Min.', '1 Std.', '2 Std.', '90 Min.']);
});

test('at own times two rows under the snow say them, each with its small menu, and go with another choice', async t => {
  const { choose, menu, on, now, saved, does, at, tree } = await begin(t), names = key => menu(key).map(textOf), said = () => ['weather.every', 'weather.lasts'].map(key => on(key)?.['aria-label']);
  choose('weather', 'Often');
  assert.deepEqual(said(), [undefined, undefined]);
  choose('weather', 'Custom');
  assert.deepEqual([now().weather.often, saved.get('weather.often'), said()], ['30/5', '30/5', ['Every: 30 min', 'For: 5 min']]);
  const rows = every(tree(), props => 'data-line' in props).map(({ props }) => props['data-line']), under = rows.indexOf('snow') + 1;
  assert.deepEqual(rows.slice(under, under + 2), ['every', 'lasts']);
  assert.deepEqual([names('weather.every'), names('weather.lasts')], [['10 min', '15 min', '30 min', '1 hr', '2 hr', '4 hr', '8 hr', '12 hr'], ['1 min', '2 min', '5 min', '10 min', '15 min']]);
  choose('weather.lasts', '15 min');
  assert.equal(now().weather.often, '30/15');
  choose('weather.every', '10 min');
  assert.deepEqual([now().weather.often, said()], ['10/5', ['Every: 10 min', 'For: 5 min']], 'the snow follows');
  await does.undo();
  assert.deepEqual([now().weather.often, at.said.at(-1)], ['30/15', 'Undone: Snow'], 'and both are one Undo');
  for (const key of ['every', 'lasts']) assert.equal(every(tree(), props => props['data-line'] === key)[0].props['data-else'], 'weather', 'when the row goes by itself, the keyboard is on how often');
  for (const name of ['Always', 'Off']) { choose('weather', name); assert.deepEqual(said(), [undefined, undefined], name); }
});

test('own times that are no step stay as they are, and are there again after another choice as long as the menu is', async t => {
  const { runtime, choose, menu, on, now, place, tree } = await begin(t), said = () => ['weather.every', 'weather.lasts'].map(key => on(key)['aria-label']);
  runtime.setOptions({ weather: { kind: 'snow', often: '45/7' } });
  assert.deepEqual(said(), ['Every: 45 min', 'For: 7 min']);
  assert.deepEqual(menu('weather.lasts').map(item => [textOf(item), item.props['aria-checked']]).slice(2, 5), [['5 min', 'false'], ['7 min', 'true'], ['10 min', 'false']]);
  for (const other of ['Rarely', 'Always', 'Off']) {
    choose('weather', other);
    place.go('settings'); place.go('everyone'); tree();
    choose('weather', 'Custom');
    assert.deepEqual([now().weather.often, said()], ['45/7', ['Every: 45 min', 'For: 7 min']], other);
  }
  // Another menu begins with what is saved, or else with the first ones.
  assert.deepEqual([timesOf({}, '20/20'), timesOf({}, 'often')], [{ every: 20, lasts: 20 }, { every: 30, lasts: 5 }]);
});

for (const often of ['always', '60/60']) test(`where it snows without a break (${often}) each button there does something: more of it and Stop, and once stopped Snow now`, async t => {
  const { runtime, on, press, now, row } = await begin(t, { options: { alive: true } }), buttons = () => every(row('snow'), props => String(props.class).split(' ').includes('btn')).map(textOf);
  let wall = Date.now();
  t.mock.method(Date, 'now', () => wall);
  runtime.setOptions({ weather: { kind: 'snow', often } });
  wall += 7 * 3600000;
  assert.deepEqual([buttons(), on('weather.stop').title ?? null], [['More snow', 'Stop'], null], 'and no word of a next snow that comes by itself');
  const { more } = now().weather;
  press('weather.now');
  assert.equal(now().weather.more, more + 1);
  wall += 1000;
  press('weather.stop');
  for (const later of [0, 7 * 3600000]) { wall += later; assert.deepEqual(buttons(), ['Snow now']); }
  press('weather.now');
  assert.deepEqual([buttons(), now().weather.often], [['More snow', 'Stop'], often]);
});

test('Undo of how often puts back the word that was saved, also one nobody here knows, and the time that choice wrote', async t => {
  const { runtime, does, now, saved, world } = await begin(t);
  runtime.setOptions({ weather: { kind: 'snow', often: 'blizzard', started: 5 } });
  await world.frame(100);
  for (const often of ['rarely', 'always', '30/5', '20/20']) {
    does.setAll({ weather: { often } }, 'Snow');
    const its = [now().weather.often, now().weather.started, now().weather.ended];
    assert.equal(its[0], often);
    assert.equal(its[1] > 5, ['always', '20/20'].includes(often), 'only what snows without a break begins with the choice');
    await does.undo();
    assert.deepEqual([saved.get('weather.often'), now().weather.often, now().weather.started], ['blizzard', 'sometimes', 5]);
    await does.redo();
    assert.deepEqual([now().weather.often, now().weather.started, now().weather.ended], its);
    await does.undo();
  }
});

test('Undo of how often, and Redo, begin no snowfall and end none: stopped snow stays stopped, what was asked for on top stays, and so does what somebody asked for since', async t => {
  const { runtime, choose, does, now, saved, world } = await begin(t, { options: { alive: true } });
  let wall = Date.now();
  t.mock.method(Date, 'now', () => wall);
  const { startShower, moreSnow, stopSnow } = runtime.commands, all = () => [now().weather, saved.get('weather.started'), saved.get('weather.more')], MINUTE = 60000;
  runtime.setOptions({ weather: { kind: 'snow', often: 'always', started: wall - 90 * MINUTE } });
  await world.frame(100);
  moreSnow(); moreSnow();
  for (const stopped of [false, true]) {
    if (stopped) { wall += MINUTE; assert.ok(stopSnow()); }
    const before = all();
    assert.equal(now().weather.more, stopped ? 0 : 2);
    choose('weather', 'Rarely');
    const after = all();
    for (let turn = 0; turn < 2; turn++) {
      wall += 20 * MINUTE;
      await does.undo(); assert.deepEqual(all(), before);
      wall += 20 * MINUTE;
      await does.redo(); assert.deepEqual(all(), after);
    }
    await does.undo(); assert.deepEqual(all(), before);
  }
  // Somebody asks for snow after the choice, or stops it: that stays, whichever way the choice goes.
  const { ended } = now().weather;
  choose('weather', 'Often'); wall += MINUTE; startShower(); moreSnow();
  const asked = wall;
  await does.undo();
  assert.deepEqual(now().weather, { ...now().weather, often: 'always', started: asked, ended, more: 1 });
  choose('weather', 'Often'); wall += MINUTE; assert.ok(stopSnow());
  await does.undo();
  assert.deepEqual(now().weather, { ...now().weather, often: 'always', started: asked, ended: wall, more: 0 });
});

test('where it snows always the button to stop it stays, no timer waits for its end, and once stopped none for the next', async t => {
  const { runtime, on, tree, world, now } = await begin(t, { options: { alive: true } }), long = [];
  runtime.setOptions({ weather: { kind: 'snow', often: 'always' } });
  const real = globalThis.setTimeout;
  t.after(() => { globalThis.setTimeout = real; });
  globalThis.setTimeout = (does, ms, ...rest) => { if (!(ms < 2 ** 31)) long.push(ms); return real(does, ms, ...rest); };
  tree(); await world.frame(1000);
  assert.ok(on('weather.stop'));
  on('weather.stop').onclick({});
  tree();
  assert.deepEqual([on('weather.stop'), now().weather.ended > 0, long], [undefined, true, []]);
});

test('the clock was set back by weeks, so that the snow asked for begins that much later: the page waits for it as long as a timer can, and looks again then', async t => {
  const { runtime, at, tree, world } = await begin(t, { options: { alive: true } }), real = globalThis.setTimeout, DAY = 24 * 3600000, waits = [];
  let wall = Date.now();
  t.mock.method(Date, 'now', () => wall);
  // (As in a browser: a longer time than a timer can take is none at all.)
  globalThis.setTimeout = (does, ms, ...rest) => { if (ms > DAY) waits.push(ms); return real(does, ms > 2 ** 31 - 1 ? 1 : ms, ...rest); };
  t.after(() => { globalThis.setTimeout = real; });
  runtime.setOptions({ weather: { kind: 'snow', often: 'always', started: wall + 30 * DAY, ended: wall - 1000 } });
  tree();
  const { drawn } = at;
  for (let k = 0; k < 20; k++) { const before = at.drawn; await world.frame(100); if (at.drawn > before) tree(); }
  assert.deepEqual([at.drawn - drawn, waits], [0, [2 ** 31 - 1]]);
  wall += 25 * DAY; await world.frame(25 * DAY);
  assert.equal(at.drawn - drawn, 1); tree();
  assert.deepEqual(waits.slice(1), [5 * DAY]);
});

test('each visit gets its full snow preview and both weather timers end with it', async t => {
  const { choose, place, at, world, tree } = await begin(t);
  choose('weather', 'Often');
  tree();
  await world.frame(6000);
  place.go('settings');
  place.go('everyone');
  choose('weather', 'Rarely');
  tree();
  const before = at.snows.length;
  await world.frame(6000);
  assert.equal(at.snows.length, before, 'the first timer did not stop the second preview');
  await world.frame(6000);
  assert.deepEqual(at.snows.slice(before), [false]);
  choose('weather', 'Sometimes');
  tree();
  place.end();
  const last = [at.drawn, at.snows.length];
  await world.frame(3600000);
  assert.deepEqual([at.drawn, at.snows.length], last);
});

test('snow: off, or how often. It can be seen in the picture at once, and Undo of “Off” begins no new shower', async t => {
  const { choose, menu, now, at, does, on, world } = await begin(t);
  assert.deepEqual(menu('weather').map(textOf), ['Off', 'Rarely About every 6 hours', 'Sometimes About every 2 hours', 'Often About every hour', 'Always', 'Custom']);
  assert.equal(on('weather.fold'), undefined, 'there is nothing more to set while it doesn’t snow');
  choose('weather', 'Often');
  assert.deepEqual([now().weather.kind, now().weather.often, at.snows], ['snow', 'often', [true]]);
  await world.play(13000, 500);
  assert.deepEqual(at.snows, [true, false]);
  const { started } = now().weather;
  assert.ok(started > 0);
  await new Promise(done => setImmediate(done));
  const later = Date.now;
  t.after(() => { Date.now = later; });
  Date.now = () => later() + 3600000;
  choose('weather', 'Off');
  assert.deepEqual([now().weather.kind, at.snows.at(-1)], ['off', false]);
  await does.undo();
  assert.deepEqual([now().weather.kind, now().weather.started], ['snow', started]);
});

test('snow off and on goes back and forth with both shower times, and Stop still holds', async t => {
  const { choose, now, press, does } = await begin(t, { options: { alive: true } });
  let wall = Date.now();
  t.mock.method(Date, 'now', () => wall);
  choose('weather', 'Often');
  const first = now().weather;
  choose('weather', 'Off');
  const off = now().weather;
  wall += 1000;
  choose('weather', 'Rarely');
  const second = now().weather;
  assert.notEqual(second.started, first.started);
  for (const weather of [off, first]) { await does.undo(); assert.deepEqual(now().weather, weather); }
  wall += 1000;
  for (const weather of [off, second]) { await does.redo(); assert.deepEqual(now().weather, weather); }
  press('weather.stop');
  await does.undo();
  await does.undo();
  assert.deepEqual(now().weather, { ...first, ended: wall });
});

test('locked snow buttons give no command, with nobody there, everyone hidden or the companions paused', async t => {
  const { runtime, at, choose, place, on, press } = await begin(t, { ids: ['bit'] });
  const asked = [];
  for (const name of ['startShower', 'moreSnow', 'stopSnow']) t.mock.method(runtime.commands, name, () => asked.push(name));
  choose('weather', 'Often');
  place.fold('weather.fold', true);
  const wall = Date.now();
  t.mock.method(Date, 'now', () => wall);
  for (const falling of [true, false]) {
    runtime.setOptions({ weather: falling ? { started: wall } : { started: 0, ended: wall } });
    assert.equal(!!on('weather.stop'), falling);
    for (const [companions, hidden, alive] of [[[], false, true], [['bit'], true, true], [['bit'], false, false]]) {
      at.hidden = hidden;
      runtime.setOptions({ companions, alive });
      for (const key of falling ? ['weather.now', 'weather.stop'] : ['weather.now']) {
        press(key);
        assert.deepEqual(asked, []);
        assert.equal(on(key).title, STRINGS[alive ? 'weather.nobody' : 'reason.paused']);
      }
    }
  }
});

test('snow now, more of it and Stop stand in the row of the snow, and nowhere while it is off', async t => {
  const { choose, on, press, now, runtime, tree, row, at, saved } = await begin(t, { options: { alive: true } }), real = Date.now;
  let wall = real();
  Date.now = () => wall;
  t.after(() => { Date.now = real; });
  const buttons = () => every(row('snow'), props => String(props.class).split(' ').includes('btn')).map(textOf);
  assert.deepEqual(buttons(), [], 'off, there is only how often');
  choose('weather', 'Rarely'); wall++;
  const says = () => textOf(every(tree(), props => props['data-focus'] === 'weather.now')[0]);
  function reason(focus) {
    const page = tree(), [button] = every(page, props => props['data-focus'] === focus), ref = button.props['aria-describedby'];
    assert.ok(ref, focus);
    assert.deepEqual(every(page, props => props.id === ref).map(textOf), [STRINGS['weather.nobody']]);
  }
  assert.deepEqual(buttons(), ['More snow', 'Stop']);
  assert.deepEqual([on('weather.stop')['aria-label'], on('weather.stop').title, on('weather.stop')['data-else']], ['Stop snow', STRINGS['weather.stopAbout'], 'weather.now'], 'when it goes by itself, the keyboard is on the one beside it');
  for (let n = now().weather.more; n < 20; n++) { assert.deepEqual([says(), on('weather.now').title], ['More snow', STRINGS['weather.moreAbout']], `after ${n}`); press('weather.now'); assert.equal(now().weather.more, n + 1); }
  press('weather.stop');
  assert.deepEqual([at.focused.at(-1), at.snows.at(-1), buttons()], ['weather.now', false, ['Snow now']], 'with “More” still closed');
  assert.equal(saved.get('weather.started'), `${now().weather.started}:${wall}`);
  at.hidden = true;
  assert.equal(on('weather.now').title, STRINGS['weather.nobody'], 'with everyone hidden nobody would see it');
  reason('weather.now');
  at.hidden = false;
  assert.equal(on('weather.now')['aria-describedby'], undefined);
  press('weather.now');
  assert.equal(now().weather.started, wall + 1);
  wall++;
  runtime.setOptions({ companions: [] });
  assert.equal(on('weather.now').title, STRINGS['weather.nobody']);
  reason('weather.now');
  reason('weather.stop');
});

test('a shower that comes by itself adds the button on the clock, keeps it while snow lies, and Undo of Off keeps a stop', async t => {
  const { choose, on, press, now, runtime, at, world, does } = await begin(t, { options: { alive: true } }), real = Date.now;
  const { slot } = SNOW_WEATHER.showers, from = Date.UTC(2026, 11, 22), to = from + 200 * slot;
  const start = nextSnow(from, to, 'often', 0);
  assert.ok(start < to);
  let wall = start - 1;
  Date.now = () => wall;
  t.after(() => { Date.now = real; });
  runtime.setOptions({ weather: { kind: 'snow', often: 'often', started: 0, ended: start - 2 } });
  assert.equal(on('weather.stop'), undefined);
  const drawn = at.drawn;
  wall++; await world.frame(2);
  assert.ok(at.drawn > drawn);
  assert.ok(on('weather.stop'));
  wall = start + 8 * 60000;
  assert.ok(on('weather.stop'), 'it is dry but the snow still lies');
  press('weather.stop');
  choose('weather', 'Off');
  await does.undo();
  assert.deepEqual([now().weather.kind, now().weather.started, now().weather.ended, on('weather.stop')], ['snow', 0, wall, undefined]);
});
test('more about the snow: how it piles up, the bottom of the screen, full-screen windows, snowballs, each with its Undo', async t => {
  const { choose, place, press, now, does, on } = await begin(t);
  choose('weather', 'Rarely');
  place.fold('weather.fold', true);
  assert.equal(on('weather.piles'), undefined, 'two choices need no menu: both stand there');
  for (const key of ['slowly', 'fast']) assert.deepEqual([on(`weather.piles:${key}`).role, on(`weather.piles:${key}`)['aria-checked'], on(`weather.piles:${key}`).title], ['radio', String(now().weather.piles === key), STRINGS[`weather.${key}Is`]]);
  const { started, piles, bottom, overFull, balls } = now().weather;
  press(`weather.piles:${piles}`);
  assert.equal(now().weather.piles, piles, 'the one that counts already changes nothing');
  press(`weather.piles:${piles === 'fast' ? 'slowly' : 'fast'}`);
  press('weather.bottom'); press('weather.overFull'); press('weather.balls');
  assert.deepEqual([now().weather.piles !== piles, now().weather.bottom, now().weather.overFull, now().weather.balls, isOn(on('weather.balls'))], [true, !bottom, !overFull, !balls, !balls]);
  for (let i = 0; i < 4; i++) await does.undo();
  assert.deepEqual(now().weather, { ...now().weather, piles, bottom, overFull, balls, started, kind: 'snow' });
});

test('snow thrown at you: three choices that stand there while there are snowballs, each with its Undo', async t => {
  const { choose, place, press, now, does, on } = await begin(t);
  choose('weather', 'Rarely');
  place.fold('weather.fold', true);
  const chosen = () => ['off', 'small', 'all'].filter(key => on(`weather.atYou:${key}`)?.['aria-checked'] === 'true');
  assert.deepEqual([now().weather.atYou, chosen()], ['all', ['all']], 'all of it from the start');
  for (const key of ['off', 'small', 'all']) assert.equal(on(`weather.atYou:${key}`).title, STRINGS[`weather.atYou.${key}Is`]);
  press('weather.atYou:small');
  assert.deepEqual([now().weather.atYou, chosen()], ['small', ['small']]);
  press('weather.atYou:off');
  assert.deepEqual([now().weather.atYou, chosen()], ['off', ['off']]);
  await does.undo();
  assert.deepEqual([now().weather.atYou, chosen()], ['small', ['small']]);
  press('weather.balls');
  assert.deepEqual([now().weather.balls, on('weather.atYou:small')], [false, undefined], 'without snowballs nobody throws any');
  press('weather.balls');
  assert.deepEqual([now().weather.atYou, chosen()], ['small', ['small']], 'and what was chosen is kept');
});

// ---------- the rows only a host has ----------
test('a host’s row stands under the size, is switched with an Undo, and nothing is there without one', async t => {
  const is = { sharp: false, inner: true }, rows = () => [{ key: 'sharp', label: 'Extra sharp', hint: 'Takes more power', on: is.sharp, set: async on => { is.sharp = on; }, rows: () => [{ key: 'inner', label: 'Also this', on: is.inner, set(on) { is.inner = on; } }] }];
  const { tree, press, does, at } = await begin(t, { settings: { size: rows } }), lines = () => every(tree(), props => 'data-line' in props).map(({ props }) => props['data-line']);
  assert.equal(lines()[lines().indexOf('Size') + 1], 'sharp');
  assert.ok(!lines().includes('inner'), 'what is under it comes with it');
  assert.match(textOf(every(tree(), props => props['data-section'] === 'sharp')[0]), /Extra sharp Takes more power/);
  press('sharp');
  await new Promise(done => setImmediate(done));
  assert.equal(is.sharp, true);
  press('inner');
  await new Promise(done => setImmediate(done));
  assert.equal(is.inner, false);
  await does.undo(); await does.undo();
  assert.deepEqual([is, at.said.at(-1)], [{ sharp: false, inner: true }, 'Undone: Extra sharp']);
});

test('a host’s rows of every kind', async t => {
  const element = { nodeType: 1 }, asked = [], rows = () => [{ key: 'locked', label: 'Locked', on: false, off: 'Not on this computer', set() { asked.push('locked'); } }, { key: 'version', label: 'Version 1', text: 'Check for updates', go: async () => 'Up to date' },
    { key: 'apps', label: 'Choose apps', says: 'All', rows: () => [{ key: 'mail', label: 'Mail', on: true, set() {} }] }, { key: 'own', element }];
  const { tree, on, press, place } = await begin(t, { settings: { size: rows } });
  assert.deepEqual([on('locked').title, on('locked')['aria-disabled']], ['Not on this computer', 'true']);
  press('locked');
  assert.deepEqual(asked, []);
  press('version');
  await new Promise(done => setImmediate(done));
  assert.ok(every(tree(), (props, node) => props.role === 'status' && node.children.includes('Up to date')).length, 'the answer stands in its row');
  assert.equal(on('mail'), undefined);
  press('apps');
  assert.ok(place.isOpen('apps') && on('mail'));
  assert.ok([...inside(tree())].some(node => node.kept === element));
  assert.deepEqual(every(tree(), props => 'data-section' in props).map(({ props }) => props['data-section']), ['locked', 'version', 'apps', 'mail', 'own']);
});

test('Ambient has its own choice whether it snows, every other choice for snow as everywhere, and the ordinary pointer veto', async t => {
  const { runtime, does, press, now, on, place, saved, choose } = await begin(t, { ids: ['bit'], options: { mode: 'lively', snowByMode: true } });
  t.after(() => place.end());
  does.modes = { now: () => ({ mode: runtime.inspect.mode, chosen: true }) };
  const mode = value => runtime.commands.setMode(value);
  assert.match(on('weather')['aria-label'], /Rarely/);
  choose('weather', 'Off');
  mode('ambient');
  await does.undo();
  mode('lively');
  assert.match(on('weather')['aria-label'], /Rarely/);
  runtime.setOptions({ weather: { kind: 'off', often: '30/5', started: 100, more: 2 } });
  mode('ambient');
  assert.match(on('weather')['aria-label'], /Off/);
  assert.ok(!on('weather.fold') && !isOn(on('event:pointer')));
  choose('weather', 'Custom');
  assert.equal(saved.get('weather.calm'), 'snow');
  assert.equal(now().weather.kind, 'off');
  assert.ok(on('weather.every') && on('weather.lasts') && on('weather.stop'));
  press('weather.fold');
  for (const row of ['piles:fast', 'bottom', 'overFull', 'balls', 'atYou:off']) assert.ok(on(`weather.${row}`), row);
  press('weather.atYou:small');
  assert.equal(runtime.inspect.inForce().atYou, 'small', 'and it counts there');
  await does.undo();
  assert.equal(now().weather.atYou, 'all');
  press('weather.fold');
  const started = now().weather.started;
  mode('lively');
  await does.undo();
  assert.deepEqual([now().weather.started, now().weather.more, now().weather.calm], [100, 2, undefined]);
  await does.redo();
  assert.deepEqual([now().weather.started, now().weather.more, now().weather.calm], [started, 0, 'snow']);
  assert.equal(on('weather.now'), undefined);
  press('event:pointer');
  assert.equal(now().events.pointer, false);
  mode('ambient');
  runtime.setOptions({ pointer: { calm: 'on' } });
  assert.equal(isOn(on('event:pointer')), true);
  assert.equal(on('event:pointer').title, 'Off for everyone');
  press('event:pointer');
  assert.equal(now().events.pointer, false);
  assert.equal(saved.get('pointer.calm'), 'on');
  runtime.setOptions({ events: {} });
  press('event:pointer');
  assert.equal(saved.get('pointer.calm'), 'off');
  mode('relaxed');
  await does.undo();
  assert.equal(saved.get('pointer.calm'), 'on');
  assert.equal(now().weather.often, '30/5');
});

test('Undo restores a helping and a stopped shower even from another mode', async t => {
  const { runtime, does, press, now, on, place } = await begin(t, { ids: ['bit'], options: { mode: 'ambient', snowByMode: true, alive: true } });
  t.after(() => place.end());
  does.modes = { now: () => ({ mode: runtime.inspect.mode, chosen: true }) };
  const time = () => [now().weather.started, now().weather.more, now().weather.ended];
  runtime.setOptions({ weather: { kind: 'off', calm: 'snow', started: Date.now() - 1000, more: 2 } });
  const before = time();
  assert.ok(on('weather.stop'));
  press('weather.now');
  const more = time();
  assert.equal(more[1], 3);
  press('weather.stop');
  assert.ok(now().weather.ended >= before[0]);
  runtime.commands.setMode('lively');
  assert.equal(on('weather.now'), undefined);
  await does.undo();
  assert.deepEqual(time(), more);
  await does.undo();
  assert.deepEqual(time(), before);
  assert.equal(now().weather.kind, 'off');
});
