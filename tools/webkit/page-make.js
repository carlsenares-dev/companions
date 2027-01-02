// page-make: 68 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): Make your own and the pages behind it, with the real editor and what the browser
// keeps. What becomes of a file, of one that is colored and of one that is deleted, whatever is refused meanwhile, is `made`, `drawing` and `skins`, which run
// on this menu too, and in tools/menu-make.test.mjs. Here is what only this page has: where each thing leads and back again, everything somebody made in one
// list, and the layout. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js'), { newMadeId } = await import('/engine/made-file.js');
const { check, menu, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
const { createPlayWork } = await import('/maker/editor/play-work.js'), { emptySource, paint } = await import('/maker/source.js');
const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs');
document.querySelector('#settings').scrollIntoView();
const text = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
const box = node => { const { left, top, right, bottom, width, height } = node.getBoundingClientRect(); return { left, top, right, bottom, width, height }; };
const png = async which => encodePng(TEST_SKINS[which].draw());

async function open(size) {
  const me = await openFresh(size);
  me.runtime.setOptions({ alive: false });
  Object.assign(me, {
    tiles: () => me.all('.page .tile'), names: () => me.tiles().map(tile => tile.querySelector('.name > span')?.textContent ?? tile.querySelector('.name')?.textContent), keys: () => me.all('.page .tiles [data-focus]').map(node => node.dataset.focus),
    named: name => me.tiles().find(tile => tile.querySelector('.name')?.textContent.startsWith(name)),
    make: () => me.click('makeentry'), body: () => me.one('.page > .body'),
    async yours() { await me.make(); await me.click('make:yours'); },
    async choose(name, what) {
      const dots = me.named(name).querySelector('.dots');
      dots.scrollIntoView({ block: 'nearest' });
      await pause(60);
      await me.click(dots);
      const item = me.all('.pop button').find(node => node.querySelector('b').textContent === text(what));
      if (!item) throw new Error(`no ${what} for ${name}: ${me.all('.pop button').map(node => node.textContent)}`);
      await me.click(item);
      await pause(60);
    },
    async inEditor() { await until(() => me.editor() && me.one('.ed-paper, .ed-start, .ed-play'), 'the editor'); await pause(40); },
    async leave() { while (me.editor()) { await me.click('back'); await pause(60); } },
    // Somebody has made these: a companion of a player skin, one that isn't finished, a skin and an animation.
    async some() {
      await me.made.addSkin(await png('gardener'), 'Nova.png');
      const pebble = newMadeId();
      await me.drafts.keep(pebble, paint(emptySource('noLegs', 16, 16), 'front', Array.from({ length: 64 }, (_, i) => [4 + i % 8, 4 + Math.floor(i / 8)]), '#3db4f5'), 'Pebble');
      await me.drafts.flush();
      const base = me.runtime.inspect.all.bit.design, { id: skin } = await me.skins.open('bit');
      await me.skins.use('bit', skin, { skin: { id: skin, name: 'Sunset', palette: { ...base.body.palette }, colors: {}, inks: { a: '#e5484d' }, drawings: { front: { on: base.body.art, ink: base.body.art.map((row, r) => [...row].map(ch => (ch !== '.' && r % 2 ? 'a' : '.')).join('')) } } }, name: 'Sunset' });
      const { id: wave, editor } = await me.animations.open('bit', { as: 'idle' }), work = createPlayWork({ ...editor, as: 'idle', id: wave, name: '' });
      work.begin(work.ways()[0].id);
      await me.animations.use('bit', wave, { ...work.result().out, name: 'Wave twice' });
      await pause(80);
      return { pebble, skin, wave, nova: Object.keys(me.runtime.inspect.all).find(me.made.isMade) };
    },
  });
  return me;
}
const ours = Object.keys(localStorage).filter(key => /my-/.test(key));
const cleared = () => { for (const key of Object.keys(localStorage)) if (/my-|companion\./.test(key) && !ours.includes(key)) localStorage.removeItem(key); };

let me = await open(), its = null;
await part('the first page', async () => {
  await me.make();
  check('it opens, with its name', me.title(), me.title() === STRINGS['made.entry'] && !!me.one('.list .lit [data-item="make"], .list .lit[data-item="make"]'));
  const [star, ...others] = me.tiles().map(box), first = me.tiles()[0];
  check('a companion from a player skin comes first and is the largest', [star, others[0]].map(({ width, height }) => [width, height].map(Math.round)), first.dataset.focus === 'made:choose' && others.length === 4 && others.every(one => one.top >= star.bottom && one.width * one.height < star.width * star.height / 2));
  check('under it, side by side and as wide: a companion, a skin, an animation, a hat', me.names(), me.keys().join() === 'make:companion,make:skin,make:animation,make:hat' && others.every(one => Math.abs(one.top - others[0].top) < 1 && Math.abs(one.width - others[0].width) < 1));
  let asked = 0;
  me.one('input[data-files="new"]').click = () => { asked++; };
  await me.click('made:choose');
  check('a click on it asks for the file at once', asked, asked === 1);
  const all = me.one('.page').textContent;
  check('the game is only named in the line about the file and in the one that says whose it isn’t', all.match(/Minecraft[^.]*/g), all.split('Minecraft').length === 3 && ['made.worksWith', 'made.stays', 'made.notOfficial'].every(key => all.includes(STRINGS[key])));
  await me.click('made:where');
  check('where a skin’s file may be is one click away', me.one('.of-files').textContent.length, ['made.whereSaved', 'made.whereLook', 'made.whereAgain'].every(key => me.one('.of-files').textContent.includes(STRINGS[key])));
  await me.click('made:where');
  check('nothing leads to what isn’t there', me.one('.small-ones').textContent, !me.on('make:yours') && !me.one('.go-on'));
});

await part('a new companion', async () => {
  await me.click('make:companion');
  check('what it can begin with, as far as this host has it', me.names(), me.title() === STRINGS['make.new'] && me.keys().join() === 'made:color,made:choose,made:picture,make:copy,make:file');
  await me.click('made:color'); await me.inEditor();
  check('from scratch the editor opens', !!me.one('.ed-start'), me.one('.ed-start'));
  await me.leave();
  check('Back leads to the same page, with the keyboard where it was', `${me.title()}; ${me.focus()}`, me.title() === STRINGS['make.new'] && me.focus() === 'made:color');
  await me.click('made:color'); await me.inEditor();
  check('it asks for nothing a second time: an empty square, and templates behind their button', me.all('.ed-start button').map(one => one.dataset.focus), !me.one('.ed-from') && me.on('start:templates').getAttribute('aria-expanded') === 'false' && !me.all('[data-shape]').some(me.seen));
  me.key('Escape');
  check('Escape hands the keyboard straight back to the opener', me.focus(), !me.editor() && me.focus() === 'made:color');
  await me.click('made:picture'); await me.inEditor();
  check('from a picture it opens on the page for that', !!me.one('.ed-way-picture'), me.one('.ed-way-picture'));
  await me.leave();
  check('and back again', me.focus(), me.title() === STRINGS['make.new'] && me.focus() === 'made:picture');
});

await part('a copy', async () => {
  await me.click('make:copy');
  const heads = me.all('.page h2').map(node => node.textContent), first = me.all('.page section')[0];
  check('which one is copied: those on the screen first, then all others', `${me.title()}: ${heads}; ${me.tiles().length}`, me.title() === STRINGS['make.copyWhich'] && heads.join() === [STRINGS.onScreen, STRINGS['make.others']].join() && first.querySelectorAll('.tile').length === 1 && first.contains(me.on('who:bit')) && me.tiles().length > 60);
  const field = me.on('find');
  field.focus();
  Object.assign(field, { value: 'clawd' }).dispatchEvent(new me.w.Event('input', { bubbles: true }));
  await pause(700);
  const heard = me.one('.said[role="status"]').textContent;
  check('a search finds one and says how many can be copied', [me.names(), heard], me.tiles()[0].dataset.focus === 'who:clawd' && me.tiles().length < 9 && Number.parseInt(heard, 10) === me.tiles().length);
  await me.click('who:clawd'); await me.inEditor();
  check('a click opens the editor with its copy', me.one('.ed-name').value, me.one('.ed-name').value === text('editor.myCopy', { name: 'Clawd' }) && !!me.one('.ed-paper'));
  await me.leave();
  check('Back leads to what was found, and nothing is kept of a copy that was only looked at', `${me.on('find')?.value}; ${me.focus()}`, me.on('find')?.value === 'clawd' && me.focus() === 'who:clawd' && !me.drafts.all().length);
  await me.click('back');
  const between = me.focus();
  await me.click('back');
  check('and back again to the first page, each time to what was clicked', [between, me.focus()], between === 'make:copy' && me.focus() === 'make:companion' && me.title() === STRINGS['made.entry']);
});

await part('for whom', async () => {
  its = await me.some();
  await me.make();
  for (const [kind, title] of [['skin', 'make.skinFor'], ['animation', 'make.animationFor']]) {
    await me.click(`make:${kind}`);
    const isOffered = me.on(`who:${its.nova}`), there = me.title();
    await me.click('who:bit'); await me.inEditor();
    await me.leave();
    check(`${kind}: who can have one is asked, and it opens the editor and comes back`, `${there}; ${me.focus()}`, there === STRINGS[title] && !isOffered && me.focus() === 'who:bit' && me.title() === there);
    await me.click('back');
  }
});

await part('everything somebody made', async () => {
  const go = me.one('.go-on');
  check('the first page says how much there is, and leads on with what isn’t finished', `${me.on('make:yours').textContent}; ${go.textContent}`, me.on('make:yours').textContent.endsWith('4') && go.textContent === STRINGS['made.continue'] && go.title === text('made.continueWith', { name: 'Pebble' }));
  await me.click(go); await me.inEditor();
  check('one click goes on with it', me.one('.ed-name').value, me.one('.ed-name').value === 'Pebble');
  await me.leave();
  check('and comes back to that', me.focus(), me.focus() === `continue:${its.pebble}` && me.title() === STRINGS['made.entry']);
  await me.click('make:yours');
  const says = me.tiles().map(tile => [tile.querySelector('.name > span').textContent, tile.querySelector('small').textContent]);
  check('companions, skins and animations are in one list, what isn’t finished first', says, says.join('; ') === [['Pebble', text('make.unfinished', { what: STRINGS['make.companion'] })], ['Nova', STRINGS['make.companion']], ['Sunset', STRINGS.skin], ['Wave twice', STRINGS['make.animation']]].join('; '));
  for (const [name, key] of [['Sunset', `skin:change:bit:${its.skin}`], ['Wave twice', `own:${its.wave}`]]) {
    await me.click(key); await me.inEditor();
    await me.leave();
    check(`${name}: a click opens it, and Back leads here, to the same one`, me.focus(), me.focus() === key && me.title() === STRINGS['looks.yours']);
  }
  await me.click(`yours:${its.nova}`);
  const page = me.title();
  await me.click('back');
  check('one that isn’t colored here leads to its page, and back', `${page}; ${me.focus()}`, page === 'Nova' && me.focus() === `yours:${its.nova}` && me.title() === STRINGS['looks.yours']);
});

await part('what can be done with one', async () => {
  for (const [name, next, is] of [['Nova', 'Vela', () => me.runtime.inspect.all[its.nova].design.name], ['Sunset', 'Dusk', () => me.skins.list('bit').skins[0].name], ['Wave twice', 'Hello', () => me.animations.list('bit').animations[0].name]]) {
    await me.choose(name, 'moves.own.rename');
    const field = me.one('.naming');
    field.value = next;
    me.key('Enter', {}, field);
    await until(() => is() === next, 'the other name'); await pause(60);
    const isThere = !!me.named(next), at = me.focus();
    me.key('z', { metaKey: true });
    await until(() => is() === name, 'the name before'); await pause(60);
    check(`${name} gets another name, and Undo gives it back the old one`, `${isThere}; ${at}`, isThere && at === me.named(name).querySelector('.tile-pick').dataset.focus);
  }
  const files = [];
  me.w.URL.createObjectURL = file => { files.push(file); return 'blob:none'; };
  me.w.HTMLAnchorElement.prototype.click = () => {};
  // (Nova is a player skin nobody has changed: its file is the one it came from, so there is none to save.)
  for (const name of ['Sunset', 'Wave twice']) await me.choose(name, 'made.saveFile');
  await until(() => files.length === 2, 'two files');
  check('each goes out as a file, and that is said', me.one('.told').textContent, files.length === 2 && me.one('.told').textContent === STRINGS['made.fileSent']);
});

await part('deleted here', async () => {
  for (const [name, undo] of [['Nova', `undo:${its.nova}`], ['Sunset', `skin:undo:bit:${its.skin}`], ['Wave twice', `own:undo:${its.wave}`]]) {
    const places = () => me.tiles().map(tile => box(tile)).map(({ left, top }) => `${left} ${top}`).join(), before = places(), order = me.names();
    await me.choose(name, 'made.delete');
    await until(() => me.on(undo), `the Undo of ${name}`);
    const gone = me.on(undo).closest('.tile').textContent, stays = places() === before, once = me.all(`[data-focus="${undo}"]`).length;
    await me.click(undo);
    await until(() => me.named(name)?.querySelector('.tile-pick'), `${name} again`); await pause(60);
    check(`${name}: its Undo stands in its place, nothing moves, and it’s back there, on this page`, `${gone}; ${me.focus()}`, gone.includes(text('made.deleted', { name })) && stays && once === 1 && me.names().join() === order.join() && me.title() === STRINGS['looks.yours'] && me.focus() === me.named(name).querySelector('.tile-pick').dataset.focus);
  }
  await me.choose('Pebble', 'made.discard');
  await until(() => me.on(`undo:draft:${its.pebble}`), 'the Undo of the unfinished one');
  await me.click(`undo:draft:${its.pebble}`);
  await until(() => me.on(`continue:${its.pebble}`), 'the unfinished one again');
  check('so does one that isn’t finished', me.focus(), me.focus() === `continue:${its.pebble}` && me.names()[0] === 'Pebble');
  await me.click(`own:${its.wave}`); await me.inEditor();
  await me.animations.remove('bit', its.wave);
  await me.leave(); await pause(60);
  check('one that was deleted elsewhere while its editor was open: Back still leads here, and the keyboard is on something', `${me.title()}; ${me.focus()}`, me.title() === STRINGS['looks.yours'] && !me.named('Wave twice') && me.seen(me.d.activeElement) && me.d.activeElement !== me.d.body);
});

await part('Undo while changing tabs', async () => {
  await me.choose('Nova', 'made.delete');
  await until(() => me.on(`undo:${its.nova}`), 'the Undo of Nova');
  me.panel.choose('bit');
  const { restore } = me.made;
  let release;
  me.made.restore = (...args) => new Promise(done => { release = () => done(restore(...args)); });
  me.on('tab:moves').focus();
  me.key('z', { metaKey: true });
  await until(() => release, 'Undo is waiting');
  await me.click('tab:moves');
  release();
  await me.panel.finish();
  await pause(60);
  me.made.restore = restore;
  check('the tab keeps the focus and its page when Nova comes back', [me.title(), me.focus()],
    me.made.isMade(its.nova) && me.title() === 'Bit' && me.focus() === 'tab:moves' && me.on('tab:moves').getAttribute('aria-selected') === 'true');
  await me.yours();
});

await part('recently deleted', async () => {
  await me.choose('Sunset', 'made.delete'); await until(() => me.on(`skin:undo:bit:${its.skin}`), 'the Undo of the skin');
  await me.choose('Nova', 'made.delete'); await until(() => me.on(`undo:${its.nova}`), 'the Undo of the companion');
  await me.choose('Pebble', 'made.discard'); await until(() => me.on(`undo:draft:${its.pebble}`), 'the Undo of the unfinished one');
  await me.make();
  await until(() => me.on('made:bin'), 'the way to what was deleted'); await pause(60);
  const count = me.on('made:bin').querySelector('small').textContent;
  await me.click('made:bin');
  const names = me.names(), buttons = me.all('.page .tile .btn').map(node => node.textContent);
  check('all three kinds are there, and what wasn’t finished, each with one button', `${count}; ${names}`, Number(count) === names.length && ['Nova', 'Sunset', 'Wave twice', 'Pebble'].every(name => names.includes(name)) && new Set(buttons).size === 1 && buttons.length === names.length);
  const off = tile => { const words = me.w.document.createRange(), its = box(tile); words.selectNodeContents(tile.querySelector('.btn')); const at = words.getBoundingClientRect(); return Math.round(at.left + at.right - its.left - its.right) / 2; };
  check('each has its picture, and the words of its button in the middle, like its name', me.tiles().map(off), me.tiles().every(tile => tile.querySelector('canvas') && Math.abs(off(tile)) <= 2));
  await me.click(me.named('Pebble').querySelector('.btn')); await until(() => me.drafts.all().length === 1, 'the unfinished one');
  await pause(80);
  check('one that isn’t finished comes back without another page', me.names(), me.title() === STRINGS['make.bin'] && !me.named('Pebble'));
  // The answer takes a while, and somebody goes on to Yours meanwhile.
  const { restoreDeleted } = me.made;
  let answer = null;
  const comes = new Promise(done => { answer = done; });
  me.made.restoreDeleted = async row => { await comes; return restoreDeleted(row); };
  await me.click(me.named('Sunset').querySelector('.btn')); await me.click('back'); await me.click('make:yours');
  answer(); await until(() => me.skins.list('bit').skins.length === 1, 'the skin'); await pause(80);
  me.made.restoreDeleted = restoreDeleted;
  check('one that comes back when they have gone on to another page opens none: that is said there', `${me.title()}: ${me.notices()}`, me.title() === STRINGS['looks.yours'] && me.notices().includes(text('made.isBack', { name: 'Sunset' })));
  while (me.on('notice:0')) await me.click('notice:0');
  await me.click('back'); await me.click('made:bin');
  await me.click(me.named('Wave twice').querySelector('.btn')); await until(() => me.on(`own:${its.wave}`), 'the animation'); await pause(60);
  check('an animation leads to its companion’s moves', me.focus(), me.focus() === `own:${its.wave}` && me.on('tab:moves').getAttribute('aria-selected') === 'true');
});

await part('files', async () => {
  await me.make(); await me.click('make:companion');
  await me.panel.takeFiles([new File(['nothing'], 'broken.json')]); await pause(80);
  const first = me.body().firstElementChild;
  check('what a file is refused for stands on the first page, over everything else', first.textContent, me.title() === STRINGS['made.entry'] && first.classList.contains('answer') && first.textContent.includes('broken.json') && first.textContent.includes(STRINGS['made.take.no.damaged']) && box(first).top >= box(me.body()).top - 1);
  const strange = TEST_SKINS.keeper.draw();
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) for (const at of [x, x + 24]) strange.data.set([200, 30, (x * y * 7) % 255, 255], (y * 64 + at) * 4);
  const file = new File([await encodePng(strange)], 'odd.png', { type: 'image/png' });
  await me.panel.takeFiles([file, file]); await pause(80);
  check('two questions stay there until they are answered, with the keyboard on the first', me.focus(), me.all('.answer').length === 2 && me.focus() === me.all('.answer')[0].dataset.focus);
  for (const no of [0, 1]) { void no; await me.click(me.all('.answer .btn').at(-1)); }
  check('answered, they are gone', me.all('.answer').length, !me.all('.answer').length && me.focus() === 'made:choose');
});
// One that this app made comes from somebody else, maybe: a small window in the middle asks first, over whatever is open.
const given = (...names) => names.map(name => new me.w.File(['{"a": "Zanzibar"}'], name)), ask = () => me.one('.ask'), at = name => ask().querySelector(`[data-focus$=":${name}"]`);
const asks = async (...names) => { await me.panel.takeFiles(given(...names)); await until(ask, 'the question'); };
const answer = async name => { await pause(450); await me.click(at(name)); };      // (a click that comes sooner was meant for something else)
const middle = ({ left, top, width, height }) => [left + width / 2, top + height / 2].map(Math.round);
await part('the question before files are opened', async () => {
  me.runtime.setPreference('files.ask', 'true');
  me.panel.choose('bit'); await pause(60);
  const from = me.on('kind:hat'), title = me.title();
  from.focus();
  await asks('Nova.companion.json', 'two.json');
  const its = box(ask()), all = box(menu(me));
  check('it stands in the middle of the window, over the page that is open', [middle(its), middle(all)], me.title() === title && middle(its).every((n, i) => Math.abs(n - middle(all)[i]) <= 1));
  check('a screen reader hears of a dialog, with what it asks, why and for which files', [ask().getAttribute('role'), ask().getAttribute('aria-modal'), ask().getAttribute('aria-label')],
    ask().getAttribute('role') === 'dialog' && ask().getAttribute('aria-modal') === 'true' && ask().getAttribute('aria-label') === STRINGS['made.take.trust'] && ask().getAttribute('aria-describedby').split(' ').map(id => me.d.getElementById(id)?.textContent).join() === `${STRINGS['made.take.trustWhy']},Nova.companion.json, two.json`);
  const went = [me.focus()];
  for (const shiftKey of [false, false, false, false, true]) { if (!me.key('Tab', { shiftKey }).defaultPrevented) went.push('left to the browser'); went.push(me.focus()); }
  check('the keyboard begins at Cancel, and Tab stays inside', went, went.map(key => key.split(':').at(-1)).join() === 'no,box,first,no,box,no');
  const meets = new Set();
  const { clientWidth, clientHeight } = me.d.documentElement;      // (not a scroll bar: there is nothing at a point of it)
  for (let x = 4; x < clientWidth; x += 24) for (let y = 4; y < clientHeight; y += 24) meets.add(me.d.elementFromPoint(x, y)?.closest('.asking') ? 'the question' : me.d.elementFromPoint(x, y)?.className);
  me.one('[data-focus="kind:skin"]').focus();
  const typed = me.key('z', { metaKey: true }), search = me.key('a');
  check('nothing behind it can be pressed or have the keyboard, and no key gets there', [[...meets], me.focus(), typed.defaultPrevented, search.defaultPrevented], [...meets].join() === 'the question' && me.focus() === at('no').dataset.focus && !typed.defaultPrevented);
  let isHeard = false;
  me.d.addEventListener('keydown', () => { isHeard = true; }, { once: true });
  const away = me.key('Escape');
  await until(() => !ask(), 'its going');
  check('Escape is Cancel: it is gone, and the focus is where it was', [me.focus(), me.title()], away.defaultPrevented && !isHeard && me.d.activeElement === from && me.title() === title && !me.panel.unopened().length);
  check('nothing of the files was read, shown or kept', me.runtime.getPreference('files.opened', null), !menu(me).textContent.includes('Zanzibar') && me.runtime.getPreference('files.opened', null) === null && !me.all('.answer').length);
  await asks('Nova.companion.json');
  await me.click('makeentry').then(() => check('a click on the list doesn’t get there', me.title(), false), () => check('a click on the list doesn’t get there', me.title(), me.title() === title && !!ask()));
  await answer('first');
  await until(() => me.all('.answer').length === 1, 'what came of it');
  check('“Open”: only now it is read, and what came of it stands on Make your own', me.one('.answer').textContent, !ask() && me.title() === STRINGS['made.entry'] && me.one('.answer').textContent.includes(STRINGS['made.take.no.damaged']));
  await me.begin(); await me.body();
  me.one('.ed-paper').focus();
  await asks('Nova.companion.json');
  await answer('no');
  check('over an open editor: with Cancel somebody goes on drawing', me.d.activeElement.className, !ask() && !!me.editor() && me.d.activeElement === me.one('.ed-paper'));
  while (me.editor()) { await me.click('back'); await pause(60); }
});
me.close();

