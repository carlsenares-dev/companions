// page-add: 49 checks, on the preview
// Runs inside the preview with the menu (tools/check-menu.mjs): Add companions. Who counts as new or used, the order of the kinds and
// what the search finds are menu-add.test.mjs in Node; what stands around the page is page-frame.js. Here is what needs a browser: clicks,
// keys, the focus, what scrolls, and that only the pictures somebody sees are made. Returns a JSON list of { what, saw, ok }.
const { STRINGS } = await import('/ui/strings.js');
const { check, menu, openFresh, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
const { readPicture } = await import('/tools/webkit/read-canvas.js');
const words = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
document.querySelector('#settings').scrollIntoView();

const box = node => { const { left, top, width, height } = node.getBoundingClientRect(); return [left, top, width, height].map(Math.round); };
async function open(size) {
  const me = await openFresh(size), frames = () => new Promise(done => me.w.requestAnimationFrame(() => me.w.requestAnimationFrame(done)));
  return Object.assign(me, {
    frames, body: () => me.one('.body'), tiles: () => me.all('.tile .tile-pick').map(node => node.dataset.focus.slice(4)), heads: () => me.all('.page section h2').map(node => node.textContent),
    kinds: () => me.all('.kinds button').map(node => node.textContent), kind: () => me.one('.kinds [aria-pressed="true"]')?.textContent ?? null, onScreen: () => me.runtime.getOptions().companions,
    // (A canvas nobody drew in is 300 wide.) Those whose place is in what the page shows of itself.
    drawn: () => me.all('.tile canvas').filter(node => node.width !== 300), inView: () => { const [, top, , high] = box(me.body()); return me.all('.tile canvas').filter(node => { const [, y, , h] = box(node); return y + h > top && y < top + high; }); },
    // A letter as a keyboard gives it: the key goes to what has the focus, and the letter into the field that has it after that.
    // Gives the longest time in ms from one letter to what comes after it: a busy machine can stand still in between.
    async type(text) {
      let longest = 0;
      for (const letter of text) {
        const from = performance.now(), event = me.key(letter), at = me.d.activeElement;
        if (event.defaultPrevented || at?.localName !== 'input') continue;
        at.setRangeText(letter, at.selectionStart, at.selectionEnd, 'end');
        at.dispatchEvent(new me.w.InputEvent('input', { bubbles: true, data: letter }));
        await me.frames();
        longest = Math.max(longest, performance.now() - from);
      }
      return longest;
    },
  });
}
// These are new, as after a version that brought them: they aren't among those that were kept, and the window opens after that. (One that
// has seen them doesn't forget them.)
async function openWithNew(old, ...ids) {
  old.runtime.setPreference('panel.known', JSON.stringify(old.runtime.getCompanions().filter(id => !ids.includes(id))));
  old.close();
  return open();
}

let me = await open();
await part('the page', async () => {
  const from = performance.now();
  me.on('add').dispatchEvent(new me.w.MouseEvent('click', { bubbles: true, detail: 1 }));
  while (!(me.title() === STRINGS['frame.add'] && me.inView().length && me.inView().every(node => node.width !== 300)) && performance.now() - from < 20000) await new Promise(done => me.w.requestAnimationFrame(done));
  const took = Math.round(performance.now() - from), all = me.runtime.getCompanions().length;
  check('it opens, with its name', me.title(), me.title() === STRINGS['frame.add'] && !!me.one('.list .lit [data-item="add"], .list .lit[data-item="add"]'));
  check('everybody is there', me.tiles().length, me.tiles().length === all && new Set(me.tiles()).size === all);
  check('what is seen of it is there soon', `${took} ms until ${me.inView().length} pictures were drawn`, took < 4000);
  check('and only the pictures near it are drawn', `${me.drawn().length} of ${all}`, me.drawn().length >= me.inView().length && me.drawn().length < all / 2);
  const masked = () => me.w.getComputedStyle(me.body()).maskImage !== 'none', atStart = masked();
  me.body().scrollTop = me.body().scrollHeight;
  await until(() => me.inView().every(node => node.width !== 300), 'the pictures at the end');
  check('the others come when somebody scrolls there', me.inView().length, me.inView().length > 5 && me.body().scrollTop > 1000);
  const body = me.body(), tree = me.one('.tree');
  let scans = 0;
  for (const node of [tree, body]) node.querySelectorAll = selector => { scans++; return me.w.Element.prototype.querySelectorAll.call(node, selector); };
  body.removeAttribute('data-above');
  body.dispatchEvent(new me.w.Event('scroll'));
  for (const node of [tree, body]) delete node.querySelectorAll;
  check('scrolling updates the edges without searching the page', scans, !scans && body.hasAttribute('data-above') && !body.hasAttribute('data-below'));
  const changes = Number(atStart !== masked());
  check('scrolling to the end keeps the grid masked', changes, atStart && !changes);
  me.body().scrollTop = 0;
  check('each picture is of one scale: a small one is lower than a large one', me.inView().slice(0, 3).map(node => node.height), new Set(me.drawn().map(node => node.height)).size === 1);
  const [, , wide, high] = box(me.one('.tile'));
  check('nothing on it is wider than the page', [me.body().scrollWidth, me.body().clientWidth, wide, high], me.body().scrollWidth === me.body().clientWidth && wide > 90);
});

await part('the kinds', async () => {
  check('without a new one: all, who was never there, and the groups', me.kinds().slice(0, 3), me.kinds()[0] === STRINGS.all && me.kinds()[1] === STRINGS['add.never'] && !me.kinds().includes(STRINGS['frame.newOnes']) && me.kind() === STRINGS.all);
  me.body().scrollTop = 900; await pause(30);
  await me.click('kind:group:Mythology');
  check('a click on one shows those alone, from the top', [me.kind(), me.tiles().length, me.body().scrollTop], me.kind() === 'Myths' && me.tiles().includes('zeus') && me.tiles().every(id => me.runtime.inspect.all[id].design.group === 'Mythology') && !me.heads().length && me.body().scrollTop === 0);
  check('and leaves the keyboard on it', me.focus(), me.focus() === 'kind:group:Mythology');
  me.key('ArrowLeft'); const left = me.focus(); me.key('Home'); const first = me.focus(); me.d.activeElement.click(); await pause(40);
  check('the arrow keys and Home go along them, and pressing one picks it', [left, first, me.kind()], left === 'kind:group:Classics' && first === 'kind:all' && me.kind() === STRINGS.all);
});

await part('the switches', async () => {
  await me.click('kind:before');
  const were = me.tiles();
  await me.click('kind:never');
  const before = me.tiles(), [one, two] = before, node = me.on(`put:${two}`), at = box(node);
  check('whoever is on the screen isn’t among those who never were', me.onScreen(), !before.includes('bit') && before.length > 100);
  await me.click(`put:${two}`);
  check('a switch puts it on the screen', me.onScreen(), me.onScreen().join() === `bit,${two}` && me.on(`put:${two}`).getAttribute('aria-checked') === 'true');
  check('it stays under the pointer, and is the same switch', [box(me.on(`put:${two}`)), at], me.on(`put:${two}`) === node && String(box(node)) === String(at) && me.tiles().join() === before.join() && me.focus() === `put:${two}`);
  check('and it says what the next click does', node.title, node.title === words('takeOff', { name: me.runtime.inspect.all[two].design.name }));
  await me.click(`put:${two}`);
  check('another click takes it off again, and it still stays', me.onScreen(), me.onScreen().join() === 'bit' && me.tiles().join() === before.join());
  await me.click(`put:${one}`);
  me.runtime.setOptions({ companions: ['bit'] });
  me.panel.choose('bit'); await me.click('add');
  check('once the page was left both were on the screen before', me.kinds().slice(0, 3), me.kinds()[2] === STRINGS['add.before'] && me.kind() === STRINGS.all);
  await me.click('kind:before');
  check('and stand there', [me.tiles(), were], !were.includes(one) && !were.includes(two) && [...me.tiles()].sort().join() === [...were, one, two].sort().join());
});

await part('to its page and back', async () => {
  await me.click('kind:all');
  me.body().scrollTop = 1200; await pause(60);
  const top = me.body().scrollTop, id = me.inView().map(node => node.closest('[data-focus]').dataset.focus.slice(4))[8];
  me.on(`add:${id}`).focus({ preventScroll: true });
  me.on(`add:${id}`).dispatchEvent(new me.w.MouseEvent('click', { bubbles: true, detail: 1 })); await pause(60);
  check('a click on a picture opens that one’s page, and puts nobody on the screen', [me.title(), me.onScreen()], me.title() === me.runtime.inspect.all[id].design.name && me.onScreen().join() === 'bit');
  await me.click('back');
  check('Back leads to where it was, and to that picture', [me.title(), me.body().scrollTop, top, me.focus()], me.title() === STRINGS['frame.add'] && Math.abs(me.body().scrollTop - top) < 2 && me.focus() === `add:${id}`);
  const [, y, , high] = box(me.on(`add:${id}`)), body = box(me.body());
  check('which is in sight', [y, high], y + high > body[1] && y < body[1] + body[3]);
  await me.click(me.on(`add:${id}`).closest('.tile').querySelector('.name'));
  check('its name leads there, too', me.title(), me.title() === me.runtime.inspect.all[id].design.name);
  await me.click('back');
});

await part('the search', async () => {
  const said = me.one('.said[role="status"]'), heard = [], changes = new MutationObserver(records => heard.push(...records.map(() => said.textContent)));
  changes.observe(said, { childList: true });
  // (Whoever stops for 600 ms has stopped typing, and hears the count for what is there by then: so does this one, where the machine stood still.)
  const stood = ms => ms > 500;
  const first = stood(await me.type('bit'));
  const n = me.tiles().length;
  await pause(700);
  me.panel.refresh(); await pause(40); me.panel.refresh(); await pause(700);
  check('when typing stops the count is heard once, even through redraws', [...heard], n > 1 && heard.at(-1) === `${n} companions found` && (first || heard.length === 1));
  heard.length = 0;
  const second = stood(await me.type('qqqq')); await pause(700);
  me.key('Escape'); await pause(700);
  changes.disconnect();
  check('no matches and clearing the search are each heard once', heard, heard.at(-1) === `${me.tiles().length} companions found` && heard.length > 1 && heard.slice(0, -1).every(one => one === STRINGS['add.none']) && (second || heard.length === 2));
  me.body().scrollTop = 0;
  me.on('kind:all').focus();
  await me.type('crab');
  check('whoever types on the page writes into the search', [me.on('find').value, me.focus()], me.on('find').value === 'crab' && me.focus() === 'find');
  check('it finds them by what they are, and no kind is chosen', [me.tiles(), me.kind()], me.tiles().includes('ferris') && me.tiles().length < 20 && me.kind() === null);
  me.key('Escape'); await pause(40);
  check('Escape empties it, and the page is still there', [me.on('find').value, me.tiles().length, me.title()], me.on('find').value === '' && me.tiles().length > 100 && me.title() === STRINGS['frame.add'] && me.focus() === 'find');
  await me.type('fox');
  await me.click('clear');
  check('so does the cross, which goes, and the keyboard stays in the field', [me.on('find').value, me.focus()], me.on('find').value === '' && me.focus() === 'find' && !me.on('clear'));
  await me.type('ferr');
  await me.click('add:ferris'); await me.click('back');
  check('Back brings back what was searched for, too', [me.on('find').value, me.tiles()], me.on('find').value === 'ferr' && me.tiles()[0] === 'ferris' && me.tiles().length < 10 && me.focus() === 'add:ferris');
  await me.click('clear');
  await me.type('qqqq');
  check('nobody found: it says so without a second announcement', me.one('.nobody')?.textContent, me.one('.nobody p').textContent === STRINGS['add.none'] && !me.one('.nobody [role="status"]') && !me.tiles().length);
  await me.click('showAll');
  check('and one click shows everybody, with the keyboard in the field', [me.tiles().length, me.focus()], me.tiles().length === me.runtime.getCompanions().length && me.focus() === 'find' && me.kind() === STRINGS.all);
  await me.type('god');
  await me.click('kind:group:Critters');
  check('a click on a kind ends the search', [me.on('find').value, me.kind()], me.on('find').value === '' && me.kind() === 'Animals');
  const space = me.key(' ', {}, me.on('kind:all'));
  check('the space bar presses what it’s on, and shortcuts are no letters', me.focus(), !space.defaultPrevented && me.focus() === 'kind:group:Critters' && (me.key('a', { metaKey: true }), me.focus() === 'kind:group:Critters'));
  await me.click('kind:all');
});

await part('new ones', async () => {
  me = await openWithNew(me, 'zeus', 'dog', 'tux');
  const says = () => me.on('add').textContent;
  check('the side bar says how many are new', says(), says().includes(words('frame.new', { n: 3 })));
  await me.click('add');
  check('they stand first, and not in their groups as well', [me.heads()[0], me.tiles().slice(0, 3)], me.heads()[0] === STRINGS['frame.newOnes'] && [...me.tiles().slice(0, 3)].sort().join() === 'dog,tux,zeus' && me.kinds()[1] === STRINGS['frame.newOnes'] && new Set(me.tiles()).size === me.tiles().length);
  const row = me.one('.kinds'), alone = [];
  for (let wide = 900; wide >= 340; wide -= 20) {
    row.style.width = `${wide}px`;
    const tops = me.all('.kinds button').map(node => box(node)[1]), last = tops.filter(top => top === Math.max(...tops)).length;
    if (last < 2) alone.push(wide);
  }
  row.style.width = '';
  check('where the kinds need another line, the last one never stands there by itself', alone, !alone.length);
  await me.click('put:dog');
  check('one that is switched on isn’t new any more, but stays there until the page is left', [says(), me.tiles().slice(0, 3)], says().includes(words('frame.new', { n: 2 })) && me.tiles().slice(0, 3).includes('dog'));
  await me.click('add:zeus'); await me.click('back');
  check('nor is one whose page was opened, and Back finds everybody where they were', [says(), me.tiles().slice(0, 3)], says().includes(words('frame.new', { n: 1 })) && [...me.tiles().slice(0, 3)].sort().join() === 'dog,tux,zeus');
  me.panel.choose('tux'); await pause(40); await me.click('add');
  check('and then nobody is', says(), !/\d/.test(says()) && !me.kinds().includes(STRINGS['frame.newOnes']));
  me.runtime.setOptions({ companions: ['bit'] });
});

await part('a picture under the pointer', async () => {
  const pick = me.on('add:dog'), canvas = pick.querySelector('canvas'), point = type => pick.dispatchEvent(new me.w.PointerEvent(type, { pointerId: 1, pointerType: 'mouse' }));
  pick.scrollIntoView({ block: 'center' });
  await until(() => canvas.width !== 300, 'its picture');
  const still = readPicture(canvas), media = me.w.matchMedia, asksForLess = less => { me.w.matchMedia = query => (/reduced-motion/.test(query) ? { matches: less, addEventListener() {}, removeEventListener() {} } : media.call(me.w, query)); };
  let changes = 0;
  asksForLess(true); point('pointerenter'); await pause(400);
  check('it stands still for whoever asked the system for less motion', readPicture(canvas) === still, readPicture(canvas) === still);
  point('pointerleave'); asksForLess(false);                    // (some computers ask for less from the start: Windows without its animations)
  point('pointerenter'); await pause(60); point('pointerleave');
  for (let i = 0; i < 30; i++) { await me.frames(); if (readPicture(canvas) !== still) changes++; }
  check('a pointer that only passes moves nobody', changes, changes === 0);
  point('pointerenter');
  await until(() => readPicture(canvas) !== still, 'it hops');
  point('pointerleave'); await me.frames();
  check('one that rests on a picture lets it hop, and when it goes the picture is as it was', String(readPicture(canvas) === still), readPicture(canvas) === still);
  point('pointerenter');
  await until(() => readPicture(canvas) !== still, 'it hops again');
  me.panel.hide();
  let paints = 0;
  const watch = new me.w.MutationObserver(changes => { paints += changes.length; });
  watch.observe(canvas, { attributeFilter: ['width'] });
  await me.frames(); await me.frames();
  watch.disconnect();
  me.panel.show();
  check('closing with the pointer still there stops drawing and leaves the still picture', paints, !paints && readPicture(canvas) === still);
  me.w.matchMedia = media;
});

await part('the keyboard', async () => {
  const stops = me.all('.page button, .page input').filter(node => node.tabIndex >= 0 && me.seen(node)).map(node => node.dataset.focus), parts = me.all('.page section').length;
  check('the Tab key stops at the search, the kinds and twice in each part', stops.slice(0, 4), stops.length === 2 + 2 * parts && stops[0] === 'find' && stops[1] === 'kind:all');
  const [first, second] = me.tiles();
  me.on(`add:${first}`).focus();
  me.key('ArrowRight');
  const right = me.focus();
  me.key('ArrowDown');
  check('the arrow keys go from picture to picture, also to the next row', [right, me.focus()], [`add:${second}`, `put:${first}`].includes(right) && me.focus() !== right && me.d.activeElement.closest('.tile'));
  me.close();
});

await part('a small window', async () => {
  me = await open([360, 640]);
  if (menu(me).dataset.pane === 'page') await me.click('back');
  await me.click('add');
  await until(() => me.inView().length && me.inView().every(node => node.width !== 300), 'its pictures');
  const all = me.all('.page .search, .page h1, .tile').map(box), [, top] = box(me.one('.tile')), [, , wide] = box(me.one('.page .search'));
  check('everything fits in 360 points, and the search has its row for itself', [me.body().scrollWidth, me.body().clientWidth, Math.max(...all.map(([x, , w]) => x + w)), wide], wide > 300 && me.body().scrollWidth <= me.body().clientWidth && all.every(([x, , w]) => x >= 0 && x + w <= 360));
  check('and the first pictures are to be seen without scrolling', top, top < 400);
  me.close();
});
return JSON.stringify(results);
