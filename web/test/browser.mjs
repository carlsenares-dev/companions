// Which browser the checks start, and how: the one CHROME names, else a Chrome, Edge or Chromium of this computer. Nobody else starts one (tools/browser.test.mjs).
//
// On a Mac the test Chrome comes first ("Google Chrome for Testing", in the folders Playwright and Puppeteer keep it in:
// `npx playwright install chromium` brings one). While a hidden run of a person's own Chrome is open, macOS takes that for
// the Chrome that's open: a click on its icon goes there, and no window comes.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const foldersIn = folder => { try { return fs.readdirSync(folder).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })); } catch { return []; } };
const TEST_CHROME = 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
// The newest first.
const testChromes = home => ['Library/Caches/ms-playwright', '.cache/puppeteer/chrome'].flatMap(cache => foldersIn(path.join(home, cache)).flatMap(version =>
  ['chrome-mac-arm64', 'chrome-mac-x64', 'chrome-mac'].map(build => path.join(home, cache, version, build, TEST_CHROME))));

// Where one can be, the best first.
export function browsers({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  if (platform === 'win32') {
    return [`${env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`, `${env['PROGRAMFILES(X86)']}\\Google\\Chrome\\Application\\chrome.exe`,
      `${env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`, `${env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`];
  }
  if (platform === 'darwin') {
    return [...testChromes(home), '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'];
  }
  return (env.PATH || '').split(path.delimiter).flatMap(dir =>
    ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].map(name => path.join(dir, name)));
}

// Its path, or null where there is none.
export const browserHere = (where = {}) => (where.env ?? process.env).CHROME || browsers(where).find(file => fs.existsSync(file)) || null;

export function findBrowser() {
  const found = browserHere();
  if (!found) throw new Error('No Chrome, Edge or Chromium found. Set CHROME to its path.');
  return found;
}

// What every one of them gets.
// Without sound: what a page plays would come out of the speakers of whoever sits at this computer. (--mute-audio alone still opens the
// speakers, and plays silence; --disable-audio-output doesn't, and a page's sound clock runs on.)
const QUIET = ['--mute-audio', '--disable-audio-output', '--no-first-run', '--no-default-browser-check'];
// A hidden one keeps no cache of the scripts it has translated: Chrome writes that to the disk again and again, nearly 50 MB for a test of three
// seconds, into a profile that is thrown away after it. (The tests take as long without.)
const HIDDEN = ['--headless=new', '--disable-gpu', '--v8-cache-options=none'];
// Without its look at the USB devices, some five seconds after the start: when it is closed in that very moment, a Mac's USB driver can take
// the whole computer down (seen with Chrome 159 on macOS 26).
const OFF = ['WebUsbDeviceDetection'];
const FEATURES = '--disable-features=';

// The whole list for one: that, and what it is started for (`args`, the page last). COMPANIONS_NO_SANDBOX=1 adds the no-sandbox flag (only for
// restricted test runners). Chrome heeds the last --disable-features alone, so all the names go into one.
export function browserArgs(args, { isHidden = true, env = process.env } = {}) {
  const off = [...OFF, ...args.filter(arg => arg.startsWith(FEATURES)).flatMap(arg => arg.slice(FEATURES.length).split(','))];
  return [...(env.COMPANIONS_NO_SANDBOX ? ['--no-sandbox'] : []), ...(isHidden ? HIDDEN : []), ...QUIET, FEATURES + off.join(','),
    ...args.filter(arg => !arg.startsWith(FEATURES))];
}

// Starts it. isHidden: false shows its window. The other options are spawn's.
export const startBrowser = (args, { isHidden, ...options } = {}) => spawn(findBrowser(), browserArgs(args, { isHidden }), options);
