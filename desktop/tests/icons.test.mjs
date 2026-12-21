// The app's icons come from one drawing (scripts/icons.mjs): the files in src-tauri/icons, the
// website's favicon and the menu bar's template art in src-tauri/src/macos/mod.rs must all match
// it. After changing the drawing (or Bit's colors), run `node scripts/icons.mjs` and paste what
// `node scripts/icons.mjs --template` prints into mod.rs.
//
// The pictures are compared pixel by pixel (not byte by byte), so another zlib packing them a
// little differently doesn't matter.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { test } from 'node:test';

import { ROOT, ICONS, PNGS, ICO_SIZES, ICNS, MAC_FILL, FAVICON, pixels, svg, template } from '../scripts/icons.mjs';

// A PNG's size and RGBA bytes (8-bit RGBA, any of the five row filters).
function decode(bytes) {
  assert.equal(bytes.subarray(1, 4).toString('ascii'), 'PNG', 'a PNG');
  let at = 8, width = 0, height = 0;
  const data = [];
  while (at < bytes.length) {
    const length = bytes.readUInt32BE(at), type = bytes.toString('ascii', at + 4, at + 8), body = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0); height = body.readUInt32BE(4);
      assert.deepEqual([...body.subarray(8, 13)], [8, 6, 0, 0, 0], '8-bit RGBA, not interlaced');
    }
    if (type === 'IDAT') data.push(body);
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(data)), stride = width * 4, out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? out[y * stride + x - 4] : 0, b = y > 0 ? out[(y - 1) * stride + x] : 0, c = x >= 4 && y > 0 ? out[(y - 1) * stride + x - 4] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const predict = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      out[y * stride + x] = (row[x] + predict) & 0xff;
    }
  }
  return { width, height, rgba: out };
}

const read = path => readFileSync(join(ROOT, path));
const same = (bytes, size, fill, what) => {
  const { width, height, rgba } = decode(bytes);
  assert.deepEqual([width, height], [size, size], `${what}: ${size} x ${size}`);
  assert.ok(rgba.equals(pixels(size, fill)), `${what}: the drawing at ${size} px (run node scripts/icons.mjs)`);
};

test('the PNG icons are the drawing', () => {
  for (const [name, size] of Object.entries(PNGS)) same(read(`${ICONS}/${name}`), size, undefined, name);
});

test('icon.ico has the drawing at every small icon size Windows uses, and the large ones', () => {
  const ico = read(`${ICONS}/icon.ico`), count = ico.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i++) {
    const e = 6 + 16 * i, size = ico[e] || 256, length = ico.readUInt32LE(e + 8), offset = ico.readUInt32LE(e + 12);
    sizes.push(size);
    same(ico.subarray(offset, offset + length), size, undefined, `icon.ico ${size}`);
  }
  assert.deepEqual(sizes, ICO_SIZES);
});

test('icon.icns has the drawing at every size macOS asks for, with the Dock\'s margin', () => {
  const icns = read(`${ICONS}/icon.icns`);
  assert.equal(icns.toString('ascii', 0, 4), 'icns');
  assert.equal(icns.readUInt32BE(4), icns.length);
  const found = [];
  for (let at = 8; at < icns.length;) {
    const type = icns.toString('ascii', at, at + 4), length = icns.readUInt32BE(at + 4);
    const size = ICNS.find(([t]) => t === type)?.[1];
    found.push(type);
    same(icns.subarray(at + 8, at + length), size, MAC_FILL, `icon.icns ${type}`);
    at += length;
  }
  assert.deepEqual(found, ICNS.map(([type]) => type));
});

test('the favicon is the drawing', () => {
  assert.equal(read(FAVICON).toString('utf8'), svg());
});

test('the menu bar icon (macos/mod.rs) is the drawing in one color', () => {
  const rust = read('desktop/src-tauri/src/macos/mod.rs').toString('utf8');
  const block = rust.match(/const BIT: \[&str; (\d+)\] = \[([\s\S]*?)\];/);
  assert.ok(block, 'mod.rs has the BIT rows');
  const rows = [...block[2].matchAll(/"([.#]+)"/g)].map(m => m[1]);
  assert.equal(rows.length, Number(block[1]));
  assert.deepEqual(rows, template(), 'paste what node scripts/icons.mjs --template prints');
});
