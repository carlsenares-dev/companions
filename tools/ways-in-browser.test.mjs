// The two other ways to begin a drawing in a real browser: files of every kind somebody may have, opened, turned the right way
// and worked out beside the page, under the desktop app's own content security policy; the way through with the keyboard alone; and
// both pages in every size, with longer words; and in the settings menu, what is kept and where each way back leads. What each
// control does: ways-in.test.mjs. The files are made here.
//   node --test tools/ways-in-browser.test.mjs
//   PICTURES=<folder>    keeps a picture of each step there
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { chunk, encodePng } from '../maker/skin/png.js';
import { STRINGS } from '../ui/strings.js';
import { launchBrowser, openTarget, serve } from '../web/test/harness.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { drawn, pictureOf } from './lib/test-pictures.mjs';

const { app: { security: { csp } } } = JSON.parse(await readFile(new URL('../desktop/src-tauri/tauri.conf.json', import.meta.url)));
const APP = typeof csp === 'string' ? csp : Object.entries(csp).map(([what, from]) => `${what} ${[from].flat().join(' ')}`).join('; ');
const text = (key, vars = {}) => STRINGS[`editor.${key}`].replace(/\{(\w+)\}/g, (all, name) => vars[name] ?? all);

// ---------- the files ----------
const FROG = ['....GG....GG....', '...GGGG..GGGG...', '...GGGGGGGGGG...', '..GGGGGGGGGGGG..', '..GGWKGGGGWKGG..', '..GGKKGGGGKKGG..', '...GGGGGGGGGG...', '..GGLLLLLLLLGG..', '.GGGLLLLLLLLGGG.', '...GGLLLLLLGG...', '...GGG....GGG...'].map(row => [...row].map(ch => ({ G: '#5fb56a', L: '#cdeeb4', K: '#1d2433', W: '#ffffff' })[ch] ?? null));
const ball = drawn(900, 700, (x, y) => { const r = Math.hypot(x - 450, y - 350) / 260; return r < 1 ? [250 - 90 * r, 170 - 80 * r, 60] : y > 480 ? [150 - y / 9, 110 - y / 12, 80] : [190 + y / 12, 210, 220 - y / 9]; });
const BALL_SIZE = 36;                                       // the photo's suggested size, also with the card in it
// A picture whose left half is red and whose right half is blue, 240 by 120. As a camera held upright saves it: lying on its side, with a
// note (its Exif part) that it has to be turned a quarter to the right. So it's seen with the red half on top.
const HALVES = { width: 240, height: 120, color: 'x < 120 ? "#d33a2f" : "#2f5fd3"' }, TURN = 6;
function turned(jpeg) {
  const tiff = Buffer.alloc(26);
  tiff.write('MM\0*', 0, 'latin1'); tiff.writeUInt32BE(8, 4); tiff.writeUInt16BE(1, 8);
  tiff.writeUInt16BE(0x0112, 10); tiff.writeUInt16BE(3, 12); tiff.writeUInt32BE(1, 14); tiff.writeUInt16BE(TURN, 18);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]), head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, body, jpeg.subarray(2)]);
}
// A GIF of squares in up to three colors, none packed: every pixel is a code of its own, with a new start often enough that codes keep
// their length.
function gif(rows, size) {
  const colors = [null, ...new Set(rows.flat().filter(Boolean))].slice(0, 8), width = rows[0].length * size, height = rows.length * size, table = Buffer.alloc(24);
  colors.forEach((hex, i) => { if (hex) for (let k = 0; k < 3; k++) table[i * 3 + k] = parseInt(hex.slice(1 + 2 * k, 3 + 2 * k), 16); });
  const bits = []; const put = code => { for (let b = 0; b < 4; b++) bits.push((code >> b) & 1); };
  for (let i = 0; i < width * height; i++) { if (i % 6 === 0) put(8); put(colors.indexOf(rows[Math.floor(Math.floor(i / width) / size)][Math.floor((i % width) / size)])); }
  put(9);
  const data = Buffer.alloc(Math.ceil(bits.length / 8)); bits.forEach((bit, i) => { data[i >> 3] |= bit << (i & 7); });
  const parts = []; for (let i = 0; i < data.length; i += 255) { const part = data.subarray(i, i + 255); parts.push(Buffer.from([part.length]), part); }
  const word = n => [n & 255, n >> 8];
  return Buffer.concat([Buffer.from('GIF89a'), Buffer.from([...word(width), ...word(height), 0xf2, 0, 0]), table, Buffer.from([0x21, 0xf9, 4, 1, 0, 0, 0, 0]),   // (color 0 is see-through)
    Buffer.from([0x2c, 0, 0, 0, 0, ...word(width), ...word(height), 0, 3]), ...parts, Buffer.from([0, 0x3b])]);
}
// One that says it's 60,000 pixels wide, in a few bytes.
const huge = () => { const head = Buffer.alloc(13); head.writeUInt32BE(60000, 0); head.writeUInt32BE(60000, 4); head.set([8, 6, 0, 0, 0], 8); return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', Buffer.alloc(30)), chunk('IEND')]); };

// ---------- the page, and what a person does on it ----------
const CODES = { Enter: 13, Escape: 27, Tab: 9, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39 };
async function openEditor(browser, base) {
  const page = await openTarget(browser.cdp), pause = ms => new Promise(done => setTimeout(done, ms));
  const run = async js => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression: `(async () => (${js}))()`, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const until = async (js, what = js) => { for (const end = Date.now() + 10000; Date.now() < end; await pause(30)) if (await run(js).catch(() => false)) return; throw new Error(`never: ${what} ${JSON.stringify(page.logs)}`); };
  const one = selector => `document.querySelector(${JSON.stringify(selector)})`, on = key => `(${one(`.companion-maker [data-focus="${key}"]`)} ?? ${one(`[data-focus="${key}"]`)})`;
  const size = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const mouse = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const me = {
    ...page, run, until, one, on, size, mouse, pause,
    // The preview with the menu as large as the window. What it kept is still there.
    async menu() {
      await page.send('Page.navigate', { url: `${base}/preview/index.html?lang=en` });
      await until('window.__companion?.panel && document.querySelector(".companions-menu .list")', 'the menu');
      await run(`(() => { const style = document.createElement('style'); style.textContent = '#settings { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; max-height: none !important; z-index: 9999; margin: 0 !important; }'; document.head.append(style); })()`);
    },
    async drop(file, x, y) { for (const type of ['dragEnter', 'dragOver', 'drop']) await page.send('Input.dispatchDragEvent', { type, x, y, data: { items: [], files: [file], dragOperationsMask: 1 } }); },
    async open(more = '') { await page.send('Page.navigate', { url: `${base}/preview/editor.html${more}` }); await until(`window.ready && ${on('start:from:picture')}`, 'the editor'); },
    // A click where the button is: it has to be there for a person too, and to stay where it is (a page that has just come moves until
    // everything on it is there).
    async click(key) {
      const place = `(() => { const b = ${on(key)}?.getBoundingClientRect(); return b ? [b.left, b.top, b.width, b.height].join() : null; })()`;
      for (let was = null, i = 0; i < 100; i++) { const now = await run(place); if (now && now === was) break; was = now; await pause(50); }
      const spot = await run(`(() => { const el = ${on(key)}; if (!el) return null; el.scrollIntoView({ block: 'nearest' }); const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, there = document.elementFromPoint(x, y); return { x, y, ok: el.contains(there), there: there?.className }; })()`);
      assert.ok(spot?.ok, `a click on ${key} meets ${spot?.there}`);
      await mouse('mousePressed', spot.x, spot.y); await mouse('mouseReleased', spot.x, spot.y);
    },
    async key(key, modifiers = 0) {
      const letter = key.length === 1 ? key : key === 'Enter' ? '\r' : undefined, about = { key, code: key, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0), modifiers };
      await page.send('Input.dispatchKeyEvent', { type: letter ? 'keyDown' : 'rawKeyDown', text: letter, ...about }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...about });
    },
    focus: () => run('document.activeElement?.dataset?.focus ?? null'),
    async choose(file) {
      const { root } = await page.send('DOM.getDocument'), { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.ed-file' });
      await page.send('DOM.setFileInputFiles', { nodeId, files: [file] });
    },
    // The drawing as it's painted on the page: its size, and the color of a square of it.
    drawing: () => until(`${one('.ed-view > .spr:not([hidden])')} && ${one('.ed-busy')}.hidden`, 'a drawing').then(() => pause(120)).then(() => run(`(() => { const from = ${one('.ed-view > .spr')}, c = document.createElement('canvas'); c.width = from.width; c.height = from.height; const g = c.getContext('2d'); g.drawImage(from, 0, 0); const { data } = g.getImageData(0, 0, c.width, c.height), at = (x, y) => [...data.slice((y * c.width + x) * 4, (y * c.width + x) * 4 + 4)]; return { width: c.width, height: c.height, top: at(c.width >> 1, 1), bottom: at(c.width >> 1, c.height - 2), corner: at(0, 0) }; })()`)),
    words: selector => run(`${one(selector)}?.textContent ?? null`),
    async picture(name) { if (process.env.PICTURES) await writeFile(join(process.env.PICTURES, `${name}.png`), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); },
  };
  await page.send('DOM.enable'); await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await size(1040, 782);
  return me;
}

