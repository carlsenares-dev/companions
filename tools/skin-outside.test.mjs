import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import { describe, test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createDeflate, deflateSync } from 'node:zlib';
import { checkPlayer } from '../engine/made-file.js';
import { applyPlan } from '../engine/plans.js';
import { openSkin, skinBytes } from '../maker/skin/index.js';
import { TEST_SKINS } from './skin/test-skins.mjs';

// PNG fixtures are written here, including the checksums and scanlines. The
// importer's encoder is used only through the public operation that keeps a skin.
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const crcTable = Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  return crc;
});
const end = chunk('IEND');
const MiB = 1024 * 1024;
const sizes = [64, 128, 256, 512];
const eyes = { c: 1, r: 4, w: 2, h: 1 };
const plain = { eyes: 'none', arms: 'wide' };
const successes = [];

function chunk(type, data = Buffer.alloc(0)) {
  const bytes = Buffer.alloc(12 + data.length);
  bytes.writeUInt32BE(data.length);
  bytes.write(type, 4, 'ascii');
  data.copy(bytes, 8);
  let crc = 0xffffffff;
  for (const byte of bytes.subarray(4, -4)) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  bytes.writeUInt32BE((crc ^ 0xffffffff) >>> 0, bytes.length - 4);
  return bytes;
}

function header(width, height, { type = 6, depth = 8, interlace = false } = {}) {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width);
  data.writeUInt32BE(height, 4);
  data[8] = depth;
  data[9] = type;
  data[12] = Number(interlace);
  return chunk('IHDR', data);
}

function file(...chunks) {
  return Buffer.concat([signature, ...chunks]);
}

const adam7 = [
  [0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4],
  [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2],
];
const sampleChannels = {
  0: [0], 2: [0, 1, 2], 3: [0], 4: [0, 3], 6: [0, 1, 2, 3],
};

function paeth(left, above, diagonal) {
  const estimate = left + above - diagonal;
  const distances = [left, above, diagonal].map(value => Math.abs(estimate - value));
  return [left, above, diagonal][distances.indexOf(Math.min(...distances))];
}

const predictors = [() => 0, left => left, (_, above) => above,
  (left, above) => (left + above) >>> 1, paeth];

function scanlines({ width, height, data }, { type = 6, depth = 8, interlace = false, filter = 0 } = {}) {
  const max = 2 ** depth - 1;
  const channels = sampleChannels[type];
  const stride = Math.ceil(channels.length * depth / 8);
  const rows = [];
  for (const [x0, y0, dx, dy] of interlace ? adam7 : [[0, 0, 1, 1]]) {
    const columns = Math.ceil((width - x0) / dx);
    const rowBytes = Math.ceil(columns * channels.length * depth / 8);
    let previous = Buffer.alloc(rowBytes);
    for (let y = y0; y < height; y += dy) {
      const row = Buffer.alloc(rowBytes);
      let bit = 0;
      for (let x = x0; x < width; x += dx) {
        const offset = (y * width + x) * 4;
        for (const channel of channels) {
          const value = Math.round(data[offset + channel] * max / 255);
          const byte = bit >>> 3;
          if (depth === 16) row.writeUInt16BE(value, byte);
          else row[byte] |= value << (8 - depth - (bit & 7));
          bit += depth;
        }
      }
      const encoded = Buffer.alloc(rowBytes + 1);
      const kind = typeof filter === 'function' ? filter(y) : filter;
      encoded[0] = kind;
      for (let i = 0; i < rowBytes; i++) {
        const left = i >= stride ? row[i - stride] : 0;
        const diagonal = i >= stride ? previous[i - stride] : 0;
        encoded[i + 1] = row[i] - predictors[kind](left, previous[i], diagonal);
      }
      rows.push(encoded);
      previous = row;
    }
  }
  return Buffer.concat(rows);
}

function pictureChunks(picture, format = {}) {
  const { type = 6, depth = 8, transparent = false } = format;
  const { width, height } = picture;
  const chunks = [header(width, height, format)];
  if (type === 3) {
    // Black and white use the first and last index at each depth.
    const palette = Buffer.alloc(3 * 2 ** depth, 117);
    palette.fill(0, 0, 3);
    palette.fill(255, palette.length - 3);
    chunks.push(chunk('PLTE', palette));
  }
  if (transparent) {
    // Only black is transparent. Unlisted palette entries are opaque.
    const key = Buffer.alloc({ 0: 2, 2: 6, 3: 1 }[type]);
    chunks.push(chunk('tRNS', key));
  }
  chunks.push(chunk('IDAT', deflateSync(scanlines(picture, format))), end);
  return chunks;
}

function png(picture, format) {
  return file(...pictureChunks(picture, format));
}

