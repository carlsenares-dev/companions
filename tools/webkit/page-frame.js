// page-frame: 118 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): what stands around every page. The three hard cases first: a slider that
// is pulled while something changes, an editor that is opened and left, a list that changes under the pointer. Each window is a preview of
// its own in a frame (menu-window.js); example-page.js stands in the place of a companion's page, so that nothing here depends on what is
// on the real ones. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js'), { COLORS } = await import('/ui/menu/css/look.js');
const { check, menu, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
const words = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
document.querySelector('#settings').scrollIntoView();

// A window with the example on every companion's page.
async function open(size, { example = true } = {}) {
  const me = await openFresh(size), load = path => me.w.eval(`import('${path}')`);
  if (example) (await load('/ui/menu/menu.js')).PAGES.one = (await load('/tools/webkit/example-page.js')).example;
  const more = {
    load, frame: menu(me), head: () => me.one('.page h1')?.textContent, lit: () => me.all('.list .lit').map(node => (node.dataset.item ?? node.querySelector('[data-item]').dataset.item)), told: () => me.one('.told').textContent,
    skin: (id = 'bit') => me.runtime.getCompanion(id).skin, size: () => me.runtime.getOptions().size,
    press: (el, type, more = {}) => el.dispatchEvent(new me.w.PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, ...more })),
    pull(to) { const input = me.on('size'); input.value = String(to); input.dispatchEvent(new me.w.Event('input', { bubbles: true })); },
    undo: (more = {}, el = undefined) => me.key('z', { metaKey: true, ...more }, el), rows: () => me.all('.them [data-item]').map(node => node.dataset.item),
    write(text) { const field = me.on('find'); field.focus(); field.value = text; field.dispatchEvent(new me.w.Event('input', { bubbles: true })); },
  };
  return Object.assign(me, more);
}
const box = node => { const { left, top, width, height } = node.getBoundingClientRect(); return [left, top, width, height].map(Math.round); };

let me = await open();
await part('a slider that is pulled', async () => {
  me.panel.choose('bit'); await pause(40);
  const input = me.on('size');
  me.press(input, 'pointerdown');
  me.pull(3); await pause(30); me.pull(4); await pause(30);
  check('the size follows it, step by step', me.size(), me.size() === 7 && me.on('size') === input);
  me.runtime.setCompanion('bit', { skin: 'gold' }); await pause(40);                // (another window)
  check('something else that changes is drawn meanwhile, and the slider is the same one', me.on('skin:gold').getAttribute('aria-pressed'), me.on('skin:gold').getAttribute('aria-pressed') === 'true' && me.on('size') === input && input.value === '4');
  me.runtime.setOptions({ size: 3 }); await pause(40);
  check('what is set elsewhere doesn’t take it out of the hand', input.value, input.value === '4');
  me.pull(5); await pause(30);
  me.press(input, 'pointerup'); await pause(60);
  check('let go of, it stands where the size is', `${input.value}, ${me.size()}`, input.value === '5' && me.size() === 8);
  await until(() => me.on('size').value === '5', 'the slider');
  input.focus(); me.press(input, 'pointerdown'); me.pull(4); await pause(30);
  me.runtime.setOptions({ size: 8 }); await pause(40);
  const inHand = input.value;
  me.press(input, 'pointerup'); await pause(60);
  check('set elsewhere while it was held, it goes there once it’s let go of', `${inHand}, then ${input.value}`, inHand === '4' && input.value === '5' && me.focus() === 'size');
  me.press(input, 'pointerdown'); input.value = '1';                               // (pulled, and nothing has taken it)
  me.runtime.setCompanion('bit', { skin: 'blue' }); await pause(40);
  const pulled = input.value;
  me.press(input, 'pointerup'); await pause(60);
  check('pulled to where the size didn’t follow, it goes back when it’s let go of', `${pulled}, then ${input.value}`, pulled === '1' && input.value === '5' && me.focus() === 'size');
  me.on('level').focus();
  me.undo(); await until(() => me.told(), 'what was undone');
  check('Undo leaves the size set elsewhere alone', `${me.size()}; ${me.told()}`, me.told() === words('frame.nothingToUndo') && me.size() === 8);
  const start = me.size();
  me.press(input, 'pointerdown');
  me.pull(4); await pause(30); me.pull(3); await pause(30);
  me.press(input, 'pointerup'); await pause(60);
  me.undo(); await until(() => me.size() === start, 'the size before the pull');
  check('one pull is one Undo, whatever it passed', `${me.size()}; ${me.told()}`, me.told() === words('frame.undone', { what: 'Size' }) && me.size() === start);
  me.runtime.setOptions({ size: 5 }); me.runtime.setCompanion('bit', { skin: 'original' });
});

