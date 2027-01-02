// Runs inside the preview (tools/check-menu.mjs): a player skin's file becomes a companion, which is changed,
// deleted and brought back, and goes out and in again as a file, all through the events a person causes on the page.
// Returns a JSON list of { what, saw, ok }.
const { one, all, frames, focusOn, words, press, onScreen } = window.steps;
const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs');
const { openColoring } = await import('/maker/coloring.js'), { STRINGS } = await import('/ui/strings.js'), { eyeAt, eyeAcross, eyeMoved } = await import('/ui/eyes.js');
const { readPixels } = await import('/tools/webkit/read-canvas.js');
const { made } = window.__companion, companions = runtime.inspect.all;
const results = [];
const check = (what, saw, ok) => results.push({ what, saw: String(saw), ok: Boolean(ok) });
async function part(name, run) {
  try { await run(); } catch (error) { check(name, error?.message || error, false); }
}
const wait = ms => new Promise(done => setTimeout(done, ms));
async function until(done, what, most = 20000) {               // (a slow computer can take that long)
  for (const start = performance.now(); performance.now() - start < most; await wait(25)) if (done()) { await frames(); return; }
  throw new Error(`${what} didn't happen`);
}

// ---------- files, and what a person does with them ----------
const png = async (picture, name) => new File([await encodePng(picture)], name, { type: 'image/png' });
const skin = (which, name) => png(TEST_SKINS[which].draw(), name);
const photo = name => {
  const data = new Uint8ClampedArray(40 * 30 * 4);
  for (let y = 5; y < 25; y++) for (let x = 10; x < 30; x++) data.set([40, y < 15 ? 90 : 180, 240, 255], (y * 40 + x) * 4);
  return png({ width: 40, height: 30, data }, name);
};
const signed = async name => {                                 // a skin with something painted beside it: it may not be one
  const picture = TEST_SKINS.keeper.draw();
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) for (const at of [x, x + 24]) picture.data.set([200, 30, (x * y * 7) % 255, 255], (y * 64 + at) * 4);
  return png(picture, name);
};
function drag(type, node, files, text = null) {
  const dataTransfer = new DataTransfer();
  for (const file of files) dataTransfer.items.add(file);
  if (text !== null) dataTransfer.setData('text/plain', text);
  const r = node.getBoundingClientRect(), event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer, clientX: r.left + 9, clientY: r.top + 9 });
  node.dispatchEvent(event);
  return event;
}
const drop = (node, ...files) => { drag('dragenter', node, files); drag('dragover', node, files); return drag('drop', node, files); };
function choose(which, ...files) {                             // the browser's own window for files: its answer
  const dataTransfer = new DataTransfer(), input = one(`input[data-files="${which}"]`);
  for (const file of files) dataTransfer.items.add(file);
  input.files = dataTransfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}
// pane: what scrolls on the page. deleted: the row of one that is gone. portrait: a picture of the companion
// itself. seen: what is said about it under its name. row: the row of buttons one of them is in.
const its = { menu: '.companions-menu', page: '.companions-menu .page', pane: '.companions-menu .body', list: '.companions-menu .list', deleted: '.row.gone', portrait: '[data-focus="skin:original"] canvas', about: '.notes .note', card: '.companions-menu .card .note',
  row: button => button.closest('[role="group"]'), of: button => button.closest('.kind').getAttribute('aria-label'), isMine: row => !!row.closest('.them') };
const dropSign = () => { const sign = one('.drop-here'); return sign && !sign.hidden ? sign : null; };
// The keyboard is at the switch of the one whose page is open: on its page or in the list beside it.
const isAtSwitch = id => document.activeElement === (focusOn('hero:onScreen') ?? focusOn(`onscreen:${id}`));
const tab = name => (focusOn(`tab:${name}`)?.getAttribute('aria-selected') === 'false' ? press(focusOn(`tab:${name}`), () => focusOn(`tab:${name}`).getAttribute('aria-selected') === 'true') : null);
// One of the kinds of its looks: only one of them is open.
const kind = name => (focusOn(`kind:${name}`)?.getAttribute('aria-selected') === 'false' ? press(focusOn(`kind:${name}`), () => focusOn(`kind:${name}`).getAttribute('aria-selected') === 'true') : null);
// Its own arms, so that there is a file of it to save: one that nobody changed has none, and another picture takes what was changed along.
async function withFile() {
  await kind('made');
  if (focusOn('made:save')) throw new Error('one that nobody changed has a file to save');
  focusOn('made:arms:wide').click();
  await until(() => focusOn('made:save'), 'its file');
}
// "Recently deleted" under "Make your own".
const bin = {
  text: n => (`Recently deleted${n}`), isOpen: () => (title() === 'Recently deleted'),
  rows: () => (all('.companions-menu .tile.gone')),
  async open() { await until(() => bin.isOpen() || focusOn('made:bin'), '“Recently deleted”'); if (!bin.isOpen()) { focusOn('made:bin').click(); await until(bin.isOpen, 'the list'); } },
};
const mine = () => Object.keys(companions).filter(made.isMade);
const title = () => one(`${its.page} h1`).textContent, menu = one(its.menu);
const isOn = id => runtime.getOptions().companions.includes(id), undoOf = id => focusOn(`undo:${id}`);
const said = () => one('.said').textContent;
// Which ones came with this.
async function comes(act, count = 1) {
  const before = mine();
  await act();
  await until(() => mine().length === before.length + count, `${count} new ones`, 60000);
  await until(() => (all('.companions-menu .note').every(note => note.textContent !== STRINGS['made.opening'])), 'an end to opening', 60000);
  await wait(50);
  return mine().filter(id => !before.includes(id));
}
// A button in an answer's row: `first`, `replace` or `no` (file-answers.js).
const does = (at, row = one('.answer')) => row?.querySelector(`[data-focus$=":${at}"]`);
const key = (node, name, more = {}) => node.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more }));

