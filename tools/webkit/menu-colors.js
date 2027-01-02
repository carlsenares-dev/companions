// Runs inside menu.html (tools/check-menu.mjs): choosing which parts of a companion take the picked color, on its page
// (ui/recolor.js), with the mouse, by touch and with the keyboard.
// Returns a JSON list of { what, saw, ok }.
const { one, all, frames, focusOn, words, press, size, bars, openPage } = window.steps;
const { asShown, colorGroups } = await import('/ui/colorgroups.js'), { choicesOf, lookFor, skinsFor } = await import('/engine/skins.js');
const { seenOn } = await import('/ui/recolor.js'), { sprites } = await import('/ui/portrait.js'), { marksOn } = await import('/engine/paint-squares.js'), { testDesign } = await import('/tools/skin/test-design.mjs');
const { readPicture } = await import('/tools/webkit/read-canvas.js');
const results = [];
const check = (what, saw, ok) => results.push({ what, saw: String(saw), ok: Boolean(ok) });
async function part(name, run) {
  try { await run(); } catch (error) { check(name, error?.message || error, false); }
}
const SKIN = 'skin-gardener', HAIR = '#B4441F', FACE = '#F0C09A', JACKET = '#4E9B47';
for (const key of ['gardener', 'knight']) await runtime.addDesign(testDesign(key));
// Colored in the editor: a green body with ready arms, the right one lower and in a blue of its own; wide, thin, just the
// right one, and painted ones that differ.
const RED = '#C03A2E', BLUE = '#2E5AC0', ARMS = { wide: 'my-armswide0000', thin: 'my-armsthin0000', one: 'my-armsone00000', painted: 'my-armspainted' };
{
  const { emptySource, paint, setPart, setSide } = await import('/maker/source.js'), { added, markGone, markMoved, tinted } = await import('/maker/editor/marks.js'), { build } = await import('/maker/plans/free.js');
  const area = (c0, r0, c1, r1) => Array.from({ length: (c1 - c0 + 1) * (r1 - r0 + 1) }, (_, i) => [c0 + i % (c1 - c0 + 1), r0 + Math.floor(i / (c1 - c0 + 1))]);
  const body = paint(emptySource('noLegs', 18, 16), 'front', area(5, 3, 12, 13), '#3E8E5A'), eyes = setPart(paint(body, 'front', [[7, 5], [10, 5]], '#1A2230'), 'front', 'eyes', { how: 'painted', boxes: [[7, 5, 7, 5], [10, 5, 10, 5]] });
  const two = kind => tinted(markMoved(tinted(added(eyes, 'front', 'arms', kind), 'front', 'arms', RED), 'front', 'arms:1', [0, 3], false), 'front', 'arms', BLUE, 1);
  const drawn = setPart(paint(paint(eyes, 'front', area(3, 5, 4, 8), RED), 'front', area(13, 7, 15, 10), BLUE), 'front', 'arms', { how: 'painted', boxes: [[3, 5, 4, 8], [13, 7, 15, 10]] });
  for (const [key, source] of Object.entries({ wide: two('block'), thin: two('thin'), one: markGone(two('block'), 'front', 'arms:0', false), painted: drawn })) {
    const { design, problem } = build(source, { name: `Arms, ${key}` });
    if (!design) throw new Error(`${key}: ${problem}`);
    await runtime.addDesign({ ...design, id: ARMS[key] });
  }
}
await frames();
const companions = runtime.inspect.all, paintOf = id => runtime.getCompanion(id).paint;
const picker = () => one('.recolor-pick'), says = () => one('.recolor-says').textContent, heard = () => one('.told').textContent;

