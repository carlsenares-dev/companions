// The page Everyone where a person can change the modes (ui/menu/pages/everyone-modes.js, everyone-sizes.js), read as the plain tree it is:
// each row in each mode with every switch above it on and off says what the engine says, and the four modes have the same rows.
//   node --test tools/menu-everyone-modes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { every, isOn, openEveryone, textOf } from './lib/everyone-page.mjs';
import { openPage } from './lib/pretend-page.mjs';
import { live } from './lib/live.mjs';
const { row } = await import('../engine/mode-rules.js'), { order: NAMES } = await import('../engine/modes.js'), { MODE_EVENTS, MODE_SIZES } = await import('../engine/mode-names.js'), { oftenFor } = await import('../engine/weather-options.js');
const { createFocus } = await import('../ui/focus.js'), { draw } = await import('../ui/menu/tree.js'), { previewModes } = await import('../preview/modes.js'), { withTick } = await import('../engine/saved-modes.js');

const THEM = ['bit', 'clawd', 'tux', 'ares'];
const key = mode => `modes.${mode}`, allOn = () => JSON.stringify({ on: Object.fromEntries([...MODE_EVENTS, ...MODE_SIZES].map(one => [one, true])) });
const opened = it => { for (const size of MODE_SIZES) it.place.fold(`everyone:${size}`, true); it.place.fold('weather.fold', true); return it; };
const keysOf = tree => every(tree, props => props['data-focus']).map(({ props }) => props['data-focus']);
const ticksOf = tree => every(tree, props => props.role === 'checkbox');
const partOf = (tree, size) => every(tree, props => props['data-part'] === size)[0], lineOf = (tree, key) => every(tree, props => props['data-line'] === key)[0];
const tileOf = (tree, key) => every(tree, props => props.key === key && /^movetile\b/.test(props.class ?? ''))[0], isPale = node => node.props.class.split(' ').includes('off');
// What companions have set on their own pages: its({ bit: { 'does:text': false } }), in Lively.
const its = (ticks, mode = 'lively') => Object.fromEntries(Object.entries(ticks).map(([id, all]) => [`modes.of.${id}`, JSON.stringify({ [mode]: all })]));

test('the page says which mode it is about, above that mode’s switches, and what counts in all of them stands apart', async t => {
  const it = await openEveryone(t, { ids: THEM });
  for (const mode of NAMES) {
    it.to(mode);
    const of = every(it.tree(), props => props.class === 'of-mode')[0], [name] = every(of, (props, node) => node.tag === 'h2');
    assert.equal(of.props['data-mode'], mode);
    assert.equal(textOf(name), mode[0].toUpperCase() + mode.slice(1));
    assert.ok(!keysOf(of).includes('size') && keysOf(of).includes('event:fights'));
  }
});

test('with everything on the four modes have the same rows', async t => {
  const it = opened(await openEveryone(t, { ids: THEM, saved: Object.fromEntries(NAMES.map(mode => [key(mode), allOn()])) })), rows = {};
  for (const mode of NAMES) { it.to(mode); const tree = it.tree(); rows[mode] = keysOf(tree).filter(one => one !== 'stay'); assert.ok(every(tree, props => ['switch', 'checkbox'].includes(props.role) && props['data-focus'] !== 'stay' && !props['data-focus'].startsWith('weather.')).every(({ props }) => isOn(props)), mode); }
  for (const mode of NAMES) assert.deepEqual(rows[mode], rows.lively, mode);
  assert.ok(rows.lively.includes('weather.often') && rows.lively.length > 80, String(rows.lively.length));
});

