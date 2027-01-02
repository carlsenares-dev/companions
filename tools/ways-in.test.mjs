// The two other ways to begin a drawing (maker/editor/start.js, from-companion.js, from-picture.js, crop.js): a copy of one
// of our companions, and a picture somebody has. On a page without a browser; with real files in one: ways-in-browser.test.mjs.
//   node --test tools/ways-in.test.mjs
import { click, on, openPage, press, send, type, until } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setLanguage } from '../engine/i18n.js';
import { look } from '../engine/lost.js';
import { loadEveryone } from '../engine/designs.js';
import { companionName, groupName, groupOf, inListOrder } from '../ui/content.js';
import { STRINGS } from '../ui/strings.js';
import { copyOf } from '../maker/copy.js';
import { createCrop } from '../maker/editor/crop.js';
import { EDITOR_CSS } from '../maker/editor/styles.js';
import { WAYS_CSS } from '../maker/editor/ways-styles.js';
import { canCopy, createFromCompanion, lostWords, NOT_COPIED } from '../maker/editor/from-companion.js';
import { createFromPicture, sourceOf } from '../maker/editor/from-picture.js';
import { textsWith } from '../maker/editor/kit.js';
import { createStart, OPEN_PICTURE } from '../maker/editor/start.js';
import { openPicture } from '../maker/picture-file.js';
import { MAX_BYTES } from '../maker/skin/file.js';
import { encodePng, openSkin } from '../maker/skin/index.js';
import { chunk } from '../maker/skin/png.js';
import { cleanSource } from '../maker/source.js';
import { groundFor, pictureOf } from './lib/test-pictures.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const t = textsWith(), words = (key, vars = {}) => t(key, vars), rest = ms => new Promise(done => setTimeout(done, ms));
const key = name => `[data-focus="${name}"]`;

// The first question, as the editor asks it.
function ask(own = {}) {
  const page = openPage(), begun = [], start = createStart(page.body, { t, onStart(source, about) { begun.push({ source, ...about }); }, ...own });
  start.focus();
  return { ...page, begun, start, to: name => click(page.find(key(name))), said: () => page.all('.said').map(one => one.textContent).join(' ') };
}

// ---------- the first question ----------
test('there and back: all that was chosen is still chosen, and the keyboard is on the tile', async () => {
  for (const way of ['companion', 'picture']) {
    const page = ask();
    page.to('start:templates'); page.to('start:size:24');
    page.to(`start:from:${way}`);
    assert.equal(page.find(key('start:empty')), null, 'the page stands in the place of the question');
    page.start.back();
    assert.deepEqual([page.focus(), page.find(key('start:templates')).getAttribute('aria-expanded'), page.find('.ed-sizes .on').textContent], [`start:from:${way}`, 'true', '24']);
    // Escape is one page back, and not heard outside. On the first question it's the host's.
    page.to(`start:from:${way}`);
    let heard = 0;
    page.body.addEventListener('keydown', () => { heard++; });
    assert.equal(press(on(), 'Escape').defaultPrevented, true);
    assert.deepEqual([page.focus(), heard], [`start:from:${way}`, 0]);
    assert.equal(press(on(), 'Escape').defaultPrevented, false);
    assert.equal(heard, 1);
    page.start.destroy();
  }
});

// (What the menu sends and hears: ui/drawing.js has the same words.)
const asks = (page, what, detail = null) => !page.start.element.dispatchEvent(new CustomEvent(`companions:${what}`, { detail, cancelable: true }));
test('asked to go back, the question does it from one of its pages, and says when that is the host’s', () => {
  for (const way of ['companion', 'picture']) {
    const page = ask();
    page.to(`start:from:${way}`);
    page.body.focus();                                         // (the keyboard is nowhere on the page)
    assert.equal(page.start.back(), true, way);
    assert.deepEqual([page.focus(), !!page.find(key('start:empty'))], [`start:from:${way}`, true]);
    assert.equal(page.start.back(), false, 'on the question itself');
    page.start.destroy();
  }
});

test('an empty square of some size, and it has legs until somebody says something else', () => {
  const page = ask();
  assert.equal(page.focus(), 'start:empty');
  page.to('start:size:12'); page.to('start:empty');
  const [{ source }] = page.begun;
  assert.deepEqual([source.kind, source.front.art.length, source.front.art[0].length, source.colors], ['legs', 12, 12, {}]);
});

test('the templates are behind their button: every shape, in one plain color, with its eyes', async () => {
  const page = ask(), opens = page.find(key('start:templates')), all = page.find('.ed-shapes'), shapes = JSON.parse(await readFile(new URL('../maker/shapes.json', import.meta.url), 'utf8'));
  await until(() => { page.to('start:templates'); return page.find('[data-shape]') || (page.to('start:templates'), false); }, 'the templates');
  assert.deepEqual([opens.getAttribute('aria-expanded'), all.hidden, page.all('[data-shape]').map(one => one.dataset.shape)], ['true', false, Object.keys(shapes)]);
  page.to('start:templates');
  assert.deepEqual([opens.getAttribute('aria-expanded'), all.hidden], ['false', true]);
  page.to('start:templates');
  for (const id of Object.keys(shapes)) page.to(`start:shape:${id}`);
  const bodies = new Set();
  for (const [i, [id, shape]] of Object.entries(shapes).entries()) {
    const { colors, kind, front } = page.begun[i].source;
    assert.deepEqual([kind, front.art, colors.B, colors.C], [shape.kind, shape.front.art, shape.colors.B, shape.colors.C], id);
    bodies.add(colors.A);
  }
  assert.equal(bodies.size, 1, 'all in the same color');
});

test('back at the question after a template, the templates are open and the keyboard is on that one', async () => {
  const page = ask();
  page.to('start:templates'); await until(() => page.find('[data-shape="blob"]'), 'the templates');
  page.to('start:shape:blob'); page.start.destroy();
  const again = createStart(page.body, { t, onStart() {} });
  again.focus();
  await until(() => page.focus() === 'start:shape:blob', 'on it');
  again.destroy();
  // Another one that begins after that knows nothing of it.
  createStart(page.body, { t, onStart() {} }).focus();
  assert.deepEqual([page.focus(), page.find(key('start:templates')).getAttribute('aria-expanded')], ['start:empty', 'false']);
});

