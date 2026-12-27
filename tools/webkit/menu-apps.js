// Runs inside the preview (tools/check-menu.mjs): the page "From an app" in a menu of its own over it, with four hundred apps
// that don't exist (made-up-apps.js). Somebody scrolls, searches, picks one, sees what its icon becomes, changes it, uses it and
// drops one, with the mouse and with the keyboard alone, in windows of every size and from right to left. What the page does
// when an answer is late or never comes is in tools/app-icons-menu.test.mjs.
// Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js'), { isNew, mountSettings } = await import('/preview/menu-here.js'), { createIconsMenu } = await import('/ui/app-icons.js'), { readIcon } = await import('/maker/app-icon/reader.js');
const { createDrawingMenu } = await import('/ui/drawing.js'), { createEditor } = await import('/maker/editor/editor.js'), { checkDesign } = await import('/maker/stage-check.js'), { build } = await import('/maker/plans/free.js');
const { encodePng } = await import('/maker/skin/index.js'), { APPS, hasIcon, iconOf } = await import('/tools/webkit/made-up-apps.js');
const results = [], errors = [];
const check = (what, saw, ok) => results.push({ what, saw: typeof saw === 'string' ? saw : JSON.stringify(saw), ok: Boolean(ok) });
const pause = ms => new Promise(done => setTimeout(done, ms));
async function until(done, what, most = 25000) {              // (a slow computer can take that long)
  for (const end = performance.now() + most; performance.now() < end; await pause(20)) if (done()) { await pause(40); return; }
  throw new Error(`never: ${what}`);
}
async function part(name, run) {
  try { await run(); } catch (error) { check(name, `${error?.message ?? error} | ${String(error?.stack ?? '').slice(0, 300)}`, false); }   // (WebKit's stack doesn't have the message)
}
const { error: loud } = console;
console.error = (...all) => { errors.push(all.map(String).join(' ')); loud(...all); };

// ---------- the menu, and what a person does in it ----------
const { runtime, made, drafts } = window.__companion;
const asked = [], readings = [], how = { list: async () => APPS };   // asked: { id, size } of every icon; how: what the computer answers
const apps = {
  list: () => how.list(),
  async picture(id, size) { asked.push({ id, size }); await pause(5); if (!hasIcon(id)) throw new Error('it has none'); return { width: size, height: size, data: iconOf(id, size) }; },
  named: async file => APPS.find(({ files }) => files.includes(file)) ?? null,
};
const root = document.createElement('div');
root.style.cssText = 'position: fixed; left: 0; top: 0; z-index: 9999';
document.body.append(root);
const size = async (width, height) => { Object.assign(root.style, { width: `${width}px`, height: `${height}px` }); await pause(120); };
await size(1040, 744);
const panel = mountSettings({ root, runtime, made, apps, appIcons: { menu: createIconsMenu, read(...all) { readings.push(all[1].name); return readIcon(...all); } }, dropOn: root,
  drawing: { menu: createDrawingMenu, drafts, open: createEditor, check: checkDesign, build } });
