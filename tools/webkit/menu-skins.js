// Runs inside the preview (tools/check-menu.mjs): somebody makes a skin of their own for a companion on its page, leaves, goes on
// with it, puts it on, changes, renames, deletes it and brings it back, all through the events a person causes, in windows of their
// own (menu-window.js). In the new menu, and with --menu old in the one before, which is asked for the same (`its` says where that is).
// Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js'), { newMadeId } = await import('/engine/made-file.js'), { emptySource, paint } = await import('/maker/source.js'), { build } = await import('/maker/plans/free.js');
const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs');
const { createFigures } = await import('/maker/editor/figure.js'), { openColoring } = await import('/maker/coloring.js');
const { isNew } = await import('/preview/menu-here.js'), { check, menu, openWindow, part, pause, results, sourceOf, until } = await import('/tools/webkit/menu-window.js');
const RED = '#e5484d', BLUE = '#3db4f5', GREEN = '#96d35f', GOLD = '#ffd34e', ORANGE = '#f58f3c', ANY = 'my-000000000000';
const say = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);

// Where the squares like that are on the grid of a companion's skin.
function spots(me, companion, what) {
  const { design } = me.runtime.inspect.all[companion], bare = { ...design, skins: undefined }, figure = createFigures(bare, ANY).at('front', openColoring(bare, { id: ANY, name: 'x' }).worn());
  return figure.squares.filter(one => Object.entries(what).every(([name, value]) => one[name] === value)).map(({ c, r }) => [c, r]);
}
const spot = (...about) => spots(...about)[0];
const JACKET = { key: 'front', letter: 'B' };
// What the browser has kept as somebody's draft of this skin, or null.
const draftOf = skin => Object.keys(localStorage).map(key => key.match(/(?:^|\.)draft\.(my-[a-z0-9]{12})$/)?.[1]).filter(Boolean).map(sourceOf).find(source => source?.id === skin)?.skin ?? null;
const idOf = me => me.focus().match(/^own:(my-.+)$/)?.[1] ?? null;
// Where the same thing is in each of the two menus. worn: the name of the skin that is on, as the page says it. inPlace: whether the way to
// a new one stands in the row or part "Skin", and isn't one of the skins.
const its = isNew ? { tiles: '[data-focus^="own:my-"]', lines: '.drafts .draft', gold: 'skin:gold', card: '.box', page: '.body', gone: '.tile.gone', backs: 2, make: button => button.getAttribute('aria-label'),
  worn: me => me.one('.choice.on:is([data-focus^="skin:"], [data-focus^="own:"])').textContent, inPlace: button => button.closest('[data-part]').dataset.part === STRINGS.skin && !button.matches('.choice') }
  : { tiles: '.look-body .chute[data-focus^="own:my-"]', lines: '.look-body .draft', gold: 'swatch::gold', card: '.card', page: '.main', gone: '.bin .draft', backs: 1, make: button => button.textContent,
    worn: me => me.one('.look-label small').textContent, inPlace: button => button.parentNode.classList.contains('look-body') && !button.closest('.strip') };
