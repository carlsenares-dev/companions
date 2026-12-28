// Runs inside the preview (tools/check-menu.mjs): somebody colors a companion in the menu, leaves, goes on with it, uses
// it and changes it, all through the events a person causes. Each window of the app is a preview of its own in a frame,
// so closing one, opening it again and two at once are what they are; they share what the browser keeps.
// Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js'), { markOf, newMadeId } = await import('/engine/made-file.js'), { emptySource, paint } = await import('/maker/source.js');
const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs'), { mountSettings } = await import('/preview/menu-here.js');
const { check, isNew, keyOf, menu, openWindow, part, pause, results, sourceOf, until } = await import('/tools/webkit/menu-window.js');
const draftOf = id => sourceOf(id)?.front.art.join('/') ?? '';
const drawingOf = (me, id) => me.made.drawing(id)?.source.front.art.join('/') ?? '';
const hasSquare = (art, [c, r]) => (art.split('/')[r]?.[c] ?? '.') !== '.';

document.querySelector('#settings').scrollIntoView();
let id = null, me = null;
// Where the two menus say the same thing.
const NOTE = isNew ? '.page .note' : '.hero .note', SETTINGS = STRINGS[isNew ? 'frame.settings' : 'lookAndLanguage'], onItsPage = () => me.focus() === (isNew ? `onscreen:${id}` : 'hero:onScreen');

await part('a menu without the editor', async () => {
  const root = document.createElement('div');
  root.style.cssText = 'position: fixed; left: 0; top: 0; width: 1040px; height: 700px; z-index: 9999';
  document.body.append(root);
  const { runtime, made } = window.__companion, panel = mountSettings({ root, runtime, made });
  panel.openMake({ draw: true });                              // (the page is as far as it goes)
  await pause(60);
  const text = root.querySelector('.page').textContent, small = root.querySelector('[data-focus="makeentry"] small')?.textContent;
  if (isNew) {
    root.querySelector('[data-focus="make:companion"]').click(); await pause(60);
    const ways = [...root.querySelectorAll('.page .tile')].map(node => node.dataset.focus);
    check('without `drawing` nothing of it is there', `${text.slice(0, 120)}; ${ways}`, text.includes(STRINGS['make.star']) && !text.includes(STRINGS['make.animation']) && ways.join() === 'made:choose,make:file' && !root.querySelector('.companion-maker'));
  } else check('without `drawing` nothing of it is there', `${small}; ${text.slice(0, 120)}`, small === STRINGS['made.entrySub'] && text.includes(STRINGS['made.about']) && !text.includes(STRINGS['made.color'])
    && root.querySelector('[data-focus="made:choose"]').classList.contains('primary') && !root.querySelector('.color, .unready, .companion-maker'));
  panel.destroy();
  root.remove();
});