const one = selector => root.querySelector(selector), all = selector => [...root.querySelectorAll(selector)], box = el => el.getBoundingClientRect();
const on = key => all(`[data-focus="${CSS.escape(key)}"]`).find(el => el.getClientRects().length) ?? null;
let main = one('.main');                      // what scrolls. (The new menu has a place of its own for this page.)
const focus = () => (root.contains(document.activeElement) ? document.activeElement.dataset.focus ?? '' : '');
const isSeen = el => { const at = box(el), view = box(main); return at.height > 0 && at.bottom > view.top && at.top < view.bottom; };
const isWhole = el => { const at = box(el), view = box(main); return at.width > 0 && at.top >= view.top && at.bottom <= view.bottom && at.left >= view.left && at.right <= view.right; };
const isOff = el => el.getAttribute('aria-disabled') === 'true';
const press = (el, detail) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
// A click where the button is: it has to be there for a person too.
async function click(key) {
  const el = all(`.companion-maker [data-focus="${CSS.escape(key)}"]`)[0] ?? on(key);     // (an editor stands over the page, which can have a Back of its own)
  if (!el) throw new Error(`nothing called ${key}`);
  el.scrollIntoView({ block: 'nearest' });
  const { left, top, width, height } = box(el), there = document.elementFromPoint(left + width / 2, top + height / 2);
  if (!el.contains(there)) throw new Error(`a click on ${key} at ${[left, top, width, height].map(Math.round)} meets ${there?.outerHTML.slice(0, 80)}`);
  el.focus({ preventScroll: true });
  press(el, 1);
  await pause(40);
}
async function key(name, more = {}) {
  const el = document.activeElement, event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more });
  el.dispatchEvent(event);
  // (Enter on a button clicks it, which a made-up key doesn't do by itself.)
  if (name === 'Enter' && !event.defaultPrevented && el.localName === 'button') press(el, 0);
  await pause(40);
}
const type = async text => { const field = on('apps:find'); field.value = text; field.dispatchEvent(new Event('input', { bubbles: true })); await pause(40); };
const tiles = () => all('.app-list .tile').filter(tile => !tile.hidden), nameOf = tile => tile.querySelector('.tile-name').textContent;
const isDone = tile => !!tile.querySelector('.tile-pic').firstChild, theirIcons = () => until(() => tiles().filter(isSeen).length > 0 && tiles().filter(isSeen).every(isDone), 'the icons that can be seen');
const ways = () => all('.app-one [role="radio"]'), chosen = () => ways().findIndex(way => way.getAttribute('aria-checked') === 'true');
const idOf = name => APPS.find(app => app.name === name).id, keyOf = name => `apps:app:${idOf(name)}`;
const settled = () => pause(450);                              // (what comes right after a click takes none: SETTLES in app-icons.js)
async function toMake(press = click) { panel.openMake(); await pause(60); if (isNew) await press('make:companion'); }      // (there it's one page further)
async function toList(press = click) { await toMake(press); await press('made:app'); main = one(isNew ? '.page > .apps' : '.main'); await until(() => tiles().length === APPS.length, 'the apps'); await settled(); }
const itsCharacters = () => until(() => ways().length && !isOff(on('apps:use')), 'its characters');
const sideways = () => main.scrollWidth - main.clientWidth;
const kept = new Set(Object.keys(runtime.inspect.all)), added = () => Object.keys(runtime.inspect.all).filter(id => !kept.has(id));

// ---------- the list ----------
await part('the list', async () => {
  await toList();
  check('“Make your own” leads to all the apps, with the keyboard in the search field', `${tiles().length}; ${focus()}`, tiles().length === 400 && focus() === 'apps:find');
  await theirIcons();
  const dots = Math.min(256, Math.ceil(36 * devicePixelRatio)), first = asked.length, isSharp = asked.every(({ size }) => size === dots);
  check('only the icons near what can be seen are asked for, as sharp as the screen is', `${first} at ${asked[0].size}`, first < 90 && isSharp);
  const without = tiles().filter(isSeen).find(tile => tile.querySelector('.app-letter'));
  const heights = new Set(tiles().slice(0, 24).map(tile => box(tile).height));
  check('no row is higher for that', [...heights], heights.size === 1);
  check('an app without one says so', without?.textContent, without?.textContent.includes(STRINGS['apps.noIcon']) && isOff(without.querySelector('button')));
  main.scrollTop = main.scrollHeight / 2;
  await pause(60);
  await theirIcons();
  const twice = asked.length - new Set(asked.map(({ id }) => id)).size, field = box(one('.app-find')), view = box(main);
  check('far down in the list the icons are there too, each asked for once', `${asked.length} in all, ${twice} twice`, asked.length < 180 && !twice);
  check('the search field stays above them', [field.top, view.top], Math.abs(field.top - view.top) < 1 && isWhole(on('apps:find')));
});