await part('an editor that is opened and left', async () => {
  me.runtime.setOptions({ companions: [...new Set(['clawd', ...Object.keys(me.runtime.inspect.all)])].slice(0, 26) });     // (more than fit)
  me.panel.choose('clawd'); await pause(60);
  me.one('.body').scrollTop = 40; me.one('.them').scrollTop = 30; await pause(30);
  const page = me.one('.page'), list = me.one('.list'), before = [me.one('.body').scrollTop, me.one('.them').scrollTop], place = me.one('.them');
  check('there is something to scroll', before, before[0] === 40 && before[1] === 30);
  me.panel.openMake({ draw: true }); await pause(80);
  const editor = me.editor();
  check('it takes the whole menu, and the side bar and the page aren’t seen', box(editor), String(box(editor)) === String(box(me.frame)) && !me.seen(list) && !me.seen(me.one('.page')) && !me.seen(me.one('.little')));
  const beforeLook = { color: me.frame.dataset.color, theme: me.frame.dataset.theme };
  const change = async ({ color, theme }) => {
    me.runtime.setPreference('panel.color', color); me.runtime.setPreference('panel.theme', theme); me.panel.refresh(); await pause(60);
    return me.w.getComputedStyle(me.one('.companion-editor')).getPropertyValue('--set').trim();
  };
  const mint = await change({ color: 'mint', theme: 'dark' }), sky = await change({ color: 'sky', theme: 'light' });
  await change(beforeLook);
  check('it wears the menu’s color in the same light', { mint, sky }, mint === COLORS.mint.dark.set && sky === COLORS.sky.light.set && editor.dataset.color === me.frame.dataset.color && editor.dataset.theme === me.frame.dataset.theme);
  check('and the keyboard is in it', me.focus(), editor.contains(me.d.activeElement));
  const seen = new me.w.MutationObserver(() => {});
  seen.observe(editor, { childList: true, subtree: true, attributes: true });
  me.runtime.setOptions({ size: 6 }); me.panel.refresh(); await pause(60); me.runtime.setOptions({ size: 5 }); await pause(60);
  const drawn = seen.takeRecords().map(({ type, attributeName }) => `${type} ${attributeName ?? ''}`);
  seen.disconnect();
  check('what changes elsewhere never touches it', drawn, !drawn.length && me.editor() === editor);
  me.runtime.setCompanion('clawd', { skin: 'gold' });
  const key = me.undo();
  await pause(40);
  check('Undo is the editor’s own while it’s open', String(key.defaultPrevented), me.skin('clawd') === 'gold');
  await me.click(me.one('.ed-back')); await until(() => !me.editor(), 'the editor is gone');
  check('left, the page with the ways to a new one is there, and the side bar at the height it had', [me.title(), me.one('.them').scrollTop], me.title() === STRINGS['make.new'] && me.one('.them') === place && place.scrollTop === before[1] && me.seen(list) && !me.frame.hasAttribute('data-editing'));
  check('nothing of it is left over it', me.one('.editing').childElementCount, me.one('.editing').hidden && me.one('.editing').childElementCount === 0 && page.isConnected === (me.one('.page') === page));
  check('and the keyboard’s focus is in the menu', me.focus(), me.frame.contains(me.d.activeElement) && me.seen(me.d.activeElement));
  me.runtime.setCompanion('clawd', { skin: 'original' });
  me.runtime.setOptions({ companions: ['bit'] });
});

await part('a list that changes under the pointer', async () => {
  me.runtime.setOptions({ companions: ['bit', 'clawd', 'tux'] });
  me.panel.choose('bit'); await pause(60);
  const row = me.on('roster:tux'), at = box(row);
  me.press(row, 'pointerdown');
  me.runtime.setOptions({ companions: ['cat', 'clawd', 'tux'] }); await pause(80);
  check('while the mouse is down nothing moves', me.rows(), me.rows().join() === 'bit,clawd,tux' && me.on('roster:tux') === row && String(box(row)) === String(at));
  me.press(row, 'pointerup'); row.click(); await pause(80);
  check('the click gets to the one it was meant for, and the list is right again', `${me.head()}; ${me.rows()}`, me.head() === 'Tux' && me.rows().includes('cat') && !me.rows().includes('bit'));
  me.on('roster:clawd').focus();
  const kept = me.on('roster:clawd');
  me.runtime.setOptions({ companions: ['ghost', 'tux', 'clawd'] }); await pause(60);
  check('one that has the keyboard’s focus is never taken out of the document', me.focus(), me.d.activeElement === kept && kept.isConnected);
  me.panel.choose('tux'); await pause(40);
  await me.click('onscreen:tux'); await pause(60);
  check('one that is switched off stays in its place', me.rows(), me.rows().includes('tux') && me.on('onscreen:tux').getAttribute('aria-checked') === 'false' && me.focus() === 'onscreen:tux');
  me.panel.choose('clawd'); await pause(60);
  check('until another page is open', me.rows(), !me.rows().includes('tux'));
  const others = () => me.all('[data-focus^="put:"]').map(node => node.dataset.focus);
  const order = others();
  await me.click(order.at(-1)); await pause(60);
  check('on a page too: whoever is switched on there doesn’t jump to the top', others(), others().join() === order.join());
  // Where the browser opens a menu of its own, nobody hears of the button of the mouse coming up again.
  me.panel.choose('clawd'); await pause(60);
  me.press(me.on('roster:clawd'), 'pointerdown', { button: 2 });
  me.runtime.setOptions({ companions: ['bit', 'duo', 'clawd'] }); await pause(80);
  const other = me.rows();
  me.press(me.on('roster:clawd'), 'pointerdown'); me.press(me.on('roster:clawd'), 'contextmenu');
  me.runtime.setOptions({ companions: ['bit', 'duo', 'clawd', 'ferris'] }); await pause(80);
  check('a click for the browser’s own menu holds nothing up', `${other}; ${me.rows()}`, other.includes('duo') && me.rows().includes('ferris'));
  me.press(me.on('roster:clawd'), 'pointerup');
  // The page changes while something on it is held down (the host shows another companion's).
  const gold = me.on('skin:gold');
  me.press(gold, 'pointerdown'); me.panel.choose('bit'); await pause(40);
  check('what is held down on one page is let go of on no other one’s', me.head(), me.head() === 'Bit' && !!me.on('skin:gold') && me.on('skin:gold') !== gold && !gold.isConnected);
  me.press(me.on('skin:gold'), 'pointerup');
  me.runtime.setOptions({ companions: ['bit'] }); await pause(40);
});

await part('writing in a field', async () => {
  me.panel.choose('bit'); await pause(40);
  me.write('cla'); await pause(40);
  const field = me.on('find');
  field.setSelectionRange(1, 1);
  me.runtime.setOptions({ size: 6 }); await pause(40);
  check('a drawing leaves the field, what is in it and the caret', [field.value, field.selectionStart], me.on('find') === field && me.d.activeElement === field && field.value === 'cla' && field.selectionStart === 1);
  me.runtime.setCompanion('bit', { skin: 'original' });
  await me.click('skin:blue');
  field.focus();
  const key = me.undo({}, field);
  await pause(40);
  check('⌘Z in it is the field’s own', `${key.defaultPrevented}, ${me.skin()}`, !key.defaultPrevented && me.skin() === 'blue');
  const wrong = [];
  for (const type of ['search', 'email', 'number', 'password']) { field.type = type; field.focus(); if (me.undo({}, field).defaultPrevented) wrong.push(type); await pause(30); }
  check('whatever kind of field it is', wrong, !wrong.length && me.skin() === 'blue');
  field.type = 'text';
  // (The browser tells of the field that is left before the next one has the focus.)
  const size = me.on('size').value;
  field.dispatchEvent(new me.w.FocusEvent('focusout', { bubbles: true }));
  me.runtime.setOptions({ size: 8 });
  for (let i = 0; i < 5; i++) await null;
  const meanwhile = me.on('size').value;
  await pause(60);
  check('while the focus is on its way to the next one nothing is drawn, and right after that it is', [size, meanwhile, me.on('size').value], meanwhile === size && me.on('size').value === '5');
  me.runtime.setOptions({ size: 5 });
});

