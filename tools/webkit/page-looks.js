// page-looks: 41 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): the looks of one companion, the first tab of its page: what is tried
// on, what is pressed, how large it is, and what somebody made themselves, which must never get lost. What stands around it is
// page-frame.js; a person's own skins from the first stroke on are menu-skins.js, what takes a color menu-colors.js.
// Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js'), { newMadeId } = await import('/engine/made-file.js'), { emptySource, paint } = await import('/maker/source.js'), { build } = await import('/maker/plans/free.js');
const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs');
const { openColoring } = await import('/maker/coloring.js'), { check, menu, openFresh, openWindow, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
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
const leaves = (me, key) => me.on(key).closest('.choices').dispatchEvent(new me.w.PointerEvent('pointerleave', { pointerType: 'mouse' }));
const told = me => me.one('.told').textContent, undo = (me, more = {}) => me.key('z', { metaKey: true, ...more }), set = (me, id = 'bit') => JSON.stringify(me.runtime.getCompanion(id));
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
  for (const [key, what] of [['skin:gold', 'gold'], ['skin:blue', 'blue'], ['hat:crown', 'a crown'], ['clothes:none', 'nothing on']]) {
    on(me, key, 'pointerenter'); await pause(260);
    if (set(me, 'clawd') !== before) wrong.push(`${what} was saved`);
    if (me.asks.scene !== 'close') wrong.push(`${what}: ${me.asks.scene}`);
    const name = me.on(key).querySelector('small');
    seen[what] = name ? me.w.getComputedStyle(name).display : 'no name';
    leaves(me, key); await pause(260);
  }
  check('skins, a hat and clothes: nothing of it is saved', wrong.length ? wrong : seen, !wrong.length && JSON.stringify({ ...localStorage }) === kept);
  const none = me.on('hat:none');
  check('“None” is a word and has no picture; the other hats have one', none.textContent, none.textContent === 'None' && !none.querySelector('canvas') && !!me.on('hat:crown').querySelector('canvas'));
  const word = none.querySelector('.none'), usual = none.offsetWidth;
  word.style.fontSize = '30px';
  const large = [usual, none.offsetWidth, word.scrollWidth - word.clientWidth];
  word.style.fontSize = '';
  check('it is as wide as the pictures, or as its word where the letters are large', large, usual === me.on('hat:crown').offsetWidth && large[1] > usual && large[2] <= 0);
  on(me, 'skin:gold', 'pointerenter'); await pause(260);
  await me.click('skin:blue'); on(me, 'skin:blue', 'pointerenter'); leaves(me, 'skin:blue'); await pause(300);
  check('what is pressed is what stays', me.runtime.getCompanion('clawd').skin, me.runtime.getCompanion('clawd').skin === 'blue' && me.on('skin:blue').getAttribute('aria-pressed') === 'true');
  undo(me); await until(() => set(me, 'clawd') === before, 'as it was');
  const flyer = Object.keys(me.runtime.inspect.all).find(id => { me.panel.choose(id); return me.one('[data-focus^="chute:"]'); });
  me.panel.choose(flyer); await pause(60);
  const color = me.runtime.getCompanion(flyer).parachute.color;
  me.on('chute:gold').scrollIntoView({ block: 'nearest' }); on(me, 'chute:gold', 'pointerenter'); await pause(260);
  const air = me.asks.scene;
  leaves(me, 'chute:gold'); await pause(300);
  check(`a parachute’s color is seen in the air, and saved no more than the rest (${flyer})`, `${air}, then ${me.asks.scene}`, air === 'chute' && me.asks.scene === 'close' && me.runtime.getCompanion(flyer).parachute.color === color);
});

