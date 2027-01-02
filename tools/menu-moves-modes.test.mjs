// The tab Moves of one companion where a person can change the modes (ui/menu/pages/moves-modes.js), read as the plain tree it is: each row in each mode with every
// switch above it on and off says what the engine says, the four modes have the same rows, and every name has one row.
//   node --test tools/menu-moves-modes.test.mjs
import { MODES, KEY, add, offIn, open, play } from './lib/drawn-modes.mjs';      // (first: it sets up a page without a browser)
import { ID, small } from './lib/drawn-skins.mjs';
import { settle } from './lib/skin-windows.mjs';
import { hides, press as keydown } from './lib/pretend-page.mjs';
import { every, isOn, openEveryone, textOf } from './lib/everyone-page.mjs';
import { designs } from './lib/live.mjs';
import { OURS, SKINS } from './lib/mode-rows.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { MODE_EVENTS, MODE_SIZES, namesFor } = await import('../engine/mode-names.js'), { loadAbilities, readyUltras } = await import('../engine/abilities.js'), { ROWS_OF } = await import('../engine/mode-verdict.js');
const { follow } = await import('../ui/menu/off-words.js'), { changeable, modeOf, offWithout, press, rowIn, switchIn, tickOfRow } = await import('../ui/menu/mode-ticks.js');
const { activity, moves } = await import('../ui/menu/pages/moves.js'), { movesOf } = await import('../ui/menu/pages/moves-list.js'), { withOwn } = await import('../ui/menu/pages/moves-own.js');
const { COLUMNS } = await import('../ui/menu/css/moves-modes.js'), { h } = await import('../ui/menu/tree.js');

const SKIN = 'skin-keeper', BIN = 'recycle-bin', THEM = ['bit', 'ares', 'ghost', SKIN, BIN], GROUPS = ['walk', 'sleep', 'travel', 'free', 'dances', 'attacks'];
designs[SKIN] = SKINS[SKIN];
const keyOf = mode => `modes.${mode}`, on = (events, sizes = events) => JSON.stringify({ on: { ...Object.fromEntries(MODE_EVENTS.map(one => [one, events])), ...Object.fromEntries(MODE_SIZES.map(one => [one, sizes])) } });
const inAll = text => Object.fromEntries(MODES.map(mode => [keyOf(mode), text]));
const allOpen = it => { for (const key of GROUPS) it.place.fold(`moves:${key}`, true); return it; };
const isTile = ({ class: cls = '' }) => /^movetile\b/.test(cls) && !/\b(add|was)\b/.test(cls), focusOf = ({ props }) => props['data-focus'], focusOfNode = node => node.dataset.focus;
const tilesOf = tree => every(tree, isTile).map(node => ({ id: node.props.key, node, text: textOf(node), mark: every(node, props => ['checkbox', 'radio'].includes(props.role))[0]?.props ?? null, off: every(node, props => /\bis-off\b/.test(props.class ?? ''))[0]?.props ?? null }));
const sectionsOf = tree => every(tree, props => /^moves-of\b/.test(props.class ?? '')), section = (tree, title) => sectionsOf(tree).find(({ props }) => props['data-part'] === title);
const firstOf = (tree, title, columns) => tilesOf(section(tree, title)).filter(({ node }) => !node.props.class.includes(`past-${columns}`) || columns === null).map(({ id }) => id);