await part('the search', async () => {
  const before = all('.app-list .tile');
  await type('kettle');
  check('a search leaves those that fit, from the top', `${tiles().length}, the first ${nameOf(tiles()[0])}, scrolled ${main.scrollTop}`, tiles().length === 20 && tiles().every(tile => nameOf(tile).includes('Kettle')) && main.scrollTop === 0);
  check('no tile was made anew for that', before.length, all('.app-list .tile').every((tile, i) => tile === before[i]));
  await theirIcons();
  await type('zzz');
  check('nothing found: it says so', one('.app-list .empty').textContent, one('.app-list .empty').textContent.includes(STRINGS['apps.findNone'].replace('{q}', 'zzz')) && isWhole(one('.app-list .empty')));
  await type('');
});

// ---------- one app ----------
let name = 'Birch Kettle';
await part('one app', async () => {
  await type('birch');
  const tile = on(keyOf(name)), { left, top, width, height } = box(tile), before = added().length, at = [left + width / 2, top + height / 2];
  await click(keyOf(name));
  const under = document.elementFromPoint(...at);
  press(under, 2);
  await itsCharacters();
  check('a click on a tile shows its app, and the second one of a double click presses nothing there', `${one('.app-head h1').textContent}; ${focus()}`, one('.app-head h1').textContent === name && focus() === 'apps:use' && added().length === before);
  check('three companions were made of its icon, the first is chosen', ways().map(way => way.getAttribute('aria-label')), ways().length === 3 && chosen() === 0 && one('.app-line').textContent === STRINGS['apps.whichOne']);
  // Whether it moves: how many different pictures its canvas had within three seconds. (Where the system asks for less motion, the
  // one the pointer is on.)
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, looks = ways().map(() => new Set());
  for (const [i, way] of calm ? [...ways().entries()] : [[null, null]]) {
    way?.dispatchEvent(new PointerEvent('pointerenter'));
    for (let n = 0; n < (calm ? 14 : 30); n++) { ways().forEach((one, k) => { if (!calm || i === k) looks[k].add(one.firstChild.toDataURL()); }); await pause(100); }
    way?.dispatchEvent(new PointerEvent('pointerleave'));
  }
  check('all three move', looks.map(({ size }) => size), looks.every(({ size }) => size >= 2));
  const places = [...ways(), on('apps:use'), on('apps:change'), on('apps:other')];
  check('everything of it can be seen at once', places.map(isWhole), places.every(isWhole) && sideways() <= 0);
  ways()[0].focus();
  await key('ArrowRight');
  check('the arrow keys choose the next one', `${chosen()}; ${focus()}`, chosen() === 1 && focus() === 'apps:way:1');
});

await part('changing it first', async () => {
  const read = readings.length, looks = () => ways().map(way => way.firstChild.toDataURL()).join();
  await click('apps:change');
  await until(() => one('.companion-maker .ed-paper'), 'the editor');
  check('“Change it” opens the editor, with its name', one('.ed-name').value, one('.ed-name').value === name);
  const before = looks();
  await pause(1400);
  check('nothing moves behind it', looks() === before, looks() === before);
  await click('back');
  await until(() => !one('.companion-maker'), 'the way back');
  check('Back leads to the same three, with the same one chosen', `${chosen()}; ${focus()}; read ${readings.length - read} times more`, ways().length === 3 && chosen() === 1 && focus() === 'apps:change' && readings.length === read);
  check('nothing was kept of it', `${drafts.all().length} unfinished, ${added().length} new`, !drafts.all().length && !added().length);
});