// ---------- what a person does ----------
const figure = id => colorGroups(companions[id].design);
const groupWith = (id, hex, part = 'head') => figure(id).groups.find(g => g.colors.includes(hex) && (!g.part || g.part === part));
// Where a square of its first picture is on the screen.
function spot(id, [c, r], picture = 0) {
  const box = all('.recolor-pic')[picture].getBoundingClientRect(), v = seenOn(companions[id].design)[picture];
  return { clientX: box.left + (c - v.x + 0.5) * box.width / v.w, clientY: box.top + (r - v.y + 0.5) * box.height / v.h };
}
function on(id, g) {
  const list = seenOn(companions[id].design)[0].squares[figure(id).groups.findIndex(its => its.letters.join() === g.letters.join())];
  return spot(id, list[Math.floor(list.length / 2)]);
}
const send = (type, where, more = {}) => picker().dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, button: 0, pointerType: 'mouse', isPrimary: true, ...where, ...more }));
const tap = (where, more) => { for (const type of ['pointermove', 'pointerdown', 'pointerup']) send(type, where, more); };
async function click(where, more) { tap(where, more); await frames(); }
// Until the menu shows it: a slow computer draws it later. What comes of it is checked after that.
async function until(done) { for (const start = performance.now(); !done() && performance.now() - start < 8000;) await frames(); }
async function key(name, more = {}) { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more })); await frames(); }
async function open(id, skin) {
  runtime.setCompanion(id, { skin, paint: {} });
  await openPage(id);
  const isOpen = () => focusOn('recolor').getAttribute('aria-expanded') === 'true';
  if (!isOpen()) await press(focusOn('recolor'), isOpen);
}
// Its picture at the top of the page and in the list, and what the picker shows, as they are now.
const shot = node => { const c = document.createElement('canvas'); c.width = node.width; c.height = node.height; c.getContext('2d').drawImage(node, 0, 0); return readPicture(c); };
const pictures = id => [one('.little canvas'), focusOn(`roster:${id}`).querySelector('canvas')].map(shot);
const colorsNow = id => { const { look, design } = companions[id]; return Object.fromEntries(figure(id).groups.map(g => [g.letters.join(''), g.letters.map(ch => look.color('@' + ch, 0, 0, 0)).join()])); };
const differing = (a, b) => Object.keys(a).filter(k => a[k] !== b[k]);

await part('the line', async () => {
  await openPage(SKIN);
  check('it is there, closed, and nothing is drawn for it', `${focusOn('recolor').textContent}, ${all('.recolor-pick').length}`, focusOn('recolor').getAttribute('aria-expanded') === 'false' && !picker());
  await open(SKIN, 'original');
  check('in its own colors its pictures are there as well', all('.recolor-pic').length, picker() && !focusOn('recolor:reset'));
  runtime.setCompanion(SKIN, { skin: 'red' });
  await frames();
  check('with a color picked there are its pictures, and nothing is changed', `${all('.recolor-pic').length}, ${focusOn('recolor:reset')}`, all('.recolor-pic').length === 3 && !focusOn('recolor:reset') && !says());
  await openPage('tux');
  await openPage(SKIN);
  check('on another page and back it is closed again', focusOn('recolor').getAttribute('aria-expanded'), !picker());
  const plain = Object.keys(companions).find(id => figure(id).groups.length === 1 && companions[id].design.body.kind === 'art');
  await openPage(plain);
  check(`one in a single color has none (${plain})`, all('.recolor').length, !focusOn('recolor'));
});