test('who only looks at the question again and goes on finds it as it was left the next time: its page, what was chosen there, the templates and the size', async () => {
  const first = ask({ goOn() {} }), again = () => { const start = createStart(first.body, { t, goOn() {}, onStart() {} }); start.focus(); return start; };
  const isAt = () => [first.find(key('start:templates')).getAttribute('aria-expanded'), first.find('.ed-sizes .on').textContent];
  first.to('start:templates'); first.to('start:size:24'); first.to('start:from:companion');
  await until(() => first.all('.tile-pick').length > 100, 'the list');
  type(first.find(key('ours:find')), 'cat');
  first.start.keep(); first.start.destroy();
  const second = again();
  assert.deepEqual([first.focus(), first.find(key('ours:find')).value], ['ours:find', 'cat']);
  assert.equal(second.back(), true, 'the question is behind it');
  assert.deepEqual(isAt(), ['true', '24']);
  second.keep(); second.destroy();
  const third = again();
  assert.deepEqual(isAt(), ['true', '24']);
  first.to('start:from:companion');
  assert.equal(first.find(key('ours:find')).value, 'cat');
  third.destroy();
  // Whoever closes all of it, or begins anew, leaves nothing behind.
  again().destroy();
  again();
  assert.deepEqual([first.focus(), ...isAt()], ['start:empty', 'false', '16']);
});

test('whoever embeds the editor can leave the two ways out', () => {
  const without = ask({ ways: [] });
  assert.deepEqual([without.find('.ed-froms'), without.start.element.textContent.includes(words('orWith'))], [null, false]);
  without.to('start:empty');
  assert.equal(without.begun[0].source.kind, 'legs');
  assert.deepEqual(ask({ ways: ['picture'] }).all('.ed-from').map(one => one.dataset.focus), ['start:from:picture']);
});

// ---------- one of ours ----------
const everyone = inListOrder(Object.values(await loadEveryone({ abilities: false })).map(design => ({ design })));
async function ours(own) {
  const page = ask(own);
  page.to('start:from:companion');
  await until(() => page.all('.tile-pick').length > 100, 'the list');
  return { ...page, ids: () => page.all('.tile-pick').map(one => one.dataset.id), search: text => type(page.find(key('ours:find')), text), copied: () => until(() => page.find('.ed-mine canvas') || page.find('.ed-cant'), 'its copy') };
}

test('all that can be copied are there, in the menu’s order and groups, and the field has the keyboard', async () => {
  const page = await ours(), offered = everyone.filter(({ design }) => canCopy(design.id));
  assert.equal(page.focus(), 'ours:find');
  assert.deepEqual(page.ids(), offered.map(({ design }) => design.id));
  assert.equal(offered.length, everyone.length - NOT_COPIED.length);
  assert.deepEqual(page.all('.group').map(one => one.getAttribute('aria-label')), [...new Set(offered.map(({ design }) => groupName(groupOf(design))))]);
  assert.equal(page.find('.ed-picked').textContent, words('ours.pick'));
});

test('a name is found in the language on the screen and in English, and nothing found says so', async t => {
  setLanguage('de', { 'companion.fox.name': 'Fuchsi' });
  t.after(() => setLanguage('en'));
  const page = await ours(), english = everyone.find(({ design }) => design.id === 'fox').design.name;
  for (const text of ['fuchs', english]) { page.search(text); assert.ok(page.ids().includes('fox'), text); }
  page.search('qqqq');
  assert.deepEqual([page.ids(), page.find('.empty').hidden, page.find('.empty').textContent.includes('qqqq')], [[], false, true]);
  await until(() => page.said().includes('qqqq'), 'it’s said');
  // What was typed is still there after the way there and back.
  page.search('fuchs'); page.start.back(); page.to('start:from:companion');
  await until(() => page.ids().length, 'the list again');
  assert.deepEqual([page.find(key('ours:find')).value, page.ids().includes('fox')], ['fuchs', true]);
});

test('a click shows it with its copy and what stays with it, and the button begins with that', async () => {
  const page = await ours();
  page.to('ours:neko');
  assert.ok(page.find('.ed-mine').textContent.includes(words('ours.copying')), 'it says so before it stands still for it');
  await page.copied();
  const line = lostWords(t, copyOf(everyone.find(({ design }) => design.id === 'neko').design).lost, 'Neko');
  assert.equal(page.find('.ed-lost').textContent, line);
  assert.ok(page.said().includes(line));
  assert.deepEqual(page.begun, []);
  page.to('ours:start');
  assert.equal(page.begun[0].name, 'My Neko');
  assert.deepEqual(page.begun[0].source, cleanSource(page.begun[0].source));
  // Undo leads back to the question in the same place: to this page, with the same one picked.
  page.start.destroy();
  const again = createStart(page.body, { t, onStart() {} });
  await until(() => page.find('.tile.chosen'), 'the page again');
  assert.equal(page.find('.tile.chosen .tile-pick').dataset.id, 'neko');
  again.back();
  assert.equal(page.focus(), 'start:from:companion');
});

// (Undo leads back to the question, and what begins then takes the place of what was there, under the same id. Its letters are other
// things, so none may have the name of one before: a skin that was colored meanwhile would take it for that.)
test('whatever begins has a name for each of its colors, and what begins in its place has others', async () => {
  const page = await ours(), all = [], begins = () => { page.start.destroy(); page.start = createStart(page.body, { t, onStart: source => all.push(source) }); };
  page.to('ours:neko');
  await page.copied();
  page.to('ours:start');
  all.push(page.begun[0].source);
  begins();
  await until(() => page.find(key('ours:start')), 'the page again');
  page.to('ours:start');
  begins();
  page.start.back();
  page.to('start:templates'); await until(() => page.find('[data-shape]'), 'the templates');
  click(page.find('[data-shape]'));
  const [one, other, shape] = all;
  for (const { colors, names } of all) assert.deepEqual(Object.keys(names ?? {}).sort(), Object.keys(colors).sort());
  assert.deepEqual(one.colors, other.colors);
  assert.ok(Object.keys(one.names).every(ch => ![other.names[ch], shape.names[ch]].includes(one.names[ch])));
});

test('left before its copy was there, the page shows it when it’s opened again', async () => {
  const page = await ours();
  page.to('ours:neko');
  assert.equal(page.find('.ed-mine canvas'), null, 'not there yet');
  press(on(), 'Escape');
  page.to('start:from:companion');
  await until(() => page.find('.tile.chosen'), 'the list again');
  await until(() => page.find('.ed-mine canvas'), 'its copy', 3000);
  await rest(30);
  assert.deepEqual([page.find('.tile.chosen .tile-pick').dataset.id, page.begun], ['neko', []], 'it’s shown, and nothing begins');
  page.to('ours:start');
  assert.equal(page.begun[0].name, 'My Neko');
});

test('which way it began is told once it’s on the grid', async () => {
  const page = await ours(), told = [];
  page.body.addEventListener('companions:begun', ({ detail: { way } }) => told.push([way, page.begun.length]));
  page.to('ours:neko');
  await page.copied();
  page.to('ours:start');
  page.start.back(); page.to('start:empty');
  assert.deepEqual(told, [['companion', 1], [null, 2]]);
});

test('what stays with it is said of two things at most, and of nothing when nothing is lost', () => {
  const said = (...lost) => lostWords(t, lost, 'Bo');
  assert.equal(said(), null);
  assert.equal(said('moves', 'poses'), 'Its own moves stay with Bo.');
  assert.equal(said('moves', 'poses', 'skins'), 'Its own moves and skins stay with Bo.');
  assert.equal(said('moves', 'skins', 'blink'), 'Its own moves, skins and more stay with Bo.');
  for (const code of ['moves', 'poses', 'skins', 'seeThrough', 'moving', 'held', 'blink']) assert.ok(!/undefined|menu\./.test(said(code)), code);
});

