// Runs inside menu.html (tools/check-menu.mjs): how much the menu does for a click. On a slow computer the page
// answered nothing for seconds after one, because it drew more than the click changed. Work is counted here, never
// timed: how often drawn pictures are read back (the page stands still until they come) and which entries of the
// list are made anew. And that what stays is never out of date.
// Returns a JSON list of { what, saw, ok }.
const { readPicture } = await import('/tools/webkit/read-canvas.js');
const { one, all, frames, focusOn, found, press, speak, openPage, openAgain, onScreen, search } = window.steps;
const results = [];
const check = (what, saw, ok) => results.push({ what, saw: String(saw), ok: Boolean(ok) });
async function part(name, run) {
  try { await run(); } catch (error) { check(name, error?.message || error, false); }
}

await part('the first drawing', async () => {
  const { saved } = window;
  for (const [key, value] of Object.entries({ colors: 'neutral', theme: 'dark', density: 'compact', columns: '1', list: 'grid', filter: 'on', tab: 'moves' })) saved.set(`panel.${key}`, value);
  const expected = new Map(saved);
  for (const storesAtOnce of [false, true]) {
    await openAgain({ storesAtOnce });
    if (storesAtOnce) {
      expected.set('panel.known', JSON.stringify(runtime.getCompanions()));
      expected.set('panel.used', JSON.stringify(runtime.getOptions().companions));
    }
    const changed = [...new Set([...expected.keys(), ...saved.keys()])].filter(key => saved.get(key) !== expected.get(key));
    check(`the first drawing keeps only the lists asked for (storesAtOnce ${storesAtOnce})`, changed, !changed.length && !!focusOn('size'));
  }
});

let reads = 0;
const { getImageData } = CanvasRenderingContext2D.prototype;
// (Not a single pixel: that is how ui/lost.js looks whether what was drawn is still there.)
CanvasRenderingContext2D.prototype.getImageData = function (...area) { if (area[2] * area[3] > 1) reads++; return getImageData.apply(this, area); };
const entries = () => all('.them .row');
// What doing this takes: { read, made: the companions whose entries are other elements afterwards }. The pictures
// that come into view are drawn a moment later, so it waits until nothing is read any more.
async function work(act) {
  const quiet = async () => { for (let before = -1, still = 0; still < 5; still = reads === before ? still + 1 : 0) { before = reads; await frames(); } };
  await quiet();
  const before = new Set(entries()), from = reads;
  // Painting a small picture sets its width, even when the sprite was kept.
  const pictures = all('canvas.pic'), painted = new Set();
  const watch = new MutationObserver(changes => { for (const { target } of changes) painted.add(target); });
  for (const canvas of pictures) watch.observe(canvas, { attributeFilter: ['width'] });
  try { await act(); await quiet(); } finally { watch.disconnect(); }
  return { read: reads - from, painted: painted.size, made: entries().filter(entry => !before.has(entry)).map(entry => entry.querySelector('button').dataset.focus.split(':')[1]) };
}
const said = ({ read, painted, made }) => `${read} times read, ${painted} repainted, ${made.length} entries made`;
const open = id => () => press(focusOn(`roster:${id}`), () => focusOn(`roster:${id}`).getAttribute('aria-current') === 'page');
await part("a companion's page", async () => {
  await onScreen(['bit', 'gingerbread', 'clawd']);
  await openPage('bit');
  const first = await work(open('gingerbread')), pictures = all('.body canvas').length;
  check('its pictures are read together and the side bar stays', `${said(first)}, ${pictures} pictures`, first.read > 0 && first.read <= 6 && pictures > 10 && !first.made.length);
  const entry = focusOn('roster:gingerbread'), canvas = entry.querySelector('canvas'), old = readPicture(canvas);
  check('its entry is the one stop', entry.tabIndex, entry.tabIndex === 0 && all('.list .pick').filter(b => !b.tabIndex).length === 1);
  await open('bit')();
  const again = await work(open('gingerbread'));
  check('opened again: no picture is read again', said(again), again.read === 0 && !again.made.length);
  const skin = await work(async () => { runtime.setCompanion('gingerbread', { skin: 'gold' }); await frames(); });
  check('another skin changes its picture in place', said(skin), !skin.made.length && entry.isConnected && entry.querySelector('canvas') === canvas && readPicture(canvas) !== old);
  const still = await work(async () => { runtime.setCompanion('gingerbread', { activity: 'still' }); await frames(); });
  check('keeping still adds a sign without redrawing the pictures', said(still), !still.read && !still.made.length && !!entry.querySelector('.sign-still'));
  runtime.setCompanion('gingerbread', { skin: 'original', activity: null });
  await frames();
  check('and it goes again', entry.textContent, entry.isConnected && !entry.querySelector('.sign-still'));
});

await part('a change that leaves the small pictures alone', async () => {
  await openPage('bit');
  await press(focusOn('kind:size'), () => !!focusOn('size'));
  const input = focusOn('size');
  input.focus(); await frames();
  const size = await work(async () => { input.value = '3'; input.dispatchEvent(new Event('input', { bubbles: true })); await frames(); });
  check('another size keeps the pictures and the list', said(size), runtime.getCompanion('bit').size === 1 && !size.read && !size.painted && !size.made.length);
  runtime.setCompanion('bit', { size: 0 });
  focusOn('tab:moves').click(); await frames();
  const [move] = runtime.inspect.all.bit.design.moves.idle, key = `does:${move}`;
  focusOn(key).scrollIntoView({ block: 'center' }); await frames();
  const switched = await work(() => press(focusOn(key), () => focusOn(key).getAttribute('aria-checked') === 'false'));
  check('a move switch keeps the pictures and the list', said(switched), !switched.read && !switched.painted && !switched.made.length);
  runtime.setCompanion('bit', { does: {} });
});