// What is clicked has to be what is seen there: on every square of every picture, in its own colors and in red, the
// color that is drawn is one of the group the square belongs to. (The edges of an arm or a weapon that is turned are
// mixed with what is behind them, and have a color of their own.)
await part('the pictures', async () => {
  let squares = 0, mixed = 0, faint = 0, alike = 0;
  const wrong = [], lost = [], nothing = [], ROLES = ['', '~', '^', '_', '+'];
  // (What a browser draws can get lost at any moment: the menu draws it again then, and so it's waited for here, half a minute at most in all.)
  let waits = 60;
  const read = async (make, isThere) => { let its = make(); while (!isThere(its) && waits-- > 0) { await new Promise(done => setTimeout(done, 500)); its = make(); } return its; };
  for (const design of [...Object.values(companions).map(({ design }) => design), ...['keeper', 'courier', 'soot', 'reefling'].map(testDesign)]) {
    const { groups } = colorGroups(design), { main } = choicesOf(design), views = await read(() => seenOn(design), its => its.some(({ squares }) => squares.some(of => of.length)));
    groups.forEach((g, n) => { if (!views.some(({ squares }) => squares[n].length)) lost.push(`${design.id}: ${g.letters.join('')} ${views.map(({ at }) => at.filter(its => its === n).length).join()}`); });
    for (const key of ['original', 'red']) {
      if (key !== 'original' && !skinsFor(design).includes(key)) continue;
      const look = lookFor(design, key);
      const drawn = () => sprites(views.map(({ view }) => [asShown(design), look, undefined, undefined, view])).map(({ canvas, w, h, x, y }) => ({ w, h, x, y, px: canvas.getContext('2d').getImageData(0, 0, w, h).data }));
      (await read(drawn, all => all.every(({ px }) => px.some(v => v)))).forEach(({ px, w, h, x, y }, i) => {
        const its = views[i], { view } = its;
        for (let k = 0; k < w * h; k++) {
          const alpha = px[k * 4 + 3], c = k % w + x, r = Math.floor(k / w) + y, isIn = c >= its.x && c < its.x + its.w && r >= its.y && r < its.y + its.h;
          const at = isIn ? its.at[(r - its.y) * its.w + c - its.x] : null;
          if (!alpha) continue;
          if (alpha < 13) { faint++; continue; }   // (not a twentieth of it is there: too little to read its color from, and WebKit leaves such an edge out of one drawing and not of another)
          if (at === null) { nothing.push(`${design.id} ${key} ${view} ${c},${r}: ${alpha}`); continue; }
          squares++;
          const rgb = [...px.subarray(k * 4, k * 4 + 3)], hex = '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
          const colorsOf = g => [...g.letters, ...g.hidden].flatMap(ch => [...ROLES.map(role => role + ch), ...ch === main ? ROLES.map(role => role + 'main') : []].map(tag => look.color('@' + tag, c, r, 0).slice(0, 7).toUpperCase()));
          const those = groups.map((g, n) => (colorsOf(g).includes(hex) ? n : -1)).filter(n => n >= 0);
          // A canvas keeps its colors multiplied by how much of a square is there. So where little of it is, colors that are
          // close read the same: #020000 as #000000 at the edge of a turned tail. Its own may be a step of that away.
          const readsAs = color => rgb.every((v, i) => Math.abs(v - parseInt(color.slice(1 + i * 2, 3 + i * 2), 16)) * alpha / 255 <= 1);
          if (at < 0 || those.includes(at)) continue;
          if (!those.length) mixed++; else if (colorsOf(groups[at]).some(readsAs)) alike++; else wrong.push(`${design.id} ${key} ${view} ${c},${r}: ${hex}, ${alpha} of 255 there, switches ${groups[at].letters.join('')}`);
        }
      });
    }
  }
  check('every square of every picture switches the color that is seen there', `${squares} squares, ${wrong.length} switch another one (${wrong.slice(0, 12).join('; ')}), ${nothing.length} drawn that it doesn't know (${nothing.slice(0, 12).join('; ')}), ${mixed} in a mixed color, ${alike} at an edge in a color that reads like another, ${faint} too faint to see`, squares > 70000 && !wrong.length && !nothing.length);
  check('each of its colors has squares for the line around it', lost.join('; ') || 'all', !lost.length);
});