// The editor's page in a browser of its own, and a folder for files: { me, files, keep(name, bytes) }.
async function start(t, policy = APP.replace(/style-src [^;]*/, "$& 'unsafe-inline'")) {
  const folder = await mkdtemp(join(tmpdir(), 'companions-ways-in-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  // (The page for trying the editor has its few styles in its own text; everything else is as in the app.)
  const server = await serve({ csp: policy });
  t.after(() => server.close());
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const me = await openEditor(browser, server.base), files = {};
  const keep = async (name, bytes) => { files[name] = join(folder, name); await writeFile(files[name], bytes); };
  return { me, files, keep };
}

test('the two other ways to begin, in a browser', { timeout: 110000 }, async t => {
  const { me, files, keep } = await start(t);
  await me.open();
  const drawnHere = async (type, js) => Buffer.from(await me.run(`(async () => { const c = document.createElement('canvas'); c.width = ${HALVES.width}; c.height = ${HALVES.height}; const g = c.getContext('2d'); ${js} const bytes = new Uint8Array(await (await new Promise(done => c.toBlob(done, '${type}', .92))).arrayBuffer()); return btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')); })()`), 'base64');
  const halves = `for (let x = 0; x < ${HALVES.width}; x++) { g.fillStyle = ${HALVES.color}; g.fillRect(x, 0, 1, ${HALVES.height}); } g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(120, 60, 30, 0, 7); g.fill();`;
  const png = await encodePng(pictureOf(FROG, { pitch: 10, margin: [7, 7, 7, 7] }));
  await keep('green-frog.png', png);
  await keep('ball.png', await encodePng(ball));
  await keep('turned.jpg', turned(await drawnHere('image/jpeg', halves)));
  await keep('halves.webp', await drawnHere('image/webp', halves));
  await keep('frog.gif', gif(FROG, 8));
  await keep('cut-off.png', png.subarray(0, Math.floor(png.length / 2)));
  await keep('words.png', Buffer.from('These are only words.'));
  await keep('huge.png', huge());
  await keep('skin.png', await encodePng(TEST_SKINS.gardener.draw()));
  const begin = async name => { await me.open(); await me.click('start:from:picture'); await me.choose(files[name]); };

  await t.test('pixel art in a PNG and in a GIF is taken as it is', async () => {
    for (const name of ['green-frog.png', 'frog.gif']) {
      await begin(name);
      const { width, height, corner } = await me.drawing();
      assert.deepEqual([name, width, height, corner[3]], [name, 14, 11, 0]);
      assert.ok((await me.words('.ed-picture-work')).includes(text('picture.isPixels', { w: 14, h: 11 })));
    }
  });

  await t.test('a photo is seen the way its camera was held, and a WebP as it is', async () => {
    const isRed = ([r, , b]) => r > 150 && b < 110, isBlue = ([r, , b]) => b > 150 && r < 110;
    await begin('turned.jpg');
    const upright = await me.drawing(), shown = await me.run(`[${me.one('.ed-photo')}.width, ${me.one('.ed-photo')}.height]`);
    assert.deepEqual([shown, upright.height > upright.width, isRed(upright.top), isBlue(upright.bottom)], [[120, 240], true, true, true], JSON.stringify(upright));
    await begin('halves.webp');
    const { width, height } = await me.drawing();
    assert.deepEqual([width, height], [24, 12]);
  });

  await t.test('a broken one, words, and one that says it’s 60,000 wide are refused in words, at once', async () => {
    for (const [name, code] of [['cut-off.png', 'damaged'], ['words.png', 'not-picture'], ['huge.png', 'too-large']]) {
      const from = Date.now();
      await begin(name);
      await me.until(`${me.one('.ed-why')}`, name);
      assert.equal(await me.words('.ed-why'), text(`picture.no.${code}`));
      assert.ok(Date.now() - from < 4000, `${name}: ${Date.now() - from} ms`);
      assert.ok(await me.run(`!!${me.on('picture:choose')}`));
    }
  });

  await t.test('a player skin is asked about', async () => {
    await begin('skin.png');
    await me.until(`${me.on('picture:asPicture')}`);
    assert.ok((await me.words('.ed-is-skin')).startsWith(text('picture.skin')));
    await me.click('picture:asPicture');
    await me.drawing();
  });

  await t.test('a dropped PNG with more opacities than colors opens as a picture', async () => {
    const head = Buffer.alloc(13), rows = Buffer.alloc(65 * 32), clear = Buffer.alloc(256, 255);
    head.writeUInt32BE(64); head.writeUInt32BE(32, 4); head.set([8, 3], 8);
    clear[0] = 0;
    for (let y = 4; y < 28; y++) rows.fill(y < 16 ? 1 : 2, y * 65 + 17, y * 65 + 49);
    const palette = Buffer.from([0, 0, 0, 220, 90, 70, 20, 20, 30, 255, 255, 255]);
    await keep('long.png', Buffer.concat([png.subarray(0, 8), chunk('IHDR', head), chunk('PLTE', palette), chunk('tRNS', clear), chunk('IDAT', deflateSync(rows)), chunk('IEND')]));
    await me.open(); await me.click('start:from:picture');
    await me.drop(files['long.png'], 500, 400);
    await me.drawing();
    assert.deepEqual(await me.run(`[${me.one('.ed-photo')}.width, ${me.one('.ed-photo')}.height]`), [64, 32]);
  });

  await t.test('a part with pixel art in it is found by dragging a frame around it, and the page isn’t held up', async () => {
    // The frog on a card in a photo.
    const card = pictureOf(FROG, { pitch: 10, margin: [30, 30, 30, 30], ground: '#fdf6e3' }), all = { ...ball, data: ball.data.slice() };
    for (let y = 0; y < card.height; y++) all.data.set(card.data.subarray(y * card.width * 4, (y + 1) * card.width * 4), ((y + 30) * all.width + 640) * 4);
    await keep('sheet.png', await encodePng(all));
    await begin('sheet.png');
    assert.equal((await me.drawing()).width, BALL_SIZE);
    const [left, top, scale] = await me.run(`(() => { const b = ${me.one('.ed-crop')}.getBoundingClientRect(); return [b.left, b.top, b.width / ${all.width}]; })()`), at = (x, y) => [left + x * scale, top + y * scale];
    await me.run('(() => { window.longest = 0; let last = performance.now(); const next = now => { window.longest = Math.max(window.longest, now - last); last = now; requestAnimationFrame(next); }; requestAnimationFrame(next); })()');
    const from = at(645, 35), to = at(640 + card.width - 5, 30 + card.height - 5);
    await me.mouse('mousePressed', ...from);
    for (let i = 1; i <= 20; i++) await me.mouse('mouseMoved', from[0] + (to[0] - from[0]) * i / 20, from[1] + (to[1] - from[1]) * i / 20);
    await me.mouse('mouseReleased', ...to);
    await me.until(`${me.one('.ed-view > .spr')}.width === 14`, 'the part in the frame');   // (until it's read, the whole picture's stays)
    const { width, height } = await me.drawing();
    assert.deepEqual([width, height], [14, 11]);
    t.diagnostic(`the longest time between two frames while the frame was dragged: ${Math.round(await me.run('window.longest'))} ms`);
    await me.picture('frame');
    await me.click('picture:whole');
    await me.until(`${me.one('.ed-view > .spr')}.width === ${BALL_SIZE}`, 'the whole picture');
    await me.drawing();
    // And with a finger, by two of its corners. (A finger takes hold of an edge from farther away than the mouse.)
    const finger = (type, ...spot) => me.send('Input.dispatchTouchEvent', { type, touchPoints: spot.length ? [{ x: spot[0], y: spot[1] }] : [] });
    for (const [[x0, y0], [x1, y1]] of [[at(2, all.height - 2), at(645, 25 + card.height)], [at(all.width - 2, 2), at(635 + card.width, 35)]]) {
      await finger('touchStart', x0, y0);
      for (let i = 1; i <= 10; i++) await finger('touchMove', x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10);
      await finger('touchEnd');
      await me.drawing();                                      // (on a slow computer the first corner is still being worked out)
    }
    await me.until(`${me.one('.ed-view > .spr')}.width === 14`, 'the same part with a finger');
  });

  await t.test('a picture that is dropped or pasted', async () => {
    await me.open(); await me.click('start:from:picture');
    await me.drop(files['green-frog.png'], 500, 400);
    assert.equal((await me.drawing()).width, 14);
    // (The clipboard itself belongs to whoever sits at this computer.)
    await me.run(`(async () => { const all = new DataTransfer(), c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#7b61d9'; g.beginPath(); g.arc(100, 100, 90, 0, 7); g.fill(); all.items.add(new File([await new Promise(done => c.toBlob(done))], 'image.png', { type: 'image/png' })); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: all, bubbles: true, cancelable: true })); })()`);
    await me.until(`${me.one('.ed-view > .spr')}.width === 24`, 'the one that was pasted');
  });

  await t.test('with the keyboard alone: to a copy, back with Undo and Escape, and to a picture’s drawing', async () => {
    const tabTo = async key => { for (let i = 0; i < 30; i++) { if (await me.focus() === key) return; await me.key('Tab'); } assert.fail(`the Tab key doesn’t get to ${key}`); };
    await me.open();
    await tabTo('start:from:companion'); await me.key('Enter');
    await me.until(`document.querySelectorAll('.tile-pick').length > 100`, 'the list');
    assert.equal(await me.focus(), 'ours:find');
    for (const ch of 'neko') await me.key(ch);
    await me.key('Enter');
    await me.until(`${me.on('ours:start')}`, 'its copy');
    await me.key('Enter');
    await me.until(me.one('.ed-paper'), 'the grid');
    assert.equal(await me.focus(), 'grid');
    await me.run(`${me.one('.companion-editor')}.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }))`);
    await me.until(me.one('.tile.chosen'), 'the page again');
    await me.key('Escape');
    assert.equal(await me.focus(), 'start:from:companion');
    await me.key('Tab'); await me.key('Enter');
    assert.equal(await me.focus(), 'picture:choose');
    await me.choose(files['ball.png']);
    assert.equal((await me.drawing()).width, BALL_SIZE);
    await tabTo('picture:size');
    await me.key('ArrowRight');
    await me.until(`${me.one('.ed-view > .spr')}.width === ${BALL_SIZE + 1}`, 'a larger one');
    await tabTo('picture:go'); await me.key('Enter');
    await me.until(me.one('.ed-paper'), 'the grid');
    assert.equal(await me.run('window.editor.now().source.front.art[0].length'), BALL_SIZE + 1);
    await me.run(`${me.one('.companion-editor')}.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }))`);
    assert.equal((await me.drawing()).width, BALL_SIZE + 1);
    assert.equal(await me.run(`${me.on('picture:size')}.valueAsNumber`), BALL_SIZE + 1);
  });

  assert.deepEqual(wrong(me), []);
});

// What went wrong on the page. (Without a worker the page says so, and works the drawings out itself.)
const wrong = me => me.logs.filter(({ level }) => ['error', 'warning'].includes(level));

// ---------- in every size ----------
const PLACES = [[1440, 900], [1040, 686], [1040, 640], [760, 900], [760, 641], [760, 462], [700, 520], [760, 380], [520, 760], [420, 640]];
// Runs in the page: what doesn't fit on it. (As in every other check of the editor's sizes only narrow and low pages may scroll.)
const unfit = async mayScroll => {
  const bad = [], start = document.querySelector('.ed-start'), page = document.querySelector('.companion-editor').getBoundingClientRect();
  for (const el of start.querySelectorAll('*')) {
    const { overflowX } = getComputedStyle(el);
    if (overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && !el.matches('input, .said, .ed-said, .tile-name, .ed-crop-shade')) bad.push(el.className + ' is ' + (el.scrollWidth - el.clientWidth) + ' px too wide');
  }
  for (const el of start.querySelectorAll('button, input:not(.ed-file), .ed-view, .ed-frame-part, .ed-beneath, h1')) {
    if (el.closest('.list') && el !== start.querySelector('.tile-pick')) continue;
    el.scrollIntoView({ block: 'center' });
    const b = el.getBoundingClientRect(), what = el.dataset.focus || el.className || el.tagName;
    if (!b.width) continue;
    if (b.left < page.left - .5 || b.right > page.right + .5) bad.push(what + ' is outside');
    if (el.matches('.ed-view') && (b.width < 120 || b.height < 100)) bad.push('only ' + Math.round(b.width) + ' by ' + Math.round(b.height) + ' px for a picture');
    if (el.matches('button, input') && !(el.closest('label') ?? el).contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))) bad.push(what + ' is under ' + document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.className);
  }
  // What stands in the middle: the page's question (a narrow page has it at the start), and all there is in the place for a picture.
  const middle = b => b.left + b.width / 2, words = document.createRange(), heading = start.querySelector('.ed-way-head h1'), drop = start.querySelector('.drop');
  if (heading && page.width >= 700) {
    words.selectNodeContents(heading);
    const off = middle(words.getBoundingClientRect()) - middle(heading.parentElement.getBoundingClientRect());
    if (Math.abs(off) > 1) bad.push('the question is ' + Math.round(off) + ' px beside the middle');
  }
  for (const one of drop?.children ?? []) {
    const off = middle((one.querySelector('svg') ?? one).getBoundingClientRect()) - middle(drop.getBoundingClientRect());
    if (Math.abs(off) > 1) bad.push((one.className || one.tagName) + ' is ' + Math.round(off) + ' px beside the middle');
  }
  // (As in every other size check of the editor: only narrow and low pages may scroll.)
  if (!mayScroll) for (const el of [start, document.querySelector('.ed-body')]) if (el.scrollHeight > el.clientHeight + 1) bad.push(el.className + ' scrolls ' + (el.scrollHeight - el.clientHeight) + ' px');
  const under = [...start.querySelectorAll('.ed-beneath')], does = start.querySelector('.ed-picture-work > .ed-way-does');
  if (does) for (const one of under) if (one.getBoundingClientRect().bottom > does.getBoundingClientRect().top + .5 || one.scrollHeight > one.clientHeight + 1) bad.push('what is under a picture runs into the buttons');
  for (const one of start.querySelectorAll('.ed-from, .ed-picked .btn, .ed-way-does .btn')) if (one.scrollWidth > one.clientWidth + 1) bad.push((one.dataset.focus || one.className) + ' is too narrow for its words');
  start.scrollTop = 0; document.querySelector('.ed-body').scrollTop = 0;
  return [...new Set(bad)];
};
// Every text about a third longer, as in some languages.
const longer = async () => {
  const [{ setLanguage }, { STRINGS }, { createEditor }] = await Promise.all(['/engine/i18n.js', '/ui/strings.js', '/maker/editor/editor.js'].map(url => import(url)));
  const more = text => (typeof text === 'object' ? Object.fromEntries(Object.entries(text).map(([key, one]) => [key, more(one)])) : text.replace(/(?<!\{)\p{L}{4,}(?!\})/gu, word => word + word.slice(1, 3)) + (text.length > 12 ? ' enzo' : ''));
  setLanguage('de', Object.fromEntries(Object.entries(STRINGS).map(([key, text]) => ['menu.' + key, more(text)])));
  window.editor.destroy();
  window.editor = createEditor(document.getElementById('place'), { check: () => ({}) });
};