await part('coloring a new one', async () => {
  me = await openWindow();
  await me.click('makeentry');
  const buttons = me.all('.page .btn.primary').map(b => b.textContent);
  // (On the new menu it begins with a companion from a player skin, and coloring is one page further.)
  check('“Make your own” begins with coloring one, its main button', buttons, isNew ? buttons.join() === STRINGS['make.choose'] : buttons.join() === STRINGS['made.colorStart'] && me.one('.page').textContent.includes(STRINGS['made.drop']));
  await me.click('made:color');
  // (The new menu has no bar on top.)
  const place = me.editor(), box = place.getBoundingClientRect(), body = isNew ? menu(me).getBoundingClientRect() : me.one('.body').getBoundingClientRect(), hasBar = isNew ? box.top === 0 : box.top > 40 && me.seen(me.on('pause'));
  check('the editor is over the list and the page, under the top bar', [box.left, box.top, box.width, box.height, body.top], box.left === 0 && box.width === 1040 && box.top === body.top && hasBar && Math.abs(box.bottom - 782) < 1 && !me.seen(me.one('.list')) && !me.seen(me.one('.page')));
  check('it has a name, and the keyboard is on the first choice', `${place.getAttribute('aria-label')}; ${me.focus()}`, place.getAttribute('aria-label') === STRINGS['made.color'] && me.focus() === 'start:legs');
  await me.click('start:noLegs'); await me.click('start:empty');
  check('then on the grid', me.focus(), me.focus() === 'grid');
  await me.body();
  const field = me.one('.ed-name');
  field.value = 'Nova'; field.dispatchEvent(new me.w.Event('input', { bubbles: true })); field.dispatchEvent(new me.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await me.kept();
  [{ id }] = me.drafts.all();
  check('what was colored is kept as a draft', me.bar(), hasSquare(draftOf(id), [5, 5]) && !me.made.isMade(id));
  await me.canUse();
  me.one('.ed-paper').focus(); await pause(700);
  // Everything that has the menu drawn again.
  const seen = new me.w.MutationObserver(() => {});
  seen.observe(me.one('.companion-editor'), { childList: true, subtree: true, attributes: true, characterData: true });
  seen.observe(me.editor(), { childList: true, attributes: true });
  const top = me.one('.top')?.firstElementChild;
  me.panel.refresh(); me.runtime.setOptions({ size: 6 }); await pause(60);
  me.runtime.setOptions({ companions: ['bit', 'spark'] }); await pause(60);
  for (const lang of ['de', 'en']) { me.runtime.setOptions({ language: lang }); await until(() => menu(me).lang === lang, lang); }
  me.runtime.setOptions({ alive: false }); await pause(60); me.runtime.setOptions({ alive: true, size: 5, companions: ['bit'] }); await pause(60);
  const changes = seen.takeRecords().map(({ type, target }) => `${type} ${target.className ?? ''}`);
  check('drawing the menu again never touches the editor', changes, !changes.length && place === me.editor() && me.focus() === 'grid' && (isNew || me.one('.top').firstElementChild !== top));
  seen.disconnect();
  me.close();
});

await part('the window is opened again', async () => {
  me = await openWindow();
  await me.click('makeentry');
  if (isNew) {                                                 // (there it stands in "Yours", a page of its own, with everything else somebody made)
    const goOn = me.one('.go-on')?.textContent, count = me.on('make:yours').textContent;
    await me.click('make:yours');
    const its = me.row(id);
    check('it is in the list as unfinished, and counts as nobody', `${its.textContent}; ${count}`, its.textContent.includes('Nova') && its.textContent.includes(STRINGS['make.unfinished'].replace('{what}', STRINGS['make.companion'])) && !its.querySelector('.sw') && !me.on(`roster:${id}`) && count.endsWith('1'));
    await until(() => { const c = me.row(id).querySelector('canvas'), { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height); return data.some(v => v); }, 'its picture');
    check('and the first page leads on with it', goOn, goOn === STRINGS['make.goOn'].replace('{name}', 'Nova'));
  } else {
  const row = me.row(id), count = me.on('filter:all').textContent;
  check('it is in the list as unfinished, and counts as nobody', `${row.textContent}; ${count}`, row.textContent.includes('Nova') && row.textContent.includes(STRINGS['made.unfinished']) && !row.querySelector('.sw') && count === `All · ${Object.keys(me.runtime.inspect.all).length}`);
  await until(() => { const c = me.row(id).querySelector('canvas'), { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height); return data.some(v => v); }, 'its picture');
  check('and under the first card, with its picture', me.one('.unfinished').textContent, me.one('.unfinished').textContent.includes('Nova') && !!me.one('.unfinished canvas'));
  const find = me.one('.search input'), search = async text => { find.value = text; find.dispatchEvent(new me.w.Event('input', { bubbles: true })); await pause(40); };
  await search('nov');
  const found = !!me.row(id);
  await search('novel');
  check('the search finds it by its name', found, found && !me.row(id));
  await search('');
  await me.click('filter:on');
  check('it isn’t among those on screen', me.all('.pick').length, !me.row(id));
  await me.click('filter:all');
  }
  await me.click(`continue:${id}`);
  await until(() => me.one('.ed-paper'), 'the grid');
  check('Continue goes on with it', `${me.one('.ed-name').value}; ${me.editor().getAttribute('aria-label')}; ${me.focus()}`, me.one('.ed-name').value === 'Nova' && me.editor().getAttribute('aria-label') === 'Coloring Nova' && me.focus() === 'grid');
  await me.canUse();
  const before = me.runtime.inspect.all, had = Object.keys(before).length;
  me.on('use').click(); me.on('use').click();                  // (quickly, twice)
  await me.gone(); await pause(300);
  check('“Use it”, pressed twice, makes one companion', Object.keys(me.runtime.inspect.all).length - had, Object.keys(me.runtime.inspect.all).length === had + 1 && me.made.isMade(id) && !me.drafts.all().length && !draftOf(id));
  check('it is on screen, and its page is open', `${me.title()}; ${me.focus()}`, me.runtime.getOptions().companions.includes(id) && me.cast.some(c => c.design.id === id) && me.title() === 'Nova' && onItsPage() && me.row(id).querySelector('.sw.on'));
});

await part('changing it', async () => {
  const before = drawingOf(me, id);
  await me.click('made:edit');
  await until(() => me.one('.ed-paper'), 'the grid');
  await me.stroke([2, 2], [6, 2]);
  await me.click('back');                                      // (long before a draft is sent by itself)
  await until(() => hasSquare(draftOf(id), [2, 2]), 'the draft');
  const note = () => me.one(NOTE)?.textContent ?? '';
  check('Back: its page says that there are unfinished changes', `${note()}; ${me.focus()}`, note().includes(STRINGS['made.unfinishedChanges']) && me.focus() === `continue:${id}` && !me.on('made:edit') && me.title() === 'Nova');
  check('its row has a pencil, and it is still a companion', me.row(id).innerHTML.includes(STRINGS['made.unfinishedChanges']), me.row(id).querySelector(`[aria-label="${STRINGS['made.unfinishedChanges']}"]`) && me.row(id).querySelector('.sw') && drawingOf(me, id) === before);
  await me.click(`discard:${id}`);
  await until(() => me.on(`undo:draft:${id}`), 'an Undo');
  check('Discard: they are gone, with an Undo', note(), note().includes(STRINGS['made.changesDiscarded']) && me.on('made:edit') && !draftOf(id) && !me.row(id).querySelector('[role="img"]'));
  await me.click(`undo:draft:${id}`);
  await until(() => me.on(`continue:${id}`), 'Continue');
  check('Undo brings them back', `${note()}; ${me.focus()}`, hasSquare(draftOf(id), [2, 2]) && me.focus() === `continue:${id}`);
  await me.click(`continue:${id}`);
  await until(() => me.one('.ed-paper'), 'the grid');
  await me.canUse(); await me.click('use');
  await me.gone(); await pause(200);
  check('“Use it” changes the companion', drawingOf(me, id).split('/')[2], hasSquare(drawingOf(me, id), [2, 2]) && !draftOf(id) && !me.on(`continue:${id}`) && me.title() === 'Nova');
  // The Undo of a Discard ends when the same one is colored again.
  await me.click('made:edit'); await until(() => me.one('.ed-paper'), 'the grid'); await me.stroke([0, 0]); await me.click('back');
  await me.click(`discard:${id}`); await until(() => me.on(`undo:draft:${id}`), 'an Undo');
  await me.click('made:edit'); await until(() => me.one('.ed-paper'), 'the grid'); await me.click('back'); await pause(60);
  check('opened again, there is no Undo for what was discarded', note(), !me.on(`undo:draft:${id}`) && me.on('made:edit') && me.focus() === 'made:edit');
});

// What is let go in the middle of something: a browser gives it to whatever is on top there.
async function dropOn(el, file) {
  const b = el.getBoundingClientRect(), there = me.d.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), dataTransfer = new me.w.DataTransfer();
  if (there.tagName === 'IFRAME') throw new Error('it lands in another page');
  dataTransfer.items.add(file);
  for (const type of ['dragover', 'drop']) if (there.dispatchEvent(new me.w.DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }))) throw new Error(`the browser goes on with the ${type}`);
}
const skin = async name => new File([await encodePng(TEST_SKINS.gardener.draw())], name, { type: 'image/png' });
await part('every way out', async () => {
  const wrong = [], squares = [[0, 0], [1, 1], [2, 0], [3, 1], [4, 0], [5, 1], [6, 0], [8, 0]];
  const ways = {
    Back: { go: () => me.click('back'), to: () => me.title() === 'Nova' },
    Escape: { go: () => { me.key('Escape', {}, me.one('.ed-paper')); }, to: () => me.title() === 'Nova', takesBack: true },
    'another page': { go: () => me.panel.choose('bit'), to: () => me.title() !== 'Nova' },
    'App settings': { go: () => me.panel.openApp(), to: () => me.title() === SETTINGS },
    'the menu closed': { go: () => { me.panel.hide(); me.panel.show(); }, to: () => me.seen(me.one('.list')) && me.title() === 'Nova' },
    'a new one, asked for by the host': { go: async () => { me.panel.openMake({ draw: true }); if (me.focus() !== 'start:legs') wrong.push(`the host's way to a new one is at ${me.focus()}`); await me.click('back'); }, to: () => me.title() === STRINGS[isNew ? 'make.new' : 'made.entry'] && me.focus() === 'made:color' },
    'a skin dropped on the preview': { go: async () => { await me.canUse(); await dropOn(me.one('.ed-stage iframe'), await skin('Fern.png')); }, to: () => me.title() === 'Fern' },
  };
  for (const [name, { go, to, takesBack }] of Object.entries(ways)) {
    me.panel.choose(id); await pause(60);
    await me.click(me.on('made:edit') ? 'made:edit' : `continue:${id}`);
    await until(() => me.one('.ed-paper'), `the grid (${name})`);
    const square = squares.shift();
    if (takesBack) { me.send('pointerdown', square); me.key('Escape', {}, me.one('.ed-paper')); if (!me.editor()) wrong.push('Escape in the middle of a stroke leaves'); me.send('pointerup', square); await me.stroke(square); }
    else me.send('pointerdown', square);                       // (still held)
    await go();
    await me.gone(name);
    await until(() => hasSquare(draftOf(id), square), `the last stroke (${name})`).catch(({ message }) => wrong.push(`${message}: ${square} isn’t in ${draftOf(id) || 'a draft'}, not sent yet: ${JSON.stringify(me.drafts.unsent())}, said: ${me.notices().join(' ')}`));
    if (!to()) wrong.push(`${name}: it’s at ${me.title()}`);
    if (me.w.document.querySelector('[data-maker]') || !me.seen(me.one('.page'))) wrong.push(`${name}: the page isn’t back`);
  }
  check('whichever way somebody leaves, the last stroke is kept and the page is the right one', wrong, !wrong.length);
  me.panel.choose(id); await pause(60);
  await me.click(`continue:${id}`); await until(() => me.one('.ed-paper'), 'the grid');
  me.send('pointerdown', [7, 1]);
  const hide = () => { Object.defineProperty(me.d, 'hidden', { value: true, configurable: true }); me.d.dispatchEvent(new me.w.Event('visibilitychange')); delete me.d.hidden; };
  hide();
  await until(() => hasSquare(draftOf(id), [7, 1]), 'the stroke');
  check('a page that is hidden keeps it too, and stays in the editor', !!me.editor(), me.editor());
  await me.click(me.one('.ed-color.on')); hide(); await pause(60);
  const untouched = !!me.one('.ed-chooser'), code = me.one('.ed-code');
  if (code) { code.value = '#e5484d'; code.dispatchEvent(new me.w.Event('input', { bubbles: true })); }
  hide();
  const isKept = await until(() => !me.one('.ed-chooser') && Object.values(sourceOf(id).colors).includes('#e5484d'), 'the color').then(() => true, () => false);
  check('a chooser in which nothing is changed stays open meanwhile, and one in which something is ends as a step', { untouched, then: !!me.one('.ed-chooser'), isKept }, untouched && isKept);
  me.key('z', { metaKey: true }, me.one('.ed-paper')); await pause(40);
  me.send('pointerdown', [8, 1]);
  const done = me.panel.finish();
  me.panel.lock(true);
  await done;
  check('a host that closes waits until it is kept', hasSquare(draftOf(id), [8, 1]), hasSquare(draftOf(id), [8, 1]) && me.editor().closest('[inert]') && !me.drafts.unsent().length);
  me.panel.lock(false);
  check('and when it stays open after all, coloring goes on', me.focus(), me.focus() === 'grid');
  await me.click('back');
});

