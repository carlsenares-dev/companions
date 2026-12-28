// The file of a picture somebody dropped (maker/picture-file.js): what its first bytes say, what is refused before anything decodes it,
// and what happens around the decoder. The decoder itself is the browser's; here a pretended one stands in for it.
//   node --test --test-timeout=60000 tools/picture-file.test.mjs
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { AT_ONCE, checkPicture, LIMITS, openPicture, PROBLEMS } from '../maker/picture-file.js';
import { checkSkinFile } from '../maker/skin/file.js';
import { chunk, encodePng } from '../maker/skin/png.js';

const text = value => [...value].map(ch => ch.charCodeAt(0));
const big = (value, n) => Array.from({ length: n }, (_, i) => Math.floor(value / 256 ** (n - 1 - i)) & 255), small = (value, n) => big(value, n).reverse();
const bytes = (...parts) => Uint8Array.from(parts.flat());

// The beginning of a file of each kind, as far as its size and a little further.
const signature = bytes(0x89, text('PNG\r\n\u001a\n'));
const header = (w, h, kind = 6, bits = 8) => chunk('IHDR', bytes(big(w, 4), big(h, 4), bits, kind, 0, 0, 0));
const png = (w, h) => Buffer.concat([signature, header(w, h), chunk('IDAT', bytes(1)), chunk('IEND')]);
const segment = (mark, data) => [0xff, mark, big(data.length + 2, 2), data].flat();
const jpeg = (w, h, { before = [segment(0xe0, text('JFIF\0....')), segment(0xdb, Array(65).fill(1))], mark = 0xc0, after = [] } = {}) => bytes(0xff, 0xd8, before.flat(), segment(mark, [8, big(h, 2), big(w, 2), 3, Array(9).fill(1)].flat()), 0xff, 0xda, 0, 2, after.flat());
// first: where its first picture lies, [left, top, width, height]. between: what stands before that.
const gif = (w, h, version = '89a', { first = [0, 0, w, h], between = [0x21, 0xf9, 4, 0, 0, 0, 0, 0] } = {}) => bytes(text(`GIF${version}`), small(w, 2), small(h, 2), 0x81, 0, 0, Array(12).fill(0x2c), between, 0x2c, first.flatMap(n => small(n, 2)), 0, 0);
const riff = (kind, data) => bytes(text('RIFF'), small(data.length + 12, 4), text('WEBP'), text(kind), small(data.length, 4), data);
const webp = {
  lossy: (w, h) => riff('VP8 ', [0x10, 0, 0, 0x9d, 0x01, 0x2a, small(w | 0x4000, 2), small(h, 2), 0, 0].flat()),      // (the two bits above the size say how it's scaled)
  lossless: (w, h) => riff('VP8L', [0x2f, small((w - 1) + (h - 1) * 0x4000 + 0x10000000, 4), 0].flat()),
  more: (w, h) => riff('VP8X', [0x10, 0, 0, 0, small(w - 1, 3), small(h - 1, 3)].flat()),
};
const refused = code => err => err.code === code && err.message === PROBLEMS[code];