test('with the keys alone: down into the list, along it, back up, and Enter begins', async () => {
  const page = await ours(), ids = page.ids();
  // (Six in a row, for the way up and down.)
  page.all('.tile-pick').forEach((one, i) => { one.box = [(i % 6) * 90, Math.floor(i / 6) * 90, 84, 84]; });
  press(on(), 'ArrowDown');
  assert.equal(page.focus(), `ours:${ids[0]}`);
  press(on(), 'ArrowRight'); press(on(), 'ArrowDown');
  assert.equal(page.focus(), `ours:${ids[7]}`);
  assert.equal(page.find('.tile.chosen .tile-pick').dataset.id, ids[7], 'where the keyboard is, that one is picked');
  press(on(), 'ArrowUp'); press(on(), 'ArrowUp');
  assert.equal(page.focus(), 'ours:find');
  page.search('neko');
  press(on(), 'Enter');
  assert.deepEqual([page.focus(), page.begun.length], ['ours:neko', 0], 'the first Enter shows it');
  press(on(), 'Enter');
  await until(() => page.begun.length, 'it begins');
  assert.equal(page.begun[0].name, 'My Neko');
});

test('a double click begins at once, and of two clicks the newer one counts', async () => {
  const page = await ours();
  page.to('ours:fox'); page.to('ours:bat'); page.to('ours:bat'); send(page.find(key('ours:bat')), 'dblclick');
  await until(() => page.begun.length, 'it begins');
  await rest(50);
  assert.deepEqual(page.begun.map(({ name }) => name), [words('myCopy', { name: companionName(everyone.find(({ design }) => design.id === 'bat').design) })]);
});

test('one that can’t be copied after all is refused in words, and another one can be picked', async () => {
  const page = openPage(), begun = [], what = { fox: () => null, bat: () => { throw new Error('for this test'); } }, quiet = console.error;
  const way = createFromCompanion({ t, onStart: (...how) => begun.push(how), copy: design => (what[design.id] ?? copyOf)(design) });
  page.body.append(way.element);
  await until(() => page.all('.tile-pick').length > 100, 'the list');
  console.error = () => {};
  try {
    for (const id of ['fox', 'bat']) {
      send(page.find(key(`ours:${id}`)), 'dblclick');
      await until(() => page.find('.ed-cant'), 'it’s refused');
      assert.deepEqual([page.find('.ed-cant').textContent, page.find(key('ours:start')), begun], [words('ours.cant'), null, []]);
      click(page.find(key('ours:neko')));
      await until(() => page.find(key('ours:start')), 'another one');
    }
  } finally { console.error = quiet; way.destroy(); }
});

// ---------- a picture ----------
const FROG = ['....GG....GG....', '...GGGG..GGGG...', '...GGGGGGGGGG...', '..GGGGGGGGGGGG..', '..GGWKGGGGWKGG..', '..GGKKGGGGKKGG..', '...GGGGGGGGGG...', '..GGLLLLLLLLGG..', '.GGGLLLLLLLLGGG.', '...GGLLLLLLGG...', '...GGG....GGG...'].map(row => [...row].map(ch => ({ G: '#5fb56a', L: '#cdeeb4', K: '#1d2433', W: '#ffffff' })[ch] ?? null));
const sprite = pictureOf(FROG, { pitch: 10, margin: [7, 7, 7, 7] }), onWhite = pictureOf(FROG, { pitch: 10, margin: [20, 20, 20, 20], ground: groundFor(FROG, ['#fdf6e3']) });
const made = (width, height, at) => { const data = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(at(x, y), (y * width + x) * 4); return { width, height, data }; };
// A round one, softly lit, in front of a wall and a table.
const photo = made(320, 240, (x, y) => { const r = Math.hypot(x - 160, y - 120) / 80, noise = (x * 7 + y * 13) % 9; return r < 1 ? [250 - 90 * r + noise, 170 - 80 * r + noise, 60 + noise, 255] : y > 150 ? [150 - y / 4 + noise, 110 - y / 5, 80, 255] : [190 + y / 5 + noise, 210, 220 - y / 6, 255]; });
const file = (name, type = 'image/png') => ({ name, type, size: 100, slice: () => ({ arrayBuffer: async () => new ArrayBuffer(4) }) });

// A PNG that says it has this size. What is in it is for the test to say.
function png(name, width, height) {
  const head = new Uint8Array(13), view = new DataView(head.buffer);
  view.setUint32(0, width); view.setUint32(4, height); head.set([8, 6], 8);
  return new File([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), chunk('IDAT', Uint8Array.of(1)), chunk('IEND')], name, { type: 'image/png' });
}
const icon = made(64, 64, (x, y) => (Math.hypot(x - 32, y - 32) < 28 ? [200, 60 + y, 90, 255] : [0, 0, 0, 0]));
const skinFile = async (picture = TEST_SKINS.gardener.draw()) => new File([await encodePng(picture)], 'skin.png', { type: 'image/png' });

// The page for a picture, with files that are what the test says. drawn: what is asked of the reader; without it it's worked out in the page.
function pictures({ files = {}, onSkin = null, reader, ...own } = {}) {
  const page = openPage(), begun = [], titles = [], editor = document.createElement('div');
  editor.className = 'companion-editor';
  page.body.append(editor);
  const way = createFromPicture({ t, onSkin, title: text => titles.push(text), onStart: (source, about) => begun.push({ source, ...about }), open: async one => files[one.name], ...(reader && { reader }), ...own });
  editor.append(way.element);
  way.shown();
  const choose = one => { const input = page.find('.ed-file'); input.files = [typeof one === 'string' ? file(one) : one]; send(input, 'change'); };
  const drawn = async () => { await until(() => page.find('.ed-view canvas.spr') && !page.find('.ed-view canvas.spr').hidden, 'its drawing'); await settled(); };
  const settled = () => rest(60);
  return { ...page, way, begun, titles, editor, choose, drawn, settled, to: name => click(page.find(key(name))), said: () => page.find('.said').textContent, about: () => page.find('.ed-picture-work').textContent, isShown: name => { const one = page.find(key(name)); for (let up = one; up?.nodeType === 1; up = up.parentNode) if (up.hidden) return false; return !!one; } };
}
const quietly = async does => { const { warn } = console; console.warn = () => {}; try { await does(); } finally { console.warn = warn; } };   // (without a worker it says so)