// On a computer that is busy the preview can say nothing for seconds, here before it has seen the newest stroke. That says
// nothing about the drawing.
await part('a preview that has gone quiet', async () => {
  me.panel.choose(id); await pause(60);
  await me.click(`continue:${id}`); await until(() => me.one('.ed-paper'), 'the grid'); await me.canUse();
  // (Stopped while it loads, it would come to life after that.)
  await until(() => me.on('play:sleep') && !me.on('play:sleep').hasAttribute('aria-disabled'), 'the preview shows it', 60000);
  const quiet = me.one('.ed-stage iframe'), its = quiet.contentWindow;
  // (Nothing gets to it, and nothing in it goes on: its moves are signs of life, too.)
  its.postMessage = () => {}; its.requestAnimationFrame = () => 0; for (let n = 0; n < 9999; n++) its.clearInterval(n);
  await me.stroke([9, 1]);
  await until(() => me.one('.ed-stage iframe') !== quiet, 'another preview', 60000); await pause(300);
  check('a preview that says nothing is loaded again, and “Use it” can still be pressed', me.one('.ed-says')?.textContent, !me.on('use').hasAttribute('aria-disabled'));
  await me.click('undo');
  await me.click('back');
});

// Answers that come late: the menu asks the same object for them, here a slower one.
const slowly = (what, before, after = 0) => { const real = me.drafts[what]; me.drafts[what] = async (...how) => { await pause(before); const answer = await real(...how); await pause(after); return answer; }; return () => { me.drafts[what] = real; }; };
await part('answers that come late', async () => {
  let ends = slowly('open', 250);
  me.on(`continue:${id}`).click(); await pause(30);
  me.panel.choose('bit'); await pause(400);
  check('an opening that somebody has gone on from doesn’t come any more', me.title(), !me.editor() && me.title() !== 'Nova');
  ends();
  me.panel.choose(id); await pause(60);
  await me.click(`continue:${id}`); await until(() => me.one('.ed-paper'), 'the grid');
  await me.canUse();
  ends = slowly('use', 0, 400);
  me.on('use').click(); await until(() => me.on('use').getAttribute('aria-busy'), 'a busy button');
  await me.stroke([9, 13]);
  await until(() => !me.on('use').hasAttribute('aria-busy'), 'the answer');
  await until(() => me.notices().length, 'what it says');
  check('colored since “Use it”: the editor stays and says so, and that isn’t part of the companion', me.notices(), me.editor() && me.notices().join() === STRINGS['made.sinceOn'] && !hasSquare(drawingOf(me, id), [9, 13]) && hasSquare(drawingOf(me, id), [8, 1]));
  await me.click('back');
  await until(() => hasSquare(draftOf(id), [9, 13]), 'the new draft');
  check('it is a draft of the companion', `${me.one(NOTE)?.textContent}; ${me.notices()}`, me.on(`continue:${id}`) && !me.notices().length);
  await me.click(`continue:${id}`); await until(() => me.one('.ed-paper'), 'the grid'); await me.canUse();
  me.on('use').click(); await until(() => me.on('use').getAttribute('aria-busy'), 'a busy button');
  await me.click('back');
  const field = () => me.one(isNew ? '[data-focus="appentry"]' : '.search input');
  me.panel.openApp(); field().focus();
  await until(() => hasSquare(drawingOf(me, id), [9, 13]), 'the companion'); await pause(600);
  check('left meanwhile: no page opens and the focus stays, but it was used', `${me.title()}; ${me.d.activeElement.type}`, me.title() === SETTINGS && me.d.activeElement === field() && !me.editor());
  // The window begins to close and stays open after all, and by then the editor is gone.
  me.panel.choose(id); await pause(60);
  await me.click('made:edit'); await until(() => me.one('.ed-paper'), 'the grid');
  await me.stroke([8, 14]); await me.canUse(); await me.click('use');
  const finished = me.panel.finish();
  me.panel.lock(true);
  await finished; await until(() => !me.editor(), 'its page');
  me.panel.lock(false); await pause(60);
  check('used while the menu was locked: afterwards the keyboard is on its page', me.focus(), onItsPage());
  ends();
});