// One somebody made with animations of its own, and the others, each with its page: { does, place, id, tree(), elsewhere(key, text), to(mode) }.
const drawnSource = () => add(add(add(add(add(small(), 'idle', 1, { pick: true }), 'dance', 2, { pick: true }), 'travel', 3), 'idle', 4), 'fight', 5, { pick: true });
async function pageOf(t, id, { source = drawnSource(), ...options } = {}) {
  if (id !== ID) { const it = await openEveryone(t, { of: id, ids: [id], ...options }); return { ...it, id, undo: () => it.does.undo() }; }
  const it = await open(t, 'app', source, options), { does, place } = it.page;
  return { ...it, id, place, tree: () => h('div', {}, activity(place, does), moves(place, does)), on: key => every(h('div', {}, activity(place, does), moves(place, does)), props => props['data-focus'] === key)[0]?.props, tick: it.on };
}
const rowsOf = ({ does, place, id }) => { const me = does.runtime.inspect.all[id]; return withOwn({ does, place, me, byMode: true }, movesOf(does.runtime, me, does.host?.rows(me) ?? [], { byMode: true })).groups.flatMap(({ rows }) => rows).map(row => (!row.one && tickOfRow(me.design, row) === 'does:nap' ? { ...row, id: 'nap', tick: 'does:nap' } : row)); };

for (const id of [...THEM, ID]) {
  test(`${id}: every row in every mode, with every switch above it on and off, says what the engine says`, async t => {
    const it = allOpen(await pageOf(t, id)), { inspect } = it.does.runtime, { design } = inspect.all[id], names = new Map(rowsOf(it).map(row => [row.id, tickOfRow(design, row)]));
    assert.equal([...names.values()].filter(name => name === 'does:nap').length, 1, 'whether it sleeps has one row');
    let seen = 0;
    for (const mode of MODES) for (const events of [true, false]) for (const sizes of [true, false]) for (const duels of [true, false]) {
      it.to(mode);
      it.app.elsewhere(keyOf(mode), on(events, sizes));
      it.app.elsewhere(`modes.of.${id}`, duels ? null : JSON.stringify({ [mode]: { 'does:fight.duel': false, 'does:party.join': false } }));
      const said = `${mode}, events ${events}, sizes ${sizes}, duels ${duels}`, tree = it.tree(), groups = sectionsOf(tree);
      assert.equal(textOf(every(tree, props => props.class === 'mode-head')[0]), mode[0].toUpperCase() + mode.slice(1));
      for (const group of groups) {
        const isSaid = every(group, props => props['data-focus']?.startsWith('off:')).length === 1;
        for (const { id: row, node, mark, off, text } of tilesOf(group)) {
          const what = `${said}: ${row} ${text}`, name = names.get(row);
          assert.ok(names.has(row), what);
          if (!name) {
            // (How it walks, sleeps and attacks, and which of them: no switch of a mode. An attack that can't come at all says why.)
            assert.ok(!mark || mark.role === 'radio' || mark['data-choice'], what);
            if (['attack', 'beds'].includes(row)) assert.equal(!!off || isSaid, !['does:fight.duel', ...(row === 'attack' ? ['does:pests'] : [])].some(one => inspect.whyNot(id, one, { mode, screen: mode }).length === 0), what);
            continue;
          }
          const tick = inspect.tickOf(id, name, mode), whys = tick && inspect.whyNot(id, name, { mode, screen: mode });
          seen++;
          if (mark) assert.equal(isOn(mark), !!whys && !whys.length, `${what} ${JSON.stringify(whys)}`);
          else if (tick) {
            assert.ok(tick.on || whys.some(({ why }) => why === 'size'), `${what}: what is off itself can be switched`);
            assert.ok((off || isSaid) && whys.some(({ why }) => ['event', 'row', 'size', 'lessFlashing', 'screenMode'].includes(why)), `${what} ${JSON.stringify(whys)}`);
          }
          assert.ok(!(off && isSaid && mark), what);
          assert.equal(node.props.class.includes('off'), !isOn(mark), what);
        }
      }
    }
    assert.ok(seen > 200, String(seen));
  });

  test(`${id}: with everything on the four modes have the same rows, in the same order, and all of them are on`, async t => {
    const it = allOpen(await pageOf(t, id, { saved: inAll(on(true)) })), rows = {};
    for (const mode of MODES) {
      it.to(mode);
      const tree = it.tree();
      rows[mode] = every(tree, props => props['data-focus'] && props['data-focus'] !== 'mode').map(focusOf);
      const off = tilesOf(tree).filter(({ mark, off }) => off || mark?.role === 'checkbox' && !mark['data-choice'] && !isOn(mark)).map(({ id }) => id);
      assert.deepEqual(off.filter(one => !/^(ready:|my-)/.test(one)), [], mode);
    }
    for (const mode of MODES) assert.deepEqual(rows[mode], rows.lively, mode);
    assert.ok(rows.lively.length > 20, String(rows.lively.length));
  });
}