one('#settings').scrollIntoView();
runtime.setOptions({ language: 'en' });
await onScreen(['bit']);
let nova = null;

await part('a file dropped before the page was ready', async () => {
  await until(() => one('.answer'), 'an answer');
  check('it waits for the menu, and the browser never opens it', `${one('.answer').textContent}; ${JSON.stringify(window.early)}`,
    window.early.before && window.early.stopped && title() === 'Make your own' && one('.answer').textContent === `early.txt${STRINGS['made.take.no.damaged']}`);
});

await part('one unopened file goes for good', async () => {
  const id = 'my-000000000001', place = 'draft.' + id, aside = place + '.damaged';
  const at = part => focusOn(`problem:draft:${place}:${part}`);
  const later = '7 {"format":"companion-draft","version":2}';
  if (localStorage.getItem(place) !== null || localStorage.getItem(aside) !== null) throw new Error('test draft already present');
  localStorage.setItem(place, later);
  localStorage.setItem(aside, 'broken');
  window.dispatchEvent(new StorageEvent('storage', { key: place, storageArea: localStorage }));
  await until(() => at('delete'), 'the draft');
  at('delete').click();
  await frames();
  check('asks in the line about a newer version', document.activeElement.dataset.focus,
    document.activeElement === at('first') && its.row(at('first')).textContent.includes(STRINGS['made.problemNewer']));
  key(at('first'), 'Escape');
  await frames();
  check('Escape leaves the file alone', document.activeElement.dataset.focus, document.activeElement === at('delete') && localStorage.getItem(place) === later);
  at('delete').click();
  await frames();
  at('first').click();
  await until(() => !at('delete') && !at('first'), 'the line to go');
  check('only the confirmed draft went', localStorage.getItem(place), localStorage.getItem(place) === null && localStorage.getItem(aside) === 'broken');
  focusOn(`problem:draft:${aside}:delete`).click();
  await frames();
  focusOn(`problem:draft:${aside}:first`).click();
  await until(() => localStorage.getItem(aside) === null, 'the recovery copy to go');
});

await part('a skin is dropped on the page', async () => {
  const event = drag('dragover', one('#browser .page'), [await skin('gardener', 'Nova.png')]);
  check('a file over the page: the menu and the desktop show where it goes', `${one('.drop-here b').textContent}, ${getComputedStyle(one('#scene'), '::before').content}`,
    event.defaultPrevented && dropSign()?.offsetHeight > 300 && getComputedStyle(one('#scene'), '::before').content.includes(STRINGS['made.dropNow']));
  await until(() => !dropSign(), 'the end of the sign when the file is taken away again');
  check('it goes when the file is taken away again', dropSign() ? 'still there' : 'gone', !document.documentElement.hasAttribute('data-dropping'));
  let dropped;
  [nova] = await comes(async () => { dropped = drop(one('#browser .page'), await skin('gardener', 'Nova.png')); });
  check('the browser never opens the file', dropped.defaultPrevented ? 'stopped' : 'opens it', dropped.defaultPrevented && !dropSign());
  check('its page is open, with its name from the file', title(), title() === 'Nova');
  const first = one(`${its.list} .them`);
  check('it is in the list with those on the screen', words(first), first.contains(focusOn(`roster:${nova}`)));
  check('it is on screen beside Bit', runtime.getOptions().companions.join(), isOn(nova) && isOn('bit'));
  await tab('moves');
  focusOn('show:walk:near').scrollIntoView({ block: 'center' });
  {                                                 // (it walks in the big picture: a page of its own, which tools/check-scene.mjs looks into)
    const plays = () => focusOn('show:walk:near').getAttribute('aria-pressed') === 'true', says = words(focusOn('show:walk:near'));
    await press(focusOn('show:walk:near'), plays);
    await until(() => !plays(), 'the end of its walk', 30000);
    check('it walks, and nothing is said against it', words(focusOn('show:walk:near')), words(focusOn('show:walk:near')) === says);
  }
  one(its.pane).scrollTop = 0;
  await tab('looks');
});

await part('what is no skin', async () => {
  const before = mine().length;
  await until(() => !dropSign()?.offsetParent, 'a quiet page');
  drop(one(its.list), await photo('holiday.png'));
  await until(() => one('.answer'), 'an answer');
  const answer = one('.answer').textContent, explains = title() === 'Make your own' && answer === `holiday.png${STRINGS['made.no.size']}${STRINGS['editor.picture.asPicture']}` && said().includes(STRINGS['made.no.size']);
  await press(does('picture'), () => !!one('.companion-maker'));
  await until(() => one('.ed-view > .spr:not([hidden])') && one('.ed-busy').hidden, 'the picture');
  check('a picture that is none: says what to do, on the page for it', answer, explains && one('.ed-photo').width === 40 && !focusOn('picture:go').hasAttribute('aria-disabled'));
  key(document.activeElement, 'Escape'); await until(() => !one('.companion-maker'), 'the menu');
  drop(one(its.page), new File(['hello'], '<b>notes</b>.txt', { type: 'text/plain' }));
  await until(() => one('.answer')?.textContent.includes('notes'), 'an answer');
  check('a text file, its name as text', one('.answer').textContent, one('.answer').textContent === `<b>notes</b>.txt${STRINGS['made.take.no.damaged']}` && !one('.answer-file b'));
  check('nothing came of them', mine().length - before, mine().length === before);
  const text = drag('drop', one(its.page), [], 'some words'), answers = all('.answer').length;
  await press(focusOn('make:companion'), () => !!focusOn('make:copy')); await press(focusOn('make:copy'), () => !!one(`${its.menu} .search input`));
  const field = drag('dragover', one(`${its.menu} .search input`), [], 'some words');
  await wait(100);
  check('text dropped on the page does nothing, and into a text field it goes as always', `${answers} answer, field ${field.defaultPrevented ? 'stopped' : 'left alone'}`,
    text.defaultPrevented && !field.defaultPrevented && answers === 1 && !dropSign());
});