// The other window can know Nova long before it hears about the draft that goes with her.
const bothThere = other => other.made.isMade(id) && other.drafts.all().some(one =>
  one.id === id && one.source && hasSquare(one.source.front.art.join('/'), [10, 13]));
await part('what can’t be kept', async () => {
  me.panel.choose(id); await pause(60);
  await me.click('made:edit'); await until(() => me.one('.ed-paper'), 'the grid');
  await until(() => window.__companion.made.isMade(id), 'the companion in the other window');
  if (bothThere(window.__companion)) throw new Error('the companion alone counted as having the new draft');
  const real = me.w.Storage.prototype.setItem;
  me.w.Storage.prototype.setItem = function (key, value) { if (key.includes('draft.')) throw new Error('full'); return real.call(this, key, value); };
  await me.stroke([10, 13]);
  await until(() => me.bar()?.includes('Not kept'), '“Not kept”');
  check('why it isn’t kept stands above the menu', me.notices(), me.notices().join() === STRINGS['made.draft.no.write-failed'] && me.one('.notices button') === null);
  me.w.Storage.prototype.setItem = real;
  await until(() => me.bar() === 'Draft kept', 'the next try', 9000);
  check('a later try that works is said too, and the words go', me.bar(), !me.notices().length && hasSquare(draftOf(id), [10, 13]));
});

await part('in two windows', async () => {
  const place = me.editor(), other = window.__companion;
  await until(() => bothThere(other), 'the companion and its latest stroke in the other window');
  const removed = await other.made.remove(id);
  if (removed.id !== id) throw new Error(`deleting the companion: ${JSON.stringify(removed)}`);
  await until(() => !me.made.isMade(id) && !me.drafts.isKept(id), 'both the companion and its draft to go here');
  check('deleted in another window: the editor stays open', me.title(), place === me.editor() && me.one('.ed-paper'));
  await me.stroke([11, 13]);
  await until(() => me.notices().length, 'what became of it');
  await me.stroke([12, 13]); await me.kept();
  const [left] = me.drafts.all().filter(one => one.new);
  check('coloring goes on as one of its own, said once', me.notices(), me.notices().join() === STRINGS['made.draft.keptAsNew'] && place === me.editor() && left.id !== id && hasSquare(draftOf(left.id), [12, 13]));
  await me.click('back');
  if (isNew) { await me.click('makeentry'); await me.click('make:yours'); }     // (there its companion's page is gone, and it stands with the others that aren't finished)
  check('and Back finds it in the list', `${me.focus()}; ${me.row(left.id)?.textContent}`, me.row(left.id)?.textContent.includes(isNew ? STRINGS['make.unfinished'].replace('{what}', STRINGS['make.companion']) : STRINGS['made.unfinished']));
  await me.click(me.one('.notices button'));
  check('its words go with OK', me.notices(), !me.notices().length);
  id = left.id;
}, () => {
  const state = win => ({ made: win.made.isMade(id), drafts: win.drafts.all().map(one => one.id), unsent: win.drafts.unsent() });
  return { id, here: state(me), other: state(window.__companion), editor: !!me.editor(), bar: me.bar(), focus: me.focus(), notices: me.notices() };
});

await part('keys, and a narrow window', async () => {
  const OPENS = isNew ? `continue:${id}` : `roster:${id}`;
  await me.click(`roster:${id}`); await until(() => me.one('.ed-paper'), 'the grid');
  await me.stroke([13, 14]); await me.kept();
  // (Without a bar on top there is nothing else that could have the keyboard: then it's nowhere.)
  if (isNew) me.d.activeElement.blur(); else me.on('pause').focus();
  const undone = me.key('z', { metaKey: true }); await me.kept(); await until(() => !hasSquare(draftOf(id), [13, 14]), 'the undo');
  check('Undo belongs to the editor, also from the top bar', undone.defaultPrevented, undone.defaultPrevented && (isNew || me.focus() === 'pause'));
  await me.click('back');
  check('Back goes to what opened it', me.focus(), me.focus() === OPENS || me.focus() === 'pause');
  me.close();
  me = await openWindow([420, 760]);
  await me.click(me.one('.back'));                             // (the file preview.js drops has opened “Make your own”)
  await me.click(`roster:${id}`); await until(() => me.one('.ed-paper'), 'the grid');
  const box = me.editor().getBoundingClientRect();
  check('in a narrow window the editor has it all, without the list', [box.width, box.height], Math.round(box.width) === 420 && box.height > 650 && !me.seen(me.one('.list')));
  await me.click('back');
  check('and Back is the way to the list', me.focus(), me.seen(isNew ? me.row(id) : me.one('.list')) && me.focus() === OPENS);
  const all = me.drafts.all().length;
  if (!isNew) await me.click('makeentry');
  await me.click('made:color'); me.key('Escape'); await me.gone();
  check('Escape at the first question goes back, and nothing is kept of it', me.focus(), me.drafts.all().length === all && me.focus() === 'made:color');
  // Used, and left on the page of the companion that came out of it: the row that opened it isn't to be seen there.
  if (!isNew) await me.click(me.one('.back'));
  await me.click(`roster:${id}`); await until(() => me.one('.ed-paper'), 'the grid'); await me.canUse();
  const ends = slowly('use', 0, 300);
  me.on('use').click(); await until(() => me.on('use').getAttribute('aria-busy'), 'a busy button');
  await me.stroke([14, 14]);
  await until(() => !me.on('use').hasAttribute('aria-busy'), 'the answer');
  await me.click('back'); await pause(60);
  check('used and colored on, Back goes to the companion’s page, and the keyboard to what is to be seen there', me.focus(), me.focus() === `continue:${id}` && me.seen(me.d.activeElement) && !me.seen(me.row(id)));
  ends();
  me.close();
});

// A ready shape is chosen, which is no step.
await part('a ready shape', async () => {
  me = await openWindow();
  const names = () => me.drafts.all().map(one => one.name), had = names().length;
  const rename = name => { const field = me.one('.ed-name'); field.focus(); field.value = name; field.dispatchEvent(new me.w.Event('input', { bubbles: true })); };
  const shape = async name => { await me.click('makeentry'); await me.click('made:color'); rename(name); await until(() => me.one('[data-shape]'), 'the shapes'); await me.click(me.one('[data-shape]')); await me.click('back'); await pause(60); };
  await shape('');
  check('without a name it was only tried: nothing is kept', names(), names().length === had);
  await shape('Kiwi');
  const mine = me.drafts.all().find(one => one.name === 'Kiwi')?.id;
  check('with a name it is there to go on with', names(), names().length === had + 1 && mine && (isNew || me.row(mine).textContent.includes('Kiwi')) && me.focus() === 'made:color');
  await me.click(`continue:${mine}`); await until(() => me.one('.ed-paper'), 'the grid');
  rename(''); await me.click('back'); await pause(60);
  const listed = me.row(mine).textContent;
  await me.click(`continue:${mine}`); await until(() => me.one('.ed-paper'), 'the grid');
  check('its name taken away: that stays so, in the list and opened again', `${listed}; “${me.one('.ed-name').value}”`, listed.includes(STRINGS['made.myDrawing']) && me.one('.ed-name').value === '');
  await me.click('back'); await me.click(`discard:${mine}`); await pause(60);
  me.close();
});