test('in every size both pages fit, also with longer words and from right to left', { timeout: 110000 }, async t => {
  const { me, files, keep } = await start(t), bad = [];
  await me.open();
  await keep('ball.png', await encodePng(ball));
  await keep('skin.png', await encodePng(TEST_SKINS.gardener.draw()));
  for (const long of [false, true]) {
    if (long) { await me.size(1040, 782); await me.open('?dir=rtl'); await me.run(`(${longer})()`); }
    const look = async when => {
      for (const [width, height] of PLACES) {
        const name = `${width}x${height}${long ? ' long' : ''} ${when}`;
        await me.size(width, height);
        await me.run('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
        bad.push(...(await me.run(`(${unfit})(${long || width < 700 || height < 456})`)).map(one => `${name}: ${one}`));
        await me.picture(name.replaceAll(' ', '-'));
      }
      await me.size(1040, 782);
    };
    await me.until(`${me.on('start:from:companion')} && ${me.one('.ed-way-pic canvas')}`, 'the first question'); await look('question');
    await me.click('start:from:companion'); await me.until(`${me.one('.tile-pick')}`, 'the list'); await look('list');
    await me.click('ours:fox'); await me.until(`${me.on('ours:start')} && ${me.one('.ed-mine canvas')}`, 'its copy'); await look('picked');
    await me.run('window.editor.back()'); await me.click('start:from:picture'); await look('choose');
    await me.choose(files['ball.png']); await me.drawing(); await look('photo');
    await me.choose(files['skin.png']); await me.until(`${me.on('picture:asPicture')}`, 'the skin'); await look('skin');
  }
  assert.deepEqual(bad, []);
  assert.deepEqual(wrong(me), []);
});

// ---------- in the settings menu (ui/drawing.js) ----------
// The menu, with a photo and a player skin to bring.
async function inMenu(t) {
  const { me, files, keep } = await start(t, "default-src 'self' 'unsafe-inline'");
  await keep('IMG_2034.png', await encodePng(ball));           // (a name that says nothing)
  await keep('fern.png', await encodePng(TEST_SKINS.gardener.draw()));
  await keep('notes.txt', Buffer.from('These are only words.'));
  const isQuestion = `!!${me.on('start:empty')}`, isPage = `!!${me.one('.ed-way')}`, isGrid = `!!${me.one('.ed-paper')}`, isLeft = `!${me.one('.companion-maker')}`;
  return {
    me, files, isQuestion, isPage, isGrid, isLeft,
    async question() { await me.menu(); await me.click('makeentry'); await me.click('make:companion'); await me.click('made:color'); await me.until(isQuestion, 'the first question'); },
    // The page for a picture, from the tile beside the one for the question.
    async picture(size = BALL_SIZE) {
      await me.menu(); await me.click('makeentry'); await me.click('make:companion'); await me.click('made:picture'); await me.choose(files['IMG_2034.png']);
      assert.equal((await me.drawing()).width, BALL_SIZE);
      await me.run(`${me.on('picture:size')}.focus()`);
      for (let n = BALL_SIZE; n < size; n++) await me.key('ArrowRight');
      await me.until(`${me.one('.ed-view > .spr')}.width === ${size}`, `${size} squares`);
    },
    async goOn() { await me.click('picture:go'); await me.until(isGrid, 'the grid'); },
    // The new ones that aren't finished: { id, name, width }.
    fresh: () => me.run('__companion.drafts.all().filter(one => one.new).map(({ id, name, source }) => ({ id, name, width: source.front.art[0].length }))'),
    middle: selector => me.run(`(() => { const b = ${me.one(selector)}.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`),
  };
}

test('in the menu a picture’s drawing is there after every way out, and after the page is loaded again', { timeout: 110000 }, async t => {
  const { me, files, isLeft, picture, goOn, fresh, middle } = await inMenu(t);
  const ways = {
    Escape: async () => { for (let i = 0; i < 2; i++) await me.key('Escape'); },   // (the picture's page, the menu)
    Back: async () => { for (let i = 0; i < 2; i++) await me.click('back'); },
    'another file dropped': async () => me.drop(files['fern.png'], ...await middle('.ed-paper')),
    'the window closed': () => me.run('__companion.panel.finish().then(() => true)'),   // (a host waits for that, and closes it)
  };
  for (const [i, [way, go]] of Object.entries(ways).entries()) await t.test(way, async () => {
    const width = BALL_SIZE + 1 + i;
    await picture(width); await goOn();
    await go();
    if (way !== 'the window closed') await me.until(`${isLeft} && !__companion.drafts.unsent().length`, 'the editor is left');
    await me.menu();                                           // (the page is loaded again)
    const mine = (await fresh()).filter(one => one.width === width);
    assert.deepEqual(mine.map(({ name }) => name), [null], 'one draft, in the size that was chosen');
    await me.click('makeentry'); await me.click('make:yours');
    const [{ id }] = mine;
    await me.until(`(() => { const row = ${me.on(`continue:${id}`)}.closest('.tile'); row.scrollIntoView({ block: 'center' }); const c = row.querySelector('canvas'); return !!c?.width && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v); })()`, 'its picture in the list');
    assert.ok((await me.run(`${me.on(`continue:${id}`)}.closest('.tile').textContent`)).includes(STRINGS['made.myDrawing']));
  });
  await t.test('a copy nobody touched isn’t', async () => {
    const before = await fresh();
    await me.menu(); await me.click('makeentry'); await me.click('make:companion'); await me.click('make:copy'); await me.click('who:fox'); await me.until(me.one('.ed-paper'), 'the grid');
    await me.key('Escape');
    await me.until(isLeft, 'the editor is left');
    await me.menu();
    assert.deepEqual(await fresh(), before);
  });
  await t.test('used without a stroke it’s a companion, and no draft is left', async () => {
    const before = await fresh(), made = () => me.run('Object.keys(__companion.runtime.inspect.all).length');
    await picture(); await goOn();
    const had = await made();
    await me.until(`${me.on('use')} && !${me.on('use')}.hasAttribute('aria-disabled')`, '“Use it” can be pressed');
    await me.click('use'); await me.until(isLeft, 'its page');
    assert.deepEqual([await fresh(), await made()], [before, had + 1]);
  });
});

test('in the menu every way back leads one page back first, and a dropped picture is begun with', { timeout: 110000 }, async t => {
  const { me, files, isQuestion, isPage, isLeft, question, middle } = await inMenu(t);
  const nowhere = {
    'on what isn’t a control': async () => { const [x, y] = await middle('.ed-way-head h1'); await me.mouse('mousePressed', x, y); await me.mouse('mouseReleased', x, y); },
    'on nothing at all': () => me.run('document.activeElement.blur()'),
  };
  const back = { Escape: () => me.key('Escape'), 'the upper Back': () => me.click('back') };
  await question();
  for (const [where, lose] of Object.entries(nowhere)) for (const [way, go] of Object.entries(back)) await t.test(`${way}, with the focus ${where}`, async () => {
    await me.drop(files['IMG_2034.png'], ...await middle('.ed-shape')); await me.until(isPage, 'the picture’s page');
    await lose();
    assert.equal(await me.run(`!!document.activeElement.closest('.ed-start')`), false);
    await go();
    await me.until(isQuestion, 'the question');
    assert.equal(await me.focus(), 'start:empty');
  });
  await t.test('from the question the editor is left', async () => {
    await me.key('Escape'); await me.until(isLeft, 'the menu');
    assert.equal(await me.focus(), 'made:color');
  });
  await t.test('dropped on the question: a photo opens its page, a skin and words go where they went', async () => {
    await question();
    await me.drop(files['IMG_2034.png'], ...await middle('.ed-shape')); await me.until(isPage, 'the picture’s page');
    assert.equal((await me.drawing()).width, BALL_SIZE);
    await me.click('back'); await me.until(isQuestion, 'the question');
    await me.drop(files['fern.png'], ...await middle('.ed-shape')); await me.until(`${isLeft} && ${me.one('.page h1')}?.textContent === 'fern'`, 'the skin’s page');
    await question();
    await me.drop(files['notes.txt'], ...await middle('.ed-shape')); await me.until(`${isLeft} && ${me.on('made:choose')}`, '“Make your own”');
  });
});