await part('one that may be a skin', async () => {
  drop(one(its.page), await signed('drawing.png'));
  await until(() => does('first'), 'the question');
  check('it asks, and the focus is on its first button', one('.answer').textContent, one('.answer').textContent.includes(STRINGS['made.ask']) && !focusOn('made:choose').matches('.primary, :has(.primary)') && document.activeElement === does('first'));
  await press(does('no'), () => !one('.answer'));
  check('No: the question goes, nothing came', all('.answer').length, !all('.answer').length && document.activeElement === focusOn('made:choose'));
  drop(one(its.page), await signed('drawing.png'));
  await until(() => does('first'), 'the question');
  const [id] = await comes(() => { does('first').focus(); does('first').click(); });
  check('Yes: its page is open, the focus at its switch', `${title()}, ${document.activeElement.dataset.focus}`, title() === 'drawing' && isOn(id) && isAtSwitch(id));
  await made.remove(id);
  await frames();
});

await part('several at once', async () => {
  await press(focusOn('makeentry'), () => title() === 'Make your own');
  check('the page starts anew', all('.answer').length, !one('.answer') && focusOn('makeentry').getAttribute('aria-current') === 'page');
  const two = await Promise.all([skin('courier', 'skin.png'), skin('soot', 'skin (1).png')]);
  const ids = await comes(() => choose('new', ...two), 2), names = ids.map(id => companions[id].design.name);
  check('two files: two companions, the last one\'s page', `${names.join(', ')}; ${title()}`, names.join() === 'My skin,My skin 2' && title() === 'My skin 2' && ids.every(isOn));
  await until(() => one('.eyes-face'), 'its eyes');
  check('where the eyes are not clear, their part is open by itself', words(one('.eyes-side p')), words(one('.eyes-side p')) === STRINGS['made.eyesUnsure']);
  // Somebody else deletes them (not the menu's own Delete): first the one that is open, with the focus on its row.
  focusOn(`roster:${ids[1]}`).focus();
  await made.remove(ids[1]);
  await frames();
  const next = title(), at = document.activeElement.dataset.focus;
  focusOn(`roster:${ids[0]}`).focus();
  await press(focusOn(`roster:${nova}`), () => title() === 'Nova');
  focusOn(`roster:${ids[0]}`).focus();
  await made.remove(ids[0]);
  await frames();
  check('deleted by somebody else: the keyboard goes to what is open', `${next}: ${at}; ${title()}: ${document.activeElement.dataset.focus}`, next === STRINGS['everyone'] && at === 'everyone' && title() === 'Nova' && document.activeElement === focusOn(`roster:${nova}`));

  await press(focusOn('makeentry'), () => title() === 'Make your own');
  const many = await Promise.all(Array.from({ length: 11 }, (_, i) => photo(`${i}.png`)));
  drop(one(its.page), ...many);
  await until(() => all('.answer').length > 1, 'answers');
  check('ten at most', `${all('.answer').length - 1} answers and “${all('.answer').at(-1).textContent}”`, all('.answer').length === 11 && all('.answer').at(-1).textContent.includes('10'));
  await press(focusOn(`roster:${nova}`), () => title() === 'Nova');
});