test('every row in every mode, with every switch above it on and off, says what the engine says', async t => {
  const it = opened(await openEveryone(t, { ids: THEM })), { inspect } = it.does.runtime;
  let seen = 0;
  for (const mode of NAMES) for (const fights of [true, false]) for (const sizes of [true, false]) {
    const on = { ...Object.fromEntries(MODE_SIZES.map(size => [size, sizes])), ...Object.fromEntries(MODE_EVENTS.map(event => [event, fights])) };
    it.to(mode);
    it.app.elsewhere(key(mode), JSON.stringify({ on }));
    const tree = it.tree(), said = `${mode}, events ${fights}, sizes ${sizes}`;
    for (const event of MODE_EVENTS) assert.equal(isOn(every(tree, props => props['data-focus'] === `event:${event}`)[0].props), fights, `${said}: ${event}`);
    for (const tile of every(tree, props => props.class?.startsWith('movetile ') || props.class === 'movetile')) {
      const play = every(tile, props => props.class === 'play-tile')[0].props['data-focus'].slice('show:'.length), [target, name] = play.includes(' ') ? play.split(' ') : [null, play];
      const [tick] = ticksOf(tile), ids = target ? [target] : THEM.filter(id => inspect.tickOf(id, name, mode) !== undefined), whys = ids.map(id => inspect.whyNot(id, name, { mode, screen: mode }));
      seen++;
      if (tick) assert.equal(isOn(tick.props), whys.every(why => why.length === 0), `${said}: ${play} ${JSON.stringify(whys)}`);
      else assert.ok(whys.every(why => why.some(({ why }) => ['event', 'size'].includes(why))), `${said}: ${play} has no switch, and the engine says ${JSON.stringify(whys)}`);
      if (tick && isOn(tick.props)) assert.ok(!tile.props.class.includes('off'), play);
    }
    const epic = every(tree, props => props['data-part'] === 'Epic')[0];
    assert.equal(textOf(epic).includes('Fights: off'), !fights, said);
  }
  assert.ok(seen > 400, String(seen));
});

test('a press on a tick, an event and a size is saved for the mode that is shown, and each is one Undo', async t => {
  const it = opened(await openEveryone(t, { ids: THEM, screen: 'ambient' }));
  it.place.mode = 'lively';
  await it.press('event:fights'); await it.press('size:calm'); await it.press('bit idle:minibits'); await it.press('does:text');
  assert.deepEqual(it.saved(), { 'modes.lively': '{"on":{"fights":false,"calm":false}}', 'modes.of.bit': '{"lively":{"idle:minibits":false}}', 'modes.all': '{"lively":{"does:text":true}}' });
  for (let i = 0; i < 4; i++) await it.does.undo();
  assert.deepEqual(it.saved(), {});
});

test('Reset is there once something of that mode was changed, and gives its Undo in its place', async t => {
  const it = await openEveryone(t, { ids: THEM, saved: { 'modes.wild': '{"on":{"fights":false}}' } });
  assert.equal(it.on('reset'), undefined);
  await it.press('size:big');
  assert.equal(it.on('reset')['aria-label'], 'Lively: Reset');
  await it.press('reset'); await it.history.settled();
  assert.deepEqual(it.saved(), { 'modes.wild': '{"on":{"fights":false}}' });
  assert.equal(textOf(every(it.tree(), props => props['data-focus'] === 'reset')[0]), 'Undo');
  await it.press('reset'); await it.history.settled();
  assert.equal(it.saved()['modes.lively'], '{"on":{"big":false}}');
  assert.equal(textOf(every(it.tree(), props => props['data-focus'] === 'reset')[0]), 'Reset');
});

test('what is off leads to its switch: the mode of the screen stays, and the page shows the other one until a mode is chosen', async t => {
  const it = opened(await openEveryone(t, { ids: ['ares'], saved: { 'modes.lively': '{"on":{"fights":false}}' } }));
  await it.press('size:epic');
  assert.deepEqual([it.at.focused.at(-1), it.place.mode, it.does.modes.now().mode], ['event:fights', null, 'lively']);
  const { follow } = await import('../ui/menu/off-words.js');
  follow(it.does, { page: 'everyone', mode: 'ambient', focus: 'event:snow' });
  assert.deepEqual([it.place.mode, it.at.focused.at(-1), it.does.modes.now().mode], ['ambient', 'event:snow', 'lively']);
  assert.match(textOf(every(it.tree(), props => props.class === 'mode-head')[0]), /^Ambient On screen now: Lively/);
  follow(it.does, { page: 'settings', mode: null, focus: 'lessFlashing' });
  follow(it.does, { page: 'one', id: 'ares', mode: 'wild', focus: 'does:fight.duel' });
  assert.deepEqual(it.at.into, [['settings', undefined], ['one', { id: 'ares', tab: 'moves', mode: 'wild' }]]);
});

