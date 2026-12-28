import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { launchBrowser, openTarget, serve, sleep } from '../web/test/harness.mjs';
import { chunk } from '../maker/skin/png.js';

const [engine, version, side] = process.argv.slice(2);
const sizes = [[2048, 2048], [6000, 4000]];
function pixels(width, height, padding) {
  const data = new Uint8ClampedArray((width * 4 + padding) * height);
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 256;
  // The larger picture has runs of eight equal pixels to fit in the file limit.
  const run = width === 2048 ? 1 : 8;
  for (let y = 0, at = 0; y < height; y++) {
    at += padding;
    for (let x = 0; x < width; x += run) {
      const r = random(), g = random(), b = random();
      for (let k = 0; k < run; k++) { data[at++] = r; data[at++] = g; data[at++] = b; data[at++] = 255; }
    }
  }
  return data;
}
function png(width, height) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width); head.writeUInt32BE(height, 4); head.set([8, 6], 8);
  const bytes = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', head), chunk('IDAT', deflateSync(pixels(width, height, 1))), chunk('IEND')]);
  assert.ok(bytes.length <= 20 * 1024 * 1024, String(bytes.length));
  return bytes;
}
if (engine === 'child') {
  const { drawingOf, readPicture } = await import('../maker/' + version + '.js');
  const [width, height] = sizes.find(([w]) => w === +side);
  global.gc();
  const base = process.memoryUsage().rss / 1024;
  const data = pixels(width, height, 0);
  const w = 2048, h = Math.round(height * w / width);
  const picture = { width: w, height: h, data };
  if (width > w) {
    const from = new Uint32Array(data.buffer), to = new Uint32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) to[y*w+x] = from[Math.floor(y*height/h)*width + Math.floor(x*width/w)];
    picture.data = new Uint8ClampedArray(to.buffer);
  }
  const drawing = drawingOf(picture, readPicture(picture));
  assert.equal(drawing.kept.as, 'small');
  console.log('Node', version, width, 'base and peak RSS KiB', base, process.resourceUsage().maxRSS, drawing.kept.width, drawing.kept.height, data.at(-1));
} else if (engine === 'node') {
  for (const [width] of sizes) for (const name of ['picture-before', 'picture']) {
    execFileSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), 'child', name, String(width)], { stdio: 'inherit' });
  }
} else {
  assert.ok(process.env.GITHUB_ACTIONS && process.platform === 'linux');
  let webkit;
  if (engine === 'webkit') {
    const mounts = ['tools', 'maker', 'engine', 'preview', 'web', 'ui'].flatMap(dir => ['-v', process.cwd() + '/' + dir + ':/work/' + dir + ':ro']);
    execFileSync('docker', ['run', '--rm', '--init', '--shm-size=1g', ...mounts, '-w', '/work', '-e', 'GITHUB_ACTIONS',
      'mcr.microsoft.com/playwright:v1.56.1-noble', 'node', 'tools/picture-peak.mjs', 'webkit-container'], { stdio: 'inherit' });
    process.exit(0);
  }
  if (engine === 'webkit-container') {
    const folder = mkdtempSync(join(tmpdir(), 'picture-test-'));
    execFileSync('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', '--prefix', folder, 'playwright@1.56.1'], { stdio: 'inherit' });
    const module = join(folder, 'node_modules/playwright');
    ({ webkit } = await import(join(module, 'index.mjs')));
  }
  for (const [width, height] of sizes) {
    const bytes = png(width, height);
    for (const name of ['picture-before', 'picture']) {
      const code = readFileSync('maker/' + name + '.js');
      const server = await serve({ csp: "default-src 'self'", rewrite: path => {
        if (path === '/maker/picture.js') return code;
        if (path === '/maker/shapes.json') return bytes;
        if (path === '/preview/editor.html') return '<!doctype html><title>Picture</title><script type="module" src="/preview/main.js"></script>';
        if (path === '/preview/main.js') return "import { openPicture } from '/maker/picture-file.js'; import { createReader } from '/maker/picture-reader.js'; Object.assign(window, { openPicture, createReader });";
      } });
      const url = server.base + '/preview/editor.html';
      const browser = webkit ? await webkit.launch() : await launchBrowser();
      let timer;
      try {
        let run;
        if (webkit) {
          const page = await browser.newPage();
          await page.goto(url);
          await page.waitForFunction(() => !!window.createReader);
          run = fn => page.evaluate(fn);
        } else {
          const { send } = await openTarget(browser.cdp);
          await send('Page.navigate', { url });
          await sleep(500);
          run = async fn => {
            const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: '(' + fn + ')()', awaitPromise: true, returnByValue: true });
            if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
            return result.value;
          };
        }
        // Sum the browser and its helpers, including the process with the worker.
        function sample() {
          const rows = execFileSync('ps', ['-e', '-o', 'pid=,ppid=,rss=,comm='], { encoding: 'utf8' }).trim().split('\n').map(line => line.trim().split(/\s+/));
          const children = pid => rows.reduce((sum, [id, parent, rss, command]) => parent === pid && command !== 'ps' ? sum + Number(rss) + children(id) : sum, 0);
          return children(String(process.pid));
        }
        const base = sample();
        let peak = base;
        assert.ok(base > 0);
        timer = setInterval(() => { peak = Math.max(peak, sample()); }, 20);
        const got = await run(async () => {
          const { openPicture, createReader } = window;
          const file = await (await fetch('/maker/shapes.json')).blob();
          const { picture, refused } = await openPicture(file);
          if (!picture) throw Error(JSON.stringify(refused));
          return new Promise(resolve => {
            const reader = createReader(picture, drawing => { reader.close(); resolve(drawing.kept ?? drawing); });
            reader.ask({ size: 24 });
          });
        });
        console.log(engine, name, width, 'base and peak RSS KiB', base, peak, got);
        assert.equal(got.as, 'small');
      } finally { clearInterval(timer); await browser.close(); server.close(); }
    }
  }
}
