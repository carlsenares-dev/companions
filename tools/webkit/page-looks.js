// page-looks: 67 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): the looks of one companion, the first tab of its page: the list of kinds
// and the one that is open, what is tried on, what is pressed, how large it is, and what somebody made themselves, which must never get lost. What stands around it is
// page-frame.js; a person's own skins from the first stroke on are menu-skins.js, what takes a color menu-colors.js.
// Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js'), { newMadeId } = await import('/engine/made-file.js'), { emptySource, paint } = await import('/maker/source.js'), { build } = await import('/maker/plans/free.js');
const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs');
const { writeHat } = await import('/engine/own-file.js'), { openColoring } = await import('/maker/coloring.js'), { check, menu, openFresh, openWindow, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
const { readPixels } = await import('/tools/webkit/read-canvas.js');
const RED = '#e5484d', BLUE = '#3db4f5', say = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
document.querySelector('#settings').scrollIntoView();

// What the page wants to be seen in the big picture, whoever draws that.
async function listens(me) {
  const { PAGES } = await me.w.eval("import('/ui/menu/menu.js')"), { one } = PAGES;
  PAGES.one = (place, does) => one(place, Object.assign(Object.create(does), { shows(what) { me.asks = what; does.shows(what); } }));
  me.panel.refresh(); await pause(40);
  return me;
}
const on = (me, key, type) => me.on(key).dispatchEvent(new me.w.PointerEvent(type, { bubbles: type !== 'pointerenter' && type !== 'pointerleave', pointerType: 'mouse' }));
const leaves = (me, key) => me.on(key).closest('[role="group"]').dispatchEvent(new me.w.PointerEvent('pointerleave', { pointerType: 'mouse' }));
const told = me => me.one('.told').textContent, undo = (me, more = {}) => me.key('z', { metaKey: true, ...more }), set = (me, id = 'bit') => JSON.stringify(me.runtime.getCompanion(id));
// One like that companion, and with a parachute. (Ours all go by ways of their own. One that somebody makes has none, so it goes by this one, too.
// To be alive in the big picture it needs the id of one that somebody made, and pixels of its own: Bit has those.)
async function flies(me, of, id = 'flyer') {
  const { design } = me.runtime.inspect.all[of];
  if (!me.runtime.inspect.all[id]) await me.runtime.addDesign({ ...design, id, name: 'Flyer', moves: { ...design.moves, travel: [] } });
  me.panel.choose(id); await until(() => me.on('kind:parachute'), 'its parachute');
  return id;
}
// One of somebody's own, colored without the editor.
async function skinFor(me, whose, name, hex) {
  const { editor, id } = await me.skins.open(whose), { skins, ...bare } = editor.design, coloring = openColoring(bare, { id, name });
  coloring.choose(['B'], hex);
  await me.skins.use(whose, id, { skin: coloring.result(), name });
  await until(() => me.skins.list(whose).skins.some(one => one.id === id), name);
  return id;
}
// Everything of theirs that the browser has kept, letter by letter: not how often it was written, and nothing of what is deleted.
const keptOf = () => JSON.stringify(Object.keys(localStorage).filter(key => /(^|\.)(made|draft)\.my-/.test(key)).sort().map(key => [key, localStorage.getItem(key).match(/^\d+ ([^]*)$/)?.[1]]).filter(([, text]) => text));

let me = null;
await part('the page', async () => {
  me = await listens(await openFresh());
  me.panel.choose('bit');
  await pause(60);
  check('it opens, with its name', me.title(), me.title() === 'Bit' && me.on('tab:looks').getAttribute('aria-selected') === 'true' && !!me.one('.list .lit [data-item="bit"], .list .lit[data-item="bit"]'));
  const about = me.on('hero:about'), says = about.title;
  await me.click('hero:about');
  const open = me.one('.notes')?.textContent;
  await me.click('hero:about');
  check('its name says all about it, and a press on it writes that under it', open, says.length > 60 && open === says && !me.one('.notes'));
  me.runtime.setCompanion('bit', { skin: 'original' });
});

await part('trying on', async () => {
  me.panel.choose('clawd'); await pause(60);
  const before = set(me, 'clawd'), kept = JSON.stringify({ ...localStorage }), wrong = [], seen = {};
  for (const [kind, key, what] of [['skin', 'skin:gold', 'gold'], ['skin', 'skin:blue', 'blue'], ['hat', 'hat:crown', 'a crown'], ['clothes', 'clothes:none', 'nothing on']]) {
    await me.kind(kind);
    const listed = me.on(`kind:${kind}`).textContent;
    on(me, key, 'pointerenter'); await pause(260);
    if (set(me, 'clawd') !== before) wrong.push(`${what} was saved`);
    if (me.asks.scene !== 'close') wrong.push(`${what}: ${me.asks.scene}`);
    // (A dot's name stands beside the heading while it's tried on, a figure's is always there.)
    const name = me.on(key).querySelector('small') ?? me.on(key).closest('.some').querySelector('h3 span');
    seen[what] = name?.textContent ?? 'no name';
    if (!me.seen(name)) wrong.push(`${what}: its name isn’t seen`);
    if (me.on(`kind:${kind}`).textContent !== listed) wrong.push(`${what}: the list says it’s worn`);
    leaves(me, key); await pause(260);
  }
  check('skins, a hat and clothes: each says its name, the list goes on saying what is worn, and nothing of it is saved', wrong.length ? wrong : seen, !wrong.length && JSON.stringify({ ...localStorage }) === kept);
  await me.kind('hat');
  const none = me.on('hat:none');
  check('“None” is a word and has no picture; the other hats have one', none.textContent, none.textContent === 'None' && !none.querySelector('canvas') && !!me.on('hat:crown').querySelector('canvas'));
  // (It has a row of its own, over somebody's own hats.)
  const box = el => [el.offsetWidth, el.offsetHeight], name = el => Math.round(el.querySelector('small').getBoundingClientRect().top - el.getBoundingClientRect().top);
  check('it is as large as the pictures, and its word stands as high as their names do', [none, me.on('hat:crown')].map(el => [box(el), name(el)]), String(box(none)) === String(box(me.on('hat:crown'))) && name(none) === name(me.on('hat:crown')));
  await me.kind('skin');
  on(me, 'skin:gold', 'pointerenter'); await pause(260);
  await me.click('skin:blue'); on(me, 'skin:blue', 'pointerenter'); leaves(me, 'skin:blue'); await pause(300);
  check('what is pressed is what stays', me.runtime.getCompanion('clawd').skin, me.runtime.getCompanion('clawd').skin === 'blue' && me.on('skin:blue').getAttribute('aria-pressed') === 'true');
  undo(me); await until(() => set(me, 'clawd') === before, 'as it was');
  const flyer = await flies(me, 'bit', 'my-000000000005');
  await me.kind('parachute');
  const color = me.runtime.getCompanion(flyer).parachute.color;
  me.on('chute:gold').scrollIntoView({ block: 'nearest' }); on(me, 'chute:gold', 'pointerenter'); await pause(260);
  const air = me.asks.scene;
  leaves(me, 'chute:gold'); await pause(300);
  check(`a parachute’s color is seen in the air, and saved no more than the rest (${flyer})`, `${air}, then ${me.asks.scene}`, air === 'chute' && me.asks.scene === 'close' && me.runtime.getCompanion(flyer).parachute.color === color);
  // The pointer on one and the keyboard on another: what one of them leaves is over only if it was the last to try something on.
  const pattern = me.on('pattern:stripes'), focuses = [], scenes = [];
  const waits = async () => { await pause(300); scenes.push(me.asks.scene); };
  pattern.scrollIntoView({ block: 'nearest' });
  on(me, 'chute:gold', 'pointerenter'); await waits();
  pattern.focus({ preventScroll: true }); focuses.push(pattern.matches(':focus-visible')); await waits();
  leaves(me, 'chute:gold'); await waits();
  pattern.blur(); await waits();
  pattern.focus({ preventScroll: true }); await waits();
  on(me, 'chute:gold', 'pointerenter'); await waits();
  pattern.blur(); await waits();
  leaves(me, 'chute:gold'); await waits();
  check('what the keyboard is on stays tried on when the pointer leaves another one, and the other way round', { focuses, scenes }, focuses[0] && scenes.join() === 'chute,chute,chute,close,chute,chute,chute,close');
  // From a pattern straight to Show me: sooner than what was tried on is over by itself.
  const show = me.on('show:parachute'), plays = () => show.getAttribute('aria-pressed') === 'true', went = [];
  await until(() => !me.one('.little').hasAttribute('data-still'), 'the picture lives');
  show.scrollIntoView({ block: 'nearest' });
  on(me, 'pattern:stripes', 'pointerenter'); await waits(); leaves(me, 'pattern:stripes');
  await me.click('show:parachute'); went.push(me.asks.scene, plays());
  for (let n = 0; n < 4; n++) { await pause(150); went.push(plays()); }
  check('Show me right after a pattern was tried on plays to its end', went, went.join() === 'close,true,true,true,true,true');
  if (plays()) await me.click('show:parachute');
});

await part('what is tried on, and its control goes', async () => {
  const flyer = await flies(me, 'clawd'), box = menu(me).parentElement, seen = {};
  // (Longer than anything takes that waits until something is tried on, or until that is over.)
  const later = () => pause(400), ways = {
    async 'its parachute is switched off elsewhere'() { me.runtime.setCompanion(flyer, { does: { parachute: false } }); await later(); },
    async 'another kind'() { await me.kind('skin'); await later(); },
    async 'another companion'() { me.panel.choose('bit'); await later(); me.panel.choose(flyer); },
    async 'the menu is hidden'() { me.panel.hide(); await later(); me.panel.show(); },
    async 'what the menu stands in is closed'() { box.style.display = 'none'; await later(); box.style.display = ''; },
  };
  for (const [way, goes] of Object.entries(ways)) for (const [when, wait] of [['', 260], [', before it’s seen', 0]]) {
    me.runtime.setCompanion(flyer, { does: { parachute: true } });
    me.panel.choose(flyer); await pause(60); await me.kind('parachute'); me.on('chute:gold').scrollIntoView({ block: 'nearest' });
    on(me, 'chute:gold', 'pointerenter'); await pause(wait);
    const before = me.asks.scene;
    await goes(); await pause(60);
    seen[way + when] = `${before}, ${me.asks.scene}`;
  }
  check('it’s over, whatever took it away', seen, Object.entries(seen).every(([way, its]) => its === (way.endsWith('seen') ? 'close, close' : 'chute, close')));
});

// Presses these, one after the other, and gives what was wrong: something moved, or it isn't on.
async function presses(keys) {
  const body = () => me.one('.body'), wrong = [];
  for (const [kind, key] of keys) {
    await me.kind(kind);
    const el = me.on(key);
    if (!el) { wrong.push(`there is no ${key}`); continue; }
    el.scrollIntoView({ block: 'center' }); await pause(40);
    const was = [body().scrollHeight, body().scrollTop], page = body();
    await me.click(key); await pause(80);
    const now = [body().scrollHeight, body().scrollTop];
    if (String(was) !== String(now) || body() !== page) wrong.push(`${key}: ${was} became ${now}`);
    if (me.focus() !== key || me.on(key) !== el) wrong.push(`${key}: the focus is on ${me.focus()}`);
    if (el.getAttribute('aria-pressed') !== 'true') wrong.push(`${key} isn’t on`);
  }
  return wrong;
}
await part('a press', async () => {
  me.close(); me = await listens(await openFresh([760, 532]));
  me.runtime.setCompanion('clawd', { skin: 'original', outfit: { head: 'none', body: 'none' } });
  me.panel.choose('clawd'); await pause(100);
  const wrong = await presses([['skin', 'skin:gold'], ['skin', 'skin:blue'], ['skin', 'skin:original'], ['hat', 'hat:crown'], ['hat', 'hat:none'], ['clothes', 'clothes:cape']]);
  check('takes effect at once, and the page’s height, where it’s scrolled to and the focus stay', wrong, !wrong.length);
  undo(me); await until(() => told(me), 'what was undone');
  check('it has its Undo, which says what it was', told(me), told(me).startsWith('Undone: Clawd: ') && me.on('clothes:none').getAttribute('aria-pressed') === 'true');
  undo(me, { shiftKey: true }); await until(() => me.on('clothes:cape').getAttribute('aria-pressed') === 'true', 'the cape');
  check('and its Redo', told(me), told(me).startsWith('Redone: Clawd: '));
  me.runtime.setCompanion('clawd', { outfit: { body: 'none' } });
});

await part('a press on a hat of one’s own', async () => {
  const wrong = [], hat = newMadeId();
  for (const size of [[1040, 782], [760, 532], [420, 720]]) {
    me.close(); me = await openFresh(size);
    await me.made.takeIn(writeHat({ for: 'everyone', hat: { id: hat, name: 'Straw hat', colors: { a: '#e9c46a' }, rows: ['aaaaaaaa', '..aaaa..'] } }));
    me.runtime.setCompanion('bit', { outfit: { head: hat, body: 'none' } });      // (so that the line of the other one says who else wears it)
    me.runtime.setCompanion('clawd', { outfit: { head: 'none', body: 'none' } });
    me.panel.choose('clawd'); await pause(100); await me.kind('hat'); await until(() => me.on(`hat:${hat}`), 'the hat');
    wrong.push(...(await presses([['hat', `hat:${hat}`], ['hat', 'hat:crown'], ['hat', `hat:${hat}`], ['hat', 'hat:none']])).map(what => `${size.join(' x ')}: ${what}`));
  }
  me.runtime.setCompanion('bit', { outfit: { head: 'none', body: 'none' } }); await pause(60);
  me.close();
  for (const key of Object.keys(localStorage)) if (key.includes(hat)) localStorage.removeItem(key);
  check('one’s own, one of ours, nothing: whatever is on, the hats to choose from stay where they are', wrong, !wrong.length);
});

await part('how large', async () => {
  me.close(); me = await listens(await openFresh());
  me.runtime.setOptions({ companions: ['bit', 'clawd'] });
  me.panel.choose('bit'); await pause(60);
  await me.kind('size');
  const slide = () => me.on('size').closest('.slider'), enter = type => slide().dispatchEvent(new me.w.PointerEvent(type, { pointerType: 'mouse' })), shown = () => JSON.stringify(me.asks);
  const alone = shown();
  const mark = slide().querySelector('.at').getBoundingClientRect();
  check('the size mark has room for a press', mark.height, mark.height >= (me.w.matchMedia('(pointer: coarse)').matches ? 40 : 24));
  enter('pointerenter'); await pause(20); enter('pointerleave'); await pause(200);
  const crossed = shown();
  enter('pointerenter'); await pause(200);
  const others = { ...me.asks };
  check('the pointer on it: the others stand beside it, to compare; one that only crosses it changes nothing', others, crossed === alone && others.scene === 'line' && others.front === 'bit' && others.cast.includes('clawd') && others.cast.includes('bit'));
  await me.kind('skin'); await pause(60);
  check('gone on to the skins, they are gone', shown(), shown() === alone);
  await me.kind('size');
  // Pulled from the middle to the largest, over two steps, and let go beside it.
  const input = me.on('size'), at = el => { const b = el.getBoundingClientRect(); return { clientX: b.right + 60, clientY: b.top + 60 }; }, send = (type, more) => (type === 'pointerdown' ? input : me.d.body).dispatchEvent(new me.w.PointerEvent(type, { bubbles: true, composed: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, ...more }));
  send('pointerdown', {}); await pause(40);
  for (const value of ['3', '4']) { input.value = value; input.dispatchEvent(new me.w.Event('input', { bubbles: true })); await pause(40); }
  const pulled = shown(), size = me.runtime.getCompanion('bit').size;
  send('pointerup', at(input)); await pause(80);
  check('pulled, they stay until it’s let go of', { size, after: me.asks.scene }, size === 2 && JSON.parse(pulled).scene === 'line' && shown() === alone);
  undo(me); await until(() => me.runtime.getCompanion('bit').size === 0, 'the size it had');
  check('one pull is one Undo', told(me), told(me) === say('frame.undone', { what: say('frame.of', { name: 'Bit', what: STRINGS.size }) }) && me.on('size').value === '2');
  // With the keyboard: as long as it is there.
  me.on('size').focus(); me.key('ArrowRight', {}, me.on('size')); await pause(60);
  const typed = me.asks.scene;
  me.on('tab:looks').focus(); await pause(60);
  check('with the keyboard it’s the same', `${typed}, then ${me.asks.scene}`, typed === 'line' && me.asks.scene === 'close');
  const input2 = me.on('size'), own = input2.value;
  me.runtime.setCompanion('clawd', { size: 0 });
  me.runtime.setOptions({ size: 7 }); await pause(80);
  check('everyone’s size is another one while its own is open: that stays, and the list says what is so', [me.on('size').value, me.on('kind:size').textContent], me.on('size') === input2 && input2.value === own && me.runtime.getCompanion('bit').size === Number(own) - 2);
  me.runtime.setOptions({ size: 5 }); me.runtime.setCompanion('bit', { size: 0 }); await pause(40);
  await me.kind('skin');
});

await part('what is hard to see', async () => {
  await me.kind('skin');
  const wrong = [];
  for (const theme of ['light', 'dark']) {
    me.runtime.setPreference('panel.theme', theme); me.panel.refresh(); await pause(80);
    for (const key of ['white', 'black', 'yellow']) {
      const dot = me.on(`skin:${key}`).querySelector('i'), edge = me.w.getComputedStyle(dot).boxShadow, [r, g, b, a = 1] = edge.match(/rgba?\(([^)]*)\)/)?.[1].split(',').map(Number) ?? [];
      if (edge.split('px, ').length !== 4 || !(a > 0.3) || (r + g + b > 384) !== (theme === 'dark')) wrong.push(`${key} in ${theme}: ${edge}`);
    }
  }
  me.runtime.setPreference('panel.theme', 'system'); me.panel.refresh(); await pause(40);
  check('a white dot on white and a black one on black have an edge against it', wrong, !wrong.length);
});