// The list draws only what changed (roster.js), so whatever a row of an unfinished one shows has to reach it. The other
// window changes them here, while this one shows the list. (On the new menu that is "Yours", which has no search and no other look.)
const square = (source, squares, color) => paint(source, 'front', squares, color), block = (from, to) => Array.from({ length: (to - from + 1) ** 2 }, (_, i) => [from + i % (to - from + 1), from + Math.floor(i / (to - from + 1))]);
await part('the list while unfinished ones change', async () => {
  me = await openWindow();
  const there = window.__companion.drafts, luma = newMadeId(), blue = square(emptySource('noLegs', 16, 16), block(4, 9), '#3db4f5'), red = square(blue, block(4, 9), '#e5484d');
  const row = () => me.row(luma), picture = () => row()?.querySelector('canvas'), inIt = ([r, g, b]) => {
    const { data } = picture().getContext('2d').getImageData(0, 0, picture().width, picture().height);
    for (let i = 0; i < data.length; i += 4) if (data[i] === r && data[i + 1] === g && data[i + 2] === b && data[i + 3] === 255) return true;
    return false;
  }, BLUE = [61, 180, 245], RED = [229, 72, 77];
  // (A picture is drawn when it comes into view.)
  const pictured = (color, what) => until(() => { row()?.scrollIntoView({ block: 'nearest' }); return row() && inIt(color); }, what);
  let other = 'tux';                                           // (not one on screen: some change their colors for fun)
  if (isNew) { other = newMadeId(); await there.keep(other, square(emptySource('noLegs', 16, 16), block(4, 9), '#40a060'), 'Moss'); await until(() => me.drafts.all().length, 'the first one here'); await me.click('makeentry'); await me.click('make:yours'); }
  await there.keep(luma, blue, 'Luma');
  await pictured(BLUE, 'its row, with its picture');
  const first = row(), tux = me.row(other);
  if (isNew) check('one that is begun in another window comes into the list', first.textContent, first.querySelector('.name').textContent === `Luma${STRINGS['make.unfinished'].replace('{what}', STRINGS['make.companion'])}`);
  else check('one that is begun in another window comes into the list', first.textContent, first.textContent === `Luma${STRINGS['made.unfinished']}` && first.closest('.group').querySelector('h3').textContent.startsWith('Yours'));
  me.panel.refresh(); await pause(60); if (!isNew) await me.click('roster:bit');
  check('nothing changed: its row stays the element it is, and its picture too', me.focus(), row() === first && me.row(other) === tux && inIt(BLUE));
  await there.keep(luma, red, 'Luma');
  await pictured(RED, 'the new picture');
  check('colored on: the list shows how it looks now, and makes nobody else anew', { before: inIt(BLUE), its: row() !== first, others: me.row(other) === tux }, !inIt(BLUE) && (isNew || row() !== first) && me.row(other) === tux);
  await there.keep(luma, red, 'Lumen');
  await until(() => row()?.textContent.startsWith('Lumen'), 'the new name');
  await pictured(RED, 'its picture');
  const called = () => (isNew ? row().querySelector('button').getAttribute('aria-label').split(',')[0] : row().querySelector('button').title);
  check('renamed: the new name, on its button too', called(), called() === 'Lumen');

  // A search, with both kinds in the list.
  const shown = () => me.all(isNew ? '.page .tile .name > span' : '.pick').map(b => (isNew ? b.textContent : b.dataset.focus.slice(7))), everyone = shown().join();
  if (!isNew) {
  const find = me.one('.search input'), search = async text => { find.value = text; find.dispatchEvent(new me.w.Event('input', { bubbles: true })); await pause(60); };
  const stops = () => me.all('.pick').filter(b => b.tabIndex === 0).length;
  await search('lume');
  check('a search that finds only it: it is there, and nothing says that there is nobody', shown(), shown().join() === luma && !me.one('.list .empty') && stops() === 1);
  await search('penguin');
  check('one that finds others leaves it out', shown(), shown().length > 0 && !shown().includes(luma));
  await search('');
  await pictured(RED, 'its picture');
  check('and after it all are there again, in their order, with one stop for the Tab key', shown().length, shown().join() === everyone && stops() === 1);
  await me.click('list:grid');
  await until(() => me.one('.tile.unready canvas'), 'the pictures');
  check('as pictures too', me.one('.tile.unready').textContent, me.all('.tile.unready').some(tile => tile.textContent === `Lumen${STRINGS['made.unfinished']}`));
  await me.click('list:list'); await pictured(RED, 'the rows');
  }

  // Discarded there, and here.
  await there.discard(luma);
  await until(() => !row(), 'it to go');
  await there.undoDiscard(luma);
  await pictured(RED, 'it to come back');
  check('discarded in another window it goes, and comes back with its picture', row().textContent, row().textContent.startsWith('Lumen') && shown().join() === everyone);
  if (isNew) await me.click(`more:companion ${luma}`); else await me.click('makeentry');
  await me.click(isNew ? me.all('.pop button').find(node => node.textContent === STRINGS['made.discard']) : `discard:${luma}`);
  await until(() => !row(), 'it to go');
  await me.click(`undo:draft:${luma}`);
  await pictured(RED, 'it to come back');
  check('the same here, in the list and under the first card', me.focus(), me.focus() === `continue:${luma}` && row().textContent.startsWith('Lumen') && shown().join() === everyone);

  // One that a newer version wrote has no picture here: it is listed, and it doesn't have the others drawn again either.
  const newer = newMadeId();
  localStorage.setItem(keyOf(luma).replace(luma, newer), `1 ${JSON.stringify({ format: 'companion-draft', version: 99 })}`);
  me.close(); me = await openWindow();
  if (isNew) { await me.click('makeentry'); await me.click('make:yours'); }
  await until(() => me.row(newer) && row(), 'both rows');
  const locked = me.row(newer);
  me.panel.refresh(); await pause(60);
  locked.querySelector('button').click(); await pause(60);
  const says = isNew ? locked.querySelector('button').title : locked.textContent;
  check('one from a newer version says so, stays the element it is, and doesn’t open', says, says.includes(STRINGS[isNew ? 'made.draft.no.locked' : 'made.newerDraft']) && me.row(newer) === locked && !me.editor());
  localStorage.removeItem(keyOf(newer));
  for (let i = 0; i < 2; i++) await there.discard(luma);      // (the first time it says that the other window has changed it)
  if (isNew) await there.discard(other);
  me.close();
});