await part('Undo and Redo', async () => {
  me.panel.choose('bit'); me.runtime.setCompanion('bit', { skin: 'original' }); await pause(60);
  await me.click('skin:gold'); await me.click('skin:blue');
  me.undo(); await until(() => me.skin() === 'gold', 'gold again');
  me.undo({ shiftKey: true }); await until(() => me.skin() === 'blue', 'blue again');
  check('⌘Z and ⇧⌘Z go back and forth, and it is said what', me.told(), me.told() === words('frame.redone', { what: words('frame.of', { name: 'Bit', what: 'Blue' }) }));
  me.key('z', { ctrlKey: true }); await until(() => me.skin() === 'gold', 'gold with Ctrl');
  me.key('y', { ctrlKey: true }); await until(() => me.skin() === 'blue', 'blue with Ctrl+Y');
  check('so do Ctrl+Z and Ctrl+Y', me.skin(), me.skin() === 'blue');
  await me.click('onscreen:bit'); await until(() => !me.runtime.getOptions().companions.length, 'nobody');
  me.undo(); await until(() => me.runtime.getOptions().companions.includes('bit'), 'Bit is back');
  check('who is on the screen goes back, too', me.told(), me.told().includes(STRINGS.notOnScreen));
});

await part('small menus', async () => {
  await me.click('level');
  const list = () => me.one('.pop'), names = () => me.all('.pop button').map(node => node.textContent);
  check('a value opens its menu, and the keyboard is on what is set', `${names()}; ${me.d.activeElement.textContent}`, names().length === 3 && me.d.activeElement.getAttribute('aria-checked') === 'true');
  const [x, y, w, h] = box(list()), [, , width, height] = box(me.frame);
  check('it lies inside the window, by its button', [x, y, w, h], x >= 0 && y >= 0 && x + w <= width && y + h <= height && Math.abs(x + w - (box(me.on('level'))[0] + box(me.on('level'))[2])) < 2);
  me.key('ArrowDown'); const down = me.d.activeElement.textContent; me.key('End'); const end = me.d.activeElement.textContent; me.key('ArrowDown');
  check('the arrow keys go through it, and from the last to the first', [down, end, me.d.activeElement.textContent], down.startsWith('Calm') && end.startsWith('Still') && me.d.activeElement.textContent.startsWith('Normal'));
  me.key('Escape'); await pause(40);
  check('Escape closes it, and the focus is on its button', me.focus(), !list() && me.focus() === 'level');
  await me.click('level');
  me.press(me.one('.body'), 'pointerdown'); me.press(me.one('.body'), 'pointerup'); await pause(40);
  check('a click beside it closes it', String(!!list()), !list());
  // A scroll that is told only once the menu is open, as on a busy computer, then a real one.
  const pane = me.one('.page > .body');
  await me.click('level');
  pane.dispatchEvent(new me.w.Event('scroll')); await pause(40);
  const stays = !!list();
  pane.style.paddingBottom = '2000px'; pane.scrollTop = 60;
  const from = performance.now();
  await until(() => !list(), 'it goes', 3000).catch(() => {});  // (a browser tells of a scroll with its next picture, which a busy computer takes a while for)
  check('it stays when a scroll from before is told late, and goes when its button moves away', [stays, !!list(), pane.scrollTop, `${Math.round(performance.now() - from)} ms`], stays && !list() && pane.scrollTop === 60);
  pane.scrollTop = 0; pane.style.paddingBottom = ''; await pause(60);
  await me.click('level');
  me.all('.pop button').at(-1).click(); await pause(60);
  check('a choice is taken and closes it', me.runtime.getCompanion('bit').activity, me.runtime.getCompanion('bit').activity === 'still' && !list() && me.on('level').textContent === 'Still');
});

await part('what is locked says why', async () => {
  await me.click('parties'); await pause(40);
  check('a click on a locked switch says why', me.told(), me.told() === 'It keeps still' && me.on('parties').getAttribute('aria-disabled') === 'true');
  check('who keeps still has a sign for it, in the side bar and on the page', me.all('.sign-still').length, me.all('.pick .sign-still').length === 1 && me.all('.head .sign-still').length === 1 && me.one('.sign-still').getAttribute('aria-label') === STRINGS.stillMark);
  me.undo(); await until(() => !me.one('.sign-still'), 'it is awake again');
});

await part('trying on, and the big picture', async () => {
  const lies = () => String(box(me.one('.little'))) === String(box(me.one('.little-place'))), shown = async () => { await pause(400); return me.one('.little canvas') ?? me.one('.little'); };
  me.panel.choose('bit'); await pause(60);
  check('the big picture lies exactly over its place', box(me.one('.little')), lies() && !!(await shown()));
  const saved = me.skin();
  me.on('skin:gold').dispatchEvent(new me.w.PointerEvent('pointerenter')); await pause(260);
  check('trying on saves nothing', me.skin(), me.skin() === saved);
  me.on('skin:gold').dispatchEvent(new me.w.PointerEvent('pointerleave')); await pause(260);
  const big = me.one('.little');
  await me.click('everyone'); await pause(60);
  check('it is the same one on the next page', box(big), me.one('.little') === big && lies());
  me.frame.dir = 'rtl'; await pause(60);
  check('from right to left it lies there too, without anything being drawn anew', [box(me.one('.little')), box(me.one('.little-place'))], lies());
  me.frame.dir = ''; await pause(60);
  check('and back', [box(me.one('.little')), box(me.one('.little-place'))], lies());
  await me.click('appentry'); await pause(60);
  check('and away where a page has none', big.className, !me.seen(big) || big.classList.contains('away'));
});