await part('icons', async () => {
  const wrong = me.all('.ic svg').filter(node => me.seen(node) && !node.querySelector('[shape-rendering="crispEdges"]')).map(node => node.closest('[data-focus]')?.dataset.focus ?? node.parentElement.className);
  check('every icon is made of pixels, also in what is drawn by the parts that today’s menu has, too', wrong, !!me.on('recolor').querySelector('.ic svg') && !wrong.length);
});

// ---------- the list, and the kind that is open ----------
const boxOf = el => { const { left, top, right, bottom } = el.getBoundingClientRect(); return [left, top, right, bottom].map(Math.round); };
const KINDS = me => me.all('.of-looks [role="tab"]').map(el => el.dataset.focus.slice(5));
await part('the list', async () => {
  me.close(); me = await listens(await openFresh());
  await flies(me, 'clawd'); await pause(100);
  const around = () => ['.stage', '.tabs', '.of-looks', '.of-looks [role="tab"]:last-child'].map(one => boxOf(me.one(one)).join()).join(' '), before = around(), kinds = KINDS(me), wrong = [], groups = {};
  for (const kind of [...kinds.slice(1), kinds[0]]) {
    await me.kind(kind); await pause(40);
    const open = me.all('.kind'), panel = open[0];
    groups[kind] = me.all('.kind [data-focus]').length;
    if (open.length !== 1 || panel.getAttribute('role') !== 'tabpanel' || !panel.classList.contains(kind)) wrong.push(`${kind}: ${open.map(one => one.className)}`);
    if (panel.getAttribute('aria-label') !== me.on(`kind:${kind}`).querySelector('b').textContent) wrong.push(`${kind}: the panel is called ${panel.getAttribute('aria-label')}`);
    if (around() !== before) wrong.push(`${kind}: ${before} became ${around()}`);
    for (const its of me.all('.at-side > *')) if (boxOf(its)[2] > boxOf(panel)[0]) wrong.push(`${kind}: “${its.textContent.slice(0, 24)}” lies on it`);
    if (me.focus() !== `kind:${kind}`) wrong.push(`${kind}: the focus is on ${me.focus()}`);
  }
  check('one kind is open beside it, and going to another one moves nothing around it', wrong.length ? wrong : groups, !wrong.length && kinds.join() === 'skin,hat,clothes,size,parachute' && Object.values(groups).every(count => count > 0));
  for (const [kind, key] of [['skin', 'skin:gold'], ['hat', 'hat:crown'], ['clothes', 'clothes:cape'], ['parachute', 'chute:gold'], ['parachute', 'pattern:stripes']]) {
    await me.kind(kind);
    if (!me.on(key)) { wrong.push(`there is no ${key}`); continue; }
    const name = me.on(key).getAttribute('aria-label');
    await me.click(key); await pause(60);
    const says = me.on(`kind:${kind}`).querySelector('small span').textContent;
    if (!says.toLowerCase().includes(name.toLowerCase())) wrong.push(`${key}: the list says ${says}, not ${name}`);
    if (around() !== before) wrong.push(`${key}: ${before} became ${around()}`);
  }
  check('it says what is worn as soon as that is pressed, and stays exactly where it is', wrong.length ? wrong : KINDS(me).map(kind => me.on(`kind:${kind}`).getAttribute('aria-label')), !wrong.length);
  // Only what is chosen has a field and a frame.
  const plates = [];
  for (const kind of ['skin', 'hat', 'clothes', 'parachute']) {
    await me.kind(kind);
    for (const el of me.all('.kind .choice')) { const look = me.w.getComputedStyle(el), bare = look.getPropertyValue('--fill').trim() === 'transparent'; if (el.classList.contains('on') === bare) plates.push(`${el.dataset.focus}: ${look.getPropertyValue('--fill')}`); }
  }
  check('only what is chosen has a field', plates, !plates.length);
});