function picture(width, height, pixel) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(pixel(x, y), (y * width + x) * 4);
  }
  return { width, height, data };
}

function scale(original, width) {
  const factor = width / original.width;
  const height = original.height * factor;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sourceRow = Math.floor(y / factor) * original.width;
    for (let x = 0; x < width; x++) {
      const offset = 4 * (sourceRow + Math.floor(x / factor));
      data.set(original.data.subarray(offset, offset + 4), 4 * (y * width + x));
    }
  }
  return { width, height, data };
}

// Unfolded boxes from the skin layout. The first entry in each pair is the
// base layer's corner, the second is the overlay's corner.
function paintedSkin({ old = false, slim = false, base, overlay }) {
  const height = old ? 32 : 64;
  const data = new Uint8Array(64 * height * 4);
  const arm = slim ? 3 : 4;
  const boxes = [
    [[0, 0], [32, 0], 8, 8, 8],
    [[16, 16], [16, 32], 8, 12, 4],
    [[40, 16], [40, 32], arm, 12, 4],
    [[0, 16], [0, 32], 4, 12, 4],
    [[32, 48], [48, 48], arm, 12, 4],
    [[16, 48], [0, 48], 4, 12, 4],
  ];
  for (const [part, [first, second, w, h, d]] of boxes.entries()) {
    const panels = [
      [0, d, d, h], [d, d, w, h], [d + w, d, d, h],
      [2 * d + w, d, w, h], [d, 0, w, d], [d + w, 0, w, d],
    ];
    for (const [layer, [u, v]] of [first, second].entries()) {
      const paint = layer ? overlay : base;
      if (!paint || v >= height) continue;
      for (const [face, [x, y, cols, rows]] of panels.entries()) {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            data.set(paint(part, face, c, r), ((v + y + r) * 64 + u + x + c) * 4);
          }
        }
      }
    }
  }
  return { width: 64, height, data };
}

const black = [0, 0, 0, 0];
const white = [255, 255, 255, 255];
const stencil = paintedSkin({
  base: () => white,
  overlay: (part, face, c, r) => ((part + face + c * 3 + r) % 7 === 0 ? white : black),
});
const opaqueStencil = {
  ...stencil,
  data: stencil.data.map((value, i) => (i % 4 === 3 ? 255 : value)),
};

function random(seed) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed >>> 0;
  };
}

function color(value, alpha = 255) {
  return [(value >>> 16) & 255, (value >>> 8) & 255, value & 255, alpha];
}

function outcome(result) {
  if (result.refused) return 'refused ' + result.refused.code;
  if (result.unsure) return 'asked for confirmation';
  return result.design ? 'opened as a skin' : 'returned no outcome';
}

async function open(bytes, options, label) {
  const result = await openSkin(bytes, options);
  if (result.design) successes.push({ design: result.design, label });
  return result;
}

async function opens(bytes, options, label) {
  const result = await open(bytes, options, label);
  assert.ok(result.design && result.source && result.notes && !result.refused && !result.unsure,
    `${label}: ${outcome(result)}`);
  return result;
}

function refused(result, code, label) {
  assert.ok(result.refused && !result.design && !result.unsure, `${label}: ${outcome(result)}`);
  assert.equal(result.refused.code, code, label);
  assert.equal(typeof result.refused.text, 'string', label);
  assert.ok(result.refused.text.trim(), label);
}

function sameDesign(actual, expected, label) {
  assert.ok(isDeepStrictEqual(actual, expected), `${label}: the designs differ`);
}

async function reopen(result, label) {
  const { source } = result;
  assert.equal(source.plan, 'player', label);
  assert.equal(source.by, 1, label);
  assert.equal(typeof source.skin, 'string', label);
  assert.ok(source.skin.length > 0, label);
  const saved = JSON.parse(JSON.stringify(source));
  const bytes = skinBytes(saved);
  // Only the dimensions of the kept PNG are prescribed here.
  const view = Buffer.from(bytes);
  assert.ok(view.subarray(0, 8).equals(signature), label);
  assert.equal(view.readUInt32BE(16), 64, label);
  assert.equal(view.readUInt32BE(20), result.notes.old ? 32 : 64, label);
  const reopened = await opens(bytes, { eyes: saved.eyes, arms: saved.arms, confirmed: true }, label);
  sameDesign(reopened.design, result.design, label);
}

function brokenChecksum(bytes) {
  const copy = Buffer.from(bytes);
  copy[copy.length - 1] ^= 1;
  return copy;
}