test('everything that has a name for it has one row, for all companions', async () => {
  await loadAbilities(Object.values(OURS));
  const { runtime } = (await import('./lib/mode-rows.mjs')).menuWith({ designs: { ...OURS, ...SKINS } }), keys = design => ['near', 'nap', 'pests:bug', 'fight.ultra', 'fight.beds', ...(namesFor(design) ?? []).map(({ name }) => name.slice(name.indexOf(':') + 1)).map(id => (id === 'nap' ? 'nap' : id))];
  for (const [id, me] of Object.entries(runtime.inspect.all)) {
    const { design } = me, rows = movesOf({ ...runtime, showMe: { list: () => [...keys(design), ...namesFor(design).filter(({ name }) => name.startsWith('attack:')).map(({ name }) => `attack.${name.slice(7)}`)].map(key => ({ key })) } }, me, [], { byMode: true }).flatMap(group => group.rows), ticks = rows.map(row => tickOfRow(design, row)).filter(Boolean);
    assert.equal(new Set(ticks).size, ticks.length, id);
    assert.equal(new Set(rows.map(row => row.id)).size, rows.length, id);
    // (Basketball has its switch under Everyone, and where its files go. What it does in the snow goes with Snow.)
    assert.deepEqual(namesFor(design).map(({ name }) => name).filter(name => !ticks.includes(name) && name !== 'does:basketball' && !name.startsWith('snow:') && !name.startsWith('play:')), [], id);
    assert.equal(rows.filter(row => row.special).length, readyUltras(design).length, id);
  }
});

test('a press is saved for this companion and the mode that is shown, and each is one Undo', async t => {
  const it = allOpen(await pageOf(t, 'bit', { screen: 'ambient' })), [one] = OURS.bit.moves.travel;
  await it.press(`does:${one}`); await it.press('does:nap');
  it.place.mode = 'wild';
  await it.press(`does:${one}`);
  assert.deepEqual(it.saved(), { 'modes.of.bit': JSON.stringify({ ambient: { [`travel:${one}`]: true, 'does:nap': false }, wild: { [`travel:${one}`]: false } }) });
  for (let i = 0; i < 3; i++) await it.undo();
  assert.deepEqual([it.saved(), it.problems], [{}, []]);
});

test('the last attack for fights stays, and its switch says so', async t => {
  const it = allOpen(await pageOf(t, 'ares')), attacks = () => tilesOf(section(it.tree(), 'Attacks')).filter(({ id }) => id.startsWith('attack.')), last = () => attacks().filter(({ mark }) => isOn(mark));
  while (last().length > 1 && !last()[0].mark['aria-disabled']) await it.press(`does:${last()[0].id}`);
  const [{ id, mark }] = last();
  assert.deepEqual([last().length, mark['aria-disabled'], mark.title], [1, 'true', 'Keep at least one']);
  assert.ok(attacks().length > 5 && attacks().every(one => one.id === id || !isOn(one.mark)));
});

test('whose switches these are stands above them: the mode of this companion, and beside it what it or the others have now', async t => {
  const it = await pageOf(t, 'bit', { screen: 'lively' }), says = () => textOf(every(it.tree(), props => props.class === 'mode-head')[0]);
  assert.equal(says(), 'Lively');
  it.own.bit = 'ambient';
  assert.equal(says(), 'Ambient On screen now: Lively');
  it.own.bit = 'still';
  assert.equal(says(), 'Lively Bit now: Still');
  assert.equal(modeOf(it.does, 'bit'), 'lively');
  it.own.bit = null; it.place.mode = 'wild';
  assert.equal(says(), 'Wild Bit now: Lively');
  // Choosing a mode shows that one's switches.
  const menu = every(it.tree(), props => props['data-focus'] === 'mode')[0];
  assert.ok(menu);
  it.place.mode = null; it.to('relaxed');
  assert.equal(says(), 'Relaxed');
});