// ---------- its page ----------
const source = () => made.get(nova).source, box = eyes => (typeof eyes === 'string' ? eyes : [eyes.c, eyes.r, eyes.w, eyes.h].join());
const patch = () => made.get(nova).notes?.patch;
const frameAt = i => { const f = all('.eye-frame')[i], face = one('.eyes-face').getBoundingClientRect(), r = f.getBoundingClientRect(); return f.hidden ? 'none' : [(r.left - face.left), (r.top - face.top), r.width, r.height].map(v => Math.round(v / face.width * 8)).join(); };
const mirror = ({ c, r, w, h }) => [8 - c - w, r, w, h].join();
function point(type, c, r) {
  const face = one('.eyes-face'), at = face.getBoundingClientRect(), cell = at.width / 8;
  face.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: type === 'pointermove' ? -1 : 0, clientX: at.left + (c + 0.5) * cell, clientY: at.top + (r + 0.5) * cell }));
}
await part('where the eyes are, in the abstract', async () => {
  const rows = ['........', '.aa..aa.', '.aa..aa.', '...bb...', 'cccccccc', 'cccccccc', '.d......', '........'], face = rows.map(row => [...row]);
  const saw = [eyeAt(face, 1, 2), eyeAt(face, 6, 1), eyeAt(face, 4, 3), eyeAt(face, 0, 4), eyeAcross([0, 1], [7, 7]), eyeAcross([6, 2], [3, 1]), eyeMoved({ c: 2, r: 0, w: 2, h: 1 }, 'ArrowRight', false),
    eyeMoved({ c: 2, r: 0, w: 2, h: 1 }, 'ArrowUp', true), eyeMoved({ c: 0, r: 7, w: 2, h: 1 }, 'ArrowDown', true)].map(box).join(' | ');
  check('a whole eye in either half, a cell of the skin, drags cut to their half, keys kept inside', saw, saw === '1,1,2,2 | 5,1,2,2 | 4,3,1,1 | 0,4,1,1 | 0,1,3,4 | 4,1,3,2 | 2,0,2,1 | 2,0,2,1 | 0,7,2,1');
});
await part('its eyes', async () => {
  await kind('skin');
  check('a clear face: that part is closed', focusOn('made:eyes').getAttribute('aria-expanded'), !one('.eyes-face'));
  await press(focusOn('made:eyes'), () => !!one('.eyes-face'));
  one('.eyes').scrollIntoView({ block: 'center' });
  const found = patch(), before = companions[nova];
  check('both eyes are framed', `${frameAt(0)} and ${frameAt(1)}`, frameAt(0) === box(found) && frameAt(1) === mirror(found));
  point('pointerdown', 5, 6); point('pointerup', 5, 6);          // its cheek or mouth, in the right half
  await until(() => typeof source().eyes === 'object' && companions[nova] !== before, 'another place for its eyes');
  const tapped = source().eyes, art = companions[nova].design.body, right = [8 - tapped.c - tapped.w, 8 - tapped.c];
  check('a tap on one of them takes what is there, the other one goes along, and the companion changes', box(tapped), !tapped.other && tapped.r <= 6 && tapped.r + tapped.h > 6 && right[0] <= 5 && right[1] > 5 && art && frameAt(0) === box(tapped) && frameAt(1) === mirror(tapped) && isOn(nova));
  point('pointerdown', 1, 3); point('pointermove', 2, 3);
  const during = frameAt(0), node = one('.eyes-face');
  runtime.setCompanion('bit', { size: 1 });                      // something else changes the menu meanwhile
  await frames();
  const kept = node.isConnected;
  point('pointermove', 7, 4); point('pointerup', 7, 4);
  runtime.setCompanion('bit', { size: 0 });
  await until(() => box(source().eyes) === '1,3,3,2', 'the cells dragged across');
  check('dragging takes the cells it went across, in its half, and nothing takes it away meanwhile', `${during}, then ${box(source().eyes)}`, during === '1,3,2,1' && kept);
  check('the one that was chosen before stays where it is', `${frameAt(1)}, ${JSON.stringify(source().eyes.other)}`, frameAt(1) === mirror(tapped) && box(source().eyes.other) === mirror(tapped));
  const face = one('.eyes-face');
  face.focus();
  key(face, 'ArrowLeft'); key(face, 'ArrowDown'); key(face, 'ArrowUp', { shiftKey: true });
  check('keys move the frame at once', frameAt(0), frameAt(0) === '0,4,3,1' && frameAt(1) === mirror(tapped));
  await until(() => box(source().eyes) === '0,4,3,1', 'the frame that was moved');
  check('and it is kept, with the focus still there', `${box(source().eyes)}, ${document.activeElement.dataset.focus}`, document.activeElement === one('.eyes-face') && said().includes('column 1'));
  key(one('.eyes-face'), ' '); key(one('.eyes-face'), 'ArrowUp');
  const waits = JSON.stringify(source().eyes.other), other = frameAt(1);
  await panel.finish();
  check('the space bar goes to the other one, and finish keeps a frame that still waits for more keys', `${waits}, then ${JSON.stringify(source().eyes.other)}`, waits !== JSON.stringify(source().eyes.other) && box(source().eyes.other) === other && frameAt(0) === '0,4,3,1');
  focusOn('made:eyes:none').click();
  await until(() => source().eyes === 'none', 'no eyes');
  check('it can have none', frameAt(0), frameAt(0) === 'none' && focusOn('made:eyes:none').getAttribute('aria-pressed') === 'true');
  focusOn('made:eyes:auto').click();
  await until(() => source().eyes === 'auto', 'looking for them');
  check('and they can be looked for again', frameAt(0), frameAt(0) === box(found));
});

await part('its name and its arms', async () => {
  await kind('made');
  const field = () => focusOn('made:name'), type = text => { field().value = text; field().dispatchEvent(new Event('input', { bubbles: true })); };
  field().focus();
  type('<i>Ada</i>');
  runtime.setCompanion('bit', { size: 1 });
  await frames();
  check('what is being typed stays when the menu changes', `${field().value}, focus on ${document.activeElement.dataset.focus}`, field().value === '<i>Ada</i>' && document.activeElement === field());
  runtime.setCompanion('bit', { size: 0 });
  key(field(), 'Enter');
  await until(() => title() === '<i>Ada</i>', 'the new name');
  check('Enter keeps it, as text', words(focusOn(`roster:${nova}`)), !one(`${its.page} h1 i`) && (focusOn(`roster:${nova}`).querySelector('.name')).title === '<i>Ada</i>');
  type('Other');
  key(field(), 'Escape');
  field().blur();
  await wait(100);
  check('Escape puts the old one back', field().value, field().value === '<i>Ada</i>' && title() === '<i>Ada</i>');
  field().focus();
  type('Nova');
  field().blur();
  await until(() => title() === 'Nova', 'the new name');
  check('leaving the field keeps it too', title(), title() === 'Nova');
  focusOn('made:arms:wide').click();
  await until(() => source().arms === 'wide', 'wide arms');
  check('its arms', focusOn('made:arms:wide').getAttribute('aria-checked'), focusOn('made:arms:wide').getAttribute('aria-checked') === 'true');
});

