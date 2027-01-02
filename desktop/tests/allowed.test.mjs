// What the pages may ask the app for (src-tauri/capabilities): hiding everyone, the screen's mode and looking for a newer version
// are the settings window's alone, and no page has the updater itself. And what they may load: only what comes with the app, also into a
// frame, and the pages for a frame (the menu's big picture, the editor's preview) not even that much. In a real browser:
// big-picture.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';

const read = file => fs.readFileSync(new URL(`../src-tauri/${file}`, import.meta.url), 'utf8');
const permissions = file => JSON.parse(read(`capabilities/${file}`)).permissions;

test('what is allowed counts for the settings window, and for the overlays', () => {
  const windows = file => { const { windows, webviews, remote } = JSON.parse(read(`capabilities/${file}`)); return { windows, webviews, remote }; };
  assert.deepEqual(windows('settings.json'), { windows: ['settings'], webviews: undefined, remote: undefined });
  assert.deepEqual(windows('overlay.json'), { windows: ['overlay-*'], webviews: undefined, remote: undefined });
});

test('both pages can answer, and only overlays can report designs, drawings and first-start messages', () => {
  const overlay = permissions('overlay.json'), settings = permissions('settings.json');
  for (const command of ['first_frame', 'made_ready', 'first_start', 'page_alive']) {
    const permission = `allow-${command.replaceAll('_', '-')}`;
    assert.ok(read('build.rs').includes(`"${command}",`), command);
    assert.ok(read('src/lib.rs').includes(`overlay::${command},`), command);
    assert.ok(overlay.includes(permission), command);
    assert.equal(settings.includes(permission), command === 'page_alive', command);
  }
  assert.ok(!overlay.includes('allow-offer-accessibility'));
  assert.ok(settings.includes('allow-settings-flush') && !overlay.includes('allow-settings-flush'));
});

test('only settings can confirm a particular file in either store', () => {
  for (const [module, command] of [['made', 'made_delete'], ['drafts', 'draft_delete']]) {
    const permission = 'allow-' + command.replace('_', '-');
    assert.ok(permissions('settings.json').includes(permission) && !permissions('overlay.json').includes(permission));
    const body = read(`src/${module}.rs`).split(`pub async fn ${command}(`)[1].split('\n}')[0];
    assert.ok(body.includes('entry: Option<kept::Target>'));
    const check = body.indexOf('asked_by_settings(&window)?');
    assert.ok(check >= 0 && check < body.indexOf('.erase_problem('));
  }
});

test('the settings window alone may hide everyone, and ask whether there is a newer version', () => {
  for (const [command, takes, gives] of [['set_hidden', ', on: bool', '\\(\\)'], ['check_for_updates', '', 'Found']]) {
    const permission = `allow-${command.replaceAll('_', '-')}`;
    assert.ok(permissions('settings.json').includes(permission) && !permissions('overlay.json').includes(permission), command);
    assert.ok(read('build.rs').includes(`"${command}",`) && read('src/lib.rs').includes(`panel::${command},`), command);
    // (And it asks which window it is before anything else.)
    assert.match(read('src/panel.rs'), new RegExp(`pub async fn ${command}\\(window: WebviewWindow${takes}\\) -> Result<${gives}, String> \\{\\n    check\\(&window\\)\\?;`), command);
  }
});

