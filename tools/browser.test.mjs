// Which browser the checks start (web/test/browser.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { browserHere, browsers } from '../web/test/browser.mjs';

const OWN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const APP = 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';

test('on a Mac the newest test Chrome comes before a person\'s own Chrome', t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const put = file => { fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true }); fs.writeFileSync(path.join(home, file), ''); return path.join(home, file); };
  const where = { platform: 'darwin', env: {}, home };
  assert.ok(browsers(where).includes(OWN), 'without one it is still found');
  const puppeteer = put(`.cache/puppeteer/chrome/mac_arm-140.0.1/chrome-mac-arm64/${APP}`);
  assert.equal(browserHere(where), puppeteer);
  put(`Library/Caches/ms-playwright/chromium-998/chrome-mac-arm64/${APP}`);
  const newest = put(`Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/${APP}`);
  put('Library/Caches/ms-playwright/ffmpeg-1300/ffmpeg-mac');
  assert.equal(browserHere(where), newest, '1255 is newer than 998, and a folder without a browser is passed over');
  assert.ok(browsers(where).indexOf(newest) < browsers(where).indexOf(OWN));
  assert.equal(browserHere({ ...where, env: { CHROME: '/my/browser' } }), '/my/browser', 'CHROME decides');
});

test('no other place looks for a browser of its own', () => {
  const root = path.resolve(import.meta.dirname, '..'), found = [];
  const look = folder => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) { if (!/^(node_modules|dist|target|gen)$/.test(entry.name)) look(file); continue; }
      if (!/\.m?js$/.test(entry.name) || file.endsWith(path.join('tools', 'browser.test.mjs')) || file.endsWith(path.join('web', 'test', 'browser.mjs'))) continue;
      if (/Google Chrome\.app|Chrome[\\/]+Application[\\/]+chrome\.exe/.test(fs.readFileSync(file, 'utf8'))) found.push(path.relative(root, file));
    }
  };
  for (const folder of ['tools', 'web', 'site', 'desktop/tests', 'desktop/scripts']) if (fs.existsSync(path.join(root, folder))) look(path.join(root, folder));
  assert.deepEqual(found, []);
});