test('pixel art is taken as it is, and what its file is called stays out of it', () => quietly(async () => {
  const page = pictures({ files: { 'green-frog.png': { picture: sprite } } });
  assert.ok(page.find('.drop').textContent.includes(words('picture.stays')));
  page.way.focus();
  assert.equal(page.focus(), 'picture:choose');
  page.choose('green-frog.png');
  await page.drawn();
  assert.ok(page.about().includes(words('picture.isPixels', { w: 14, h: 11 })));
  assert.deepEqual([page.focus(), page.isShown('picture:size'), page.isShown('picture:colors'), page.isShown('picture:background')], ['picture:go', false, false, false]);
  assert.equal(page.titles.at(-1), words('picture.becomes'));
  await until(() => page.said().includes(words('picture.isPixels', { w: 14, h: 11 })), 'it’s said');
  page.to('picture:go');
  const [{ source, name }] = page.begun;
  assert.deepEqual([name, source.kind, source.front.art.length, source], [undefined, 'legs', 11, cleanSource(source)]);
  assert.ok(!/green.?frog/i.test(JSON.stringify(page.begun)));
}));

test('what the browser has lost is there again: the picture and its drawing, and the skin that is asked about', () => quietly(async () => {
  const page = pictures({ files: { 'frog.png': { picture: sprite }, 'skin.png': { picture: TEST_SKINS.gardener.draw() } } });
  const lose = () => { for (const one of page.all('canvas')) { one.width = one.width; one.pixels = null; } look(true); };
  page.choose('frog.png');
  await page.drawn();
  const drawn = page.find('.ed-view canvas.spr'), squares = new Map(drawn.squares);
  assert.ok(squares.size > 50);
  lose();
  assert.deepEqual([page.find('.ed-photo').pixels?.data, drawn.squares], [sprite.data, squares]);
  page.choose(await skinFile());
  await until(() => page.find('.ed-is-skin'), 'the question');
  const { data } = page.find('.ed-photo').pixels;
  lose();
  assert.equal(page.find('.ed-photo').pixels?.data, data);
  const photo = page.find('.ed-photo');
  page.way.destroy();
  photo.pixels = null; look(true);
  assert.equal(photo.pixels, null, 'and nothing once the page is gone');
}));

test('its background is left out, comes back with the switch, and goes again', () => quietly(async () => {
  const page = pictures({ files: { 'a.png': { picture: onWhite } } }), size = () => { const { width, height } = page.find('.ed-view canvas.spr'); return [width, height]; };
  page.choose('a.png');
  await page.drawn();
  const isOn = () => page.find(key('picture:background')).getAttribute('aria-checked');
  assert.deepEqual([size(), isOn()], [[14, 11], 'true']);
  page.to('picture:background');
  assert.equal(isOn(), 'false', 'at once');
  await until(() => size()[0] === 20, 'the background');
  assert.equal(page.focus(), 'picture:background');
  page.to('picture:background');
  await until(() => size()[0] === 14, 'without it again');
}));

test('of anything else the size and the colors can be chosen', () => quietly(async () => {
  const page = pictures({ files: { 'IMG_1234.jpg': { picture: photo } } }), slide = (name, value) => type(page.find(key(`picture:${name}`)), String(value)), canvas = () => page.find('.ed-view canvas.spr');
  page.choose('IMG_1234.jpg');
  await page.drawn();
  assert.ok(page.about().includes(words('picture.rough')) && page.about().includes(words('picture.partClose')));
  assert.deepEqual([canvas().width, page.isShown('picture:size'), page.isShown('picture:colors'), page.find(key('picture:size')).value, page.find(key('picture:colors')).value], [24, true, true, '24', '16']);
  slide('size', 40);
  assert.equal(page.all('output')[0].textContent, '40', 'its number changes at once');
  await until(() => canvas().width === 40, 'a larger one');
  slide('colors', 3);
  await until(() => new Set(canvas().squares.values()).size === 3, 'fewer colors');
  await until(() => page.said().includes(words('picture.now', { w: 40, h: 30, n: 3 })), 'it’s said');
  page.to('picture:go');
  assert.equal(Object.keys(page.begun[0].source.colors).length, 3);
}));

test('a detailed picture starts with more squares until somebody chooses a size', () => quietly(async () => {
  const picture = made(160, 160, (x, y) => {
    const r = Math.hypot(x - 80, y - 80);
    return r < 72 && Math.floor(r / 5) % 2 === 0 ? [30, 80, 120, 255] : [0, 0, 0, 0];
  });
  const page = pictures({ files: { 'rings.png': { picture } } }), width = () => page.find('.ed-view canvas.spr').width;
  page.choose('rings.png');
  await page.drawn();
  const slider = page.find(key('picture:size'));
  assert.deepEqual([width(), slider.value], [48, '48']);
  type(slider, '24');
  await until(() => width() === 24, 'a smaller drawing');
  assert.equal(slider.value, '24');
}));

test('of a part the whole is there again with one press', () => quietly(async () => {
  const page = pictures({ files: { 'a.png': { picture: photo } } });
  page.choose('a.png');
  await page.drawn();
  const frame = page.find(key('picture:part')), whole = () => page.isShown('picture:whole');
  assert.equal(whole(), false);
  frame.focus();
  for (let i = 0; i < 30; i++) press(frame, 'ArrowLeft', { shiftKey: true });
  await until(() => page.find('.ed-view canvas.spr').height > 24 - 6 && page.find('.ed-view canvas.spr').width < 24, 'a narrower drawing');
  assert.equal(whole(), true);
  page.to('picture:whole');
  await until(() => page.find('.ed-view canvas.spr').width === 24, 'all of it');
  assert.deepEqual([whole(), page.focus()], [false, 'picture:part']);
}));

const REFUSED = { 'not-picture': /choose a picture/i, 'too-big': /screenshot/i, 'too-large': /screenshot/i, damaged: /choose another/i, slow: /try it again/i };
test('every refusal says what to do, and leaves the picture that was there', () => quietly(async () => {
  const files = { 'good.png': { picture: sprite }, ...Object.fromEntries(Object.keys(REFUSED).map(code => [code, { refused: { code, text: 'not this one' } }])) };
  for (const [code, does] of Object.entries(REFUSED)) {
    const page = pictures({ files });
    page.choose(code);
    await until(() => page.find('.ed-why'), code);
    assert.match(page.find('.ed-why').textContent, does);
    assert.equal(page.said(), page.find('.ed-why').textContent);
    assert.ok(page.find(key('picture:choose')), 'and another one can be chosen');
    page.choose('good.png');
    await page.drawn();
    page.choose(code);
    await until(() => !page.find('.ed-why').hidden, `${code}, over a picture`);
    assert.match(page.find('.ed-why').textContent, does);
    page.to('picture:go');
    assert.equal(page.begun.length, 1, 'the one that was there still goes on');
  }
}));