await part('another app', async () => {
  await click('apps:other');
  check('“Another app” leads back to the search as it was, with the keyboard on the tile it came from', `${on('apps:find')?.value}; ${tiles().length}; ${focus()}`, on('apps:find')?.value === 'birch' && tiles().length === 20 && focus() === keyOf(name));
  await type('');
  main.scrollTop = 900;
  await pause(60);
  const there = tiles().filter(isWhole).find(tile => !isOff(tile.querySelector('button')) && box(tile).top > box(one('.app-find')).bottom), was = main.scrollTop;
  await settled();
  await click(there.querySelector('button').dataset.focus);
  await until(() => one('.app-head h1')?.textContent === nameOf(there), 'the other one');
  check('it begins at its top', main.scrollTop, main.scrollTop === 0);
  await settled();
  await click('apps:other');
  check('and the list is where it was', `${main.scrollTop}, was ${was}`, Math.abs(main.scrollTop - was) <= 1 && isWhole(there));
});

await part('using it', async () => {
  await type(name);
  await settled();
  await click(keyOf(name));
  await itsCharacters();
  await settled();
  await click('apps:use');
  await until(() => (isNew ? focus().startsWith('onscreen:my-') : focus() === 'hero:onScreen'), 'its page');
  const [id, ...more] = added();
  check('“Use it” brings it on screen and opens its page, with the keyboard on its switch', `${one('.page h1').textContent}; ${runtime.getOptions().companions.includes(id)}`, id && !more.length && one('.page h1').textContent === name && runtime.getOptions().companions.includes(id));
  if (isNew) await click('kind:made');               // (its card is one of the kinds in the list of its looks)
  check('one that was made of an app’s icon can’t be saved as a file', [made.isFromIcon(id), !on('made:save')], made.isFromIcon(id) && !on('made:save') && one('.page').textContent.includes(STRINGS['made.saveIcon']));
  const everything = JSON.stringify({ ...localStorage });
  check('no app’s id and no other app’s name is kept', everything.length, everything.includes(name) && !everything.includes('made-up-') && !APPS.some(app => app.name !== name && everything.includes(app.name)));
});

await part('coloring it first', async () => {
  await toList();
  await type(name);
  await click(keyOf(name));
  await itsCharacters();
  await settled();
  await click('apps:way:1');
  await click('apps:change');
  await until(() => one('.companion-maker .ed-paper'), 'the editor');
  const paper = one('.ed-paper'), { left, top } = box(paper), square = parseFloat(paper.style.getPropertyValue('--sq'));
  const pen = (type, at, button, buttons) => paper.dispatchEvent(new PointerEvent(type, { clientX: left + (at + 0.5) * square, clientY: top + (at + 0.5) * square, pointerId: 1, pointerType: 'mouse', button, buttons, isPrimary: true, bubbles: true, cancelable: true }));
  pen('pointerdown', 0, 0, 1); pen('pointermove', 9, -1, 1); pen('pointerup', 9, 0, 0);       // (from a corner through its middle: whatever color the pen has, some of it is new)
  await until(() => drafts.all().length === 1, 'what was colored is kept');
  const [{ id }] = drafts.all();
  await click('back');
  await until(() => !one('.companion-maker'), 'the way back');
  if (isNew) check('with something colored Back leads to the same three as well, with the same one chosen', `${ways().length}; ${chosen()}; ${focus()}`, ways().length === 3 && chosen() === 1 && focus() === 'apps:change');
  else check('with something colored Back leads to “Make your own”, where it’s listed', focus(), focus() === `continue:${id}` && !one('.app-in'));
  if (isNew) {
    await click('apps:other');
    check('and the search is as it was', on('apps:find')?.value, on('apps:find')?.value === name);
  }
  await drafts.discard(id);
});