await part('the list with the keyboard', async () => {
  const open = () => KINDS(me).filter(kind => me.on(`kind:${kind}`).getAttribute('aria-selected') === 'true').join(), press = key => { me.key(key); return `${key}: ${open()}, ${me.focus()}`; };
  await me.kind('skin'); me.on('kind:skin').focus();
  const seen = [press('ArrowDown'), press('ArrowRight'), press('End'), press('ArrowDown'), press('Home'), press('ArrowUp')], stops = me.all('.of-looks [tabindex="0"]').length;
  check('upright, the arrows up and down go through it and open what they reach; it’s one stop for the Tab key', seen, seen.join('; ') === 'ArrowDown: hat, kind:hat; ArrowRight: hat, kind:hat; End: parachute, kind:parachute; ArrowDown: parachute, kind:parachute; Home: skin, kind:skin; ArrowUp: skin, kind:skin' && stops === 1);
  me.close(); me = await listens(await openFresh([760, 532]));
  me.panel.choose('clawd'); await pause(80);
  const ways = {};
  for (const dir of ['ltr', 'rtl']) {
    menu(me).dir = dir;
    await me.kind('skin'); me.on('kind:skin').focus();
    ways[dir] = [press(dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'), press('ArrowDown'), press(dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft')];
  }
  menu(me).dir = '';
  // Undo opens the kind it has changed: whoever is in the list goes on from there, and nobody else is taken anywhere.
  me.runtime.setCompanion('clawd', { outfit: { head: 'none' } });
  await me.kind('hat'); await me.click('hat:crown'); me.on('kind:hat').focus(); press('End');
  const from = me.focus();
  undo(me); await until(() => open() === 'hat', 'the hats').catch(() => {}); await pause(40);
  const at = [from, open(), me.focus()], next = press('ArrowRight');
  undo(me, { shiftKey: true }); await until(() => told(me).startsWith('Redone'), 'the crown again').catch(() => {});
  await me.kind('size'); me.on('tab:looks').focus();
  undo(me); await until(() => open() === 'hat', 'the hats once more').catch(() => {}); await pause(40);
  check('Undo opens another kind: the focus goes with it when it was in the list, and else stays where it was', [at, next, open(), me.focus()], at.join() === 'kind:size,hat,kind:hat' && next.startsWith('ArrowRight: clothes') && open() === 'hat' && me.focus() === 'tab:looks');
  check('lying above, the arrows to the side do, in the direction it’s read', { ways, is: me.one('.of-looks').getAttribute('aria-orientation') }, me.one('.of-looks').getAttribute('aria-orientation') === 'horizontal' && Object.values(ways).every(way => way.map(one => one.split(': ')[1]).join() === 'hat, kind:hat,hat, kind:hat,skin, kind:skin'));
});