test('each kind says its size', () => {
  for (const [w, h] of [[1, 1], [16, 24], [500, 333], [9999, 2001]]) for (const [kind, file] of [['png', png(w, h)], ['jpeg', jpeg(w, h)], ['gif', gif(w, h)], ['gif', gif(w, h, '87a')], ['webp', webp.lossy(w, h)], ['webp', webp.lossless(w, h)], ['webp', webp.more(w, h)]]) {
    assert.deepEqual(checkPicture(file), { kind, width: w, height: h });
  }
});
test('a PNG that was really written says it, too', async () => {
  const file = await encodePng({ width: 7, height: 5, data: new Uint8ClampedArray(140) });
  assert.deepEqual(checkPicture(file), { kind: 'png', width: 7, height: 5 });
});
test('pictures and skins check the PNG header, then the picture decoder gets the whole file', async () => {
  const head = header(64, 32, 3), colors = chunk('PLTE', bytes(1, 2, 3)), clear = chunk('tRNS', bytes(150));
  const pixels = chunk('IDAT', bytes(7)), end = chunk('IEND'), parts = [head, colors, clear, pixels, end];
  const join = (...chunks) => Buffer.concat([signature, ...chunks]);
  const bad = part => { const copy = part.slice(); copy[copy.length - 1] ^= 1; return copy; };
  const odd = join(head, bad(chunk('tEXt')), colors, clear, pixels, end, head);
  assert.deepEqual(checkPicture(odd), { kind: 'png', width: 64, height: 32 });
  assert.deepEqual(Buffer.from(checkSkinFile(odd).png), join(...parts));
  assert.equal(checkPicture(odd.subarray(0, 33), odd.length).height, 32);
  for (const wrong of [join(bad(head), colors, pixels, end), join(header(64, 32, 3, 16), colors, pixels, end), odd.subarray(0, 32)]) {
    assert.throws(() => checkSkinFile(wrong), { code: 'damaged' });
    assert.throws(() => checkPicture(wrong), refused('damaged'));
  }
  for (const input of [
    odd, ...parts.slice(1).map((part, i) => join(...parts.with(i + 1, bad(part)))),
    join(head, head, colors, pixels, end), join(head, colors, clear, clear, pixels, end),
    join(head, colors, chunk('tRNS', new Uint8Array(256)), pixels, end),
    join(header(64, 32), pixels, colors, end),
    join(head, pixels, end), join(head, clear, colors, pixels, end), join(head, colors, pixels, clear, end),
    join(head, colors, colors, pixels, end), join(head, colors, chunk('BadA'), pixels, end),
    join(head, colors, end), join(head, colors, pixels), join(...parts).subarray(0, -1), join(...parts).subarray(0, 70),
  ]) {
    if (input !== odd) assert.throws(() => checkSkinFile(input), { code: 'damaged' });
    let given;
    const { picture } = await openPicture(file(input), {
      async decode(blob) { given = Buffer.from(await blob.arrayBuffer()); return { width: 64, height: 32, close() {} }; },
      pixels: (_, width, height) => ({ width, height }),
    });
    assert.deepEqual(given, input);
    assert.deepEqual(picture, { width: 64, height: 32 });
  }
});
test('a JPEG’s size is found behind whatever comes before it', () => {
  const notes = segment(0xe1, Array(60000).fill(0xff)), before = [notes, notes, segment(0xc4, [0, 1, 2]), [0xff, 0xff, 0xff], segment(0xfe, text('a comment')).slice(1)];
  for (const mark of [0xc0, 0xc1, 0xc2, 0xc3, 0xcf]) assert.deepEqual(checkPicture(jpeg(640, 480, { before, mark })), { kind: 'jpeg', width: 640, height: 480 });
  assert.equal(checkPicture(jpeg(640, 480, { before: Array(20).fill(notes) })).width, 640, 'behind more than 1 MB of them');
  // Not after its pixels or its end, and not with a length that leads nowhere.
  for (const wrong of [[[0xff, 0xda, 0, 2]], [[0xff, 0xd9]], [[0xff, 0xe0, 0, 0]], [segment(0xe0, [1, 2]), [0x12, 0x34]]]) assert.throws(() => checkPicture(jpeg(640, 480, { before: wrong })), refused('damaged'));
});
test('a file that says one size and holds another one is damaged, before anything decodes it', () => {
  // A decoder goes past each of these; read as something with a length, they lead over the larger frame to a small one.
  const frame = (w, h, mark = 0xc0) => segment(mark, [8, big(h, 2), big(w, 2), 3, Array(9).fill(1)].flat()), large = frame(5000, 5000);
  for (const odd of [0x00, 0x01, 0x02, 0xd0, 0xd8, 0xdc, 0xf0]) {
    assert.throws(() => checkPicture(jpeg(20, 20, { before: [[0xff, odd], big(large.length + 2, 2), large] })), refused('damaged'), `ff ${odd.toString(16)}`);
  }
  // Two of them, whichever comes first: one decoder takes the first, another one the last.
  for (const [w, first] of [[5000, frame(20, 20)], [20, large], [5000, frame(20, 20, 0xc2)]]) {
    assert.throws(() => checkPicture(jpeg(w, w, { before: [first, segment(0xdb, Array(65).fill(1))] })), refused('damaged'), `${w}`);
  }
  // Nor behind its pixels, or behind some that come before the first ones; and no part there that gives it another height.
  const pixels = [1, 2, 0xff, 0x00, 3, 0xff, 0xd3, 4], more = [segment(0xc4, [0, 1, 2]), segment(0xda, [1, 2]), pixels];
  for (const after of [[pixels, large], [pixels, ...more, large], [pixels, [0xff], large], [pixels, segment(0xdc, big(5000, 2))]]) assert.throws(() => checkPicture(jpeg(20, 20, { after })), refused('damaged'), after.flat().slice(-12).join());
  // What is no other size: more pixels, damage and a cut in them, and another file behind the end.
  for (const after of [[pixels, ...more, [0xff, 0xd9]], [pixels, ...more], [pixels, [0xff, 0x05, 9], ...more], [pixels, [0xff]], [pixels, [0xff, 0xc4, 0]], [pixels, [0xff, 0xc4, 0, 90, 1]], [pixels, [0xff, 0xd9], large], []]) {
    assert.deepEqual(checkPicture(jpeg(20, 30, { after })), { kind: 'jpeg', width: 20, height: 30 }, after.flat().slice(-12).join());
  }
  // Its end before any pixels: one decoder reads on behind it.
  const frameOnly = bytes(0xff, 0xd8, frame(20, 20), 0xff, 0xd9), whole = jpeg(5000, 5000, { after: [pixels, [0xff, 0xd9]] });
  for (const behind of [[], [0, 2], [...whole], [0, 2, ...whole.subarray(2)]]) assert.throws(() => checkPicture(bytes([...frameOnly], behind)), refused('damaged'), `${behind.length} behind its end`);
  for (const first of [[0, 0, 12000, 12000], [1, 0, 20, 20], [0, 1, 20, 20]]) assert.throws(() => checkPicture(gif(20, 20, '89a', { first })), refused('damaged'), String(first));
});
test('a GIF’s first picture is found behind whatever comes before it, and can be smaller', () => {
  const note = [0x21, 0xfe, 3, 0x2c, 0x21, 0x2c, 200, Array(200).fill(0x2c), 0].flat();
  for (const between of [[], note, [...note, ...note]]) assert.deepEqual(checkPicture(gif(20, 30, '89a', { first: [5, 6, 15, 24], between })), { kind: 'gif', width: 20, height: 30 });
  assert.throws(() => checkPicture(gif(20, 30, '89a', { between: [0x3b] })), refused('damaged'), 'its end, without one');
});
test('what isn’t one of them is refused, whatever it’s called', () => {
  for (const file of ['', 'P', '<svg xmlns="http://www.w3.org/2000/svg"/>', 'BM......', 'RIFF....WAVEfmt ', '%PDF-1.7', '{"plan":"free"}']) assert.throws(() => checkPicture(bytes(text(file))), refused('not-picture'), file);
});
test('a file cut off anywhere before its size is damaged, and never anything else', () => {
  for (const file of [png(20, 30), jpeg(20, 30), gif(20, 30), webp.lossy(20, 30), webp.lossless(20, 30), webp.more(20, 30)]) for (let n = 0; n < file.length; n++) {
    try { const { width, height } = checkPicture(file.subarray(0, n)); assert.deepEqual([width, height], [20, 30]); } catch (err) { assert.ok(['damaged', 'not-picture'].includes(err.code), `${n}: ${err}`); }
  }
});
test('any other bytes behind the first ones give a size or are refused', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) & 255);
  for (const file of [png(20, 30), jpeg(20, 30), gif(20, 30), webp.lossy(20, 30), webp.lossless(20, 30), webp.more(20, 30)]) for (let i = 0; i < 500; i++) {
    const wrong = Uint8Array.from(file);
    for (let k = 0; k < 4; k++) wrong[random() % wrong.length] = random();
    try { const { width, height } = checkPicture(wrong); assert.ok(width > 0 && height > 0 && width <= LIMITS.side && height <= LIMITS.side && width * height <= LIMITS.pixels); } catch (err) { assert.equal(err.name, 'PictureFileError'); }
  }
});
test('too many bytes, pixels or none at all are refused before anything is decoded', () => {
  assert.throws(() => checkPicture(png(10, 10), LIMITS.bytes + 1), refused('too-big'));
  assert.deepEqual(checkPicture(png(6000, 4000), LIMITS.bytes), { kind: 'png', width: 6000, height: 4000 });
  for (const [w, h] of [[6001, 4000], [10001, 10], [10, 10001], [0xffffffff, 0xffffffff]]) assert.throws(() => checkPicture(png(w, h)), refused('too-large'), `${w} x ${h}`);
  for (const file of [png(0, 5), png(5, 0), jpeg(5, 0), gif(0, 5), webp.lossy(0, 5)]) assert.throws(() => checkPicture(file), refused('damaged'));
});

