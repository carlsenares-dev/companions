// What the pages may ask the app for (src-tauri/capabilities): hiding everyone and looking for a newer version is the
// settings window's alone, and no page has the updater itself.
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

test('the settings window alone may hide everyone, and ask whether there is a newer version', () => {
  for (const [command, takes, gives] of [['set_hidden', ', on: bool', '\\(\\)'], ['check_for_updates', '', 'Found']]) {
    const permission = `allow-${command.replaceAll('_', '-')}`;
    assert.ok(permissions('settings.json').includes(permission) && !permissions('overlay.json').includes(permission), command);
    assert.ok(read('build.rs').includes(`"${command}",`) && read('src/lib.rs').includes(`panel::${command},`), command);
    // (And it asks which window it is before anything else.)
    assert.match(read('src/panel.rs'), new RegExp(`pub async fn ${command}\\(window: WebviewWindow${takes}\\) -> Result<${gives}, String> \\{\\n    check\\(&window\\)\\?;`), command);
  }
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
