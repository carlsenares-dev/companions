// The preview's and the gallery's scripts run only in a browser, so no other test here loads them. Each of them must at least be
// one that a browser can read: a name imported twice stops the whole page.
//   node --test tools/preview-scripts.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const PREVIEW = new URL('../preview/', import.meta.url);
const scripts = fs.readdirSync(PREVIEW, { recursive: true }).filter(file => file.endsWith('.js')).sort();

test('a browser can read each script of the preview and the gallery', () => {
  assert.ok(scripts.length > 5, scripts.join());
  for (const file of scripts) {
    const { status, stderr } = spawnSync(process.execPath, ['--input-type=module', '--check', '-'], { input: fs.readFileSync(new URL(file, PREVIEW)), encoding: 'utf8' });
    assert.equal(status, 0, `${file}: ${stderr.match(/SyntaxError.*/)?.[0] ?? stderr.split('\n')[0]}`);
  }
});
