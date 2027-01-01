// How a companion does it by itself (maker/editor/itself.js) in the whole editor of an animation and with the real link to its frame, on a page
// without a browser: what the preview goes on with afterwards, another try after a frame has refused the companion, stills that come late, and
// what Back in the bar does. The card by itself: tools/play-itself.test.mjs.
//   node --test tools/play-itself-editor.test.mjs
import { click, on, openPage, press, until } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import { createItself } from '../maker/editor/itself.js';
import { createPlayEditor } from '../maker/editor/play-editor.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { createScene } from '../maker/scene-link.js';
import { createVisits } from '../ui/visits.js';

const design = JSON.parse(await readFile(new URL('../companions/ares/design.json', import.meta.url), 'utf8')), playId = 'my-000000000001';
const work = createPlayWork({ design, id: playId, name: 'My move' }, { kept() {}, changed() {} });
work.begin('hop');
const opening = work.result().out;
const row = { id: 'walk', key: 'near', label: 'Marches' }, groups = [{ title: 'Movement', moments: ['walk'], rows: [row] }];
const at = (page, name) => page.find(`[data-focus="${name}"]`), listeners = new Set();
Object.assign(globalThis, {
  devicePixelRatio: 2, ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
  getComputedStyle: () => ({ direction: 'ltr', colorScheme: 'light', getPropertyValue: () => '' }), location: { origin: 'https://editor.test' },
  addEventListener(type, does) { if (type === 'message') listeners.add(does); }, removeEventListener(type, does) { if (type === 'message') listeners.delete(does); },
});

const noScene = () => ({ show() {}, dress() {}, rest() {}, halt() {}, retry() {}, destroy() {} });
const available = (more = {}) => ({ id: design.id, isReady: () => true, ready: async () => {}, moves: () => groups, wants: () => ({ scene: 'close', cast: [{ id: design.id, design, settings: {} }] }), scene: noScene, ...more });
function viewer(t, page, its) {
  const root = document.createElement('div'), into = document.createElement('div');
  page.body.append(root); root.append(into);
  const own = createItself({ t: key => key, its, moment: () => null, element: root });
  own.at({ into, under: into, key: 'open-itself', back: 'Back to yours', covers() {} });
  t.after(() => own.destroy());
  return own;
}
// What the page in a frame hears and says.
function frame(el) {
  const heard = [], source = el.contentWindow = { postMessage: message => heard.push(message) };
  async function say(type, data) {
    for (const listener of listeners) listener({ source, origin: location.origin, data: { type, stage: Number(el.src.split('#')[1]), ...data } });
    await setImmediate();
  }
  return { el, heard, say, last: type => heard.findLast(message => message.type === type) };
}

// The editor with its preview, going on with the first pictures. seen(): the preview has the newest ones, and gives the picture it begins with.
async function drawing(t) {
  const page = openPage(), editor = createPlayEditor(page.body, { design, ...opening, id: playId, check: async value => ({ design: value }), itself: available() });
  t.after(() => editor.destroy());
  const stage = frame(page.find('iframe'));
  await stage.say('ready');
  await until(() => stage.last('design'), 'initial preview design', 1000);
  let number = stage.last('design').design;
  await stage.say('shown', { design: number, notes: [], keys: [], noRoom: [] });
  await until(() => stage.last('loop'), 'initial loop', 1000);
  await stage.say('played', { call: stage.last('loop').call, played: true });
  async function seen() {
    await until(() => stage.last('design').design > number, 'updated preview design', 1000);
    number = stage.last('design').design;
    await stage.say('shown', { design: number, notes: [], keys: [], noRoom: [] });
    await until(() => stage.last('loop').design === number, 'updated loop', 1000);
    return stage.last('loop').picture;
  }
  // Takes a square away in the picture that is on the paper, with the keyboard.
  function erase(i) {
    const paper = at(page, 'grid'), its = () => JSON.stringify(editor.now().out.play.pictures[i].art), before = its();
    click(at(page, 'tool:eraser'));
    paper.focus();
    const size = name => Number(page.find('.ed-grid').style.getPropertyValue(name)), columns = size('--cols'), rows = size('--rows'), go = (way, n) => { for (; n > 0; n--) press(paper, way); };
    go('ArrowRight', columns + 1); go('ArrowDown', rows + 1); go('ArrowLeft', Math.floor(columns / 2)); go('ArrowUp', 5);
    for (let n = 0; n < 8 && its() === before; n++) { press(paper, ' '); if (its() === before) press(paper, 'ArrowUp'); }
    assert.notEqual(its(), before, `a key on the paper changed picture ${i + 1}`);
  }
  return { page, erase, seen, choose: i => click(page.all('.ed-picture')[i]) };
}

