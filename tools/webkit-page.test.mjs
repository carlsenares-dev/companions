// The checks' own browser (tools/webkit/page.swift) where its WebKit can't read a plain canvas back: what it puts before a page, and
// that a check says so. And that two canvases without a picture never pass for the same picture (tools/webkit/read-canvas.js).
//   node --test tools/webkit-page.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { saysMemory } from './lib/webkit-page.mjs';
import { readPicture } from './webkit/read-canvas.js';

const swift = readFileSync(new URL('webkit/page.swift', import.meta.url), 'utf8');

test('every 2d context is made in memory then, with what else was asked for, and no other kind is touched', () => {
  const asked = [], prototype = () => ({ getContext(kind, how) { asked.push([this.name, kind, how]); return `${kind} of ${this.name}`; } });
  const page = { HTMLCanvasElement: { prototype: prototype() }, OffscreenCanvas: { prototype: prototype() } };
  vm.runInNewContext(swift.match(/let inMemory = """\n([\s\S]*?)\n {2}"""/)[1], page);
  assert.equal(page.canvasesInMemory, true, 'and a check can ask whether it is so');
  const canvas = Object.assign(Object.create(page.HTMLCanvasElement.prototype), { name: 'one' }), off = Object.assign(Object.create(page.OffscreenCanvas.prototype), { name: 'off' });
  assert.equal(canvas.getContext('2d'), '2d of one');
  canvas.getContext('2d', { alpha: false, willReadFrequently: false });
  off.getContext('2d');
  off.getContext('webgl', { depth: false });
  assert.deepEqual(JSON.parse(JSON.stringify(asked)), [['one', '2d', { willReadFrequently: true }], ['one', '2d', { alpha: false, willReadFrequently: true }], ['off', '2d', { willReadFrequently: true }], ['off', 'webgl', { depth: false }]]);
});

test('a check says that its canvases were in memory, in the words the browser has for it, and nothing else of what that says', () => {
  const [, line] = swift.match(/tell\("(canvases in memory: [^"]*)"\)/), said = [];
  assert.equal(saysMemory({ stdout: '[]', stderr: `${line}\n12 canvases read back: 0 failed\n` }, text => said.push(text)), '[]');
  assert.equal(saysMemory({ stdout: '[1]', stderr: '12 canvases read back: 0 failed\n' }, text => said.push(text)), '[1]');
  assert.deepEqual(said, [`  (${line})`]);
});

test('a canvas that gives no picture ends the check, but for one without a size', () => {
  const canvas = (width, height, url) => ({ width, height, toDataURL: () => url });
  assert.equal(readPicture(canvas(2, 2, 'data:image/png;base64,AAAA')), 'data:image/png;base64,AAAA');
  assert.equal(readPicture(canvas(0, 2, 'data:,')), 'data:,');
  assert.throws(() => readPicture(canvas(2, 2, 'data:,')), /2 x 2 gives no picture/);
});
