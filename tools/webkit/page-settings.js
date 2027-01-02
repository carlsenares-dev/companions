// page-settings: 46 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): Settings, with the rows the preview has and with a host's of every kind.
// What is in it and what a press does are tools/menu-settings.test.mjs; here is what only a browser knows. What stands around it is
// page-frame.js. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js'), { COLORS } = await import('/ui/menu/css/look.js');
const { check, menu, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();
const box = node => { const { left, top, width, height } = node.getBoundingClientRect(); return [left, top, width, height].map(Math.round); };
const told = me => me.one('.told').textContent, undo = me => me.key('z', { metaKey: true }), keys = me => me.all('.body [data-focus]').map(node => node.dataset.focus), row = (me, key) => me.one(`[data-section="${key}"]`), answer = me => row(me, 'version').querySelector('[role="status"]').textContent;
const KEYS = ['language', 'look:theme', 'look:color', 'look:density', 'look:moves:tiles', 'look:moves:groups', 'look:dots:dots', 'look:dots:pictures', 'clicks', 'lessFlashing', 'login', 'attacks', 'full', 'icons', 'dock', 'windows', 'inside', 'apps', 'keepFree', 'version', 'updates', 'licenses', 'source'];

let me = null;
await part('the page', async () => {
  me = await openFresh();
  await me.click('appentry'); await pause(60);
  check('it opens, with its name', me.title(), me.title() === STRINGS['frame.settings'] && !!me.one('.list .lit [data-item="settings"], .list .lit[data-item="settings"]'));
  check('everything stands there once, in its order', keys(me), keys(me).join() === KEYS.join());
  check('everything that can be pressed has a name', me.all('.body button, .body a').filter(node => !(node.getAttribute('aria-label') || node.textContent.trim())).length, me.all('.body button, .body a').every(node => node.getAttribute('aria-label') || node.textContent.trim()));
  const link = me.on('source'), other = me.on('licenses'), [, , , high] = box(link), [, , , its] = box(other), of = node => { const { color, textDecorationLine } = me.w.getComputedStyle(node); return [color, textDecorationLine].join(); };
  check('the link to the code looks like the buttons above it', [of(link), high, its], of(link) === of(other) && high === its);
});

await part('switches', async () => {
  const body = me.one('.body'), wrong = [];
  for (const key of ['look:density', 'login', 'icons', 'look:density']) {
    const node = me.on(key), was = node.getAttribute('aria-checked'), at = box(node);
    await me.click(key); await pause(80);
    if (me.on(key) !== node || me.focus() !== key) wrong.push(`${key} is another one, or the focus is on ${me.focus()}`);
    if (node.getAttribute('aria-checked') === was) wrong.push(`${key} shows ${was}`);
    if (String(box(node)) !== String(at) || me.one('.body') !== body) wrong.push(`${key} moved`);
  }
  check('are the same after a press, with the focus on them, and nothing moves', wrong, !wrong.length);
  await me.click('look:density'); await pause(40);
  const many = me.one('.list').classList.contains('many');
  undo(me); await pause(60);
  check('“Compact list” makes the rows of the side bar lower at once, and Undo higher again', [many, me.one('.list').classList.contains('many')], many && !me.one('.list').classList.contains('many'));
});

await part('one choice for each app', async () => {
  await me.click('apps');
  const app = 'window:Browser', node = me.on(app), starts = [app, 'pages'].map(name => box(row(me, name).querySelector('.name'))[0]);
  check('a button that says what is chosen, and further in the browser’s switch for its pages', [node.getAttribute('aria-label'), starts],
    node.getAttribute('aria-label') === 'Browser: Everywhere' && node.getAttribute('aria-haspopup') === 'menu' && starts[1] > starts[0]);
  await me.click('window:Notes'); await pause(60);
  const items = me.all('.pop button'), [left, top, wide, high] = box(me.one('.pop'));
  check('what there is to choose, the cost beside the first, in a menu that lies inside the window', [items.map(one => one.textContent), left, top, wide, high],
    items.map(one => [...one.children].slice(1).map(part => part.textContent).join('|')).join() === `Everywhere|${STRINGS.costPage},Only its windows,Never` && left >= 0 && top >= 0 && left + wide <= me.w.innerWidth && top + high <= me.w.innerHeight);
  await me.click('window:Notes'); await pause(60);
  await me.click('pages'); await pause(60);
  await me.click(app); await pause(60);
  me.all('.pop button')[2].click(); await pause(60);
  check('the row keeps the focus, says it, and its pages go away', [me.focus(), node.textContent, keys(me)], me.focus() === app && me.on(app) === node && node.textContent === 'Never' && !me.on('pages'));
  undo(me); await pause(60);
  check('keyboard Undo brings them back with the choice for its pages intact', keys(me), node.textContent === 'Everywhere' && me.on('pages')?.getAttribute('aria-checked') === 'false');
  await me.click('apps');
});

await part('light and dark', async () => {
  const ground = () => me.w.getComputedStyle(me.one('.page')).backgroundColor, pick = async i => { await me.click('look:theme'); me.all('.pop button')[i].click(); await pause(80); };
  await pick(1); const light = ground();
  await pick(2); const dark = ground();
  check('a pick is seen at once', [light, dark], light !== dark && menu(me).dataset.theme === 'dark' && me.focus() === 'look:theme');
  me.runtime.setPreference('panel.colors', 'blue'); me.panel.refresh(); await pause(60);
  const blue = ground();
  await pick(1);
  check('what an older menu saved about colors changes nothing', [blue, ground()], blue === dark && ground() === light);
  await pick(0);
});

await part('the color', async () => {
  const names = Object.keys(COLORS), frame = () => me.one('.little iframe').contentDocument, seen = (node, name) => me.w.getComputedStyle(node).getPropertyValue(name).trim(), rgb = hex => `rgb(${[1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
  const pick = async i => { await me.click('look:color'); me.all('.pop button')[i].click(); await pause(120); }, theme = async i => { await me.click('look:theme'); me.all('.pop button')[i].click(); await pause(120); };
  // The keyboard's ring against the surface under it.
  const lightOf = rgb => {
    const [r, g, b] = rgb.match(/\d+/g).map(n => n / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (button, surface) => {
    button.focus({ preventScroll: true, focusVisible: true });
    const { outlineStyle, outlineColor } = me.w.getComputedStyle(button);
    if (me.d.activeElement !== button || outlineStyle !== 'solid') return 0;
    const [low, high] = [lightOf(outlineColor), lightOf(me.w.getComputedStyle(surface).backgroundColor)].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
  };
  // What is wrong in the menu, and in the frame with the living picture, for one of the ten lists.
  const wrongIn = (name, mode) => {
    const list = COLORS[name][mode], lit = me.one('.item.lit'), its = me.w.getComputedStyle(lit), wrong = [], sure = (what, is, should) => { if (is !== should) wrong.push(`${name}, ${mode}: ${what} is ${is}, not ${should}`); };
    sure('the page', me.w.getComputedStyle(me.one('.page')).backgroundColor, rgb(list.sheet));
    sure('the side bar', me.w.getComputedStyle(me.one('.list')).backgroundColor, rgb(list.list));
    sure('the lit row', its.getPropertyValue('--fill').trim(), list.set);
    sure('its words', its.color, rgb(list['set-ink']));
    const was = me.d.activeElement;
    for (const [key, surface] of [['everyone', '.list'], ['look:color', '.page']]) {
      const ratio = contrast(me.on(key), me.one(surface));
      if (!(ratio >= 3)) wrong.push(`${name}, ${mode}: focus ring on ${key} has contrast ${ratio.toFixed(1)}`);
    }
    was.focus({ preventScroll: true });
    for (const one of ['stage', 'cloud', 'floor', 'stage-window']) sure(`the picture’s ${one}`, frame().documentElement.style.getPropertyValue(`--${one}`), rgb(list[one]));
    return wrong;
  };
  await until(() => frame()?.documentElement.style.getPropertyValue('--stage'), 'the picture has its colors');
  await theme(1); await me.click('look:color');
  const patches = me.all('.pop .patch').map(node => me.w.getComputedStyle(node).backgroundColor), items = me.all('.pop button'), [x, y, w, high] = box(me.one('.pop')), [, , width, height] = box(menu(me));
  check('five names, each with a little of its color beside it, in a menu that lies inside the window', [items.map(node => node.textContent), patches], patches.join() === names.map(name => rgb(COLORS[name].light.set)).join() && items.length === 5 && x >= 0 && y >= 0 && x + w <= width && y + high <= height && items.every(node => node.scrollWidth <= node.clientWidth + 1));
  me.key('Escape'); await pause(40);
  const light = [], dark = [], missing = [];
  async function ring(name, mode) {
    await me.click('look:color');
    me.key('ArrowDown');
    const item = me.d.activeElement, style = me.w.getComputedStyle(item);
    if (!item.matches('.pop button[aria-checked="false"]') || style.outlineStyle !== 'solid' || parseFloat(style.outlineWidth) < 2 ||
        parseFloat(style.outlineOffset) > -parseFloat(style.outlineWidth) || style.outlineColor !== rgb(COLORS[name][mode].focus)) missing.push([name, mode, style.outline]);
    me.key('Escape'); await pause(40);
  }
  for (const i of names.keys()) { await pick(i); light.push(...wrongIn(names[i], 'light')); await ring(names[i], 'light'); }
  check('a color is on the whole menu at once, on what is lit and in the big picture, and the focus stays', [light, me.focus()], !light.length && me.focus() === 'look:color');
  await theme(2);
  dark.push(...wrongIn(names.at(-1), 'dark'));
  for (const i of names.keys()) { await pick(i); dark.push(...wrongIn(names[i], 'dark')); await ring(names[i], 'dark'); }
  check('the keyboard ring follows the arrow away from the check in all ten colors', missing, !missing.length);
  check('in the dark, too, also when it gets dark while the menu is open', dark, !dark.length);
  await me.click('everyone'); await until(() => me.seen(me.one('.little-live')) && !me.one('.little').hasAttribute('data-still'), 'the picture lives');
  const of = node => { const { backgroundImage, backgroundPosition, backgroundColor } = me.w.getComputedStyle(node); return [backgroundImage, backgroundPosition, backgroundColor]; }, [image, at, color] = of(me.one('.stage')), its = of(frame().body);
  check('the place under the living picture has the same clouds as the picture', [image.length, its[0].length], its[0].split('linear-gradient').length === 9 && image.endsWith(its[0]) && at.endsWith(its[1]) && color === its[2]);
  await me.click('appentry'); undo(me); await pause(80);
  const back = menu(me).dataset.color;
  me.key('z', { metaKey: true, shiftKey: true }); await pause(80);
  check('Undo and Redo go through them', [back, menu(me).dataset.color], back === 'rose' && menu(me).dataset.color === 'peach');
  await pick(0); await theme(0);
});

await part('the language', async () => {
  await me.click('language');
  const items = me.all('.pop button'), [x, y, w, high] = box(me.one('.pop')), [, , width, height] = box(menu(me)), names = items.map(node => node.querySelector('b'));
  check('all of them in a menu that lies inside the window', [items.length, x, y, w, high], items.length === 11 && x >= 0 && y >= 0 && x + w <= width && y + high <= height);
  check('each name has room, and says which language it is in', names.map(node => node.lang), names.slice(1).every(node => node.lang) && items.every(node => node.scrollWidth <= node.clientWidth + 1));
  me.key('ArrowDown'); me.key('Home'); me.key('ArrowDown'); me.key('ArrowDown');
  me.d.activeElement.click();
  await until(() => me.on('language').getAttribute('aria-label') === 'Sprache: Deutsch', 'the menu speaks German');
  check('with the keyboard, too: the menu speaks it at once, and the focus stays', [me.focus(), me.w.document.activeElement.textContent, menu(me).lang], me.focus() === 'language' && menu(me).lang === 'de');
  undo(me); await until(() => menu(me).lang === 'en', 'English again');
  check('Undo brings the language back', me.runtime.getOptions().language, me.on('language').getAttribute('aria-label').startsWith(STRINGS.language));
});

await part('Check for updates', async () => {
  const button = me.on('version'), high = box(row(me, 'version'))[3], under = box(me.on('licenses'))[1];
  const begun = me.click('version'); await begun;
  check('it says that it looks, on the same button', [answer(me), button.getAttribute('aria-busy')], answer(me) === STRINGS['settings.looking'] && button.getAttribute('aria-busy') === 'true' && me.on('version') === button);
  await me.click('version');
  const seen = [];
  for (const says of ['newest', 'newer', 'newerSystem', 'newerComputer', 'unknown']) {
    await until(() => answer(me) === STRINGS[`settings.${says}`], says);
    seen.push([answer(me), box(row(me, 'version'))[3] - high, box(me.on('licenses'))[1] - under, me.focus(), me.on('version') === button && !button.hasAttribute('aria-busy')]);
    if (says !== 'unknown') await me.click('version');
  }
  check('each answer stands under the version, with the focus still on the button', seen, seen.every(([, , , at, isSame]) => at === 'version' && isSame));
  check('none of them moves anything on the page', seen, seen.every(([, high, under]) => high === 0 && under === 0));
  await me.click('version');
  await me.click('everyone'); await pause(900);
  check('one that comes after the page was left is said nowhere', [told(me), me.title()], !told(me) && me.title() === STRINGS.everyone);
  await me.click('appentry'); await pause(40);
  check('and the page begins without one', answer(me), answer(me) === '' && !me.on('version').hasAttribute('aria-busy'));
});

await part('who opens the menu', async () => {
  const node = me.on('clicks');
  check('the row says how it stands', node.textContent, node.textContent === STRINGS['clicks.row'] + STRINGS.all);
  await me.click('clicks');
  const there = me.title();
  await me.click('back'); await pause(40);
  check('it leads to its page, and Back to the row again', [there, me.title(), me.focus()], there === STRINGS['clicks.title'] && me.title() === STRINGS['frame.settings'] && me.focus() === 'clicks');
});

// ---------- a host with a row of every kind ----------
const LONG = 'A name that somebody wrote in many more words than there is room for in one line';
async function dress(me, { apps = 30, long = false } = {}) {
  const { PAGES } = await me.w.eval("import('/ui/menu/menu.js')"), was = PAGES.settings, off = new Set(['app 3']), say = text => (long ? `${text}: ${LONG}` : text), made = { login: false };
  const sign = () => Object.assign(me.d.createElement('canvas'), { width: 18, height: 18 }), signs = new Map(), element = me.d.createElement('div'), button = Object.assign(me.d.createElement('button'), { type: 'button', textContent: 'Allow…' });
  element.append(Object.assign(me.d.createElement('p'), { textContent: say('What the host drew itself') }), button);
  const app = i => ({ key: `app ${i}`, label: say(`App ${i}`), icon: signs.get(i) ?? signs.set(i, sign()).get(i), hint: i % 7 ? null : say('Takes some more power'), on: !off.has(`app ${i}`), set: to => { if (to) off.delete(`app ${i}`); else off.add(`app ${i}`); }, ...(i === 0 && { rows: () => [{ key: 'contents', label: say('Inside App 0'), on: true, set() {}, rows: () => [{ key: 'pages', label: say('Its pages'), on: true, set() {} }] }] }) });
  const settings = {
    computer: () => [{ key: 'login', label: say('Open at login'), icon: 'file', on: made.login, set: to => { made.login = to; } }, { key: 'never', label: say('Not here'), on: false, off: 'Not on this computer', set() {} }],
    walk: () => [{ key: 'access', element }, { key: 'inside', label: say('Inside other apps'), hint: say('A few words'), on: true, set() {}, rows: () => [{ key: 'by', label: say('More of it'), on: false, set() {} }] },
      { key: 'apps', label: say('Choose apps'), says: long ? LONG : `Not in ${[...off].join()}`, rows: () => Array.from({ length: apps }, (_, i) => app(i)) }, { key: 'shut', label: say('Shut'), says: 'None', off: 'Not allowed yet', rows: () => [app(99)] }],
    about: () => [{ key: 'ask', label: say('Ask'), text: long ? 'Look for a newer one now' : 'Ask', go: async () => `${LONG}. ${LONG}.` }, { key: 'licenses', label: say('Licenses'), text: 'Open', off: 'Not here', go() {} }],
  };
  PAGES.settings = (place, does) => { does.host.settings = settings; return was(place, does); };
  me.panel.refresh(); await pause(60);
  return { made, off, element, button };
}

await part('a host’s rows', async () => {
  const { made, element, button } = await dress(me);
  check('an element of the host’s stands in its row', row(me, 'access').contains(element), row(me, 'access').contains(element) && me.seen(button));
  const node = me.on('login');
  made.login = true; me.panel.refresh(); await pause(40);
  check('what changes by itself is shown, on the same switch', node.getAttribute('aria-checked'), me.on('login') === node && node.getAttribute('aria-checked') === 'true');
  for (const key of ['never', 'shut', 'licenses']) await me.click(key);
  check('what is locked says why when it’s clicked, and stays as it is', [told(me), me.on('shut').getAttribute('aria-expanded'), !!me.on('app 99')], told(me) === 'Not here' && me.on('shut').getAttribute('aria-expanded') === 'false' && !me.on('app 99'));
  const ask = me.on('ask'), before = box(ask), high = box(row(me, 'ask'))[3];
  await me.click('ask'); await pause(60);
  const says = row(me, 'ask').querySelector('[role="status"]');
  check('a long answer is all there, and the button stays under the pointer', [box(ask), box(row(me, 'ask'))[3] - high], String(box(me.on('ask'))) === String(before) && box(row(me, 'ask'))[3] > high && says.scrollWidth <= says.clientWidth + 1 && box(says)[0] + box(says)[2] <= before[0]);
  const body = me.one('.body');
  await me.click('apps'); await pause(60);
  const [, top, , room] = box(body), list = Array.from({ length: 30 }, (_, i) => me.on(`app ${i}`)), seen = list.filter(one => { const [, y, , h] = box(one); return y >= top && y + h <= top + room; });
  check('thirty apps: the line that opened is still seen, and as many of them as there is room for', [list.filter(Boolean).length, seen.length, me.focus()], list.every(Boolean) && seen.length > 8 && box(me.on('apps'))[1] >= top && me.focus() === 'apps');
  const last = me.on('app 29');
  last.scrollIntoView({ block: 'nearest' }); const at = body.scrollTop;
  await me.click('app 29'); await pause(60);
  check('a press on the last one leaves the page where it is', [at, body.scrollTop, last.getAttribute('aria-checked')], at > 0 && body.scrollTop === at && me.on('app 29') === last && last.getAttribute('aria-checked') === 'false');
  undo(me); await pause(60);
  check('and has its Undo', [told(me), last.getAttribute('aria-checked')], told(me).includes('App 29') && last.getAttribute('aria-checked') === 'true');
  await me.click('apps');
  me.close();
});

await part('the host leads to a row', async () => {
  me = await openFresh([760, 532]);
  await dress(me);
  const inPage = node => { const [, top, , high] = box(me.one('.body')), [, y] = box(node); return y >= top && y < top + high; };
  const places = me.panel.openApp('places'); await pause(60);
  check('to a group: in view, with the focus on the first that can be pressed there', [me.title(), me.d.activeElement.textContent], places?.dataset.section === 'places' && inPage(places) && me.d.activeElement.textContent === 'Allow…');
  const apps = me.panel.openApp('apps'); await pause(60);
  const seen = Array.from({ length: 30 }, (_, i) => me.on(`app ${i}`)).filter(inPage).length, room = Math.floor(box(me.one('.body'))[3] / box(row(me, 'app 5'))[3]);
  check('to a line that opens: it’s open, has the focus, and the page is full of what is in it', [me.focus(), apps?.getAttribute('aria-expanded'), seen, room], me.focus() === 'apps' && me.on('apps').getAttribute('aria-expanded') === 'true' && inPage(me.on('apps')) && seen > room - 4);
  me.panel.openApp('apps'); await pause(40);
  check('once more, and it’s still open', me.on('apps').getAttribute('aria-expanded'), me.on('apps').getAttribute('aria-expanded') === 'true');
  me.panel.openApp('licenses'); await pause(40);
  check('to the last one, which has to be scrolled to', me.focus(), me.focus() === 'licenses' && inPage(me.on('licenses')));
  check('to one that isn’t there: Settings, from its top', [me.panel.openApp('nothing'), me.title(), me.one('.body').scrollTop], me.title() === STRINGS['frame.settings'] && me.one('.body').scrollTop === 0);
  me.close();
});

await part('two menus in one document', async () => {
  const me = await openFresh(), { d, runtime } = me;
  const { mountSettings } = await me.w.eval("import('/ui/menu/menu.js')");
  me.panel.destroy();
  const menus = ['One', 'Two'].map(label => {
    const root = d.createElement('div'), hint = `Here in ${label}`, off = `Locked in ${label}`;
    d.body.append(root);
    const panel = mountSettings({ root, runtime, made: me.made, settings: { walk: () => [{ key: 'same', label, hint, off, set() {} }] } });
    panel.openApp();
    const ids = () => root.querySelector('[data-focus="same"]').getAttribute('aria-describedby').split(' ');
    return { root, panel, ids, before: ids(), words: [hint, off] };
  });
  for (const { panel } of menus) panel.refresh();
  await pause(40);
  const all = menus.flatMap(one => one.ids());
  check('each switch keeps its own hint and lock reason', all, new Set(all).size === 4 && menus.every(({ root, ids, before, words }) =>
    ids().join() === before.join() && ids().every((id, i) => {
      const node = d.getElementById(id);
      return root.contains(node) && node.textContent === words[i];
    })));
  const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs');
  const { id } = await me.made.addSkin(await encodePng(TEST_SKINS.gardener.draw()), 'Nova.png');
  await me.made.change(id, { arms: 'wide' });                 // (one that nobody changed has no file to save)
  for (const { panel, root } of menus) {
    panel.choose(id);
    await until(() => root.querySelector('[data-focus="made:eyes"]'), 'its eyes');
    root.querySelector('[data-focus="made:eyes"][aria-expanded="false"]')?.click();
  }
  await until(() => menus.every(({ root }) => root.querySelector('.eyes-face')), 'both faces');
  const hintOf = key => menus.map(({ root }) => {
    const id = root.querySelector(`[data-focus="${key}"]`).getAttribute('aria-describedby');
    return root.contains(d.getElementById(id)) ? id : null;
  }), hints = hintOf('made:face');
  for (const { root } of menus) root.querySelector('[data-focus="kind:made"]').click();
  await until(() => menus.every(({ root }) => root.querySelector('[data-focus="made:save"]')), 'both cards');
  hints.push(...hintOf('made:save'));
  check('Save and the eyes have their hints in their own menu', hints, hints.every(Boolean) && new Set(hints).size === 4);
  for (const { panel } of menus) panel.destroy();
  me.close();
});

// With every kind of row open, in words that are much too long, and from right to left.
await part('every size', async () => {
  for (const [width, height] of [[1040, 752], [760, 532], [360, 640]]) {
    const wrong = [];
    for (const long of [false, true]) {
      me = await openFresh([width, height]);
      await dress(me, { apps: 8, long });
      me.panel.openApp('apps'); await pause(80);
      const look = how => {
        for (const node of me.all('.body, .body *')) {
          if (!me.seen(node) || node.matches('.sw, .sw *, .check *, input') || node.closest('svg')) continue;
          const [left, , wide] = box(node);
          if (left < 0 || left + wide > width) wrong.push(`${how}: ${node.dataset.focus ?? node.className} is outside, ${[left, wide]}`);
          if (node.matches('.name, .btn, .value') && node.scrollWidth > node.clientWidth + 1) wrong.push(`${how}: ${node.textContent.slice(0, 30)} is cut off`);
        }
        for (const line of me.all('.body .line, .body .grouprow')) {
          const parts = [...line.children].map(node => box(node)).filter(([, , wide]) => wide);
          const [from, , wide] = box(line);
          if (parts.some(([left, , w]) => left < from - 1 || left + w > from + wide + 1)) wrong.push(`${how}: ${line.dataset.section ?? line.dataset.line} goes over the end of its row`);
          for (let i = 1; i < parts.length; i++) { const [a, b] = [parts[i - 1], parts[i]]; if (a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]) wrong.push(`${how}: ${line.dataset.section ?? line.dataset.line}, two parts lie over each other`); }
        }
      };
      // (The page's own words, too: each a good third longer, as in the languages with the longest ones.)
      const words = me.d.createTreeWalker(me.one('.body'), me.w.NodeFilter.SHOW_TEXT);
      while (long && words.nextNode()) words.currentNode.data = words.currentNode.data.replace(/\p{L}{4,}/gu, word => word + word.slice(-Math.round(word.length / 2.4)));
      look(long ? 'long' : 'short');
      // (In English there is room for each button's words in one line. Only the letters of a Linux computer are a good deal wider: there the
      // longest may take two.)
      const pen = me.d.createElement('canvas').getContext('2d'); pen.font = me.w.getComputedStyle(me.one('.body .value')).font;
      const areWide = pen.measureText('Same as computer').width > 114;
      for (const node of long ? [] : me.all('.body .line > :is(.btn, .value)')) if (node.offsetHeight > 33 && !(areWide && node.textContent === 'Same as computer')) wrong.push(`${node.textContent} breaks`);
      menu(me).dir = 'rtl'; await pause(40);
      look(long ? 'long, from right to left' : 'from right to left');
      me.close();
    }
    check(`at ${width}: nothing is cut off, outside or over something else`, wrong.slice(0, 6), !wrong.length);
  }
});
return JSON.stringify(results);