await part('a press', async () => {
  me.close(); me = await listens(await openFresh([760, 532]));
  me.runtime.setCompanion('clawd', { skin: 'original', outfit: { head: 'none', body: 'none' } });
  me.panel.choose('clawd'); await pause(100);
  const body = () => me.one('.body'), wrong = [];
  for (const key of ['skin:gold', 'skin:blue', 'skin:original', 'hat:crown', 'hat:none', 'clothes:cape']) {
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
  check('takes effect at once, and the page’s height, where it’s scrolled to and the focus stay', wrong, !wrong.length);
  undo(me); await until(() => told(me), 'what was undone');
  check('it has its Undo, which says what it was', told(me), told(me).startsWith('Undone: Clawd: ') && me.on('clothes:none').getAttribute('aria-pressed') === 'true');
  undo(me, { shiftKey: true }); await until(() => me.on('clothes:cape').getAttribute('aria-pressed') === 'true', 'the cape');
  check('and its Redo', told(me), told(me).startsWith('Redone: Clawd: '));
  me.runtime.setCompanion('clawd', { outfit: { body: 'none' } });
});

await part('how large', async () => {
  me.close(); me = await listens(await openFresh());
  me.runtime.setOptions({ companions: ['bit', 'clawd'] });
  me.panel.choose('bit'); await pause(60);
  const slide = () => me.on('size').closest('.slider'), enter = type => slide().dispatchEvent(new me.w.PointerEvent(type, { pointerType: 'mouse' })), shown = () => JSON.stringify(me.asks);
  const alone = shown();
  const mark = slide().querySelector('.at').getBoundingClientRect();
  check('the size mark has room for a press', mark.height, mark.height >= (me.w.matchMedia('(pointer: coarse)').matches ? 40 : 24));
  enter('pointerenter'); await pause(20); enter('pointerleave'); await pause(200);
  const crossed = shown();
  enter('pointerenter'); await pause(200);
  const others = { ...me.asks };
  check('the pointer on it: the others stand beside it, to compare; one that only crosses it changes nothing', others, crossed === alone && others.scene === 'line' && others.front === 'bit' && others.cast.includes('clawd') && others.cast.includes('bit'));
  on(me, 'skin:gold', 'pointerenter'); await pause(60);
  check('gone on to a skin, they are gone', shown(), shown() === alone);
  leaves(me, 'skin:gold'); await pause(300);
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
  me.on('skin:original').focus(); await pause(60);
  check('with the keyboard it’s the same', `${typed}, then ${me.asks.scene}`, typed === 'line' && me.asks.scene === 'close');
});

await part('what is hard to see', async () => {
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

await part('names, in every size and both directions', async () => {
  const wrong = [];
  let names = 0;
  for (const size of [[1040, 752], [760, 532], [360, 640]]) for (const dir of ['ltr', 'rtl']) for (const how of ['dots', 'pictures']) {
    me.close(); me = await listens(await openFresh(size));
    menu(me).dir = dir;
    (await me.w.eval("import('/ui/theme.js')")).saveLook(me.runtime, 'dots', how);
    me.panel.choose('chrome'); await pause(100);
    const page = me.one('.body'), pane = page.getBoundingClientRect(), where = `${size.join(' x ')}, ${dir}, ${how}`;
    if (page.scrollWidth > page.clientWidth + 1 && dir === 'ltr') wrong.push(`${where}: the page is too wide`);
    for (const el of me.all('.choice')) {
      const name = el.querySelector('small');
      if (!name) continue;
      el.dispatchEvent(new me.w.PointerEvent('pointerenter', { pointerType: 'mouse' }));
      const b = name.getBoundingClientRect();
      names++;
      if (b.left < pane.left - 0.5 || b.right > pane.right + 0.5) wrong.push(`${where}: “${name.textContent}” at ${Math.round(b.left)} to ${Math.round(b.right)}`);
    }
  }
  check('each name stands within the page', wrong.length ? wrong.slice(0, 8) : `${names} names`, !wrong.length && names > 300);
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

await part('deleted, with another page and another window open', async () => {
  const other = window.__companion;
  await until(() => other.skins.list('bit').skins.length === 2, 'both in the other window');
  await me.click(`skin:delete:bit:${sunset}`); await until(() => !me.on(`own:${sunset}`), 'it to go');
  check('it’s gone, its line has its Undo, and the other one is untouched', me.one('.drafts').textContent, me.one('.drafts').textContent.includes(say('made.deleted', { name: 'Sunset' })) && !!me.on(`own:${moss}`) && keptOf() !== kept);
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
  me.panel.choose(luma); await until(() => me.on('made:name'), 'its page');
  check('it can be changed; one of ours has no such button, and offers a copy', me.on('made:edit').textContent, !!me.on('made:edit') && !me.on('made:copy'));
  const field = me.on('made:name');
  field.focus(); field.value = 'Lumi'; field.dispatchEvent(new me.w.Event('input', { bubbles: true }));
  me.runtime.setCompanion(luma, { skin: 'gold' }); me.runtime.setOptions({ size: 6 }); await pause(80);
  check('what is typed as its name stays while something else changes', field.value, me.on('made:name') === field && me.d.activeElement === field && field.value === 'Lumi');
  me.key('Enter', {}, field); await until(() => me.title() === 'Lumi', 'its new name');
  me.runtime.setOptions({ size: 5 });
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
  me.panel.choose(nova); await until(() => me.on('clothes:thornarmor'), 'its suits');
  me.on('clothes:suit').scrollIntoView({ block: 'center' });
  const high = key => { const canvas = me.on(key).querySelector('canvas'), { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height), rows = []; for (let i = 3; i < data.length; i += 4) if (data[i]) rows.push(Math.floor(i / 4 / canvas.width)); return rows.length ? (rows.at(-1) - rows[0] + 1) * canvas.clientHeight / canvas.height : 0; };
  await until(() => high('clothes:suit') && high('clothes:thornarmor'), 'their pictures');
  const highs = Object.fromEntries(['suit', 'cape', 'moonarmor', 'thornarmor'].map(key => [key, Math.round(high(`clothes:${key}`))]));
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
  await me.made.remove(nova);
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
