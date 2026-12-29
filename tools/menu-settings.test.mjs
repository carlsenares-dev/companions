// Settings (ui/menu/pages/settings.js) with the rows a host has (ui/menu/host-rows.js), and the page of who opens the menu when clicked
// (ui/menu/pages/clicks.js). The pages are read as the plain trees they are; what only a browser knows is tools/webkit/page-settings.js
// and page-clicks.js.   node --test tools/menu-settings.test.mjs
import './lib/pretend-page.mjs';                              // (first: the small pictures want a page while they load)
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createPlace } = await import('../ui/menu/place.js'), { createHistory } = await import('../ui/menu/history.js'), { createChanges } = await import('../ui/menu/changes.js'), { createKnown } = await import('../ui/menu/known.js');
const { settings } = await import('../ui/menu/pages/settings.js'), { clicks, clicksSay } = await import('../ui/menu/pages/clicks.js'), { hostRows, versionRow } = await import('../ui/menu/host-rows.js');
const { makeCompanion } = await import('../engine/companion.js'), { applySettings } = await import('../engine/settings.js'), { LANGUAGES, setLanguage } = await import('../engine/i18n.js');
const { LOOK, readLook } = await import('../ui/theme.js'), { SOURCE_URL } = await import('../ui/source-code.js'), { STRINGS } = await import('../ui/strings.js');
const { loadSettings } = await import('../runtime/storage.js');

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const IDS = read('companions/index.json'), DESIGNS = Object.fromEntries(IDS.map(id => [id, read(`companions/${id}/design.json`)])), MINE = 'my-000000000001';
const person = design => { const me = makeCompanion(design, 4); applySettings(me, {}); return me; };
const EVERYBODY = Object.fromEntries(IDS.map(id => [id, person(DESIGNS[id])])), some = (...ids) => Object.fromEntries(ids.map(id => [id, EVERYBODY[id]]));

test('malformed preferences fall back independently of valid choices', () => {
  const bad = { toString: false };
  for (const [preferences, expected] of [
    [{ size: bad, activity: 'calm', parachute: { pattern: 'dots' } }, [0, 'calm', 'dots']],
    [{ size: '1', activity: bad, parachute: { pattern: 'dots' } }, [1, null, 'dots']],
    [{ size: -1, activity: 'calm', parachute: { pattern: bad } }, [-1, 'calm', 'plain']],
    [{ size: [1], activity: ['calm'], parachute: { pattern: 'constructor' } }, [0, null, 'plain']],
  ]) {
    const saved = new Map([['companion.bit', JSON.stringify(preferences)], ['companion.clawd', '{"size":2}']]);
    const bit = person(DESIGNS.bit), clawd = person(DESIGNS.clawd);
    applySettings(bit, loadSettings(saved, 'bit'));
    applySettings(clawd, loadSettings(saved, 'clawd'));
    assert.deepEqual([bit.size, bit.activity, bit.parachute.pattern], expected);
    assert.equal(clawd.size, 2);
  }
});
const later = () => { let settle; const promise = new Promise((done, fail) => { settle = { done, fail }; }); return { promise, ...settle }; }, settled = () => new Promise(done => setImmediate(done));

