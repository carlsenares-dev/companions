// page-picker: 57 checks, on the menu alone
// The grid that stands alone (ui/menu/picker.js), in a root of its own beside the menu: what has room, what scrolls, clicks, keys and the
// focus. Who is shown, and that it only shows what its host says, is menu-picker.test.mjs in Node. Returns a JSON list of { what, saw, ok }.
const { check, part, pause, results, until } = await import('/tools/webkit/menu-window.js');
const { mountPicker } = await import('/ui/menu/picker.js'), { COLORS } = await import('/ui/menu/css/look.js'), { EVEN, dots, scaleIn } = await import('/ui/menu/pics.js');
const { sprites } = await import('/ui/portrait.js'), { lookFor } = await import('/engine/skins.js'), { STRINGS } = await import('/ui/strings.js');
const { readPicture } = await import('/tools/webkit/read-canvas.js');
const { runtime } = window, { all } = runtime.inspect, MOST = 5, near = (a, b) => Math.abs(a - b) < 1;
const frames = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));

// A host with a root of this size and room for five. more: what else mountPicker gets; dir: which way it's read.
async function open([wide, high], { here = ['bit', 'clawd'], dir = 'ltr', style = '', ...more } = {}) {
  const root = document.createElement('div'), at = { here, asked: [] };
  Object.assign(root.style, { position: 'fixed', left: 0, top: 0, width: `${wide}px`, height: `${high}px`, zIndex: 9999 });
  root.dir = dir;
  document.body.append(root);
  const inside = root.attachShadow({ mode: 'open' });
  const picker = mountPicker({ root: inside, runtime, look: { theme: 'light', color: 'sky' }, chosen: () => at.here, pick(id, on) { at.asked.push(id); at.here = on ? [...at.here, id].slice(-MOST) : at.here.filter(one => one !== id); }, ...more });
  if (style) inside.append(Object.assign(document.createElement('style'), { textContent: style }));
  await frames();
  const every = selector => [...inside.querySelectorAll(selector)], one = selector => inside.querySelector(selector), on = key => one(`[data-focus="${key}"]`), box = node => node.getBoundingClientRect();
  return { root, inside, picker, at, every, one, on, box, tiles: () => every('.tile-pick'), body: () => one('.body'), row: () => one('.kinds'), focus: () => inside.activeElement?.dataset.focus ?? null,
    pressed: () => every('.tile-pick[aria-pressed="true"]').map(node => node.dataset.focus.slice(5)).sort().join(),
    columns: () => new Set(every('.tiles')[0].querySelectorAll('.tile-pick').length ? every('.tile-pick').map(node => Math.round(box(node).left)) : []).size,
    // Where a finger would be: it has to meet that very thing.
    async click(key) {
      const node = on(key), { left, top, width, height } = box(node), there = inside.elementFromPoint(left + width / 2, top + height / 2);
      if (!node.contains(there)) throw new Error(`a click on ${key} at ${[left, top, width, height].map(Math.round)} meets ${there?.outerHTML.slice(0, 80)}`);
      node.focus({ preventScroll: true });
      node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1 }));
      const now = inside.activeElement?.dataset.focus;             // (before anything else has a turn)
      await frames();
      return now;
    },
    key(key, node = inside.activeElement) { const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true }); node.dispatchEvent(event); return event; },
    async write(text) { const field = on('find'); field.value = text; field.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true })); await frames(); },
    close() { picker.destroy(); root.remove(); } };
}
// What is cut off or lies over something else: names in their tiles, tiles in the body, the bar in the root.
function wrong(me) {
  const root = me.box(me.root), bad = [], body = me.body(), row = me.row();
  if (body.scrollWidth > body.clientWidth) bad.push(`the body is ${body.scrollWidth - body.clientWidth} too wide`);
  for (const node of me.tiles()) {
    const its = me.box(node), name = me.box(node.querySelector('.name')), pic = me.box(node.querySelector('.pic')), id = node.dataset.focus;
    if (its.left < root.left || its.right > root.right) bad.push(`${id} reaches out of the root`);
    if (name.left < its.left || name.right > its.right + 0.5 || name.bottom > its.bottom + 0.5 || node.scrollWidth > node.clientWidth + 0.5 + 2 * EVEN.pick.side) bad.push(`${id}: its name is cut off`);
    if (name.top < pic.bottom - 0.5) bad.push(`${id}: its name lies on its picture`);
  }
  for (const node of me.every('.bar > *')) { const its = me.box(node); if (its.left < root.left || its.right > root.right + 0.5) bad.push(`${node.className} reaches out of the root`); }
  if (row && row.scrollHeight > row.clientHeight + 1) bad.push('the kinds need a second line');
  return bad;
}
// Words of names whose last letter stands in another line than their first one. (The hyphen before a letter can count as a box of it, too.)
function broken(me) {
  return me.tiles().flatMap(node => {
    const text = node.querySelector('.name').firstChild, line = document.createRange(), top = i => { line.setStart(text, i); line.setEnd(text, i + 1); return Math.round([...line.getClientRects()].at(-1).top); };
    return [...text.data.matchAll(/[^\s\u00AD-]+/g)].filter(({ index, 0: word }) => top(index) !== top(index + word.length - 1)).map(([word]) => word);
  });
}

