// Runs inside hat.html (tools/check-hat.mjs): the page for a hat as somebody uses it. Returns a JSON list of { what, ok, ...what was seen }.
const results = [], place = document.getElementById('place'), KEPT = 'companions.preview.hats';
const pause = ms => new Promise(done => setTimeout(done, ms));
const until = async (done, ms = 8000) => { const end = performance.now() + ms; while (!done() && performance.now() < end) await pause(30); return !!done(); };
const check = (what, ok, seen = {}) => results.push({ what, ok: !!ok, ...seen });

let win, doc;
async function open() {
  const frame = document.createElement('iframe');
  place.replaceChildren(frame);
  frame.src = '/preview/hat.html?theme=light';
  if (!await until(() => frame.contentWindow.ready === true, 20000)) throw new Error('the page is not ready');
  win = frame.contentWindow; doc = frame.contentDocument;
  win.failed = []; win.addEventListener('error', event => win.failed.push(event.message));
}
const one = selector => doc.querySelector(selector), focus = name => one(`[data-focus="${name}"]`), kept = () => JSON.parse(localStorage.getItem(KEPT) ?? 'null');
// A click there where somebody would click: nothing may be over it.
async function click(what) {
  const el = typeof what !== 'string' ? what : /^[.[]/.test(what) ? one(what) : focus(what);
  if (!el) throw new Error(`nothing at ${what}`);
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const b = el.getBoundingClientRect(), there = doc.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  if (!el.contains(there)) throw new Error(`a click on ${what} meets ${there?.outerHTML.slice(0, 80)}`);
  el.click(); await pause(60);
}
async function stroke(...squares) {
  const paper = one('.ed-paper'), b = paper.getBoundingClientRect(), side = b.width / 16;
  const send = (type, [c, r]) => paper.dispatchEvent(new win.PointerEvent(type, { clientX: b.left + (c + .5) * side, clientY: b.top + (r + .5) * side, pointerId: 1, pointerType: 'mouse', isPrimary: true,
    button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
  send('pointerdown', squares[0]); for (const square of squares.slice(1)) send('pointermove', square); send('pointerup', squares.at(-1));
  await pause(60);
}
const pickColor = async color => { await click(`.ed-chooser [data-color="${color}"]`); await click('chooser:done'); };
// How many points of a picture have that color.
function points(canvas, color) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)), { data } = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200 && Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 12) n++;
  return n;
}
const large = () => one('.hat-box canvas'), others = () => [...doc.querySelectorAll('.hat-others canvas')];
const BLUE = '#2f6fd6', GREEN = '#2f9e5b';