// What somebody says about its eyes, arms and legs is part of what is kept.
await part('eyes, arms and legs', async () => {
  me = await openWindow();
  const had = new Set(me.drafts.all().map(one => one.id));
  await me.click('makeentry'); await me.click('made:color'); await me.click('start:legs'); await me.click('start:empty');
  for (let r = 4; r < 12; r++) await me.stroke([4, r], [7, r]);
  await me.click(me.one('[data-color="#1b2a40"]')); await me.stroke([6, 6], [6, 7]);
  await me.kept();
  const mine = me.drafts.all().find(one => !had.has(one.id)).id, front = () => sourceOf(mine)?.front;
  await me.click('known:eyes'); await me.stroke([6, 6]);       // (while none are known the next click is on one)
  for (const [part, kind] of [['legs', 'block2'], ['arms', 'block']]) { await me.click(`known:${part}`); await me.click(`ready:${part}:${kind}`); }
  // Leaving in the middle of dragging the arms: they stay where they are by then.
  await me.kept(); await until(() => front().arms.how === 'added', 'the arms');
  const was = front().arms.row, box = me.one('.ed-mark.added').getBoundingClientRect(), sq = parseFloat(me.one('.ed-paper').style.getPropertyValue('--sq'));
  const drag = (type, dy) => me.one('.ed-paper').dispatchEvent(new me.w.PointerEvent(type, { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 + dy, pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, buttons: 1, isPrimary: true, bubbles: true, cancelable: true }));
  drag('pointerdown', 0); drag('pointermove', sq);
  await me.click('back');
  await until(() => front().arms.row === was + 1, 'the arms where they were dragged');
  check('left while the arms were dragged: they are kept where they were by then, with its eyes and legs', { eyes: front().eyes, arms: front().arms.how, legs: front().legs.how },
    String(front().eyes.boxes) === '6,6,6,7,9,6,9,7' && front().legs.how === 'added' && !me.editor());
  const kept = markOf(sourceOf(mine)), says = part => me.on(`known:${part}`).textContent;
  me.close(); me = await openWindow();
  await me.click(`roster:${mine}`); await until(() => me.one('.ed-paper'), 'the grid');
  await until(() => me.on('known:arms') && says('arms').endsWith('Added'), 'what is known of it');
  await me.click('known:eyes');
  const frames = me.all('.ed-mark').length;
  check('opened again from the list it still has them, with frames around its eyes', `${says('eyes')}, ${says('arms')}, ${says('legs')}; ${frames}`, frames === 2 && says('legs').endsWith('Added') && markOf(sourceOf(mine)) === kept);
  // Escape: first what is open in the editor, then the editor.
  me.one('.ed-paper').focus(); me.key('Escape'); await pause(40);
  check('Escape closes the row that is open, and the editor only then', me.focus(), !me.all('.ed-mark').length && !!me.editor());
  await me.canUse(); await me.click('use'); await me.gone(); await pause(200);
  const { body } = me.runtime.inspect.all[mine].design;
  check('used, it is a companion with those eyes, arms and legs', { eyes: body.eyes, arms: body.arms, legs: body.legs }, me.runtime.getOptions().companions.includes(mine) && body.arms?.style === 'block' && body.legs?.style === 'block' && body.eyes.at.length === 2);
  await me.click('made:edit'); await until(() => me.on('known:arms') && says('arms').endsWith('Added'), 'what is known of it');
  check('and Edit has them too', says('eyes'), says('legs').endsWith('Added') && markOf(me.made.drawing(mine).source) === kept);
  await me.click('back');
  await me.made.remove(mine);
  me.close();
});