let me;
await part('sizes', async () => {
  for (const [size, least, rows] of [[[393, 300], 4, 2], [[320, 300], 4, 2], [[760, 400], 8, 3]]) {
    me = await open(size);
    const name = size.join(' x '), tiles = me.tiles().map(me.box), small = tiles.filter(({ width, height }) => width < 72 || height < 72), columns = me.columns(), body = me.box(me.body());
    check(`${name}: so many beside each other`, columns, size[0] < 700 ? columns === least : columns >= least);
    check(`${name}: each is at least 72 wide and high`, [Math.min(...tiles.map(one => one.width)), Math.min(...tiles.map(one => one.height))], tiles.length === Object.keys(all).length && !small.length);
    check(`${name}: nothing is cut off`, wrong(me).slice(0, 4), !wrong(me).length);
    const seen = new Set(tiles.filter(one => one.bottom <= body.bottom).map(one => Math.round(one.top))).size;
    check(`${name}: whole rows that are seen at first`, seen, seen >= rows);
    check(`${name}: it fills its root and scrolls in it`, [me.box(me.one('.companions-menu')).height, me.body().scrollHeight > me.body().clientHeight], near(me.box(me.one('.companions-menu')).height, size[1]) && me.body().scrollHeight > me.body().clientHeight);
    me.close();
  }
  const phones = [], names = [];
  for (const wide of [320, 360, 375, 393, 412, 430, 760]) {
    me = await open([wide, 300]);
    if (wide < 700 && (me.columns() !== 4 || wrong(me).length)) phones.push([wide, me.columns(), wrong(me)[0]]);
    names.push(...broken(me).map(word => `${word} at ${wide}`));
    me.close();
  }
  check('four beside each other on every phone, and nothing cut off', phones, !phones.length);
  check('no name is broken within a word', names, !names.length);
  me = await open([320, 300], { style: '.companions-menu * { font-family: Verdana, "DejaVu Sans", sans-serif !important; }' });
  check('nor where a system’s letters are wider', broken(me), !broken(me).length && !wrong(me).length);
  me.close();
});

await part('the pictures', async () => {
  me = await open([320, 300]);
  const drawn = sprites(Object.values(all).map(({ design }) => [design, lookFor(design, 'original')])), { w, h, over, side, even } = EVEN.pick;
  const smaller = Object.keys(all).filter((id, i) => scaleIn(drawn[i], w + 2 * side, h + over, even) < Math.floor(even * dots()));
  check('everybody is drawn at the same scale', smaller, !smaller.length);
  const cut = [], body = me.body(), blank = () => me.tiles().filter(node => { const its = me.box(node), at = me.box(body); return its.bottom > at.top && its.top < at.bottom; }).map(node => node.querySelector('canvas')).filter(node => node.width === 300);
  const looked = new Set();
  for (body.scrollTop = 0; ;) {
    await until(() => !blank().length, 'the pictures that are seen');
    for (const node of me.tiles()) {
      const canvas = node.querySelector('canvas'), id = node.dataset.focus.slice(5);
      if (canvas.width === 300 || looked.has(id)) continue;
      looked.add(id);
      const { width, height } = canvas, { data } = canvas.getContext('2d').getImageData(0, 0, width, height), full = (x, y) => data[4 * (y * width + x) + 3] > 0;
      if ([...Array(width).keys()].some(x => full(x, 0)) || [...Array(height).keys()].some(y => full(0, y) || full(width - 1, y))) cut.push(id);
    }
    const was = body.scrollTop;
    body.scrollTop += body.clientHeight;
    if (body.scrollTop === was) break;
  }
  check('none of them is cut off at its picture’s edge', cut, !cut.length && looked.size === Object.keys(all).length);
  me.close();
});