test('the settings window alone may change the mode of the screen, and no page writes it as a setting', () => {
  for (const [command, takes, gives = 'Told'] of [['set_mode', 'mode: String'], ['stay_in_wild', 'on: bool'], ['change_modes', 'of: Option<String>, was: Writes, now: Writes, rev: Option<u64>', 'Answer']]) {
    const permission = `allow-${command.replaceAll('_', '-')}`;
    assert.ok(permissions('settings.json').includes(permission) && !permissions('overlay.json').includes(permission), command);
    assert.ok(read('build.rs').includes(`"${command}",`) && read('src/lib.rs').includes(`modes::${command},`), command);
    assert.match(read('src/modes.rs'), new RegExp(`pub async fn ${command}\\(window: WebviewWindow, ${takes}\\) -> Result<${gives}, String> \\{\\n    crate::panel::check\\(&window\\)\\?;`), command);
  }
  const [native] = read('src/settings.rs').match(/^const NATIVE_ONLY: .*?;$/ms);
  for (const key of ['modes::KEY', 'modes::BEGUN', 'snow::ONCE']) assert.ok(native.includes(key), key);
  // (What is saved for the modes has many keys, which begin alike.)
  assert.match(read('src/settings.rs'), /if NATIVE_ONLY\.contains\(&key\) \|\| is_modes\(key\) \{/);
});

test('the settings window alone may have it snow where Snow is off', () => {
  assert.ok(permissions('settings.json').includes('allow-snow-now') && !permissions('overlay.json').includes('allow-snow-now'));
  assert.ok(read('build.rs').includes('"snow_now",') && read('src/lib.rs').includes('snow::snow_now,'));
  assert.match(read('src/snow.rs'), /pub async fn snow_now\(window: WebviewWindow\) -> Result<bool, String> \{\n    crate::panel::check\(&window\)\?;/);
});

test('the settings window alone may say what it looks like, and by the command for that only', () => {
  assert.ok(permissions('settings.json').includes('allow-settings-look') && !permissions('overlay.json').includes('allow-settings-look'));
  assert.ok(read('build.rs').includes('"settings_look",') && read('src/lib.rs').includes('panel::settings_look,'));
  assert.match(read('src/panel.rs'), /pub async fn settings_look\(window: WebviewWindow, .*\) -> Result<\(\), String> \{\n    check\(&window\)\?;/);
  // (Kept under a key that no page may write.)
  assert.match(read('src/settings.rs'), /^const NATIVE_ONLY: .*\bcrate::look::KEY\b.*;$/m);
});

test("no page has the updater's own permissions: what is downloaded and installed is the app's to decide", () => {
  const files = fs.readdirSync(new URL('../src-tauri/capabilities/', import.meta.url)).filter(file => file.endsWith('.json'));
  assert.deepEqual(files.sort(), ['overlay.json', 'settings.json']);
  for (const file of files) assert.deepEqual(permissions(file).filter(one => typeof one !== 'string' || !/^allow-[a-z-]+$/.test(one)), [], file);
});

// ---------- what may load ----------
const ROOT = new URL('../../', import.meta.url), file = path => fs.readFileSync(new URL(path, ROOT), 'utf8');
const rulesOf = text => Object.fromEntries(text.split(';').map(rule => rule.trim().split(/\s+/)).map(([what, ...from]) => [what, from]));

test('a page loads what comes with the app and nothing else, and talks to nobody but the app', () => {
  const { csp } = JSON.parse(read('tauri.conf.json')).app.security, own = ["'self'"];
  // (Everything without a rule of its own goes by the first one: a frame, a worker, a font.)
  assert.deepEqual(csp, { 'default-src': "'self'", 'script-src': "'self'", 'style-src': "'self'", 'img-src': "'self' data:", 'connect-src': "'self' ipc: http://ipc.localhost https://ipc.localhost" });
  assert.deepEqual(rulesOf(`frame-src ${csp['frame-src'] ?? csp['default-src']}`), { 'frame-src': own });
});

test("on Windows the settings window's page is of another site than the overlays', and asks the app from there", () => {
  // (Pages of one site share one process and its one thread: BROWSER_ARGS. The app is asked at ipc.localhost the way the page itself came.)
  assert.match(read('src/lib.rs'), /--process-per-site/);
  assert.match(read('src/panel.rs'), /WebviewUrl::App\(PAGE\.into\(\)\)(?:(?!;\n)[^])*\.use_https_scheme\(true\)/);
  assert.doesNotMatch(read('src/overlay/desktop.rs'), /use_https_scheme/);
  const asked = JSON.parse(read('tauri.conf.json')).app.security.csp['connect-src'].split(' ');
  for (const way of ['http', 'https']) assert.ok(asked.includes(`${way}://ipc.localhost`), way);
});

test('the pages for a frame have stricter rules of their own, and are locked before anything else runs in them', () => {
  const pages = ['maker', 'ui', 'runtime', 'engine', 'companions', 'i18n'].flatMap(folder => fs.readdirSync(new URL(folder, ROOT), { recursive: true }).filter(name => name.endsWith('.html')).map(name => `${folder}/${name.replaceAll('\\', '/')}`));
  assert.deepEqual(pages.sort(), ['maker/scene.html', 'maker/stage.html'], 'the pages the app has besides its own');
  for (const page of pages) {
    const html = file(page), [, rules] = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
    assert.deepEqual(rulesOf(rules), { 'default-src': ["'none'"], 'script-src': ["'self'"], 'style-src': ["'self'"], 'connect-src': ["'self'"], 'base-uri': ["'none'"], 'form-action': ["'none'"] }, page);
    const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map(([tag]) => tag);
    assert.equal(scripts[0], '<script src="stage-lock.js">', `${page}: the lock comes first`);
    assert.ok(html.indexOf('http-equiv') < html.indexOf('<script'), `${page}: its rules come before its scripts`);
    assert.ok(scripts.every(tag => tag.includes(' src="')), `${page}: no script written into it`);
  }
});