test('snow: one switch for the mode, and now also while it is off, with nothing saved and nothing to undo', async t => {
  const it = await openEveryone(t, { ids: THEM, screen: 'ambient' });
  it.run.commands.resume?.();
  assert.ok(!isOn(it.on('event:snow')));
  assert.equal(it.on('weather.often'), undefined);
  await it.press('event:snow');
  assert.deepEqual([it.saved(), isOn(it.on('event:snow')), !!it.on('weather.often')], [{ 'modes.ambient': '{"on":{"snow":true}}' }, true, true]);
  await it.does.undo();
  assert.deepEqual(it.saved(), {});
});

test('snow for once has its rows while the switch is off, in every mode, but for how often; they go when it is over, not from under the pointer or the focus', async t => {
  const it = await openEveryone(t, { ids: THEM, screen: 'ambient', saved: Object.fromEntries(NAMES.map(mode => [key(mode), '{"on":{"snow":false}}'])) }), { commands } = it.run;
  commands.resume?.();
  const section = name => every(it.tree(), props => props.class?.split(' ').includes(name))[0].props, rows = () => keysOf(it.tree()).filter(name => /^weather\.(?!now|stop)/.test(name));
  const at = y => ({ clientY: y, currentTarget: { parentElement: { querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 100 }) }) } } }), node = key => ({ closest: () => key, getRootNode: () => ({ activeElement: null }) });
  // (A shower that was asked for, and none that comes by itself: what is there when the switch is off.)
  // It begins a moment after the last was stopped, and that is by the real clock.
  const snow = async () => { commands.startShower(); await wait(5); }, stop = () => assert.ok(commands.stopSnow());
  it.run.setOptions({ weather: { kind: 'snow', often: 'never' } });
  await wait(5);
  stop();
  it.place.fold('weather.fold', true);
  for (const mode of NAMES) {
    it.does.modes.set(mode);
    assert.deepEqual(rows(), [], mode);
    await snow();
    assert.ok(rows().length >= 6 && ['weather.fold', 'weather.piles', 'weather.bottom', 'weather.overFull', 'weather.balls'].every(key => rows().includes(key)), `${mode}: ${rows()}`);
    assert.ok(!rows().some(key => ['weather.often', 'weather.every', 'weather.lasts'].includes(key)) && !isOn(it.on('event:snow')), mode);
    stop();
    assert.deepEqual(rows(), [], `${mode}: it is over`);
    // The pointer is below, then above.
    await snow(); rows(); section('of-mode').onpointerover(at(150)); stop();
    assert.ok(rows().length, `${mode}: under the pointer they stay`);
    const before = it.does.redraws;
    section('of-mode').onpointerleave({ relatedTarget: node(true) });
    assert.ok(rows().length, 'on its way to what is below');
    section('for-all').onpointerleave({ relatedTarget: null });
    assert.deepEqual([rows(), it.does.redraws], [[], before + 1], `${mode}: and go when it leaves`);
    section('of-mode').onpointerover(at(50)); await snow(); rows(); stop();
    assert.deepEqual(rows(), [], `${mode}: above them nothing moves`);
    // The focus is in one of them.
    await snow(); rows(); section('of-mode').onfocusin({ target: node(true) }); stop();
    assert.ok(rows().length, `${mode}: with the focus they stay`);
    section('of-mode').onfocusout({ target: node(true), relatedTarget: node(true) });
    assert.ok(rows().length, 'from one to the next');
    section('of-mode').onfocusout({ target: node(true), relatedTarget: node(null) });
    assert.deepEqual(rows(), [], mode);
  }
  assert.ok(Object.values(it.saved()).every(text => text === '{"on":{"snow":false}}'), 'nothing of a mode is changed by that');
});