// ---------- dropped ----------
await part('a dropped app', async () => {
  const file = name => new File(['x'], `${name}.app`);
  panel.openMake();
  await pause(60);
  panel.takeFiles([file('Copper Lantern')]);
  await itsCharacters();
  check('an app that is dropped alone shows what it becomes', `${one('.app-head h1').textContent}; ${focus()}`, one('.app-head h1').textContent === 'Copper Lantern' && focus() === 'apps:use');
  await settled();
  await click('apps:other');
  check('“Another app” is the list then, with the keyboard on its tile', `${tiles().length}; ${focus()}`, tiles().length === 400 && focus() === keyOf('Copper Lantern') && isWhole(document.activeElement));
  panel.takeFiles([file('Hazel Drum'), new File(['x'], 'notes.txt')]);
  await until(() => all('.answer').length === 2, 'an answer for each file');
  check('beside other files it’s a question', `${all('.answer')[0].textContent}; ${focus()}`, all('.answer')[0].textContent.includes(STRINGS['apps.dropped'].replace('{name}', 'Hazel Drum')) && /^answer:\d+:first$/.test(focus()));
  await click(focus());
  await itsCharacters();
  check('whose first button leads to it', one('.app-head h1').textContent, one('.app-head h1').textContent === 'Hazel Drum');
});

// ---------- without a mouse ----------
await part('with the keyboard alone', async () => {
  await toList(async name => { on(name).focus(); await key('Enter'); });
  const stops = [...one('.app-list').querySelectorAll('button, input')].filter(el => el.tabIndex >= 0 && el.getClientRects().length).map(el => el.dataset.focus);
  // (On the new menu Back is in the page's head.)
  check('the Tab key goes to Back, the search and one tile', stops, stops.join() === [...isNew ? [] : ['apps:back'], 'apps:find', `apps:app:${APPS[0].id}`].join() && (!isNew || !!on('back')));
  await key('ArrowDown');
  const [first] = tiles(), at = () => document.activeElement.closest('.tile');
  check('the arrow down goes from the search to the first', nameOf(at()), at() === first);
  await key('ArrowRight'); await key('ArrowDown');
  const second = tiles()[1];
  check('the arrows go through the rows', nameOf(at()), box(at()).left === box(second).left && box(at()).top > box(second).top && isWhole(at()));
  await key('End');
  await theirIcons();
  check('End goes to the last one, which is seen whole, below the search', nameOf(at()), at() === tiles().at(-1) && isWhole(at()) && box(at()).top >= box(one('.app-find')).bottom - 1);
  await key('Enter');
  await itsCharacters();
  check('Enter picks it', `${one('.app-head h1').textContent}; ${focus()}`, one('.app-head h1').textContent === nameOf(tiles().at(-1) ?? all('.app-list .tile').at(-1)) && focus() === 'apps:use');
  await key('Escape');
  check('Escape goes back to it', nameOf(at() ?? tiles()[0]), at() === tiles().at(-1));
  await key('Escape');
  check('and once more to “Make your own”', focus(), focus() === 'made:app' && !one('.app-list'));
});

// ---------- other windows ----------
const columns = () => new Set(tiles().slice(0, 12).map(tile => Math.round(box(tile).left))).size;
for (const [width, height, least] of [[760, 520, 4], [420, 720, 3]]) await part(`${width} x ${height}`, async () => {
  await size(width, height);
  await toList();
  await theirIcons();
  const band = box(one('.app-find')), card = box(one('.app-list'));
  check(`${width} x ${height}: the list has room, and the search is as wide as its card`, `${columns()} in a row; ${sideways()} px too wide; ${[band.left - card.left, band.right - card.right].map(Math.round)}`, columns() >= least && sideways() <= 0 && Math.abs(band.left - card.left) < 1 && Math.abs(band.right - card.right) < 1);
  await click(keyOf('Birch Candle'));
  await itsCharacters();
  const places = [one('.app-head h1'), ...ways(), on('apps:use'), on('apps:change'), on('apps:other')], tops = new Set(ways().map(way => Math.round(box(way).top)));
  check(`${width} x ${height}: one app is seen whole, its three side by side`, places.map(isWhole), places.every(isWhole) && tops.size === 1 && ways().length === 3 && sideways() <= 0);
});
await part('a window that gets narrower', async () => {
  await size(1040, 744);
  await toList();
  await click(keyOf('Birch Candle'));
  await itsCharacters();
  const before = Math.round(box(ways()[0]).width), after = [];
  for (const [width, height] of [[760, 520], [420, 720]]) { await size(width, height); after.push([Math.round(box(ways()[0]).width), ways().length === 3 && ways().every(isWhole) && box(ways()[2]).right <= box(one('.app-in').closest('.card')).right + 0.5, sideways()]); }      // (WebKit reckons in parts of a pixel, and the third ends right at the edge)
  check('the three stay in their card when the window gets narrower while they are there', `${before}; ${after.join('; ')}`, after.every(([, isIn, tooWide]) => isIn && tooWide <= 0));
});
await part('the list of companions on a phone', async () => {
  for (let n = 0; n < 4 && (!n || (isNew && !on('makeentry'))); n++) { one('.back').click(); await pause(80); }     // (the new menu goes one page back at a time)
  await click('makeentry');
  const first = on(isNew ? 'make:companion' : 'made:app');
  check('from the list of companions “Make your own” is its first page again', [!!first, !!one('.app-in')], first && !one('.app-in'));
});

