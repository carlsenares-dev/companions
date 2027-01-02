// Runs inside the app's settings window (tools/check-menu.mjs, settings.js): in every language, at the window's smallest size and its
// usual one, with scroll bars that take room and without, goes through every page of the menu and everything it can say, and looks at
// every text there (texts.js): whether it fits, and whether it is in that language. At the end it finds out by itself which texts the
// files of this window can say, and that each of them was looked at.
// Returns a JSON list of { what, saw, ok }.
const { one, all, frames, focusOn, onScreen, openPage } = window.steps;
const { LANGUAGES } = await import('/engine/i18n.js'), { STRINGS, t } = await import('/ui/strings.js');
const { attackMoves, possible } = await import('/engine/catalog.js'), { SKINS, choicesOf, colorChoice } = await import('/engine/skins.js'), { EVERYONE, newMadeId } = await import('/engine/made-file.js');
const { colorGroups } = await import('/ui/colorgroups.js'), { setLessFlashing } = await import('/engine/less-flashing.js'), { setOpened } = await import('/engine/opened.js'), { writeColor } = await import('/engine/own-file.js');
const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs'), { createMarker } = await import('/maker/app-icon/marked.js');
const { openColoring } = await import('/maker/coloring.js'), { emptySource, paint } = await import('/maker/source.js'), { build } = await import('/maker/plans/free.js');
const { WAYS, area, check, createTexts, expectRefusal, key, plain, pressed, results, says, stroke, styled, throughEditor, until } = await import('/tools/webkit/texts.js');
const { APPS, hasIcon, iconOf } = await import('/tools/webkit/made-up-apps.js'), { menuRows } = await import('/app/menu-rows.js'), { versionRow } = await import('/ui/menu/host-rows.js');
const { config, made, drafts, skins, animations, hats, blocks, colors, opens, settings, store } = window.__companions, app = window.app, companions = runtime.inspect.all;

// ---------- where things are ----------
const wordyApp = 'Amber Barrow Professional Edition 2026';
// (The letters of a Linux computer are a good deal wider than those of Windows and the Mac, which the window is made for: there the words
// in a row's button may take a second line.)
const pen = document.createElement('canvas').getContext('2d');
pen.font = getComputedStyle(one('.companions-menu')).font;
const areWide = pen.measureText('Same as computer').width > 114;
const layout = { menu: '.companions-menu', panes: '.scroll, .them, .ed-about, .ed-colors', wide: '.page, .page > .body, .notes, .notices, .list, .them, .tabs, .above', sideways: '.ed-colors, .ed-pictures',
  apart: { 'frame.newOnes': '[data-focus="kind:new"]', 'looks.newSkin': '[data-focus="skins:make"]', 'moves.own.new': '[data-focus^="moves:new:"], [data-focus^="own:make:"]' },
  leaveOut: '.told, .pop, .drop-here, .little', mayBeCut: '.grouprow > .what, .fold > small', inCorner: '.check, .dots, .goes-on, .more', onto: '.play-tile, .tile-pick',
  lines: [['.page h1:not(.app-head h1, .stage h1), .page h2, .page h3, .list h2, .tabs [role="tab"], .of-looks b, .of-looks small > span, .kinds button, .btn:not(.copy, .line > .btn, .ed-hat-maker .ed-use .btn, :is(.note, .told) .btn), .value:not(.line > .value), .link, .pop b, .access-title > span, .drop-here b, .ctitle, .seg button', 1], ['.line > :is(.btn, .value)', areWide ? 2 : 1], ['.item:not(:has(> small)), .access-row button, .app-head h1', 2], ['.item:has(> small)', 3], ['.stage h1, .btn.copy', 3],
    // (A hat's button at the end says on whom it's put, whatever that one is called.)
    ['.companion-maker button:not(.ed-begin, .ed-hat-maker .ed-use .btn)', 2], ['.ed-hat-maker .ed-use .btn', 4],
    // (A picture to begin with has its name, two lines of it in a small window, and how many pictures it is.)
    ['.ed-begin', 3],
    // (And one that says what is replaced or deleted.)
    [':is(.note, .told) .btn', 3]], names: ['Mail', 'Maps', 'Music', wordyApp] };
const texts = createTexts(layout);
const { language, visit, longest } = texts;
const menu = () => one('.companions-menu'), page = () => one('.page'), side = () => one('.list'), pop = () => one('.pop'), told = () => one('.told'), dialog = () => one('dialog header'), above = () => all('.notices').at(-1);

// What only a screen reader says, and what stands at the bottom for a moment: whatever came there is known, in English.
const heard = new Set();
new MutationObserver(() => { for (const node of all('.said, .told')) if (texts.code === 'en') heard.add(plain(node.textContent)); }).observe(menu(), { childList: true, subtree: true, characterData: true });

// ---------- what a person does, and what the app says ----------
const shows = text => page().textContent.includes(text), says1 = key => () => shows(t(key));
const until2 = (key, what = key) => until(() => focusOn(key), what);
// With these in the place of what is there, as long as does() takes.
async function instead(what, changes, does) {
  const had = Object.fromEntries(Object.keys(changes).map(key => [key, what[key]]));
  Object.assign(what, changes);
  try { return await does(); } finally { Object.assign(what, had); }
}
const refused = (key, vars, code = 'failed') => ({ refused: { code, text: t(key, vars) } });
// An answer of the app that waits until what this gives is called.
const waits = new Set();
function late(command) {
  let answer;
  app.wait[command] = new Promise(done => { answer = done; });
  const comes = () => { waits.delete(comes); delete app.wait[command]; answer(); };
  waits.add(comes);
  return comes;
}
async function drawn() { panel.refresh(); await frames(); await frames(); }
const go = async (key, done = () => true) => { await until2(key); await pressed(key, done); };
// One of the kinds of a companion's looks, and all of them one after the other.
const kind = async name => { await until2(`kind:${name}`); if (focusOn(`kind:${name}`).getAttribute('aria-selected') !== 'true') await pressed(`kind:${name}`, () => focusOn(`kind:${name}`).getAttribute('aria-selected') === 'true'); };
async function eachKind(where) { for (const name of all('.of-looks [role="tab"]').map(node => node.dataset.focus.slice(5))) { await kind(name); await visit(`${where}: ${name}`, page); } }
const isOpen = key => focusOn(key)?.getAttribute('aria-expanded') === 'true';
const fold = async (key, on = true) => { await until2(key); if (isOpen(key) !== on) await pressed(key, () => isOpen(key) === on); };
// What a screen reader was told last, whatever is filled in there.
const saysSo = key => until(() => all('.said, .told').some(node => plain(node.textContent).includes(plain(t(key)).split(/\{\w+\}/).sort((a, b) => b.length - a.length)[0])), `the words ${key}`);
// The editor's button, as soon as it can be pressed.
async function use(said) {
  await until(() => !focusOn('use').hasAttribute('aria-disabled'), '“Use it”', 30000);
  await pressed('use', () => !one('.companion-maker'));
  await saysSo(said);
}
// How a companion does by itself what the open editor makes an animation of, from its button on: a few, all of them, and one that plays.
async function itself(button, where) {
  await pressed(button, () => one('.ed-itself .ed-tile'), 'how it does it by itself');
  await visit(`${where}, how the companion does it`);
  await pressed('itself:all', () => one('.ed-itself h3'), 'all of its moves');
  await visit(`${where}, everything it does`);
  one('.ed-itself .ed-tile').click();
  await until(() => !one('.ed-itself-move').inert, 'one of them');
  await visit(`${where}, one of its moves`);
  await pressed(button === 'itself' ? 'itself:back' : 'back', () => !one('.ed-itself'));   // (where one begins it's a page, and the bar has the only way back)
}
// Out of an editor: it can have more than one screen.
async function leaveEditor() { for (let i = 0; one('.companion-maker') && i < 3; i++) { key('back')?.click(); await frames(); } }
const type = (key, text) => { const field = focusOn(key); field.value = text; field.dispatchEvent(new Event('input', { bubbles: true })); };
// The small menu of one button. (Whatever scrolls closes it.)
async function small(key, where) {
  const open = async () => { if (pop()?.dataset.opener === key) return; await until2(key); focusOn(key).scrollIntoView({ block: 'nearest' }); await frames(); await pressed(key, pop, `the small menu of ${key}`); };
  await open();
  await visit(where, pop, { ready: open, quick: true });
  if (pop()) await pressed(key, () => !pop());
}
// What is said above the pages until it's closed, one after the other. (By a skin that can't be opened: each of them is said there of
// something, with its name before it.)
async function aboveAll(where, ...list) {
  await openPage('bit');
  await kind('skin');
  for (const text of list) {
    await instead(skins, { open: async () => ({ refused: { code: 'failed', text } }) }, () => pressed('skins:make', () => above()?.textContent.includes(text), 'the message'));
    await visit(`${where}: ${text.slice(0, 40)}…`, above, { quick: true });
    await pressed('notice:0', () => !one('.notice'), 'the end of the message');
  }
}
// What is said at the bottom for a moment. (By something that is locked, which says why when it's clicked.)
async function saidBelow(where, ...list) {
  const locked = Object.assign(document.createElement('button'), { type: 'button', hidden: true });
  locked.setAttribute('aria-disabled', 'true');
  menu().append(locked);
  try {
    for (const text of list) {
      locked.title = text;
      await visit(`${where}: ${text.slice(0, 40)}…`, told, { quick: true, async ready() { if (plain(told().textContent) !== plain(text)) { locked.click(); await until(() => plain(told().textContent) === plain(text), 'the words'); } } });
    }
  } finally { locked.remove(); }
}
const keysOf = (...starts) => Object.keys(STRINGS).filter(key => starts.some(start => key.startsWith(start)));
const png = async (picture, file) => new File([await encodePng(picture)], file, { type: 'image/png' });
const isMade = () => Object.keys(companions).filter(made.isMade);
// Companions of these player skins, given at once: [[which, file]]. Gives their ids in this order.
async function come(...them) {
  const before = isMade(), came = () => isMade().filter(id => !before.includes(id));
  await panel.takeFiles(await Promise.all(them.map(([which, file]) => png(TEST_SKINS[which].draw(), file))));
  await until(() => came().length === them.length, 'their becoming companions');
  return them.map(([, file]) => came().find(id => file.startsWith(companions[id].design.name)));
}
const PNG = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);   // (how a skin's file begins)
// (The still pictures of the moves and the licenses are made when the app is built.)
const { fetch: fetched } = window;
window.fetch = (what, ...more) => {
  const path = String(what?.url ?? what);
  if (/\/stills\.json$/.test(path)) return Promise.resolve(new Response('{"near":{"at":0}}'));
  if (/LICENSES\.txt$/.test(path)) return Promise.resolve(new Response('Licenses'));
  return fetched.call(window, what, ...more);
};

