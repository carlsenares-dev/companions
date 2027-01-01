// page-everyone: 28 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): Everyone, the page the menu opens on. What its switches show and do is
// tools/menu-everyone.test.mjs, what stands around it is page-frame.js; here is what only a browser knows. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, menu, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
document.querySelector('#settings').scrollIntoView();
const told = me => me.one('.told').textContent, undo = me => me.key('z', { metaKey: true }), now = me => me.runtime.getOptions(), box = node => { const { left, top, width, height } = node.getBoundingClientRect(); return [left, top, width, height].map(Math.round); };
const KEYS = ['size', 'sharp', 'level', 'together', 'weather', 'show:parties', 'event:parties', 'show:fights', 'event:fights', 'show:bugs', 'event:bugs', 'show:evil', 'event:evil', 'show:pointer', 'event:pointer'];
const MORE = ['weather.now', 'weather.fold', 'weather.piles:slowly', 'weather.piles:fast', 'weather.bottom', 'weather.overFull', 'weather.balls', 'weather.atYou:off', 'weather.atYou:small', 'weather.atYou:all'];

let me = null;
await part('the page', async () => {
  me = await openFresh();
  me.runtime.setOptions({ alive: false, companions: ['bit', 'clawd', 'tux'], weather: { kind: 'off' }, events: {} });
  await me.click('everyone');
  await pause(60);
  check('it opens, with its name', me.title(), me.title() === STRINGS.everyone && !!me.one('.list .lit [data-item="everyone"], .list .lit[data-item="everyone"]'));
  const there = me.all('.body [data-focus]').map(node => node.dataset.focus);
  check('everything stands there once, from the size to the events', there, there.join() === KEYS.join());
});

await part('the size', async () => {
  const input = me.on('size'), start = now(me).size, press = type => input.dispatchEvent(new me.w.PointerEvent(type, { bubbles: true, composed: true, pointerId: 1, pointerType: 'mouse', buttons: type === 'pointerup' ? 0 : 1 }));
  press('pointerdown');
  for (const to of ['1', '2', '3', input.max]) { input.value = to; input.dispatchEvent(new me.w.Event('input', { bubbles: true })); await pause(30); }
  press('pointerup'); await pause(60);
  const pulled = now(me).size;
  check('pulled, everybody follows, and it is the same slider afterwards', `${start} to ${pulled}`, pulled !== start && me.on('size') === input && input.value === input.max && input.getAttribute('aria-valuetext') === String(pulled));
  undo(me); await until(() => told(me), 'what was undone');
  check('the whole pull is one Undo', `${now(me).size}; ${told(me)}`, now(me).size === start && told(me).includes(STRINGS.size));
});

await part('switches', async () => {
  const body = me.one('.body'), wrong = [];
  for (const [key, is] of [['event:fights', () => now(me).events.fights], ['event:evil', () => now(me).events.evil], ['sharp', () => me.on('sharp').getAttribute('aria-checked')]]) {
    const node = me.on(key), was = node.getAttribute('aria-checked'), at = body.scrollTop;
    await me.click(key); await pause(80);
    if (me.on(key) !== node || me.focus() !== key) wrong.push(`${key} is another one, or the focus is on ${me.focus()}`);
    if (node.getAttribute('aria-checked') === was) wrong.push(`${key} shows ${was}`);
    if (body.scrollTop !== at || me.one('.body') !== body) wrong.push(`${key} moved the page`);
    if (is() === undefined) wrong.push(`${key} did nothing`);
  }
  check('are the same after a press, with the focus on them, and nothing moves', wrong, !wrong.length && now(me).events.fights === false && now(me).events.evil === true);
  me.runtime.setOptions({ events: {} });
  for (const id of now(me).companions) me.runtime.setCompanion(id, { does: { 'fight.duel': false } });
  await pause(60);
  await me.click('event:fights'); await pause(40);
  check('one that is locked says why, in its line and when it’s clicked', `${me.one('[data-line="fights"]').textContent}; ${told(me)}`, me.one('[data-line="fights"]').textContent.includes(STRINGS['everyone.ownOff']) && told(me) === STRINGS['everyone.ownOff'] && now(me).events.fights === undefined);
  for (const id of now(me).companions) me.runtime.setCompanion(id, { does: {} });
  await pause(40);
});