// Who opens the menu, as a host keeps it: one rule, and those that are set otherwise. writes: how much was asked of it.
function keeper(rule = false, own = {}) {
  let saved = { rule, own }, writes = 0;
  return {
    get writes() { return writes; }, of: id => saved.own[id] ?? saved.rule, saved: () => saved, restore(to) { writes++; saved = to; }, all(on) { writes++; saved = { rule: on, own: {} }; },
    set(id, on) { writes++; const { [id]: _, ...rest } = saved.own; saved = { rule: saved.rule, own: on === saved.rule ? rest : { ...rest, [id]: on } }; },
  };
}
function begin({ all = { ...EVERYBODY }, on = ['bit', 'clawd'], rows = {}, opens = keeper(), saved = {}, options = {}, openSource = null } = {}) {
  const store = new Map(Object.entries(saved)), at = { all, on: [...on], said: [], drawn: 0, revealed: [] }, now = { language: 'auto', systemLanguage: 'de', systemLanguageFrom: 'system', ...options };
  const runtime = { inspect: { get all() { return at.all; } }, getOptions: () => now, setOptions: more => { Object.assign(now, more); }, getCompanions: () => Object.keys(at.all), getPreference: (key, fallback = null) => store.get(key) ?? fallback, setPreference: (key, value) => { store.set(key, value); } };
  const place = createPlace(), history = createHistory(), laid = [], redraw = () => { at.drawn++; }, say = text => at.said.push(text), around = { onScreen: me => ({ on: at.on.includes(me.design.id), waits: false }) };
  const does = { place, runtime, around, known: createKnown(runtime), host: { settings: rows, opens, openSource }, has: { opens: !!opens }, isHidden: () => false, isNarrow: () => false, notices: () => [], onScreen: () => at.on, unfinished: () => new Set(), get look() { return readLook(runtime); },
    redraw, say, fold: key => place.fold(key), reveal: node => at.revealed.push(node), pop: key => { place.pop = key; }, lay: tree => laid.push(tree), into: page => place.into(page), turn: more => place.turn(more), goTo() {}, along() {}, back() {} };
  Object.assign(does, createChanges({ runtime, around, everyone: null, history, say, redraw }));
  place.go('settings');
  const tree = () => { laid.length = 0; return (place.page === 'clicks' ? clicks : settings)(place, does); }, on_ = key => every(tree(), props => props['data-focus'] === key)[0]?.props;
  return { at, place, does, runtime, store, opens, now, tree, on: on_, groups: () => every(tree(), props => props.class === 'part').map(({ props }) => props['data-part']),
    row: key => every(tree(), props => props['data-section'] === key)[0], keys: () => every(tree(), props => props['data-focus']).map(({ props }) => props['data-focus']),
    press: key => on_(key).onclick?.({ stopPropagation() {}, currentTarget: { parentElement: { querySelectorAll: () => [] }, dataset: { section: key } } }),
    choose(key, name) { on_(key).onclick(); tree(); const item = every(laid[0], props => String(props.role).startsWith('menuitem')).find(one => textOf(one.children[1]) === name); if (!item) throw new Error(`${key} has no ${name}`); item.props.onclick(); },
    menu(key) { on_(key).onclick(); tree(); const items = every(laid[0], props => String(props.role).startsWith('menuitem')); place.pop = null; return items; } };
}
function* inside(tree) { yield tree; for (const child of tree.children ?? []) yield* inside(child); }
const every = (tree, fits) => [...inside(tree)].filter(node => node.props && fits(node.props, node)), textOf = tree => (typeof tree === 'string' ? tree : (tree?.children ?? []).map(textOf).filter(Boolean).join(' ').trim());

// ---------- Settings ----------
test('a host that has nothing to set: the app and where its code is, no empty group, and no way to a page it has nothing for', t => {
  const wrong = t.mock.method(console, 'error', () => {});
  for (const rows of [{}, { app: () => [], computer: () => [], walk: () => [], about: () => [] }]) {
    const { groups, keys } = begin({ rows, opens: null });
    assert.deepEqual(groups(), ['App', 'About']);
    assert.deepEqual(keys(), ['language', 'look:theme', 'look:color', 'look:density', 'look:moves:tiles', 'look:moves:groups', 'look:dots:dots', 'look:dots:pictures', 'source']);
  }
  assert.equal(wrong.mock.callCount(), 0, 'and nothing went wrong there');
});

test('a host’s row with a choice says what is chosen, offers the rest, and each one chosen is an Undo step', async () => {
  const { menuHost } = await import('../preview/menu-host.js');
  const { on, press, does, row, choose, menu } = begin({ rows: menuHost({}).settings }), says = () => on('window:Browser')['aria-label'];
  press('apps');
  assert.deepEqual([says(), textOf(row('window:Browser')), on('pages')['aria-checked']], ['Browser: Everywhere', 'Browser Everywhere', 'true']);
  assert.deepEqual(menu('window:Browser').map(item => [textOf(item.children[1]), item.props['aria-checked']]), [['Everywhere', 'true'], ['Only its windows', 'false'], ['Never', 'false']]);
  assert.equal(textOf(menu('window:Notes')[0]), `Everywhere ${STRINGS.costPage}`, 'what it costs stands beside it');
  for (const name of ['Only its windows', 'Never']) {
    choose('window:Browser', name); await settled();
    assert.deepEqual([says(), on('pages')], [`Browser: ${name}`, undefined]);
  }
  for (const [name, item] of [['inside', 'Never'], ['windows', 'Never']]) {
    press(name); await settled();
    assert.deepEqual([on(name)['aria-checked'], says(), menu('window:Browser').length], ['false', `Browser: ${item}`, 2], 'less to choose, the same choice');
  }
  for (const name of ['windows', 'inside']) { await does.undo(); assert.equal(on(name)['aria-checked'], 'true', name); }
  for (const name of ['Only its windows', 'Everywhere']) { await does.undo(); assert.equal(says(), `Browser: ${name}`); }
  assert.equal(on('pages')['aria-checked'], 'true');
  for (const name of ['Only its windows', 'Never']) { await does.redo(); assert.equal(says(), `Browser: ${name}`); }
});

