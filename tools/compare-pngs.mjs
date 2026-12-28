import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchBrowser, openTarget, serve, sleep } from '../web/test/harness.mjs';
import { all } from './odd-pngs.mjs';
import { openSkin } from '../maker/skin/index.js';

const engine = process.argv[2];
assert.ok(process.env.GITHUB_ACTIONS && process.platform === 'linux');
let webkit;
if (engine === 'webkit') {
  const mounts = ['tools', 'maker', 'engine', 'preview', 'web', 'ui'].flatMap(dir => ['-v', process.cwd() + '/' + dir + ':/work/' + dir + ':ro']);
  execFileSync('docker', ['run', '--rm', '--init', '--shm-size=1g', ...mounts, '-w', '/work', '-e', 'GITHUB_ACTIONS',
    'mcr.microsoft.com/playwright:v1.56.1-noble', 'node', 'tools/compare-pngs.mjs', 'webkit-container'], { stdio: 'inherit' });
  process.exit(0);
}
if (engine === 'webkit-container') {
  const folder = mkdtempSync(join(tmpdir(), 'picture-test-'));
  execFileSync('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', '--prefix', folder, 'playwright@1.56.1'], { stdio: 'inherit' });
  ({ webkit } = await import(join(folder, 'node_modules/playwright/index.mjs')));
}
assert.equal((await openSkin(all['skin-64x32-palette-trns-long'])).refused.code, 'damaged');
const server = await serve({ csp: "default-src 'self'", rewrite: (path, params) => {
  if (path === '/maker/shapes.json') return all[params.get('png')];
  if (path === '/preview/editor.html') return '<!doctype html><title>Picture</title><script type="module" src="/preview/main.js"></script>';
  if (path === '/preview/main.js') return "import { openPicture } from '/maker/picture-file.js'; window.openPicture = openPicture; window.names = " + JSON.stringify(Object.keys(all));
} });
const url = server.base + '/preview/editor.html';
const browser = webkit ? await webkit.launch() : await launchBrowser();
try {
  let run;
  if (webkit) {
    const page = await browser.newPage();
    await page.goto(url);
    await page.waitForFunction(() => !!window.openPicture);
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
  const results = await run(async () => {
    const rows = [];
    for (const name of window.names) {
      const blob = await (await fetch('/maker/shapes.json?png=' + name)).blob();
      const png = blob.slice(0, blob.size, 'image/png');
      const raw = await createImageBitmap(png).catch(() => null);
      const size = p => p && p.width + 'x' + p.height;
      const expected = size(raw);
      raw?.close();
      const { picture } = await window.openPicture(png);
      rows.push([name, expected, size(picture) || null]);
    }
    return rows;
  });
  const bad = results.filter(([name, expected, actual]) => expected !== actual && name !== 'cgbi');
  console.log(engine, 'compared', results.length, 'opened', results.filter(row => row[2]).length, 'differences', bad);
  console.log(results.filter(([name]) => /skin-64x32|cut-at|idat-bad-crc|iend-cut/.test(name)));
  assert.equal(results.length, 91);
  assert.equal(results.find(([name]) => name === 'skin-64x32-palette-trns-long')[2], '64x32');
  assert.deepEqual(bad, []);
} finally { await browser.close(); server.close(); }
