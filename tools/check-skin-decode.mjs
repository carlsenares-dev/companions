// Checks that a skin's file gives exactly the same pixels, and so the same companion, in headless Chrome,
// in WebKit (macOS with Xcode's tools only) and in Node: the six test skins, and three with a color
// profile or a gamma in the file. A fourth has 200 MB of zeros packed behind its pixels: it has to open like
// the plain one, and fast. It also says how many pixels a canvas would have changed.
//   node tools/check-skin-decode.mjs            both
//   node tools/check-skin-decode.mjs chrome     just one of them (or webkit)
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { deflateSync } from 'node:zlib';
import { checkSkinFile, decodePng, encodePng, openSkin } from '../maker/skin/index.js';
import { chunk } from '../maker/skin/png.js';
import { launchBrowser, openTarget } from '../web/test/harness.mjs';
import { saysMemory } from './lib/webkit-page.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const only = process.argv[2];
if (only && !['chrome', 'webkit'].includes(only)) throw new Error('Usage: node tools/check-skin-decode.mjs [chrome | webkit]');
const root = resolve(fileURLToPath(import.meta.url), '../..'), PROFILES = '/System/Library/ColorSync/Profiles';
const files = {};
for (const [id, { draw }] of Object.entries(TEST_SKINS)) files[id] = await encodePng(draw());
const tagged = (id, ...chunks) => new Uint8Array(Buffer.concat([files[id].subarray(0, 33), ...chunks, files[id].subarray(33)]));
files['knight-gamma'] = tagged('knight', chunk('gAMA', new Uint8Array([0, 1, 0x86, 0xA0])));   // a gamma of 1
for (const [id, name] of [['knight', 'Display P3'], ['courier', 'AdobeRGB1998']]) {
  if (!existsSync(`${PROFILES}/${name}.icc`)) { console.log(`skipped: no ${name} profile on this computer`); continue; }
  const packed = deflateSync(await readFile(`${PROFILES}/${name}.icc`));
  files[`${id}-${name.split(' ')[0].toLowerCase()}`] = tagged(id, chunk('iCCP', new Uint8Array(Buffer.concat([Buffer.from(`${name}\0\0`), packed]))));
}

const { width, height, data } = TEST_SKINS.knight.draw(), rows = Buffer.concat([Buffer.alloc((width * 4 + 1) * height), Buffer.alloc(200e6)]);
for (let y = 0; y < height; y++) rows.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
files['knight-200mb'] = new Uint8Array(Buffer.concat([files.knight.subarray(0, 33), chunk('IDAT', deflateSync(rows)), chunk('IEND')]));
const LONGEST = 45000;   // for one engine, in ms: a page that never gets ready must not keep this waiting

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
const server = createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)), skin = path.match(/^\/skins\/([\w-]+)\.png$/)?.[1];
  try {
    const body = path === '/skins.json' ? JSON.stringify(Object.keys(files)) : skin ? files[skin] : await readFile(join(root, path));
    response.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const page = `http://127.0.0.1:${server.address().port}/tools/webkit/skin-decode.html`;

async function inChrome() {
  const browser = await launchBrowser();
  let timer;
  try {
    return await Promise.race([askChrome(browser), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`no answer after ${LONGEST / 1000} s`)), LONGEST); })]);
  } finally { clearTimeout(timer); await browser.close(); }
}
async function askChrome(browser) {
  const { send } = await openTarget(browser.cdp);
  await send('Page.navigate', { url: page });
  const expression = 'new Promise(done => { const look = () => (window.ready ? done(decodeSkins()) : setTimeout(look, 50)); look(); })';
  for (let tries = 0; ; tries++) {
    // (The first try can still meet the empty page the tab started with.)
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }).catch(error => { if (tries > 5) throw error; return {}; });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    if (result) return result.value;
  }
}

async function inWebKit() {
  const work = await mkdtemp(join(tmpdir(), 'skin-decode-'));
  try {
    execFileSync('swiftc', [join(root, 'tools/webkit/page.swift'), '-o', join(work, 'page')], { stdio: ['ignore', 'ignore', 'inherit'] });
    return saysMemory(await promisify(execFile)(join(work, 'page'), [page, join(root, 'tools/webkit/skin-decode.js')], { timeout: LONGEST, maxBuffer: 1e8 }));
  } finally { await rm(work, { recursive: true, force: true }); }
}

for (const [engine, run] of Object.entries({ Chrome: inChrome, WebKit: inWebKit })) {
  if (only && only !== engine.toLowerCase()) continue;
  if (run === inWebKit && process.platform !== 'darwin') { console.log('skipped: WebKit is checked on macOS only'); continue; }
  try {
    const got = JSON.parse(await run());
    assert.deepEqual(got.map(g => g.name), Object.keys(files));
    for (const g of got) {
      const here = await decodePng(checkSkinFile(files[g.name]).png), { design } = await openSkin(files[g.name]);
      const kept = await decodePng(new Uint8Array(Buffer.from(g.skin, 'base64')));
      const wrong = [
        (g.width !== here.width || g.height !== here.height || Buffer.compare(Buffer.from(g.pixels), Buffer.from(here.data))) && 'other pixels',
        JSON.stringify(g.design) !== JSON.stringify(design) && 'another design', !g.again && 'its kept picture gives another design',
        g.ms > 1000 && 'too slow',
        Buffer.compare(Buffer.from(kept.data), Buffer.from(here.data)) && 'its kept picture has other pixels',
      ].filter(Boolean);
      if (wrong.length) process.exitCode = 1;
      console.log(`${wrong.length ? 'FAIL' : 'ok  '} ${engine}: ${g.name}${wrong.length ? `: ${wrong.join(', ')}` : ''} (opened in ${g.ms} ms; a canvas changes ${g.canvas} of ${g.width * g.height} pixels)`);
    }
  } catch (error) { console.error(`FAIL ${engine}: ${error.stderr || error.message}`); process.exitCode = 1; }
}
server.close();