test('the preview’s closed line says for how many apps something else is chosen', async () => {
  const { menuHost } = await import('../preview/menu-host.js'), { press, row, choose } = begin({ rows: menuHost({}).settings });
  async function pick(name, what) {                            // what the line says once this is chosen in it, too
    press('apps'); choose(`window:${name}`, what); await settled(); press('apps');
    return textOf(row('apps'));
  }
  assert.equal(textOf(row('apps')), 'Choose apps 1 changed');
  assert.equal(await pick('Browser', 'Only its windows'), 'Choose apps 2 changed');
  assert.equal(await pick('Browser', 'Never'), 'Choose apps 2 changed');
  press('inside'); await settled();
  assert.equal(textOf(row('apps')), 'Choose apps 1 changed');
});

test('every group and every row can be found by its key, and a row in a list also by the line that opens it', () => {
  const list = key => () => [{ key, label: key, on: true, set() {} }], { row, press } = begin({ rows: { app: list('a'), computer: list('b'), walk: () => [{ key: 'apps', label: 'Apps', rows: list('c') }], about: list('d') } });
  for (const [key, title] of [['app', 'App'], ['system', 'This computer'], ['places', 'Where companions go'], ['about', 'About']]) assert.equal(row(key).props['data-part'], title);
  press('apps');
  assert.deepEqual(['a', 'b', 'c', 'd', 'apps'].map(key => row(key).props['data-in'] ?? null), [null, null, 'apps', null, null]);
});

test('where the code is stands there for every host, as a link, or opened by a host whose page can’t', () => {
  const { on } = begin(), link = on('source');
  assert.deepEqual([link.href, link.target, link.rel, link.onclick], [SOURCE_URL, '_blank', 'noopener', null]);
  let opened = 0, prevented = 0;
  begin({ openSource: () => { opened++; } }).on('source').onclick({ preventDefault: () => { prevented++; } });
  assert.deepEqual([opened, prevented], [1, 1]);
});

test('light, dark, or as the computer has it; what an older menu saved about colors does no harm and stays as it is', async () => {
  const { menu, choose, store, does, at } = begin({ saved: { 'panel.colors': 'blue', 'panel.theme': 'sepia' } });
  assert.deepEqual(menu('look:theme').map(item => textOf(item.children[1])), ['Same as computer', 'Light', 'Dark']);
  assert.equal(does.look.theme, 'system', 'one that doesn’t exist is none');
  choose('look:theme', 'Dark');
  assert.deepEqual([store.get('panel.theme'), store.get('panel.colors')], ['dark', 'blue']);
  await does.undo();
  assert.deepEqual([does.look.theme, at.said.at(-1)], ['system', 'Undone: Appearance']);
});

test('no row or group of the settings is called nearly the same as the tab with a companion’s looks', () => {
  const near = text => text.toLowerCase().replace(/s$/, ''), its = near(STRINGS.looks);
  assert.deepEqual(Object.entries(STRINGS).filter(([key, text]) => key.startsWith('settings.') && typeof text === 'string' && near(text) === its), []);
});

test('the accent color: five names with a little of each beside them; what is picked is kept, and Undo and Redo go through it', async () => {
  const { menu, choose, on, store, does, at } = begin({ saved: { 'panel.theme': 'dark' } }), items = menu('look:color'), patches = items.map(item => item.children[2].children[0].props);
  assert.deepEqual(items.map(item => textOf(item.children[1])), ['Blue', 'Lilac', 'Mint', 'Rose', 'Peach']);
  assert.deepEqual(patches.map(props => props['data-color']), LOOK.color);
  assert.ok(patches.every(props => props.class.split(' ').includes('companions-look') && props['data-theme'] === 'dark'), 'each has its own look, as light or dark as the menu');
  assert.equal(on('look:color')['aria-label'], 'Accent color: Blue');
  choose('look:color', 'Blue');
  assert.equal(store.has('panel.color'), false, 'nothing is written for whoever has only looked');
  choose('look:color', 'Mint');
  assert.deepEqual([store.get('panel.color'), does.look.color, on('look:color')['aria-label']], ['mint', 'mint', 'Accent color: Mint']);
  choose('look:color', 'Rose');
  await does.undo();
  assert.deepEqual([does.look.color, at.said.at(-1)], ['mint', 'Undone: Accent color']);
  await does.redo();
  assert.deepEqual([does.look.color, store.get('panel.color'), at.said.at(-1)], ['rose', 'rose', 'Redone: Accent color']);
  await does.undo(); await does.undo();
  assert.deepEqual([does.look.color, does.look.theme], ['sky', 'dark'], 'and the look beside it stays');
});