// Two of ours from an empty grid, the way somebody colors: an outline and a fill with both halves at once, then what is only
// on one side, Bit's colors from Bit, who is on screen, the others by their code, and what the editor finds or adds by itself. (The figures of tools/check-editor.mjs are
// colored row by row, with everything marked by hand and outside the menu.)
await part('Bit and Clawd', async () => {
  const [bit, clawd] = await Promise.all(['bit', 'clawd'].map(async name => (await fetch(`/companions/${name}/design.json`)).json()));
  let fromHand = 0;
  const color = async code => {
    await me.click('color:+');
    const swatch = me.one(`.ed-hand [aria-label="Bit"] [data-color="${code.toLowerCase()}"]`), field = me.on('code');
    if (swatch) { fromHand++; await me.click(swatch); if (field.value.toLowerCase() !== code.toLowerCase()) throw new Error('one click takes a color'); }
    else { field.value = code; field.dispatchEvent(new me.w.Event('input', { bubbles: true })); }
    await me.click('chooser:done');
  };
  const start = async kind => { await me.click('makeentry'); await me.click('made:color'); await me.click(`start:${kind}`); await me.click('start:empty'); };
  const name = async text => { const field = me.one('.ed-name'); field.value = text; field.dispatchEvent(new me.w.Event('input', { bubbles: true })); field.dispatchEvent(new me.w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await pause(40); };
  const use = async () => { await me.canUse(); await me.click('use'); await me.gone(); await pause(200); };
  const idOf = called => Object.values(me.runtime.inspect.all).find(({ design }) => design.name === called && me.made.isMade(design.id))?.design.id;
  // The drawing in colors, square by square.
  const inColors = ({ art, palette }) => art.map(row => [...row].map(ch => palette[ch]?.toLowerCase() ?? '-').join()).join('/');
  const fileOf = one => { const key = [`companion.made.${one}`, `made.${one}`].find(key => localStorage.getItem(key) !== null); return localStorage.getItem(key)?.replace(/^\d+ /, '') ?? ''; };
  me = await openWindow();

  await start('noLegs');
  await me.stroke([8, 1], [3, 1], [2, 2], [1, 3], [1, 11], [2, 12], [3, 13], [8, 13]);
  await me.click('tool:fill'); await me.stroke([6, 6]);
  await me.click('tool:mirror'); await me.click('tool:pencil');
  for (const [code, ...strokes] of [
    ['#8FDCFF', [[12, 1], [3, 1], [2, 2], [1, 3], [1, 9]], [[5, 2], [6, 2]], [[2, 3]]],
    ['#EAF9FF', [[3, 2], [4, 2]], [[3, 3]]],
    ['#2A95DE', [[14, 3], [14, 11]], [[13, 11]], [[2, 12], [13, 12]]],
    ['#1F78C2', [[3, 13], [12, 13]]],
    ['#FF8FB0', [[3, 9]], [[12, 9]]],
    ['#1B2A40', [[7, 9], [8, 9]]],
  ]) { await color(code); for (const squares of strokes) await me.stroke(...squares); }
  await me.click('known:eyes'); await me.click('ready:eyes:bead');
  await until(() => me.on('known:mouth').textContent.endsWith('1 found'), 'its mouth, found by itself');
  check('all of Bit’s colors were at hand, one click each', fromHand, fromHand === 6);
  await name('Pixel'); await use();

  await start('legs');
  await color('#D77757');
  await me.stroke([7, 5], [2, 5], [2, 6], [7, 6], [7, 7], [0, 7], [2, 7], [2, 8], [7, 8]);
  await me.stroke([3, 9]); await me.stroke([5, 9]);
  await color('#211A16'); await me.stroke([4, 6]);
  await me.click('blink:click'); await me.stroke([4, 6]);
  await name('Clay'); await use();

  const ids = [idOf('Pixel'), idOf('Clay')], [pixel, clay] = ids.map(one => me.runtime.inspect.all[one]?.design.body), files = ids.map(fileOf);
  check('Bit has its squares and its eyes where Bit has them, from the front and its eyes also from the side', { eyes: pixel?.eyes, side: pixel?.side.eyes },
    inColors(pixel) === inColors(bit.body) && pixel.eyes.style === bit.body.eyes.style && String(pixel.eyes.at) === String(bit.body.eyes.at) && String(pixel.side.eyes) === String(bit.body.side.eyes));
  const dark = [...pixel.side.art[8]].flatMap((ch, c) => (pixel.palette[ch]?.toLowerCase() === '#1b2a40' ? [c] : [])), [near, far] = pixel.side.eyes.map(([c]) => c);
  check('and its mouth, found by itself: from the side it’s whole and between its eyes', { mouths: [pixel.mouths, pixel.side.mouths], dark, near, far },
    String(pixel.mouths) === '6.5,8' && dark.length === 2 && dark[1] === dark[0] + 1 && dark[0] > near && dark[1] < far && String(pixel.side.mouths) === `${dark[0] + 0.5},8`);
  check('Clawd has its size, two eyes, two arms and four legs, all found by themselves', { eyes: clay?.eyes, arms: clay?.arms, legs: clay?.legs },
    [clay.art[0].length, clay.art.length].join() === clawd.shapes.normal.slice(0, 2).join() && clay.eyes.style === clawd.body.eyes.style && clay.eyes.at.length === 2 && clay.arms?.row === 2 && clay.legs.cols.length === 4);

  me.close(); me = await openWindow();
  const wrong = [];
  for (const [i, one] of ids.entries()) {
    const kept = JSON.stringify(me.made.drawing(one)?.source);
    if (!kept || fileOf(one) !== files[i]) wrong.push(`${one}: another file after closing`);
    await me.click(`roster:${one}`); await me.click('made:edit'); await until(() => me.one('.ed-paper'), 'the grid');
    await use();
    if (JSON.stringify(me.made.drawing(one)?.source) !== kept || fileOf(one) !== files[i]) wrong.push(`${one}: Edit and “Use it” changed it`);
  }
  check('closed and opened again, Edit and “Use it” without a change leave the same drawing and the same companion', wrong, !wrong.length && files.every(file => file.length > 100));
  for (const one of ids) await me.made.remove(one);
  me.close();
});

await part('its animations, in the smallest window', async () => {
  me = await openWindow([760, 520]);
  const had = new Set(me.drafts.all().map(one => one.id));
  await me.click('makeentry'); await me.click('made:color'); await me.click('start:legs'); await me.click('start:empty');
  for (let r = 4; r < 12; r++) await me.stroke([4, r], [7, r]);
  await me.kept();
  const mine = me.drafts.all().find(one => !had.has(one.id)).id, now = as => me.on(`moment:${as}`)?.querySelector('small').textContent;
  await me.click('tab:moves'); await until(() => now('sleep'), 'what it does in each moment');
  await me.click('moment:idle'); await until(() => me.one('.ed-tile') && !me.one('.ed-tile canvas:not(.ed-drawn)'), 'the pictures');
  const card = me.one('.ed-moves').getBoundingClientRect(), head = me.on('moment:idle').getBoundingClientRect(), whole = me.all('.ed-tile').filter(tile => { const b = tile.getBoundingClientRect(); return b.top >= card.top - 1 && b.bottom <= card.bottom + 1; }).length;
  check('an open row shows its head and at least a line of whole tiles', { head: Math.round(head.top - card.top), room: Math.round(card.height), whole }, head.top >= card.top - 1 && whole >= 3);
  await me.click('moment:sleep'); await until(() => me.on('move:sleep:dig'), 'its tiles');
  await me.click('move:sleep:dig'); await until(() => sourceOf(mine)?.picks.sleep === 'dig', 'the pick is in the draft');
  const said = now('sleep');
  me.key('Escape', {}, me.on('move:sleep:dig')); await pause(40);
  check('a click picks one, and Escape closes the row before the editor', `${said}; ${me.focus()}`, said === 'Digs in' && me.focus() === 'moment:sleep' && !me.one('.ed-tile') && !!me.editor());
  await me.click('moment:pointer'); await until(() => me.on('move:pointer:nekochase'), 'its tiles');
  await me.click('move:pointer:nekochase'); await until(() => sourceOf(mine)?.picks.pointer === 'nekochase', 'the pick is in the draft');
  const off = me.one('.ed-known[data-part="pointer"] > .ed-words'), words = off.textContent, line = off.getBoundingClientRect();
  const group = STRINGS[isNew ? 'moves.free' : 'group.idle'];
  check('the row for the pointer says that its switch is off, and where that is', `${words}; ${Math.round(line.height)} px`, words === `“Pointer play” is off. You can switch it on under “${group}” on its page.` && line.height > 0);
  me.key('Escape', {}, me.on('move:pointer:nekochase')); await pause(40);
  me.key('Escape'); await me.gone();
  await me.click(`continue:${mine}`); await until(() => me.one('.ed-paper'), 'the grid');
  await me.click('tab:moves'); await until(() => now('sleep'), 'what it does in each moment');
  check('left and gone on with, it still has both, and the row for the pointer names nothing while its switch is off', `${now('sleep')}; ${now('pointer')}; ${sourceOf(mine)?.picks.pointer}`,
    now('sleep') === said && now('pointer') === STRINGS['editor.noMoves'] && sourceOf(mine)?.picks.pointer === 'nekochase');
  await me.click('back'); await me.drafts.discard(mine);
  me.close();
});

// One that somebody draws for it has a screen of its own inside the editor, and the menu around both knows of one editor: its keys,
// its ways out and its Undo mean what is seen.
await part('an animation of its own', async () => {
  me = await openWindow([760, 520]);
  const had = new Set(me.drafts.all().map(one => one.id));
  await me.click('makeentry'); await me.click('made:color'); await me.click('start:legs'); await me.click('start:empty');
  for (let r = 4; r < 12; r++) await me.stroke([4, r], [7, r]);
  await me.kept();
  const mine = me.drafts.all().find(one => !had.has(one.id)).id, plays = () => sourceOf(mine)?.plays ?? [], isOpen = () => !!me.one('.companion-editor.ed-play') && !me.one('.ed-play-start');
  const inIt = hex => plays().some(({ pictures }) => pictures.some(({ art }) => [...art.join('')].some(ch => sourceOf(mine).colors[ch]?.slice(0, 7).toLowerCase() === hex))), color = hex => me.click(me.one(`[data-color="${hex}"]`));
  const hide = () => { Object.defineProperty(me.d, 'hidden', { value: true, configurable: true }); me.d.dispatchEvent(new me.w.Event('visibilitychange')); delete me.d.hidden; };
  await me.click('tab:moves'); await until(() => me.on('own:make') && !me.on('own:make').hasAttribute('aria-disabled'), 'the way to one of its own');
  const card = me.one('.ed-moves').getBoundingClientRect(), way = me.on('own:make').getBoundingClientRect();
  check('in the smallest window the way to one is seen at once', { top: Math.round(way.top - card.top), room: Math.round(card.height) }, way.top >= card.top && way.bottom <= card.bottom);

  // Keys from the top bar.
  await me.click('own:make'); await until(() => me.on('when:sleep'), 'its first question');
  const above = () => (isNew ? me.d.activeElement.blur() : me.on('pause').focus());     // (without a bar on top the keyboard is nowhere then)
  above(); const first = me.key('Escape'); await pause(60);
  check('Escape from the top bar goes back to the companion, not out', me.focus(), first.defaultPrevented && !me.one('.ed-play') && !!me.editor() && !me.one('.ed-moves').hidden);
  await me.click('own:make'); await until(() => me.on('when:sleep'), 'its first question');
  me.key('Escape'); await pause(60);
  check('from its first question, too', me.focus(), !me.one('.ed-play') && !!me.editor() && me.focus() === 'own:make' && !plays().length);
  await me.click('own:make'); await until(() => me.on('when:sleep'), 'its first question');
  await me.click('when:sleep'); await me.click('begin:still'); await until(() => plays().length === 1, 'its first draft');
  await color('#e5484d'); await me.stroke([6, 6]); await until(() => inIt('#e5484d'), 'the stroke');
  above(); const undone = me.key('z', { metaKey: true }); await until(() => !inIt('#e5484d'), 'the undo');
  check('Undo from the top bar goes to the animation', me.focus(), undone.defaultPrevented && isOpen() && (isNew || me.focus() === 'pause') && plays().length === 1);
  me.send('pointerdown', [6, 6]); hide(); await until(() => inIt('#e5484d'), 'the stroke');
  check('a page that is hidden keeps the stroke that is held, and stays there', isOpen(), isOpen());
  const [{ id: its }] = plays();
  me.one('.ed-paper').focus(); me.key('Escape'); await pause(60);
  check('Escape goes back to the companion, on that animation', me.focus(), !me.one('.ed-play') && !!me.editor() && me.focus() === `own:${its}`);
  me.key('Escape'); await pause(40); const closed = me.focus(); me.key('Escape'); await me.gone();
  check('the next one closes the row, and only then the editor', closed, closed === 'moment:sleep' && plays().length === 1);

  // Every way out while its screen is open.
  const wrong = [], again = async () => {
    if (!me.editor()) await me.click(`roster:${mine}`);   // (nobody has used it yet: its row goes on with it)
    await until(() => me.one('.ed-paper'), 'the grid'); await me.click('tab:moves'); await until(() => me.on('moment:sleep'), 'its rows');
    if (!me.on(`own:${its}`)) await me.click('moment:sleep'); await until(() => me.on(`own:change:${its}`) && !me.on(`own:change:${its}`).hasAttribute('aria-disabled'), 'the animation in its list');
    await me.click(`own:change:${its}`); await until(isOpen, 'its pictures');
  };
  const ways = {
    'another page': { hex: '#f58f3c', go: () => me.panel.choose('bit'), after: () => me.gone('another page') },
    'the menu closed': { hex: '#ffd34e', go: () => { me.panel.hide(); me.panel.show(); }, after: () => me.gone('the menu closed') },
    'a host that closes': { hex: '#96d35f', go: async () => { const done = me.panel.finish(); me.panel.lock(true); await done; if (me.drafts.unsent().length) wrong.push('finish: not all of it is sent'); me.panel.lock(false); }, after: async () => { if (!isOpen()) wrong.push('finish: its screen is gone, although the menu stayed open'); me.panel.choose('bit'); await me.gone('finish'); } },
    // (What the preview keeps it writes a moment later, so there it's only sure once it's kept.)
    'the window loaded anew': { hex: '#e5484d', go: async () => { const were = JSON.stringify(plays()); me.send('pointerup', [5, 8]); await until(() => JSON.stringify(plays()) !== were, 'the stroke is kept'); me.w.isLeft = true; me.w.location.reload(); },
      after: async () => { await until(() => !me.w.isLeft && me.w.__companion && me.w.ready, 'the window again', 60000); me.close(); me = await openWindow([760, 520]); } },   // (WebKit stands still for good when a frame goes whose modules are still loading)
  };
  for (const [name, { hex, go, after }] of Object.entries(ways)) {
    await again();
    const pictures = () => JSON.stringify(plays().map(one => one.pictures)), was = pictures();
    await color(hex); me.send('pointerdown', [5, 8]);    // (still held)
    await go();
    await until(() => pictures() !== was, `the last stroke (${name})`).catch(({ message }) => wrong.push(message));
    await after();
    if (plays()[0]?.id !== its) wrong.push(`${name}: the animation is gone`);
  }
  await again();
  check('whichever way somebody leaves its screen, it’s in its list with the last stroke', wrong, !wrong.length);

  // “Use it” there, and the menu is to close in the same moment.
  await until(() => !me.on('use').hasAttribute('aria-disabled'), '“Use it” can be pressed');
  me.on('use').click(); const done = me.panel.finish(); await done;
  check('a host that closes waits for “Use it” there: it’s picked, also with nothing changed in it', sourceOf(mine).picks, sourceOf(mine).picks.sleep === its && !me.one('.ed-play') && !!me.editor());
  await me.canUse(); await me.click('use'); await me.gone(); await pause(200);
  const { design } = me.runtime.inspect.all[mine];
  check('and the companion that comes out of it has it', { sleep: design.moves.sleep, plays: design.plays?.map(({ id: one }) => one) }, design.plays?.length === 1 && design.plays[0].id === its);
  await me.made.remove(mine);
  me.close();
});

return JSON.stringify(results);