test('nothing to draw: one line, no empty page, and no way on', () => quietly(async () => {
  const plain = made(60, 60, () => [70, 130, 170, 255]), nothing = made(60, 60, () => [0, 0, 0, 0]), thin = made(480, 8, x => [x % 40 < 20 ? 200 : 40, 60, 60, 255]);
  const large = made(513, 400, (x, y) => [x / 2, y / 2, 100, 255]);
  for (const [picture, code] of [[plain, 'one-color'], [nothing, 'empty'], [thin, 'narrow'], [large, 'slow'], [{ ...plain, data: plain.data.subarray(8) }, 'damaged']]) {
    const page = pictures({ files: { 'a.png': { picture } } }), { error } = console;
    console.error = () => {};
    page.choose('a.png');
    await until(() => page.all('.ed-says').some(one => !one.hidden && one.textContent), code).finally(() => { console.error = error; });
    assert.equal(page.all('.ed-says').find(one => !one.hidden).textContent, words(`picture.no.${code}`));
    assert.equal(page.find(key('picture:go')).getAttribute('aria-disabled'), 'true');
    page.to('picture:go');
    assert.deepEqual(page.begun, []);
    assert.ok(page.isShown('picture:other'));
  }
}));

test('a player skin is asked about, and an icon of the same size isn’t', () => quietly(async () => {
  const skin = TEST_SKINS.gardener.draw();
  const given = [], files = { 'skin.png': { picture: skin }, 'icon.png': { picture: icon } };
  const page = pictures({ files, onSkin: file => given.push(file.name) });
  page.way.focus();
  page.choose(await skinFile());
  await until(() => page.find(key('picture:asSkin')), 'the question');
  assert.deepEqual([page.find('.ed-says').textContent, page.focus()], [words('picture.skin'), 'picture:asPicture']);
  page.to('picture:asSkin');
  assert.deepEqual(given, ['skin.png']);
  page.to('picture:asPicture');
  await page.drawn();
  // Without anybody who takes one it says where that is done.
  const alone = pictures({ files });
  alone.choose(await skinFile());
  await until(() => alone.find(key('picture:asPicture')), 'the question');
  assert.deepEqual([alone.find(key('picture:asSkin')), alone.find('.ed-is-skin').textContent.includes(words('picture.skinWhere'))], [null, true]);
  alone.choose(new File([await encodePng(icon)], 'icon.png'));
  await alone.drawn();
  assert.equal(alone.find('.ed-is-skin'), null);
}));

test('a picture that opened goes on when the second look at its file never ends', t => quietly(async () => {
  const page = pictures({ files: { 'cloud.png': { picture: sprite } } }), never = () => new Promise(() => {}), turns = async () => { for (let n = 0; n < 20; n++) await new Promise(done => setImmediate(done)); };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  page.choose({ name: 'cloud.png', type: 'image/png', size: 100, arrayBuffer: never, slice: () => ({ arrayBuffer: never }) });
  await turns();
  assert.equal(page.find('.ed-picture-work'), null);
  t.mock.timers.tick(20000);
  t.mock.timers.reset();
  await page.drawn();
  assert.equal(page.find('.ed-is-skin'), null);
}));

test('choosing and dropping a picture agree with adding the PNG as a player skin', () => quietly(async () => {
  const skin = TEST_SKINS.gardener.draw(), old = TEST_SKINS.keeper.draw();
  const larger = (picture, k) => made(64 * k, picture.height * k, (x, y) => {
    const at = (Math.floor(y / k) * 64 + Math.floor(x / k)) * 4;
    return picture.data.subarray(at, at + 4);
  });
  const large = new File([await encodePng(skin), new Uint8Array(MAX_BYTES)], 'large.png', { type: 'image/png' });
  const broken = await encodePng(skin);
  broken[29] ^= 1;    // the header's checksum
  const damaged = new File([broken], 'broken.png', { type: 'image/png' });
  for (const [picture, file] of [[skin], [old], [larger(skin, 2)], [larger(old, 4)], [larger(skin, 8)], [skin, large], [skin, damaged]]) {
    const input = file ?? await skinFile(picture), direct = await openSkin(new Uint8Array(await input.arrayBuffer()));
    assert.equal(!!direct.refused, !!file);
    const chosen = pictures({ open: openPicture, onSkin() {} });
    const ready = page => input === damaged ? page.find('.ed-why')?.textContent === words('picture.no.damaged') : page.find('.ed-is-skin, .ed-picture-work');
    let start, sent = false;
    globalThis.createImageBitmap = async () => ({ ...picture, pixels: picture, close() {} });
    try {
      chosen.choose(input);
      await until(() => ready(chosen), input.name);
      assert.equal(!!chosen.find(key('picture:asSkin')), !direct.refused);
      if (input === large) await chosen.drawn();
      chosen.way.destroy();
      start = ask();
      assert.ok(asks(start, 'dropped', { files: [input], otherwise: () => { sent = true; } }));
      await until(() => sent || ready(start), input.name);
      assert.equal(sent, !direct.refused);
      if (input === large) await until(() => start.find('.ed-view canvas.spr')?.width, 'the drawing');
    } finally { delete globalThis.createImageBitmap; start?.start.destroy(); }
  }
}));

test('left while it asks about a skin, or while a picture is still being opened, that is there again', () => quietly(async () => {
  const files = { 'skin.png': { picture: TEST_SKINS.gardener.draw() }, 'a.png': { picture: photo }, 'b.png': { picture: sprite } };
  const asked = pictures({ files });
  asked.choose(await skinFile());
  await until(() => asked.find(key('picture:asPicture')), 'the question');
  let state = asked.way.state();
  asked.way.destroy();
  const again = pictures({ files, state });
  again.way.focus();
  assert.deepEqual([again.focus(), again.titles.at(-1)], ['picture:asPicture', words('picture.which')]);
  again.to('picture:asPicture');
  await again.drawn();
  again.way.destroy();
  // The first picture is there, and the second takes long to open.
  const slow = Promise.withResolvers(), first = pictures({ open: async one => (one.name === 'b.png' ? slow.promise : files[one.name]) });
  first.choose('a.png');
  await first.drawn();
  first.choose('b.png');
  state = first.way.state();
  first.way.destroy();
  slow.resolve(files['b.png']);
  await rest(20);
  const then = pictures({ files, state });
  await until(() => then.about().includes(words('picture.isPixels', { w: 14, h: 11 })), 'the second one');
  assert.deepEqual(first.begun, []);
}));

test('a picture can be dropped and pasted, and nobody around the editor hears of a file', () => quietly(async () => {
  const page = pictures({ files: { 'a.png': { picture: sprite }, 'b.png': { picture: photo } } }), outside = [];
  for (const type of ['dragover', 'drop']) page.body.addEventListener(type, () => outside.push(type));
  const held = { dataTransfer: { types: ['Files'], files: [file('notes.txt', 'text/plain'), file('a.png')] } };
  send(page.editor, 'dragover', held);
  assert.equal(page.find('.drop-here').hidden, false);
  send(page.editor, 'drop', held);
  await page.drawn();
  assert.deepEqual([page.find('.drop-here').hidden, outside, page.about().includes(words('picture.isPixels', { w: 14, h: 11 }))], [true, [], true]);
  // Pasted: a picture is taken, anything else says so, and a text field keeps what is its own.
  const field = document.createElement('input');
  page.editor.append(field);
  assert.equal(send(field, 'paste', { clipboardData: { files: [file('b.png')] } }).defaultPrevented, false);
  send(page.body, 'paste', { clipboardData: { files: [] } });
  assert.equal(page.said(), words('picture.no.nothing-pasted'));
  send(page.body, 'paste', { clipboardData: { files: [file('b.png')] } });
  await until(() => page.isShown('picture:size'), 'the other one');
  // Gone, it takes nothing any more.
  page.way.destroy();
  assert.equal(send(page.body, 'paste', { clipboardData: { files: [file('a.png')] } }).defaultPrevented, false);
}));