await part('with the mouse', async () => {
  // An eye is nothing to click, also where a square of it is in the color of the coat around it.
  if (companions.neko) {
    await open('neko', 'red');
    const { x, y, w, at } = seenOn(companions.neko.design)[0], groupAt = (c, r) => at[(r - y) * w + c - x], eye = [-3, -10];
    await click(spot('neko', eye));
    check('a click on the highlight of Neko\'s eye changes nothing, and one beside it does', `${groupAt(...eye)}, ${groupAt(eye[0] - 1, eye[1])}, ${JSON.stringify(paintOf('neko'))}`,
      groupAt(...eye) === -1 && groupAt(eye[0] - 1, eye[1]) >= 0 && !Object.keys(paintOf('neko')).length);
    await click(spot('neko', [eye[0] - 1, eye[1]]));
    check('(its coat beside it takes the click)', JSON.stringify(paintOf('neko')), Object.keys(paintOf('neko')).length > 0);
  }
  await open(SKIN, 'red');
  const hair = groupWith(SKIN, HAIR), before = colorsNow(SKIN), was = pictures(SKIN);
  send('pointermove', on(SKIN, hair));
  check('the pointer over its hair: a line around it, and what it does', says(), says() === 'Head: stays as it is' && all('.recolor-line svg').length === 3 && picker().classList.contains('on'));
  await click(on(SKIN, hair));
  const after = colorsNow(SKIN), now = pictures(SKIN);
  check('a click colors its hair and nothing else', differing(before, after).join(' and '), differing(before, after).join() === hair.letters.join(''));
  check('it says so beside the pictures, and nothing covers them', `${says()}; ${heard()}`, says() === 'Head: takes the color' && !heard());
  check('its pictures on the page and in the list show it', now.map((p, i) => p !== was[i]).join(), now.every((p, i) => p !== was[i]));
  check('it is saved', window.saved.get(`companion.${SKIN}`), JSON.parse(window.saved.get(`companion.${SKIN}`)).paint[`head${HAIR}`] === true);
  await click(on(SKIN, hair));
  check('a second click takes it back, and then nothing is changed', JSON.stringify(paintOf(SKIN)), JSON.stringify(paintOf(SKIN)) === '{}' && !focusOn('recolor:reset') && !differing(before, colorsNow(SKIN)).length);
  const face = groupWith(SKIN, FACE), eye = seenOn(companions[SKIN].design)[0], k = eye.at.indexOf(-1);
  await click(spot(SKIN, [eye.x + k % eye.w, eye.y + Math.floor(k / eye.w)]));
  await click(spot(SKIN, [eye.x, eye.y]));
  send('pointerdown', on(SKIN, hair)); send('pointermove', on(SKIN, face)); send('pointerup', on(SKIN, face));
  await click(on(SKIN, hair), { button: 2 });
  await frames();
  check('on its eyes, beside it, let go over something else, with the other button: nothing', JSON.stringify(paintOf(SKIN)), JSON.stringify(paintOf(SKIN)) === '{}');
  const there = picker();
  send('pointerdown', on(SKIN, hair));
  runtime.setCompanion(SKIN, { size: 1 });
  await frames();
  const same = picker() === there;
  send('pointerup', on(SKIN, hair));
  await frames();
  check('a change from elsewhere waits while the button is down', `${same}, ${paintOf(SKIN)[`head${HAIR}`]}`, same && paintOf(SKIN)[`head${HAIR}`] === true && picker() !== there);
  runtime.setCompanion(SKIN, { size: 0 });
  await frames();
});

await part('by touch', async () => {
  await open(SKIN, 'gold');
  const jacket = groupWith(SKIN, JACKET, 'top'), touch = { pointerType: 'touch', pointerId: 12 };
  send('pointerdown', on(SKIN, jacket), touch);
  send('pointercancel', on(SKIN, jacket), touch);
  await frames();
  check('a finger that scrolls the page changes nothing', `${JSON.stringify(paintOf(SKIN))}, ${getComputedStyle(picker()).touchAction}`, JSON.stringify(paintOf(SKIN)) === '{}' && getComputedStyle(picker()).touchAction === 'manipulation');
  await click(on(SKIN, jacket), touch);
  check('a tap on its jacket: it stays green', companions[SKIN].look.color('@main', 0, 0, 0), companions[SKIN].look.color('@main', 0, 0, 0) === JACKET && says() === 'Body and arms: stays as it is');
  check('its parachute still has the picked color', companions[SKIN].look.whole?.key, companions[SKIN].look.whole?.key === 'gold');
});

