// The installed apps as the settings window's page gets them (app/installed.js), with an app that answers when the test
// says so; and that the settings window alone may ask for them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInstalled } from '../app/installed.js';

const app = (name, files, more = {}) => ({ id: `id of ${name}`, name, category: null, files, ...more });
const MAC = [
  app('Pen', ['Pen.app'], { category: 'public.app-category.utilities' }),
  app('Rechner', ['Calculator.app']),
  app('Über', ['Über.app']),
  app('Web', ['Web.app', 'Browser.app']),
  app('Paint', ['Paint.app']), app('Paint', ['Paint.app']),
];
const WINDOWS = [
  app('Chat', ['Chat.lnk']),                                  // its program is an updater's
  app('Google Browser', ['Google Browser.lnk', 'browser.exe']),
  app('Script 1.1', ['Script 1.1.lnk', 'script.exe']), app('Script 1.2', ['Script 1.2.lnk', 'script.exe']),
  app('Shell', ['Shell.lnk', 'shell.exe']), app('Tools', ['Tools.lnk', 'shell.exe']),
  app('Game', ['Game.url']),
];

// answers: what the app says, for each command a list for one request after the other (a function is asked), the last one again and again.
function setUp(answers) {
  const asked = [];
  const invoke = async (command, args) => {
    asked.push(args ? { command, ...args } : { command });
    const all = answers[command], answer = all.length > 1 ? all.shift() : all[0];
    return typeof answer === 'function' ? answer(args) : answer;
  };
  return { apps: createInstalled({ invoke }), asked };
}

test('the list is what the app gives, made anew each time', async () => {
  const { apps, asked } = setUp({ installed_apps: [MAC.slice(0, 1), MAC] });
  assert.deepEqual(asked, [], 'nothing is asked before the page asks');
  assert.deepEqual(await apps.list(), MAC.slice(0, 1));
  assert.deepEqual(await apps.list(), MAC, 'one was installed meanwhile');
  assert.deepEqual(asked, [{ command: 'installed_apps' }, { command: 'installed_apps' }]);
});

test('asked twice at once the app makes one list, and a page can sort its own', async () => {
  const { apps, asked } = setUp({ installed_apps: [MAC] });
  const [one, other] = await Promise.all([apps.list(), apps.list()]);
  assert.equal(asked.length, 1);
  one.reverse();
  assert.deepEqual(other, MAC);
});

test('a list that fails says so, and the next one is asked for again', async () => {
  const { apps } = setUp({ installed_apps: [() => { throw new Error('no thread'); }, MAC] });
  await assert.rejects(apps.list(), /no thread/);
  assert.equal((await apps.list()).length, MAC.length);
});

test('a stalled list expires and a late answer cannot replace the retry', async () => {
  let release, requests = 0;
  const first = new Promise(resolve => { release = resolve; });
  const invoke = async () => ++requests === 1 ? first : MAC;
  const apps = createInstalled({ invoke, listTimeout: 10 });
  await assert.rejects(apps.list(), /too long/);
  assert.deepEqual(await apps.list(), MAC);
  release(WINDOWS);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((await apps.named('Pen.app')).name, 'Pen');
  assert.equal(requests, 2, 'the second list remained cached');
});

test("an app's picture is its icon in the size that was asked for", async () => {
  const { apps, asked } = setUp({ installed_app_icon: [({ size }) => new Uint8Array(size * size * 4).fill(7).buffer] });
  const large = await apps.picture('a');
  assert.deepEqual([large.width, large.height, large.data.constructor, large.data.length, large.data[5]], [256, 256, Uint8ClampedArray, 256 * 256 * 4, 7]);
  const sizes = [];
  for (const size of [32, 1, 1000, 40.4]) sizes.push((await apps.picture('b', size)).width);
  assert.deepEqual(sizes, [32, 16, 256, 40]);
  assert.deepEqual(asked.map(({ command, id, size }) => [command, id, size]),
    [['a', 256], ['b', 32], ['b', 16], ['b', 256], ['b', 40]].map(([id, size]) => ['installed_app_icon', id, size]));
});

test('without an icon the picture rejects', async () => {
  const { apps } = setUp({ installed_app_icon: [() => { throw 'no icon'; }, new ArrayBuffer(12)] });
  await assert.rejects(apps.picture('a'), error => error === 'no icon');
  await assert.rejects(apps.picture('a'), /another size/);
});

test('a dropped file stands for the app that has it', async () => {
  for (const [list, file, name] of [
    [MAC, 'Pen.app', 'Pen'], [MAC, 'pen.APP', 'Pen'], [MAC, 'Calculator.app', 'Rechner'], [MAC, 'Browser.app', 'Web'],
    [MAC, 'U\u0308ber.app', 'Über'],
    [WINDOWS, 'Chat.lnk', 'Chat'], [WINDOWS, 'chat.exe', 'Chat'], [WINDOWS, 'BROWSER.EXE', 'Google Browser'],
    [WINDOWS, 'Script 1.2.lnk', 'Script 1.2'], [WINDOWS, 'shell.exe', 'Shell'], [WINDOWS, 'Game.url', 'Game'],
  ]) assert.equal((await setUp({ installed_apps: [list] }).apps.named(file))?.name, name, file);
});

test('and none where it cannot be told', async () => {
  for (const [list, file] of [[MAC, 'Paint.app'], [MAC, 'Brush.app'], [MAC, '.app'], [WINDOWS, 'script.exe'], [WINDOWS, 'setup.exe']])
    assert.equal(await setUp({ installed_apps: [list] }).apps.named(file), null, file);
});

test('a file that is no app is none without a look at the list', async () => {
  const { apps, asked } = setUp({ installed_apps: [MAC] });
  for (const file of ['Pen.png', 'Pen', 'Pen.app.zip', '']) assert.equal(await apps.named(file), null, file);
  assert.deepEqual(asked, []);
});

test('the list is asked for again only for an app that is not in the last one', async () => {
  const { apps, asked } = setUp({ installed_apps: [MAC.slice(0, 2), MAC] });
  await apps.list();
  assert.equal((await apps.named('Pen.app')).name, 'Pen');
  assert.equal(asked.length, 1);
  assert.equal((await apps.named('Web.app')).name, 'Web', 'installed a moment ago');
  assert.equal(asked.length, 2);
});

test('the settings window alone may ask for the installed apps, and hands them to its menu', () => {
  const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const allowed = JSON.parse(read('src-tauri/capabilities/settings.json')).permissions, overlay = read('src-tauri/capabilities/overlay.json');
  const rust = read('src-tauri/src/installed.rs');
  for (const command of ['installed_apps', 'installed_app_icon']) {
    const permission = `allow-${command.replaceAll('_', '-')}`;
    assert.ok(allowed.includes(permission) && !overlay.includes(permission), command);
    assert.ok(read('src-tauri/build.rs').includes(`"${command}"`) && read('src-tauri/src/lib.rs').includes(`installed::${command},`), command);
    assert.match(rust, new RegExp(`pub async fn ${command}\\(window: WebviewWindow.*\\{\n    check\\(&window\\)\\?;`), command);
  }
  assert.ok(read('app/settings.js').includes('made, apps: createInstalled({ invoke }),'), 'beside `made`');
});