test('of several files dropped at once one is used, and the page names the others until the next one', () => quietly(async () => {
  const drop = (page, ...files) => send(page.editor, 'drop', { dataTransfer: { types: ['Files'], files } }), json = file('Kim.json', 'application/json');
  const files = { 'a.png': { picture: sprite }, 'b.png': { picture: photo }, 'bad.png': { refused: { code: 'damaged', text: 'not this one' } }, 'Kim.json': { refused: { code: 'not-picture', text: 'not this one' } } };
  const page = pictures({ files: { ...files, 'skin.png': { picture: TEST_SKINS.gardener.draw() } } }), said = names => words('picture.onlyOne', { names }), note = () => page.find('.ed-why');
  drop(page, json, file('a.png'), file('b.png'));
  assert.equal(page.said(), `${words('picture.opening')} ${said('Kim.json, b.png')}`, 'said at once');
  await page.drawn();
  assert.ok(page.about().includes(words('picture.isPixels', { w: 14, h: 11 })), 'the first picture is used');
  assert.deepEqual([note().hidden, note().textContent], [false, said('Kim.json, b.png')]);
  // Many: the first few are named.
  drop(page, file('a.png'), ...'123456'.split('').map(n => file(`${n}.png`)));
  assert.ok(page.said().endsWith(said('1.png, 2.png, 3.png, 4.png, 5.png, …')));
  // One alone: nothing about the last ones.
  drop(page, file('b.png'));
  await until(() => page.isShown('picture:size'), 'the other one');
  assert.deepEqual([note().hidden, note().textContent], [true, '']);
  // Also beside the reason why the one that was to be used can't be, and beside the question about a player skin.
  drop(page, file('bad.png'), json);
  await until(() => note().textContent.includes(words('picture.no.damaged')), 'the reason');
  assert.deepEqual([note().textContent, page.said()], Array(2).fill(`${words('picture.no.damaged')} ${said('Kim.json')}`));
  drop(page, await skinFile(), json);
  await until(() => page.find('.ed-is-skin'), 'the question');
  assert.equal(note().textContent, said('Kim.json'));
  page.way.destroy();
  // With no picture among them the first one is refused.
  const none = pictures({ files });
  drop(none, json, file('notes.txt', 'text/plain'));
  await until(() => none.find('.ed-why')?.textContent.includes(words('picture.no.not-picture')), 'the reason');
  assert.equal(none.find('.ed-why').textContent, `${words('picture.no.not-picture')} ${said('notes.txt')}`);
  none.way.destroy();
}));

test('files dropped at the first question: a picture among them opens its page, which names the others; a player skin for the first one sends all of them on', () => quietly(async () => {
  const page = ask(), sent = [], json = file('Kim.json', 'application/json'), drop = (...files) => asks(page, 'dropped', { files, otherwise: () => sent.push(files.map(({ name }) => name)) });
  const said = words('picture.onlyOne', { names: 'Kim.json, skin.png' });
  assert.equal(drop(json), false, 'no picture: the host’s');
  const skin = TEST_SKINS.gardener.draw();
  globalThis.createImageBitmap = async () => ({ ...skin, pixels: skin, close() {} });
  try {
    assert.equal(drop(json, await skinFile(skin), file('photo.jpg', 'image/jpeg')), true);
    await until(() => sent.length, 'they are handed on', 3000);
  } finally { delete globalThis.createImageBitmap; }
  assert.deepEqual([sent.splice(0), !!page.find(key('start:empty'))], [[['Kim.json', 'skin.png', 'photo.jpg']], true], 'and the question stays');
  assert.equal(drop(json, file('photo.jpg', 'image/jpeg'), png('skin.png', 64, 64)), true);
  await until(() => page.said().endsWith(said) && !page.said().startsWith(words('picture.opening')), 'the page for a picture');      // (behind the reason why this one can’t be opened: there is nothing in it)
  assert.deepEqual([!!page.find('.ed-way-picture'), page.said(), sent], [true, page.find('.ed-why').textContent, []]);
  // On that page too, when they are dropped beside the editor.
  assert.equal(drop(file('other.jpg', 'image/jpeg'), json), true);
  await until(() => page.find('.ed-why')?.textContent.endsWith(words('picture.onlyOne', { names: 'Kim.json' })), 'the new ones');
  page.start.destroy();
}));

// A reader that answers when it's told to.
function slowly() {
  const asked = [], drawing = (n, as = 'small') => ({ art: Array(n).fill('A'.repeat(n)), colors: { A: '#5fb56a' }, kept: { as, width: n, height: n, painted: n * n, colors: 1, background: 'clear' } });
  let tell = null;
  return { asked, drawing, answer: (n, isNewest = true) => tell(drawing(n), isNewest), reader: (_, answer) => { tell = answer; return { ask: wish => asked.push(wish), close() {} }; } };
}
test('while it’s worked out the old drawing stays, with a sign, and “Go on” waits for what was asked for last', async () => {
  const slow = slowly(), page = pictures({ files: { 'a.png': { picture: photo } }, reader: slow.reader }), width = () => page.find('.ed-view canvas.spr').width;
  page.choose('a.png');
  await until(() => slow.asked.length, 'the first');
  slow.answer(24);
  type(page.find(key('picture:size')), '30');
  assert.deepEqual([width(), page.find('.ed-busy').hidden], [24, true]);
  await until(() => !page.find('.ed-busy').hidden, 'the sign');
  page.to('picture:go');
  assert.deepEqual([page.begun.length, page.find(key('picture:go')).getAttribute('aria-busy')], [0, 'true']);
  type(page.find(key('picture:size')), '36');
  slow.answer(30, false);
  assert.deepEqual([width(), page.begun.length, page.find('.ed-busy').hidden], [30, 0, false]);
  slow.answer(36);
  assert.deepEqual([page.begun[0].source.front.art.length, slow.asked.at(-1).size], [36, 36]);
});

test('what was still to be said about a picture isn’t said any more once another one is begun', async () => {
  const slow = slowly(), page = pictures({ files: { 'a.png': { picture: photo }, 'b.png': { picture: photo } }, reader: slow.reader });
  page.choose('a.png');
  await until(() => slow.asked.length, 'the first');
  slow.answer(24);
  page.choose('b.png');
  await until(() => slow.asked.length === 2, 'the second');
  await rest(600);                                             // (it's said half a second after the drawing is there)
  assert.equal(page.said(), words('picture.opening'));
  slow.answer(30);
  await until(() => page.said().includes(words('picture.now', { w: 30, h: 30, n: 1 })), 'it’s said');
});