// The companion as its page shows it: a picture, or in the new menu a frame in which it lives.
const portrait = me => (isNew ? me.one('.little:not([data-still]) iframe')?.contentDocument?.querySelector('canvas') ?? me.one('.little canvas') : me.one('.portrait canvas'));
// "Recently deleted": a part of "Make your own" that opens, or a page of its own.
const openBin = async me => { await until(() => me.on('made:bin'), '“Recently deleted”'); if (isNew || !me.on('made:bin').closest('details').open) await me.click('made:bin'); };
const tiles = me => me.all(its.tiles).map(b => `${b.textContent}${b.querySelector('.stillmark') ? ' (unfinished)' : ''}${b.classList.contains('on') ? ' (on)' : ''}`);
const lines = me => me.all(its.lines).map(one => one.querySelector('.draft-name').textContent);
const worn = (me, id = 'bit') => me.runtime.getCompanion(id).skin;
const color = async (me, hex) => { const el = me.one(`.ed-colors [data-color="${hex}"]`); if (!el.classList.contains('on')) await me.click(el); };
const grid = me => until(() => me.one('.ed-paper'), 'the grid');
const use = async me => { await me.canUse(); await me.click('use'); await me.gone(); await pause(100); };
const rename = (me, name) => { const field = me.one('.ed-name'); field.focus(); field.value = name; field.dispatchEvent(new me.w.Event('input', { bubbles: true })); field.dispatchEvent(new me.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return pause(40); };
const hasColor = (canvas, hex) => {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height), rgb = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
  for (let i = 0; i < data.length; i += 4) if (rgb.every((v, n) => data[i + n] === v) && data[i + 3] === 255) return true;
  return false;
};
// Whether the companion's picture on its page gets this color, or loses it. (It lives there: a moment later it can be drawn in another way.)
const getsColor = (me, hex, has = true) => until(() => hasColor(portrait(me), hex) === has, 'its picture').then(() => true, () => false);
// All of it can be seen in its card, in this window.
function isWhole(me, el) {
  el.scrollIntoView({ block: 'nearest' });
  const b = el.getBoundingClientRect(), card = el.closest(its.card).getBoundingClientRect(), pane = me.one(its.page).getBoundingClientRect();
  return b.width > 0 && b.left >= card.left && b.right <= card.right && b.top >= pane.top - 1 && b.bottom <= pane.bottom + 1 && el.scrollWidth <= el.clientWidth + 1;
}

document.querySelector('#settings').scrollIntoView();
let id = null, me = null;

await part('a new one for Bit', async () => {
  me = await openWindow();
  me.runtime.setCompanion('bit', { activity: 'still' });       // (on its own it tries on other colors now and then, and a page drawn meanwhile shows those)
  me.panel.choose('bit'); await pause(60);
  const button = me.on('skins:make');
  check('in the row “Skin” there is the way to one of one’s own, in no strip', { text: its.make(button), last: button.parentNode.className }, its.make(button) === STRINGS['made.skin.make'] && its.inPlace(button) && !tiles(me).length && !lines(me).length);
  await me.click('skins:make'); await grid(me);
  const box = me.editor().getBoundingClientRect();
  check('its editor is over the list and the page, and is called after whose skin it is', `${me.editor().getAttribute('aria-label')}; ${me.focus()}`, me.editor().getAttribute('aria-label') === 'A skin for Bit' && box.left === 0 && box.width === 1040 && !me.seen(me.one('.list')));
  await color(me, RED); await me.stroke(spot(me, 'bit', JACKET)); await me.kept();
  const [draft] = me.skins.list('bit').drafts;
  check('colored red, it’s kept, and nobody wears it yet', { bar: me.bar(), color: draftOf(draft.id)?.colors, worn: worn(me) }, draftOf(draft.id)?.colors.B === RED && worn(me) === 'original');
  await use(me);
  id = idOf(me);
  check('“Use it”: Bit’s page, with the keyboard on that skin, which is on', { focus: me.focus(), tiles: tiles(me), title: me.title() }, id === draft.id && worn(me) === id && tiles(me).join() === `${STRINGS['made.mySkin']} (on)` && me.title() === 'Bit' && !draftOf(id));
  await until(() => hasColor(portrait(me), RED) && hasColor(me.on(`own:${id}`).querySelector('canvas'), RED), 'its picture').catch(() => {});   // (drawn a frame later)
  const seen = { page: hasColor(portrait(me), RED), tile: hasColor(me.on(`own:${id}`).querySelector('canvas'), RED), screen: me.cast.find(c => c.design.id === 'bit').look.key === id };
  check('its picture on the page has the new color, the tile’s too, and Bit on the screen wears it', seen, Object.values(seen).every(Boolean));
});