// ---------- other windows ----------
for (const [width, height, dir] of [[1040, 752, 'ltr'], [760, 532, 'ltr'], [420, 720, 'ltr'], [360, 640, 'ltr'], [760, 532, 'rtl']]) await part(`${width} x ${height}, ${dir}`, async () => {
  cleared();
  const own = await open([width, height]), wrong = [];
  await own.some();
  own.runtime.setOptions({ companions: ['bit'] });
  own.w.document.documentElement.dir = dir; menu(own).dir = dir;
  const look = where => {
    const body = own.body(), page = box(body);
    if (body.scrollWidth > body.clientWidth) wrong.push(`${where}: ${body.scrollWidth - body.clientWidth} too wide`);
    for (const grid of body.querySelectorAll('.five')) {
      const style = own.w.getComputedStyle(grid), gap = parseFloat(style.columnGap), columns = style.gridTemplateColumns.split(' ');
      if (columns.length !== Math.min(5, Math.floor((grid.clientWidth + gap) / (84 + gap)))) wrong.push(`${where}: ${columns.length} columns in ${grid.clientWidth}px`);
    }
    for (const pic of body.querySelectorAll('.tile .sign .pic')) {
      const at = box(pic), tile = box(pic.closest('.tile'));
      if (at.left < tile.left - 1 || at.right > tile.right + 1) wrong.push(`${where}: a picture of “${pic.closest('.tile').textContent}” sticks out of its tile`);
    }
    for (const node of body.querySelectorAll('.tile, .btn, .name > span, small')) { const at = box(node); if (at.width && (at.left < page.left - 1 || at.right > page.right + 1)) wrong.push(`${where}: ${node.textContent} goes over the edge`); }
    const controls = body.querySelectorAll('.tile button, .tile input');
    if (['one deleted', 'recently deleted'].includes(where) && !body.querySelector('.tile.gone > .btn')) wrong.push(`${where}: no button to measure`);
    for (const node of controls) {
      const measure = () => {
        const tile = box(node.closest('.tile')), at = box(node);
        if (at.left < tile.left - 1 || at.right > tile.right + 1 || (node.matches('.gone > .btn') && node.scrollWidth > node.clientWidth + 1)) wrong.push(`${where}: ${node.textContent} doesn't fit its tile`);
      };
      measure();
      if (width === 760 && node.matches('.gone > .btn.undo')) {
        const word = node.lastChild, before = word.data, range = own.d.createRange();
        word.data = 'Rückgängig';
        node.style.fontFamily = 'Arial, "Liberation Sans"';          // (the same width on every computer)
        range.selectNodeContents(word);
        if (range.getClientRects().length !== 1) wrong.push(`${where}: Undo takes two lines`);
        const [letters, plate] = [box(range), box(node)];
        if (letters.left < plate.left + 3 || letters.right > plate.right - 3) wrong.push(`${where}: Undo goes up to the edges of its button, ${Math.round(letters.width)} px in ${Math.round(plate.width)}`);
        measure();
        node.style.fontFamily = '';
        word.data = before;
      }
      if (width === 360) {
        node.style.fontSize = '24px';
        measure();
        if (node.matches('.gone > .btn.undo')) {
          const word = node.lastChild, before = word.data;
          word.data = 'Rückgängig';
          measure();
          word.data = before;
        }
        node.style.removeProperty('font-size');
      }
    }
  };
  if (width < 700 && own.on('back') && own.seen(own.on('back'))) await own.click('back');
  await own.make(); await pause(60); look('the first page');
  const arrows = own.all('.becomes > .ic, .go-on > .ic').map(node => own.w.getComputedStyle(node).scale);
  if (arrows.length !== 2 || arrows.some(scale => scale.startsWith('-1') !== (dir === 'rtl'))) wrong.push(`the arrows point the wrong way: ${arrows}`);
  for (const [name, way] of [['a new companion', ['make:companion']], ['whose skin', ['make:skin']], ['yours', ['make:yours']]]) { for (const key of way) await own.click(key); await pause(60); look(name); if (name === 'yours') { await own.choose('Nova', 'made.delete'); await pause(80); look('one deleted'); } await own.click('back'); await pause(60); }
  await until(() => own.on('made:bin'), 'the way to what was deleted');
  await own.click('made:bin'); await pause(60); look('recently deleted');
  check(`${width} x ${height}, ${dir}: the page and each tile hold their controls, and the arrows point the way that is read`, wrong, !wrong.length);
  // (The names of many files scroll, so that what is asked and the buttons stay in view.)
  own.runtime.setPreference('files.ask', 'true');
  const outside = [];
  for (const many of [1, 10]) {
    await own.panel.takeFiles(Array.from({ length: many }, (_, n) => new own.w.File(['{'], `${'W'.repeat(60)} ${n}.companion.json`)));
    await until(() => own.one('.ask'), 'the question');
    const ask = own.one('.ask'), at = box(ask), names = ask.querySelector('.ask-about');
    for (const node of [ask, ...ask.children, ...ask.querySelectorAll('button')]) { const one = box(node); if (one.left < at.left - 1 || one.right > at.right + 1 || one.top < at.top - 1 || one.bottom > at.bottom + 1) outside.push(`${node.className || node.localName}, ${many}: ${Object.values(one).map(Math.round)}`); }
    if (at.left < 0 || at.top < 0 || at.right > width || at.bottom > height || ask.scrollHeight > ask.clientHeight + 1 || names.scrollWidth > names.clientWidth + 1) outside.push(`${many}: ${Object.values(at).map(Math.round)}, ${ask.scrollHeight} in ${ask.clientHeight}`);
    if (many > 1 && (names.scrollHeight <= names.clientHeight || (own.key('Tab', { shiftKey: true }), own.key('Tab', { shiftKey: true }), own.key('Tab', { shiftKey: true }), own.d.activeElement !== names))) outside.push(`the names can’t be scrolled with the keyboard: ${own.focus()}`);
    own.key('Escape');
    await until(() => !own.one('.ask'), 'its going');
  }
  check(`${width} x ${height}, ${dir}: the question before files are opened fits, for one and for ten with long names`, outside, !outside.length);
  own.close();
});