await part('picking', async () => {
  me = await open([393, 300], { here: ['bit', 'clawd', 'tux', 'dog'] });
  me.body().scrollTop = 260; await frames();
  const top = me.body().scrollTop, body = me.box(me.body()), [one, two] = me.tiles().filter(node => me.box(node).top > body.top && me.box(node).bottom < body.bottom && node.getAttribute('aria-pressed') === 'false').map(node => node.dataset.focus.slice(5)), node = me.on(`pick:${one}`), before = me.box(node);
  await me.click(`pick:${one}`);
  check('a press puts one there', me.pressed(), me.pressed() === ['bit', 'clawd', 'dog', 'tux', one].sort().join() && !!node.querySelector('.ic'));
  check('it’s the same button in the same place, with the focus', [me.focus(), me.body().scrollTop], me.on(`pick:${one}`) === node && near(me.box(node).top, before.top) && near(me.box(node).height, before.height) && me.body().scrollTop === top && me.focus() === `pick:${one}`);
  await me.click(`pick:${two}`);
  check('the sixth sends the first one home', me.pressed(), me.pressed() === ['clawd', 'dog', 'tux', one, two].sort().join());
  await me.click(`pick:${two}`);
  check('another press sends it away', me.pressed(), !me.pressed().includes(two));
  const chosen = getComputedStyle(node), other = getComputedStyle(me.on(`pick:${two}`));
  check('chosen has another frame, too', [chosen.getPropertyValue('--frame'), other.getPropertyValue('--frame')], chosen.backgroundImage !== other.backgroundImage);
  me.close();
  me = await open([393, 300], { pick() {} });
  const html = me.one('.tree').innerHTML, id = me.tiles()[2].dataset.focus;
  await me.click(id);
  check('one that is refused leaves all of it as it was', me.pressed(), me.one('.tree').innerHTML === html && me.pressed() === 'bit,clawd');
  me.close();
});

await part('the bar', async () => {
  me = await open([393, 300]);
  const search = me.on('search'), at = me.box(search).top;
  check('the search isn’t open, and nothing has the focus', me.focus(), !me.on('find') && document.activeElement !== me.root);
  check('the bar takes little of the height', me.box(me.one('.bar')).height, me.box(me.one('.bar')).height <= 52);
  check('the kinds go on beyond the edge, and it fades there', me.row().scrollWidth - me.row().clientWidth, me.row().scrollWidth > me.row().clientWidth && me.row().hasAttribute('data-after') && !me.row().hasAttribute('data-before'));
  me.body().scrollTop = 1500; await frames();
  check('while the grid scrolls the bar stays', me.box(search).top, near(me.box(search).top, at) && search.contains(me.inside.elementFromPoint(me.box(search).left + 9, at + 9)));
  me.on('kind:all').focus(); me.key('End'); await frames();
  const last = me.every('.kinds button').at(-1), row = me.box(me.row());
  check('the last kind comes into view with the keyboard', me.focus(), me.focus() === last.dataset.focus && me.box(last).right <= row.right + 0.5 && me.box(last).left >= row.left && me.row().hasAttribute('data-before') && !me.row().hasAttribute('data-after'));
  await me.click(last.dataset.focus);
  check('a press shows that kind from the top', [me.tiles().length, me.body().scrollTop], me.body().scrollTop === 0 && me.tiles().length < 40 && me.on(last.dataset.focus).getAttribute('aria-pressed') === 'true' && !me.one('h2'));
  const first = await me.click('search');
  check('the search has the focus before the press is over', first, first === 'find');
  const field = me.on('find'), letters = parseFloat(getComputedStyle(field).fontSize);
  check('its letters are at least 16 high', letters, letters >= 16);
  check('it has the bar for itself, and nothing moves under it', [me.box(me.one('.search')).width, me.box(me.one('.bar')).top], !me.row() && me.box(me.one('.search')).width > 340 && !wrong(me).length);
  await me.write('crab');
  check('it finds them among everybody', me.tiles().map(node => node.dataset.focus.slice(5)), me.on('pick:ferris') && me.tiles().length < 20);
  const cleared = await me.click('clear');
  check('Clear leaves the same field empty and focused before the press ends', cleared, cleared === 'find' && me.focus() === 'find' && field === me.on('find') && !field.value);
  await me.click('clear');
  check('on an empty field the cross closes it, and the kind from before is there', me.focus(), !me.on('find') && me.focus() === 'search' && me.on(last.dataset.focus).getAttribute('aria-pressed') === 'true');
  await me.click('search'); await me.write('qqqq');
  await pause(700);
  check('nobody found: it says so in the grid and aloud', me.one('.nobody')?.textContent, me.one('.nobody p').textContent === STRINGS['add.none'] && me.one('.said[role="status"]').textContent === STRINGS['add.none'] && !wrong(me).length);
  await me.click('showAll');
  check('and one press shows everybody', me.tiles().length, me.tiles().length === Object.keys(all).length && me.on('kind:all').getAttribute('aria-pressed') === 'true');
});