test('“Go on” that still waits is over with another picture: that one is seen first', async () => {
  const slow = slowly(), opens = {}, page = pictures({ reader: slow.reader, open: async one => (await (opens[one.name] = Promise.withResolvers()).promise) }), go = () => page.find(key('picture:go'));
  const choose = async (name, result) => { page.choose(name); if (result) opens[name].resolve(result); await rest(5); };
  await choose('a.png', { picture: photo });
  page.to('picture:go');
  assert.equal(go().getAttribute('aria-busy'), 'true');
  await choose('b.png');
  slow.answer(24);                                             // (the first one's, while the second is being opened)
  assert.deepEqual([page.begun.length, go().getAttribute('aria-busy'), go().getAttribute('aria-disabled')], [0, null, 'true']);
  page.to('picture:go');
  assert.equal(page.begun.length, 0, 'nor does the one they don’t want any more go on');
  opens['b.png'].resolve({ picture: photo });
  await until(() => slow.asked.length === 2, 'the second one');
  slow.answer(30);
  assert.deepEqual([page.begun.length, page.find('.ed-view canvas.spr').width, go().getAttribute('aria-disabled')], [0, 30, null], 'it’s there to be seen');
  page.to('picture:go');
  assert.deepEqual(page.begun.map(({ source }) => source.front.art.length), [30]);
  // Refused, the second one leaves the first, and that goes on again.
  page.to('picture:go');
  await choose('c.png', { refused: { code: 'damaged', text: 'not this one' } });
  assert.deepEqual([page.begun.length, page.find('.ed-why').textContent, go().getAttribute('aria-disabled')], [2, words('picture.no.damaged'), null]);
  page.to('picture:go');
  assert.equal(page.begun.length, 3);
});

test('a picture that’s dropped on the question opens its page, and anything else goes where dropped files go', () => quietly(async () => {
  const skins = [], notes = Object.assign(new Blob(['words'], { type: 'text/plain' }), { name: 'notes.txt' });
  let inside = null;                                           // (what the browser finds in the newest one)
  globalThis.createImageBitmap = async () => ({ ...inside, pixels: inside, close() {} });
  const one = (name, picture) => { inside = picture; return png(name, picture.width, picture.height); }, aPhoto = () => one('photo.png', photo);
  const aSkin = async () => { inside = TEST_SKINS.gardener.draw(); return skinFile(inside); };
  const drop = (page, ...files) => asks(page, 'dropped', { files, otherwise: () => skins.push(files[0].name) }), isQuestion = page => !!page.find(key('start:empty'));
  const drawn = (page, width) => until(() => page.find('.ed-view canvas.spr')?.width === width, 'its drawing', 3000);
  try {
    const page = ask();
    assert.deepEqual([drop(page, notes), skins, isQuestion(page)], [false, [], true]);
    assert.equal(drop(page, await aSkin()), true);
    await until(() => skins.length, 'the skin is handed on', 3000);
    assert.deepEqual([skins, isQuestion(page)], [['skin.png'], true]);
    assert.equal(drop(page, one('icon.png', icon)), true, 'an icon of the same size');
    await until(() => !isQuestion(page), 'its page', 3000);
    await until(() => page.find('.ed-view canvas.spr')?.width, 'its drawing', 3000);
    page.start.back();
    assert.equal(drop(page, notes, aPhoto()), true);
    await drawn(page, 24);
    // One that can't be opened leaves the picture that was there, as on its page.
    page.start.back();
    assert.equal(drop(page, Object.assign(new Blob(['words'], { type: 'image/png' }), { name: 'words.png' })), true);
    await until(() => page.find('.ed-why') && !page.find('.ed-why').hidden && page.find('.ed-why').textContent === words('picture.no.not-picture'), 'why not', 3000);
    await drawn(page, 24);
    assert.deepEqual(skins, ['skin.png']);
    // On the page for a copy it isn't the question's.
    page.start.back(); page.to('start:from:companion');
    assert.equal(drop(page, aPhoto()), false);
    page.start.destroy();
    // Without a tile for a picture one is still taken, and the way back leads to the question.
    const bare = ask({ ways: [] });
    assert.equal(drop(bare, aPhoto()), true);
    await drawn(bare, 24);
    assert.deepEqual([bare.start.back(), bare.focus(), isQuestion(bare)], [true, 'start:empty', true]);
    bare.start.destroy();
    // On the page for a picture every picture is that page's: the first one, another one, and a player skin, which it asks
    // about. A file that isn't a picture isn't its.
    const there = ask();
    there.to('start:from:picture');
    assert.equal(drop(there, notes), false);
    assert.equal(drop(there, notes, aPhoto()), true);
    await drawn(there, 24);
    assert.equal(drop(there, one('sprite.png', sprite)), true);
    await drawn(there, 14);
    assert.equal(drop(there, await aSkin()), true);
    await until(() => there.find(key('picture:asPicture')), 'whether it is a skin', 3000);
    assert.deepEqual(skins, ['skin.png'], 'it is asked first');
    there.start.destroy();
  } finally { delete globalThis.createImageBitmap; }
}));

test('Undo leads back to the picture as it was left, and a picture from outside opens on its page', () => quietly(async () => {
  const page = ask(), decoded = { ...photo, close() {} };
  globalThis.createImageBitmap = async () => decoded;
  try {
    // (A GIF's first bytes: its size, and that its first picture fills it.)
    const bytes = new Uint8Array(24), view = new DataView(bytes.buffer);
    bytes.set([...'GIF89a'].map(ch => ch.charCodeAt(0))); bytes[13] = 0x2c;
    for (const at of [6, 18]) { view.setUint16(at, 320, true); view.setUint16(at + 2, 240, true); }
    const gif = Object.assign(new Blob([bytes], { type: 'image/gif' }), { name: 'round-one.gif' });
    const before = Object.getPrototypeOf(document.createElement('canvas').getContext('2d')).drawImage;
    assert.equal(typeof before, 'function');
    decoded.pixels = photo;
    page.start.element.dispatchEvent(new CustomEvent(OPEN_PICTURE, { detail: gif }));
    await until(() => page.find(key('picture:size')), 'its page', 4000);
    await until(() => page.find('.ed-view canvas.spr').width === 24, 'its drawing');
    type(page.find(key('picture:size')), '32');
    await until(() => page.find('.ed-view canvas.spr').width === 32, 'a larger one');
    let way = null;
    page.body.addEventListener('companions:begun', ({ detail }) => { way = detail.way; });
    page.to('picture:go');
    assert.deepEqual([page.begun[0].name, way], [undefined, 'picture']);
    page.start.destroy();
    const again = createStart(page.body, { t, onStart() {} });
    assert.deepEqual([page.find(key('picture:size')).value, page.find('.ed-view canvas.spr').width], ['32', 32]);
    assert.equal(again.back(), false, 'nobody saw the question');
    assert.equal(page.find(key('picture:size')).value, '32');
    again.destroy();
  } finally { delete globalThis.createImageBitmap; }
}));

