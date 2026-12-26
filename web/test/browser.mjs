// Which browser the checks start: the one CHROME names, else a Chrome, Edge or Chromium of this computer.
//
// On a Mac the test Chrome comes first ("Google Chrome for Testing", in the folders Playwright and Puppeteer keep it in:
// `npx playwright install chromium` brings one). While a hidden run of a person's own Chrome is open, macOS takes that for
// the Chrome that's open: a click on its icon goes there, and no window comes.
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