// A fresh thread gives each broken file a deadline even if opening it blocks.
async function isolatedOpen(bytes) {
  const worker = new Worker(new URL(import.meta.url), { workerData: bytes });
  let timer;
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Opening the file took more than 5 seconds')), 5000);
    });
    const [report] = await Promise.race([once(worker, 'message'), deadline]);
    return report;
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
}

async function refusesBroken(bytes, label, code = 'damaged') {
  const { result } = await isolatedOpen(bytes);
  refused(result, code, label);
}

// Reuse a single block so writing the compressed fixture never needs the full
// expanded picture in memory.
async function oversizedScanlines() {
  const block = Buffer.alloc(MiB);
  const blocks = Array.from({ length: 200 }, () => block);
  const parts = [];
  for await (const part of Readable.from(blocks).pipe(createDeflate())) parts.push(part);
  return Buffer.concat(parts);
}

const rowFields = new Set(['art', 'artR', 'sideArt', 'behind', 'arm', 'leg']);
const drawingMarks = new Set(['.', ' ', '^', '_', '~', '+']);

function checkDrawing(rows, path, palette) {
  const width = [...rows[0]].length;
  for (const [index, row] of rows.entries()) {
    assert.equal([...row].length, width, `${path}, row ${index + 1}`);
    for (const letter of row) {
      assert.ok(drawingMarks.has(letter) || Object.hasOwn(palette, letter),
        `${path}, row ${index + 1}: no color for ${JSON.stringify(letter)}`);
    }
  }
}

function checkDrawings(value, path, palette, key) {
  if (!value || typeof value !== 'object' || key === 'palette') return;
  if (rowFields.has(key) && Array.isArray(value) && value.length && value.every(row => typeof row === 'string')) {
    checkDrawing(value, path, palette);
    return;
  }
  for (const [child, contents] of Object.entries(value)) {
    checkDrawings(contents, `${path}.${child}`, palette, Array.isArray(value) ? key : child);
  }
}

function fileTests() {
  describe('Opening pictures', () => {
    for (const [layout, draw] of [['square', TEST_SKINS.knight.draw], ['half-height', TEST_SKINS.keeper.draw]]) {
      const original = draw();
      for (const width of sizes) {
        const height = width * original.height / 64;
        test(`A ${width} by ${height} ${layout} skin keeps the same drawing`, async () => {
          const label = `${width} by ${height}`;
          const opened = await opens(png(scale(original, width)), plain, label);
          assert.equal(opened.notes.old, layout === 'half-height', label);
          if (width > 64) {
            const reference = await opens(png(original), plain, `${layout}, 64 wide`);
            sameDesign(opened.design, reference.design, label);
          }
        });
        for (const dx of [-1, 0, 1]) {
          for (const dy of [-1, 0, 1]) {
            if (!dx && !dy) continue;
            const w = width + dx;
            const h = height + dy;
            test(`A ${w} by ${h} picture is refused instead of being stretched`, async () => {
              const rgbaRows = Buffer.alloc(h * (1 + w * 4));
              const bytes = file(header(w, h), chunk('IDAT', deflateSync(rgbaRows)), end);
              refused(await openSkin(bytes), 'size', `${w} by ${h}`);
            });
          }
        }
      }
    }

    test('A skin at the file limit still opens', async () => {
      const [ihdr, idat] = pictureChunks(stencil);
      const padding = Buffer.alloc(MiB - file(ihdr, idat, end).length - 12);
      const bytes = file(ihdr, chunk('vpAg', padding), idat, end);
      assert.equal(bytes.length, MiB);
      const reference = await opens(png(stencil), plain, 'unpadded skin');
      sameDesign((await opens(bytes, plain, '1 MiB')).design, reference.design, '1 MiB');
    });

    test('A skin one byte over the file limit is refused', async () => {
      const [ihdr, idat] = pictureChunks(stencil);
      const padding = Buffer.alloc(MiB + 1 - file(ihdr, idat, end).length - 12);
      const bytes = file(ihdr, chunk('vpAg', padding), idat, end);
      assert.equal(bytes.length, MiB + 1);
      refused(await openSkin(bytes), 'too-big', '1 MiB plus one byte');
    });

    const formats = [
      ['gray', 0, [1, 2, 4, 8, 16]],
      ['gray with a transparent color', 0, [1, 2, 4, 8, 16], true],
      ['RGB', 2, [8, 16]],
      ['RGB with a transparent color', 2, [8, 16], true],
      ['palette', 3, [1, 2, 4, 8]],
      ['palette with transparency', 3, [1, 2, 4, 8], true],
      ['gray with opacity', 4, [8, 16]],
      ['RGBA', 6, [8, 16]],
    ];
    let reference;
    for (const [name, type, depths, transparent] of formats) {
      for (const depth of depths) {
        for (const interlace of [false, true]) {
          const label = `${depth}-bit ${name}${interlace ? ', interlaced' : ''}`;
          test(`Saving in ${label} keeps the same drawing`, async () => {
            reference ??= await opens(png(stencil), plain, '8-bit RGBA reference');
            const hasOpacity = transparent || type === 4 || type === 6;
            const art = hasOpacity ? stencil : opaqueStencil;
            const bytes = png(art, { type, depth, transparent, interlace });
            sameDesign((await opens(bytes, plain, label)).design, reference.design, label);
          });
        }
      }
    }

    const portrait = TEST_SKINS.courier.draw();
    let portraitReference;
    for (const [filter, name] of ['as drawn', 'from the left', 'from above', 'from the average', 'from three neighbors'].entries()) {
      test(`Saving rows ${name} keeps the colors and the see-through details`, async () => {
        portraitReference ??= await opens(png(portrait), { eyes }, 'goggles, unfiltered');
        const result = await opens(png(portrait, { filter }), { eyes }, `goggles, row filter ${filter}`);
        sameDesign(result.design, portraitReference.design, `row filter ${filter}`);
      });
    }

    test('Saving a picture in several pieces keeps the whole drawing', async () => {
      const [ihdr, idat] = pictureChunks(portrait);
      const packed = idat.subarray(8, -4);
      const split = Math.floor(packed.length / 2);
      const bytes = file(ihdr, chunk('IDAT', packed.subarray(0, split)), chunk('IDAT', packed.subarray(split)), end);
      const result = await opens(bytes, plain, 'two consecutive pieces');
      sameDesign(result.design, (await opens(png(portrait), plain, 'one piece')).design, 'split picture');
    });

    test('A picture inside a larger buffer keeps its colors', async () => {
      const bytes = png(portrait);
      const storage = Uint8Array.from(Buffer.concat([Buffer.alloc(13, 7), bytes, Buffer.alloc(19, 9)]));
      const view = storage.subarray(13, 13 + bytes.length);
      const opened = await opens(view, plain, 'picture at offset 13');
      sameDesign(opened.design, (await opens(bytes, plain, 'standalone picture')).design, 'picture view');
    });
  });
}

