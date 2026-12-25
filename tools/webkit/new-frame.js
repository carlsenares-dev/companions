// new-frame: 73 checks, on the preview
// Runs inside the preview with the new menu (tools/check-menu.mjs): what stands around every page. The three hard cases first: a slider that
// is pulled while something changes, an editor that is opened and left, a list that changes under the pointer. Each window is a preview of
// its own in a frame (menu-window.js); example-page.js stands in the place of a companion's page, so that nothing here depends on what is
// on the real ones. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, menu, openWindow, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
const words = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
document.querySelector('#settings').scrollIntoView();

// A window with the example on every companion's page.
async function open(size, { example = true } = {}) {
  const me = await openWindow(size), load = path => me.w.eval(`import('${path}')`);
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
  const input = me.on('size'), start = me.size();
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
  me.on('level').focus();
  me.undo(); await until(() => me.told(), 'what was undone');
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
  check('it has its own colors, in the same light', `${editor.dataset.colors}, ${editor.dataset.theme}`, editor.dataset.colors === 'neutral' && editor.dataset.theme === me.frame.dataset.theme && editor.classList.contains('companions-theme'));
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
  check('left, the page is there again, and the side bar at the height it had', [me.title(), me.one('.them').scrollTop], me.title() === STRINGS['made.entry'] && me.one('.them') === place && place.scrollTop === before[1] && me.seen(list) && !me.frame.hasAttribute('data-editing'));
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
  me.panel.hide(); const hidden = !me.seen(me.one('.list')); me.panel.show(); await pause(40);
  check('and hide the menu and show it again', String(hidden), hidden && me.seen(me.one('.list')));
});
me.close();

await part('every size', async () => {
  for (const [width, height] of [[1040, 752], [760, 532], [699, 700], [360, 640]]) {
    me = await open([width, height], { example: false });
    const wrong = [], narrow = width < 700, look = where => {
      const page = me.one(narrow && me.frame.dataset.pane === 'list' ? '.list' : '.page');
      for (const node of [me.frame, page, ...page.querySelectorAll('*')]) if (me.seen(node) && node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1 && !node.matches('.pick, .name, .item > span, .sw, .sw *, .check, .check *, input, .little *') && ['hidden', 'auto', 'scroll'].includes(me.w.getComputedStyle(node).overflowX)) wrong.push(`${where}: ${node.className || node.tagName} is ${node.scrollWidth} wide in ${node.clientWidth}`);
      for (const node of page.querySelectorAll('button')) if (me.seen(node)) { const b = node.getBoundingClientRect(); if (b.right > width + 1 || b.left < -1) wrong.push(`${where}: ${node.dataset.focus} is outside`); }
    };
    if (narrow) check(`at ${width}: the side bar is the first page, and nothing in it is lit`, me.frame.dataset.pane, me.frame.dataset.pane === 'list' && !me.lit().length && !me.seen(me.one('.page')));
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
  check('it stands in a ShadowRoot, with its look', `${box(one('.companions-menu'))[2]} of ${box(host)[2]} px, ${me.w.getComputedStyle(one('.item.lit')).backgroundColor}`, box(host)[2] > 900 && box(one('.companions-menu'))[2] === box(host)[2] && me.w.getComputedStyle(one('.item.lit')).backgroundColor !== 'rgba(0, 0, 0, 0)');
  check('what the host has to say stands under the picture’s head', one('.page .notice')?.textContent, one('.page .notice p')?.textContent === notices[0].text && one('.page .notice').getBoundingClientRect().top >= one('.stage').getBoundingClientRect().bottom);
  on('notice:0').focus(); on('notice:0').click(); await pause(60);
  check('until it’s closed', String(!!one('.notice')), !one('.notice') && one('.companions-menu').contains(root.activeElement));
  check('without a place for one’s own there is no Make your own, and without a host that hides nobody is hidden', [...root.querySelectorAll('.item')].map(node => node.dataset.focus), !on('makeentry') && !on('hide'));
  for (const key of ['add', 'appentry', 'everyone', 'roster:bit']) { on(key).click(); await pause(60); }
  on('skin:gold').click(); on('level').click(); await pause(60); on('level').click(); on('more').click(); await pause(300);
  check('nothing it does breaks such rules', holds ? broken : 'the rules don’t hold here', holds > 0 && !broken.length);
  check('a part made by somebody else stands in its place', one('.made')?.textContent, one('.made')?.textContent === 'Bit in gold');
  panel.destroy(); await pause(40);
  check('and it leaves nothing behind there', root.childElementCount, root.childElementCount === 0);
  me.close();
});
return JSON.stringify(results);
