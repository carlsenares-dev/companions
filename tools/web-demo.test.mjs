// The demo page's list of companions (web/demo/demo.js), on a page without a browser. What it is built on, window.Companions, is made up
// here: whose designs are here, whose can't be had, and what the page asks for.
import { openPage, click, until } from './lib/pretend-page.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SCRIPT = readFileSync(new URL('../web/demo/demo.js', import.meta.url), 'utf8');
const GROUPS = { Originals: ['bit', 'clawd'], Critters: ['cat', 'dog'], Mythology: ['ares', 'zeus'] }, IDS = Object.values(GROUPS).flat();

// The page with its list, Bit on it. lost: the groups whose file can't be had. asked: whose designs each load() went out for. bare(): the
// companions without a picture.
async function openDemo(lost) {
  const { body, find, all } = openPage(), make = (tag, id) => { const node = document.createElement(tag); if (id) node.setAttribute('id', id); body.append(node); return node; };
  for (const [tag, id] of [['div', 'picks'], ['input', 'find'], ['button', 'forget'], ['p', 'picks-empty'], ['p', 'picks-off']]) make(tag, id);
  make('span').setAttribute('data-count', '');
  const byId = selector => (selector.startsWith('#') ? body.children.find(node => node.getAttribute('id') === selector.slice(1)) : find(selector));
  const here = new Set(['bit']), stage = new Set(['bit']), asked = [], drawn = new Set(), warned = [], hears = {};
  const tell = (type, event) => { for (const fn of hears[type] ?? []) fn(event); };
  const Companions = {
    version: '1.0.0', on: (type, fn) => { (hears[type] ??= []).push(fn); }, start: async () => {}, reset: async () => {},
    groups: () => Object.keys(GROUPS),
    designs: () => Object.entries(GROUPS).flatMap(([group, ids]) => ids.map(id => ({ id, name: id, group, about: here.has(id) ? 'About it' : '', onScreen: stage.has(id) }))),
    async load() {
      const missing = IDS.filter(id => !here.has(id));
      if (missing.length) asked.push(missing.join());
      await null;
      for (const [group, ids] of Object.entries(GROUPS)) if (!lost.has(group)) for (const id of ids) here.add(id);
      const still = missing.filter(id => !here.has(id));
      if (still.length) throw new Error('Could not load: ' + still.join(', '));
    },
    drawPortrait(canvas, id) { if (!here.has(id)) throw new Error(`${id} isn't loaded yet`); drawn.add(canvas); },
    setOnScreen(id, isOn) { stage[isOn ? 'add' : 'delete'](id); tell('change', { type: 'onScreen', id, on: isOn }); },
  };
  new Function('window', 'document', 'console', SCRIPT)({ Companions }, { createElement: tag => document.createElement(tag), querySelector: byId, querySelectorAll: all }, { ...console, warn: text => warned.push(text) });
  const bare = () => all('.pick').filter(card => !drawn.has(card.querySelector('canvas'))).map(card => card.textContent);
  await until(() => asked.length && all('.pick').length === IDS.length);
  const settled = () => new Promise(go => setTimeout(go, 20));
  await settled();
  return { asked, warned, bare, settled, lost, search: byId('#find'), card: id => all('.pick').find(card => card.textContent === id) };
}

test('the demo page shows the pictures of all whose designs came, and asks again for the others when somebody next uses the list', async () => {
  for (const use of [page => page.search.focus(), page => click(page.card('cat'))]) {
    const page = await openDemo(new Set(['Mythology'])), others = 'clawd,cat,dog,ares,zeus';
    assert.deepEqual([page.bare(), page.asked], [['ares', 'zeus'], [others]]);
    assert.deepEqual(page.warned, ['Could not load: ares, zeus'], 'said once');
    use(page);
    await page.settled();
    assert.deepEqual([page.bare(), page.asked], [['ares', 'zeus'], [others, 'ares,zeus']], 'still away: one more try, for those alone');
    page.lost.clear();
    page.search.dispatchEvent(new CustomEvent('focusin'));
    await page.settled();
    assert.deepEqual([page.bare(), page.asked.slice(2)], [[], ['ares,zeus']], 'then they have theirs, too');
    page.search.dispatchEvent(new CustomEvent('focusin'));
    click(page.card('dog'));
    await page.settled();
    assert.equal(page.asked.length, 3, 'and nothing more is asked for');
  }
});

test('the demo page with every design there shows all pictures, and asks once', async () => {
  const page = await openDemo(new Set());
  page.search.focus();
  await page.settled();
  assert.deepEqual([page.bare(), page.asked.length, page.warned], [[], 1, []]);
});