test('a color that is saved is there again; one that doesn’t exist is the first, and stays as it was saved', () => {
  for (const color of LOOK.color) assert.equal(begin({ saved: { 'panel.color': color } }).does.look.color, color);
  for (const saved of ['stone', 'Mint', '', 'constructor', '["mint"]']) {
    const { does, on, store, menu } = begin({ saved: { 'panel.color': saved } });
    assert.deepEqual([does.look.color, on('look:color')['aria-label'], menu('look:color').length, store.get('panel.color')], ['sky', 'Accent color: Blue', 5, saved]);
  }
});

test('how the menu shows things: each is saved, and goes back alone', async () => {
  const { press, does, on } = begin(), look = () => { const { density, moves, dots } = does.look; return [density, moves, dots]; };
  assert.deepEqual(look(), ['comfortable', 'tiles', 'dots']);
  press('look:density');
  for (const [key, all] of [['moves', ['tiles', 'groups']], ['dots', ['dots', 'pictures']]]) assert.deepEqual(all.map(one => on(`look:${key}:${one}`)['aria-checked']), ['true', 'false'], 'two choices need no menu: both stand there');
  press('look:moves:groups');
  press('look:dots:pictures');
  assert.deepEqual([look(), on('look:density')['aria-checked']], [['compact', 'groups', 'pictures'], 'true']);
  await does.undo();
  await does.undo();
  assert.deepEqual(look(), ['compact', 'tiles', 'dots']);
  press('look:density');
  assert.deepEqual(look(), ['comfortable', 'tiles', 'dots']);
});

test('the languages: each by its own name and marked as that language, and what “Same as computer” is here', async () => {
  const { menu, on, choose, now, does } = begin(), items = menu('language');
  assert.deepEqual(items.map(item => textOf(item.children[1])), ['Same as computer', ...Object.values(LANGUAGES)]);
  assert.deepEqual(items.slice(1).map(item => item.children[1].props.lang), Object.keys(LANGUAGES));
  assert.equal(textOf(items[0].children[2]), 'Deutsch');
  assert.equal(on('language')['aria-label'], 'Language: Same as computer');
  choose('language', '日本語');
  assert.deepEqual([now.language, on('language')['aria-label']], ['ja', 'Language: 日本語']);
  await does.undo();
  assert.equal(now.language, 'auto');
  assert.equal(begin({ options: { systemLanguage: 'fr', systemLanguageFrom: 'page' } }).on('language')['aria-label'], 'Language: Like this page (Français)');
});

// ---------- the host's rows ----------
test('switches, check marks and buttons describe themselves with their own hints and reasons', () => {
  const { tree, press } = begin({ rows: { walk: () => [
    { key: 'a b', label: 'One', hint: 'Here', off: 'Locked', set() {} },
    { key: 'a%20b', label: 'Two', hint: 'Here', text: 'Open', go() {} },
    { key: 'apps', label: 'Apps', rows: () => [{ key: 'third', label: 'Three', hint: 'There', set() {} }] },
  ] } });
  function descriptions() {
    const page = tree(), ids = [];
    for (const [focus, expected] of [['a b', ['Here', 'Locked']], ['a%20b', ['Here']], ['third', ['There']]]) {
      const [row] = every(page, props => props['data-section'] === focus);
      const [button] = every(row, props => props['data-focus'] === focus);
      const refs = button.props['aria-describedby'].split(' ');
      assert.deepEqual(refs.map(id => {
        const [hint] = every(row, props => props.id === id);
        assert.equal(every(page, props => props.id === id).length, 1);
        return textOf(hint);
      }), expected);
      ids.push(...refs);
    }
    return ids;
  }
  press('apps');
  assert.deepEqual(descriptions(), descriptions());
});