test('a size nobody on the screen has is pale and has no switch', async t => {
  const it = await openEveryone(t, { ids: ['bit'] }), big = every(it.tree(), props => props['data-part'] === 'Big')[0];
  assert.equal(big.props.class, 'size nobodys');
  assert.deepEqual([textOf(big), every(big, props => props.role === 'switch').length], ['Big Nobody on screen can', 0]);
});

test('who comes while the page is open stands at the end, who goes is missing, and nothing else moves; also with all of it open', async t => {
  const it = await openEveryone(t, { ids: ['bit', 'clawd', 'tux', 'ares'] }), first = () => keysOf(every(it.tree(), props => props['data-part'] === 'Calm')[0]).filter(one => one.startsWith('show:'));
  it.seen.splice(3);
  const before = first();
  it.seen.push('ares');
  assert.deepEqual(first(), before);
  it.seen.splice(0, 1);
  assert.deepEqual(first().slice(0, 3), before.filter(one => !one.startsWith('show:bit')));
  opened(it);
  const open = first();
  assert.ok(open.some(one => one.startsWith('show:ares ')) && open.length > 12);
  it.seen.pop();
  assert.deepEqual(first(), open.filter(one => !one.startsWith('show:ares ')));
});

test('a change in another window is seen at the next drawing', async t => {
  const it = await openEveryone(t, { ids: THEM });
  assert.ok(isOn(it.on('event:fights')));
  it.app.elsewhere('modes.lively', '{"on":{"fights":false}}');
  assert.ok(!isOn(it.on('event:fights')));
  assert.ok(it.on('reset'));
});

test('each of several last resorts has its tile, and that one is shown', async t => {
  const it = opened(await openEveryone(t, { ids: ['clawd'] })), epic = every(it.tree(), props => props['data-part'] === 'Epic')[0], { play } = it.does, asked = [];
  it.does.play = (id, key, how, ...more) => { asked.push([id, key, how?.ultra]); return play(id, key, how, ...more); };
  assert.deepEqual(keysOf(epic).filter(key => key.startsWith('show:')), ['show:clawd epic:ultracode', 'show:clawd epic:ultrathink']);
  await it.press('show:clawd epic:ultracode'); await it.press('show:clawd epic:ultrathink');
  assert.deepEqual(asked, [['clawd', 'fight.ultra', 'ultracode'], ['clawd', 'fight.ultra', 'ultrathink']]);
});

test('a tile and a nap are seen with that companion alone, an event with all of them', async t => {
  // (The first tile of Clawd's, whichever that is: what stands in a row changes with what the others have.)
  const it = await openEveryone(t, { ids: THEM }), tile = keysOf(it.tree()).find(one => one.startsWith('show:clawd ')), [, key] = tile.match(/:([^:]+)$/);
  await it.press(tile); await it.press('show:naps'); await it.press('show:fights'); await it.press('show:bugs');
  const alone = id => ({ scene: 'wide', cast: [id] });
  assert.deepEqual(it.at.played, [{ id: 'clawd', key, picture: alone('clawd') }, { id: 'bit', key: 'nap', picture: alone('bit') }, { id: 'everyone', key: 'fights', picture: undefined }, { id: 'everyone', key: 'bugs', picture: undefined }]);
});

test('why none of a size can come is said once only if it is one place that helps, else each tile leads to its own', async t => {
  const duel = { 'does:fight.duel': false }, it = await openEveryone(t, { ids: ['ares', 'zeus', 'clawd'], saved: its({ ares: duel, zeus: duel, clawd: duel }) }), keys = () => keysOf(partOf(it.tree(), 'Epic'));
  assert.ok(!keys().includes('off:epic'));
  const ways = keys().filter(key => key.startsWith('tick:'));
  assert.deepEqual(ways.map(key => key.slice(5).split(' ')[0]).sort(), ['ares', 'clawd', 'clawd', 'zeus']);
  for (const key of ways) {
    await it.press(key);
    assert.deepEqual([it.at.into.at(-1), it.at.focused.at(-1)], [['one', { id: key.slice(5).split(' ')[0], tab: 'moves', mode: null }], 'does:fight.duel']);
    it.place.go('everyone');
  }
  // One of them alone, and all of them for one reason: once, beside the name.
  it.seen.splice(1);
  assert.deepEqual(keys().filter(key => /^(off|tick):/.test(key)), ['off:epic']);
  it.seen.push('zeus', 'clawd');
  it.app.elsewhere('modes.lively', '{"on":{"fights":false}}');
  assert.deepEqual([keys().filter(key => key.startsWith('off:')), textOf(partOf(it.tree(), 'Epic')).match(/Fights: off/g).length], [[], 1]);
});