await part('every way out', async () => {
  const wrong = [], ways = {
    Back: { go: () => me.click('back'), focus: () => `skin:change:bit:${id}` },
    Escape: { go: () => { me.key('Escape', {}, me.one('.ed-paper')); me.send('pointerup', square); me.stroke(square); me.key('Escape', {}, me.one('.ed-paper')); }, focus: () => `skin:change:bit:${id}` },
    'another page': { go: () => me.panel.choose('clawd') },
    'App settings': { go: () => me.panel.openApp() },
    '“Make your own”': { go: () => me.panel.openMake() },
    'the menu closed': { go: () => { me.panel.hide(); me.panel.show(); } },
    'the window loaded anew': { go: async () => { me.send('pointerup', square); await until(() => JSON.stringify(draftOf(id)) !== was, 'the stroke is kept'); me.w.isLeft = true; me.w.location.reload(); await until(() => !me.w.isLeft && me.w.__companion && me.w.ready, 'the window again', 60000); me.close(); me = await openWindow(); } },
  };
  // (All on one side of its middle: what is colored there is colored on the other side, too.)
  const free = spots(me, 'bit', JACKET).filter(([c]) => c < Math.min(...spots(me, 'bit', JACKET).map(([at]) => at)) + 6).slice(8);
  let square = null, was = null, n = 0;
  for (const [name, { go, focus }] of Object.entries(ways)) {
    me.panel.choose('bit'); await pause(60);
    await me.click(`skin:change:bit:${id}`); await grid(me);
    square = free[n++]; was = JSON.stringify(draftOf(id));
    me.key('b', {}, me.one('.ed-paper')); await color(me, BLUE);
    me.send('pointerdown', square);                            // (still held)
    await go();
    await me.gone(name);
    await until(() => JSON.stringify(draftOf(id)) !== was, `the last stroke (${name})`).catch(({ message }) => wrong.push(message));
    if (focus && me.focus() !== focus()) wrong.push(`${name}: the keyboard is on ${me.focus()}`);
  }
  me.panel.choose('bit'); await pause(60);
  check('whichever way somebody leaves, the last stroke is kept as an unfinished change', wrong.length ? wrong : { tiles: tiles(me), lines: lines(me) }, !wrong.length && tiles(me).join() === `${STRINGS['made.mySkin']} (unfinished) (on)` && lines(me)[0].includes(STRINGS['made.unfinishedChanges']));
  await me.click(`skin:change:bit:${id}`); await grid(me);
  was = JSON.stringify(draftOf(id)); me.key('b', {}, me.one('.ed-paper')); await color(me, GREEN); me.send('pointerdown', free[n]);
  Object.defineProperty(me.d, 'hidden', { value: true, configurable: true }); me.d.dispatchEvent(new me.w.Event('visibilitychange')); delete me.d.hidden;
  await until(() => JSON.stringify(draftOf(id)) !== was, 'the stroke');
  check('a page that is hidden keeps it too, and stays in the editor', !!me.editor(), me.editor());
  await me.click('back');
  await me.click(`skin:discard:bit:${id}`); await until(() => me.on(`skin:undo:bit:${id}`), 'an Undo');
  const said = lines(me);
  await me.click(`skin:undo:bit:${id}`); await until(() => tiles(me)[0]?.includes('unfinished'), 'the changes');
  check('Discard takes the changes away, and its Undo brings them back', { said, focus: me.focus() }, said.includes(STRINGS['made.changesDiscarded']) && !!draftOf(id) && me.focus() === `own:${id}`);
});

