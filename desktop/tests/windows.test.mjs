// How the app's windows go: always in the two steps of src-tauri/src/take_down.rs. A window destroyed while its page
// is still drawn took the whole app down on macOS, and only sometimes, so no run of the app would tell reliably.
// And what makes the app one with a Dock icon on macOS (src-tauri/src/macos/front.rs), and leaves the overlays as they are.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../src-tauri/src');
const files = readdirSync(source, { recursive: true }).filter(file => file.endsWith('.rs'));

test('Windows watches the settings renderer and every overlay for process failure', () => {
  for (const file of ['panel.rs', 'overlay/desktop.rs']) {
    const sourceFile = readFileSync(join(source, file), 'utf8');
    assert.match(sourceFile, /#\[cfg\(windows\)\]\s+(?:crate::overlay|platform)::watch_page\(&window\);/, file);
  }
});

test('no window is destroyed but by take_down', () => {
  const direct = files.filter(file => /\.destroy\(\)/.test(readFileSync(join(source, file), 'utf8')));
  assert.deepEqual(direct, ['take_down.rs']);
});

test('the mouse watch starts after setup and follows native changes even if the tracker blocks', () => {
  const rust = name => readFileSync(join(source, name + '.rs'), 'utf8');
  assert.match(rust('lib'), /tray::create\(handle\)[\s\S]*overlay::watch_input_windows\(\)\?/);
  const mac = rust('overlay/macos'), win = rust('overlay/windows');
  const rebuild = rust('overlay/desktop').match(/\nfn rebuild\(.*?\n\}/s)?.[0] ?? '';
  assert.match(rebuild, /want_click_through\(native, true\);\s*retiring\.push\(native\.clone\(\)\);[\s\S]*apply\(retiring\);[\s\S]*take_down\([\s\S]*open_due\(/,
    'retiring overlays release the mouse before teardown and independent opening attempts');
  assert.match(mac, /input\.taking\(true\)[\s\S]*window\.setIgnoresMouseEvents\(ignore\)[\s\S]*if window\.ignoresMouseEvents\(\) \{\s*n\.input\.taking\(false\)/);
  assert.match(win, /WM_STYLECHANGING if[\s\S]*input\.taking\(true\)[\s\S]*WM_STYLECHANGED if[\s\S]*input\.taking\(change\.styleNew/);
  for (const code of [mac, win]) {
    const wish = code.match(/pub fn want_click_through\(.*?\n\}/s)[0];
    assert.doesNotMatch(wish, /\.taking\(/, 'a request alone cannot disarm the watch');
  }
});

test('no window goes sooner than take_down lets it, also when it is asked for again on its way out', () => {
  const teardown = readFileSync(join(source, 'take_down.rs'), 'utf8');
  const ways = [...teardown.matchAll(/\bpub(?:\([^)]*\))? fn (\w+)/g)].map(way => way[1]);
  assert.deepEqual(ways, ['take_down']);
  const body = teardown.match(/\npub fn take_down\(.*?\n\}/s)?.[0] ?? '';
  assert.match(body, /if retire\([\s\S]*std::thread::sleep,[\s\S]*later\.destroy\(\)[\s\S]*return;/);
  const open = readFileSync(join(source, 'panel.rs'), 'utf8').match(/\npub fn open\(.*?\n\}/s)?.[0] ?? '';
  assert.match(open, /\.stays\(\)/);
  assert.doesNotMatch(open, /take_down::/, 'the next window opens when the old one is gone');
});

test('the settings window never closes by itself', () => {
  const panel = readFileSync(join(source, 'panel.rs'), 'utf8');
  const asked = panel.match(/WindowEvent::CloseRequested \{ api, \.\. \} = event \{(.*?)\n {8}\}/s)?.[1] ?? '';
  assert.match(asked, /^\s*(\/\/.*\s*)*api\.prevent_close\(\);/, 'whatever the page says, the window waits for take_down');
});

// Whoever watches a window on macOS (WebKit, AppKit itself) can't end that once its object has another class: then the app goes with the window.
test('no object is given another class, and what hides an overlay hides the panel that shows', () => {
  const code = file => readFileSync(join(source, file), 'utf8').replace(/\/\/.*/g, '');
  assert.deepEqual(files.filter(file => /\bset_class\b|object_setClass/.test(code(file))), []);
  assert.match(code('take_down.rs'), /\|\| crate::overlay::hide\(&window\),/);
  assert.doesNotMatch(code('overlay/desktop.rs'), /window\.(?:hide|show)\(\)/, 'the window Tauri made never shows');
  const mac = code('overlay/macos.rs');
  assert.deepEqual(mac.match(/\bns_window\(window\)\.ok_or_else/g)?.length, 1, 'only attach reaches the window Tauri made of an overlay');
  for (const fn of ['describe', 'with_panel', 'hide']) assert.match(mac.match(new RegExp(`\\nfn ${fn}\\(.*?\\n\\}|\\npub fn ${fn}\\(.*?\\n\\}`, 's'))?.[0] ?? '', /panel_of\(/, fn);
});

// The settings window makes the app one that macOS hides (Cmd+H, Hide Others in another app), and whose icon in the Dock is clicked.
test('an overlay stays when the app is hidden', () => {
  const overlay = readFileSync(join(source, 'overlay/macos.rs'), 'utf8'), attach = overlay.match(/\npub fn attach\(.*?\n\}/s)?.[0] ?? '';
  assert.match(attach, /ns\.setCanHide\(false\);/);
  assert.match(attach, /ns\.setHidesOnDeactivate\(false\);/);
  assert.match(attach, /ns\.setCollectionBehavior\(spaces\(false\)\);/);
  assert.deepEqual(files.filter(file => /setCanHide\(true\)|setHidesOnDeactivate\(true\)/.test(readFileSync(join(source, file), 'utf8'))), []);
});

test('the app opened again, or clicked in the Dock, opens the settings window', () => {
  assert.match(readFileSync(join(source, 'lib.rs'), 'utf8'), /RunEvent::Reopen \{ \.\. \} => panel::open\(app\),/);
});

// tao gives the app the policy it was told before it runs, or else makes it a regular one, and only then comes `setup`.
test('the app is told to be a menu bar app before it runs, so the Dock never shows it at the start', () => {
  assert.match(readFileSync(join(source, 'lib.rs'), 'utf8'), /\.build\(context\)\s*\.expect\("[^"]*"\);\s*#\[cfg\(target_os = "macos"\)\]\s*let app = macos::front::start\(app\);\s*app\.run\(/);
  const start = readFileSync(join(source, 'macos/front.rs'), 'utf8').match(/\npub fn start\(.*?\n\}/s)?.[0] ?? '';
  assert.match(start, /app\.set_activation_policy\(ActivationPolicy::Accessory\);/);
});

test('only the settings window makes the app a regular one, and says so when it goes', () => {
  const uses = what => files.filter(file => readFileSync(join(source, file), 'utf8').includes(what)).map(file => file.replaceAll('\\', '/')).sort();
  assert.deepEqual(uses('setActivationPolicy('), ['macos/front.rs']);
  assert.deepEqual(uses('set_activation_policy('), ['macos/front.rs']);
  assert.deepEqual(uses('front::settings_opening('), ['panel.rs']);
  assert.deepEqual(uses('front::settings_closed('), ['panel.rs']);
});