const pixels = canvas => readPixels(canvas).data.join();
await part('what it builds with', async () => {
  await kind('blocks');
  const { blocks } = companions[nova].design, ids = Object.keys(blocks), button = id => focusOn(`block:${id}`), row = its.row(button('own'));
  const chosen = () => ids.filter(id => button(id).getAttribute('aria-pressed') === 'true').join(), label = () => button(chosen()).getAttribute('aria-label');
  const pics = () => ids.map(id => pixels(button(id).querySelector('canvas'))), first = pics();
  check('each of the plan\'s blocks, with its name and its own picture', ids.map(id => words(button(id))).join(', '),
    ids.length > 3 && row.querySelectorAll('button').length === ids.length && ids.every(id => words(button(id)) === blocks[id])
    && new Set(first).size === ids.length && first.every(p => /[1-9]/.test(p)) && its.of(button('own')) === STRINGS.blocks);
  check('its own colors until one is chosen', `${chosen()}, “${label()}”`, chosen() === 'own' && label() === blocks.own);
  row.scrollIntoView({ block: 'center' });
  const run = companions[nova].gen, before = companions[nova];
  await press(button('linen'), () => chosen() === 'linen');
  check('a click chooses one: it builds with that from now on, and nothing is played', `${companions[nova].block}, “${label()}”`,
    companions[nova] === before && before.block === 'linen' && runtime.getCompanion(nova).block === 'linen' && label() === blocks.linen && before.gen === run && document.activeElement === button('linen'));
  key(button('linen'), 'ArrowRight');
  const at = document.activeElement, stops = ids.filter(id => button(id).tabIndex === 0).join(), stop = 'linen';   // (the stop is the one that is chosen)
  check('the arrow keys go along it, one stop for the Tab key', `${at.dataset.focus}; ${stops}`, at === button(ids[ids.indexOf('linen') + 1]) && stops === stop);
  runtime.setCompanion(nova, { skin: 'gold' });
  await frames();
  const gold = pics(), changed = ids.filter((id, i) => gold[i] !== first[i]).join();
  check('its own ones have the colors of its skin', `new pictures: ${changed}`, changed === 'own');
  runtime.setCompanion(nova, { skin: 'original', block: 'own' });
  await frames();
  check('chosen by somebody else: the row shows it', chosen(), chosen() === 'own' && runtime.getCompanion(nova).block === null);
  focusOn('roster:bit').scrollIntoView({ block: 'center' });
  await press(focusOn('roster:bit'), () => title() === companions.bit.design.name);
  await tab('looks');
  const others = all('[data-focus^="block:"]').length;
  await press(focusOn(`roster:${nova}`), () => title() === 'Nova');
  check('only a player skin has this', `${others} for Bit`, others === 0);
});

await part('another file', async () => {
  runtime.setCompanion(nova, { outfit: { head: 'tophat', body: 'none' } });
  await frames();
  // (The menu paints a picture when it comes into view.)
  const look = async () => { await kind('skin'); one(its.portrait).scrollIntoView({ block: 'center' }); await wait(200); };
  await look();
  const old = { skin: source().skin, thumb: pixels(focusOn(`roster:${nova}`).querySelector('canvas')), portrait: pixels(one(its.portrait)) };
  // (Always by its button, as a person does: what is chosen is for the picture that is there then.)
  const chooseOther = async file => { await kind('made'); focusOn('made:other').click(); choose('other', file); };
  await chooseOther(await skin('courier', 'courier.png'));
  await until(() => source().skin !== old.skin, 'the other picture');
  check('it gets the other picture and keeps its name, hat and place', `${title()}, ${runtime.getCompanion(nova).outfit.head}, arms ${source().arms}`, title() === 'Nova' && runtime.getCompanion(nova).outfit.head === 'tophat' && source().arms === 'auto' && isOn(nova) && mine().length === 1);
  const areNew = () => pixels(focusOn(`roster:${nova}`).querySelector('canvas')) !== old.thumb && pixels(one(its.portrait)) !== old.portrait;
  await look();
  await until(areNew, 'new pictures', 2000).catch(() => {});
  check('its pictures in the menu are new', 'compared', areNew());
  const now = source().skin;
  await chooseOther(await photo('holiday.png'));
  await until(() => one(its.card), 'the reason');
  check('one that is no skin: says why in its card, and it stays as it was', one(its.card).textContent, one(its.card).textContent === STRINGS['made.no.size'] && source().skin === now);
  await chooseOther(await signed('drawing.png'));
  await until(() => focusOn('made:yes'), 'the question');
  await press(focusOn('made:no'), () => !focusOn('made:yes'));
  check('one that may be: it asks', 'No leaves it as it was', source().skin === now);
});

await part('deleting it', async () => {
  runtime.setCompanion(nova, { does: { lounge: false } });
  await frames();
  await kind('made');
  const text = JSON.stringify(source()), button = focusOn('made:delete');
  button.focus();
  button.click();                                              // (as with the keyboard: no pointer has pressed it)
  await until(() => !mine().length && undoOf(nova), 'it to go');
  const row = undoOf(nova).closest('.row');
  check('it is gone, with an Undo where it was, and the keyboard is on that', `${row.textContent}; ${title()}`, its.isMine(row) && row.textContent.startsWith('Nova was deleted') && document.activeElement === undoOf(nova) && !focusOn(`roster:${nova}`));
  panel.choose('clawd'); await until(() => title() === 'Clawd', 'Clawd’s page');
  runtime.setCompanion('bit', { size: 1 });
  runtime.setCompanion('bit', { size: 0 });
  await frames();
  check('other changes leave the Undo there', undoOf(nova) ? 'still there' : 'gone', undoOf(nova));
  const { restore } = made;
  made.restore = async () => ({ refused: { code: 'not-restored', text: STRINGS['made.no.not-restored'] } });
  undoOf(nova).focus();
  undoOf(nova).click();
  await until(() => one(its.deleted)?.textContent.startsWith(STRINGS['made.no.not-restored']), 'the reason');
  check('an Undo that fails says so and can be tried again', one(its.deleted).textContent, document.activeElement === undoOf(nova) && !mine().length);
  made.restore = restore;
  undoOf(nova).click();
  await until(() => mine().includes(nova), 'it to come back');
  await until(() => title() === 'Nova', 'its page');
  const { outfit, does } = runtime.getCompanion(nova);
  check('Undo brings back all of it', `${title()}, ${outfit.head}, on screen ${isOn(nova)}, focus on ${document.activeElement.dataset.focus}`,
    outfit.head === 'tophat' && does.lounge === false && isOn(nova) && JSON.stringify(source()) === text && !undoOf(nova) && isAtSwitch(nova));
});

