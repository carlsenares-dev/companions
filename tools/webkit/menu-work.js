// Runs inside menu.html (tools/check-menu.mjs): how much the menu does for a click. On a slow computer the page
// answered nothing for seconds after one, because it drew more than the click changed. Work is counted here, never
// timed: how often drawn pictures are read back (the page stands still until they come) and which entries of the
// list are made anew. And that what stays is never out of date.
// Returns a JSON list of { what, saw, ok }.
const { one, all, frames, focusOn, words, found, press, speak, openPage, onScreen, search } = window.steps;
const results = [];
const check = (what, saw, ok) => results.push({ what, saw: String(saw), ok: Boolean(ok) });
async function part(name, run) {
  try { await run(); } catch (error) { check(name, error?.message || error, false); }
}

let reads = 0;
const { getImageData } = CanvasRenderingContext2D.prototype;
// (Not a single pixel: that is how ui/lost.js looks whether what was drawn is still there.)
CanvasRenderingContext2D.prototype.getImageData = function (...area) { if (area[2] * area[3] > 1) reads++; return getImageData.apply(this, area); };
const list = one('.list'), entries = () => all('.list .row, .list .tile');
// What doing this takes: { read, made: the companions whose entries are other elements afterwards }. The pictures
// that come into view are drawn a moment later, so it waits until nothing is read any more.
async function work(act) {
  const quiet = async () => { for (let before = -1, still = 0; still < 5; still = reads === before ? still + 1 : 0) { before = reads; await frames(); } };
  await quiet();
  const before = new Set(entries()), from = reads;
  await act();
  await quiet();
  return { read: reads - from, made: entries().filter(entry => !before.has(entry)).map(entry => entry.querySelector('button').dataset.focus.split(':')[1]) };
}
const said = ({ read, made }) => `${read} times read, ${made.length} entries made`;
const open = id => () => press(focusOn(`roster:${id}`), () => focusOn(`roster:${id}`).getAttribute('aria-current') === 'page');
const groupOf = id => [...focusOn(`roster:${id}`).closest('.group').querySelectorAll('.pick')].map(b => b.dataset.focus.split(':')[1]);
const marked = () => all('.list .chosen').map(entry => words(entry.querySelector('button'))).join(' and ');
const stops = () => all('.list .pick').filter(b => b.tabIndex === 0).map(b => b.dataset.focus).join(' and ');

await part("a companion's page", async () => {
  await openPage('bit');
  // (Its picture, that one's main color, its looks and its parachutes; and what comes into view in the list.)
  const first = await work(open('gingerbread')), pictures = all('.main .pchip canvas, .main .chute canvas').length;
  check('opened for the first time: all its pictures are read together', `${said(first)}, ${pictures} pictures`, first.read > 0 && first.read <= 6 && pictures > 15 && !first.made.length);
  check('its entry in the list is the one marked, and the Tab key lands on it', `${marked()}, ${stops()}`, marked() === 'Gingerbread Man' && stops() === 'roster:gingerbread');
  await open('bit')();
  const again = await work(open('gingerbread'));
  check('opened again: no picture is drawn again', said(again), again.read === 0 && !again.made.length);
});

await part('a change on the page', async () => {
  const isOn = () => focusOn('does:think').getAttribute('aria-checked'), was = isOn();
  const pressed = await work(() => press(focusOn('does:think'), () => isOn() !== was));
  check('a switch: nothing of the list is made anew', said(pressed), pressed.read === 0 && !pressed.made.length);
  const size = await work(() => press(focusOn('size:1'), () => focusOn('size:1').getAttribute('aria-checked') === 'true'));
  check('its size: the same', said(size), size.read === 0 && !size.made.length);
  runtime.setCompanion('gingerbread', { size: 0, does: {} });
  await frames();
});