// The letters twice as large: whoever has set them so in the browser.
const twice = me => me.d.head.append(Object.assign(me.d.createElement('style'), { textContent: '.companions-menu.companions-look { --text: 28px; --text-mid: 26px; --text-small: 24px; --text-head: 30px; }' }));
await part('the list where there is little room', async () => {
  const wrong = [], ways = {};
  for (const [size, isTwice] of [[[1040, 752], false], [[1040, 752], true], [[760, 532], false], [[760, 532], true], [[699, 600], false], [[360, 640], false], [[360, 640], true]]) for (const dir of ['ltr', 'rtl']) {
    me.close(); me = await listens(await openFresh(size));
    if (isTwice) twice(me);
    menu(me).dir = dir;
    me.runtime.setCompanion('clawd', { outfit: { head: 'crown' } });
    me.panel.choose('clawd'); await pause(120); me.panel.refresh(); await pause(80);
    const where = `${size.join(' x ')}${isTwice ? ', letters twice as large' : ''}, ${dir}`, body = me.one('.body');
    ways[where] = me.one('.of-looks').getAttribute('aria-orientation');
    for (const tab of me.all('.tabs [role="tab"]')) if (tab.scrollHeight > tab.clientHeight + 1) wrong.push(`${where}: “${tab.textContent}” is ${tab.scrollHeight} high in a tab of ${tab.clientHeight}`);
    for (const kind of KINDS(me)) {
      await me.kind(kind); await pause(20);
      const pane = body.getBoundingClientRect(), begins = el => el.getBoundingClientRect()[dir === 'rtl' ? 'right' : 'left'];
      for (const worn of me.all('.of-looks bdi')) if (Math.abs(begins(worn) - begins(worn.closest('small'))) > 1.5) wrong.push(`${where}, ${kind}: “${worn.textContent}” isn’t under its title`);
      if (body.scrollWidth > body.clientWidth + 1) wrong.push(`${where}, ${kind}: ${body.scrollWidth} wide in ${body.clientWidth}`);
      for (const el of [...me.all('.of-looks [role="tab"], .of-looks b, .of-looks small > span, .kind > *, .kind button, .kind small')]) {
        const b = el.getBoundingClientRect();
        if (b.width && (b.left < pane.left - 0.5 || b.right > pane.right + 0.5)) wrong.push(`${where}, ${kind}: ${el.dataset.focus ?? el.className} “${el.textContent.slice(0, 20)}” from ${Math.round(b.left)} to ${Math.round(b.right)}`);
        if (el.matches('b, small, small > span') && el.scrollWidth > el.clientWidth + 1 && el.clientWidth) wrong.push(`${where}, ${kind}: “${el.textContent}” is cut off`);
      }
    }
    me.runtime.setCompanion('clawd', { outfit: { head: 'none' } });
  }
  check('nothing is cut off or goes on sideways, with whatever is open', wrong.length ? wrong.slice(0, 8) : ways, !wrong.length);
  check('beside it where there is room, else above it', ways, ways['1040 x 752, ltr'] === 'vertical' && ['1040 x 752, letters twice as large, ltr', '760 x 532, ltr', '699 x 600, ltr', '360 x 640, ltr'].every(where => ways[where] === 'horizontal'));
  // (German has long words. Everything that is written beside the list, also in the coloring at each of its steps, and the button for a copy.)
  for (const size of [[760, 532], [360, 640]]) {
    me.close(); me = await listens(await openFresh(size)); twice(me);
    me.panel.hide(); await pause(40); me.panel.show();         // (Chrome only looks at a container again, in the letters it has, when that is another size)
    me.runtime.setOptions({ language: 'de' }); await until(() => menu(me).lang === 'de', 'German');
    const { id: nova } = await me.made.addSkin(await encodePng(TEST_SKINS.gardener.draw()), 'Nova.png');
    // (What is there for screen readers only has one dot of room, and nobody sees it.)
    const boxes = () => [...me.all('.kind button, .kind p:not(.heard), .kind small, .looks .copy')].filter(el => el.getClientRects().length).map(el => [el, el.getBoundingClientRect()]);
    function look(where) {
      const body = me.one('.page > .body'), pane = body.getBoundingClientRect(), all = boxes(), name = el => `“${el.textContent.trim().slice(0, 24)}”`;
      for (const [el, b] of all) {
        const range = me.d.createRange(); range.selectNodeContents(el);
        const words = range.getBoundingClientRect(), its = el.closest('button')?.getBoundingClientRect() ?? b;
        if (b.left < pane.left - 0.5 || b.right > pane.left + body.clientWidth + 0.5) wrong.push(`${where}: ${name(el)} from ${Math.round(b.left - pane.left)} to ${Math.round(b.right - pane.left)} of ${body.clientWidth}`);
        if (words.left < its.left - 1 || words.right > its.right + 1) wrong.push(`${where}: ${name(el)} sticks out of its button`);
        for (const [other, c] of all) if (el !== other && !el.contains(other) && !other.contains(el) && Math.min(b.right, c.right) - Math.max(b.left, c.left) > 2 && c.top >= b.top && b.bottom - c.top > 2) wrong.push(`${where}: ${name(el)} lies over ${name(other)}`);
      }
    }
    wrong.length = 0;
    for (const id of ['bit', nova]) {
      me.runtime.setCompanion(id, { skin: 'gold', paint: {} });
      me.panel.choose(id); await pause(120);
      for (const kind of KINDS(me)) {
        await me.kind(kind); await pause(30);
        look(`${size.join(' x ')}, ${id === nova ? 'Nova' : id}, ${kind}`);
        if (!me.on('recolor')) continue;
        await me.click('recolor'); await until(() => me.on('recolor:pick'), 'the pictures');
        for (const key of ['Home', 'ArrowRight', 'ArrowRight', 'Enter', 'End', 'Enter']) { me.key(key, {}, me.on('recolor:pick')); await pause(20); look(`${size.join(' x ')}, ${id === nova ? 'Nova' : id}, its colors, “${me.one('.recolor-says').textContent}”`); }
      }
    }
    check(`${size.join(' x ')}, letters twice as large, in German: every word is in its button, and nothing lies over anything`, wrong.length ? [...new Set(wrong)].slice(0, 8) : 'all of them', !wrong.length);
    await me.made.remove(nova);
  }
  // Scrolled down, the list above is still there, and what the keyboard reaches isn't behind it.
  me.close(); me = await listens(await openFresh([360, 640]));
  me.panel.choose('clawd'); await pause(80);
  // (Of a dot its edge counts, too: a shadow around it.)
  const edge = me.one('.marks .dot i'), reach = Math.max(...[...getComputedStyle(edge).boxShadow.matchAll(/(-?[\d.]+)px/g)].map(([, n]) => Math.abs(n))), ends = [me.one('.of-looks'), edge].map(el => el.getBoundingClientRect().left);
  check('what goes by under it when somebody scrolls is never seen beside it', { list: ends[0], dot: ends[1], reach }, reach === 2 && ends[0] <= ends[1] - reach);
  await me.kind('clothes');
  const list = me.one('.of-looks'), body = me.one('.body'), top = () => Math.round(list.getBoundingClientRect().top - body.getBoundingClientRect().top), hidden = [], those = me.all('.kind .choice');
  body.scrollTop = body.scrollHeight; await pause(60);
  const at = top(), far = body.scrollTop;
  those.at(-1).focus({ preventScroll: true });
  for (let n = 0; n < those.length; n++) { me.key('ArrowLeft'); await pause(5); const el = me.d.activeElement; if (el.getBoundingClientRect().top < list.getBoundingClientRect().bottom - 0.5) hidden.push(el.dataset.focus); }
  check('scrolled down it’s still there, and what the arrows reach is never behind it', { top: at, scrolled: far, hidden }, at === 0 && far > 20 && !hidden.length && me.focus() === 'clothes:none');
});