function brokenFileTests() {
  describe('Refusing broken files', () => {
    const [ihdr, plte, trns, idat] = pictureChunks(stencil, { type: 3, depth: 2, transparent: true });
    const good = file(ihdr, plte, trns, idat, end);
    const packed = idat.subarray(8, -4);
    const split = Math.floor(packed.length / 2);
    const firstData = chunk('IDAT', packed.subarray(0, split));
    const lastData = chunk('IDAT', packed.subarray(split));
    const extra = chunk('vpAg', Buffer.from('spare note'));
    const splitFile = [ihdr, plte, trns, firstData, lastData, end];
    let boundary = signature.length;
    for (const [i, name] of ['picture size', 'palette', 'transparency', 'first picture piece', 'last picture piece', 'end mark'].entries()) {
      const prefix = file(...splitFile);
      const part = splitFile[i];
      const start = boundary;
      boundary += part.length;
      test(`A file cut off before the ${name} is refused`, async () => {
        await refusesBroken(prefix.subarray(0, start), `cut at byte ${start}, before ${name}`);
      });
      const middle = start + 8 + Math.floor((part.length - 12) / 2);
      test(`A file cut off inside the ${name} is refused`, async () => {
        await refusesBroken(prefix.subarray(0, middle), `cut at byte ${middle}, inside ${name}`);
      });
    }

    for (const [i, name] of ['picture size', 'palette', 'transparency', 'picture data', 'end mark'].entries()) {
      test(`A wrong checksum on the ${name} is caught`, async () => {
        const parts = [ihdr, plte, trns, idat, end];
        parts[i] = brokenChecksum(parts[i]);
        await refusesBroken(file(...parts), `wrong checksum on ${name}`);
      });
    }

    const wholeScanlines = scanlines(stencil);
    const rgbaHeader = header(64, 64);
    const hugeLength = Buffer.from(idat);
    hugeLength.writeUInt32BE(0xffffffff);
    const cases = [
      ['An empty file is refused', Buffer.alloc(0), 'not-png'],
      ['A file with only part of its signature is refused', signature.subarray(0, 7), 'not-png'],
      ['A different kind of picture is refused', Buffer.from('GIF89a'), 'not-png'],
      ['An impossibly long piece does not hold up opening', file(ihdr, plte, trns, hugeLength, end)],
      ['A picture size repeated twice is refused', file(ihdr, ihdr, plte, trns, idat, end)],
      ['A palette repeated twice is refused', file(ihdr, plte, plte, trns, idat, end)],
      ['Transparency repeated twice is refused', file(ihdr, plte, trns, trns, idat, end)],
      ['A palette before the picture size is refused', file(plte, ihdr, trns, idat, end)],
      ['A palette after the picture is refused', file(ihdr, idat, plte, end)],
      ['Transparency before the palette is refused', file(ihdr, trns, plte, idat, end)],
      ['Transparency after the picture is refused', file(ihdr, plte, idat, trns, end)],
      ['A file without a picture size is refused', file(plte, trns, idat, end)],
      ['An indexed picture without a palette is refused', file(ihdr, idat, end)],
      ['A file without picture data is refused', file(ihdr, plte, trns, end)],
      ['A file without an end mark is refused', file(ihdr, plte, trns, idat)],
      ['An unknown required piece is refused', file(ihdr, chunk('VpAg'), plte, trns, idat, end)],
      ['A packed picture cut short is refused', file(ihdr, plte, trns, chunk('IDAT', packed.subarray(0, split)), end)],
      ['A picture with too few pixels is refused', file(rgbaHeader, chunk('IDAT', deflateSync(wholeScanlines.subarray(0, -1))), end)],
    ];
    for (const [name, bytes, code] of cases) {
      test(name, async () => refusesBroken(bytes, name, code));
    }

    // Real programs write slightly odd files. Where the whole picture is there, they open like any other.
    const odd = [
      ['An end mark repeated twice does not matter', file(ihdr, plte, trns, idat, end, end)],
      ['A note between the picture pieces does not matter', file(ihdr, plte, trns, firstData, extra, lastData, end)],
      ['An end mark with extra contents does not matter', file(ihdr, plte, trns, idat, chunk('IEND', Buffer.from([1])))],
      ['Extra bytes after the end mark do not matter', Buffer.concat([good, Buffer.from([1, 2, 3])])],
      ['A wrong checksum behind the last pixel does not matter', file(ihdr, plte, trns, chunk('IDAT', brokenChecksum(packed)), end)],
      ['A wrong checksum on a note that is left out does not matter', file(ihdr, plte, trns, brokenChecksum(extra), idat, end)],
    ];
    for (const [name, bytes] of odd) {
      test(name, async () => sameDesign((await opens(bytes, plain, name)).design, (await opens(good, plain, 'the file without the oddity')).design, name));
    }

    test('A color missing from the palette still gets an answer', async () => {
      const indexedHeader = header(64, 64, { type: 3 });
      const palette = chunk('PLTE', Buffer.from([0, 0, 0, 255, 255, 255]));
      const indexedRows = scanlines(stencil, { type: 3 }).map(value => value === 255 ? 1 : value);
      const indexedFile = () => file(indexedHeader, palette, trns, chunk('IDAT', deflateSync(indexedRows)), end);
      await opens(indexedFile(), plain, 'palette with both colors present');
      indexedRows[8 * 65 + 1 + 8] = 2;
      const { result } = await isolatedOpen(indexedFile());
      assert.ok(['design', 'unsure', 'refused'].filter(key => result[key]).length === 1, `palette index 2 with only two entries: ${outcome(result)}`);
    });

    test('A broken picture inside a larger buffer is still refused', async () => {
      const outside = Uint8Array.from(good);
      // The selected view starts at the PNG signature and ends inside IDAT.
      const storage = Uint8Array.from(Buffer.concat([Buffer.alloc(13), outside, Buffer.alloc(19)]));
      const view = storage.subarray(13, 13 + good.length - end.length - 5);
      await refusesBroken(view, 'picture cut short at offset 13');
    });

    test('A tiny file claiming a small picture cannot take 200 megabytes to open', async () => {
      const packed = await oversizedScanlines();
      const bytes = file(rgbaHeader, chunk('IDAT', packed), end);
      assert.ok(bytes.length < MiB / 4, 'the packed fixture must stay small');
      const { result, peakGrowth, elapsed } = await isolatedOpen(bytes);
      assert.ok(peakGrowth < 96 * MiB, `peak resident memory grew by ${Math.round(peakGrowth / MiB)} MiB`);
      assert.ok(elapsed < 3000, `opening took ${Math.round(elapsed)} ms`);
      // The first pixels are all there, so the rest doesn't count: an empty picture, which is no skin.
      refused(result, 'not-skin', '64 by 64 header, 200 MiB of expanded pixels');
    });
  });
}