// What an entry shows has changed: it is made anew, and only its group with it.
await part('an entry that changed', async () => {
  const entry = id => focusOn(`roster:${id}`).parentNode, group = groupOf('gingerbread');
  const only = ({ made }) => made.join() === group.join();
  const counted = () => entry('gingerbread').closest('.group').querySelector('.count').textContent, before = counted();
  const on = await work(() => press(focusOn('hero:onScreen'), () => runtime.getOptions().companions.includes('gingerbread')));
  check('put on screen from its page: the list says so', `${said(on)} of ${entries().length}; ${before}, then ${counted()}`, only(on) && group.length < entries().length / 2
    && entry('gingerbread').classList.contains('live') && focusOn('onscreen:gingerbread').getAttribute('aria-checked') === 'true' && counted() !== before && marked() === 'Gingerbread Man');
  const old = entry('gingerbread').querySelector('canvas');
  const skin = await work(async () => { runtime.setCompanion('gingerbread', { skin: 'gold' }); await frames(); });
  check('another skin: its picture in the list is another', said(skin), only(skin) && entry('gingerbread').querySelector('canvas') !== old);
  const still = await work(async () => { runtime.setCompanion('gingerbread', { activity: 'still' }); await frames(); });
  check('told to keep still: the sign for that is there', said(still), only(still) && entry('gingerbread').querySelector('.stillmark') !== null);
  runtime.setCompanion('gingerbread', { skin: 'original', activity: null });
  await onScreen(['bit', 'clawd']);
  check('and all of it goes again', `${counted()}, ${entry('gingerbread').className}`, counted() === before && !entry('gingerbread').querySelector('.stillmark') && !entry('gingerbread').classList.contains('live'));
});

await part('the whole list', async () => {
  const everyone = found().join(), label = () => focusOn('onscreen:tux').getAttribute('aria-label'), english = label();
  await search('penguin');
  await search('');
  check('after a search everyone is there again, in the same order', `${found().length} companions, marked: ${marked()}`, found().join() === everyone && marked() === 'Gingerbread Man');
  await speak('de');
  const german = label();
  await speak('en');
  check('another language reaches every entry', `${english} / ${german}`, german !== english && label() === english);
  await press(focusOn('list:grid'), () => entries().every(entry => entry.matches('.tile')));
  const tiles = found().join();
  await press(focusOn('list:list'), () => entries().every(entry => entry.matches('.row')));
  check('as pictures and as rows again', marked(), tiles === everyone && found().join() === everyone && marked() === 'Gingerbread Man');
  await press(focusOn('appentry'), () => focusOn('appentry').getAttribute('aria-current') === 'page');
  check('nobody is marked while App settings is open', marked() || 'nobody', marked() === '' && stops() === `roster:${found()[0]}`);
});

// A page can bring companions of its own, with any id and group.
await part("a page's own companion", async () => {
  const id = 'guest "one"', { design } = runtime.inspect.all.tux;
  await runtime.addDesign({ ...design, id, name: 'Penguin Guest', group: 'about' });
  await frames();
  await search('penguin');
  check('a search finds it, and beside it those with the word in their description', found().join(', '), found().includes(id) && found().length > 1);
  await search('');
  const its = () => all('.list .pick').find(b => b.dataset.focus === `roster:${id}`);
  await press(its(), () => its().getAttribute('aria-current') === 'page');
  check('an id with quotation marks: its page opens, and it is marked in the list', marked(), marked() === 'Penguin Guest');
  runtime.removeDesign(id);
  await frames();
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
  const pane = one('.main'), pictures = [() => { throw new Error('Nothing is known of this one, on purpose'); }, () => [design, looks[1]], () => ready].map(what => lazyPicture(what, { w: 40, h: 40 }));
  pane.prepend(...pictures);
  const filled = canvas => getImageData.call(canvas.getContext('2d'), 0, 0, 40, 40).data.some(v => v);
  for (let i = 0; i < 100 && !filled(pictures[2]); i++) await frames();
  check('nor does one that nothing is known of take the others with it', pictures.map(filled).join(), pictures.map(filled).join() === 'false,true,true');
  for (const picture of pictures) picture.remove();
});

CanvasRenderingContext2D.prototype.getImageData = getImageData;
return JSON.stringify(results);