// ---------- the pages ----------
// The Mac asks before the app may look at the screen, once: afterwards the row says where that is switched on.
const access = () => one('.access-row')?.closest('.part');
async function beforeAccess() {
  panel.openApp('accessibility');
  await until(access, 'the row about the permission');
  await visit('Settings, before the Mac was asked', page);
}
const hears = async (done, what) => { dispatchEvent(new Event('focus')); await until(done, what); };
const PARTS = {
  // ---------- Settings ----------
  async settings() {
    app.given = true;
    panel.openApp();
    await hears(() => focusOn('place:taskbar'), 'the places');
    if (focusOn('place:apps').getAttribute('aria-checked') !== 'true') await pressed('place:apps', () => focusOn('apps'));
    opens.all(true); await drawn();
    await visit('Settings on a Mac');
    await fold('apps');
    await until2('window:notes');
    await visit('Settings, the apps', page);
    const reads = (key, app = 'notes') => () => focusOn(`window:${app}`)?.textContent === t(key);
    await small('window:chat', 'Settings, the choice for an app, and what its page costs');
    store.setAppOn('notes', false); await drawn(); await until(reads('appWindows'), 'only its windows');
    await visit('Settings, only the windows of an app', page);
    store.setAppOn('notes', true);
    await pressed('place:apps', reads('appItsWindows'));
    await visit('Settings, only windows', page);
    await small('window:notes', 'Settings, the choice for an app while they go inside none');
    store.setWindowOn('notes', false); await drawn(); await until(reads('appNever'), 'never');
    store.setWindowOn('notes', true); await drawn();
    await pressed('place:apps', reads('appEverywhere'));
    await fold('apps', false);
    store.setWindowOn('notes', false); await drawn();
    await visit('Settings, something else chosen for one app', page);
    const others = ['mail', 'maps', 'music'], had = store.apps();
    app.tell({ type: 'stored', key: 'desktop.apps.seen', value: JSON.stringify(['Notes', 'Mail', 'Maps', 'Music', 'Firefox'].map(name => ({ app: name.toLowerCase(), name }))) });
    for (const name of others) store.setWindowOn(name, false);
    await drawn();
    await visit('Settings, something else chosen for four apps', page);
    for (const name of ['notes', ...others]) store.setWindowOn(name, true);        // (one that is off is in the list, whether it was seen or not)
    app.tell({ type: 'stored', key: 'desktop.apps.seen', value: '[]' });
    // (This window keeps those it has shown. One that opens then has none.)
    await instead(settings, { walk: menuRows({ text: t, store, dock: true, overFullScreen: true, places: true, access: null, pictures: null }).walk }, async () => {
      await drawn();
      await until(() => focusOn('apps')?.getAttribute('aria-disabled') === 'true', 'no apps');
      await visit('Settings, no apps yet', page);
    });
    app.tell({ type: 'stored', key: 'desktop.apps.seen', value: JSON.stringify(had.map(({ app: its, name, web }) => ({ app: its, name, ...(web && { web }) }))) });
    for (const [is, key] of [['unasked', 'pictures.ask'], ['asking', 'pictures.asking'], ['allowed', 'access.on'], ['refused', 'pictures.refused']]) {
      app.pictures = is;
      await hears(() => one('[data-section="pictures"]')?.textContent.includes(t(key)), key);
      await visit(`Settings, the pictures on the desktop: ${is}`, page);
    }
    app.pictures = 'unasked';
    for (const key of ['language', 'look:theme', 'look:color']) await small(key, `Settings, the choice ${key}`);
    // The version's button and its answers.
    const row = () => focusOn('version').closest('.line');
    for (const [found, key] of [['newest', 'settings.newest'], ['newer', 'settings.newer'], ['system', 'settings.newerSystem'], ['computer', 'settings.newerComputer'], ['unknown', 'settings.unknown']]) {
      const comes = late('check_for_updates');
      app.newer = found;
      await go('version', says1('settings.looking'));
      if (found === 'newest') await visit('Settings, looking for a newer version', row);
      comes();
      await until(says1(key), key);
      await visit(`Settings, the version: ${found}`, page);
    }
    app.newer = 'newest';
    // Whose click opens the menu, in a few words.
    const [first, second, ...rest] = Object.keys(companions);
    for (const [what, set] of [['nobody', () => opens.all(false)], ['two', () => { opens.set(first, true); opens.set(second, true); }], ['some', () => { for (const id of rest.slice(0, 9)) opens.set(id, true); }], ['all but two', () => { opens.all(true); opens.set(first, false); opens.set(second, false); }]]) {
      set(); await drawn();
      await visit(`Settings, whose click opens the menu: ${what}`, () => focusOn('clicks').closest('.part'));
    }
    opens.all(true);
    await go('licenses', () => one('dialog'));
    await visit('the head of the licenses', dialog, { quick: true });
    one('dialog button').click();
    await until(() => !one('dialog'), 'its end');
    // On Windows some of it has other words, and there is no permission.
    let isBlocked = false;
    const { computer, walk } = menuRows({ text: t, store, dock: false, start: { on: () => !isBlocked, blocked: () => isBlocked, set() {} }, overFullScreen: true, places: true, isFine: () => false, access: null, pictures: null,
      icon: (_, name) => Object.assign(document.createElement('span'), { className: 'appicon letter', textContent: name[0] }), version: () => versionRow({ version: '0.9.0', look: () => 'newest' }), licenses() {} });
    await instead(settings, { computer, walk }, async () => {
      panel.openApp(); await drawn();
      await until(says1('startWindows'), 'the rows of Windows');
      await visit('Settings on Windows', page);
      // (Something else there starts with the computer under this app's name.)
      isBlocked = true; await drawn();
      await until(says1('startUnavailable'), 'why it can’t start with Windows');
      await visit('Settings on Windows, where it can’t start with that', () => one('[data-section="start"]'));
    });
    app.given = false;
    panel.openApp('accessibility');
    await hears(() => !focusOn('place:taskbar'), 'the places going away');
    await visit('Settings, after the permission was taken away', page);      // (what to do about an entry that doesn't count)
  },
  async clicks() {
    panel.openApp();
    await go('clicks', () => focusOn('allOn'));
    await visit('who opens the menu', page);
    type('find', 'qqqq');
    await until(says1('add.none'), 'nobody found');
    await visit('who opens the menu, nobody found', page);
  },

  // ---------- Everyone ----------
  async everyone([nova]) {
    await onScreen(['bit', 'clawd', nova]);
    await go('everyone', () => focusOn('level'));
    await visit('Everyone');
    app.tell({ type: 'fineScreen', on: true });
    await until2('extraSharp');
    await visit('Everyone, a screen for Extra sharp', page);
    app.tell({ type: 'fineScreen', on: false });
    runtime.setOptions({ reducedMotion: true });
    await until2('letMove');
    await visit('Everyone, where the computer asks for less motion', page);
    runtime.setOptions({ reducedMotion: false });
    runtime.setOptions({ gatherings: 'never' });
    for (const key of ['level', 'together', 'weather']) await small(key, `Everyone, the choice ${key}`);
    await visit('Everyone, never together', page);
    runtime.setOptions({ gatherings: 'normal', weather: { kind: 'snow' } });
    await fold('weather.fold');
    await visit('Everyone, the weather', page);
    runtime.setOptions({ weather: { often: '30/5' } });
    for (const key of ['weather.every', 'weather.lasts']) await small(key, `Everyone, the choice ${key}`);
    await visit('Everyone, snow at own times', page);
    runtime.setOptions({ weather: { often: 'sometimes' } });
    runtime.setOptions({ weather: { started: 1, ended: Date.now() } });   // (nothing lies any more either, whatever fell by itself in the last half hour)
    await until(says1('everyone.snowNow'), 'the button for snow now');
    await visit('Everyone, no snow for the moment', page);
    await pressed('weather.now', says1('weather.more'), 'more snow');
    await visit('Everyone, it snows', page);
    await onScreen([]);
    await visit('Everyone, and nobody is there');
    runtime.setOptions({ weather: { kind: 'off' } });
    // Whose the events are, when not all of them take part.
    const four = Object.keys(companions).filter(id => ['party.host', 'fight.duel'].every(what => possible(companions[id].design, what))).slice(0, 4);
    await onScreen(four);
    for (const n of [1, 3, 0]) {
      four.forEach((id, i) => runtime.setCompanion(id, { does: { 'party.host': i < n, 'fight.duel': i < n } }));
      await drawn();
      await visit(`Everyone, ${n} of four throw the parties and fight`, page);
    }
    for (const id of four) runtime.setCompanion(id, { does: {} });
  },

  // ---------- the side bar, and whoever isn't on the screen ----------
  async list([nova, zuzu]) {
    await onScreen([]);
    await go('everyone');
    await visit('nobody on the screen', side, { quick: true });
    await onScreen(['bit', nova]);
    app.tell({ type: 'paused', on: true });
    await until(() => side().textContent.includes(t('motionHidden')), 'that they are hidden');
    await openPage('bit');
    await visit('everyone is hidden');
    app.tell({ type: 'paused', on: false });
    await openPage('clawd');
    await visit('somebody who isn’t on the screen');
    await go('hero:onScreen', () => !focusOn('hero:onScreen')?.matches('button'));
    await visit('put there a moment ago', page);
    await fold('hero:about');
    await visit('what it is', page);
    for (const last of [false, true]) {
      app.tell({ type: 'failed', id: 'clawd', last });
      await until(() => shows(t(last ? 'stoppedLast' : 'stopped')) && !focusOn('tryAgain') === last, 'its having stopped');
      await visit(`one that stopped${last ? ' too often' : ''}`);
    }
    await onScreen(['bit', nova]);
    await openPage(nova);
    for (const last of [false, true]) {
      app.tell({ type: 'failed', id: nova, last });
      await until(() => shows(t(last ? 'stoppedLastHelp' : 'stoppedHelp')), 'its having stopped');
      await visit(`one of somebody’s own that stopped${last ? ' too often' : ''}`, page);
    }
    await onScreen(['bit']);
    await onScreen(['bit', nova]);                               // (now it's there again)
    app.fail.set_on_screen = 'list-not-saved';
    await openPage(zuzu);
    await go('hero:onScreen', () => one('.note') || one('.notice'));
    await visit('one that is on the screen, but that isn’t saved');
    delete app.fail.set_on_screen;
    while (focusOn('notice:0')) { const many = all('.notice').length; await pressed('notice:0', () => all('.notice').length < many); }
    await onScreen(['bit', nova]);
    // Deleted, with an Undo in its place, and it can't come back.
    const { remove, restore } = made;
    let gone;
    await instead(made, { remove: async id => (gone = await remove(id)) }, async () => {
      await openPage(zuzu);
      await kind('made');
      await go('made:delete', () => focusOn(`undo:${zuzu}`));
      await visit('one was deleted', side, { quick: true });
    });
    for (const why of ['not-restored', 'gone']) await instead(made, { restore: async () => refused(`made.no.${why}`, {}, why) }, async () => {
      const row = one('.row.gone').textContent;
      focusOn(`undo:${zuzu}`).click();
      await until(() => one('.row.gone')?.textContent !== row, 'the reason');
      await visit(`it can't come back: ${why}`, side, { quick: true });
    });
    await restore(zuzu, gone.rev);
    await until(() => companions[zuzu], 'its coming back');
  },

  // ---------- Add companions ----------
  async add() {
    await onScreen(['bit', 'clawd']);
    await onScreen(['bit']);
    await go('add', () => focusOn('kind:all'));
    await visit('Add companions', page);
    if (texts.code === 'en') {
      const only = createTexts(layout);
      only.look(page());
      if (only.missed(Object.keys(layout.apart)).join() !== 'looks.newSkin,moves.own.new') throw new Error('“New” on Add companions must count for new companions alone');
    }
    for (const key of ['new', 'never', 'before']) { await go(`kind:${key}`, () => focusOn(`kind:${key}`).getAttribute('aria-pressed') === 'true'); await visit(`Add companions: ${key}`, page); }
    type('find', 'earthquakes');
    await until(says1('foundInAbout'), 'found in the description');
    await visit('a match in the description', page);
    type('find', 'qqqq');
    await until(says1('add.none'), 'nobody found');
    await visit('Add companions, nobody found', page);
  },

  // ---------- a companion's page: Looks ----------
  async looks([nova]) {
    await onScreen(['bit', nova]);
    await openPage('bit');
    await visit('Bit, Looks');
    await eachKind('Bit, Looks');
    // (Ours all have ways of their own to travel, so it's one that somebody made, and that has it switched on.)
    const flyer = Object.keys(companions).find(id => possible(companions[id].design, 'parachute')), { does } = companions[flyer];
    runtime.setCompanion(flyer, { does: { ...does, parachute: true } });
    await openPage(flyer);
    await kind('parachute');
    await until2('chute:match', 'its parachute');
    await visit('one with a parachute, Looks', page);
    runtime.setPreference('panel.dots', 'pictures'); await drawn();
    await visit('one with a parachute, Looks, the colors as pictures', page);
    await kind('skin');
    await visit('its skins, the colors as pictures', page);
    runtime.setPreference('panel.dots', 'dots'); await drawn();
    // (Somebody's own skin was chosen, and its file isn't there.)
    runtime.setCompanion(flyer, { skin: 'my-000000000001', parachute: { color: 'my-000000000001' } });
    await until(says1('looks.notHere'), 'that its skin isn’t there');
    await visit('one whose skin isn’t there, Looks', page);
    runtime.setCompanion(flyer, { skin: 'original', parachute: { color: 'match' }, does: { ...does } });
    // Which parts take the color.
    const press = key => one('.recolor-pick').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })), row = () => one('.recolor').closest('.kind');
    const now = () => one('.recolor-says').textContent, said = new Set();
    async function every(id, where) {
      press('Home');
      for (const _ of colorGroups(companions[id].design).groups) {
        if (!said.has(now())) { said.add(now()); await visit(`${where}: ${now()}`, () => one('.recolor')); }
        press('ArrowRight');
      }
    }
    await openPage(nova);
    await eachKind('a companion of a player skin, Looks');
    await kind('skin');
    await go('recolor', () => one('.recolor-pick'));
    await visit('a companion of a player skin, Looks', page);
    runtime.setCompanion(nova, { skin: 'gold' });
    await until(() => one('.recolor-pick'), 'its pictures');
    await every(nova, 'what takes the color');
    const { design } = companions[nova], { names, keep } = choicesOf(design);
    runtime.setCompanion(nova, { paint: Object.fromEntries(colorGroups(design).groups.flatMap(g => g.letters.map((letter, i) => [names.get(letter), i % 2 ? !keep.has(g.letters[0]) : keep.has(g.letters[0])]))) });
    await until2('recolor:reset', 'its choice');
    await every(nova, 'some of it changed');
    await visit('some of it changed', row);
    await pressed('recolor:by:pixels', () => one('.recolor-pick.pixels'));
    await visit('square by square', row);
    await pressed('recolor:by:areas', () => !one('.recolor-pick.pixels'));
    await pressed('recolor:reset', () => !focusOn('recolor:reset'));
    await visit('reset, with an Undo', row);
    runtime.setCompanion(nova, { skin: 'original', paint: {} });
    // One of ours has no names for its parts, and one that its design colors in part.
    const inPart = Object.keys(companions).find(id => { const { design } = companions[id], { keep } = choicesOf(design); return !design.plan && colorGroups(design).groups.some(g => new Set(g.letters.map(letter => keep.has(letter))).size === 2); });
    const plainSkin = Object.keys(SKINS).find(key => SKINS[key].color && !SKINS[key].fx);
    runtime.setCompanion(inPart, { skin: plainSkin });
    await openPage(inPart);
    await go('recolor', () => one('.recolor-pick'));
    await every(inPart, 'one of ours');
    runtime.setCompanion(inPart, { skin: 'original' });
  },

  // ---------- a companion's page: Moves ----------
  async moves([nova]) {
    const open = async id => { await openPage(id); await go('tab:moves', () => focusOn('tab:moves').getAttribute('aria-selected') === 'true'); };
    await open('bit');
    await until(() => one('.still'), 'its still pictures');
    await fold('moves:basics');
    await visit('Bit, Moves');
    await small('level', 'the choice of an activity');
    runtime.setCompanion('bit', { activity: 'still' });
    await until(says1('one.still'), 'that it keeps still');
    await visit('Bit keeps still');
    runtime.setCompanion('bit', { activity: null });
    runtime.setPreference('panel.moves', 'groups'); await drawn();
    await visit('Bit, Moves in groups', page);
    await fold('moves:free');
    await visit('Bit, Moves, one group is open', page);
    runtime.setPreference('panel.moves', 'tiles');
    // One with several attacks and a last resort, and what can't be switched.
    const several = Object.keys(companions).find(id => attackMoves(companions[id].design).length > 1 && companions[id].design.fight?.ultra), attacks = attackMoves(companions[several].design);
    runtime.setCompanion(several, { does: Object.fromEntries(attacks.slice(1).map(({ id }) => [id, false])) });
    runtime.setOptions({ events: { fights: false } });
    await open(several);
    await until(says1('moves.offForAll'), 'what is off for everyone');
    await visit('only one attack is left, and fights are off for everyone', page);
    runtime.setCompanion(several, { does: {} });
    runtime.setOptions({ events: {} });
    await open('recycle-bin');
    await visit('the moves of the one with the files', page);
    await open(nova);   // (with another player skin about: a duel for their beds)
    await until(says1('moves.beds'), 'the duel for their beds');
    await visit('a player skin, Moves', page);
    // Those the big picture has no room for, and what comes of a click on them.
    await open('bat');
    await until(says1('moves.noPreview'), 'one without a preview');
    await visit('one that can’t be shown in the picture', page);
    app.reason = 'partner';
    focusOn('show:dangle:dangle').click();
    await until(says1('moves.needsOther'), 'that it needs another one');
    await visit('one that needs another companion', page);
    app.reason = 'room';
    await instead(runtime, { isReady: () => false, ready: () => new Promise(() => {}) }, async () => {
      await open('bit');
      await until(says1('loading'), 'that they are loaded');
      await visit('the moves, on their way', page);
    });
    await instead(runtime, { isReady: () => false, ready: async () => { throw new Error('refused because the script asked for it'); } }, async () => {
      await openPage('clawd');
      await go('tab:moves', () => focusOn('moves:again'));
      await visit('the moves can’t be loaded', page);
    });
  },
  // Somebody's own animations among them: only said to be there, in every state one can be in.
  async ownMoves() {
    const id = n => `my-0000000000${10 + n}`, name = longest(), own = (n, as, more = {}) => ({ id: id(n), name, as, on: false, rests: null, locked: false, draft: false, ...more }), none = { animations: [], drafts: [], missing: [] };
    // list: what there is of `who`. more: what else `animations` does then. does(): what is done there, after a look at the page.
    async function tour(where, list, { who = 'bit', more = {}, does = () => {} } = {}) {
      const stub = { list: whose => (whose === who ? { ...none, ...list } : none), canHave: whose => whose === who, noMore: () => null, unreadable: () => [], ...more };
      await instead(animations, stub, async () => {
        await openPage(who);
        await go('tab:moves', () => focusOn('tab:moves').getAttribute('aria-selected') === 'true');
        await drawn();
        await visit(where, page);
        await does();
      });
    }
    // In the skin that Bit has on meanwhile the dance has no picture.
    const { byItself } = animations, bit = companions.bit.design, skinWas = runtime.getCompanion('bit').skin;
    const inPart = { ...bit, plays: [{ id: id(4), as: 'dance', steps: [['my-000000000000.0', 100]] }] };
    // The walk came in a file that somebody opened, and "Less flashing" is on.
    const leftOut = { ...bit, plays: [{ id: id(1), as: 'walk', view: 'front', steps: [[Object.keys(bit.body.variants)[0], 100]] }] };
    const asOne = (whose, its) => (its === id(4) ? { design: inPart, why: null } : its === id(1) ? { design: leftOut, why: null } : byItself(whose, its));
    runtime.setCompanion('bit', { skin: 'gold' });
    setOpened(JSON.stringify([id(1)]));
    setLessFlashing(true);
    for (const way of ['tiles', 'groups']) {
      runtime.setPreference('panel.moves', way);
      const each = { animations: [own(1, 'walk', { on: true }), own(2, 'idle', { on: true, draft: true }), own(3, 'idle', { locked: true }), own(4, 'dance', { on: true }), own(5, 'attack', { on: true }),
        ...['hop', 'travel', 'pointer', 'win', 'lose'].map((as, i) => own(10 + i, as, { on: true }))],
        drafts: [own(6, 'idle'), own(7, 'sleep', { locked: true })], missing: [{ id: id(8), name, moment: 'walk', why: 'gone' }, { id: id(9), name, moment: 'sleep', why: 'moment' }] };
      await tour(`somebody’s own animations as ${way}`, each, { more: { byItself: asOne, unreadable: () => [{ id: id(20), name, problem: 'newer' }, { id: id(21), name, problem: 'damaged' }] }, async does() {
        for (const group of ['walk', 'attacks', 'travel', 'free']) {
          if (way === 'groups') { await fold(`moves:${group}`); await visit(`somebody’s own animations in ${group}`, page); }
          if (group !== 'travel') await small(`moves:new:${group}`, `a new animation in ${group}`);
        }
        runtime.setOptions({ events: { pointer: false } });
        await drawn();
        await visit('pointer play off for everyone', page);
        runtime.setOptions({ events: {} });
        await drawn();
        for (const n of [2, 6]) await small(`own:more:${id(n)}`, 'what can be done with one of somebody’s own');
        if (way === 'tiles') {
          await go(`own:more:${id(2)}`, pop);
          [...pop().querySelectorAll('button')].find(button => button.textContent.includes(t('moves.own.rename'))).click();
          await until2(`own:name:${id(2)}`, 'the field for its name');
          await visit('another name for one', page);
          focusOn(`own:name:${id(2)}`).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        }
      } });
      // (One with several attacks: somebody's own takes the place of all of them, but in a fight.)
      await tour(`somebody’s own attack beside several others, as ${way}`, { animations: [own(1, 'attack', { on: true })] }, { who: Object.keys(companions).find(one => attackMoves(companions[one].design).length > 1), async does() {
        if (way === 'groups') { await fold('moves:attacks'); await visit('somebody’s own attack beside several others, the group is open', page); }
      } });
    }
    runtime.setPreference('panel.moves', 'tiles');
    runtime.setCompanion('bit', { skin: skinWas });
    setLessFlashing(false);
    setOpened(null);
    for (const [as, ...reasons] of [['idle', 'redrawn', 'size', 'empty', 'room', 'wrong'], ['walk', 'kind'], ['fly', 'kind']]) for (const rests of reasons) await tour(`one that can’t play: ${rests}`, { animations: [own(1, as, { on: true, rests })] });
    await tour('a trip for one that floats', { animations: [own(1, 'travel', { on: true, rests: 'kind' })] }, { who: 'jellyfish' });
    // No more than there are, one deleted, and one that takes the room of others.
    await tour('no room for another animation', {}, { more: { noMore: () => ({ code: 'too-many', text: t('made.take.no.too-many-animations') }) } });
    let isGone = false;
    await tour('before one is deleted', { get animations() { return isGone ? [] : [own(1, 'idle', { on: true })]; } }, { more: { remove: async () => { isGone = true; return { id: id(1), rev: 1 }; } }, async does() {
      await go(`own:more:${id(1)}`, pop);
      [...pop().querySelectorAll('button')].at(-1).click();
      await until2(`own:undo:${id(1)}`, 'its Undo');
      await visit('one was deleted among the moves', page);
    } });
    await tour('before one takes the room of others', { animations: [own(1, 'idle'), own(2, 'idle', { on: true, rests: 'room' })] }, { more: { turn: async () => ({ id: id(1), pushed: [{ id: id(2), name }] }) }, async does() {
      await pressed(`does:${id(1)}`, () => shows(t('moves.own.pushed', { n: 1, names: name })), 'who has no room any more');
      await visit('one that has no room beside another', page);
    } });
  },

  // ---------- Make your own ----------
  async make([nova, zuzu]) {
    // Files that can't be opened: one of a newer version, a damaged one whose name is known, and all of them at once.
    const broken = [{ id: 'my-000000000041', problem: 'newer' }, { id: 'my-000000000042', problem: 'damaged', name: longest() }, { id: null, problem: 'unreadable' }];
    await go('makeentry', () => focusOn('made:choose'));
    await fold('made:where');
    await instead(made, { problems: () => broken, problemEntry: one => one.id && { file: `${one.id}.json`, stamp: 1, name: one.name, remove: async () => true } }, async () => {
      await drawn();
      await visit('Make your own');
      for (const { id: which, problem } of broken.slice(0, 2)) {
        const at = `problem:made:${which}.json:`;
        await pressed(`${at}delete`, () => focusOn(`${at}first`), 'whether it goes for good');
        await visit(`Make your own, whether a file goes for good: ${problem}`, page);
        await pressed(`${at}no`, () => focusOn(`${at}delete`), 'the line as before');
      }
    });
    await instead(drafts, { problems: () => [{ problem: 'damaged' }] }, async () => { await drawn(); await visit('Make your own, unfinished ones that can’t be read', page); });
    await fold('made:where', false);
    await go('make:companion', () => focusOn('make:copy'));
    await visit('a new companion', page);
    await go('make:copy', () => focusOn('who:bit'));
    await visit('which one is copied', page);
    await go('back', () => focusOn('make:copy')); await go('back', () => focusOn('make:skin'));
    await go('make:skin', () => focusOn('who:bit'));
    await visit('for whom a skin is', page);
    type('find', 'qqqq');
    await until(says1('add.none'), 'nobody found');
    await visit('for whom a skin is, nobody found', page);
    await go('back', () => focusOn('make:animation'));
    await go('make:animation', () => focusOn('who:bit'));
    await visit('for whom an animation is', page);
    await go('back', () => focusOn('make:hat'));
    await go('make:hat', () => focusOn('who:bit'));
    await visit('for whom a hat is', page);
    // The files' names say what comes of each, ten at once at most.
    await onScreen(['bit', nova]);
    const no = key => key.slice('made.no.'.length), refusals = keysOf('made.no.').map(no);
    const answers = { question: { unsure: true }, on: { id: nova, onScreen: true }, unsaved: { id: 'bit', onScreen: true, unsaved: true }, off: { id: zuzu, onScreen: false }, ...Object.fromEntries(refusals.map(which => [which, refused(`made.no.${which}`, {}, which)])) };
    let open;
    const gate = new Promise(done => { open = done; });
    await instead(made, { addSkin: async (bytes, file) => { await gate; return answers[file.replace('.png', '')]; } }, async () => {
      const batches = [], names = Object.keys(answers);
      while (names.length) batches.push(names.splice(0, 10));
      batches.at(-1).push(...Array.from({ length: 11 }, () => batches[0][0]));     // (more than ten: it says so)
      await go('makeentry', () => focusOn('made:choose'));
      for (const batch of batches) {
        panel.takeFiles(batch.map(name => new File([PNG], `${name}.png`)));
        if (batch === batches[0]) {
          await until(says1('made.opening'), 'opening');
          await visit('files being opened', page);
          open();
        }
        await until(() => !shows(t('made.opening')) && all('.answer-file').some(file => file.textContent.startsWith(batch[1])), 'the answers');
        await visit('answers to files', page);
      }
    });
    // Every question about a file from this app, what became of Replace, and what can't be used.
    const name = longest(), was = { kind: 'companion', name }, ask = { ask: 'replace', id: nova, kind: 'companion', name, was };
    const given = { version: ask, named: { ...ask, name: `${name.slice(0, -1)}M` }, other: { ...ask, kind: 'companion-skin' }, both: { ...ask, ask: 'both', kind: 'companion-skin', was: { ...was, kind: 'companion-skin' } }, closed: { ...ask, ask: 'newer' }, newer: { ...ask, ask: 'newer', was: null },
      skin: { id: 'my-skin', kind: 'companion-skin' }, animation: { id: 'my-animation', kind: 'companion-animation' }, flashing: { id: 'my-animation', kind: 'companion-animation', flashes: true }, moving: { id: 'my-animation', kind: 'companion-animation', canFlash: true }, hat: { id: 'my-hat', kind: 'companion-hat' }, color: { id: 'my-000000000001', kind: 'companion-color' }, block: { id: 'my-000000000002', kind: 'companion-block' }, object: { id: 'my-000000000003', kind: 'companion-object' }, same: { id: 'my-skin', kind: 'companion-skin', same: true }, ...Object.fromEntries(keysOf('made.take.no.').map(key => [key, refused(key)])) };
    const button = (row, at) => row.querySelector(`[data-focus$=":${at}"]`), give = async names => {
      panel.takeFiles(names.map(one => new File([one], `${one}.json`)));
      await until(() => !shows(t('made.opening')) && all('.answer-file').some(file => file.textContent === `${names.at(-1)}.json`), 'the answers');
    };
    // The question before they are opened, for one and for as many as there can be.
    const trust = () => one('.ask');
    runtime.setPreference('files.ask', 'true');
    for (const n of [1, 10]) {
      panel.takeFiles(Array.from({ length: n }, (_, i) => new File(['{'], `${name} ${i + 1}.companion.json`)));
      await until(trust, 'the question before a file is opened');
      await visit(`the question before ${n === 1 ? 'a file is' : 'ten files are'} opened`, trust);
      button(trust(), 'no').click();
      await until(() => !trust(), 'its going');
    }
    await instead(made, { nameOf: longest, takeIn: async text => given[text] }, async () => {
      given.here = { id: nova, same: true };
      panel.takeFiles([new File(['here'], 'here.json')]);
      await until(() => shows(t('made.take.here', { name })), 'its page');
      await visit('one that is here already, on its page', page);
      delete given.here;
      const names = Object.keys(given);
      while (names.length) {
        await give(names.splice(0, 8));
        await visit('answers to files somebody gave', page);
        while (one('.answer [data-focus$=":no"]')) { const row = one('.answer [data-focus$=":no"]').closest('.answer'); button(row, 'no').click(); await until(() => !row.isConnected, 'its going'); }
      }
    });
    await instead(made, { nameOf: longest, takeIn: async (text, how) => (how.how ? { id: nova, onScreen: true } : ask), deleted: async () => ({ rows: [{ id: nova, rev: 1, at: Date.now(), name, design: companions[nova].design, source: null, draft: null }], more: false, days: 30 }) }, async () => {
      for (const [key, answer] of [['made.take.inBin', { id: nova, rev: 1 }], ['made.take.notReplaced', refused('made.no.not-deleted')]]) await instead(made, { remove: async () => answer }, async () => {
        await give([key]);
        await pressed(button(one('.answer'), 'replace').dataset.focus, () => one('.answer').textContent.includes(t(key, { name })), 'what became of it');
        await visit(`after Replace (${key})`, page);
      });
    });
    // An app among the files.
    const some = APPS[7];
    await until(() => focusOn('made:choose'), 'the first page');
    panel.takeFiles([new File(['-'], some.files[0]), new File(['-'], 'notes.json')]);
    await until(() => all('.answer').some(row => row.textContent.includes(t('apps.dropped', { name: some.name }))), 'the question about it');
    await visit('an app among the files', page);
    await go('makeentry');
  },
  // What was deleted lately: every age, an unfinished one, a skin, an animation and a hat, the longest name, and why one can't come back.
  async bin([nova]) {
    const { design } = companions[nova], day = 864e5, now = Date.now(), whole = { name: longest(), design, source: null, draft: null }, row = (n, at, more) => ({ id: `my-00000000000${n}`, rev: n, at, ...whole, ...more });
    let rows = [row(1, now), row(2, now - day), row(3, now - 25 * day), row(4, now - 300 * day, { rev: null, design: null }), row(5, now - 301 * day), row(6, now, { kind: 'companion-skin', for: 'bit', design: null, skin: null }), row(7, now, { kind: 'companion-animation', for: 'bit', design: null }), row(8, now, { kind: 'companion-skin', for: 'bit', name: null, design: null, skin: null }), row(9, now, { kind: 'companion-animation', for: 'bit', name: null, design: null }), row(10, now, { id: 'my-000000000010', kind: 'companion-hat', for: EVERYONE, name: null, design: null }), row(11, now, { id: 'my-000000000011', kind: 'companion-block', for: EVERYONE, name: null, design: null }), row(12, now, { id: 'my-000000000012', kind: 'companion-object', for: EVERYONE, name: null, design: null, source: {} })];
    await instead(made, { deleted: async () => ({ rows, more: true, days: 30 }) }, async () => {
      await openPage(nova);
      await go('makeentry', () => focusOn('made:bin'));
      await go('made:bin', () => focusOn('back:my-000000000005'));
      await visit('Recently deleted', page);
      for (const [n, code, key] of [[1, 'not-restored', 'made.no.not-restored'], [3, 'not-shown', 'made.bin.no.not-shown'], [5, 'gone', 'made.no.gone']]) await instead(made, { restoreDeleted: async () => refused(key, {}, code) }, async () => {
        if (code !== 'not-restored') rows = rows.filter(one => one.rev !== n);
        await pressed(`back:my-00000000000${n}`, says1(key), 'why not');
        await visit(`Recently deleted: ${code}`, page);
      });
      // What was in a companion that is deleted, too: with its row it has to come back first, without one it can't any more. (Its name is known from then on.)
      const gone = 'my-0000000000zz', parts = waits => [row(1, now, { id: 'my-0000000000zy', rev: null, kind: 'companion-skin', for: gone, design: null, skin: null, waits }), row(2, now, { id: 'my-0000000000zx', rev: null, kind: 'companion-animation', for: gone, design: null, waits })];
      for (const [waits, key, more] of [['first', 'made.bin.first', [row(3, now, { id: gone })]], ['gone', 'made.bin.itsGone', []]]) {
        rows = [...parts(waits), ...more];
        await go('makeentry', () => focusOn('made:bin'));
        await go('made:bin', () => shows(t(key, { name: longest() })));
        await visit(`Recently deleted: ${key}`, page);
      }
      rows = [];
      await go('makeentry', () => !focusOn('made:bin'));
    });
  },

  // ---------- one of a person's own ----------
  async made([nova, zuzu]) {
    await onScreen(['bit', nova]);
    await openPage(zuzu);
    await kind('skin');
    await until(() => one('.eyes-face'), 'the eyes, which are not clear');
    await visit('eyes not clear', page);
    await kind('made');
    await instead(made, { change: async () => refused('made.no.no-picture'), useFile: async () => ({ unsure: true }) }, async () => {
      await pressed('made:arms:wide', says1('made.no.no-picture'));
      focusOn('made:other').click();
      const other = one('input[data-files="other"]'), file = new DataTransfer();
      file.items.add(new File([PNG], 'other.png'));
      other.files = file.files;
      other.dispatchEvent(new Event('change', { bubbles: true }));
      await until2('made:yes', 'the question');
    });
    await visit('a change refused, another file asked about', page);
    await openPage(nova);
    await kind('skin');
    if (!one('.eyes-face')) await pressed('made:eyes', () => one('.eyes-face') !== null);
    await until(() => all('.eye-frame').some(frame => !frame.hidden), 'its eyes');
    await visit('one of somebody’s own, its eyes clear', page);
    for (const key of ['ArrowRight', 'ArrowLeft']) one('.eyes-face').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await saysSo('made.eyeLeft');
    for (const key of [' ', 'ArrowRight', 'ArrowLeft']) one('.eyes-face').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await saysSo('made.eyeRight');
    await pressed('made:eyes:none', () => one('.eyes-face').getAttribute('aria-label') === t('made.eyesNone'), 'a face without eyes');
    await visit('one of somebody’s own, without eyes', page);
    await pressed('made:eyes:auto', () => one('.eyes-face').getAttribute('aria-label') === t('made.eyesFace'), 'its eyes again');
    await kind('made');
    const { get } = made;
    await instead(made, { get: id => ({ ...get(id), locked: true }) }, async () => { await drawn(); await until(() => !focusOn('made:name'), 'a page that can’t be changed'); await visit('one from a newer version', page); });
    await instead(made, { canSave: () => false, isFromIcon: () => true }, async () => { await drawn(); await until(says1('made.saveIcon'), 'one that was made from an app’s icon'); await visit('one that was made from an app’s icon', page); });
    await drawn();
    for (const key of keysOf('made.save.no.')) await instead(made, { isOnlySkin: () => false, saveFile: async () => refused(key, { name: longest() }) }, async () => {
      await drawn();
      await go('made:save', () => shows(t(key, { name: longest() })));
      await visit(`not saved as a file: ${key}`, page);
    });
  },

  // ---------- colored, unfinished, and everything in one list ----------
  async coloring([nova]) {
    const luma = newMadeId(), unnamed = newMadeId(), newer = newMadeId(), locked = JSON.stringify({ format: 'companion-draft', version: 99 });
    const colored = kind => paint(paint(emptySource(kind, 16, 16), 'front', area(4, 4, 11, 11), '#3db4f5'), 'front', [[6, 6], [6, 7], [9, 6], [9, 7]], '#1b2a40');
    await drafts.keep(luma, colored('noLegs'), 'Luma');
    await drafts.keep(unnamed, paint(emptySource('legs', 16, 16), 'front', area(4, 4, 11, 11), '#e5484d'));
    app.drafts(newer, locked);
    const yours = async () => { await go('makeentry', () => focusOn('make:yours')); await go('make:yours', () => one('.tiles')); };
    await go('makeentry', () => one('.go-on'));
    await visit('Make your own, with unfinished ones', page);
    await yours();
    await until2(`continue:${unnamed}`);
    await visit('everything somebody made', page);
    for (const key of all('.tile .dots').map(node => node.dataset.focus)) await small(key, 'what can be done with one');
    const choose = async (which, what) => { await go(`more:companion ${which}`, pop); [...pop().querySelectorAll('button')].find(item => item.textContent.includes(t(what))).click(); };
    await choose(nova, 'moves.own.rename');
    await until(() => one('.naming'), 'the field for its name');
    await visit('another name for one of them', page);
    one('.naming').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await instead(drafts, { discard: async () => refused('made.draft.no.write-failed') }, async () => {
      await choose(unnamed, 'made.discard');
      await until(says1('made.draft.no.write-failed'), 'why it can’t be discarded');
      await visit('one that can’t be discarded', page);
    });
    await choose(luma, 'made.discard');
    await until2(`undo:draft:${luma}`, 'the Undo');
    await visit('one was just discarded', page);
    await drafts.undoDiscard(luma);
    await until2(`continue:${luma}`, 'its coming back');

    // The page of one that was colored.
    const source = colored('noLegs');
    await drafts.use(luma, { design: build(source, { name: 'Luma' }).design, source, name: 'Luma' });
    await openPage(luma);
    await until2('made:edit');
    await kind('made');
    await visit('one that was colored');
    // With the longest name and every button beside it.
    await made.change(luma, { name: longest() });
    await go('add');
    await go(`add:${luma}`, () => focusOn('made:edit') && one('.stage .back'));
    await visit('one that was colored, with a long name between its buttons', page);
    await made.change(luma, { name: 'Luma' });
    await drafts.keep(luma, paint(source, 'front', [[5, 10]], '#e5484d'), 'Luma');
    await until2(`discard:${luma}`, 'its unfinished changes');
    await kind('made');
    await until(says1('made.saveWithout'), 'what its file is without');
    await instead(drafts, { discard: async () => refused('made.draft.no.write-failed') }, async () => {
      await pressed(`discard:${luma}`, says1('made.draft.no.write-failed'), 'why they can’t be discarded');
      await visit('one with unfinished changes');
    });
    await pressed(`discard:${luma}`, () => focusOn(`undo:draft:${luma}`), 'the Undo');
    await visit('one whose changes were discarded', page);
    app.drafts(luma, locked);
    await until(says1('made.draft.no.locked'), 'changes from a newer version');
    await visit('one whose changes are from a newer version', page);
    app.drafts(luma, null);

    await throughEditor({ visit, app,
      async open() { await go('makeentry', () => focusOn('make:companion')); await go('make:companion', () => focusOn('made:color')); focusOn('made:color').click(); },
      async other() { await yours(); await until2(`continue:${unnamed}`); focusOn(`continue:${unnamed}`).click(); } });
    await drafts.discard(unnamed);
    app.drafts(newer, null);
    await made.remove(luma);
    await until(() => !companions[luma], 'all of them going');
    // Nothing is left there, and that is said, too.
    await yours();
    await instead(made, { isMade: () => false }, async () => { await drawn(); await until(says1('editor.shape.empty'), 'nothing there'); await visit('nothing that somebody made', page); });
  },
  // Somebody's own skins on a companion's page: every kind of line.
  async skins() {
    const had = { ...skins }, id = n => `my-00000000sk0${n}`, skin = (n, more) => ({ id: id(n), name: longest(), worn: false, look: null, draft: false, locked: false, ...more }), draft = n => ({ id: id(n), name: longest(), locked: false, skin: null });
    const { editor } = await had.open('bit'), its = openColoring(editor.design, { id: editor.id, name: longest() });
    its.choose(['B'], '#e5484d');
    await had.use('bit', editor.id, { skin: its.result(), name: longest() });
    const worn = had.list('bit').skins[0], shown = given => { skins.list = whose => (whose === 'bit' ? { skins: [], drafts: [], missing: null, ...given } : had.list(whose)); return drawn(); };
    const button = (does, n = null) => `skin:${does}:bit:${n === null ? worn.id : id(n)}`, another = { what: 'another', keys: [], plain: [] };
    try {
      await openPage('bit');
      await kind('skin');
      await until2(`own:${worn.id}`, 'the skin');
      await shown({ skins: [{ ...worn, draft: true }, skin(1), skin(2, { look: another }), skin(3, { look: another, locked: true })], drafts: [draft(4), { ...draft(5), locked: true }] });
      await until2(button('continue', 4), 'the lines');
      await visit('a companion with skins of one’s own, unfinished and old ones', page);
      skins.noMore = () => ({ code: 'too-many', text: t('made.skin.no.too-many', { name: longest(), n: 12 }) });
      await shown({ skins: [worn] });
      await visit('no more skins of one’s own', page);
      // What doesn't work is said in the line.
      skins.remove = async () => refused('made.skin.no.no-undo', { name: longest() }, 'not-deleted');
      await pressed(button('delete'), () => shows(t('made.skin.no.no-undo', { name: longest() })), 'why it isn’t deleted');
      await visit('a skin that isn’t deleted', page);
      skins.remove = async () => refused('made.no.not-deleted', {}, 'no-undo');
      await pressed(button('delete'), () => focusOn(button('forgood')), 'the question');
      await visit('whether a skin goes for good', page);
      await pressed(button('cancel'), () => focusOn(button('delete')));
      skins.remove = async () => { shown({}); return { id: worn.id, rev: 1 }; };
      await pressed(button('delete'), () => focusOn(button('undo')), 'the Undo');
      await visit('a skin that was deleted', page);
      Object.assign(skins, had); await drawn();
      await until2(button('change'));
      await pressed(button('change'), () => one('.ed-paper'), 'the editor');
      await visit('coloring a skin');
      // Used, and used for one that is another companion by now.
      for (const [color, said] of [['#ffd34e', 'made.skin.wears'], ['#3db4f5', 'made.skin.saved']]) {
        if (!one('.ed-paper')) await go(button('change'), () => one('.ed-paper'));
        await go(`color:${color}`);
        const { width, height } = one('.ed-paper').getBoundingClientRect(), sq = parseFloat(one('.ed-paper').style.getPropertyValue('--sq'));
        await stroke([Math.floor(width / sq / 2), Math.floor(height / sq / 2)]);
        await instead(skins, said === 'made.skin.wears' ? {} : { use: async (...its) => ({ ...await had.use(...its), worn: false }) }, () => use(said));
      }
    } finally {
      Object.assign(skins, had);
      await had.remove('bit', worn.id);
      runtime.setCompanion('bit', { skin: 'original' });
    }
  },
  // A color of one's own: its line on a companion's page, and among all that they made.
  async colors() {
    // (One that was deleted comes back with the name it had, so in each language it is a color of its own.)
    const n = 128 + Object.keys(LANGUAGES).indexOf(texts.code), id = `my-000000000${n}`, { skin } = runtime.getCompanion('bit'), others = Array(12).fill('clawd');
    await made.takeIn(writeColor({ color: { id, name: longest(), colors: [`#D94F${n.toString(16).toUpperCase()}`] } }));
    runtime.setCompanion('bit', { skin: colorChoice(id) });
    await instead(colors, { wearers: () => new Map([[id, ['bit', ...others]]]) }, async () => {
      try {
        await openPage('bit');
        await kind('skin');
        await until2(`colors:delete:${id}`, 'the line of the color that is on');
        await visit('a color of one’s own that others have on, too', page);
        await go('makeentry', () => focusOn('make:yours'));
        await go('make:yours', () => focusOn(`yours:${id}`));
        await visit('one’s own colors among everything somebody made', page);
      } finally { runtime.setCompanion('bit', { skin }); await colors.remove(EVERYONE, id); }
    });
  },
  async blocks([nova, zuzu]) {
    const { blockOf } = await import('/engine/own-file.js');
    const id = 'my-000000000001', block = blockOf({ id, name: longest(), rows: Array(7).fill('aaaaaaaaaa'), colors: { a: '#94CBE9' } });
    const was = runtime.getCompanion(nova).block, users = () => new Map([[id, [nova, zuzu]]]);
    await instead(blocks, { users, all: () => [block], get: () => block, list: () => ({ blocks: [block] }) }, async () => {
      try {
        runtime.setCompanion(nova, { block: 'block:' + id });
        await openPage(nova);
        await kind('blocks');
        await until2('blocks:save:' + id);
        await visit('a block chosen by two player skins', page);
        await instead(blocks, { home: () => null }, async () => {
          await go('makeentry', () => focusOn('make:yours'));
          await go('make:yours', () => focusOn('yours:' + id));
          await visit('blocks without a player skin', page);
        });
      } finally { runtime.setCompanion(nova, { block: was }); }
    });
  },
  // Somebody's own hats: every kind of line on a companion's page, among all that they made, and in the editor.
  async hats([nova]) {
    const had = { ...hats }, wear = (id, head) => runtime.setCompanion(id, { outfit: { head } }), heads = ['bit', nova].map(id => [id, runtime.getCompanion(id).outfit.head]);
    const straw = { name: longest(), for: EVERYONE, colors: { a: '#e9c46a' }, rows: ['aaaaaaaa', '..aaaa..'] }, id = n => `my-00000000ht0${n}`, button = (does, which) => `hats:${does}:${which}`;
    const hat = (which, more) => ({ id: which, name: longest(), for: EVERYONE, draft: false, locked: false, ...more }), draft = (n, more) => ({ id: id(n), name: longest(), for: EVERYONE, locked: false, hat: { ...straw, id: id(n) }, ...more });
    const shown = given => { hats.list = () => ({ hats: [], drafts: [], missing: null, ...given }); return drawn(); }, wornBy = (which, ...them) => { hats.wearers = () => new Map([[which, them]]); }, twelve = Array(12).fill('clawd');
    async function make(whose) {
      const { id: its } = await had.open('bit');
      await had.use(EVERYONE, its, { hat: { ...straw, id: its, for: whose, over: 'bit' }, name: longest() });
      return its;
    }
    try {
      const worn = await make(EVERYONE), forBit = await make('bit'), old = await make(EVERYONE);
      wear('bit', worn);
      await openPage('bit');
      await kind('hat');
      await until2(button('change', worn), 'the line of the hat that is on');
      wornBy(worn, 'bit', ...twelve);
      await shown({ hats: [hat(worn, { draft: true }), hat(forBit, { for: 'bit' }), hat(old, { locked: true })], drafts: [draft(1), draft(2, { name: null, locked: true, hat: null })] });
      await until2(button('continue', id(1)), 'the lines');
      await visit('a companion with hats of one’s own, unfinished and old ones', page);
      hats.noMore = () => ({ code: 'too-many', text: t('made.take.no.too-many-hats') });
      await shown({ hats: [hat(worn, { locked: true })] });
      await visit('a hat from a newer version is on, and no more hats of one’s own', page);
      // What doesn't work is said in the line.
      await shown({ hats: [hat(worn)] });
      for (const key of keysOf('made.hat.no.')) {
        hats.remove = async () => refused(key, { name: longest() });
        await pressed(button('delete', worn), () => shows(t(key, { name: longest() })), 'why it isn’t deleted');
        await visit(`a hat that isn’t deleted: ${key}`, () => focusOn(button('delete', worn)).closest('.draft'), { quick: true });
      }
      Object.assign(hats, had);
      // One that isn't there keeps its place until the page is left, also when one of ours is put on.
      wear('bit', id(3)); await drawn();
      await until(says1('looks.notHere'), 'that the hat isn’t there');
      wear('bit', 'crown'); await drawn();
      await until2(button('copy', 'crown'), 'the way to one’s own from it');
      await visit('one of our hats is on, and one was that isn’t there', page);
      wear('bit', worn); await drawn();
      await go(button('delete', worn), () => focusOn(button('undo', worn)));
      await visit('a hat that was deleted', page);
      await go(button('undo', worn), () => focusOn(button('delete', worn)));

      // A new one, for one alone, with the longest names there can be.
      await openPage(nova);
      await kind('hat');
      await go('hats:make', () => one('.ed-first'));
      await visit('a hat, what to begin with');
      await pressed('start:bow', () => !one('.ed-first'));
      await pressed('all', () => one('.ed-only'));
      type('name', longest());
      key('name').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await until(() => one('.ed-state').textContent.includes(t('editor.kept')), '“Draft kept”');
      await visit('a hat in its editor, for one alone');
      await use('made.skin.wears');

      wornBy(worn, ...twelve);
      await go('makeentry', () => focusOn('make:yours'));
      await go('make:yours', () => focusOn(`more:hat ${EVERYONE} ${worn}`));
      await visit('one’s own hats among everything somebody made', page);
      await small(`more:hat ${EVERYONE} ${worn}`, 'what can be done with a hat');
      Object.assign(hats, had);

      // Changed, and it's another one by now.
      await openPage('bit');
      await kind('hat');
      for (const key of ['made.hat.usedAsNew', 'made.hat.apart']) {
        await go(button('change', worn), () => one('.ed-paper'));
        await instead(hats, { use: async (...its) => ({ ...await had.use(...its), became: 'as-new', text: t(key) }) }, () => use('made.skin.saved'));
        await until(() => above()?.textContent.includes(t(key)), 'what became of it');
        await visit(`a hat that is another one by now: ${key}`, above, { quick: true });
        await pressed('notice:0', () => !one('.notice'), 'the end of the message');
      }
    } finally {
      Object.assign(hats, had);
      await leaveEditor();
      for (const [which, head] of heads) wear(which, head);
      const { hats: kept, drafts: begun } = had.list(EVERYONE);
      for (const { id: its } of kept) await had.remove(EVERYONE, its);
      for (const { id: its } of begun) await had.discard(EVERYONE, its);
    }
  },
  // An animation in its editor, at its beginning and with its pictures.
  async animation() {
    await openPage('bit');
    await go('tab:moves', () => focusOn('moves:new:free'));
    await go('moves:new:free', pop);
    pop().querySelector('button').click();
    await until(() => one('.ed-begin'), 'how to begin');
    await visit('an animation, how to begin');
    one('[data-focus="begin:more"]').click();
    await until(() => !one('[data-focus="begin:more"]'), 'the other movements');
    await visit('an animation, more movements');
    one('[data-focus="when:change"]').click();
    await until(() => one('.ed-moments'), 'what it can be for');
    await visit('an animation, what it can be for');
    await itself('begin:itself', 'an animation, how to begin');
    one('.ed-begin:not([data-focus^="begin:still"])').click();
    await until(() => one('.ed-paper'), 'its pictures');
    await visit('an animation in its editor');
    await itself('itself', 'an animation in its editor');
    one('.ed-when [data-focus="when:change"]').click();
    await until(() => one('.ed-when .ed-moments'), 'what it can be for, beside its pictures');
    await visit('an animation in its editor, what it can be for');
    await use('moves.own.plays');
    for (const { id } of animations.list('bit').animations) await animations.remove('bit', id);
  },

  // ---------- one of an app's icon ----------
  async apps() {
    const { Worker } = window, long = { ...APPS[0], id: 'made-up-998', name: longest() }, wordy = { ...APPS[1], id: 'made-up-997', name: wordyApp, files: [] }, [without, some] = [APPS.find(({ id }) => !hasIcon(id)), APPS[7]];
    const is = (selector, key, values) => () => one(selector)?.getClientRects().length > 0 && one(selector).textContent.includes(t(key, values)), tile = ({ id }) => focusOn(`apps:app:${id}`);
    const open = async () => { await go('makeentry', () => focusOn('make:companion')); await go('make:companion', () => focusOn('made:app')); focusOn('made:app').click(); };
    const isDrawn = () => all('.app-list .tile-pic').length > 0 && all('.app-list .tile-pic').slice(0, 12).every(place => place.firstChild);
    const pick = async (which, done, what) => { await until(() => tile(which), 'the apps'); tile(which).click(); await until(done, what); }, toList = () => pressed('apps:other', () => !one('.app-list').hidden, 'the list');
    // In place of the worker that makes the companions: one that says what the script wants.
    const saying = answer => { window.Worker = class { terminate() {} postMessage({ wish }) { if (wish) setTimeout(() => this.onmessage?.({ data: answer }), 0); } }; };
    app.apps = [long, wordy, ...APPS.slice(2, 60)];
    try {
      const listCome = late('installed_apps');
      await open();
      await until(is('.app-list .empty', 'apps.looking'), 'that it looks for them');
      await visit('the apps, on their way', page);
      listCome();
      await until(isDrawn, 'the apps');
      await visit('the apps', page);
      tile(without).click();
      await until(is('.app-why', 'apps.no.icon', { name: without.name }), 'why nothing comes of that one');
      await visit('an app without an icon', page);
      type('apps:find', `${longest()}W`);
      await until(is('.app-list .empty', 'apps.findNone', { q: `${longest()}W` }), 'no app of that name');
      await visit('no app of that name', page);
      type('apps:find', '');
      const iconComes = late('installed_app_icon');
      await pick(some, is('.app-line', 'apps.making'), 'that they are made');
      await visit('one app, its companions on their way', page);
      iconComes();
      await until(is('.app-line', 'apps.whichOne'), 'its companions');
      await visit('one app', page);
      const wordiest = keysOf('made.no.').sort((a, b) => t(b).length - t(a).length)[0];
      for (const [code, key] of [['not-shown', 'apps.no.not-shown'], [wordiest.slice('made.no.'.length), wordiest]]) await instead(made, { addDrawn: async () => refused(wordiest, {}, code) }, async () => {
        await pressed('apps:use', is('.app-no', key), 'why it isn’t used');
        await visit(`one app, not used: ${code}`, page);
      });
      await toList();
      await pick(long, is('.app-line', 'apps.whichOne'), 'its companions');
      await visit('one app with the longest name', page);
      await toList();
      const { characters: [first] } = createMarker({ width: 256, height: 256, data: iconOf(some.id, 256) })({ name: some.name, category: null });
      for (const [answer, key] of [[{ characters: [first] }, 'apps.onlyOne'], [{ problem: 'empty' }, 'apps.no.empty'], [{ problem: 'slow' }, 'apps.no.slow']]) {
        saying(answer);
        await pick(some, is('.app-line', key), key);
        await visit(`one app: ${key}`, page);
        await toList();
      }
      window.Worker = Worker;
      app.fail.installed_app_icon = 'gone';
      await pick(some, is('.app-line', 'apps.no.icon', { name: some.name }), 'that its icon can’t be read');
      await visit('one app whose icon can’t be read', page);
      delete app.fail.installed_app_icon;
      app.fail.installed_apps = 'failed';
      await open();
      await until(is('.app-list .empty', 'apps.failed'), 'that they can’t be listed');
      await visit('no list of the apps', page);
    } finally { window.Worker = Worker; app.apps = APPS.slice(0, 60); delete app.fail.installed_apps; delete app.fail.installed_app_icon; }
  },

  // ---------- what is said over all of it ----------
  // Closing while something isn't saved: each of the reasons, and the same for Quit, which says afterwards that all is saved.
  async closing([nova]) {
    const now = key => () => above()?.textContent.includes(t(key));
    await openPage(nova);
    await kind('made');
    const closing = async (what, over, { quits = false } = {}) => {
      app.held = quits ? 'quit' : 'closing';
      app.tell({ type: 'closing', ticket: 1, wait: 700 });
      await until(now(quits ? 'closing.quitAgain' : 'closing.again'), what);
      await visit(`${quits ? 'quitting' : 'closing'}, ${what}`);
      over();
      if (quits) { await until(now('closing.saved'), 'that all is saved'); await visit('quitting, all is saved by now', above, { quick: true }); focusOn('notice:0').click(); }
      await until(() => !one('.notice'), 'the end of that message');
    };
    const writeRefused = expectRefusal('write-failed');
    app.fail.store_set = 'write-failed';
    runtime.setCompanion('bit', { size: 1 });
    await closing('a setting couldn’t be saved', () => focusOn('notice:0').click());
    writeRefused();
    delete app.fail.store_set;
    const settingsCome = late('store_set');
    runtime.setCompanion('bit', { size: 0 });
    await closing('settings on their way', settingsCome);
    for (const [arms, quits] of [['wide', false], ['auto', true]]) {
      const itComes = late('made_save');
      focusOn(`made:arms:${arms}`).click();
      await closing('a companion on its way', itComes, { quits });
    }
    await made.change(nova, { arms: 'auto' });
  },
  async dropping() {
    const held = new DataTransfer();
    held.items.add(new File(['-'], 'held.png', { type: 'image/png' }));
    const drag = setInterval(() => page().dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: held })), 100);
    try {
      await until(() => one('.drop-here'), 'the sign for a file');
      await visit('a file over the window', () => one('.drop-here'), { quick: true });
    } finally { clearInterval(drag); }
    await until(() => !one('.drop-here'), 'the sign going away');
  },
  // About something that couldn't be opened, kept, used or brought back. (A counted text for one and for several, and every name as long as it can be.)
  async above() {
    const name = longest(), vars = { name, animation: name, skin: name, was: name, which: `${name}, …`, names: `${name}, ${name}`, n: 12 }, heardOnly = /\.(make|list|wears|saved|yes|ask|plays)$/;
    const keys = [...keysOf('made.draft.', 'made.skin.', 'made.play.', 'made.since', 'moves.own.no.', 'moves.own.lost', 'moves.own.since').filter(key => !heardOnly.test(key)),
      'made.object.apart', 'made.object.usedAsNew', 'made.noCopy', 'made.isBack', 'made.bin.no.not-shown', 'made.problemNewer', 'listNotSaved', 'notSaving', 'newerSettings', 'settingsKeptAside'];
    await aboveAll('said above the pages', ...keys.flatMap(key => (typeof STRINGS[key] === 'object' ? [1, 2] : [1]).map(n => t(key, { ...vars, ...(typeof STRINGS[key] === 'object' && { n }) }))));
  },
  // For a moment at the bottom: what Undo did, why something can't be done, and what became of it.
  async below() {
    const name = longest(), what = t('frame.of', { name, what: t('looks.colors') });
    await go('everyone');
    await saidBelow('said for a moment', ...['frame.undone', 'frame.redone'].map(key => t(key, { what })), ...['frame.nothingToUndo', 'frame.nothingToRedo', 'reason.room', 'reason.paused', 'showFailed', 'moves.onScreen', 'moves.needsOther', 'moves.keepOne', 'moves.offForAll', 'everyone.ownOff', 'everyone.nobodyCan', 'weather.nobody',
      'made.no.failed', 'made.no.newer', 'made.draft.no.locked', 'made.saveIcon', 'made.fileSaved', 'made.fileSent', 'made.take.no.no-room', 'made.take.no.too-many-skins'].map(key => t(key)), t('made.skin.no.too-many', { name, n: 12 }), t('frame.delete', { name }));
    await until(() => !told()?.textContent, 'the last words to go before the next language');
  },
};