await part('the list in a low window', async () => {
  me.close(); me = await listens(await openFresh([360, 420])); twice(me);
  const { id: nova } = await me.made.addSkin(await encodePng(TEST_SKINS.gardener.draw()), 'Nova.png');
  me.panel.choose(nova); await pause(120);
  const pane = () => me.one('.body').getBoundingClientRect(), wrong = [], ways = [];
  me.on('kind:skin').focus();
  for (const key of ['End', 'ArrowLeft', 'Home', 'End']) {
    me.key(key); await pause(60);
    const b = me.d.activeElement.getBoundingClientRect(), { top, bottom } = pane();
    ways.push(`${key}: ${me.focus()}`);
    if (b.top < top - 0.5 || b.bottom > bottom + 0.5) wrong.push(`${key}: ${me.focus()} from ${Math.round(b.top)} to ${Math.round(b.bottom)}, the page from ${Math.round(top)} to ${Math.round(bottom)}`);
  }
  const { scrollHeight, clientHeight } = me.one('.body');
  check('the kind that the keyboard opens is in view', { wrong, ways, scrollHeight, clientHeight }, !wrong.length && ways.at(-1) === 'End: kind:made' && scrollHeight > clientHeight + 40);
  await me.made.remove(nova);
});

await part('ways to a kind', async () => {
  me.close(); me = await listens(await openFresh());
  me.runtime.setOptions({ companions: ['bit', 'clawd'] });
  me.panel.choose('clawd'); await pause(60);
  const open = () => KINDS(me).find(kind => me.on(`kind:${kind}`).getAttribute('aria-selected') === 'true') ?? 'nothing';
  await me.click('hat:crown'); await me.kind('size');
  undo(me); await until(() => told(me).startsWith('Undone'), 'the Undo');
  const undone = [open(), me.on('hat:none')?.getAttribute('aria-pressed')];
  await me.kind('clothes');
  undo(me, { shiftKey: true }); await until(() => told(me).startsWith('Redone'), 'the Redo');
  check('Undo and Redo open the kind they have changed', [undone, open(), me.on('hat:crown')?.getAttribute('aria-pressed')], undone.join() === 'hat,true' && open() === 'hat' && me.on('hat:crown').getAttribute('aria-pressed') === 'true');
  await me.click('add');
  const field = me.on('find');
  field.focus(); field.value = 'hoodie'; field.dispatchEvent(new me.w.Event('input', { bubbles: true })); await pause(80);
  await me.click('add:clawd');
  const found = open();
  await me.click('back');
  const back = me.on('find').value;
  await me.click('add:clawd'); await me.kind('size'); await me.click('back'); await me.click('add:clawd');
  check('a search that found one by its clothes opens them on its page, and Back leads to the search', [found, back, open()], found === 'clothes' && back === 'hoodie' && open() === 'clothes');
  const bare = Object.keys(me.runtime.inspect.all).find(id => !me.runtime.inspect.all[id].design.outfits?.includes('body'));
  me.panel.choose(bare); await pause(60);
  const there = [KINDS(me).includes('clothes'), open()];
  me.panel.choose('clawd'); await pause(60);
  check('another companion’s page has the same kind open, and where there is none of it its skins', [bare, ...there, open()], !there[0] && there[1] === 'skin' && open() === 'clothes');
  me.runtime.setCompanion('clawd', { outfit: { head: 'none' } });
});