test('a drawing goes into a clean source', () => {
  const source = sourceOf({ art: ['AAAA', 'AAAA', 'A..A', 'A..A'], colors: { A: '#5fb56a' } });
  assert.deepEqual([source.kind, cleanSource(source)], ['legs', source]);
});

// ---------- the frame ----------
function framed(width = 400, height = 300) {
  const page = openPage(), told = [], crop = createCrop({ width, height, t, onChange: part => told.push(part) });
  page.body.append(crop.element);
  crop.element.box = [100, 50, 200, 150];                      // (half as large on the page as it is)
  const at = (x, y) => ({ pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100 + x / 2, clientY: 50 + y / 2 });
  const drag = (from, ...to) => { send(crop.element, 'pointerdown', at(...from)); for (const one of to) send(crop.element, 'pointermove', at(...one)); send(crop.element, 'pointerup', at(...to.at(-1) ?? from)); return told.at(-1); };
  return { crop, told, drag, at, frame: page.find('.ed-frame-part') };
}
test('the frame is dragged by its edges and corners, moved from inside, and drawn anew from outside', () => {
  const { drag, told } = framed();
  assert.deepEqual(drag([400, 150], [360, 150], [300, 150]), [0, 0, 300, 300]);
  assert.deepEqual(drag([0, 0], [60, 80]), [60, 80, 240, 220]);
  assert.deepEqual(drag([180, 190], [80, 190]), [0, 80, 240, 220], 'it stops at the picture’s edge');
  assert.deepEqual(drag([300, 20], [390, 70]), [300, 20, 90, 50]);
  assert.deepEqual(drag([300, 45], [399, 45]).slice(2), [8, 50], 'an edge stops before the one across from it');
  assert.ok(told.every(part => part.every(Number.isInteger)));
});
test('a click alone changes nothing, nor does a slip', () => {
  const { drag, told, crop, at } = framed();
  drag([200, 150]); drag([200, 150], [204, 152]);
  assert.deepEqual(told, []);
  drag([100, 100], [200, 200]);
  assert.deepEqual(told.at(-1), [100, 100, 100, 100]);
  drag([300, 250], [310, 254]);
  assert.deepEqual(told.at(-1), [100, 100, 100, 100], 'too small for a frame: the one before is back');
  // Escape gives back what was there before the drag.
  send(crop.element, 'pointerdown', at(300, 20)); send(crop.element, 'pointermove', at(390, 90));
  assert.notDeepEqual(told.at(-1), [100, 100, 100, 100]);
  press(crop.element.querySelector('.ed-frame-part'), 'Escape');
  assert.deepEqual(told.at(-1), [100, 100, 100, 100]);
});
test('with the keys the arrows move the frame, and with Shift they change its size', () => {
  const { frame, told, crop } = framed(), shift = { shiftKey: true };
  press(frame, 'ArrowLeft');
  assert.deepEqual(told, [], 'all of the picture can’t be moved');
  press(frame, 'ArrowLeft', shift); press(frame, 'ArrowUp', shift);
  assert.deepEqual(told.at(-1), [0, 0, 392, 292]);
  press(frame, 'ArrowRight'); press(frame, 'ArrowDown');
  assert.deepEqual(told.at(-1), [8, 8, 392, 292]);
  press(frame, 'ArrowRight', shift); press(frame, 'ArrowDown', shift);
  assert.equal(told.at(-1), null, 'as large as the picture it’s none');
  crop.show([10, 10, 20, 20]);
  assert.equal(frame.style.left, '2.5%');
});

test('up to 256 pixels an arrow moves one pixel of the picture', () => {
  for (const [width, height] of [[200, 100], [256, 128], [128, 256]]) {
    const { frame, told, crop } = framed(width, height);
    for (let by = 1; by <= 3; by++) {
      press(frame, 'ArrowLeft', { shiftKey: true });
      assert.deepEqual(told.at(-1), [0, 0, width - by, height]);
    }
    press(frame, 'ArrowRight');
    assert.equal(crop.element.querySelector('[role="status"]').textContent, `Column 2, row 1: ${width - 3} × ${height}`);
  }
});

test('the frame says where the part begins and how large it is in the picture', () => {
  const { frame, told, crop } = framed(), said = crop.element.querySelector('[role="status"]');
  assert.ok(said);
  assert.equal(frame.getAttribute('aria-describedby'), said.getAttribute('id'));
  assert.equal(said.textContent, 'Column 1, row 1: 400 × 300');
  for (const [arrow, shiftKey] of [['Left', true], ['Up', true], ['Right', false], ['Down', false], ['Right', true], ['Down', true]]) {
    press(frame, `Arrow${arrow}`, { shiftKey });
    const [x, y, w, h] = told.at(-1) ?? [0, 0, 400, 300];
    assert.equal(said.textContent, `Column ${x + 1}, row ${y + 1}: ${w} × ${h}`);
  }
});

test('the paper and the picture are the sky, and an empty square of the paper has a dot', () => {
  const rule = (css, name) => css.split(name + ' {')[1].split('}')[0];
  assert.equal(rule(WAYS_CSS, '.ed-crop').trim(), 'background: var(--stage);');
  // (The size of the dots is that of a square, and what is under them is the sky.)
  // (Behind the preview the squares are a pattern of four whole quarters: a repeating gradient can give triangles.)
  assert.match(rule(EDITOR_CSS, '.ed-ground.checkered'), /conic-gradient\((.+) 0deg 90deg, (.+) 90deg 180deg, \1 180deg 270deg, \2 270deg 360deg\)/);
  assert.match(rule(EDITOR_CSS, '.ed-paper'), /background: radial-gradient\(circle, .+\) 0 0 \/ var\(--sq\) var\(--sq\), var\(--stage\);/);
});

// Both can be on the page at once. (One name for the page with a picture and for the small pictures of an animation squeezed
// that page.) What only holds in some sizes is indented there, and may change what the other one says.
test('no name has a rule of its own in the styles of these pages and in those of the editor', () => {
  const named = css => new Set(css.replace(/\/\*[^]*?\*\//g, '').split('\n').filter(line => line.startsWith('.')).flatMap(line => line.split('{')[0].split(',')).flatMap(one => one.trim().match(/^\.companion-editor \.(ed-[\w-]+)$/)?.[1] ?? []));
  const ways = named(WAYS_CSS), editor = named(EDITOR_CSS);
  assert.ok(ways.size > 20 && editor.size > 60, `${ways.size} and ${editor.size}`);
  assert.deepEqual([...ways].filter(name => editor.has(name)), []);
});