await part('changed, renamed, taken off and put on', async () => {
  await me.click(`skin:change:bit:${id}`); await grid(me);
  await rename(me, 'Sunset'); await use(me);
  check('changed and with another name it’s the same skin', { tiles: tiles(me), focus: me.focus() }, tiles(me).join() === 'Sunset (on)' && me.focus() === `own:${id}` && !draftOf(id));
  await me.click(its.gold);
  const off = tiles(me).join(), hasLine = lines(me).length;
  await me.click(`own:${id}`); await until(() => worn(me) === id && tiles(me)[0].includes('(on)'), 'Sunset');
  check('a click on another one takes it off, and one on its tile puts it on again', { off, lines: hasLine }, off === 'Sunset' && !hasLine);
});

await part('deleted and brought back', async () => {
  await me.click(`skin:delete:bit:${id}`); await until(() => me.on(`skin:undo:bit:${id}`), 'an Undo');
  const lost = await getsColor(me, RED, false);
  check('Delete goes at once, with an Undo in its place, and Bit has its own colors on', { lines: lines(me), focus: me.focus(), tiles: tiles(me), ...(!lost && { picture: 'still red' }) }, lines(me).join() === 'Sunset was deleted' && !tiles(me).length && me.focus() === 'skins:make' && lost && its.worn(me) !== 'Sunset');
  await me.click(`skin:undo:bit:${id}`); await until(() => tiles(me).length, 'Sunset');
  const back = await getsColor(me, RED);
  check('Undo brings it back, and it’s on again', { tiles: tiles(me), focus: me.focus(), ...(!back && { picture: 'not red' }) }, tiles(me).join() === 'Sunset (on)' && me.focus() === `own:${id}` && back);
});

await part('“Recently deleted”', async () => {
  await me.click(`skin:delete:bit:${id}`); await until(() => !tiles(me).length, 'it to go');
  me.close(); me = await openWindow();
  await me.click('makeentry'); await openBin(me);
  const row = () => me.all(its.gone).find(one => one.textContent.includes('Sunset'));
  row().scrollIntoView({ block: 'nearest' });
  await until(() => row().querySelector('canvas') && hasColor(row().querySelector('canvas'), RED), 'its picture');
  check('“Recently deleted” has it, with its picture, whose skin it is, and when', row().textContent, row().textContent.startsWith(`Sunset${say('editor.skin.title', { name: 'Bit' })} · ${STRINGS['made.bin.today']}`));
  await me.click(row().querySelector('button')); await until(() => tiles(me).length, 'Sunset on Bit’s page');
  check('brought back from there: Bit’s page, with the keyboard on it', { title: me.title(), focus: me.focus(), tiles: tiles(me) }, me.title() === 'Bit' && me.focus() === `own:${id}` && tiles(me).join() === 'Sunset (on)');
  // Somebody goes on in the same moment, before it's back.
  const saw = {}, says = say('made.isBack', { name: 'Sunset' }), ways = {
    'another page': { go: () => me.panel.choose('clawd'), stays: () => me.title() === 'Clawd' },
    'an editor': { go: () => me.panel.openMake({ draw: true }), stays: () => !!me.editor() },
    'the list on a phone': { size: [420, 760], go: () => { for (let n = 0; n < its.backs; n++) me.one('button.back').click(); }, stays: () => menu(me).dataset.pane === 'list' },
  };
  for (const [where, { size, go, stays }] of Object.entries(ways)) {
    me.close(); me = await openWindow(size);
    me.panel.choose('bit'); await until(() => tiles(me).length, 'Sunset on its page');
    await me.click(`skin:delete:bit:${id}`); await until(() => !tiles(me).length, 'it to go');
    me.panel.openMake(); await openBin(me); await until(row, 'its row');
    row().querySelector('button').click(); go();
    await until(() => me.notices().includes(says), 'the words').catch(() => {});
    saw[where] = [me.skins.list('bit').skins.length, me.notices().join(), stays()];
  }
  check('it comes back while somebody has gone on, to another page, into an editor or to the list on a phone: they stay there and read that it’s back', saw, Object.values(saw).every(one => JSON.stringify(one) === JSON.stringify([1, says, true])));
});
// (However that went, everybody after it begins with Sunset on Bit's page.)
me.close(); me = await openWindow();
if (!me.skins.list('bit').skins.length) await me.drafts.restoreDeleted((await me.drafts.deleted()).rows.find(row => row.id === id && row.rev !== null));
me.panel.choose('bit'); await until(() => tiles(me).length, 'Sunset on its page');