test('what holds for everyone says who has it otherwise, and leads there', async t => {
  const it = await openEveryone(t, { ids: THEM, saved: its({ bit: { 'does:text': false } }) }), tile = () => tileOf(it.tree(), 'does:text'), says = () => textOf(tile()).replace('Sits on text', '').trim(), seen = () => [says(), isOn(it.on('does:text')), isPale(tile())];
  assert.deepEqual(seen(), ['All but Bit', true, false]);
  await it.press('except:does:text');
  assert.deepEqual([it.at.into.at(-1), it.at.focused.at(-1)], [['one', { id: 'bit', tab: 'moves', mode: null }], 'does:text']);
  it.place.go('everyone');
  it.app.elsewhere('modes.of.tux', '{"lively":{"does:text":false}}');
  assert.deepEqual(seen(), ['All but 2', true, false]);
  it.seen.splice(0, 4, 'bit', 'tux');
  assert.deepEqual(seen(), ['Off on their own pages', true, true], 'nobody there does it, and it stays ticked for whoever comes');
  await it.press('except:does:text');
  assert.deepEqual([it.at.into.at(-1), it.at.focused.at(-1)], [['one', { id: 'bit', tab: 'moves', mode: null }], 'does:text']);
  it.place.go('everyone');
  it.seen.splice(0, 2, ...THEM);
  await it.press('does:text');
  assert.deepEqual(seen(), ['Everyone', false, true], 'off for all, they are no exceptions');
  for (const id of ['bit', 'ares']) it.app.elsewhere(`modes.of.${id}`, '{"lively":{"does:text":true}}');
  assert.deepEqual(seen(), ['Only 2', false, true]);
  it.app.elsewhere('modes.of.ares', null);
  assert.deepEqual(seen(), ['Only Bit', false, true]);
  // Where all of it is open, too, and in another mode nobody has it otherwise.
  it.place.fold('everyone:calm', true);
  assert.equal(says(), 'Only Bit');
  it.to('wild');
  assert.equal(says(), '');
});

test('who has file basketball otherwise is said just so: the bin has its switch', async t => {
  const bin = await openEveryone(t, { ids: ['recycle-bin'], saved: its({ 'recycle-bin': { 'does:basketball': false } }) }), ball = tileOf(bin.tree(), 'does:basketball');
  assert.match(textOf(ball), /Off on their own pages$/);
  assert.ok(isPale(ball) && isOn(bin.on('does:basketball')));
});

test('an event says who takes no part in it, by a page of their own, and is pale where nobody does', async t => {
  const rows = { parties: ['does:party.join', 'does:party.host'], fights: ['does:fight.duel'], bugs: ['does:pests'], evil: ['does:fight.evil'], pointer: ['does:pointer'], naps: ['does:nap'] };
  const off = ids => its(Object.fromEntries(ids.map(id => [id, Object.fromEntries(Object.values(rows).flat().map(name => [name, false]))])));
  const it = await openEveryone(t, { ids: ['bit', 'ares', 'tux'], saved: { 'modes.lively': allOn(), ...off(['bit']) } });
  const says = event => every(lineOf(it.tree(), event), props => props['data-focus'] === `except:${event}`).map(textOf)[0] ?? null, seen = event => [says(event), isOn(it.on(`event:${event}`)), isPale(lineOf(it.tree(), event))];
  for (const [event, [name]] of Object.entries(rows)) {
    assert.deepEqual(seen(event), ['All but Bit', true, false], event);
    await it.press(`except:${event}`);
    assert.deepEqual([it.at.into.at(-1), it.at.focused.at(-1)], [['one', { id: 'bit', tab: 'moves', mode: null }], name]);
    it.place.go('everyone');
  }
  for (const [key, text] of Object.entries(off(['ares', 'tux']))) it.app.elsewhere(key, text);
  for (const [event, [name]] of Object.entries(rows)) {
    assert.deepEqual(seen(event), ['Off on their own pages', true, true], event);
    await it.press(`except:${event}`);
    assert.deepEqual([it.at.into.at(-1), it.at.focused.at(-1)], [['one', { id: 'bit', tab: 'moves', mode: null }], name]);
    it.place.go('everyone');
  }
  // (One of the two rows is enough for parties.)
  it.app.elsewhere('modes.of.bit', '{"lively":{"does:party.join":false}}');
  assert.deepEqual(seen('parties'), ['All but 2', true, false]);
  assert.equal(says('snow'), null, 'it falls for everybody');
  it.app.elsewhere('modes.lively', null);
  assert.deepEqual(seen('evil'), [null, false, true], 'and with the event off there is nothing to say');
});