await part('the side bar', async () => {
  me.runtime.setOptions({ companions: ['bit', 'clawd'] }); await pause(40);
  await me.click('everyone');
  check('it opens on Everyone, which alone is lit', me.lit(), me.lit().join() === 'everyone' && me.head() === STRINGS.everyone);
  const went = [];
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'End', 'Home', 'ArrowUp']) { me.key(key); await pause(50); went.push(`${me.lit()}`); }
  check('the arrow keys, Home and End go along it, and the page goes with them', went, went.join() === 'add,bit,clawd,settings,everyone,everyone' && me.focus() === 'everyone');
  check('it is one stop for the Tab key', me.all('.list [data-item][tabindex="0"]').map(node => node.dataset.item), me.all('.list [data-item][tabindex="0"]').length === 1);
  check('every button in it has a name', me.all('.list button').length, me.all('.list button').every(node => (node.getAttribute('aria-label') ?? node.textContent).trim()));
  me.panel.choose('tux'); await pause(60);
  check('one that is only looked at has a place of its own there', me.lit(), me.lit().join() === 'tux' && !me.rows().includes('tux') && me.one('div.looked').textContent.includes('Tux'));
  me.runtime.setOptions({ companions: [] }); await me.click('everyone'); await pause(60);
  check('with nobody on the screen it says so, and the page is there', me.one('.them').textContent, me.one('.them').textContent === STRINGS['frame.nobody'] && me.head() === STRINGS.everyone && !!me.one('.stage'));
  me.runtime.setOptions({ companions: ['bit'] }); await pause(40);
});

await part('the pictures beside the names', async () => {
  const { all } = me.runtime.inspect, high = id => all[id].design.body.art?.length ?? 0, drawn = Object.keys(all).filter(high).sort((a, b) => high(a) - high(b)), them = ['clawd', 'bit', drawn[0], drawn.at(-1), drawn.at(-2)].filter((id, i, list) => list.indexOf(id) === i);
  me.runtime.setOptions({ companions: them }); await me.click('everyone'); await pause(80);
  // How far the middle of what is drawn is from the middle of the name, in points; null until it's drawn.
  const off = id => {
    const row = me.on(`roster:${id}`), canvas = row.querySelector('canvas'), { width, height } = canvas, { data } = canvas.getContext('2d').getImageData(0, 0, width, height), at = canvas.getBoundingClientRect(), name = row.querySelector('.name').getBoundingClientRect();
    const rows = Array.from({ length: height }, (_, y) => y).filter(y => { for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3]) return true; return false; });
    return rows.length ? at.top + (rows[0] + rows.at(-1) + 1) / 2 * at.height / height - (name.top + name.height / 2) : null;
  };
  for (const [says, density] of [['', 'comfortable'], [', in a compact list, too', 'compact']]) {
    me.runtime.setPreference('panel.density', density); me.panel.refresh(); await pause(80);
    for (const id of them) me.on(`roster:${id}`).scrollIntoView({ block: 'nearest' });
    await until(() => them.every(id => off(id) !== null), 'the pictures are drawn');
    const far = them.map(id => `${id} ${off(id).toFixed(1)}`), place = me.one('.them');
    check(`stand in the middle, low and tall ones${says}, and the list has nothing to scroll for it`, [far, place.scrollHeight - place.clientHeight], them.length > 3 && them.every(id => Math.abs(off(id)) <= 2) && place.scrollHeight <= place.clientHeight);
  }
  const [above, below] = me.all('.them .row'), at = below.getBoundingClientRect(), hit = me.d.elementFromPoint(at.left + 24, at.top - 3);
  check('what reaches over its row doesn’t take the clicks of the one above', hit?.className, hit?.closest('.row') === above && below.querySelector('canvas').getBoundingClientRect().top < at.top - 3);
  me.runtime.setPreference('panel.density', 'comfortable'); me.panel.refresh();
  // The row that is lit is filled with a color, which can be that of the companion in it.
  for (const [says, ids] of [['', them], [', in a long list, too', Object.keys(all).slice(0, 12)]]) {
    me.runtime.setOptions({ companions: ids }); await me.click(`roster:${ids[0]}`); await pause(80);
    const row = me.on(`roster:${ids[0]}`), its = me.w.getComputedStyle(row, '::before'), at = row.getBoundingClientRect(), pic = row.querySelector('canvas').getBoundingClientRect(), name = row.querySelector('.name').getBoundingClientRect();
    const field = { from: at.left + parseFloat(its.left), wide: parseFloat(its.width), high: parseFloat(its.height) }, apart = field.from + field.wide / 2 - (pic.left + pic.width / 2);
    check(`in the lit row one stands on the ground the others have${says}`, [its.backgroundColor, apart, field, at.height], its.backgroundColor === me.w.getComputedStyle(me.one('.list')).backgroundColor && Math.abs(apart) <= 1 && field.from + field.wide <= name.left && field.high >= 24 && field.high < at.height);
  }
  me.runtime.setOptions({ companions: ['bit'] }); await me.click('everyone'); await pause(40);
});

await part('hiding everyone', async () => {
  const stage = me.d.querySelector('#stage');
  await me.click('hide'); await until(() => me.one('.list h2').textContent === STRINGS.motionHidden, 'they are hidden');
  check('everyone goes, and the menu says so', me.on('hide').textContent, stage.hidden && me.on('hide').textContent === STRINGS['frame.show'] && !!me.on('show') && me.all('.row').every(node => node.classList.contains('off')));
  await me.click('show'); await until(() => !me.on('show'), 'they are back');
  check('and comes back from the page, too', me.one('.list h2').textContent, me.one('.list h2').textContent === STRINGS.onScreen && !stage.hidden);
  me.undo(); await until(() => me.on('show'), 'hidden once more');
  me.undo(); await until(() => !me.on('show'), 'and back');
});

