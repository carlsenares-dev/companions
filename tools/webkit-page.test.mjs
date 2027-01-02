// The checks' own browser (tools/webkit/page.swift) where its WebKit can't read a plain canvas back: what it puts before a page, and
// that a check says so. That two canvases without a picture never pass for the same picture (tools/webkit/read-canvas.js). And what comes
// of two checks when something takes too long: a small menu that stays open, and a browser that says nothing.
//   node --test tools/webkit-page.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

test('a WebKit that reads a plain canvas at the second or third try reads them: only three that fail put canvases into memory', async () => {
  const body = swift.match(/let probe = """\n([\s\S]*?)\n {2}"""/)[1];
  for (const [failing, reads] of [[0, true], [1, true], [2, true], [3, false], [99, false]]) {
    let tries = 0, waited = 0;
    const document = { createElement: () => ({ getContext: () => ({ fillRect() {}, getImageData() { if (++tries <= failing) throw new Error('The object is in an invalid state.'); } }) }) };
    const said = await vm.runInNewContext(`(async () => { ${body}\n})()`, { document, setTimeout: (done, ms) => { waited += ms; done(); } });
    assert.deepEqual([said, tries], [reads, Math.min(failing + 1, 3)], `${failing} that fail`);
    assert.equal(waited > 0, failing > 0, 'with a moment between them');
  }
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

// The lines of page-frame.js from the scroll on, with the wait of menu-window.js, and a clock that only they move.
test('a small menu has to be closed within three seconds of its button moving away', async () => {
  const lines = readFileSync(new URL('webkit/page-frame.js', import.meta.url), 'utf8').match(/\n( {2}const from = performance\.now\(\);\n[\s\S]*?\n {2}check\('it stays when a scroll[^\n]*)\n/)[1];
  const until = readFileSync(new URL('webkit/menu-window.js', import.meta.url), 'utf8').match(/\nexport (async function until\([\s\S]*?\n\})\n/)[1];
  for (const [closes, passes] of [[0, true], [400, true], [2500, true], [5000, false], [Infinity, false]]) {
    let time = 0;
    const seen = [], its = { performance: { now: () => time }, pause: async ms => { time += ms; }, list: () => (time < closes ? {} : null), stays: true, pane: { scrollTop: 60 }, check: (what, saw, ok) => seen.push(ok) };
    await vm.runInNewContext(`(async () => { ${until}\n${lines}\n})()`, its);
    assert.deepEqual(seen, [passes], `closed after ${closes} ms`);
  }
});

// A program stands in for the browser: for each of the two parts it hands in a result, or nothing at all and stays.
test('the look at what is read back ends well only when the browser handed in both tables', { skip: process.platform === 'win32' && 'a script is no program there' }, () => {
  const folder = mkdtempSync(join(tmpdir(), 'readback-')), browser = join(folder, 'browser.mjs');
  const look = silent => {
    writeFileSync(browser, `#!${process.execPath}
const address = process.argv.at(-1);
if (!address.includes('part=${silent}')) await fetch(address, { method: 'POST', body: '[{"agent":"made up"}]' });
setInterval(() => {}, 1000);
`, { mode: 0o755 });
    const { status, stdout } = spawnSync(process.execPath, [new URL('check-readback.mjs', import.meta.url).pathname, '--engine', 'Chrome'], { encoding: 'utf8', timeout: 60000, env: { ...process.env, CHROME: browser, LIMIT: '2' } });
    return [status, (stdout.match(/nothing to see here/g) ?? []).length, (stdout.match(/FAIL no result from the page in time/g) ?? []).length];
  };
  try { assert.deepEqual(['none', 'read', 'ended'].map(look), [[0, 2, 0], [1, 1, 1], [1, 1, 1]]); } finally { rmSync(folder, { recursive: true, force: true }); }
});