await part('the whole list', async () => {
  const label = () => focusOn('onscreen:gingerbread').getAttribute('aria-label'), english = label();
  await speak('de');
  const german = label();
  await speak('en');
  check('another language reaches the entries', `${english} / ${german}`, german !== english && label() === english);
  const id = 'guest "one"', { design } = runtime.inspect.all.tux;
  await runtime.addDesign({ ...design, id, name: 'Penguin Guest', group: 'about' });
  await frames();
  await press(focusOn('add'), () => !!focusOn('find'));
  const everyone = found().join();
  await search('penguin');
  check('a search finds the guest and others', found(), found().includes(id) && found().length > 1);
  await search('');
  check('everyone is there again in the same order', found().length, found().join() === everyone);
  focusOn(`add:${id}`).scrollIntoView({ block: 'center' });
  await press(focusOn(`add:${id}`), () => !!focusOn(`roster:${id}`));
  check('an id with quotation marks opens its page', one('.page h1').textContent, one('.page h1').textContent === 'Penguin Guest' && focusOn(`roster:${id}`).hasAttribute('aria-current'));
  runtime.removeDesign(id);
  await openPage('bit');
});

await part('a scrolled side bar', async () => {
  await onScreen(Object.keys(runtime.inspect.all).slice(0, 32));
  const list = one('.them');
  for (const depth of [0.2, 0.5, 0.8]) {
    list.scrollTop = (list.scrollHeight - list.clientHeight) * depth;
    await frames();
    const top = list.scrollTop, box = list.getBoundingClientRect(), middle = box.top + box.height / 2;
    const pick = all('.them .pick').find(node => node.getBoundingClientRect().top >= middle);
    const id = pick.dataset.item, toggle = focusOn(`onscreen:${id}`);
    const stays = what => check(`${what} at ${depth}`, [top, list.scrollTop], top > 0 && list.scrollTop === top && list.isConnected && pick.isConnected);
    await open(id)();
    stays('choose');
    pick.click(); await frames();
    stays('choose again');
    for (const on of [false, true]) {
      await press(toggle, () => toggle.getAttribute('aria-checked') === String(on));
      stays(on ? 'on' : 'off');
    }
    await press(focusOn('everyone'), () => !focusOn('tab:looks'));
    stays('Everyone');
    const size = focusOn('size'), was = runtime.getOptions().size;
    size.value = size.value === size.max ? size.min : size.max;
    size.dispatchEvent(new Event('input', { bubbles: true })); await frames();
    if (runtime.getOptions().size === was) throw new Error('the size stayed the same');
    stays('size');
  }
  await onScreen(['bit']);
  await openPage('bit');
});

await part('a picture that can not be drawn', async () => {
  const { lazyPicture, sprites } = await import('/ui/portrait.js'), { all: companions } = runtime.inspect, { design } = companions.tux;
  const looks = ['red', 'blue'].map(key => ({ ...companions.tux.look, id: `check ${key}` })), broken = { id: 'check broken', get color() { throw new Error('This one is broken on purpose'); } };
  const [first, , last] = sprites([[design, looks[0]], [design, broken], [design, looks[1]]]);
  check('the others are there all the same', [first, last].map(({ w, h }) => `${w} x ${h}`).join(', '), [first, last].every(({ w, h }) => w > 5 && h > 5));
  const four = document.createElement('canvas'), ready = { canvas: four, w: 4, h: 4 }, never = { id: 'check never', get color() { throw new Error('This one too'); } };
  four.width = four.height = 4; four.getContext('2d').fillRect(0, 0, 4, 4);
  const [same, other, plain] = sprites([ready, [design, never, undefined, undefined, undefined, () => ready], [design, looks[0]]]);
  check('one that is a picture already stays, and it can stand in for one that can not be drawn', `${other.w} x ${other.h}`, same === ready && other.w === 4 && other.h === 4 && plain === first);
  // Those that are only known when they come into view: one of them fails, and the other is there.
  const pane = one('.body'), pictures = [() => { throw new Error('Nothing is known of this one, on purpose'); }, () => [design, looks[1]], () => ready].map(what => lazyPicture(what, { w: 40, h: 40 }));
  pane.prepend(...pictures);
  const filled = canvas => getImageData.call(canvas.getContext('2d'), 0, 0, 40, 40).data.some(v => v);
  for (let i = 0; i < 100 && !filled(pictures[2]); i++) await frames();
  check('nor does one that nothing is known of take the others with it', pictures.map(filled).join(), pictures.map(filled).join() === 'false,true,true');
  for (const picture of pictures) picture.remove();
});

await part('Show me answers out of order', async () => {
  const pending = [];
  await openAgain({ showMe: (id, key) => new Promise(done => pending.push({ key, done })) });
  await openPage('bit');
  focusOn('tab:moves').click(); await frames();
  const marked = () => all('.page [aria-pressed="true"][data-focus^="show:"]').map(node => node.dataset.focus).join();
  const first = 'show:walk:near', next = 'show:sleep:nap';
  for (const key of [first, next, first]) {
    focusOn(key).click(); await frames();
    check(`only ${key} is playing`, marked(), marked() === key);
  }
  pending[1].done({ played: true }); await frames();
  check('the other move leaves the new one playing', marked(), pending.map(one => one.key).join() === 'near,nap,near' && marked() === first);
  pending[0].done({ played: true }); await frames();
  check('the oldest answer for the same move leaves it playing too', marked(), marked() === first);
  pending[2].done({ played: true }); await frames();
  check('its own answer ends it', marked(), !marked());
});

CanvasRenderingContext2D.prototype.getImageData = getImageData;
return JSON.stringify(results);