await part('one that stopped', async () => {
  me.panel.choose('bit'); me.runtime.setOptions({ companions: ['bit'] }); await pause(40);
  me.panel.stopped('bit'); await pause(60);
  const sign = me.one('.pick .sign-stopped');
  check('it has a sign in the side bar', sign?.title, sign?.title === STRINGS.stoppedNow);
  (await me.load('/ui/menu/menu.js')).PAGES.one = (await me.load('/ui/menu/pages/one.js')).one;
  me.panel.refresh(); await pause(60);
  check('and its page says so under its picture, with the way back', me.one('.notes')?.textContent, me.one('.notes')?.textContent.includes(STRINGS.stopped) && me.on('tryAgain')?.textContent === STRINGS.tryAgain);
  await me.click('tryAgain'); await pause(60);
  check('which it goes', String(!!me.one('.notes')), !me.one('.notes'));
});

await part('files held over the menu', async () => {
  const files = new me.w.DataTransfer(), target = me.d.documentElement;
  files.items.add(new me.w.File(['hello'], 'hello.txt', { type: 'text/plain' }));
  const drag = type => target.dispatchEvent(new me.w.DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: files, clientX: 300, clientY: 300 }));
  drag('dragenter'); drag('dragover'); await pause(60);
  check('they can be dropped anywhere, and what is asked for is said', me.one('.drop-here')?.textContent, !!me.one('.drop-here') && me.one('.drop-here').textContent.includes(STRINGS['made.dropNow']) && String(box(me.one('.over'))) === String(box(me.frame)));
  drag('dragleave'); await until(() => !me.one('.drop-here'), 'the words are gone');
  check('taken away again, nothing is left of it', me.head(), !me.one('.drop-here') && me.head() === 'Bit');
  drag('dragenter'); drag('drop'); await until(() => me.head() === STRINGS['made.entry'], 'Make your own');
  check('what is dropped comes to Make your own', me.head(), me.lit().join() === 'make' && !me.one('.drop-here'));
  me.panel.openMake({ draw: true }); await until(() => me.on('start:empty'), 'the editor’s first question');
  drag('dragenter'); drag('dragover'); await pause(60);
  check('over the editor’s first question it is a picture to begin with', me.one('.drop-here')?.textContent, me.one('.drop-here')?.textContent.includes(STRINGS['editor.picture.kinds']));
  drag('dragleave'); await pause(40);
  await me.click(me.one('.ed-back')); await me.gone();
});

await part('lost pictures', async () => {
  await me.click('everyone');
  const picture = me.on('roster:bit').querySelector('canvas'), isEmpty = () => !picture.getContext('2d').getImageData(0, 0, picture.width, picture.height).data.some(Boolean);
  await until(() => !isEmpty(), 'its picture');
  const engine = await me.load('/engine/lost.js'), ctx = picture.getContext('2d');
  ctx.save(); ctx.resetTransform(); ctx.clearRect(0, 0, picture.width, picture.height); ctx.restore();
  const was = isEmpty();
  engine.look(true);
  await until(() => !isEmpty(), 'its picture again', 8000).catch(() => {});
  check('are drawn again, in the same places', `${was}, ${isEmpty()}`, was && !isEmpty() && me.on('roster:bit').querySelector('canvas') === picture);
});

await part('the lock, and where the host goes', async () => {
  me.panel.choose('bit'); await pause(40);
  me.on('roster:bit').focus();
  me.panel.lock(true); await pause(30);
  const locked = me.frame.inert, skin = me.skin();
  me.undo(); await pause(40);
  check('while it’s locked nothing can be changed', String(locked), locked && me.skin() === skin);
  me.panel.lock(false); await pause(30);
  check('and then the focus is where it was', me.focus(), !me.frame.inert && me.focus() === 'roster:bit');
  check('a companion it doesn’t know is said to be unknown', String(me.panel.choose('nobody-here')), me.panel.choose('nobody-here') === false && me.head() === 'Bit');
  me.panel.openApp(); await pause(40);
  check('it can open Settings', me.head(), me.head() === STRINGS['frame.settings']);
  const used = () => JSON.parse(me.runtime.getPreference('panel.used', '[]')), before = used();
  const id = me.runtime.getCompanions().find(one => !before.includes(one)), checked = () => me.on(`onscreen:${id}`)?.getAttribute('aria-checked');
  me.panel.hide();
  const hidden = !me.seen(me.one('.list'));
  me.runtime.setOptions({ companions: ['bit', id] }); await pause(40);
  const on = checked();
  me.runtime.setOptions({ companions: ['bit'] }); await pause(40);
  const off = checked(), remembered = used().includes(id);
  check('the hidden list follows who comes and goes and remembers who was there', [on, off, remembered], on === 'true' && off === 'false' && remembered);
  me.panel.show(); await pause(40);
  check('and hide the menu and show it again', String(hidden), hidden && me.seen(me.one('.list')));
});

await part('a page that fails', async () => {
  const { PAGES } = await me.load('/ui/menu/menu.js'), right = PAGES.one, { console: its } = me.w, { error } = its, told = [];
  its.error = (...all) => told.push(all.map(String).join(' '));
  try {
    me.runtime.setOptions({ companions: ['bit', 'clawd'] });
    PAGES.one = () => { throw new Error('made up'); };
    me.panel.choose('bit'); await pause(60);
    check('says so in its place, with another try, and the console says why', `${me.head()} ${told[0]}`, me.head() === STRINGS['made.no.failed'] && me.lit().join() === 'bit' && !!me.on('tryAgain') && !!told[0]?.includes('made up'));
    await me.click('onscreen:clawd'); await pause(40);
    const off = me.on('onscreen:clawd').getAttribute('aria-checked');
    await me.click('everyone');
    check('the side bar, its switches and the other pages go on', `${off}, ${me.head()}`, off === 'false' && me.head() === STRINGS.everyone && me.lit().join() === 'everyone' && !!me.one('.stage'));
    me.panel.choose('bit'); await pause(40);
    PAGES.one = right;
    me.runtime.setOptions({ size: 6 }); await pause(60);
    check('and with the next news it is there again', me.head(), me.head() === 'Bit' && !me.on('tryAgain'));
    // (A host whose companions live elsewhere can list one before its design is here.)
    const { getOptions } = me.runtime;
    let does = null;
    PAGES.one = (place, its) => { does = its; return right(place, its); };
    me.runtime.getOptions = () => ({ ...getOptions(), companions: ['bit', 'my-000000000009'] });
    me.panel.refresh(); await pause(60);
    const listed = does.onScreen();
    me.runtime.getOptions = getOptions;
    check('one that is listed before its design is here is no companion yet', listed, listed.join() === 'bit' && me.head() === 'Bit');
  } finally { its.error = error; PAGES.one = right; me.runtime.setOptions({ size: 5, companions: ['bit'] }); }
});
me.close();

