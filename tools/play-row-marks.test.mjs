// The whole editor of an animation (maker/editor/play-editor.js) on a page without a browser, and what it does with a message
// that another picture is on beside the grid: the row marks that one, and nothing is worked out for it.
//   node --test tools/play-row-marks.test.mjs
import { click, openPage, until } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { design } from './live-runtime.mjs';

const MY = 'my-000000000001', hears = [];
class Watcher { observe() {} unobserve() {} disconnect() {} }
Object.assign(globalThis, { devicePixelRatio: 2, IntersectionObserver: Watcher, ResizeObserver: Watcher, location: { origin: 'https://app.test' }, getComputedStyle: () => ({ colorScheme: 'light' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener: (type, listener) => { if (type === 'message') hears.push(listener); }, removeEventListener() {} });
const { createPlayEditor } = await import('../maker/editor/play-editor.js');

test('the row marks the picture that is on, also right after a step, and nothing is worked out for that', async t => {
  // A computer on which everything takes 50 ms: what comes of a step waits for a pause then. And a design that counts how often
  // somebody looks at its body.
  const { now } = performance, { body, ...rest } = design('bit');
  let ms = 0, looks = 0;
  performance.now = () => (ms += 50);
  const page = openPage(), editor = createPlayEditor(page.body, { design: Object.defineProperty(rest, 'body', { enumerable: true, get() { looks++; return body; } }), id: MY, check: async design => ({ design, notes: [] }) });
  t.after(() => { editor.destroy(); performance.now = now; });
  const at = name => page.find(`[data-focus="${name}"]`), marked = () => page.all('.ed-picture').findIndex(el => el.classList.contains('ed-on')), el = page.find('iframe'), got = [];
  const contentWindow = el.contentWindow = { postMessage: data => got.push(data) };
  const say = (type, data) => { for (const hear of hears) hear({ source: contentWindow, origin: location.origin, data: { stage: Number(el.src.split('#')[1]), type, ...data } }); };
  const designs = () => got.filter(m => m.type === 'design');
  say('ready');
  click(at('begin:hop'));
  await until(() => designs().length);
  const shown = JSON.parse(designs().at(-1).text).plays.find(({ id }) => id === MY).steps.map(([look]) => look), on = i => say('picture', { design: designs().at(-1).design, look: shown[i] });
  say('shown', { design: designs().at(-1).design, notes: [], still: false, size: 5, keys: ['far', 'nap'], noRoom: [] });
  for (const i of [0, 1, 2]) { on(i); await until(() => marked() === i); }
  // One more picture after the first: until what comes of it is worked out the old ones go on beside the grid.
  const sent = designs().length, had = page.all('.ed-picture').length;
  click(at('row:add'));
  await until(() => page.all('.ed-picture').length === had + 1);
  looks = 0;
  on(3);
  assert.equal(looks, 0, 'nothing is worked out for it');
  await until(() => marked() === 4);
  assert.equal(designs().length, sent, 'that still waits for the pause');
  await until(() => designs().length > sent);
  assert.ok(looks > 0, 'then it was worked out');
});