await part('the keyboard', async () => {
  const [first, second] = me.tiles();
  first.focus(); me.key('ArrowRight');
  const right = me.focus(); me.key('ArrowLeft'); me.key('ArrowDown');
  const down = me.inside.activeElement;
  check('the arrow keys go along and to the next row', [right, down.dataset.focus], right === second.dataset.focus && near(me.box(down).left, me.box(first).left) && me.box(down).top > me.box(first).bottom);
  for (let i = 0; i < 6; i++) me.key('ArrowDown');
  const its = me.box(me.inside.activeElement), body = me.box(me.body());
  check('and what they reach is in view, without moving the page around it', [its.top, its.bottom, scrollY], me.body().scrollTop > 0 && its.top >= body.top && its.bottom <= body.bottom + 0.5 && scrollY === 0);
  // As in page-add: put each letter where the keydown left the focus.
  for (const letter of 'crab') {
    const event = me.key(letter), field = me.inside.activeElement;
    if (event.defaultPrevented || field?.localName !== 'input') break;
    field.setRangeText(letter, field.selectionStart, field.selectionEnd, 'end');
    field.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: letter }));
    await frames();
  }
  const typed = me.on('find')?.value;
  check('simulated typing from a tile keeps the first letter and filters the grid', [me.focus(), typed, me.tiles().length],
    me.focus() === 'find' && typed === 'crab' && me.on('pick:ferris') && me.tiles().length < 20);
  me.key('Escape'); await frames();
  me.close();
});

await part('the bar scrolls with the pictures', async () => {
  const style = `@container menu (height < 150px) {
    .tree.picker { overflow-y: auto; overscroll-behavior: contain; }
    .tree.picker .body { flex: none; overflow: visible; }
  }`;
  const low = await open([393, 140], { style });
  try {
    await low.click('search');
    await low.write('a');
    const tree = low.one('.tree');
    tree.scrollTop = 220;
    await frames();
    const top = tree.scrollTop;
    low.picker.refresh();
    await frames();
    check('refresh keeps the scroll position of the whole picker', [top, tree.scrollTop], top > 0 && tree.scrollTop === top && low.body().scrollTop === 0);

    await low.write('e');
    const view = low.box(tree), first = low.tiles()[0];
    check('a new search shows its first result from the top', [tree.scrollTop, low.box(first).top], tree.scrollTop === 0 && low.box(first).top >= view.top && low.box(first).bottom <= view.bottom + 0.5);
    first.focus({ preventScroll: true });
    low.key('ArrowDown');
    const next = low.inside.activeElement, seen = low.box(next);
    check('the arrow keys scroll the whole picker to the result', [tree.scrollTop, next.dataset.focus, seen.top], next !== first && tree.scrollTop > 0 && seen.top >= view.top && seen.bottom <= view.bottom + 0.5 && low.body().scrollTop === 0);
  } finally { low.close(); }
});