function choiceTests() {
  describe('Choosing arms and eyes', () => {
    for (const [layout, draw, auto] of [
      ['square skin with wide arms', TEST_SKINS.knight.draw, 'wide'],
      ['square skin with slim arms', TEST_SKINS.gardener.draw, 'slim'],
      ['half-height skin', TEST_SKINS.keeper.draw, 'wide'],
    ]) {
      const bytes = png(draw());
      test(`Automatic arms follow the ${layout}`, async () => {
        const actual = await opens(bytes, { eyes: 'none' }, layout);
        const explicit = await opens(bytes, { eyes: 'none', arms: auto }, `${layout}, ${auto}`);
        assert.equal(actual.notes.arms, auto, layout);
        sameDesign(actual.design, explicit.design, layout);
      });
      for (const arms of ['wide', 'slim']) {
        test(`Choosing ${arms} arms takes effect on a ${layout}`, async () => {
          const label = `${layout}, ${arms}`;
          const actual = await opens(bytes, { eyes: 'none', arms }, label);
          assert.equal(actual.notes.arms, arms, label);
          await reopen(actual, label);
        });
      }
    }

    test('Choosing a different arm width changes where the sleeve is drawn', async () => {
      const bytes = png(TEST_SKINS.knight.draw());
      const wide = await opens(bytes, { ...plain, arms: 'wide' }, 'steel sleeve, wide');
      const slim = await opens(bytes, { ...plain, arms: 'slim' }, 'steel sleeve, slim');
      assert.notDeepEqual(wide.design.body.arms, slim.design.body.arms);
    });

    const bytes = png(TEST_SKINS.gardener.draw());
    test('Eyes blink where they were placed', async () => {
      const first = await opens(bytes, { eyes }, 'eyes at columns 1 and 2, row 4');
      const moved = { c: 2, r: 3, w: 2, h: 2 };
      const second = await opens(bytes, { eyes: moved }, 'eyes at columns 2 and 3, rows 3 and 4');
      for (const [result, patch] of [[first, eyes], [second, moved]]) {
        assert.equal(result.notes.eyes, 'found');
        assert.deepEqual(result.notes.patch, patch);
        const { art, eyes: { closed } } = result.design.body;
        const row = [...art[patch.r]];
        assert.ok(Object.hasOwn(closed, row[patch.c]), 'the left eye can blink where it was placed');
        assert.ok(Object.hasOwn(closed, row[7 - patch.c]), 'the right eye can blink in the matching spot');
      }
      assert.notDeepEqual(first.design, second.design);
      await reopen(first, 'placed eyes');
    });

    test('Choosing no eyes keeps the painted face still', async () => {
      const result = await opens(bytes, { eyes: 'none' }, 'no eyes chosen');
      assert.equal(result.notes.eyes, 'none');
      assert.ok(!Object.keys(result.design.body.eyes?.closed ?? {}).length, 'there are no blinking letters');
      await reopen(result, 'no eyes chosen');
    });

    test('Placed eyes can reach the face edges without crossing them', async () => {
      for (const patch of [{ c: 0, r: 0, w: 1, h: 1 }, { c: 1, r: 4, w: 3, h: 4 }]) {
        const result = await opens(bytes, { eyes: patch }, JSON.stringify(patch));
        assert.deepEqual(result.notes.patch, patch);
      }
    });

    const wrongKinds = [
      ['a blank word', ''], ['a misspelled word', 'AUTO'], ['a number', 1], ['a switch', true],
      ['a null value', null], ['a list', []], ['a symbol', Symbol('auto')],
      ['a function', () => 'auto'], ['a large integer', 1n],
    ];
    for (const [field, values] of [
      ['Arm width', [...wrongKinds, ['a patch', eyes], ['the word none', 'none']]],
      ['Eye placement', [...wrongKinds, ['the word wide', 'wide'], ['an empty patch', {}]]],
    ]) {
      for (const [name, value] of values) {
        test(`${field} rejects ${name} as a choice`, async () => {
          const option = field === 'Arm width' ? 'arms' : 'eyes';
          await assert.rejects(async () => openSkin(bytes, { [option]: value }), RangeError, name);
        });
      }
    }

    for (const [name, patch] of [
      ['with no column', { r: 4, w: 2, h: 1 }],
      ['with no row', { c: 1, w: 2, h: 1 }],
      ['with no width', { c: 1, r: 4, h: 1 }],
      ['with no height', { c: 1, r: 4, w: 2 }],
      ['before the face', { ...eyes, c: -1 }],
      ['above the face', { ...eyes, r: -1 }],
      ['in the right half', { ...eyes, c: 4, w: 1 }],
      ['across the middle', { ...eyes, c: 3 }],
      ['below the face', { ...eyes, r: 8 }],
      ['past the bottom', { ...eyes, r: 7, h: 2 }],
      ['too wide', { ...eyes, c: 0, w: 4 }],
      ['too tall', { ...eyes, r: 0, h: 5 }],
      ['with no columns', { ...eyes, w: 0 }],
      ['with no rows', { ...eyes, h: 0 }],
      ['with a negative width', { ...eyes, w: -1 }],
      ['with a negative height', { ...eyes, h: -1 }],
      ['between columns', { ...eyes, c: 1.5 }],
      ['between rows', { ...eyes, r: 4.5 }],
      ['with a fractional width', { ...eyes, w: 1.5 }],
      ['with a fractional height', { ...eyes, h: 1.5 }],
      ['with a column written as text', { ...eyes, c: '1' }],
      ['with a row written as text', { ...eyes, r: '4' }],
      ['with an infinite width', { ...eyes, w: Infinity }],
      ['with no numeric height', { ...eyes, h: NaN }],
    ]) {
      test(`An eye patch ${name} is rejected as a choice`, async () => {
        await assert.rejects(async () => openSkin(bytes, { eyes: patch }), RangeError, name);
      });
    }
  });
}