test('the preview goes on with the picture that was colored last, also when another one was chosen since', async t => {
  const { page, erase, seen, choose } = await drawing(t);
  choose(2);
  click(at(page, 'itself'));
  erase(2);
  choose(0);
  await new Promise(resolve => setTimeout(resolve, 400));
  click(at(page, 'itself:back'));
  assert.equal(await seen(), 2, 'the first picture is the one that was colored');
});

test('so it does without the card, with the last one of several, and once: what comes after that begins at the beginning', async t => {
  const { page, erase, seen, choose } = await drawing(t);
  choose(2); erase(2); choose(1); erase(1); choose(0);
  assert.equal(await seen(), 1);
  click(at(page, 'row:add'));
  assert.equal(await seen(), undefined);
});

test('“Again” after the frame has refused the companion asks for it anew, and the move plays', async t => {
  const page = openPage();
  t.mock.method(console, 'warn', () => {});
  viewer(t, page, available({ scene: (where, options) => createScene(where, { ...options, check: async value => value }) }));
  click(at(page, 'open-itself'));
  click(at(page, 'itself:walk:near'));
  const first = frame(page.find('iframe'));
  await first.say('ready');
  await until(() => first.last('show'), 'first show', 1000);
  await first.say('refused', { id: design.id, n: first.last('design').n, text: 'ability file unavailable' });
  await first.say('shown', { call: first.last('show').call, missing: [design.id] });
  assert.equal(page.find('.ed-itself-instead').hidden, false);

  const previous = first.last('show').call;
  click(at(page, 'itself:again'));
  await until(() => page.find('iframe') !== first.el || first.heard.filter(message => message.type === 'design').length >= 2, '“Again” loads another frame or sends the refused design again', 500);
  const retry = page.find('iframe') === first.el ? first : frame(page.find('iframe'));
  if (retry !== first) await retry.say('ready');
  await until(() => retry.last('show') && (retry !== first || retry.last('show').call !== previous), 'the scene is shown with the design that was checked anew', 1000);
  await retry.say('shown', { call: retry.last('show').call, missing: [] });
  await until(() => retry.last('play')?.key === row.key, 'the selected move is played', 1000);
});

test('the stills come into the open list once they’re loaded, also when an editor that is closed by now asked for them first', async t => {
  const page = openPage(), { fetch } = globalThis;
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  t.mock.method(globalThis, 'fetch', (url, ...args) => (String(url).endsWith('/fox/stills.json') ? waiting : fetch(url, ...args)));
  viewer(t, page, available({ id: 'fox' })).destroy();
  viewer(t, page, available({ id: 'fox' }));
  click(page.all('[data-focus="open-itself"]').at(-1));
  assert.equal(page.find('.ed-itself .ed-film'), null);
  release({ ok: true, json: async () => ({ near: { at: 0 } }) });
  await setImmediate();
  assert.ok(page.find('.ed-itself .ed-film'), 'the open list has the still of its tile');
});

test('when it turns out that there are no moves, the button goes', async t => {
  const page = openPage();
  let ready = false;
  viewer(t, page, available({ isReady: () => ready, ready: async () => { ready = true; }, moves: () => [] }));
  click(at(page, 'open-itself'));
  await setImmediate();
  click(at(page, 'itself:back'));
  assert.equal(!!at(page, 'open-itself'), false, 'the host now knows that there are zero moves');
});

// An editor as the menu has it, with Back in its bar.
function visited(t, given) {
  const page = openPage(), visits = createVisits({ drafts: { flush() {} }, runtime: {}, undo: { say() {} }, redraw() {}, opened: el => page.body.append(el), closed: el => el.remove() });
  const mine = visits.add({ what: 'out', unsent: () => [], isAbout: () => false, keep: async () => ({}), nameOf: () => 'My move', back() {},
    open: (v, options) => createPlayEditor(v.el, { ...options, design, ...given, id: playId, check: async value => ({ design: value }), itself: available() }) });
  assert.ok(mine.begin({ id: playId, label: 'My move' }));
  t.after(() => visits.leave({ destroying: true }));
  return { page, visits };
}

test('beside the paper the list is a card: Back in the bar leaves the editor, as always', t => {
  const { page, visits } = visited(t, opening);
  click(at(page, 'itself'));
  assert.ok(page.find('.ed-itself'));
  click(at(page, 'back'));
  assert.deepEqual([visits.isOpen, !!page.find('.ed-itself')], [false, false]);
});