// ---------- whether it notices ----------
async function trouble() {
  const files = () => one('.of-files'), rule = text => styled(`.companions-menu .making ${text}`);
  await texts.small();
  await language('de');
  await go('makeentry', files);
  await texts.notices('a text that is cut off', 'cut', 'menu.made.where', rule('.fold b { display: block; max-width: 40px; white-space: nowrap; overflow: hidden; }'), files);
  await texts.notices('a text that sticks out of its button', 'out', 'menu.made.where', rule('.fold { width: 60px; white-space: nowrap; }'), files);
  await texts.notices('a control that lies over a text', 'over', 'menu.made.worksWith', rule('.fold { margin-top: -30px !important; }'), files);
  await texts.notices('a title that breaks', 'lines', 'menu.made.entry', says('menu.made.entry'), () => one('.page > .head'));
  await texts.notices('a key in place of a text', 'key', 'menu.made.where', says('menu.made.where', 'made.where'), files);
  await texts.notices('a text that is still English', 'english', 'menu.made.where', says('menu.made.where', STRINGS['made.where']), files);
  // With a number or a name filled in, too: only where the language has other words for it.
  const lines = document.createElement('div'), had = new Set(texts.looked), still = () => texts.look(lines).filter(({ kind }) => kind === 'english').map(({ text }) => text);
  document.body.append(lines);
  try {
    await language('en');
    lines.append(...[t('editor.pose.n', { n: 2 }), t('settings.version', { version: '0.9.0' }), wordyApp, t('frame.delete', { name: 'Nova' }), '30 min'].map(text => Object.assign(document.createElement('p'), { textContent: text })));
    still();
    await language('de');
    check('a text that is the same in both languages is no English one, whatever is filled in', still().join(', '), still().join() === 'Delete Nova,30 min');
    await language('fr');
    check('a time that is written as in English is none either, where that language writes it so', still().join(', '), !still().includes('30 min'));
    await language('de');
  } finally { lines.remove(); for (const text of [...texts.looked]) if (!had.has(text)) texts.looked.delete(text); }
  // What stops before its end is said of its own language, and what comes after it finds the menu as it should be.
  ended.set('a try', []);
  const went = await part('a try', 'a part', async () => { await go('make:companion', () => focusOn('make:copy')); app.fail.made_save = 'write-failed'; late('made_save'); throw new Error('stopped on purpose'); });
  await go('makeentry', files);
  const why = ended.get('a try');
  ended.delete('a try');
  check('a part that stops early is said, and the next one can begin', `${why.join()}; ${Object.keys(app.fail).length + waits.size} left`, !went && why.join() === 'a part ended early: stopped on purpose' && !Object.keys(app.fail).length && !waits.size);

  // Only the end of the picture is past the edge of its row.
  const sample = document.createElement('div'), row = document.createElement('div'), picture = document.createElement('button'), beside = document.createElement('button');
  sample.style.cssText = 'position: fixed; inset: 0 auto auto 0; width: 160px';
  row.className = 'ed-pictures';
  row.style.cssText = 'width: 80px; background: white; overflow-x: auto';
  picture.style.cssText = 'display: block; margin-left: 60px; width: 60px; height: 30px';
  beside.style.cssText = 'position: absolute; top: 0; left: 90px; width: 40px; height: 30px';
  row.append(picture);
  sample.append(row, beside);
  document.body.append(sample);
  try {
    const kinds = () => texts.look(sample).map(p => p.kind);
    const clear = kinds();
    beside.style.left = '70px';
    const seen = kinds();
    check('only the visible part of a scrolling picture can overlap its neighbor', [clear, seen].join(' / '), !clear.length && seen.join() === 'over');
    beside.style.left = '90px';
    row.style.overflow = 'visible';
    const out = kinds();
    check('without scrolling the picture sticks out and overlaps its neighbor', out, out.includes('out') && out.includes('over'));
  } finally { sample.remove(); }
}