function keepingTests() {
  describe('Keeping the picture', () => {
    test('Half see-through goggles and holes in the face survive reopening', async () => {
      const picture = TEST_SKINS.courier.draw();
      picture.data.set([191, 55, 96, 0], (8 * 64 + 8) * 4);
      picture.data.set([205, 91, 28, 128], (8 * 64 + 9) * 4);
      const original = await opens(png(picture, { depth: 16, interlace: true, filter: 4 }),
        { eyes, arms: 'wide', confirmed: true }, 'goggles and holes');
      const reference = await opens(png(picture), { eyes, arms: 'wide', confirmed: true }, '8-bit goggles and holes');
      sameDesign(original.design, reference.design, '16-bit interlaced goggles and holes');
      await reopen(original, 'half see-through goggles and hands');
    });

    const firstSeed = 0x7ab37e51;
    for (let group = 0; group < 8; group++) {
      const start = group * 30;
      test(`Saved skins ${start + 1} through ${start + 30} come back with the same drawing`, async () => {
        const failures = [];
        for (let i = start; i < start + 30; i++) {
          const seed = firstSeed + i;
          const next = random(seed);
          const old = i % 3 === 0;
          const slim = !old && i % 2 === 0;
          const swatches = Array.from({ length: 8 }, () => color(next()));
          const glass = color(next(), 128);
          const picture = paintedSkin({
            old,
            slim,
            base: (part, face, c, r) => swatches[(part * 2 + r + (next() % 3 === 0 ? c + face : 0)) % swatches.length],
            overlay: () => next() % 5 === 0 ? glass : black,
          });
          const label = `seed 0x${seed.toString(16)}, ${old ? 'half-height' : slim ? 'slim' : 'wide'}`;
          try {
            const result = await opens(png(picture), {
              eyes: ['auto', 'none', eyes][Math.floor(i / 3) % 3],
              arms: i % 4 === 0 ? (slim ? 'slim' : 'wide') : 'auto',
            }, label);
            await reopen(result, label);
          } catch (error) {
            failures.push(`${label}: ${error.message}`);
          }
        }
        assert.equal(failures.length, 0, failures.join('\n'));
      });
    }
  });
}