test('each mode keeps the Undo of its own reset', async t => {
  const it = await openEveryone(t, { ids: THEM, saved: { 'modes.lively': '{"on":{"fights":false}}', 'modes.ambient': '{"on":{"snow":true}}', 'modes.of.bit': '{"lively":{"does:text":false},"ambient":{"does:text":false}}' } }), before = it.saved(), says = () => textOf(every(it.tree(), props => props['data-focus'] === 'reset')[0]);
  await it.press('reset'); it.to('ambient'); await it.press('reset');
  assert.deepEqual([it.saved(), says()], [{}, 'Undo']);
  it.to('lively');
  assert.equal(says(), 'Undo');
  await it.press('reset');
  assert.deepEqual([it.saved()['modes.lively'], it.saved()['modes.ambient'], says()], [before['modes.lively'], undefined, 'Reset']);
  it.to('ambient');
  assert.equal(says(), 'Undo');
  await it.press('reset');
  assert.deepEqual(it.saved(), before);
  // Once something newer was set there is nothing to take back.
  await it.press('reset'); await it.press('event:snow'); await it.press('event:snow');
  assert.equal(says(), 'Reset');
});

test('moves that come later are asked for, and every size says that it waits for them', async t => {
  const waits = new Set(['bit']), it = await openEveryone(t, { ids: ['bit'], screen: 'ambient', waits }), loading = size => every(partOf(it.tree(), size), props => props.class === 'loading').map(textOf);
  for (const size of ['Calm', 'Playful', 'Big', 'Epic']) assert.deepEqual([loading(size), every(partOf(it.tree(), size), props => /^movetile\b/.test(props.class ?? '')).length, textOf(partOf(it.tree(), size)).includes('Nobody')], [['Loading…'], 0, false], size);
  assert.deepEqual(it.at.asked, ['bit'], 'once');
});

test('with others there, what they have stands there, and that something is missing is said', async t => {
  const waits = new Set(['bit']), some = await openEveryone(t, { ids: ['clawd', 'bit'], waits });
  const calm = partOf(some.tree(), 'Calm');
  assert.ok(every(calm, props => /^movetile\b/.test(props.class ?? '')).length > 2 && every(calm, props => props.class === 'loading').length === 1);
  assert.ok(!keysOf(calm).some(key => key.includes('bit ')));
  waits.clear();
  some.place.fold('everyone:calm', true);
  assert.ok(keysOf(partOf(some.tree(), 'Calm')).some(key => key.includes('bit ')) && !every(some.tree(), props => props.class === 'loading').length);
});