// ---------- around the decoder ----------
// A browser that gives a bitmap of that size when it's told to; `log` says what was done.
function pretended(width, height) {
  const log = [], waiting = [];
  return { log, done: () => waiting.shift()(), browser: {
    decode: blob => { log.push(`decode ${blob.type}`); return new Promise(yes => { waiting.push(() => yes({ width, height, close: () => log.push('close') })); }); },
    pixels: (bitmap, w, h) => { log.push(`pixels ${w} x ${h}`); return { width: w, height: h, data: new Uint8ClampedArray(4) }; },
  } };
}
const soon = () => new Promise(yes => { setImmediate(yes); });
const until = async look => { for (let i = 0; i < 200 && !look(); i++) await soon(); assert.ok(look()); };
const file = data => new Blob([data], { type: 'text/html' });

test('a picture is decoded as what it is, read and let go', async () => {
  const { log, done, browser } = pretended(300, 200), result = openPicture(file(png(300, 200)), browser);
  await until(() => log.length === 1);
  done();
  assert.deepEqual((await result).picture.width, 300);
  assert.deepEqual(log, ['decode image/png', 'pixels 300 x 200', 'close']);
});
test('a decoder gets a JPEG up to its end, and nothing of what is behind it', async () => {
  const its = jpeg(300, 200, { after: [[1, 2, 0xff, 0x00, 3, 0xff, 0xd9]] }), cut = jpeg(300, 200, { after: [[1, 2, 3]] });
  for (const [given, gets] of [[its, its.length], [bytes([...its], 0xff), its.length], [bytes([...its], [...jpeg(5000, 5000)]), its.length], [cut, cut.length], [bytes([...cut], 0xff), cut.length + 1]]) {
    let got = null;
    const { picture } = await openPicture(file(given), { decode: async blob => { got = blob.size; return { width: 300, height: 200, close() {} }; }, pixels: (_, width, height) => ({ width, height }) });
    assert.deepEqual([picture.width, got], [300, gets]);
  }
});
test('one that lies on its side is fine, one with another size than it said is not', async () => {
  for (const [w, h, fine] of [[200, 300, true], [300, 201, false], [6000, 6000, false]]) {
    const { log, done, browser } = pretended(w, h), result = openPicture(file(jpeg(300, 200)), browser);
    await until(() => log.length === 1);
    done();
    const { picture, refused: no } = await result;
    assert.equal(fine ? picture.width : no.code, fine ? w : 'damaged');
    assert.equal(log.at(-1), 'close');
  }
});
test('a large one is made smaller, one up to 2,048 pixels keeps its own', async () => {
  for (const [w, h, to] of [[AT_ONCE, 1000, `${AT_ONCE} x 1000`], [6000, 3000, `${AT_ONCE} x 1024`], [10, 10000, `2 x ${AT_ONCE}`], [1, 10000, `1 x ${AT_ONCE}`]]) {
    const { log, done, browser } = pretended(w, h), result = openPicture(file(png(w, h)), browser);
    await until(() => log.length === 1);
    done();
    await result;
    assert.equal(log[1], `pixels ${to}`);
  }
});
test('the next one waits until the one before is done, also when that failed', async () => {
  const one = pretended(20, 20), two = pretended(30, 30), first = openPicture(file(png(20, 20)), one.browser), wrong = openPicture(file(bytes(1, 2, 3)), one.browser), second = openPicture(file(gif(30, 30)), two.browser);
  await until(() => one.log.length === 1);
  for (let i = 0; i < 20; i++) await soon();
  assert.deepEqual(two.log, []);
  one.done();
  assert.equal((await first).picture.width, 20);
  assert.equal((await wrong).refused.code, 'not-picture');
  await until(() => two.log.length === 1);
  two.done();
  assert.equal((await second).picture.width, 30);
});
test('whatever goes wrong while it’s opened is an answer, never an error', async () => {
  const no = () => { throw new Error('No'); }, pixels = pretended(20, 20).browser.pixels, bitmap = { width: 20, height: 20, close() {} };
  for (const browser of [{ decode: no, pixels }, { decode: () => Promise.reject(new Error('No')), pixels }, { decode: async () => bitmap, pixels: no }]) assert.equal((await openPicture(file(png(20, 20)), browser)).refused.code, 'damaged');
  for (const wrong of [null, undefined, {}]) assert.equal((await openPicture(wrong)).refused.code, 'damaged');
  assert.equal((await openPicture({ size: LIMITS.bytes + 1, slice: no })).refused.code, 'too-big');
});
test('one that takes longer than ten seconds is given up, and closed when it comes after all', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { log, done, browser } = pretended(20, 20), result = openPicture(file(png(20, 20)), browser);
    await until(() => log.length === 1);
    mock.timers.tick(LIMITS.wait - 1);
    for (let i = 0; i < 5; i++) await soon();
    mock.timers.tick(1);
    assert.deepEqual((await result).refused, { code: 'slow', text: PROBLEMS.slow });
    done();
    await until(() => log.length === 2);
    assert.deepEqual(log, ['decode image/png', 'close']);
    const next = pretended(9, 9), after = openPicture(file(png(9, 9)), next.browser);
    await until(() => next.log.length === 1);
    next.done();
    assert.equal((await after).picture.width, 9);
  } finally { mock.timers.reset(); }
});
test('a late decoder gives up its place when it answers or fails', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const input = file(png(20, 20)), { log, browser, done } = pretended(20, 20);
  for (const fails of [false, true, false]) {
    let reject;
    const first = openPicture(input, fails ? { decode: () => new Promise((_, no) => { reject = no; }) } : browser);
    await until(() => fails ? !!reject : log.length === 1);
    const others = [openPicture(input, browser), openPicture(input, browser)];
    t.mock.timers.tick(LIMITS.wait);
    assert.equal((await first).refused.code, 'slow');
    await soon();
    assert.deepEqual(log, fails ? [] : ['decode image/png']);
    for (const other of others) assert.equal((await other).refused.code, 'slow');
    if (fails) reject(new Error()); else done();
    await soon();
    assert.deepEqual(log.splice(0), fails ? [] : ['decode image/png', 'close']);
  }
  const last = openPicture(input, browser);
  await until(() => log.length === 1);
  done();
  assert.equal((await last).picture.width, 20);
});
test('after a minute a new decoder can start and the old one cannot free its place', async t => {
  const { timers } = t.mock;
  timers.enable({ apis: ['setTimeout'] });
  const input = file(png(20, 20)), old = pretended(20, 20), next = pretended(20, 20);
  const first = openPicture(input, old.browser);
  await until(() => old.log.length === 1);
  timers.tick(LIMITS.wait);
  assert.equal((await first).refused.code, 'slow');
  timers.tick(60000 - LIMITS.wait - 1);
  assert.equal((await openPicture(input, next.browser)).refused.code, 'slow');
  assert.deepEqual(next.log, []);
  timers.tick(1);
  const second = openPicture(input, next.browser);
  await until(() => next.log.length === 1);
  old.done();
  await soon();
  assert.deepEqual(old.log, ['decode image/png', 'close']);
  timers.tick(LIMITS.wait);
  assert.equal((await second).refused.code, 'slow');
  const third = openPicture(input, next.browser);
  await soon();
  assert.deepEqual(next.log, ['decode image/png']);
  assert.equal((await third).refused.code, 'slow');
  next.done();
  await until(() => next.log.length === 2);
  assert.deepEqual(next.log, ['decode image/png', 'close']);
});
test('a file that can’t be read to its end is given up as well, and the next one opens', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    let asked = 0;
    const stuck = { size: 100, arrayBuffer: () => { asked++; return new Promise(() => {}); } };
    const { log, done, browser } = pretended(9, 9), first = openPicture(stuck, browser), after = openPicture(file(png(9, 9)), browser);
    await until(() => asked === 1);
    mock.timers.tick(LIMITS.wait);
    assert.deepEqual((await first).refused, { code: 'slow', text: PROBLEMS.slow });
    await until(() => log.length === 1);
    done();
    assert.equal((await after).picture.width, 9);
  } finally { mock.timers.reset(); }
});