await part('two deletes', async () => {
  const [kim] = await comes(async () => choose('new', await skin('courier', 'Kim.png')));
  // (Each takes as long as it takes: its file goes first.)
  const goes = async id => { await kind('made'); focusOn('made:delete').click(); await until(() => undoOf(id), 'it to go'); };
  await goes(kim);
  await press(focusOn(`roster:${nova}`), () => title() === 'Nova');
  await goes(nova);
  const rows = all(its.deleted).map(row => row.firstElementChild.textContent);
  check('each has its own Undo, in its place', rows.join(', '), rows.join() === 'Nova was deleted,Kim was deleted' && its.isMine(one(its.deleted)));
  // (Coming back takes as long as it takes: its picture is read again.)
  undoOf(kim).click();
  await until(() => title() === 'Kim', 'Kim to come back');
  const left = all(its.deleted).map(row => row.firstElementChild.textContent).join();
  undoOf(nova).click();
  await until(() => title() === 'Nova', 'Nova to come back');
  check('and they come back one by one', `${left}; then ${mine().length} here`, left === 'Nova was deleted' && !one(its.deleted) && isOn(nova) && isOn(kim));
  await made.remove(kim);
  await frames();
});

// ---------- out as a file, and in again ----------
let text = null;
await part('saved as a file', async () => {
  await withFile();
  const { click } = HTMLAnchorElement.prototype, links = [];
  HTMLAnchorElement.prototype.click = function () { links.push({ name: this.download, blob: fetch(this.href).then(answer => answer.blob()) }); };
  try {
    focusOn('made:save').focus();
    await press(focusOn('made:save'), () => links.length === 1);
    await until(() => said() === STRINGS['made.fileSent'], 'the word about it');
  } finally { HTMLAnchorElement.prototype.click = click; }
  const blob = await links[0].blob;
  text = await blob.text();
  check('its file has its name, and is exactly what is kept', `${links[0].name}, ${blob.type}, ${text.length} letters`,
    links[0].name === 'Nova.companion.json' && blob.type === 'application/json' && text === (await made.saveFile(nova)).text && document.activeElement === focusOn('made:save') && !document.querySelector('a[download]'));
});