// Its page with its card, where today's menu has Delete, too.
async function withCards(me) {
  const { PAGES } = await me.load('/ui/menu/menu.js'), { page } = await me.load('/ui/menu/page.js'), { part } = await me.load('/ui/menu/tree.js'), was = PAGES.one;
  PAGES.one = (place, does) => {
    const its = does.runtime.inspect.all[place.id], { mine, maker } = does.around;
    return mine.isMade(place.id) ? page(place, does, { title: its.design.name, picture: { scene: 'close', cast: [place.id] } }, part({ key: 'card', me: its, facts: [], build: () => mine.card(its, maker) })) : was(place, does);
  };
}
await part('one of one’s own that is deleted', async () => {
  for (const [width, height] of [[1040, 752], [360, 640]]) {
    me = await open([width, height]);
    await withCards(me);
    const isNarrow = width < 700, before = Object.keys(me.runtime.inspect.all), { setTimeout: later } = me.w;
    me.panel.openMake({ draw: true }); await pause(80);
    await me.click('start:empty'); await me.click('kind:noLegs'); await me.body(); await me.canUse(); await me.click('use'); await me.gone();
    const id = Object.keys(me.runtime.inspect.all).find(id => !before.includes(id));
    // (An Undo stays for ten seconds. Here they pass sooner.)
    me.w.setTimeout = (does, ms, ...all) => later.call(me.w, does, ms === 10000 ? 700 : ms, ...all);
    me.runtime.setOptions({ companions: ['bit', id, 'clawd'] });
    me.panel.choose(id); await pause(60);
    const at = me.all('.them .row').findIndex(row => row.contains(me.on(`roster:${id}`)));
    // (In the wide window with the mouse, in the narrow one with the keyboard.)
    if (isNarrow) { me.on('made:delete').focus(); me.on('made:delete').click(); } else await me.click('made:delete');
    await until(() => me.on(`undo:${id}`), 'its Undo'); await pause(60);
    check(`at ${width}: its Undo is seen, ${isNarrow ? 'in the side bar' : 'in its place'}`, `${me.frame.dataset.pane}, ${me.all('.them .row').findIndex(row => row.classList.contains('gone'))}`,
      me.seen(me.on(`undo:${id}`)) && me.all('.them .row').findIndex(row => row.classList.contains('gone')) === at && (isNarrow ? me.frame.dataset.pane === 'list' : me.head() === STRINGS.everyone));
    // (It stays while the keyboard is on it.)
    if (isNarrow) { check(`at ${width}: deleted with the keyboard, that is on its Undo`, me.focus(), me.focus() === `undo:${id}`); await pause(800); me.on('everyone').focus(); }
    await until(() => !me.on(`undo:${id}`), 'the end of its Undo');
    await me.click('onscreen:clawd'); await pause(40);
    check(`at ${width}: once that is over, nothing is left of it, and the menu goes on`, `${me.rows()}; ${me.on('onscreen:clawd')?.getAttribute('aria-checked')}`, me.rows().join() === 'bit,clawd' && !me.one('.row.gone') && me.on('onscreen:clawd').getAttribute('aria-checked') === 'false');
    me.undo(); await until(() => me.on('onscreen:clawd').getAttribute('aria-checked') === 'true', 'Clawd is back');
    // Deleted somewhere else, while its page is open here.
    await me.runtime.addDesign({ ...me.runtime.inspect.all.bit.design, id: 'my-000000000009', name: 'Moss' });
    me.runtime.setOptions({ companions: ['bit', 'my-000000000009', 'clawd'] });
    me.panel.choose('my-000000000009'); await pause(60);
    const was = me.head();
    me.runtime.removeDesign('my-000000000009'); await pause(80);
    check(`at ${width}: one that goes elsewhere takes its page and its row with it`, `${was}, then ${me.head()}, ${me.rows()}`, was === 'Moss' && me.rows().join() === 'bit,clawd' && (isNarrow ? me.frame.dataset.pane === 'list' : me.head() === STRINGS.everyone) && me.frame.contains(me.d.activeElement));
    me.panel.choose('bit'); await pause(60);
    const others = () => me.all('[data-focus^="put:"]').map(node => node.dataset.focus.slice(4)), listed = others(), other = listed.findLast(id => id !== 'bit' && id !== 'clawd');
    me.runtime.removeDesign(other); await pause(60);
    check(`at ${width}: a page that had it in a list goes on without it`, `${other}; ${me.head()}, ${others()}`, me.head() === 'Bit' && others().join() === listed.filter(id => id !== other).join());
    me.close();
  }
});