test('what is off is said once beside its group, and leads there; a way back to a row opens its group', async t => {
  const it = await pageOf(t, 'ares', { saved: { 'modes.lively': '{"on":{"fights":false,"bugs":false}}' } });
  const attacks = section(it.tree(), 'Attacks');
  assert.match(textOf(attacks), /^Attacks Fights: off/);
  assert.equal(tilesOf(attacks).filter(({ off }) => off && off['data-focus'] !== 'does:pests' && off['data-focus'] !== 'does:fight.evil').length, 0);
  assert.ok(tilesOf(attacks).every(({ mark }) => !mark));
  it.to('wild');
  assert.match(textOf(section(it.tree(), 'Sleep')), /^Sleep Naps: off Shield nap/, 'at the same place where there is only one');
  it.to('lively');
  await it.press('off:attacks');
  assert.deepEqual([it.at.into.at(-1), it.at.focused.at(-1)], [['everyone', { mode: null }], 'event:fights']);
  it.place.go('one', { id: 'ares', tab: 'moves' });
  follow(it.does, { page: 'one', id: 'ares', mode: 'ambient', focus: 'does:fight.duel' });
  assert.deepEqual([it.place.mode, it.place.isOpen('moves:attacks'), it.at.focused.at(-1)], ['ambient', true, 'does:fight.duel']);
  follow(it.does, { page: 'one', id: 'ares', mode: 'lively', focus: 'does:fight.duel' });
  assert.equal(it.place.mode, null, 'its own mode is shown without being named again');
});

test('the same words that lead to several places are said by each of them, and each leads to its own', async t => {
  const it = allOpen(await openEveryone(t, { of: 'tux', ids: ['tux', 'bit'], screen: 'ambient', own: { tux: 'lively' }, saved: { 'modes.lively': '{"on":{"bugs":false,"evil":true}}' } }));
  const ways = () => tilesOf(section(it.tree(), 'Attacks')).filter(({ off }) => off).map(({ id, off }) => [id, off['data-focus']]), leads = { 'fight.evil': 'event:evil', pests: 'event:bugs' };
  assert.deepEqual(every(section(it.tree(), 'Attacks'), props => props['data-focus'] === 'off:attacks'), []);
  assert.deepEqual(ways().map(([id]) => id).sort(), ['attack', 'fight.duel', 'fight.evil', 'pests']);
  for (const [id, key] of ways()) {
    await it.press(key);
    assert.deepEqual([it.at.into.at(-1)[0], it.at.focused.at(-1)], ['everyone', leads[id] ?? 'event:fights'], id);
    it.place.go('one', { id: 'tux', tab: 'moves' });
  }
});

for (const id of [...THEM, 'cat', 'clawd', ID]) test(`${id}: whatever Everyone says somebody has otherwise, its switch is there under this name`, async t => {
  const it = allOpen(await pageOf(t, id)), { inspect } = it.does.runtime;
  it.app.elsewhere(keyOf('lively'), on(true)); it.to('lively');
  const keys = new Set(every(it.tree(), props => ['checkbox', 'switch'].includes(props.role)).map(focusOf));
  for (const event of MODE_EVENTS) if (event !== 'snow' && inspect.canAt(id, event)) assert.ok(ROWS_OF[event].some(row => keys.has(`does:${row}`)), `${id} ${event}`);
  if (inspect.tickOf(id, 'does:text', 'lively')) assert.ok(keys.has('does:text'), id);
});