await part('names, in every size and both directions', async () => {
  const wrong = [];
  let names = 0;
  for (const size of [[1040, 752], [760, 532], [360, 640]]) for (const dir of ['ltr', 'rtl']) for (const how of ['dots', 'pictures']) {
    me.close(); me = await listens(await openFresh(size));
    menu(me).dir = dir;
    (await me.w.eval("import('/ui/theme.js')")).saveLook(me.runtime, 'dots', how);
    me.panel.choose('chrome'); await pause(100);
    const page = me.one('.body'), where = `${size.join(' x ')}, ${dir}, ${how}`;
    for (const kind of KINDS(me)) {
      await me.kind(kind);
      const pane = page.getBoundingClientRect();
      for (const el of me.all('.kind .choice')) {
        const name = el.querySelector('small');
        if (!name) continue;
        const b = name.getBoundingClientRect(), its = el.getBoundingClientRect();
        names++;
        if (!me.seen(name) || b.left < pane.left - 0.5 || b.right > pane.right + 0.5 || b.left < its.left - 0.5 || b.right > its.right + 0.5 || b.bottom > its.bottom + 0.5) wrong.push(`${where}: “${name.textContent}” at ${Math.round(b.left)} to ${Math.round(b.right)}`);
      }
      // (A dot's stands beside the heading while the pointer is on it.)
      for (const key of kind === 'skin' && how === 'dots' ? ['skin:blue', 'skin:white'] : []) {
        on(me, key, 'pointerenter'); await until(() => me.one('.kind h3 span'), `the name of ${key}`);
        const name = me.one('.kind h3 span'), b = name?.getBoundingClientRect();
        names++;
        if (!me.seen(name) || b.left < pane.left - 0.5 || b.right > pane.right + 0.5) wrong.push(`${where}: the name of ${key} isn’t seen`);
        leaves(me, key); await until(() => !me.one('.kind h3 span'), 'it to go');
      }
    }
  }
  check('each name is there and stands under its picture, within the page', wrong.length ? wrong.slice(0, 8) : `${names} names`, !wrong.length && names > 300);
});

// ---------- what somebody made ----------
let sunset = null, moss = null, kept = null;
await part('their own skins', async () => {
  me.close(); me = await listens(await openFresh([760, 532]));
  sunset = await skinFor(me, 'bit', 'Sunset', RED); moss = await skinFor(me, 'bit', 'Moss', BLUE);
  me.panel.choose('bit'); await until(() => me.on(`own:${moss}`), 'both of them');
  kept = keptOf();
  const heights = [];
  for (const key of [`own:${sunset}`, 'skin:gold', `own:${moss}`, 'skin:original', `own:${sunset}`]) { await me.click(key); await until(() => me.on(key).classList.contains('on'), key); heights.push(me.one('.body').scrollHeight); }
  check('one is put on like any other, its line comes and goes, and nothing below moves', heights, new Set(heights).size === 1 && me.one('.drafts .draft-name').textContent.startsWith('Sunset'));
  on(me, `own:${moss}`, 'pointerenter'); await pause(260);
  const worn = me.runtime.getCompanion('bit').skin;
  leaves(me, `own:${moss}`); await pause(260);
  check('tried on, it isn’t worn', worn === sunset, worn === sunset && me.runtime.getCompanion('bit').skin === sunset);
  undo(me); await until(() => me.runtime.getCompanion('bit').skin === 'original', 'the one before');
  undo(me, { shiftKey: true }); await until(() => me.runtime.getCompanion('bit').skin === sunset, 'Sunset');
  check('Undo and Redo go to it and from it', told(me), told(me) === say('frame.redone', { what: say('frame.of', { name: 'Bit', what: 'Sunset' }) }));
  check('none of this has touched what is kept of them', keptOf() === kept, keptOf() === kept);
});