await part('before a color is chosen, and after the design changes', async () => {
  const { recolorRow } = await import('/ui/recolor.js'), recolor = { open: true }, changes = [];
  const row = id => recolorRow({ recolor, room: 400, undo: null, say() {}, set: paint => changes.push(paint) }, companions[id]);
  const press = (line, key) => line.querySelector('.recolor-pick').dispatchEvent(new KeyboardEvent('keydown', { key }));
  for (const id of [SKIN, 'skin-knight']) runtime.setCompanion(id, { skin: 'red', paint: {} });
  const first = row(SKIN);
  press(first, 'ArrowRight');
  press(first, 'Enter');
  check('the first arrow without a previous choice goes to the first color', recolor.at, recolor.at === 0 && changes[0]?.[`head${HAIR}`] === true);
  press(first, 'Home');
  changes.length = 0;
  const next = row('skin-knight');
  press(next, 'Enter');
  check('the same number in another design neither marks nor changes a color', next.querySelector('.recolor-says').textContent, !next.querySelector('.recolor-pick.on') && !changes.length);
});

// One square at a time, with nothing but its own colors on: what is chosen is seen, and takes the next color.
await part('single squares', async () => {
  await open('ghost', 'original');
  await press(focusOn('recolor:by:pixels'), () => picker().classList.contains('pixels'));
  const { squares: [body] } = seenOn(companions.ghost.design)[0], row = body.filter(([c, r]) => r === -14 && Math.abs(c) < 4).sort((a, b) => a[0] - b[0]), last = row.at(-1), marks = () => marksOn(companions.ghost.design.body, paintOf('ghost').squares, 'front') ?? [], count = () => marks().join('').replace(/\./g, '').length;
  const pale = square => { const [, chosen] = all('.recolor-pic')[0].querySelectorAll('canvas'), { x, y, w } = seenOn(companions.ghost.design)[0], k = chosen.width / w; return !chosen.getContext('2d').getImageData((square[0] - x + 0.5) * k, (square[1] - y + 0.5) * k, 1, 1).data[3]; };
  await click(spot('ghost', row[0]));
  check('a click on one: only that one stays, and is pale', `${count()}, ${says()}, ${pale(row[0])}, ${pale(row[1])}`, count() === 1 && marks().join('').includes('-') && pale(row[0]) && !pale(row[1]) && says() === 'Stays as it is');
  await click(spot('ghost', row[0]));
  check('a second one takes it back', JSON.stringify(paintOf('ghost')), JSON.stringify(paintOf('ghost')) === '{}' && !pale(row[0]));
  send('pointerdown', spot('ghost', row[0]));
  send('pointermove', spot('ghost', last));
  check('a pull is seen at once', row.map(pale).join(), row.every(pale) && JSON.stringify(paintOf('ghost')) === '{}');
  send('pointerup', spot('ghost', last));
  await frames();
  check('and does with every square on its way what it did with the first', `${count()} of ${row.length}`, count() === row.length && row.length > 3 && row.every(pale));
  runtime.setCompanion('ghost', { skin: 'red' });
  await frames();
  const { look } = companions.ghost, { body: { ink } } = look.design, at = marks().findIndex(line => line.includes('-')), ink1 = ink.drawings.front[at].find(one => one.on === false);
  check('the next color is on all of it but those', `${look.color('@W', 0, 0, 0)}, ${look.color('@W', 0, 0, 0, ink1)}`, look.color('@W', 0, 0, 0) !== '#F7F5FC' && look.color('@W', 0, 0, 0, ink1) === '#F7F5FC');
  await press(focusOn('recolor:undo'), () => count() !== row.length);
  check('one Undo for the whole pull', JSON.stringify(paintOf('ghost')), JSON.stringify(paintOf('ghost')) === '{}');
  picker().focus();
  for (const name of ['ArrowRight', 'ArrowRight', ' ']) await key(name);
  check('the arrow keys and the space bar do the same', `${count()}, ${heard()}`, count() === 1);
  await press(focusOn('recolor:by:areas'), () => !picker().classList.contains('pixels'));
  await click(on('ghost', figure('ghost').groups[0]));
  check('a click on the area takes all of it, also that square', JSON.stringify(paintOf('ghost')), !paintOf('ghost').squares);
  runtime.setCompanion('ghost', { skin: 'original', paint: {} });
});

