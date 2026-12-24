// How the app's windows go: always in the two steps of src-tauri/src/take_down.rs. A window destroyed while its page
// is still drawn took the whole app down on macOS, and only sometimes, so no run of the app would tell reliably.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '../src-tauri/src');
const files = readdirSync(source, { recursive: true }).filter(file => file.endsWith('.rs'));

test('no window is destroyed but by take_down', () => {
  const direct = files.filter(file => /\.destroy\(\)/.test(readFileSync(join(source, file), 'utf8')));
  assert.deepEqual(direct, ['take_down.rs']);
});

test('the settings window never closes by itself', () => {
  const panel = readFileSync(join(source, 'panel.rs'), 'utf8');
  const asked = panel.match(/WindowEvent::CloseRequested \{ api, \.\. \} = event \{(.*?)\n {8}\}/s)?.[1] ?? '';
  assert.match(asked, /^\s*(\/\/.*\s*)*api\.prevent_close\(\);/, 'whatever the page says, the window waits for take_down');
});