await part('an event in the picture', async () => {
  await until(() => !me.one('.little').hasAttribute('data-still'), 'the picture lives');
  const cast = () => ['bit', 'clawd', 'tux'].map(id => Math.round(me.runtime.inspect.all[id].x)).join(), before = cast(), node = me.on('show:fights');
  await me.click('show:fights'); await pause(200);
  check('its button plays it there, and says so', node.getAttribute('aria-pressed'), node.getAttribute('aria-pressed') === 'true' && me.all('.body .show[aria-pressed="true"]').length === 1);
  check('nobody on the screen has to fight for it', cast(), cast() === before);
  await me.click('show:fights'); await pause(80);
  check('a second press ends it', node.getAttribute('aria-pressed'), node.getAttribute('aria-pressed') === 'false' && me.on('show:fights') === node);
});

await part('the snow', async () => {
  await me.click('weather');
  const names = me.all('.pop button').map(node => node.textContent), [x, y, w, h] = box(me.one('.pop')), [, , width, height] = box(menu(me));
  check('off, or how often, in a menu that lies inside the window', names, names.length === 6 && x >= 0 && y >= 0 && x + w <= width && y + h <= height);
  me.key('End'); me.key('ArrowUp'); me.key('ArrowUp'); me.d.activeElement.click(); await pause(80);
  check('with the keyboard, too; the focus is on its button, and there is more to set', `${me.focus()}, ${now(me).weather.kind} ${now(me).weather.often}`, me.focus() === 'weather' && now(me).weather.kind === 'snow' && now(me).weather.often === 'often' && !!me.on('weather.fold'));
  await me.click('weather.fold'); await pause(80);
  const there = me.all('.body [data-focus]').map(node => node.dataset.focus);
  check('“More” opens and keeps the focus', there, me.focus() === 'weather.fold' && MORE.every(key => there.includes(key)) && me.on('weather.fold').getAttribute('aria-expanded') === 'true');
  const more = now(me).weather.more, button = me.on('weather.now');
  await me.click('weather.now');
  check('paused, the button says why and adds no snow', told(me), told(me) === STRINGS['reason.paused'] && now(me).weather.more === more);
  me.runtime.setOptions({ alive: true }); await pause(60);
  await me.click('weather.now'); await pause(60);
  check('more of it falls at once', `${button.textContent}: ${more}, then ${now(me).weather.more}`, button.textContent === STRINGS['weather.more'] && now(me).weather.more === more + 1 && me.focus() === 'weather.now');
  const line = me.one('[data-line="snow"]'), [name, next, stop, often] = [line.querySelector('.name'), ...['weather.now', 'weather.stop', 'weather'].map(me.on)].map(box), row = box(line), middle = ([, y, , h]) => y + h / 2;
  check('more of it, and to stop it, stand in the snow’s row, between its name and how often', { row, name, next, stop, often }, [name, next, stop, often].every((one, i, all) => Math.abs(middle(one) - middle(row)) <= 2 && (!i || one[0] >= all[i - 1][0] + all[i - 1][2])));
  await me.click('weather.stop'); await pause(80);
  check('stopped, that button goes, and how often it snows stays', `${me.focus()}, ${now(me).weather.kind} ${now(me).weather.often}`, !me.on('weather.stop') && me.focus() === 'weather.now' && me.on('weather.now') === button && now(me).weather.kind === 'snow' && now(me).weather.often === 'often');
  await me.click('weather.now'); await pause(80);
  check('and it can snow again right away', me.focus(), !!me.on('weather.stop') && me.focus() === 'weather.now');
  await me.click('weather'); me.key('End'); me.d.activeElement.click(); await pause(80);
  const under = ['snow', 'every', 'lasts'].map(key => box(me.one(`[data-line="${key}"]`))), edge = ['weather', 'weather.every', 'weather.lasts'].map(key => { const [left, , wide] = box(me.on(key)); return left + wide; });
  await me.click('weather.every');
  const [left, top, wide, high] = box(me.one('.pop'));
  check('at own times two rows stand right under it, what is set in line with how often, each with a menu inside the window', { under, edge, pop: [left, top, wide, high] }, under.every(([, y], i) => !i || Math.abs(y - under[i - 1][1] - under[i - 1][3]) <= 1) && Math.max(...edge) - Math.min(...edge) <= 1 && left >= 0 && top >= 0 && left + wide <= width && top + high <= height);
  me.d.activeElement.click(); await pause(80);
  me.on('weather.every').focus(); undo(me); await until(() => !me.on('weather.every'), 'the rows to go');
  check('they go by themselves, and the focus is on how often', `${me.focus()}, ${now(me).weather.often}`, me.focus() === 'weather' && now(me).weather.often === 'often');
});