await part('a picture under the pointer', async () => {
  me = await open([393, 300]);
  const tile = me.tiles()[1], canvas = tile.querySelector('canvas'), point = (type, pointerType) => tile.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType })), media = window.matchMedia;
  await until(() => canvas.width !== 300, 'its picture');
  window.matchMedia = query => (/reduced-motion/.test(query) ? { matches: false } : media.call(window, query));
  const still = readPicture(canvas);
  point('pointerenter', 'touch'); await pause(450);
  check('a finger moves nobody', '', readPicture(canvas) === still);
  const other = await open([320, 300]);
  point('pointerleave', 'touch'); point('pointerenter', 'mouse');
  other.tiles()[0].dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'touch' }));
  await until(() => readPicture(canvas) !== still, 'it hops even after a finger leaves another grid');
  other.close();
  await until(() => readPicture(canvas) !== still, 'it keeps hopping when the other grid closes');
  point('pointerleave', 'mouse'); await frames();
  check('it hops until the pointer leaves its own tile, then it’s as it was', '', readPicture(canvas) === still);
  window.matchMedia = media;
  me.close();
});

await part('from right to left, large letters, another color', async () => {
  me = await open([320, 300], { dir: 'rtl' });
  const [first, second] = me.tiles().map(me.box);
  check('from right to left it begins at the right', [first.left, second.left], first.left > second.left && me.box(me.on('search')).left > 250 && me.row().hasAttribute('data-after') && !wrong(me).length);
  me.close();
  const large = '.companions-menu.companions-look { --text: 28px; --text-mid: 26px; --text-small: 24px; --text-head: 30px; } .companions-drawn.picker .bar .search input { font-size: 32px; }';
  for (const size of [[393, 300], [320, 300]]) {
    me = await open(size, { style: large });
    const name = size.join(' x '), letters = getComputedStyle(me.one('.tile-pick .name')).fontSize, bad = wrong(me);
    check(`${name}: with letters twice as large the kinds and tiles fit`, [letters, bad.slice(0, 4)], letters === '24px' && !bad.length);
    await me.click('search');
    const search = me.box(me.one('.search')), field = me.on('find'), font = getComputedStyle(field).fontSize;
    const outside = me.every('.search > *').filter(node => {
      const box = me.box(node);
      return box.left < search.left || box.right > search.right || box.top < search.top || box.bottom > search.bottom;
    });
    check(`${name}: the search fits with letters twice as large`, [font, search.height, me.box(field).height, outside.map(node => node.localName)],
      font === '32px' && field.clientWidth > 0 && !outside.length && !wrong(me).length);
    me.close();
  }
  me = await open([393, 300], { look: { theme: 'dark', color: 'mint' } });
  const hex = COLORS.mint.dark.sheet, rgb = `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`, saw = getComputedStyle(me.one('.companions-menu')).backgroundColor;
  check('it has the color the host says', [saw, rgb], saw === rgb);
  window.openMenu({ root: me.inside });
  const after = getComputedStyle(me.one('.companions-picker')).backgroundColor;
  check('it keeps that color when the menu comes afterwards', [after, rgb], after === rgb);
  window.panel.destroy();
  me.picker.destroy();
  check('once it’s destroyed its root is empty', [me.inside.childNodes.length, me.inside.adoptedStyleSheets.length], !me.inside.childNodes.length && !me.inside.adoptedStyleSheets.length);
  me.root.remove();
});
await part('closing the menu before its first frame', () => {
  window.openMenu();
  const pictures = [...document.querySelectorAll('#panel .list canvas.pic')], left = new Set(pictures);
  const { unobserve } = IntersectionObserver.prototype;
  IntersectionObserver.prototype.unobserve = function (node) { left.delete(node); unobserve.call(this, node); };
  try { window.panel.destroy(); } finally { IntersectionObserver.prototype.unobserve = unobserve; }
  check('the menu lets go of its unseen pictures too', [pictures.length, left.size], pictures.length && !left.size);
});
return JSON.stringify(results);