test('an attack and beds without a switch say what they wait for', async t => {
  const it = await pageOf(t, BIN), [attack] = rowsOf(it).filter(({ id }) => id === 'attack'), off = () => offWithout(it.does, 'lively', { id: BIN, row: attack });
  assert.ok(attack);
  assert.equal(off(), null);
  it.app.elsewhere('modes.lively', '{"on":{"fights":false}}');
  assert.equal(off(), null, 'it still goes at bugs');
  it.app.elsewhere('modes.lively', '{"on":{"fights":false,"bugs":false}}');
  assert.deepEqual([off().what, off().event], ['event', 'fights']);
  it.app.elsewhere('modes.lively', null);
  it.app.elsewhere(`modes.of.${BIN}`, '{"lively":{"does:fight.duel":false,"does:pests":false}}');
  assert.deepEqual([off().what, off().name, off().leadsTo.id], ['row', 'does:fight.duel', BIN]);
  const text = tilesOf(section(it.tree(), 'Attacks')).find(({ id }) => id === 'attack').text;
  assert.match(text, /Fights others: off/);
});

for (const id of THEM) test(`${id}: each way from what is off helps; gone one after the other, they bring every row back to its switch`, async t => {
  const it = await pageOf(t, id);
  for (const mode of MODES) {
    const { design } = it.does.runtime.inspect.all[id], all = JSON.parse(on(false)), its = { 'does:fight.duel': false, 'does:pests': false, 'does:party.join': false };
    const now = row => { const name = tickOfRow(design, row), { kind = null, off = null } = name ? rowIn(it.does, mode, { id, name }) : { off: offWithout(it.does, mode, { id, row }) }; return { off, kind }; };
    const rows = rowsOf(it).filter(row => !row.own && !row.run);
    for (const row of rows) {
      const is = structuredClone(all), ticks = { ...its }, steps = [];
      const save = () => { it.app.elsewhere(keyOf(mode), JSON.stringify(is)); it.app.elsewhere(`modes.of.${id}`, JSON.stringify({ [mode]: ticks })); };
      for (save(); now(row).off; save()) {
        const { off } = now(row), { focus, page } = off.leadsTo, [kind, what] = focus.split(':');
        steps.push(focus);
        assert.ok(steps.length < 6 && new Set(steps).size === steps.length, `${id} ${mode} ${row.id}: ${steps}`);
        if (page === 'one') ticks[focus] = true; else { assert.ok(kind !== 'size' || !switchIn(it.does, mode, what).off || switchIn(it.does, mode, what).off.what !== 'nobody'); is.on[what] = true; }
      }
      assert.ok([null, 'switch'].includes(now(row).kind), `${id} ${mode} ${row.id}`);
    }
  }
});

test('a last resort of one that isn’t on the screen says that Epic is off, and leads nowhere while nobody there has it', async t => {
  const it = await openEveryone(t, { of: 'ares', ids: ['bit', 'ares'], saved: { 'modes.lively': '{"on":{"epic":false}}' } }), says = () => every(tilesOf(allOpen(it).tree()).find(({ id }) => id === 'ultra').node, props => /\bis-off\b/.test(props.class ?? ''))[0];
  assert.deepEqual([textOf(says()), says().tag], ['Epic: off', 'button']);
  it.seen.splice(1);
  assert.deepEqual([textOf(says()), says().tag], ['Epic: off', 'span']);
});

test('one row of tiles at every width, and the button only where there is more; what is on comes first and nothing moves by a press', async t => {
  const it = await pageOf(t, 'bit', { screen: 'ambient' }), free = columns => firstOf(it.tree(), 'Free time', columns), places = columns => tilesOf(section(it.tree(), 'Free time')).filter(({ node }) => !node.props.class.includes(`past-${columns}`)).length;
  for (const columns of COLUMNS) assert.ok(places(columns) <= columns, String(columns));
  const before = free(null), marks = () => tilesOf(section(it.tree(), 'Free time')).map(({ mark }) => isOn(mark));
  assert.deepEqual(marks(), marks().toSorted((a, b) => b - a), 'on before off');
  await it.press(`does:${before[0]}`);
  assert.deepEqual(free(null), before);
  const all = every(it.tree(), props => props['data-focus'] === 'moves:free')[0];
  assert.match(textOf(all), /^All \d+$/);
  assert.equal(every(it.tree(), props => props['data-focus'] === 'moves:walk').length, 0);
  it.place.fold('moves:free', true);
  const open = tilesOf(section(it.tree(), 'Free time'));
  assert.equal(`All ${open.length}`, textOf(all));
  assert.ok(open.every(({ node }) => !node.props.class.includes('past-')));
  assert.deepEqual(open.slice(0, before.length).map(({ id }) => id), before);
});