await part('the page with the apps', async () => {
  me = await open([1040, 752], { example: false });
  const { mountSettings, PAGES } = await me.load('/ui/menu/menu.js'), { page } = await me.load('/ui/menu/page.js'), { btn, more } = await me.load('/ui/menu/parts.js');
  const [{ createIconsMenu }, { readIcon }, { createDrawingMenu }, { createEditor }, { checkDesign }, { build }, { APPS, hasIcon, iconOf }] = await Promise.all(['/ui/app-icons.js', '/maker/app-icon/reader.js', '/ui/drawing.js', '/maker/editor/editor.js', '/maker/stage-check.js', '/maker/plans/free.js', '/tools/webkit/made-up-apps.js'].map(me.load));
  PAGES.make = (place, does) => (place.step?.name === 'apps' ? page(place, does, { title: 'From an app', body: does.appsPlace }) : page(place, does, { title: place.step ? 'A step' : 'Make' },
    btn('From an app', () => does.openApps(), { focus: 'made:app' }), more(does, { focus: 'dots', label: 'More', items: [['A step', () => does.into('make', { step: { name: 'copy' } })]] })));
  me.panel.destroy(); await pause(40);
  const root = me.d.querySelector('#settings'), { runtime, made, drafts } = me, apps = { list: async () => APPS, named: async file => APPS.find(({ files }) => files.includes(file)) ?? null,
    async picture(id, size) { if (!hasIcon(id)) throw new Error('it has none'); return { width: size, height: size, data: iconOf(id, size) }; } };
  const panel = mountSettings({ root, runtime, made, apps, appIcons: { menu: createIconsMenu, read: readIcon }, drawing: { menu: createDrawingMenu, drafts, open: createEditor, check: checkDesign, build } });
  const failed = [], { error } = me.w.console;
  me.w.console.error = (...all) => { failed.push(all.map(String).join(' ')); error.apply(me.w.console, all); };
  const its = root.querySelector('.companions-menu'), one = selector => its.querySelector(selector), on = key => one(`[data-focus="${CSS.escape(key)}"]`), press = async key => { on(key).focus(); on(key).click(); await pause(60); };
  const title = () => one('.page h1').textContent, focus = () => me.d.activeElement.dataset?.focus ?? '', body = () => one('.page > .body'), picked = name => until(() => one('.app-head h1')?.textContent === name && one('.app-way canvas'), `what ${name} becomes`);
  await press('makeentry'); await press('dots');
  one('.pop button').click(); await pause(60);
  const step = title();
  await press('back');
  check('from a page that three dots led to, Back leads to them', `${step}, then ${title()} at ${focus()}`, step === 'A step' && title() === 'Make' && focus() === 'dots');
  await press('made:app'); await until(() => one('.app-list .tile'), 'the apps');
  check('its button leads there, and the keyboard is in the search', `${title()}, ${focus()}`, title() === 'From an app' && focus() === 'apps:find');
  const find = on('apps:find');
  runtime.setCompanion('bit', { skin: 'gold' });
  find.value = 'mail'; find.dispatchEvent(new me.w.Event('input', { bubbles: true })); find.setSelectionRange(2, 2);
  runtime.setOptions({ size: 6 }); await pause(60);
  check('news leaves what is typed there, and the caret', [find.value, find.selectionStart], on('apps:find') === find && me.d.activeElement === find && find.value === 'mail' && find.selectionStart === 2);
  check('⌘Z there is the field’s own', find.type, !me.undo({}, find).defaultPrevented);
  find.value = ''; find.dispatchEvent(new me.w.Event('input', { bubbles: true })); await pause(80);
  body().scrollTop = 900; await pause(80);
  const top = body().scrollTop, view = body().getBoundingClientRect(), tile = [...its.querySelectorAll('.app-list .tile-pick')].find(node => { const at = node.getBoundingClientRect(); return at.top > view.top + 40 && at.bottom < view.bottom && hasIcon(node.dataset.focus); });
  // (One without an icon leads nowhere, and which one stands there depends on how high a row is.)
  tile.click(); await until(() => on('apps:other'), `the page of ${tile.title}`); await pause(500);
  on('apps:other').click(); await pause(80);
  check('back from an app the list is where it was', [top, body().scrollTop], top > 0 && Math.abs(body().scrollTop - top) < 2);
  await press('back');
  check('and Back leads to its button', `${title()}, ${focus()}`, title() === 'Make' && focus() === 'made:app');
  const drop = name => panel.takeFiles([new me.w.File(['x'], `${name}.app`)]), width = () => Math.round(one('.app-way').getBoundingClientRect().width);
  await press('everyone'); drop('Copper Lantern'); await picked('Copper Lantern');
  check('one that is dropped is there at once, as large as there is room', `${title()}, ${width()} px`, title() === 'From an app' && width() > 140);
  await press('makeentry');
  panel.openMake({ draw: true }); await until(() => one('.ed-start'), 'the editor');
  drop('Hazel Drum'); await picked('Hazel Drum');
  check('also when an editor was open', `${title()}, ${width()} px`, !one('.companion-maker') && title() === 'From an app' && width() > 140);
  await press('apps:change'); await until(() => one('.companion-maker'), 'the editor over that app');
  drop('Copper Lantern'); await picked('Copper Lantern');
  check('and when it was open over that page itself', `${title()}, ${!!one('.companion-maker')}`, !one('.companion-maker') && title() === 'From an app');
  panel.hide(); panel.show(); await pause(40);
  check('hidden and shown again, the menu is at what leads there', title(), title() === 'Make');
  check('and nothing failed on the way', failed, !failed.length);
  panel.destroy();
  me.close();
});

await part('the list on its own', async () => {
  me = await open([360, 600]);
  me.runtime.setOptions({ companions: ['bit', 'clawd'] });
  await pause(80);
  const stops = () => me.all('.list [data-item], .list .sw').filter(node => node.tabIndex === 0), wrong = [];
  me.on('everyone').focus();
  me.key('ArrowDown');
  for (const id of ['bit', 'clawd']) {
    me.key('ArrowDown'); await pause(60);
    const row = me.on(`roster:${id}`), sw = me.on(`onscreen:${id}`), pair = () => stops().length === 2 && stops()[0] === row && stops()[1] === sw;
    if (me.d.activeElement !== row || !pair()) wrong.push(stops().map(node => node.dataset.focus));
    sw.focus(); sw.click(); await pause(80);
    if (!pair() || sw.getAttribute('aria-checked') !== 'false' || me.d.activeElement !== sw || me.frame.dataset.pane !== 'list') wrong.push(id);
    row.focus();
  }
  me.key('Home'); await pause(60);
  check('each switch follows its row in the Tab order, even after a press, until the arrows move on', wrong, !wrong.length && stops().length === 1 && stops()[0] === me.on('everyone'));
  me.close();
});