await part('nobody there', async () => {
  me.runtime.setOptions({ companions: [] }); await pause(80);
  const locked = me.all('.body [aria-disabled="true"]').map(node => node.dataset.focus);
  check('the page stays; what needs somebody is locked', locked, locked.join() === ['weather.now', 'weather.stop', ...KEYS.filter(key => /^(show|event):/.test(key))].join() && me.title() === STRINGS.everyone && !!me.one('.stage'));
  me.runtime.setOptions({ weather: { kind: 'off' }, events: {} });
  me.close();
});

// With all of it open, in words a third longer, and from right to left.
await part('every size', async () => {
  for (const [width, height] of [[1040, 752], [760, 532], [360, 640]]) {
    me = await openFresh([width, height]);
    me.runtime.setOptions({ companions: ['bit', 'clawd', 'tux'], weather: { kind: 'snow' }, events: {} });
    if (width < 700) await me.click('everyone');
    await pause(80);
    await me.click('weather.fold'); await pause(80);
    const wrong = [], look = how => {
      const page = me.one('.page');
      for (const node of page.querySelectorAll('.body, .body *')) {
        if (!me.seen(node) || node.matches('.sw, .sw *, input') || node.closest('svg')) continue;
        const [left, , wide] = box(node);
        if (left < 0 || left + wide > width) wrong.push(`${how}: ${node.dataset.focus ?? node.className} is outside, ${[left, wide]}`);
        if (node.matches('.name, .btn, .value, .play') && node.scrollWidth > node.clientWidth + 1) wrong.push(`${how}: ${node.textContent.slice(0, 30)} is cut off`);
      }
      for (const line of page.querySelectorAll('.body .line')) { const [a, b] = [...line.children].map(node => box(node)); if (a && b && a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]) wrong.push(`${how}: ${line.dataset.line}, its name and what is set lie over each other`); }
    };
    look('in English');
    const piles = me.one('[data-line="piles"] .seg'), line = piles.closest('.line'), label = line.querySelector('.name'), choice = piles.querySelector('button'), was = [label.textContent, choice.textContent];
    line.style.maxWidth = '180px';
    label.textContent = 'Снег накапливается';
    choice.textContent = 'Медленно';
    if (line.scrollWidth > line.clientWidth + 1) wrong.push('the choice of how fast the snow piles up sticks out of its row');
    line.style.maxWidth = '';
    [label.textContent, choice.textContent] = was;
    const last = box(me.on('weather.atYou:all'));
    if (last[1] + last[3] > height) wrong.push('what More opens is out of sight');
    if (width < 700) {
      const [first, second] = [...me.one('.columns').children].map(box), beside = ['size', 'sharp', 'level', 'weather', 'event:fights'].map(key => { const [, top, , high] = box(me.on(key).closest('.line, .grouprow').querySelector('.name')), [, at, , tall] = box(me.on(key)); return [key, Math.abs(top + high / 2 - at - tall / 2)]; });
      check('a narrow window has one column, with what is set beside its name', { first, second, beside }, first[0] === second[0] && second[1] >= first[1] + first[3] && beside.every(([, off]) => off <= 3));
    }
    me.runtime.setOptions({ weather: { often: '30/5' } }); await pause(40);
    look('at own times');
    const walk = me.d.createTreeWalker(me.one('.body'), me.w.NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) { const text = walk.currentNode, { length } = text.data; text.data += ` ${'lorem ipsum dolor '.repeat(9).slice(0, Math.ceil(length / 3))}`.trimEnd(); }
    look('in longer words');
    menu(me).dir = 'rtl'; await pause(40);
    look('from right to left');
    check(`at ${width}: nothing is cut off or outside`, wrong.slice(0, 6), !wrong.length);
    if (width < 700) { me.on('event:pointer').scrollIntoView({ block: 'nearest' }); check('and the last row can be reached', box(me.on('event:pointer')), box(me.on('event:pointer'))[1] + box(me.on('event:pointer'))[3] <= height); }
    me.close();
  }
});
await part('hiding the panel during a snow preview', async () => {
  const me = await openFresh(), { w, d, runtime } = me, snow = [];
  const { mountSettings } = await w.eval("import('/ui/menu/menu.js')");
  me.panel.destroy();
  runtime.setOptions({ alive: true, companions: ['bit'], weather: { kind: 'snow', started: Date.now() } });
  const panel = mountSettings({ root: d.querySelector('#settings'), runtime, scene: () => ({ snow: on => snow.push(on), show() {}, dress() {}, rest() {}, destroy() {} }) });
  const { setTimeout, clearTimeout } = w, timers = new Set();
  w.setTimeout = (fn, ms, ...args) => {
    const timer = setTimeout.call(w, fn, ms, ...args);
    if (ms === 12000) timers.add(timer);
    return timer;
  };
  w.clearTimeout = timer => { timers.delete(timer); clearTimeout.call(w, timer); };
  d.querySelector('[data-focus="weather.now"]').click();
  const before = timers.size;
  panel.hide();
  panel.show();
  Object.assign(w, { setTimeout, clearTimeout });
  check('the old preview and its timer are over on reopening', [snow, before, timers.size], snow.join() === 'true,false' && before === 1 && !timers.size);
  panel.destroy();
  me.close();
});