// ---------- which texts there are ----------
// Every text that this window's files can say: found in the files themselves, from the first one on through all that they load. A text is
// asked for by its key, a whole one or the beginning of several (`made.no.${why}`). The editors' own are looked at by tools/check-editor.mjs.
async function saidByFiles() {
  const files = new Map(), todo = ['/app/settings.js', '/ui/menu.js'], isText = path => path === '/ui/strings.js' || path.startsWith('/ui/menu/texts/');
  while (todo.length) {
    const path = todo.pop();
    if (files.has(path) || isText(path) || path.startsWith('/engine/')) continue;
    const answer = await fetch(path), code = answer.ok ? (await answer.text()).replace(/^\s*\/\/.*$/gm, '') : '';
    files.set(path, code);
    for (const [, , from] of code.matchAll(/\b(?:from|import)\s*\(?\s*(['"])(\.{1,2}\/[^'"]+)\1/g)) todo.push(new URL(from, `http://x${path}`).pathname);
  }
  const keys = Object.keys(STRINGS), found = new Set();
  for (const code of files.values()) {
    for (const [, , start, end] of code.matchAll(/(['"`])([\w][\w.-]*)(\1|\$\{)/g)) for (const key of start.endsWith('.') ? keys.filter(key => key.startsWith(start)) : [start]) if (key.includes('.') && Object.hasOwn(STRINGS, key)) found.add(key);
    // (One without a point in it is a word like any other: only where it's asked for as a text.)
    for (const [, asked] of code.matchAll(/\b(?:t|text)\(([^()]*)/g)) for (const [, , key] of asked.matchAll(/(['"])(\w+)\1/g)) if (Object.hasOwn(STRINGS, key)) found.add(key);
  }
  return [...found].filter(key => !key.startsWith('editor.')).sort();
}
// Those that nobody sees in this window, though its files know them.
const NOT_HERE = {
  'the language list on the website': ['languageSystem', 'languageSystemPlain'],
  'a page on the web that has its own language': ['languagePage'],
  'the block editor is absent in this window': ['made.block.new'],
  'a host that can’t look for the apps on the computer': ['made.dropNowSub'],
  'there for a tenth of a second, until the copy stands in its place': ['made.copying'],
};
// Heard only, by whoever listens to a screen reader: what the last change did, or what a picture shows.
const HEARD = ['apps.count', 'apps.came', 'made.added', 'made.addedMany', 'made.eyeLeft', 'made.eyeRight', 'made.changed', 'made.skin.wears', 'made.skin.saved', 'moves.own.plays', 'recolor.nth', 'undoReady', 'undone'];

// A second settings window starts with modes, so the first still visits
// every setting on hosts that have none. Measure in the frame's document.
async function withModes() {
  const frame = document.createElement('iframe');
  frame.src = '/app/settings.html?modes';
  Object.assign(frame.style, { position: 'fixed', inset: '0', width: '1040px', height: '744px', border: '0' });
  document.body.append(frame);
  const win = frame.contentWindow;
  try {
    await until(() => win.ready, 'the window with modes', 60000);
    const measured = win.createTexts(layout), { focusOn, frames, openPage, one } = win.steps;
    const { modes, runtime } = win.__companions;
    let rev = 0;
    async function screen(mode, chosen = true, until = null) {
      win.app.tell({ type: 'mode', mode, chosen, until, back: mode === 'wild' ? 'relaxed' : null, rev: ++rev });
      await frames();
    }
    await eachLanguage('modes', async code => {
      await measured.language(code);
      const visit = measured.visit;
      focusOn('everyone').click();
      await modes.setOf('bit', null);
      runtime.setOptions({ reducedMotion: true, events: {}, pointer: { calm: '' }, weather: { calm: '' } });
      await screen('lively', false);
      await visit('Choose a mode');
      await openPage('bit');
      focusOn('tab:moves').click();
      await until(() => focusOn('mode'), 'Bit’s mode');
      await visit('Same as everyone while still');
      runtime.setOptions({ reducedMotion: false });
      focusOn('everyone').click();
      await screen('lively', false);
      await visit('Lively before a choice');
      await screen('ambient');
      await visit('Ambient');
      runtime.setOptions({ pointer: { calm: 'on' }, weather: { calm: 'snow' }, events: { pointer: false } });
      await frames();
      await visit('Ambient with snow and pointer play off for everyone');
      runtime.setOptions({ events: {} });
      await screen('relaxed');
      await visit('Relaxed');
      await screen('wild', true, Date.now() + 1800000);
      await visit('Wild for half an hour');
      await screen('wild');
      await visit('Stay in Wild');
      await openPage('bit');
      focusOn('tab:moves').click();
      await until(() => focusOn('mode'), 'the choice beside the tabs');
      await visit('Moves in Wild');
      const pop = () => one('.pop');
      await visit('Bit’s modes', pop, { quick: true, async ready() {
        if (!pop()) { focusOn('mode').click(); await frames(); }
      } });
      if (pop()) focusOn('mode').click();
      await modes.setOf('bit', 'still');
      await frames();
      await visit('Still');
      await modes.setOf('bit', 'ambient');
      await frames();
      await visit('Ambient on a Wild screen');
      runtime.setPreference('panel.moves', 'groups');
      win.panel.refresh();
      await frames();
      if (focusOn('moves:attacks').getAttribute('aria-expanded') !== 'true') focusOn('moves:attacks').click();
      await frames();
      await visit('Moves as rows in Ambient');
      runtime.setPreference('panel.moves', 'tiles');
      win.panel.refresh();
      early.get(code).push(measured.found);
      for (const text of measured.looked) texts.looked.add(text);
    });
    app.errors.push(...win.app.errors);
  } finally { frame.remove(); }
}

// ---------- all of it ----------
const codes = (new URLSearchParams(location.search).get('languages')?.split(',') ?? Object.keys(LANGUAGES)), early = new Map(codes.map(code => [code, []]));     // code -> what was found before the Mac was asked
const isEnglish = ({ kind }) => kind === 'english', ended = new Map(codes.map(code => [code, []]));                    // code -> what stopped before its end
// One that stops before its end is red for the language it happened in, and only that: what comes after it begins from a menu without an
// editor, a small menu or a message, and nothing is on its way any more.
async function part(code, name, does) {
  try { await does(); return true; } catch (error) {
    ended.get(code).push(`${name} ended early: ${error?.message || error}`);
    for (const key of Object.keys(app.fail)) delete app.fail[key];
    for (const comes of [...waits]) comes();
    if (one('dialog')) one('dialog button').click();
    if (pop()) panel.choose('bit');
    await leaveEditor();
    for (let i = 0; focusOn('notice:0') && i < 20; i++) { focusOn('notice:0').click(); await frames(); }
    await frames();
    return false;
  }
}
const eachLanguage = async (name, does) => { for (const next of codes) await part(next, name, async () => { await language(next); await does(next); }); };
try {
  await withModes();
  await language('en');                                      // (the two together are announced here)
  const own = await come(['gardener', 'Nova.png'], ['soot', 'Zuzu.png']);
  await eachLanguage('before the Mac was asked', async next => { await beforeAccess(); early.get(next).push(texts.found); });
  await pressed((() => { const button = one('.access-row button'); button.dataset.focus = 'allow'; return 'allow'; })(), says1('access.asked'));
  await eachLanguage('after the Mac was asked', async next => { await visit('Settings, after the Mac was asked', access); early.get(next).push(texts.found); });
  for (const next of codes) {
    if (await part(next, 'the language', () => language(next))) {
      await part(next, 'the long names', async () => {
        for (const id of own) await made.change(id, { name: longest() });
        await until(() => own.every(id => companions[id].design.name === longest()), 'the long names');
      });
      for (const [name, does] of Object.entries(PARTS)) await part(next, name, () => does(own));
    }
    const all = WAYS.map((_, i) => new Map([...early.get(next).flatMap(found => [...found[i]]), ...texts.found[i]])), line = ([text, { where }]) => `${text} [${where}]`;
    const says = (what, lines, fine) => check(what, lines.length ? `${lines.length}\n         ${lines.join('\n         ')}` : fine, !lines.length);
    WAYS.forEach(({ size: [width], bars }, i) => says(`${next}, ${width} px${bars ? ', scroll bars' : ''}`, [...ended.get(next), ...[...all[i]].filter(([, one]) => !isEnglish(one)).map(line)], 'everything fits'));
    if (next !== 'en') says(`${next}: every text is in that language`, [...new Map(all.flatMap(found => [...found].filter(([, one]) => isEnglish(one))))].map(line), 'yes');
  }
  await trouble();
} catch (error) { check('the menu', error?.stack || error, false); }
check('no errors in the page', app.errors.join('; ') || 'none', !app.errors.length);
const known = await saidByFiles(), notHere = new Set(Object.values(NOT_HERE).flat()), missed = texts.missed(known.filter(key => !notHere.has(key) && !HEARD.includes(key)));
check('every text this window can show was looked at', missed.length ? `${missed.length} of ${known.length} weren't: ${missed.join(', ')}` : `${known.length}`, !missed.length && known.length > 400);
const silent = HEARD.filter(key => { const forms = [STRINGS[key]].flatMap(text => (typeof text === 'object' ? Object.values(text) : [text])); return !forms.some(form => [...heard].some(text => text.includes(plain(form).split(/\{\w+\}/).sort((a, b) => b.length - a.length)[0]))); });
check('what is only heard was said', silent.join(', ') || 'yes', !silent.length);
const seen = [...notHere, ...HEARD].filter(key => !known.includes(key) || (notHere.has(key) && !texts.missed([key]).length));
check('and the lists of those that nobody sees are right', seen.join(', ') || 'yes', !seen.length);
return JSON.stringify(results);