const given = (name, change = file => file) => new File([JSON.stringify(change(JSON.parse(text)))], name), called = name => file => ({ ...file, design: { ...file.design, name } });
await part('the question before a file is opened', async () => {
  const [ask, why] = [STRINGS['made.take.trust'], STRINGS['made.take.trustWhy']], there = mine().join(), box = () => one('.ask [role="checkbox"]'), at = name => does(name, one('.ask'));
  const asked = async bring => { bring(); await until(() => at('first'), 'the question'); return one('.ask'); };
  for (const [way, bring] of [['dropped on the menu', () => drop(one(its.page), given('Nova.companion.json', called('Zoe')))], ['chosen', () => choose('new', given('Nova.companion.json', called('Zoe')))]]) {
    const was = title(), from = document.activeElement, row = await asked(bring);
    check(`${way}: asked first, and nothing of the file is shown`, `${words(row)}; ${title()}`, title() === was && row.textContent.includes(ask) && row.textContent.includes(why) && !one(its.menu).textContent.includes('Zoe') && [...row.querySelectorAll('button:not([role])')].map(words).join() === 'Open,Cancel');
    const rows = [...row.children].map(part => part.getBoundingClientRect());
    check('the question, why, the file, the box and the buttons stand one under the other', `${rows.map(({ top, bottom }) => `${Math.round(top)}-${Math.round(bottom)}`)} in ${innerWidth}`, rows.length === 5 && rows.every(({ top }, i) => !i || top >= rows[i - 1].bottom));
    check('the focus is on Cancel, the box isn’t ticked', document.activeElement?.className, document.activeElement === at('no') && box().getAttribute('aria-checked') === 'false');
    await press(at('no'), () => !one('.ask'));
    check('Cancel: nothing happened', `${mine().join()}; ${document.activeElement?.outerHTML.slice(0, 80)}`, mine().join() === there && title() === was && !one('.answer') && document.activeElement === from);
  }
  await asked(() => drop(one(its.page), given('Nova.companion.json')));
  await press(box(), () => box().getAttribute('aria-checked') === 'true');
  check('the box can be ticked', words(one('.ask-box')), words(one('.ask-box')) === STRINGS['made.take.dontAsk']);
  await press(at('first'), () => !one('.ask') && said() === STRINGS['made.take.here'].replace('{name}', 'Nova') && title() === 'Nova');
  check('“Open”: it is opened, and nobody is asked again', runtime.getPreference('files.ask'), said() === STRINGS['made.take.here'].replace('{name}', 'Nova') && runtime.getPreference('files.ask') === 'false');
});
await part('a companion somebody gave', async () => {
  drop(one(its.page), given('Nova.companion.json'));
  await until(() => said() === STRINGS['made.take.here'].replace('{name}', 'Nova'), 'the word that it is here');
  check('the same one: on to its page, which says that it is here', `${title()}: ${one(its.card)?.textContent}`, title() === 'Nova' && one(its.card)?.textContent === said());
  drop(one(its.page), given('photo.png', called('Kim')));
  await until(() => does('replace'), 'the question');
  const [row] = all('.answer'), ask = STRINGS['made.take.ask'].replace('{was}', 'Nova');
  check('another version of it: a question, whatever its file is called, the focus on “Keep both”', row.textContent,
    title() === 'Make your own' && row.textContent.includes(`${ask} ${STRINGS['made.take.askName'].replace('{name}', 'Kim')}`) && [...row.querySelectorAll('button')].map(words).join() === 'Keep both,Replace Nova,Cancel' && document.activeElement === does('first') && said().includes(ask));
  await press(does('no'), () => !one('.answer'));
  check('Cancel: nothing happened', title(), companions[nova].design.name === 'Nova' && document.activeElement === focusOn('made:choose'));
  drop(one(its.page), given('Kim.companion.json', called('Kim')));
  await until(() => does('first'), 'the question');
  const [both] = await comes(() => does('first').click());
  check('“Keep both”: there are two, and the new one\'s page is open', `${mine().length}: ${title()}`, both !== nova && title() === 'Kim' && isOn(both) && companions[nova].design.name === 'Nova');
  await made.remove(both);
  await frames();
});
await part('replaced, and back', async () => {
  await press(focusOn('makeentry'), () => title() === 'Make your own');
  one('#settings').style.height = '420px';
  await frames();
  one(its.pane).scrollTop = 1e5;
  const scrolled = one(its.pane).scrollTop;
  drop(one(its.page), given('Kim.companion.json', called('Kim')));
  await until(() => does('replace'), 'the question');
  const at = one('.answer').getBoundingClientRect(), view = one(its.pane).getBoundingClientRect();
  check('a question comes into view when the page was scrolled past it', `scrolled ${scrolled}, then ${one(its.pane).scrollTop}; the question ${at.top} to ${at.bottom}, in ${view.top} to ${view.bottom}`,
    scrolled > at.height && at.top >= view.top && at.bottom <= view.bottom && document.activeElement === does('first'));
  one('#settings').style.height = '';
  const was = JSON.stringify(runtime.getCompanion(nova));
  does('replace').focus();
  does('replace').click();
  await until(() => one('.answer')?.textContent.includes(STRINGS['made.take.inBin']), 'the word about it');
  const [now] = mine();
  check('“Replace”: the other one is here, set like the old one, which was deleted: the row says so and has the focus', `${one('.answer').textContent}; ${title()}; ${was}`, mine().length === 1 && now !== nova && companions[now].design.name === 'Kim' && isOn(now)
    && JSON.stringify(runtime.getCompanion(now)) === was && one('.answer').textContent.includes('Nova was replaced.') && document.activeElement === one('.answer') && title() === 'Make your own' && undoOf(nova));
  undoOf(nova).click();
  await until(() => title() === 'Nova', 'it to come back');
  check('the Undo of the delete brings back what was there, beside the new one', mine().length, mine().length === 2 && (await made.saveFile(nova)).text === text && isOn(nova) && isOn(now));
  await made.remove(now);
  await press(focusOn('makeentry'), () => title() === 'Make your own');
});
await part('recently deleted', async () => {
  await press(focusOn(`roster:${nova}`), () => title() === 'Nova');
  await press(focusOn('makeentry'), () => title() === 'Make your own');
  const { rows } = await made.deleted();                       // (the list on the page comes a moment later)
  await until(() => focusOn('made:bin') && words(focusOn('made:bin')) === bin.text(rows.length), `the ${rows.length} deleted ones`);
  const wasOpen = bin.isOpen(), says = words(focusOn('made:bin'));
  await bin.open();
  const many = bin.rows().length;
  check('those of before are there, closed', says, !wasOpen && many > 0 && says === bin.text(many) && !focusOn(`back:${nova}`));
  await press(focusOn(`roster:${nova}`), () => title() === 'Nova');
  await kind('made'); await until(() => focusOn('made:save'), 'its card');
  focusOn('made:delete').click();
  await until(() => undoOf(nova), 'it to go');
  await press(focusOn('makeentry'), () => title() === 'Make your own');
  await until(() => words(focusOn('made:bin')) === bin.text(many + 1), 'one more');
  const now = words(focusOn('made:bin'));
  await bin.open();
  const [row] = bin.rows(), isPainted = () => /[1-9]/.test(pixels(row.querySelector('canvas')));
  await until(isPainted, 'its picture').catch(() => {});       // (painted when it comes into view)
  check('the newest is first, with its picture', `${row.textContent}, ${isPainted() ? 'with' : 'without'} its picture, ${now}, ${many} before`, row.contains(focusOn(`back:${nova}`)) && row.textContent.startsWith('Nova') && row.textContent.includes('today') && isPainted());
  focusOn(`back:${nova}`).focus();
  focusOn(`back:${nova}`).click();
  await until(() => title() === 'Nova', 'its page');
  // (What is said and where the keyboard is come with the page or right after it.)
  const isBack = () => isOn(nova) && !undoOf(nova) && said() === 'Nova is back' && isAtSwitch(nova);
  await until(isBack, 'all of it').catch(() => {});
  const same = (await made.saveFile(nova)).text === text;
  check('“Bring back”: it is there as it was, and its Undo in the list goes', `on screen ${isOn(nova)}, ${said()}, its file ${same ? 'the same' : 'another'}, ${undoOf(nova) ? 'with' : 'without'} an Undo, the keyboard at ${document.activeElement?.dataset?.focus}`, isBack() && same);
  // A skin somebody made for one of ours (menu-skins.js has the rest of it).
  const { skins } = window.__companion, { id, editor } = await skins.open('bit'), coloring = openColoring(editor.design, { id, name: 'Sunset' });
  coloring.choose(['B'], '#e5484d');
  await skins.use('bit', id, { skin: coloring.result(), name: 'Sunset' });
  await skins.remove('bit', id);
  await press(focusOn('makeentry'), () => title() === 'Make your own');
  await bin.open();
  await until(() => focusOn(`back:bit:${id}`), 'the skin’s row');
  const skinRow = () => bin.rows().find(one => one.contains(focusOn(`back:bit:${id}`))), hasPicture = () => /[1-9]/.test(pixels(skinRow().querySelector('canvas')));
  await until(hasPicture, 'its picture').catch(() => {});
  check('a deleted skin of Bit’s is among them, with its picture', skinRow().textContent, skinRow().textContent.startsWith('SunsetA skin for Bit · today') && hasPicture());
  focusOn(`back:bit:${id}`).focus();
  focusOn(`back:bit:${id}`).click();
  await until(() => document.activeElement === focusOn(`own:${id}`), 'its tile').catch(() => {});
  check('brought back, it’s on Bit’s page, with the keyboard on it', `${title()}, ${said()}, ${document.activeElement?.dataset?.focus}`, title() === 'Bit' && said() === 'Sunset is back' && document.activeElement === focusOn(`own:${id}`) && runtime.getCompanion('bit').skin === id);
  await skins.removeForGood('bit', id);
  runtime.setCompanion('bit', { skin: 'original' });
  await press(focusOn(`roster:${nova}`), () => title() === 'Nova');
});

