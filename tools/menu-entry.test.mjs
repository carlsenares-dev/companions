import './lib/pretend-page.mjs';                              // (first: the menu wants a page while they load)
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

const ROOT = new URL('../', import.meta.url).href;
// Every file that comes with this one: those it imports, those that they import, and so on.
function comesWith(start) {
  const seen = new Set(), next = [ROOT + start];
  while (next.length) {
    const url = next.pop();
    if (seen.has(url)) continue;
    seen.add(url);
    const code = readFileSync(new URL(url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    for (const [, , path] of code.matchAll(/\b(?:from|import)\s*\(?\s*(['"])(\.{1,2}\/[^'"]+)\1/g)) next.push(new URL(path, url).href);
  }
  return [...seen].map(url => url.slice(ROOT.length)).sort();
}

test('the menu brings its pages and supplies the window colors', async () => {
  const now = comesWith('ui/menu.js');
  for (const file of ['ui/menu-old.js', 'ui/panel.js']) assert.ok(!now.includes(file), file);
  assert.ok(now.includes('ui/menu/menu.js') && now.includes('ui/menu/pages/everyone.js') && now.length > 80, `${now.length} files`);
  const entry = await import('../ui/menu.js');
  assert.deepEqual(Object.keys(entry).sort(), ['groundsOf', 'mountSettings']);
  assert.equal(entry.mountSettings, (await import('../ui/menu/menu.js')).mountSettings);
  // What each stands on, as what its styles say: for a window around it.
  const { LOOK } = await import('../ui/theme.js'), { COLORS } = await import('../ui/menu/css/look.js');
  assert.deepEqual(LOOK.color.map(color => entry.groundsOf({ color })), LOOK.color.map(color => ({ light: COLORS[color].light.ground, dark: COLORS[color].dark.ground })));
});