test('as groups: what is off stands in the group’s row, and there is no count of what can’t be switched', async t => {
  const it = await openEveryone(t, { of: 'bit', ids: ['bit'], ways: 'groups', saved: { 'modes.lively': '{"on":{"fights":false,"bugs":false}}' } });
  const group = title => every(it.tree(), (props, node) => node.tag === 'section' && props['data-part'] === title)[0];
  assert.match(textOf(group('Attacks')), /^Attacks Fights: off$/);
  const count = () => textOf(group('Free time')).match(/ of (\d+)$/)?.[1], all = count();
  it.app.elsewhere('modes.lively', '{"on":{"fights":false,"bugs":false,"snow":false,"pointer":false}}');
  assert.equal(count(), all, 'as many as there are, whatever is off');
  it.place.fold('moves:attacks', true);
  assert.equal(every(group('Attacks'), props => props['data-focus'] === 'off:attacks').length, 1);
  assert.equal(every(group('Attacks'), props => props.role === 'checkbox').length, 0);
});

test('somebody’s own: one that isn’t picked is a switch that is off, on is picked and ticked in one step, and deleted it keeps its ticks', async t => {
  const it = allOpen(await pageOf(t, ID, { saved: { [KEY]: offIn(play(4)) } })), tile = n => tilesOf(it.tree()).find(({ id }) => id.endsWith(play(n).slice(5))), before = [it.file(), it.saved()];
  assert.deepEqual([tile(1), tile(4)].map(({ mark }) => [mark.role, isOn(mark)]), [['checkbox', true], ['checkbox', false]]);
  const click = async n => { tile(n).mark.onclick({ stopPropagation() {}, currentTarget: {} }); await it.history.settled(); await settle(); };
  await click(4);
  assert.deepEqual([isOn(tile(4).mark), it.tick(play(4))], [true, ['lively']]);
  await it.undo();
  assert.deepEqual([it.file(), it.saved(), isOn(tile(4).mark)], [...before, false]);
  await it.redo();
  // (Off in its last mode it stays picked.)
  const file = it.file();
  await click(4);
  assert.deepEqual([it.file(), isOn(tile(4).mark)], [file, false]);
  await click(4);
  const saved = it.saved();
  const own = play(4).slice(5), kept = tilesOf(it.tree()).map(({ id }) => id);
  rowsOf(it).find(({ id }) => id.endsWith(own)).own.does.remove();
  await settle();
  assert.deepEqual([it.saved(), tile(4)], [saved, undefined]);
  const gone = every(it.tree(), props => props.class === 'movetile was');
  assert.deepEqual([gone.length, kept.length - tilesOf(it.tree()).length], [1, 1], 'what brings it back stands in its place');
  await it.undo();
  assert.deepEqual([it.saved(), isOn(tile(4).mark), tilesOf(it.tree()).map(({ id }) => id)], [saved, true, kept]);
});