const removed = [];
await part('in two windows', async () => {
  const other = window.__companion;
  await until(() => other.skins.list('bit').skins.some(one => one.id === id), 'it in the other window');
  await me.click(`skin:change:bit:${id}`); await grid(me);
  await color(me, ORANGE); await me.stroke(spot(me, 'bit', JACKET)); await me.kept();
  removed.push(await other.skins.remove('bit', id));
  await until(() => !me.skins.list('bit').skins.length, 'that it’s gone here'); await pause(100);
  check('deleted in another window while it’s colored: nothing moves and nothing is said', me.notices(), !!me.editor() && !me.notices().length);
  await use(me);
  const now = idOf(me);
  check('“Use it” makes one of its own of it, and says so', { id, focus: me.focus(), worn: worn(me), words: me.notices(), tiles: tiles(me) }, now !== id && worn(me) === now && tiles(me).join() === 'Sunset (on)' && me.notices().join() === STRINGS['made.skin.usedAsNew']);
  await until(() => other.skins.list('bit').skins.some(one => one.id === now), 'the new one in the other window');
  removed.push(await other.skins.remove('bit', now));
  await until(() => !tiles(me).length, 'it to go from the page');
  check('one that goes in another window goes from the page', { tiles: tiles(me), lines: lines(me) }, !lines(me).length && its.worn(me) !== 'Sunset');
  await me.click(me.one('.notices button'));
}, () => {
  const ids = list => list.map(one => one.id);
  const state = win => {
    const { skins, drafts } = win.skins.list('bit');
    return { skins: ids(skins), changed: ids(skins.filter(one => one.draft)), drafts: ids(drafts), worn: worn(win) };
  };
  return { id, removed, here: state(me), other: state(window.__companion), editor: !!me.editor(), bar: me.bar(), focus: me.focus(), notices: me.notices(), tiles: tiles(me) };
});

await part('with the keyboard alone', async () => {
  const press = key => { const el = me.on(key); el.focus(); el.click(); return pause(60); };   // (Enter on a button: a click with no mouse in it)
  await press('skins:make'); await grid(me);
  const paper = me.one('.ed-paper'); paper.focus(); me.key('a');
  for (let i = 0; i < 40 && (!i || me.one('.ed-glow').style.display === 'none'); i++) { me.key('ArrowDown'); await pause(10); }
  me.key('Enter'); await me.kept();
  await me.canUse(); await press('use'); await me.gone(); await pause(100);
  id = idOf(me);
  check('colored and used, the keyboard is on the new skin', { focus: me.focus(), tiles: tiles(me) }, !!id && worn(me) === id);
  await press(`skin:delete:bit:${id}`); await until(() => me.on(`skin:undo:bit:${id}`), 'an Undo');
  const undo = me.focus();
  await press(`skin:undo:bit:${id}`); await until(() => tiles(me).length, 'it to come back');
  check('after Delete it’s on the Undo, and after that on the skin again', { undo, then: me.focus() }, undo === `skin:undo:bit:${id}` && me.focus() === `own:${id}`);
  const next = (await me.skins.open('bit')).id, { skin } = (await me.skins.open('bit', { skin: id })).editor;
  await me.skins.use('bit', next, { skin: { ...skin, id: next, name: 'Dawn', colors: { ...skin.colors, B: GOLD } }, name: 'Dawn' });
  await until(() => tiles(me).length === 2, 'two of them');
  const theirs = () => me.all('[data-focus^="own:"]'), stops = theirs().filter(b => b.tabIndex === 0), [first] = theirs();
  first.focus(); me.key('ArrowRight');
  check('one’s own skins are one stop for the Tab key, and the arrow keys go along', { stops: stops.length, at: me.focus() }, stops.length === 1 && me.focus() === theirs()[1].dataset.focus);
});