await part('leaving a tab while its editor opens', async () => {
  for (const [source, button, tab] of [[me.skins, `skin:change:bit:${sunset}`, 'moves'], [me.animations, 'moves:new:walk', 'looks']]) {
    const { open } = source;
    let release;
    source.open = async (...args) => {
      const answer = await open(...args);
      return new Promise(done => { release = () => done(answer); });
    };
    await me.click(button);
    if (source === me.animations) await me.click(me.one('.pop button'));
    await until(() => release, 'the editor to be ready');
    source.open = open;
    await me.click(`tab:${tab}`);
    release();
    await pause(60);
    check(`a late answer leaves ${tab} open`, me.focus(), !me.editor() && me.on(`tab:${tab}`).getAttribute('aria-selected') === 'true');
  }
});

await part('leaving a kind while its editor opens', async () => {
  const { open } = me.skins, open1 = () => KINDS(me).find(kind => me.on(`kind:${kind}`).getAttribute('aria-selected') === 'true');
  // Presses a button that opens an editor, does something else while its file is read, and only then the file is there. goes(): to the skins.
  async function meanwhile(button, does, goes = () => me.kind('skin')) {
    let release;
    me.skins.open = async (...args) => { const answer = await open(...args); return new Promise(done => { release = () => done(answer); }); };
    await goes(); await me.click(button); await until(() => release, 'the editor to be ready');
    me.skins.open = open;
    await does(); release(); await pause(80);
    return [button.split(':')[1], !!me.editor(), open1()].join();
  }
  me.panel.choose('bit'); await pause(60);
  const seen = [await meanwhile('skins:make', () => me.click('kind:hat')), await meanwhile(`skin:change:bit:${sunset}`, () => me.click('kind:size'))];
  await me.kind('hat'); await me.click('hat:crown');
  seen.push(await meanwhile('skins:make', async () => { undo(me); await until(() => open1() === 'hat', 'the hats'); }));
  check('a late answer leaves the other kind open, also when Undo has opened it', seen, seen.join(' ') === 'make,false,hat change,false,size make,false,hat');
  // Its parachute is switched off elsewhere while that is open, so its skins are there, and switched on again while an editor opens.
  const flyer = await flies(me, 'bit'), uses = on => me.runtime.setCompanion(flyer, { does: { parachute: on } });
  const back = await meanwhile('skins:make', async () => { uses(true); await until(() => open1() === 'parachute', 'its parachute'); }, async () => { await me.kind('parachute'); uses(false); await until(() => open1() === 'skin', 'its skins'); });
  me.panel.choose('bit'); await pause(60);
  check('and so it does when a kind that was gone is there again', back, back === 'make,false,parachute');
  const same = await meanwhile('skins:make', () => me.click('kind:skin'));
  check('a press on the kind that is open anyway changes nothing: the editor comes', same, same.startsWith('make,true'));
  await me.click('back'); await me.gone();
});

await part('deleted, with another page and another window open', async () => {
  const other = window.__companion;
  await until(() => other.skins.list('bit').skins.length === 2, 'both in the other window');
  await me.click(`skin:delete:bit:${sunset}`); await until(() => !me.on(`own:${sunset}`), 'it to go');
  check('it’s gone, its line has its Undo, and the other one is untouched', me.one(':not(.own-colors) > .drafts').textContent, me.one(':not(.own-colors) > .drafts').textContent.includes(say('made.deleted', { name: 'Sunset' })) && !!me.on(`own:${moss}`) && keptOf() !== kept);
  me.panel.choose('clawd'); await pause(60);
  me.runtime.setCompanion('clawd', { skin: 'gold' }); await pause(40);
  me.on('tab:looks').focus();
  undo(me); await until(() => me.skins.list('bit').skins.length === 2, 'it is back').catch(() => {});
  check('⌘Z on another companion’s page brings it back as it was, and stays on that page', { title: me.title(), told: told(me) }, me.title() === 'Clawd' && keptOf() === kept && me.runtime.getCompanion('bit').skin === sunset && me.runtime.getCompanion('clawd').skin === 'gold' && told(me) === say('frame.undone', { what: say('frame.delete', { name: 'Sunset' }) }));
  await until(() => other.skins.list('bit').skins.length === 2, 'it in the other window').catch(() => {});
  check('the other window has it, too', other.skins.list('bit').skins.map(({ name }) => name), other.skins.list('bit').skins.length === 2);
  undo(me, { shiftKey: true }); await until(() => told(me) === say('frame.nothingToRedo'), 'the answer').catch(() => {}); await pause(300);
  check('Redo doesn’t take it away again, in neither', told(me), told(me) === say('frame.nothingToRedo') && keptOf() === kept && [me, other].every(one => one.skins.list('bit').skins.length === 2));
  me.panel.choose('bit'); await until(() => me.on(`skin:delete:bit:${sunset}`), 'its line'); await me.click(`skin:delete:bit:${sunset}`);
  await until(() => other.skins.list('bit').skins.length === 1, 'it to go in both').catch(() => {});
  const left = other.skins.list('bit').skins.map(({ name }) => name);
  await other.drafts.restoreDeleted((await other.drafts.deleted()).rows.find(row => row.id === sunset && row.rev !== null)); await until(() => me.skins.list('bit').skins.length === 2, 'it back from there');
  undo(me); await pause(300);
  check('deleted once more it goes in both; brought back over there, Undo doesn’t do it twice', { left, now: me.skins.list('bit').skins.map(({ name }) => name), told: told(me) }, left.join() === 'Moss' && keptOf() === kept);
  undo(me, { shiftKey: true }); await until(() => me.runtime.getCompanion('bit').skin === sunset, 'Sunset on again').catch(() => {});
  me.runtime.setCompanion('clawd', { skin: 'original' });
});