function otherPictureTests() {
  describe('Pictures without a skin layout', () => {
    const dot = random(0xb9c62a71);
    const inconclusiveOrRefused = [
      ['A photo-like gradient', picture(64, 64, (x, y) => [35 + x * 3, 25 + y * 3, 32 + x + y, 255])],
      ['A flat color', picture(64, 64, () => [51, 125, 196, 255])],
      ['Color noise', picture(64, 64, () => color(dot()))],
    ];
    for (const [name, picture] of inconclusiveOrRefused) {
      test(`${name} does not open as a skin on its own`, async () => {
        const bytes = png(picture);
        const result = await open(bytes, {}, name);
        assert.ok(!result.design && (result.unsure || result.refused), `${name}: ${outcome(result)}`);
        if (result.refused) refused(result, 'not-skin', name);
        else {
          assert.equal(typeof result.unsure.text, 'string', name);
          assert.ok(result.unsure.text.trim(), name);
          await opens(bytes, { confirmed: true }, `${name} after confirmation`);
        }
      });
    }

    const icon = picture(64, 64, (x, y) => {
      const radius = Math.hypot(x - 32, y - 32);
      if (radius > 15) return black;
      return [220, 92, 40, radius > 13 ? 128 : 255];
    });
    for (const width of [64, 256]) {
      test(`A ${width} by ${width} icon with a see-through edge is refused as a skin`, async () => {
        const label = `${width} by ${width} icon`;
        const result = await open(png(scale(icon, width)), {}, label);
        refused(result, 'not-skin', label);
      });
    }
  });
}