await part('moving from a screen with half sizes to one without', async () => {
  // (Before its scripts run: a getter that comes later isn't seen in WebKit by code that has asked for the ratio before.)
  let ratio = 2;
  const me = await openFresh(undefined, w => Object.defineProperty(w, 'devicePixelRatio', { get: () => ratio })), { w, d, runtime } = me;
  const { mountSettings } = await w.eval("import('/ui/menu/menu.js')"), { env } = await w.eval("import('/engine/core.js')");
  me.panel.destroy();
  const density = new w.EventTarget(), media = w.matchMedia.bind(w);
  w.matchMedia = query => query.includes('resolution') ? density : media(query);
  const panel = mountSettings({ root: d.querySelector('#settings'), runtime }), input = d.querySelector('[data-focus="size"]');
  for (const size of [2.5, 3.5]) {
    ratio = 2;
    runtime.setOptions({ size });
    density.dispatchEvent(new w.Event('change'));
    await until(() => env.S === size, 'half size');
    const read = () => [input.valueAsNumber, input.getAttribute('aria-valuetext'), env.S], half = read();
    ratio = 1;
    density.dispatchEvent(new w.Event('change'));
    const whole = Math.round(size);
    await until(() => env.S === whole, 'whole size');
    const rounded = read();
    input.stepUp();
    input.dispatchEvent(new w.Event('input', { bubbles: true }));
    check(`size ${size} follows both screens and the next step`, [half, rounded, env.S],
      half.join() === [2 * (size - 2), size, size].join() && rounded.join() === [whole - 2, whole, whole].join() && env.S === whole + 1);
  }
  panel.destroy();
  me.close();
});

return JSON.stringify(results);