await part('one that somebody made', async () => {
  const source = paint(paint(emptySource('noLegs', 16, 16), 'front', Array.from({ length: 64 }, (_, i) => [4 + i % 8, 4 + Math.floor(i / 8)]), BLUE), 'front', [[6, 6], [6, 7], [9, 6], [9, 7]], '#1b2a40'), luma = newMadeId();
  await me.drafts.keep(luma, source, 'Luma');
  await me.drafts.use(luma, { design: build(source, { name: 'Luma' }).design, source, name: 'Luma' });
  me.panel.choose(luma); await pause(60);
  await me.kind('made'); await until(() => me.on('made:name'), 'its card');
  check('its card is a kind of its own, and it can be changed; one of ours has neither, and offers a copy', me.on('made:edit').textContent, !!me.on('made:edit') && !me.on('made:copy'));
  const field = me.on('made:name');
  field.focus(); field.value = 'Lumi'; field.dispatchEvent(new me.w.Event('input', { bubbles: true }));
  me.runtime.setCompanion(luma, { skin: 'gold' }); me.runtime.setOptions({ size: 6 }); await pause(80);
  check('what is typed as its name stays while something else changes', field.value, me.on('made:name') === field && me.d.activeElement === field && field.value === 'Lumi');
  me.key('Enter', {}, field); await until(() => me.title() === 'Lumi', 'its new name');
  me.runtime.setOptions({ size: 5 });
  // Its next name finds no room, and somebody has gone on right after typing it: to another companion, then to another kind of its looks.
  const { change } = me.made, no = STRINGS['made.no.write-failed'], above = [];
  me.made.change = async () => ({ refused: { code: 'write-failed', text: no } });
  for (const to of ['roster:bit', 'kind:skin']) {
    const field = me.on('made:name');
    field.focus(); field.value = 'Lumo'; field.dispatchEvent(new me.w.Event('input', { bubbles: true }));
    await me.click(to); await until(() => me.notices().length, 'why it kept its name');
    above.push(...me.notices());
    await me.click('notice:0');
    if (to === 'roster:bit') { me.panel.choose(luma); await pause(60); }
    await me.kind('made'); await until(() => me.on('made:name'), 'its card');
  }
  me.key('Escape', {}, me.on('made:name'));
  me.made.change = change;
  check('a name that finds no room is said above the menu when its card isn’t open any more', above, me.title() === 'Lumi' && above.length === 2 && above.every(text => text === `Lumi: ${no}`));
  const its = keptOf();
  await me.click('made:edit'); await until(() => me.editor(), 'the editor'); await me.click('back'); await me.gone();
  check('into the editor and back leads to its page, and changes nothing', me.title(), me.title() === 'Lumi' && keptOf() === its);
  const { get, drawing } = me.made, newer = its => its && { ...its, locked: true };
  Object.assign(me.made, { get: id => newer(get(id)), drawing: id => newer(drawing(id)) });
  me.panel.refresh(); await pause(60);
  const says = me.on('made:delete').closest('.card').textContent;
  check('made by a newer version of the app: it’s there, says so, and can’t be changed', says, me.title() === 'Lumi' && says.includes(STRINGS['made.no.newer']) && !me.on('made:edit') && !me.on('made:name') && !!me.on('made:save'));
  Object.assign(me.made, { get, drawing });
  me.panel.choose('bit'); await until(() => me.on('made:copy'), 'the way to a copy');
  const bare = !me.on('made:edit');
  await me.click('made:copy'); await until(() => me.editor(), 'the editor'); await me.click('back'); await me.gone();
  check('a copy of one of ours is begun from its page, and Back leads there again', me.title(), bare && me.title() === 'Bit');
  await me.made.remove(luma);
  // How high somebody stands in a small picture, in points. (A few of a player skin's suits are much taller than it is.)
  const { id: nova } = await me.made.addSkin(await encodePng(TEST_SKINS.gardener.draw()), 'Nova.png');
  me.panel.choose(nova); await pause(60);
  await me.kind('clothes'); await until(() => me.on('clothes:thornarmor'), 'its suits');
  const high = key => { const canvas = me.on(key).querySelector('canvas'), { data } = readPixels(canvas), rows = []; for (let i = 3; i < data.length; i += 4) if (data[i]) rows.push(Math.floor(i / 4 / canvas.width)); return rows.length ? (rows.at(-1) - rows[0] + 1) * canvas.clientHeight / canvas.height : 0; };
  const highs = {};
  for (const key of ['suit', 'cape', 'moonarmor', 'thornarmor']) {           // (one is drawn when it comes into view)
    me.on(`clothes:${key}`).scrollIntoView({ block: 'center' });
    await until(() => high(`clothes:${key}`), `the picture of ${key}`);
    highs[key] = Math.round(high(`clothes:${key}`));
  }
  await me.kind('made');
  check('a tall suit in the row doesn’t make the others tiny', highs, highs.suit >= 30 && highs.cape >= 30 && highs.thornarmor > highs.suit);
  for (const dir of ['ltr', 'rtl']) {
    menu(me).dir = dir;
    const arms = () => me.made.get(nova).source.arms, seen = [];
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']) {
      const before = arms(), button = me.on(`made:arms:${before}`);
      button.focus(); me.key(key, {}, button);
      await until(() => arms() !== before, 'the next arms');
      seen.push(arms());
    }
    check(`the arms follow both arrows in ${dir}`, seen, seen.join() === (dir === 'rtl' ? 'slim,wide,auto,wide,slim,auto' : 'wide,slim,auto,slim,wide,auto'));
  }
  menu(me).dir = '';
  // Taken away over there while its clothes are open here.
  const problems = [], other = window.__companion;
  me.w.addEventListener('error', event => problems.push(event.message));
  await me.kind('clothes');
  await until(() => other.made.isMade(nova), 'it in the other window');
  await other.made.remove(nova);
  await until(() => me.title() !== 'Nova', 'its page to go');
  const gone = me.title();
  me.panel.choose('clawd'); await pause(60);
  check('one that is taken away while its clothes are open: its page goes, and the next one opens as ever', { gone, then: me.title(), open: KINDS(me).filter(kind => me.on(`kind:${kind}`).getAttribute('aria-selected') === 'true'), problems },
    !me.runtime.inspect.all[nova] && me.title() === 'Clawd' && !!me.one('.kind .choice') && !problems.length);
});

await part('in the end', async () => {
  me.close(); me = await openWindow();
  me.panel.choose('bit'); await until(() => me.on(`own:${moss}`), 'the skins');
  const now = me.skins.list('bit').skins.map(({ name }) => name).sort();
  check('opened anew, everything of theirs is there as it was', now, now.join() === 'Moss,Sunset' && me.runtime.getCompanion('bit').skin === sunset);
  for (const id of [sunset, moss]) await me.skins.remove('bit', id);
  const { w, panel } = me, errors = [], listen = w.addEventListener.bind(w);
  listen('error', event => errors.push(event.message));
  let release;
  w.addEventListener = (type, fn, options) => {
    if (type === 'pointerup') release = options?.signal;
    listen(type, fn, options);
  };
  for (const leave of ['openApp', 'destroy']) {
    panel.choose('bit');
    await me.kind('size');
    release = null;
    on(me, 'size', 'pointerdown');
    panel[leave]();
    const ended = release?.aborted;
    w.dispatchEvent(new w.PointerEvent('pointerup'));
    check(`leaving during a pull removes the release listener (${leave})`, [ended, errors], ended && !errors.length);
  }
  me.close();
});
return JSON.stringify(results);
