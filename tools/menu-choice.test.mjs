// Which settings menu a host shows: it names one of two files, ui/menu-new.js or ui/menu-old.js, and only that menu comes with it. And how
// the preview chooses, by its address (preview/menu-here.js).   node --test tools/menu-choice.test.mjs
import './lib/pretend-page.mjs';                              // (first: the menus want a page while they load)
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

test('each brings its own menu, and nothing of the other one', () => {
  const now = comesWith('ui/menu-new.js'), before = comesWith('ui/menu-old.js');
  assert.ok(now.includes('ui/menu/menu.js') && now.includes('ui/menu/pages/everyone.js') && now.length > 80, `${now.length} files`);
  assert.ok(before.includes('ui/panel.js') && before.length > 50, `${before.length} files`);
  assert.ok(!now.includes('ui/panel.js') && !now.includes('ui/menu-old.js'));
  // (The words of both are in one place, ui/strings.js, for the translators.)
  assert.deepEqual(before.filter(file => file.startsWith('ui/menu') && !file.startsWith('ui/menu/texts/')), ['ui/menu-old.js']);
});

test('each gives its menu under the same name, and says which one it is', async () => {
  const now = await import('../ui/menu-new.js'), before = await import('../ui/menu-old.js');
  assert.deepEqual([now.isNew, before.isNew], [true, false]);
  assert.equal(now.mountSettings, (await import('../ui/menu/menu.js')).mountSettings);
  assert.equal(before.mountSettings, (await import('../ui/panel.js')).mountSettings);
  assert.deepEqual(Object.keys(now), Object.keys(before), 'a host changes one word');
  // What each stands on, as what its styles say: for a window around it.
  const { THEME_CSS, LOOK } = await import('../ui/theme.js'), { COLORS } = await import('../ui/menu/css/look.js');
  assert.deepEqual(LOOK.color.map(color => now.groundsOf({ color })), LOOK.color.map(color => ({ light: COLORS[color].light.ground, dark: COLORS[color].dark.ground })));
  for (const colors of LOOK.colors) for (const ground of Object.values(before.groundsOf({ colors }))) assert.ok(THEME_CSS.includes(`--frame: ${ground};`), `${colors}: ${ground}`);
});

test('the preview shows the new one by itself, and the one before when its address says so', async t => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'location');
  t.after(() => { if (was) Object.defineProperty(globalThis, 'location', was); else delete globalThis.location; });
  for (const [search, isNew] of [['', true], ['?menu=new', true], ['?lang=en', true], ['?menu=old', false], ['?lang=en&menu=old', false]]) {
    Object.defineProperty(globalThis, 'location', { value: { search }, configurable: true });
    const here = await import(`../preview/menu-here.js?for=${encodeURIComponent(search)}`);         // (a page of its own each time)
    assert.equal(here.isNew, isNew, search);
    assert.equal(here.mountSettings, (await import(isNew ? '../ui/menu/menu.js' : '../ui/panel.js')).mountSettings, search);
  }
});