await part('for others', async () => {
  const source = paint(paint(emptySource('noLegs', 16, 16), 'front', Array.from({ length: 64 }, (_, i) => [4 + i % 8, 4 + Math.floor(i / 8)]), BLUE), 'front', [[6, 6], [6, 7], [9, 6], [9, 7]], '#1b2a40'), luma = newMadeId();
  await me.drafts.keep(luma, source, 'Luma');
  await me.drafts.use(luma, { design: build(source, { name: 'Luma' }).design, source, name: 'Luma' });
  me.panel.choose(luma); await pause(60);
  await me.click('skins:make'); await grid(me);
  await color(me, RED); await me.stroke(spot(me, luma, { key: 'front' })); await rename(me, 'Rose'); await use(me);
  const rose = idOf(me);
  await until(() => hasColor(portrait(me), RED), 'its picture').catch(() => {});
  check('one that somebody made: its skin is in its drawing, and it wears it', { tiles: tiles(me), its: me.made.drawing(luma)?.source.skins?.map(({ name }) => name) }, tiles(me).join() === 'Rose (on)' && worn(me, luma) === rose && me.made.drawing(luma).source.skins.length === 1 && hasColor(portrait(me), RED));
  const { id: nova } = await me.made.addSkin(await encodePng(TEST_SKINS.gardener.draw()), 'Nova.png');
  me.panel.choose(nova); await pause(60);
  check('a companion from a player skin has no way to one', me.title(), me.title() === 'Nova' && !me.on('skins:make'));
  await me.made.remove(nova);
  me.panel.choose(luma); await pause(60);
  await me.click(`skin:delete:${luma}:${rose}`); await until(() => !tiles(me).length, 'it to go');
  await me.click('makeentry'); await openBin(me);
  const row = () => me.all(its.gone).find(one => one.textContent.includes('Rose'));
  await until(row, 'its row').catch(() => {});                  // (the list is read when it opens)
  const had = row()?.textContent;
  const isLumaThere = () => me.all(its.gone).some(one => one.textContent.includes('Luma') && !one.textContent.includes('Rose'));
  await me.made.remove(luma); me.panel.openMake(); await openBin(me); await until(() => isLumaThere() && !row(), 'only its companion’s row').catch(() => {});   // (the list is read anew first)
  check('deleted, it’s in the list, but not while its companion is deleted itself', had, had?.includes(say('editor.skin.title', { name: 'Luma' })) && isLumaThere() && !row());
});
me.close();

await part('in small windows', async () => {
  const wrong = [], seen = {};
  for (const size of [[760, 520], [420, 760]]) for (const dir of ['ltr', 'rtl']) {
    me = await openWindow(size);
    menu(me).dir = dir;
    me.panel.choose('bit'); await pause(100);
    const where = `${size.join(' x ')}, ${dir}`;
    if (!isWhole(me, me.on('skins:make'))) wrong.push(`${where}: the button isn’t whole`);
    for (const el of me.all(`${its.lines}, ${its.lines} .btn`)) if (!isWhole(me, el)) wrong.push(`${where}: “${el.textContent}” isn’t whole`);
    // (From right to left WebKit counts a scroll bar that takes room as part of what is in the page.)
    const main = me.one(its.page), bar = dir === 'rtl' ? main.offsetWidth - main.clientWidth : 0;
    if (main.scrollWidth > main.clientWidth + bar + 1) wrong.push(`${where}: the page is too wide`);
    seen[where] = { tiles: tiles(me).length, lines: lines(me).length };
    me.close();
  }
  check('at 760 x 520 and 420 px, in both directions, the button and the lines are seen whole', wrong.length ? wrong : seen, !wrong.length);
});
return JSON.stringify(results);