function designTests() {
  describe('The companion drawing', () => {
    test('Notes and color settings hidden in a picture cannot change the drawing or add saved fields', async () => {
      const [ihdr, idat] = pictureChunks(TEST_SKINS.courier.draw());
      const fields = ['id', 'name', 'body', '__proto__', 'constructor', 'outside-test-field'];
      const notes = fields.map(key => chunk('tEXt', Buffer.from(key + '\0outside test value')));
      const gamma = Buffer.alloc(4);
      gamma.writeUInt32BE(100000);
      const unknown = chunk('vpAg', Buffer.from('outside-test-field'));
      const marked = await opens(file(ihdr, chunk('gAMA', gamma), ...notes, unknown, idat, end),
        { eyes }, 'picture with metadata');
      const clean = await opens(file(ihdr, idat, end), { eyes }, 'picture without metadata');
      sameDesign(marked.design, clean.design, 'picture metadata');
      for (const field of ['id', 'name', '__proto__', 'constructor', 'outside-test-field']) {
        assert.ok(!Object.hasOwn(marked.design, field), field);
      }
    });

    test('A drawing with detail on every surface stays under 64 KB', async () => {
      const next = random(0xdcf5193b);
      const busy = paintedSkin({
        base: () => color(next()),
        overlay: () => {
          const value = next();
          return color(value, 96 + value % 160);
        },
      });
      const { design } = await opens(png(busy), { eyes, arms: 'wide' }, 'every surface painted');
      const size = Buffer.byteLength(JSON.stringify(design));
      assert.ok(size < 64000, `saving the drawing takes ${size} bytes`);
    });

    test('Adding moves and clothes leaves the saved drawing untouched and adds them only once', async () => {
      for (const [label, { draw }] of Object.entries(TEST_SKINS)) {
        const { design } = await opens(png(draw()), { eyes }, label);
        assert.equal(design.plan, 'player', label);
        for (const field of ['moves', 'items', 'outfits', 'bed', 'does', 'fight']) {
          assert.ok(!Object.hasOwn(design, field), `${label}: the saved drawing contains ${field}`);
        }
        const original = structuredClone(design);
        const dressed = applyPlan(design);
        assert.notStrictEqual(dressed, design, label);
        assert.deepEqual(design, original, label);
        assert.equal(dressed.moves?.walk, 'profile', label);
        for (const field of ['items', 'outfits', 'clothes', 'does']) {
          assert.ok(Object.hasOwn(dressed, field), `${label}: missing ${field} after adding the plan`);
        }
        const dressedOnce = structuredClone(dressed);
        sameDesign(applyPlan(dressed), dressedOnce, label);
        sameDesign(dressed, dressedOnce, label);
      }
    });

    test('Saving and reading the drawing as JSON keeps every field and value', () => {
      assert.ok(successes.length > 0);
      for (const { design, label } of successes) sameDesign(JSON.parse(JSON.stringify(design)), design, label);
    });

    test('Every drawing has even rows and a color for every painted letter', () => {
      assert.ok(successes.length > 0);
      for (const { design, label } of successes) {
        const { art, palette } = design.body;
        assert.ok(art.length > 0 && Object.keys(palette).length > 0, label);
        checkDrawings(design.body, label, palette);
        for (const face of [design.body, design.body.side, design.body.side?.left]) {
          const { closed, gaze } = face?.eyes ?? {};
          for (const swaps of [closed, ...Object.values(gaze ?? {})]) {
            for (const [from, to] of Object.entries(swaps ?? {})) {
              assert.ok(Object.hasOwn(palette, from), `${label}: no color for eye letter ${from}`);
              assert.ok(Object.hasOwn(palette, to), `${label}: no color for eye letter ${to}`);
            }
          }
        }
      }
    });

    test('Every opened drawing fits the moves and clothes it will get', () => {
      assert.ok(successes.length > 0);
      for (const { design, label } of successes) assert.ok(checkPlayer({ id: 'my-0123456789ab', name: 'Skin', ...design }), label);
    });
  });
}

// Left open on purpose: which eyes exactly are found, how colors are chosen, the wording of
// a refusal, and where a warning becomes a refusal for lookalikes. Extra keys on a choice and
// a confirmation that isn't true or false aren't tested. Choices set to undefined count as left out.
// What comes after the last pixel, or in a piece that is left out, is not looked at.
if (isMainThread) {
  fileTests();
  brokenFileTests();
  choiceTests();
  keepingTests();
  otherPictureTests();
  designTests();
} else {
  const before = process.resourceUsage().maxRSS;
  const start = performance.now();
  const result = await openSkin(workerData);
  parentPort.postMessage({
    result,
    elapsed: performance.now() - start,
    peakGrowth: (process.resourceUsage().maxRSS - before) * 1024,
  });
}