test('a switch, with a few words, an icon, more under it while it’s on, and locked with its reason', async () => {
  const has = { pages: false, dock: true, one: true }, asked = [];
  const list = () => [{ key: 'dock', label: 'Dock', hint: 'At the bottom', icon: 'file', on: has.dock, set: to => { asked.push(to); has.dock = to; }, rows: () => [{ key: 'pages', label: 'Pages', on: has.pages, set: to => { has.pages = to; } }] },
    { key: 'one', label: 'One', on: has.one, off: 'Not on this computer', set: () => asked.push('locked') }];
  const { row, on, press, keys, does, at } = begin({ rows: { walk: list } });
  assert.match(textOf(row('dock')), /^Dock At the bottom$/);
  assert.equal(every(row('dock'), props => props.svg).length, 1);
  assert.deepEqual([on('dock').role, on('pages').role, row('pages').props.class], ['switch', 'switch', 'line inner']);
  press('pages');
  await settled();
  assert.equal(has.pages, true);
  press('dock');
  await settled();
  assert.deepEqual([has.dock, keys().includes('pages')], [false, false]);
  await does.undo();
  assert.deepEqual([has.dock, at.said.at(-1)], [true, 'Undone: Dock']);
  assert.deepEqual([on('one').title, on('one')['aria-disabled']], ['Not on this computer', 'true']);
  press('one');
  await settled();
  assert.deepEqual(asked, [false, true]);
});

test('a line that opens: closed it says how things stand; in it are check marks, also thirty, and what belongs to one of them; locked it stays closed', async () => {
  const off = new Set(['app 3']), names = Array.from({ length: 30 }, (_, i) => `app ${i}`), icon = { nodeType: 1 };
  const apps = { key: 'apps', label: 'Choose apps', get says() { return off.size ? `Not in ${[...off].join()}` : 'All'; }, rows: () => names.map(key => ({ key, label: key, icon, on: !off.has(key), set: to => { if (to) off.delete(key); else off.add(key); }, ...(key === 'app 0' && { rows: () => [{ key: 'pages', label: 'Its pages', on: true, set() {}, rows: () => [{ key: 'some', label: 'Some', on: true, set() {} }] }] }) })) };
  const { row, on, press, keys, place } = begin({ rows: { walk: () => [apps] } });
  assert.deepEqual([textOf(row('apps')), on('apps')['aria-expanded'], keys().filter(key => names.includes(key)).length], ['Choose apps Not in app 3', 'false', 0]);
  press('apps');
  assert.deepEqual([place.isOpen('apps'), textOf(row('apps')), keys().filter(key => names.includes(key))], [true, 'Choose apps', names]);
  assert.deepEqual([on('app 3').role, on('app 3')['aria-checked'], on('pages').role, row('pages').props.class, row('some').props.class], ['checkbox', 'false', 'checkbox', 'line inner deep', 'line inner deeper']);
  assert.ok([...inside(row('app 5'))].some(node => node.kept === icon), 'its own picture is put in its place');
  press('app 3');
  await settled();
  press('apps');
  assert.equal(textOf(row('apps')), 'Choose apps All');
  const locked = begin({ rows: { walk: () => [{ ...apps, says: 'All', off: 'Not allowed yet' }] } });
  locked.place.fold('apps', true);
  assert.deepEqual([locked.on('apps').onclick, locked.on('apps').title, locked.on('apps')['aria-expanded'], locked.keys().includes('app 1')], [null, 'Not allowed yet', 'false', false]);
});

test('an element of the host’s is put in its place, and one that changes by itself is as it is now', () => {
  const element = { nodeType: 1 }, row = { key: 'login', label: 'Open at login', on: false, set() {} }, { row: rowOf, on } = begin({ rows: { walk: () => [{ key: 'access', element }], computer: () => [{ ...row }] } });
  assert.ok([...inside(rowOf('access'))].some(node => node.kept === element));
  assert.equal(on('login')['aria-checked'], 'false');
  row.on = true;
  assert.equal(on('login')['aria-checked'], 'true');
});

test('a list the host can’t give leaves the others and the page', t => {
  t.mock.method(console, 'error', () => {});
  const { groups, keys } = begin({ rows: { walk() { throw new Error('gone'); }, computer: () => [{ key: 'login', label: 'Open at login', on: true, set() {} }] } });
  assert.deepEqual(groups(), ['App', 'This computer', 'About']);
  assert.ok(keys().includes('login'));
});