test('snow switched off in another window: whoever was on one of its rows is on its switch', async t => {
  const it = await openEveryone(t, { ids: THEM, screen: 'ambient' }), page = openPage(), container = document.createElement('div'), lit = '{"on":{"snow":true}}';
  it.run.setOptions({ weather: { often: oftenFor({ every: 30, lasts: 5 }) } });
  it.place.fold('weather.fold', true);
  page.body.append(container);
  const focus = createFocus({ root: container, container, redraw() {}, reveal() {} }), render = () => { const after = focus.before(); draw(container, [it.tree()]); after(); };
  it.app.elsewhere('modes.ambient', lit); render();
  const rows = container.querySelectorAll('[data-focus^="weather."]').map(node => node.dataset.focus).filter(key => !['weather.now', 'weather.stop'].includes(key));
  assert.ok(rows.length >= 9 && ['weather.often', 'weather.every', 'weather.fold', 'weather.piles', 'weather.atYou:all'].every(key => rows.includes(key)), String(rows));
  for (const key of rows) {
    focus.control(key).focus();
    it.app.elsewhere('modes.ambient', null); render();
    assert.equal(page.focus(), 'event:snow', key);
    it.app.elsewhere('modes.ambient', lit); render();
  }
});

test('the big picture snows once the switch counts, and not when it was refused', async t => {
  const it = await openEveryone(t, { ids: THEM, screen: 'ambient' }), press = async () => { await it.press('event:snow'); await wait(0); };
  it.app.plans.push('full');
  await press();
  assert.deepEqual([isOn(it.on('event:snow')), it.at.snows, it.at.said.length], [false, [], 1]);
  await press();
  assert.deepEqual([isOn(it.on('event:snow')), it.at.snows], [true, [true]]);
  it.app.plans.push('failed');
  await press();
  assert.deepEqual([isOn(it.on('event:snow')), it.at.snows], [true, [true]], 'it goes on');
  await press();
  assert.deepEqual([isOn(it.on('event:snow')), it.at.snows], [false, [true, false]]);
  // Whoever has left the page by then sees no snow where they are.
  it.on('event:snow').onclick({ stopPropagation() {} });
  it.place.go('settings'); await it.history.settled(); await wait(0);
  assert.deepEqual([it.saved(), it.at.snows], [{ 'modes.ambient': '{"on":{"snow":true}}' }, [true, false]]);
});

test('how often it snows is one word for all four modes, also as long as nobody chose', async t => {
  const it = await openEveryone(t, { ids: THEM, saved: Object.fromEntries(NAMES.map(mode => [key(mode), allOn()])) }), says = () => NAMES.map(mode => { it.to(mode); return textOf(every(it.tree(), props => props['data-focus'] === 'weather.often')[0]); });
  assert.deepEqual(says(), NAMES.map(() => 'Rarely'));
  assert.deepEqual([...new Set(NAMES.map(mode => row(mode).clocks.snow))], ['rarely'], 'as it comes by itself');
  it.run.setOptions({ weather: { often: 'often' } });
  assert.deepEqual(says(), NAMES.map(() => 'Often'));
});

test('in the preview it snows by the switch of the mode, also when the mode is another one', async t => {
  const values = new Map(), store = { get: (key, otherwise = null) => values.get(key) ?? otherwise, set: (key, value) => values.set(key, value) }, picked = previewModes('ambient', store, globalThis, { changeable: true });
  const world = await live(['bit'], { storage: store, weather: () => import('../engine/weather/index.js'), options: { ...picked.options, snowByMode: true } }), { runtime } = world;
  t.after(() => world.close());
  const modes = picked.bind(runtime, () => {}), snows = () => runtime.inspect.inForce().kind === 'snow', turn = (mode, on) => modes.change(({ is }) => ({ was: { [key(mode)]: is[key(mode)] ?? null }, now: { [key(mode)]: withTick(is[key(mode)] ?? null, 'on', 'snow', on) } }));
  assert.ok(!snows());
  await turn('ambient', true);
  assert.ok(snows());
  runtime.commands.startShower();
  assert.ok(runtime.commands.stopSnow(), 'Snow now begins a shower');
  for (const mode of ['relaxed', 'lively', 'wild']) { await modes.set(mode); assert.ok(snows(), mode); }
  await turn('lively', false);
  for (const [mode, is] of [['lively', false], ['relaxed', true], ['ambient', true]]) { await modes.set(mode); assert.equal(snows(), is, mode); }
  await turn('ambient', false);
  assert.ok(!snows());
  await modes.snowNow();
  assert.ok(snows(), 'for once');
});