await part('with the keyboard', async () => {
  await open(SKIN, 'red');
  const { groups } = figure(SKIN);
  picker().focus();
  await key('Home');
  check('Home is the first, its hair', `${says()}; ${heard()}`, says() === 'Head: stays as it is' && heard() === `Color 1 of ${groups.length}. Head: stays as it is`);
  const seen = [];
  for (let i = 0; i < groups.length; i++) { seen.push(all('.recolor-line path').map(line => line.getAttribute('d')).join()); await key('ArrowRight'); }
  check('the arrow keys go to every one of them, and stop at the last', `${new Set(seen).size} of ${groups.length}`, new Set(seen).size === groups.length && heard().startsWith(`Color ${groups.length} of`));
  await key('End');
  await key('ArrowUp');
  check('back again', heard(), heard().startsWith(`Color ${groups.length - 1} of`));
  await key('Home');
  await key(' ');
  check('the space bar switches it, and the focus stays there', `${says()}, ${document.activeElement.dataset.focus}`, paintOf(SKIN)[`head${HAIR}`] === true && says() === 'Head: takes the color' && document.activeElement === picker());
  await key('Enter');
  check('Enter switches it back', JSON.stringify(paintOf(SKIN)), JSON.stringify(paintOf(SKIN)) === '{}');
  await key(' ', { repeat: true });
  await key(' ', { ctrlKey: true });
  check('a key that is held down or meant for something else does nothing', JSON.stringify(paintOf(SKIN)), JSON.stringify(paintOf(SKIN)) === '{}');
});

await part('Reset and Undo', async () => {
  await open(SKIN, 'red');
  await click(on(SKIN, groupWith(SKIN, HAIR)));
  await click(on(SKIN, groupWith(SKIN, FACE)));
  const chosen = JSON.stringify(paintOf(SKIN));
  await press(focusOn('recolor:reset'), () => !focusOn('recolor:reset'));
  check('Reset takes all of it back, and Undo says its word', `${JSON.stringify(paintOf(SKIN))}, ${words(focusOn('recolor:undo'))}`, JSON.stringify(paintOf(SKIN)) === '{}' && one('.recolor').contains(focusOn('recolor:undo')) && focusOn('recolor:undo').textContent === 'Undo');
  check('the focus is on the pictures then, not lost', document.activeElement.dataset.focus, document.activeElement === picker());
  await press(focusOn('recolor:undo'), () => focusOn('recolor:reset'));
  check('Undo brings the choice back', JSON.stringify(paintOf(SKIN)) === chosen, JSON.stringify(paintOf(SKIN)) === chosen);
  runtime.setCompanion(SKIN, { skin: 'blue' });
  await frames();
  check('another color takes the same parts', companions[SKIN].look.key, JSON.stringify(paintOf(SKIN)) === chosen && !companions[SKIN].look.keep.has(groupWith(SKIN, HAIR).letters[0]));
});

await part('one of ours', async () => {
  await open('tux', 'red');
  const belly = groupWith('tux', '#F7F7F2');
  await click(on('tux', belly));
  check('its white belly takes the color', `${says()}, ${companions.tux.look.color('@W', 0, 0, 0)}`, says() === 'Takes the color' && companions.tux.look.color('@W', 0, 0, 0) !== '#F7F7F2');
  const half = Object.values(companions).map(({ design }) => ({ design, g: colorGroups(design).groups.find(g => g.squares.front.length && new Set(g.letters.map(ch => choicesOf(design).keep.has(ch))).size === 2) })).find(({ g }) => g), { id } = half.design;
  await open(id, 'red');
  await click(on(id, half.g));
  const first = says();
  await click(on(id, half.g));
  check(`what takes it in part takes it as a whole first, then not at all (${id})`, `${first}, ${says()}`, first === 'Takes the color' && says() === 'Stays as it is');
});

