import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('capture help covers display and window capture and says how to hide companions', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const section = readme.match(/^## Screenshots and screen sharing\n([\s\S]*?)(?=^## )/m)?.[1];
  assert.ok(section);
  assert.match(section, /visible companions can appear in screenshots and shares of an entire\s+display/);
  assert.match(section, /share a single window, whether companions appear depends on/);
  assert.match(section, /\*\*Hide everyone\*\* in the tray menu/);
});