await part('from right to left', async () => {
  await size(1040, 744);
  root.dir = 'rtl';
  await toList();
  await theirIcons();
  await key('ArrowDown'); await key('ArrowLeft');
  const [first, second] = tiles();
  const wide = [...one('.page').querySelectorAll('*')].filter(el => box(el).left < box(main).left - 1 || box(el).right > box(main).right + 1).map(el => el.className || el.localName);
  check('from right to left the first one is on the right, and the left arrow goes on', `${nameOf(document.activeElement.closest('.tile') ?? first)}; ${sideways()} px too wide: ${wide.slice(0, 4).join(', ') || 'nothing'}; ${main.offsetWidth - main.clientWidth} px of scroll bar`,
    document.activeElement.closest('.tile') === second && box(second).left < box(first).left && !wide.length);
  await key('Enter');
  await itsCharacters();
  ways()[0].focus();
  await key('ArrowLeft');
  check('so it does with the three', chosen(), chosen() === 1 && box(ways()[1]).left < box(ways()[0]).left && [...ways(), on('apps:use'), on('apps:other')].every(isWhole) && sideways() <= 0);
  root.removeAttribute('dir');
});

// ---------- when something doesn't work ----------
await part('what doesn’t work', async () => {
  how.list = async () => { throw new Error('no list today'); };
  await toMake();
  await click('made:app');
  await until(() => on('apps:again'), 'the button for another try');
  check('no list: it says so, and offers another try and a picture instead', one('.app-list .empty').textContent, one('.app-list .empty').textContent.includes(STRINGS['apps.failed']) && isWhole(on('apps:again')) && isWhole(on('apps:picture')));
  const files = new DataTransfer(), field = one('input[data-files="picture"]');
  files.items.add(new File([await encodePng({ width: 64, height: 64, data: iconOf(idOf(name), 64) })], 'icon.png', { type: 'image/png' }));
  field.files = files.files;
  field.dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => one('.companion-maker .ed-way-picture'), 'the editor with the picture');
  await click('start:back');
  await click('back');
  await until(() => !one('.companion-maker'), 'the way back');
  check('the picture opens in the editor, and Back leads here again', focus(), !!on('apps:again') && focus() === 'apps:picture');
  how.list = async () => APPS;
  await settled();
  await click('apps:again');
  await until(() => tiles().length === APPS.length, 'the apps after all');
  check('which works', `${tiles().length}; ${focus()}`, focus() === 'apps:find');
  await theirIcons();
  const none = tiles().filter(isSeen).find(tile => isOff(tile.querySelector('button')));
  await click(none.querySelector('button').dataset.focus);
  check('a click on one without an icon says why nothing comes', one('.app-why').textContent, one('.app-why').textContent === STRINGS['apps.no.icon'].replace('{name}', nameOf(none)) && !!one('.app-list') && isWhole(one('.app-why')));
});

panel.destroy();
root.remove();
for (const id of added()) await made.remove(id);
console.error = loud;
check('no errors in the page', errors.join('; ') || 'none', !errors.length);
return JSON.stringify(results);
