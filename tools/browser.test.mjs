// Which browser the checks start, and how (web/test/browser.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { browserArgs, browserHere, browsers, startBrowser } from '../web/test/browser.mjs';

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

const USB = 'WebUsbDeviceDetection', offIn = args => args.filter(arg => arg.startsWith('--disable-features='));

test('whatever it is started for, a browser is silent and doesn\'t look for USB devices', () => {
  for (const args of [browserArgs(['about:blank']), browserArgs(['about:blank'], { isHidden: false })]) {
    for (const one of ['--mute-audio', '--disable-audio-output', `--disable-features=${USB}`]) assert.ok(args.includes(one), one);
    assert.equal(args.at(-1), 'about:blank');
  }
  for (const one of ['--headless=new', '--v8-cache-options=none']) assert.ok(browserArgs([]).includes(one), one);
  assert.ok(!browserArgs([], { isHidden: false }).some(arg => /^--(headless|v8)/.test(arg)));
  assert.ok(!browserArgs([], { env: {} }).includes('--no-sandbox'));
  assert.ok(browserArgs([], { env: { COMPANIONS_NO_SANDBOX: '1' } }).includes('--no-sandbox'));
});

// (Chrome takes the last --disable-features alone.)
test('what somebody else switches off is in the same list, not in one that takes its place', () => {
  assert.deepEqual(offIn(browserArgs(['--disable-features=One,Two', '--lang=en-US', '--disable-features=Three', 'about:blank'])), [`--disable-features=${USB},One,Two,Three`]);
});

test('that is what it is really started with', async t => {
  const { CHROME } = process.env;
  t.after(() => { if (CHROME === undefined) delete process.env.CHROME; else process.env.CHROME = CHROME; });
  process.env.CHROME = path.join(os.tmpdir(), 'no-such-browser');
  const child = startBrowser(['about:blank'], { stdio: 'ignore' });
  await new Promise(done => child.once('error', done));
  assert.deepEqual(child.spawnargs, [process.env.CHROME, ...browserArgs(['about:blank'])]);
});

// Every file of ours that could start one. (The app's own tests in Rust start theirs themselves.)
const root = path.resolve(import.meta.dirname, '..');
function* filesIn(folder, kind) {
  if (!fs.existsSync(folder)) return;
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) { if (!/^(node_modules|dist|target|gen)$/.test(entry.name)) yield* filesIn(file, kind); } else if (kind.test(entry.name)) yield file;
  }
}
const HERE = [path.join('tools', 'browser.test.mjs'), path.join('web', 'test', 'browser.mjs')];
const having = said => ['tools', 'web', 'site', 'preview', 'runtime', 'maker', 'desktop/tests', 'desktop/scripts'].flatMap(folder => [...filesIn(path.join(root, folder), /\.[cm]?js$/)])
  .map(file => path.relative(root, file)).filter(file => !HERE.includes(file) && said.test(fs.readFileSync(path.join(root, file), 'utf8')));

test('no other place looks for a browser of its own', () => {
  assert.deepEqual(having(/Google Chrome\.app|Chrome[\\/]+Application[\\/]+chrome\.exe/), []);
});

test('no other place starts one: on a Mac one without the switch for USB can take the whole computer down', () => {
  assert.deepEqual(having(/['"`]--(headless|no-first-run|mute-audio)|(spawn|execFile|exec|fork)(Sync)?\(\s*(CHROME\b|chrome\b|browser\b|findBrowser\(|browserHere\()/), [], 'startBrowser in web/test/browser.mjs does');
  const mac = [...filesIn(path.join(root, 'desktop/src-tauri/src/system/macos'), /\.rs$/)].map(file => fs.readFileSync(file, 'utf8')).filter(text => text.includes('"--no-first-run"'));
  for (const text of mac) assert.match(text, new RegExp(`"--disable-features=([\\w]+,)*${USB}`));
});