// Each arm by itself where they differ: clicked on the page, on its front and, where there is one, on its side.
await part('two arms', async () => {
  for (const [key, id] of Object.entries(ARMS)) {
    await open(id, 'gold');
    const { groups } = figure(id), hexOf = g => g.colors.join().toUpperCase(), arms = groups.filter(g => [RED, BLUE].includes(hexOf(g))), colored = arms.map(hexOf).sort().join(' and ');
    check(`${key}: each arm is a color of its own`, `${groups.length} colors, ${colored}`, groups.length === (key === 'one' ? 2 : 3) && colored === (key === 'one' ? BLUE : `${BLUE} and ${RED}`));
    const saw = [];
    for (const g of arms) {
      const before = colorsNow(id), was = pictures(id), out = hexOf(g) === BLUE ? 1 : -1, squares = seenOn(companions[id].design)[0].squares[groups.indexOf(g)];
      saw.push(squares.length && squares.every(([c]) => (c + 0.5) * out > 0));
      await click(on(id, g));
      await until(() => says() === 'Stays as it is' && pictures(id).some((p, i) => p !== was[i]));
      const { look } = companions[id];
      saw.push(differing(before, colorsNow(id)).join() === g.letters.join(''), g.letters.every(ch => g.colors.includes(look.color('@' + ch, 0, 0, 0))), says() === 'Stays as it is', pictures(id).some((p, i) => p !== was[i]));
      await click(on(id, g));
      await until(() => says() !== 'Stays as it is');
      saw.push(!differing(before, colorsNow(id)).length && JSON.stringify(paintOf(id)) === '{}');
    }
    check(`${key}: a click on an arm, on its own side of the body, switches that one and nothing else, and a second one takes it back`, saw.join(), saw.length === 6 * arms.length && saw.every(Boolean));
  }
  // Two clicks before the menu is drawn anew: each does what it says, whatever the other has just done.
  await open(ARMS.wide, 'gold');
  const pair = figure(ARMS.wide).groups.filter(g => [RED, BLUE].includes(g.colors.join().toUpperCase())), start = colorsNow(ARMS.wide), quick = [];
  for (const g of pair) tap(on(ARMS.wide, g));
  await frames();
  quick.push(differing(start, colorsNow(ARMS.wide)).join());
  for (const g of [pair[0], pair[1], pair[1]]) tap(on(ARMS.wide, g));
  await frames();
  quick.push(differing(start, colorsNow(ARMS.wide)).join());
  const wanted = [pair.map(g => g.letters.join('')).join(), pair[1].letters.join('')];
  check('quick clicks on both, and twice on one, count one by one', `${quick.join(' then ')}, wanted ${wanted.join(' then ')}`, quick.join(' ') === wanted.join(' '));
  // Chosen while both were alike, and kept when one gets another color.
  await open(ARMS.wide, 'gold');
  runtime.setCompanion(ARMS.wide, { paint: { arms: false } });
  await frames();
  const both = ['arms', 'armsR'].map(ch => companions[ARMS.wide].look.color('@' + ch, 0, 0, 0).toUpperCase()).join();
  check('what was said of both arms holds for each', both, both === `${RED},${BLUE}`);
});

// In the smallest window beside scroll bars that take room, and as narrow as a phone.
await part('room', async () => {
  for (const [width, height, there] of [[760, 520, true], [1040, 744, false], [360, 640, false], [360, 640, true]]) {
    await size(width, height);
    await bars(there);
    let widest = 0;
    for (const id of [SKIN, 'skin-knight', 'unicorn', 'spider', 'anansi']) {
      await open(id, 'red');
      const row = one('.recolor').getBoundingClientRect(), out = [picker(), ...picker().children, one('.recolor .eyes-side')].map(node => node.getBoundingClientRect().right - row.right);
      out.push(picker().scrollWidth - picker().clientWidth);
      widest = Math.max(widest, ...out);
    }
    check(`${width} px${there ? ' with scroll bars' : ''}: it fits its card`, `${widest.toFixed(1)} px over`, widest <= 0.5);
  }
  await bars(false);
  await size(1040);
});
return JSON.stringify(results);