// ---------- a button and its answer ----------
const answerOf = tree => textOf(every(tree, props => props.role === 'status' && props.key === 'answer')[0]);
test('Check for updates: that it is looking, then what the host found', async t => {
  t.mock.method(console, 'error', () => {});
  const answers = [
    ['newest', STRINGS['settings.newest']],
    ['newer', STRINGS['settings.newer']],
    ['system', 'The update needs a newer system'],
    ['computer', 'The update isn’t for this computer'],
    ['unknown', STRINGS['settings.unknown']],
    [undefined, STRINGS['settings.unknown']],
    ['fails', STRINGS['settings.unknown']],
  ];
  for (const [answer, says] of answers) {
    const one = later(), { row, on, press } = begin({ rows: { about: () => [versionRow({ version: '1.2', look: () => one.promise })] } });
    assert.deepEqual([textOf(row('version')), answerOf(row('version'))], ['Version 1.2 Check for updates', '']);
    press('version');
    assert.deepEqual([answerOf(row('version')), on('version')['aria-busy']], [STRINGS['settings.looking'], 'true']);
    if (answer === 'fails') one.fail(new Error('offline')); else one.done(answer);
    await settled();
    assert.deepEqual([answerOf(row('version')), on('version')['aria-busy']], [says, null], String(answer));
  }
});

test('pressed again while it looks it asks once; pressed after the answer it asks again', async () => {
  const asked = [], { row, press } = begin({ rows: { about: () => [versionRow({ version: '1', look: () => { const one = later(); asked.push(one); return one.promise; } })] } });
  press('version'); press('version'); press('version');
  assert.equal(asked.length, 1);
  asked[0].done('newest');
  await settled();
  press('version');
  assert.deepEqual([asked.length, answerOf(row('version'))], [2, STRINGS['settings.looking']]);
  asked[1].done('newer');
  await settled();
  assert.equal(answerOf(row('version')), STRINGS['settings.newer']);
});

test('an answer that comes after the page was left is said nowhere, and the page begins anew', async () => {
  const asked = [], { row, press, place, at } = begin({ rows: { about: () => [versionRow({ version: '1', look: () => { const one = later(); asked.push(one); return one.promise; } })] } });
  press('version');
  place.go('everyone');
  place.go('settings');
  assert.equal(answerOf(row('version')), '');
  press('version');
  assert.equal(asked.length, 2, 'it can be asked again');
  asked[0].done('newer');
  await settled();
  assert.deepEqual([answerOf(row('version')), at.said], [STRINGS['settings.looking'], []], 'the old answer isn’t taken for the new one');
  asked[1].done('newest');
  await settled();
  assert.equal(answerOf(row('version')), STRINGS['settings.newest']);
});

test('any other button: a text it gives stands under its name, one that fails says so, one that gives nothing says nothing', async t => {
  t.mock.method(console, 'error', () => {});
  for (const [go, says] of [[() => 'Opened', 'Opened'], [() => { throw new Error('no'); }, STRINGS['made.no.failed']], [async () => ['some', 'thing'], ''], [() => {}, '']]) {
    const { row, press, on } = begin({ rows: { about: () => [{ key: 'licenses', label: 'Licenses', text: 'Open', go }] } });
    press('licenses');
    await settled();
    assert.deepEqual([answerOf(row('licenses')), on('licenses')['aria-label']], [says, 'Open: Licenses']);
  }
  let went = 0;
  const { on, press } = begin({ rows: { about: () => [{ key: 'licenses', label: 'Licenses', text: 'Open', off: 'Not here', go: () => { went++; } }] } });
  press('licenses');
  assert.deepEqual([went, on('licenses').title], [0, 'Not here']);
});

// ---------- how it stands ----------
const says = (own, rule = false, all = { ...EVERYBODY }, on = ['bit', 'clawd']) => clicksSay(begin({ all, on, opens: keeper(rule, own) }).does);
test('who opens the menu, in few words: all, none, up to three names, those on the screen first, or how many', () => {
  const four = { bit: true, clawd: true, tux: true, ares: true }, off = own => Object.fromEntries(Object.keys(own).map(id => [id, false])), n = IDS.length;
  assert.equal(says({}, true), 'All');
  assert.equal(says({}), 'None');
  assert.equal(says({ clawd: true }), 'Clawd');
  assert.equal(says({ tux: true, bit: true }), 'Bit and Tux');
  assert.equal(says({ ares: true, clawd: true, bit: true }), 'Bit, Clawd, and Ares');
  assert.equal(says({ ares: true, clawd: true }, false, undefined, ['ares']), 'Ares and Clawd');
  assert.equal(says(four), `4 of ${n}`);
  assert.equal(says({ terminal: false }, true), 'All but Termi');
  assert.equal(says({ tux: false, bit: false }, true), 'All but Bit and Tux');
  assert.equal(says(off(four), true), `${n - 4} of ${n}`);
  assert.equal(says({ clawd: true, bit: true }, false, some('bit', 'clawd')), 'All', 'one by one is all of them, too');
  assert.equal(says({ bit: true }, false, some('bit', 'clawd', 'tux')), 'Bit', 'of a few, whose it is');
  assert.equal(says({}, true, {}, []), 'None');
});