test('which drawing walks, sleeps and attacks is the same in every mode, and says nothing of modes', async t => {
  const it = allOpen(await pageOf(t, ID)), radios = {};
  for (const mode of MODES) { it.to(mode); radios[mode] = tilesOf(it.tree()).filter(({ mark }) => mark?.role === 'radio').map(({ id, mark, off, text }) => [id, isOn(mark), !!off, text]); }
  for (const mode of MODES) assert.deepEqual(radios[mode], radios.lively, mode);
  assert.ok(radios.lively.length > 10 && radios.lively.every(([, , off]) => !off));
  assert.ok(!textOf(it.tree()).includes('Not in'));
  // (How it plays with the pointer is such a choice, too: it can be off in a mode, and the choice doesn't say that it happens.)
  assert.ok(radios.lively.some(([id]) => id.includes(':pointer:')));
  for (const key of GROUPS) it.place.fold(`moves:${key}`, false);
  it.to('lively');
  const sleeps = tilesOf(section(it.tree(), 'Sleep'));
  assert.deepEqual(sleeps.slice(0, 2).map(({ id, mark }) => [id, mark.role, isOn(mark)]), [['nap', 'checkbox', true], [sleeps[1].id, 'radio', true]], 'the chosen one is in view in the smallest window');
});

test('the arrow keys choose only among what is to be seen, not in the rest of a closed group or what a narrow window hides', async t => {
  const it = await pageOf(t, ID, { source: small() }), { page } = it, hidden = `.past-${COLUMNS[0]}`;
  const radios = () => page.part('walk').querySelectorAll('[data-choice="walk"]'), chosen = () => radios().find(node => node.getAttribute('aria-checked') === 'true');
  page.render();
  assert.ok(radios().length > COLUMNS[0], 'more than stand there in a narrow window');
  for (const isOpen of [false, true]) {
    it.place.fold('moves:walk', isOpen); page.render();
    hides(hidden);
    const first = chosen(), there = radios().filter(node => !node.closest(hidden)).length, seen = new Set();
    for (let i = 0; i < there; i++) {
      chosen().focus(); keydown(chosen(), 'ArrowRight'); await settle();
      assert.ok(!chosen().closest(hidden), `${isOpen}: ${focusOfNode(chosen())}`);
      assert.deepEqual([document.activeElement, chosen().getAttribute('tabindex')], [chosen(), '0'], 'it has the focus, and the Tab key finds it');
      seen.add(focusOfNode(chosen()));
    }
    assert.deepEqual([chosen(), seen.size], [first, there], 'once round');
  }
});

test('the attack chosen for one somebody made stays chosen where none comes, and why stands beside the group', async t => {
  const it = await pageOf(t, ID, { source: small() }), attacks = () => section(it.tree(), 'Attacks'), isChosen = () => tilesOf(attacks()).some(({ mark }) => mark?.role === 'radio' && isOn(mark));
  it.to('ambient');
  assert.deepEqual([/^Attacks Fights: off/.test(textOf(attacks())), isChosen()], [true, true]);
  it.to('lively');
  assert.deepEqual([/^Attacks Fights: off/.test(textOf(attacks())), isChosen()], [false, true]);
});

test('another mode while the page is open, a change in another window, and one that goes meanwhile', async t => {
  const it = allOpen(await pageOf(t, 'bit')), [one] = OURS.bit.moves.travel, mark = () => it.on(`does:${one}`), { all } = it.does.runtime.inspect;
  assert.ok(isOn(mark()));
  it.to('ambient');
  assert.ok(!isOn(mark()));
  it.app.elsewhere('modes.of.bit', JSON.stringify({ ambient: { [`travel:${one}`]: true } }));
  assert.ok(isOn(mark()));
  const gone = all.bit, going = mark();
  delete all.bit;
  try { going.onclick({ stopPropagation() {}, currentTarget: {} }); await it.history.settled(); } finally { all.bit = gone; }
  assert.ok(isOn(mark()));
  assert.equal(await press({ ...it.does }, 'nobody-here', 'ambient', { name: 'does:nap' }, false), false);
});

test('without modes to change, the page has none of this', async t => {
  const it = await openEveryone(t, { of: 'bit', ids: ['bit'], inForce: false, screen: 'ambient' }), tree = it.tree();
  assert.ok(!changeable(it.does));
  assert.equal(every(tree, ({ class: cls = '' }) => /mode-head|in-modes|past-|takes-|is-off/.test(cls)).length, 0);
  assert.ok(textOf(tree).includes('Basics'));
});