const PARTS = {
  async way() {
    localStorage.clear(); await open();
    check('six hats to begin with, each on the companion', doc.querySelectorAll('.ed-starts [data-focus]').length === 6 && focus('start:cap').offsetWidth > 150);
    check('nothing else is asked at first', !one('.ed-paper').checkVisibility() && !focus('use')?.checkVisibility());
    check('the companion is there, without a hat', await until(() => win.live.now() && points(large(), BLUE) === 0 && large().width > 0));

    await click('start:cap');
    check('a press on the cap: the large one has it on', await until(() => points(large(), BLUE) > 100), { points: points(large(), BLUE) });
    check('and so do all the others, and it from its other side', others().length === 6 && others().every(canvas => points(canvas, BLUE) > 20), { points: others().map(canvas => points(canvas, BLUE)) });
    check('one that wasn’t changed can be worn', !focus('use').disabled && focus('use').textContent === 'Wear on Clawd', { says: focus('use').textContent });
    await click('start:bow'); await click('start:cap');

    await click('hue:a'); await pickColor(GREEN);
    check('a color that is changed changes all its squares on everybody', await until(() => points(large(), GREEN) > 100 && points(large(), BLUE) === 0) && others().every(canvas => points(canvas, GREEN) > 20 && points(canvas, BLUE) === 0));
    await click('undo');
    check('Undo brings the first color back', await until(() => points(large(), BLUE) > 100 && points(large(), GREEN) === 0));
    await click('redo');
    check('Redo the other one', await until(() => points(large(), GREEN) > 100));

    await click('start:blank');
    check('an empty one can’t be worn', focus('use').disabled || focus('use').getAttribute('aria-disabled') === 'true');
    await stroke([3, 11], [6, 11]); await stroke([5, 10], [5, 8]);
    const { art } = kept().draft.draft;
    check('with both sides at once: the other half is there', art[11] === '...aaaaaaaaaa...' && art[8] === '.....a....a.....', { art: art.slice(8) });
    await click('[data-who="fox"]');
    check('a press on another one: it is the large one, and the button names it', focus('use').textContent === 'Wear on Paprika' && !one('[data-who="fox"]') && !!one('[data-who="clawd"]'));
    await click('[data-who="clawd"]');

    await click('use');
    check('it is worn, and the hat is among Yours', kept().hats.length === 1 && kept().worn.clawd === kept().hats[0].id && Object.keys(kept().worn).length === 1 && kept().draft === null && !!focus(`hat:${kept().hats[0].id}`));
    const all = one('.hat-end > canvas');
    check('everybody walks along the lower edge', await until(() => win.live.now()?.getOptions().companions.length === 6 && all.width > 0, 12000), { there: win.live.now()?.getOptions().companions });
    check('nothing failed', !win.failed.length, { failed: win.failed });
  },
  async kept() {
    localStorage.clear(); await open();
    await click('start:crown'); await click('hue:a'); await pickColor(GREEN); await stroke([0, 0]);
    const { draft } = kept();
    await open();
    check('opened again in the middle: all of it is there', JSON.stringify(kept().draft) === JSON.stringify(draft) && await until(() => points(large(), GREEN) > 50));
    await click('use');
    const { hats: [hat] } = kept();
    await click(`copy:${hat.id}`);
    const copy = kept().hats[1];
    check('a copy: the same rows and colors, an id and a name of its own, worn by nobody', copy.id !== hat.id && copy.name === `${hat.name} 2` && JSON.stringify([copy.rows, copy.colors]) === JSON.stringify([hat.rows, hat.colors]) && !Object.values(kept().worn).includes(copy.id), { copy });
    await click('who:fox'); await click(`hat:${hat.id}`);
    check('it’s put on another one, too', kept().worn.fox === hat.id && kept().worn.clawd === hat.id);

    await click(`change:${hat.id}`); await click('hue:a'); await pickColor(BLUE); await click('use');
    const now = kept(), [changed, second] = now.hats;
    check('changed again: the same hat, on both who wear it, and the copy as it was', now.hats.length === 2 && changed.id === hat.id && changed.colors.a === BLUE && second.colors.a === GREEN && now.worn.clawd === hat.id && now.worn.fox === hat.id);
    check('and they are seen with it', ['who:clawd', 'who:fox'].every(name => points(focus(name).querySelector('canvas'), BLUE) > 10), { points: ['who:clawd', 'who:fox'].map(name => points(focus(name).querySelector('canvas'), BLUE)) });

    await click('new'); await click('start:duck'); await click('all'); await click('use');
    const own = kept().hats[2];
    check('one that isn’t for all is there only for the one it was made on', own.isForAll === false && !!focus(`hat:${own.id}`));
    await click('who:clippy');
    check('and not for others', !focus(`hat:${own.id}`) && !!focus(`hat:${hat.id}`));
    await open();
    check('opened again: everybody has on what they had', kept().hats.length === 3 && !!focus(`hat:${hat.id}`) && points(focus('who:clawd').querySelector('canvas'), BLUE) > 10);
    await click('over');
    check('Start over: the first look, and nothing is kept', !kept() && focus('start:cap')?.offsetWidth > 150);
    check('nothing failed', !win.failed.length, { failed: win.failed });
  },
};
const parts = new URLSearchParams(location.search).getAll('part');
for (const [name, part] of Object.entries(PARTS)) {
  if (parts.length && !parts.includes(name)) continue;
  try { await part(); } catch (error) { check(`${name}: it stopped`, false, { error: String(error?.stack ?? error).slice(0, 600) }); }
}
localStorage.clear(); place.replaceChildren();
return JSON.stringify(results);