test('names are joined as each language does it', () => {
  try {
    for (const [code, joined] of [['de', 'Bit und Tux'], ['fr', 'Bit et Tux'], ['es', 'Bit y Tux'], ['ja', 'Bit、Tux'], ['zh-Hans', 'Bit和Tux'], ['ru', 'Bit и Tux']]) {
      setLanguage(code);
      assert.equal(says({ tux: true, bit: true }), joined, code);
    }
  } finally { setLanguage('en'); }
});

// ---------- the page of who opens it ----------
const listed = tree => every(tree, props => props.class === 'whos').map(part => every(part, props => String(props['data-focus']).startsWith('clicks:')).map(({ props }) => props['data-focus'].slice(7))), titles = tree => every(tree, (props, node) => node.tag === 'section').map(({ props }) => props['aria-label']);
function openClicks(how) { const at = begin(how); at.place.into('clicks'); return at; }

test('everybody stands there once: those on the screen first, then the others in the kinds of Add companions, one’s own before ours', () => {
  const all = { ...EVERYBODY, [MINE]: person({ ...DESIGNS.bit, id: MINE, name: 'Pip', group: 'Yours', about: '' }) }, { tree } = openClicks({ all, on: ['tux', 'bit'] }), page = tree();
  assert.deepEqual(titles(page).slice(0, 4), ['On screen', 'Yours', 'Originals', 'Animals']);
  assert.deepEqual([listed(page)[0], listed(page)[1]], [['tux', 'bit'], [MINE]]);
  assert.deepEqual(listed(page).flat().sort(), Object.keys(all).sort());
  assert.deepEqual(titles(openClicks({ on: [] }).tree())[0], 'Originals', 'nobody on the screen: no empty group');
});

test('nobody moves away under the pointer: who was on the screen when the page opened stays on top, until it’s opened again; one that is deleted goes', () => {
  const { tree, at, place } = openClicks({ on: ['bit', 'tux'] });
  assert.deepEqual(listed(tree())[0], ['bit', 'tux']);
  at.on = ['clawd'];
  assert.deepEqual(listed(tree())[0], ['bit', 'tux']);
  delete at.all.tux;
  assert.deepEqual([listed(tree())[0], listed(tree()).flat().includes('tux')], [['bit'], false]);
  place.back();
  place.into('clicks');
  assert.deepEqual(listed(tree())[0], ['clawd']);
});

test('“All on” is one rule, not a value for each; whoever is switched is an exception, and Undo takes back one after the other', async () => {
  const opens = keeper(false, { bit: true }), { press, on, does, at } = openClicks({ opens }), isOn = id => on(`clicks:${id}`)['aria-checked'];
  assert.deepEqual([isOn('bit'), isOn('tux')], ['true', 'false']);
  press('allOn');
  assert.deepEqual([opens.saved(), opens.writes, isOn('tux')], [{ rule: true, own: {} }, 1, 'true']);
  press('clicks:tux');
  assert.deepEqual([opens.saved(), opens.writes], [{ rule: true, own: { tux: false } }, 2]);
  await does.undo();
  assert.deepEqual([opens.saved(), at.said.at(-1)], [{ rule: true, own: {} }, `Undone: Tux: ${STRINGS['clicks.title']}`]);
  await does.undo();
  assert.deepEqual([opens.saved(), at.said.at(-1)], [{ rule: false, own: { bit: true } }, 'Undone: All on']);
  await does.redo();
  assert.deepEqual(opens.saved(), { rule: true, own: {} });
  press('allOff');
  assert.deepEqual([opens.saved(), isOn('bit')], [{ rule: false, own: {} }, 'false']);
});