await part('every size', async () => {
  for (const [width, height] of [[1040, 752], [760, 532], [699, 700], [360, 640]]) {
    me = await open([width, height], { example: false });
    const wrong = [], narrow = width < 700, look = where => {
      const page = me.one(narrow && me.frame.dataset.pane === 'list' ? '.list' : '.page');
      for (const node of [me.frame, page, ...page.querySelectorAll('*')]) if (me.seen(node) && node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1 && !node.matches('.pick, .name, .item > span, .sw, .sw *, .check, .check *, input, .little *') && ['hidden', 'auto', 'scroll'].includes(me.w.getComputedStyle(node).overflowX)) wrong.push(`${where}: ${node.className || node.tagName} is ${node.scrollWidth} wide in ${node.clientWidth}`);
      for (const node of page.querySelectorAll('button')) if (me.seen(node)) { const b = node.getBoundingClientRect(); if (b.right > width + 1 || b.left < -1) wrong.push(`${where}: ${node.dataset.focus} is outside`); }
    };
    if (narrow) check(`at ${width}: the side bar has it all, and nothing in it is lit`, me.frame.dataset.pane, me.frame.dataset.pane === 'list' && !me.lit().length && !me.seen(me.one('.page')));
    else check(`at ${width}: the side bar and a page beside each other`, box(me.one('.page')), me.seen(me.one('.list')) && me.seen(me.one('.page')) && !me.on('back'));
    look('the side bar');
    for (const key of ['everyone', 'add', 'roster:bit', 'makeentry', 'appentry']) {
      await me.click(key); await pause(40); look(key);
      if (!narrow) continue;
      if (!(me.focus() === 'back' && !me.seen(me.one('.list')))) wrong.push(`${key}: the keyboard is on ${me.focus()}`);
      await me.click('back'); await pause(40);
      if (!(me.focus() === key && me.seen(me.one('.list')))) wrong.push(`back from ${key}: the keyboard is on ${me.focus()}`);
    }
    check(`at ${width}: every page fits${narrow ? ', and Back leads to where one came from' : ''}`, wrong, !wrong.length);
    if (!narrow) {
      const over = me.all('.list .item').map(item => { const words = item.ownerDocument.createRange(); item.style.fontSize = '30px'; words.selectNodeContents(item.querySelector('span:not(.ic)')); return Math.round(words.getBoundingClientRect().right - item.getBoundingClientRect().right); });
      check(`at ${width}: with letters twice as large no word goes over the edge of its row in the side bar`, over, over.length > 3 && over.every(far => far <= 0));
    }
    me.close();
  }
});

await part('in a page with strict rules', async () => {
  me = await open([1040, 752], { example: false });
  const { mountSettings, PAGES } = await me.load('/ui/menu/menu.js'), { example } = await me.load('/tools/webkit/example-page.js'), broken = [];
  me.panel.destroy(); await pause(40);
  check('taken away, nothing of the menu is left', me.d.querySelector('#settings').childElementCount, !me.d.querySelector('.companions-menu'));
  const rules = me.d.createElement('meta');
  me.d.addEventListener('securitypolicyviolation', event => broken.push(`${event.violatedDirective} ${event.sourceFile ?? ''}:${event.lineNumber}`));
  Object.assign(rules, { httpEquiv: 'Content-Security-Policy', content: "style-src 'self'; script-src 'self'" });
  me.d.head.append(rules);
  const probe = me.d.createElement('i');
  probe.setAttribute('style', 'width: 1px'); await pause(60);
  const holds = broken.length;
  broken.length = 0;
  const host = me.d.createElement('div'), root = host.attachShadow({ mode: 'open' });
  Object.assign(host.style, { position: 'fixed', inset: 0, zIndex: 99999 });
  me.d.body.append(host);
  let notices = [{ text: 'Your choices aren’t saved right now', close: () => { notices = []; } }];
  PAGES.one = example;
  const panel = mountSettings({ root, runtime: me.runtime, notices: () => notices }), one = selector => root.querySelector(selector), on = key => one(`[data-focus="${key}"]`);
  await pause(80);
  const litOne = me.w.getComputedStyle(one('.item.lit')), sky = COLORS.sky[me.w.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'], rgbOf = name => `rgb(${sky[name].match(/\w\w/g).map(part => Number.parseInt(part, 16)).join(', ')})`;
  check('it stands in a ShadowRoot, with its look', `${box(one('.companions-menu'))[2]} of ${box(host)[2]} px, ${litOne.backgroundImage.slice(0, 60)}`, box(host)[2] > 900 && box(one('.companions-menu'))[2] === box(host)[2] && litOne.backgroundImage.includes(rgbOf('set')) && litOne.color === rgbOf('set-ink'));
  check('what the host has to say stands under the picture’s head', one('.page .notice')?.textContent, one('.page .notice p')?.textContent === notices[0].text && one('.page .notice').getBoundingClientRect().top >= one('.stage').getBoundingClientRect().bottom);
  on('notice:0').focus(); on('notice:0').click(); await pause(60);
  check('until it’s closed', String(!!one('.notice')), !one('.notice') && one('.companions-menu').contains(root.activeElement));
  check('without a place for one’s own there is no Make your own, and without a host that hides nobody is hidden', [...root.querySelectorAll('.item')].map(node => node.dataset.focus), !on('makeentry') && !on('hide'));
  for (const key of ['add', 'appentry', 'everyone', 'roster:bit']) { on(key).click(); await pause(60); }
  on('skin:gold').click(); on('level').click(); await pause(60); on('level').click(); on('more').click(); await pause(300);
  check('nothing it does breaks such rules', holds ? broken : 'the rules don’t hold here', holds > 0 && !broken.length);
  check('a part made by somebody else stands in its place', one('.made')?.textContent, one('.made')?.textContent === 'Bit in gold');
  const header = me.d.createElement('button');
  root.prepend(header);
  me.press(on('add'), 'pointerdown'); me.press(on('add'), 'pointerup'); on('add').click();
  header.focus();
  me.key('x', {}, header);
  const stayed = root.activeElement === header;
  header.focus();
  const undo = me.key('z', { ctrlKey: true }, header);
  await pause(60);
  check('typing and Undo in the sheet header stay there', [stayed, undo.defaultPrevented, me.skin()], stayed && !undo.defaultPrevented && me.skin() === 'gold');
  header.remove();
  panel.destroy(); await pause(40);
  check('and it leaves nothing behind there', root.childElementCount, root.childElementCount === 0);
  me.close();
});
return JSON.stringify(results);
