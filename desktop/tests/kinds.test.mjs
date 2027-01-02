// What a person can make, and how much of it, is said twice: in engine/made-file.js for the pages, and in
// src-tauri/src/made.rs for the app, which has it before it opens the first file. Both have to say the same.
// node --test desktop/tests/kinds.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { KINDS, LIMITS, MOST_MADE, THING } from '../../engine/made-file.js';
import { row } from '../../engine/mode-rules.js';
import { order } from '../../engine/modes.js';
import { MODES_IN_FORCE, SAVED_MODES, modesCount } from '../../engine/saved-modes.js';
import { SNOW_TIMES } from '../../engine/weather/snow-times.js';

const read = file => readFileSync(new URL(`../src-tauri/${file}`, import.meta.url), 'utf8');
const rust = read('src/made.rs');

test('the app and the pages know the same kinds of files', () => {
  const [, count, table] = rust.match(/^static KINDS: \[Kind; (\d+)\] = \[\n([\s\S]*?)^\];$/m);
  const kinds = [...table.matchAll(/^ {4}Kind \{ format: "([a-z-]+)", version: (\d+), on_screen: (true|false) \},$/gm)]
    .map(([, format, version, onScreen]) => [format, { version: Number(version), onScreen: onScreen === 'true' }]);
  assert.equal(kinds.length, Number(count), 'every line of the table is read');
  assert.equal(table.trim().split('\n').length, kinds.length);
  assert.deepEqual(kinds, Object.entries(KINDS).map(([format, { version, onScreen }]) => [format, { version, onScreen }]));
  for (const [format, { version }] of kinds) assert.ok(/^[a-z-]{1,32}$/.test(format) && version >= 1, format);
});

test('and the same limits', () => {
  const value = name => rust.match(new RegExp(`^pub const ${name}: \\w+ = ([\\d *]+);$`, 'm'))[1].split('*').reduce((all, n) => all * Number(n), 1);
  assert.deepEqual({ file: value('MAX_FILE'), count: value('MAX_COUNT'), together: value('MAX_TOTAL') }, LIMITS);
});

// (What it looks like and does, whether a click on it opens the settings, its own mode, and what it does in each: runtime/index.js, app/store.js, engine/saved-modes.js. The hundred are the menu's, the weather's, the modes' and the apps'.)
// (Only companions have settings: the other files, skins and animations and whatever comes, have none.)
test('the settings have room for four keys of every companion there is, of all that somebody may make, and of five times as many deleted ones', () => {
  const [, most] = read('src/settings.rs').match(/^pub const MAX_KEYS: usize = (\d+);$/m);
  const ours = JSON.parse(readFileSync(new URL('../../companions/index.json', import.meta.url), 'utf8')).length;
  assert.ok(ours > 100 && 4 * (ours + 6 * MOST_MADE) + 100 <= Number(most), `${ours} of ours, ${MOST_MADE} made ones and the deleted ones, but ${most} keys`);
});

test('the app and the pages mean the same by what is saved for the modes', () => {
  const modes = read('src/modes.rs'), text = name => modes.match(new RegExp(`^pub const ${name}: &str = "(.*)";$`, 'm'))[1];
  assert.deepEqual([text('SAVED'), text('OF')], [SAVED_MODES, `${SAVED_MODES}of.`]);
  assert.ok(modesCount({ [text('TAKEN')]: '1' }, true) && !modesCount({}, true) && !modesCount({ [text('TAKEN')]: '1' }, false));
  // Both or none: with one of them alone the pages and the app would go by different settings.
  assert.equal(modes.match(/^pub const IN_FORCE: bool = (true|false);$/m)[1], String(MODES_IN_FORCE));
});

test('the app and the pages say the same of the snow: in which modes there is some until somebody chooses, and how long a shower counts', () => {
  const snow = read('src/snow.rs'), [, count, names] = snow.match(/^const GIVEN: \[Mode; (\d+)\] = \[(.*)\];$/m);
  const given = names.split(', ').map(name => name.match(/^Mode::(\w+)$/)[1].toLowerCase());
  assert.equal(given.length, Number(count));
  assert.deepEqual(given, order.filter(mode => row(mode).may.snow));
  const { showers: { asked }, melting: { lies, melts } } = SNOW_TIMES;
  assert.deepEqual(JSON.parse(snow.match(/^const SHOWER: \[u64; 3\] = (\[.*\]);$/m)[1]).map(minutes => minutes * 60000), [asked, lies, melts]);
});

test('and where the name stands in each kind of file', () => {
  const [, count, table] = read('src/save_as.rs').match(/^const THINGS: \[\(&str, &str\); (\d+)\] = \[(.*)\];$/m);
  const things = [...table.matchAll(/\("([a-z-]+)", "([a-z]+)"\)/g)].map(([, format, thing]) => [format, thing]);
  assert.equal(things.length, Number(count));
  assert.deepEqual(Object.fromEntries(things), THING);
});

test('the page promises the days that the app keeps what was deleted', () => {
  const [, seconds] = read('src/kept.rs').match(/^pub\(crate\) const KEEP_DELETED: Duration = Duration::from_secs\(([\d *]+)\);$/m);
  const days = seconds.split('*').reduce((all, n) => all * Number(n), 1) / (24 * 60 * 60);
  const host = readFileSync(new URL('../app/made-host.js', import.meta.url), 'utf8');
  const [, said] = host.match(/\bkeepsDeleted: (\w+),/), promised = /^\d+$/.test(said) ? said : host.match(new RegExp(`^const ${said} = (\\d+);`, 'm'))[1];
  assert.equal(Number(promised), days);
});

test('the settings window alone may ask what was deleted, and save a file somewhere else', () => {
  const allowed = JSON.parse(read('capabilities/settings.json')).permissions, overlay = read('capabilities/overlay.json');
  for (const [module, command] of [['made', 'made_deleted'], ['drafts', 'draft_deleted'], ['save_as', 'save_as_file']]) {
    const permission = `allow-${command.replaceAll('_', '-')}`;
    assert.ok(allowed.includes(permission) && !overlay.includes(permission), command);
    assert.ok(read('build.rs').includes(`"${command}"`), command);
    assert.ok(read('src/lib.rs').includes(`${module}::${command},`), command);
    assert.match(read(`src/${module}.rs`), new RegExp(`pub async fn ${command}\\(window: WebviewWindow.*\\{\n.*asked_by_settings\\(&window\\)\\?`), command);
  }
});

test('the settings window alone may open the page with the source code, and only that page', () => {
  assert.ok(JSON.parse(read('capabilities/settings.json')).permissions.includes('allow-open-source') && !read('capabilities/overlay.json').includes('open-source'));
  assert.ok(read('build.rs').includes('"open_source"') && read('src/lib.rs').includes('panel::open_source,'));
  assert.match(read('src/panel.rs'), /pub async fn open_source\(window: WebviewWindow, overlays: tauri::State<'_, Overlays>\) -> Result<\(\), String> \{\n    check\(&window\)\?;/);
  // (From Cargo.toml: the bundle's homepage in tauri.conf.json isn't in the built app.)
  assert.match(read('Cargo.toml'), /^homepage = "https:\/\/github\.com\/carlsenares-dev\/companions"$/m);
  assert.ok(read('src/panel.rs').includes('let page = env!("CARGO_PKG_HOMEPAGE");'));
});