await part('when it can not be seen', async () => {

  companions[nova].pose = null;                                // the next frame fails
  await until(() => focusOn('tryAgain'), 'an error');
  const toggle = () => focusOn(`onscreen:${nova}`);
  const stopped = () => focusOn(`roster:${nova}`).querySelector('.sign-stopped')?.getAttribute('aria-label');
  check('stopped by an error: says so, what helps, and that it is not there', `${stopped()}: ${one(`${its.about} p`).textContent}`,
    !isOn(nova) && toggle().getAttribute('aria-checked') === 'true' && stopped() === STRINGS.stoppedNow && one(`${its.about} p`).textContent === `${STRINGS.stopped} ${STRINGS.stoppedHelp}`);
  await kind('made');
  focusOn('made:other').click();
  choose('other', await skin('gardener', 'x.png'));
  await until(() => isOn(nova), 'another try');
  check('another file brings it back', one(its.about) ? 'still says so' : 'on screen', !one(its.about) && !stopped() && toggle().getAttribute('aria-checked') === 'true');
});

await part('one from a newer version', async () => {
  await withFile();
  const { get } = made;
  made.get = id => ({ ...get(id), locked: true });
  panel.refresh();
  await frames();
  await kind('made');
  const card = focusOn('made:delete').closest('.card');
  check('its page says why it can not be changed, and only offers its file and Delete', card.textContent, [...card.querySelectorAll('button, input')].map(node => node.dataset.focus).join() === 'made:save,made:delete' && card.textContent.includes(STRINGS['made.no.newer']));
  made.get = get;
  panel.refresh();
  await frames();
});

await part('on a phone', async () => {
  one('#settings').style.width = '390px';
  one('#settings').scrollIntoView();
  await frames(); await frames();
  // (Back leads one page back; the list stands before the first of them.)
  const toList = async () => { for (let n = 0; n < 40 && pane() !== 'list'; n++) { focusOn('back').click(); await frames(); } };
  const pane = () => menu.dataset.pane, inView = node => { const r = node.getBoundingClientRect(), l = one(its.list).getBoundingClientRect(); return r.height > 0 && r.top >= l.top && r.bottom <= l.bottom; };
  await toList();
  await press(focusOn('makeentry'), () => pane() === 'page' && title() === 'Make your own');
  const wide = one(its.pane).scrollWidth <= one(its.pane).clientWidth;
  await toList();
  check('to “Make your own” and back', document.activeElement.dataset.focus, wide && document.activeElement === focusOn('makeentry'));
  await press(focusOn(`roster:${nova}`), () => pane() === 'page');
  await kind('made');
  focusOn('made:delete').scrollIntoView({ block: 'center' });
  focusOn('made:delete').click();
  await until(() => undoOf(nova), 'it to go');
  await wait(50);
  check('Delete goes back to the list, where Undo is in view', `${pane()}, ${inView(undoOf(nova)) ? 'in view' : 'out of view'}`, pane() === 'list' && inView(undoOf(nova)));
  await press(undoOf(nova), () => !undoOf(nova));
  await until(() => title() === 'Nova' && pane() === 'page', 'its page');
  one('#settings').style.width = '';
  await frames();
});

await part('a host without it', async () => {
  const { mountSettings } = await import('/ui/menu.js'), root = document.createElement('div');
  document.body.append(root);
  const other = mountSettings({ root, runtime });
  await frames();
  const more = root.querySelectorAll('[data-focus="makeentry"], input[type="file"], .drop-here').length;
  other.choose(nova);
  check('nothing of this is in its menu', more, more === 0 && !root.querySelector('[data-focus="made:name"]'));
  other.destroy();
  root.remove();
});
return JSON.stringify(results);