// (The long name and the notices are written into the page itself, and looked at before the menu draws anything again: this is only about how they are laid out.)
await part('long names, and much to say', async () => {
  cleared();
  const own = await open([420, 720]);
  await own.some();
  if (own.on('back') && own.seen(own.on('back'))) await own.click('back');
  await own.yours(); await pause(60);
  const page = own.one('.page'), body = own.body(), said = page.querySelector('.notices'), name = own.named('Nova').querySelector('.name > span');
  name.firstChild.data = 'W'.repeat(48);
  const at = box(name), tile = box(name.closest('.tile'));
  check('a long name without a space breaks, and stays on its tile', [at, tile].map(({ left, right }) => [left, right].map(Math.round)), at.left >= tile.left - 1 && at.right <= tile.right + 1 && at.height > 30);
  for (let n = 0; n < 12; n++) { const notice = own.d.createElement('div'), words = own.d.createElement('p'); notice.className = 'notice'; words.textContent = `${'W'.repeat(48)} wasn’t saved.`; notice.append(words); said.append(notice); }
  const [its, over, all] = [body, said, page].map(box);
  check('under many notices the list keeps a height it can be scrolled in', [its.height, all.height].map(Math.round), its.height >= all.height * .3 - 2 && its.bottom <= all.bottom + 1);
  check('and the notices scroll by themselves, none of them wider than the page', [over.bottom, its.top, said.scrollHeight, said.clientHeight, said.scrollWidth, said.clientWidth].map(Math.round), over.bottom <= its.top + 1 && said.scrollHeight > said.clientHeight + 50 && said.scrollWidth <= said.clientWidth);
  own.close();
});
cleared();
return JSON.stringify(results);