test('Undo of Bit’s click restores inheritance and leaves another companion’s choice alone', async () => {
  const { createStore, CLICK_OPENS, CLICK_RULE } = await import('../desktop/app/store.js');
  const app = new Map([[CLICK_OPENS + 'clawd', 'unknown']]);
  const store = createStore({ values: Object.fromEntries(app), clickOpensByDefault: ['bit'], send: async (key, value) => { app.set(key, value); } });
  const { press, does } = openClicks({ opens: store.opens });
  press('clicks:bit');
  await store.allSent();
  assert.equal(app.get(CLICK_OPENS + 'bit'), 'false');
  store.opens.set('tux', true);
  await store.allSent();
  await does.undo();
  await store.allSent();
  assert.deepEqual(store.opens.saved(), { rule: '', own: { clawd: false, tux: true } });
  assert.equal(app.get(CLICK_OPENS + 'clawd'), 'unknown', 'no other key was rewritten');
  assert.deepEqual([app.get(CLICK_OPENS + 'bit'), app.has(CLICK_RULE), store.opens.of('bit')], ['', false, true]);
  await does.redo();
  assert.deepEqual(store.opens.saved().own, { bit: false, clawd: false, tux: true });
  await does.undo();
  store.apply(CLICK_RULE, 'none');
  assert.deepEqual([store.opens.of('bit'), store.opens.of('tux')], [false, true]);
});

test('Undo never goes over a choice made elsewhere since, and leaves out one that is gone', async () => {
  const opens = keeper(), { press, does, at } = openClicks({ opens });
  press('clicks:tux');
  opens.set('bit', true);                                      // (another window)
  await does.undo();
  assert.deepEqual(opens.saved(), { rule: false, own: { bit: true } }, 'only Tux went back');
  press('allOn');
  opens.set('bit', false);
  await does.undo();
  assert.deepEqual([opens.saved(), at.said.at(-1)], [{ rule: true, own: { bit: false } }, 'Nothing to undo']);
  press('clicks:tux');
  delete at.all.tux;
  await does.undo();
  assert.equal(opens.of('tux'), false);
});

test('the search finds by name and by what they are, and while it does there is no “All on”, which would be for everybody', () => {
  const { tree, on, place } = openClicks({});
  place.turn({ query: 'foldi' });
  assert.deepEqual([listed(tree())[0][0], on('allOn'), on('allOff')], ['explorer', undefined, undefined]);
  place.turn({ query: 'browser' });
  assert.ok(listed(tree()).flat().includes('chrome'));
  place.turn({ query: 'Neptune' });
  const ref = on('clicks:poseidon')['aria-describedby'];
  assert.ok(ref && textOf(every(tree(), props => props.id === ref)[0]) === 'Skin: Neptune');
  place.turn({ query: '   ' });
  assert.deepEqual([titles(tree())[0], !!on('allOn')], ['On screen', true]);
  place.turn({ query: 'qqqq' });
  assert.deepEqual([listed(tree()), textOf(every(tree(), props => props.key === 'nobody')[0])], [[], 'Nobody found Show all']);
  on('showAll').onclick();
  assert.equal(place.query, '');
});

test('each part is one stop for the Tab key', () => {
  const { tree } = openClicks({}), parts = every(tree(), props => props.class === 'whos');
  for (const part of parts) assert.deepEqual(every(part, props => props.role === 'switch' && props.tabindex !== '-1').length, 1);
  assert.ok(parts.every(({ props }) => props.onkeydown));
});

test('the rows ask for the same row again each time, and nothing where a host has none', () => {
  const { does } = begin();
  assert.deepEqual(hostRows(does, undefined), []);
  assert.deepEqual(hostRows(does, () => null), []);
});

const file = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
test('it is the address the app and the website’s script name', () => {
  assert.ok(file('desktop/src-tauri/Cargo.toml').includes(`\nhomepage = "${SOURCE_URL}"\n`));
  assert.ok(file('web/build.mjs').includes(`source: ${SOURCE_URL} |`));
});

test('the menu reads the shared look without consulting or rewriting retired preferences', () => {
  const saved = new Map(Object.entries({ 'panel.colors': 'neutral', 'panel.theme': 'dark', 'panel.density': 'compact', 'panel.columns': '1', 'panel.list': 'grid', 'panel.filter': 'on', 'panel.tab': 'moves' }));
  const asked = [];
  const look = readLook({ getPreference(key, fallback) { asked.push(key); return saved.get(key) ?? fallback; } });
  assert.deepEqual(look, { theme: 'dark', density: 'compact', color: 'sky', dots: 'dots', moves: 'tiles' });
  assert.deepEqual(asked.filter(key => saved.has(key)).sort(), ['panel.density', 'panel.theme']);
});
